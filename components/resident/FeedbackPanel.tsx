import { useResidentContext } from "@/components/contexts/ResidentContext";
import {
  AnimatedSegmentedControl,
  SmoothReveal,
  TactilePressable,
} from "@/components/resident/MotionPrimitives";
import { VisitmeFonts, VisitmePalette } from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import { decodeBase64ToArrayBuffer } from "@/lib/base64";
import { ensureMediaLibraryPermission } from "@/lib/image-picker-permissions";
import { supabase } from "@/lib/supabase";
import type { Database } from "@/types/supabase";
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetTextInput,
} from "@gorhom/bottom-sheet";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { ArrowUpRight, ImagePlus, Trash2, X } from "lucide-react-native";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";

type PickedImage = {
  uri: string;
  base64?: string | null;
  mimeType?: string | null;
  fileName?: string | null;
  type?: string | null;
};

function FeedbackPanel() {
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();
  const bottomSheetRef = useRef<BottomSheetModal>(null);
  const snapPoints = useMemo(() => ["86%"], []);
  const { isFeedbackPanelOpen, closePanels } = useResidentContext();

  const [selectedType, setSelectedType] = useState<"reclamo" | "sugerencia">(
    "sugerencia",
  );
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<PickedImage | null>(null);

  const renderBackdrop = useCallback(
    (props: Parameters<typeof BottomSheetBackdrop>[0]) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={0.62}
        style={{ backgroundColor: "rgba(7, 18, 38, 0.72)" }}
      />
    ),
    [],
  );

  useEffect(() => {
    const sheet = bottomSheetRef.current;
    if (!sheet) return;
    if (isFeedbackPanelOpen) {
      sheet.present();
    } else {
      sheet.dismiss();
    }
  }, [isFeedbackPanelOpen]);

  useEffect(() => {
    if (!isFeedbackPanelOpen) {
      setSelectedType("sugerencia");
      setMessage("");
      setMessageError(null);
      setSelectedImage(null);
      setLoading(false);
    }
  }, [isFeedbackPanelOpen]);

  const requestImage = useCallback(async () => {
    try {
      // eslint-disable-next-line import/no-unresolved
      const ImagePicker = await import("expo-image-picker");
      const { launchImageLibraryAsync } = ImagePicker;

      const hasPermission = await ensureMediaLibraryPermission({
        ImagePicker,
        onDenied: () => {
          Alert.alert(
            "Permiso requerido",
            "Necesitamos acceso a tus fotos para adjuntar una imagen.",
          );
        },
      });
      if (!hasPermission) return;

      const result = await launchImageLibraryAsync({
        quality: 0.8,
        base64: true,
      });
      if (result.canceled || result.assets.length === 0) return;

      const [asset] = result.assets;
      if (asset.type && asset.type !== "image") {
        Alert.alert("Archivo inválido", "Selecciona una imagen para adjuntar.");
        return;
      }

      setSelectedImage({
        uri: asset.uri,
        base64: asset.base64 ?? null,
        mimeType: asset.mimeType ?? null,
        fileName: asset.fileName ?? null,
        type: asset.type ?? null,
      });
    } catch (error) {
      console.error("[FeedbackPanel] pick image error", error);
      Alert.alert(
        "Error",
        "No pudimos abrir tu galería. Inténtalo nuevamente más tarde.",
      );
    }
  }, []);

  const uploadImageIfNeeded = useCallback(async () => {
    if (!selectedImage?.base64) return undefined;

    const arrayBuffer = decodeBase64ToArrayBuffer(selectedImage.base64);
    const mimeType = selectedImage.mimeType || "image/jpeg";
    const guessedExt =
      selectedImage.fileName?.split(".").pop()?.toLowerCase() ||
      selectedImage.uri.split("?")[0].split(".").pop()?.toLowerCase() ||
      mimeType.split("/").pop() ||
      "jpg";
    const normalizedExt = guessedExt === "jpeg" ? "jpg" : guessedExt;
    const filePath = `feedback/${Date.now()}-${Math.round(Math.random() * 1e6)}.${normalizedExt}`;

    const { error: uploadError } = await supabase.storage
      .from("feedback-images")
      .upload(filePath, arrayBuffer, {
        contentType: mimeType,
        upsert: true,
      });

    if (uploadError) throw uploadError;
    return filePath;
  }, [selectedImage]);

  const handleSubmit = useCallback(async () => {
    const trimmed = message.trim();
    if (trimmed.length < 10) {
      setMessageError("El mensaje es muy corto (mínimo 10 caracteres).");
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    if (trimmed.length > 1000) {
      setMessageError("El mensaje es muy largo (máximo 1000 caracteres).");
      return;
    }

    setMessageError(null);
    setLoading(true);
    try {
      const imagePath = await uploadImageIfNeeded();
      type InsertFeedbackArgs =
        Database["public"]["Functions"]["insert_feedback"]["Args"];
      const payload: InsertFeedbackArgs = {
        _type: selectedType,
        _message: trimmed,
        _image_url: imagePath,
      };
      const { error } = await supabase.rpc("insert_feedback", payload);
      if (error) throw error;

      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Toast.show({
        type: "success",
        text1: "Comentario enviado",
        text2: "Gracias por ayudarnos a mejorar tu comunidad.",
      });
      closePanels();
    } catch (error) {
      console.error("[FeedbackPanel] submit error", error);
      Toast.show({ type: "error", text1: "No se pudo enviar tu mensaje" });
    } finally {
      setLoading(false);
    }
  }, [closePanels, message, selectedType, uploadImageIfNeeded]);

  return (
    <BottomSheetModal
      ref={bottomSheetRef}
      index={0}
      snapPoints={snapPoints}
      backdropComponent={renderBackdrop}
      enablePanDownToClose
      onDismiss={closePanels}
      backgroundStyle={[
        styles.sheetBg,
        { backgroundColor: theme.background },
      ]}
      handleIndicatorStyle={{
        width: 40,
        backgroundColor:
          theme.mode === "dark"
            ? "rgba(255,255,255,0.22)"
            : "rgba(13,34,69,0.18)",
      }}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
    >
      <BottomSheetScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + 28, 40) },
        ]}
      >
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: theme.ink }]}>
              Enviar comentario
            </Text>
            <Text style={[styles.subtitle, { color: theme.muted }]}>
              Tu mensaje llegará directo a administración y conserjería.
            </Text>
          </View>
          <Pressable
            onPress={() => bottomSheetRef.current?.dismiss()}
            accessibilityLabel="Cerrar"
            hitSlop={10}
            style={[
              styles.closeBtn,
              { backgroundColor: theme.card, borderColor: theme.line },
            ]}
          >
            <X size={18} color={theme.ink} />
          </Pressable>
        </View>

        <SmoothReveal delay={30} distance={10}>
          <AnimatedSegmentedControl
            value={selectedType}
            onChange={setSelectedType}
            options={[
              { key: "sugerencia", label: "Sugerencia" },
              { key: "reclamo", label: "Reclamo" },
            ]}
          />
        </SmoothReveal>

        <SmoothReveal delay={75} distance={12}>
          <View
            style={[
              styles.card,
              { backgroundColor: theme.card, borderColor: theme.line },
            ]}
          >
            <Text style={[styles.label, { color: theme.ink }]}>Mensaje</Text>
            <BottomSheetTextInput
              value={message}
              onChangeText={(value) => {
                setMessage(value);
                if (messageError && value.trim().length >= 10) {
                  setMessageError(null);
                }
              }}
              placeholder="Cuéntanos qué está pasando o qué podemos mejorar..."
              placeholderTextColor={theme.muted}
              multiline
              textAlignVertical="top"
              maxLength={1000}
              style={[
                styles.textArea,
                {
                  backgroundColor: theme.cardSubtle,
                  borderColor: messageError
                    ? VisitmePalette.danger
                    : theme.line,
                  color: theme.ink,
                },
              ]}
            />
            <View style={styles.metaRow}>
              {messageError ? (
                <Text style={styles.errorText}>{messageError}</Text>
              ) : (
                <Text style={[styles.helper, { color: theme.muted }]}>
                  Mínimo 10 caracteres
                </Text>
              )}
              <Text style={[styles.helper, { color: theme.muted }]}>
                {message.trim().length} / 1000
              </Text>
            </View>
          </View>
        </SmoothReveal>

        <SmoothReveal delay={115} distance={12}>
          {selectedImage ? (
            <View style={styles.imagePreview}>
              <Image
                source={{ uri: selectedImage.uri }}
                style={styles.previewImg}
                contentFit="cover"
              />
              <Pressable
                onPress={() => setSelectedImage(null)}
                style={styles.removeBtn}
              >
                <Trash2 size={14} color="#FFFFFF" />
                <Text style={styles.removeBtnText}>Quitar foto</Text>
              </Pressable>
            </View>
          ) : (
            <TactilePressable
              onPress={requestImage}
              style={[
                styles.imagePicker,
                { backgroundColor: theme.card, borderColor: theme.line },
              ]}
            >
              <ImagePlus size={18} color={theme.tint} />
              <Text style={[styles.imagePickerText, { color: theme.ink }]}>
                Adjuntar imagen (opcional)
              </Text>
            </TactilePressable>
          )}
        </SmoothReveal>

        <TactilePressable
          disabled={loading}
          onPress={handleSubmit}
          style={[styles.submitBtn, loading && { opacity: 0.55 }]}
        >
          {loading ? (
            <ActivityIndicator color={VisitmePalette.yellowInk} />
          ) : (
            <>
              <Text style={styles.submitText}>Enviar mensaje</Text>
              <ArrowUpRight
                size={17}
                color={VisitmePalette.yellowInk}
                strokeWidth={2.5}
              />
            </>
          )}
        </TactilePressable>
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  sheetBg: {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 8,
    gap: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  title: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 23,
    letterSpacing: -0.6,
  },
  subtitle: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 3,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 99,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  label: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13.5,
  },
  textArea: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    minHeight: 130,
    fontFamily: VisitmeFonts.medium,
    fontSize: 14.5,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  helper: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 11.5,
  },
  errorText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 12,
    color: VisitmePalette.danger,
  },
  imagePicker: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    borderRadius: 18,
    borderWidth: 1.5,
    borderStyle: "dashed",
    minHeight: 54,
  },
  imagePickerText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 14,
  },
  imagePreview: {
    borderRadius: 22,
    overflow: "hidden",
    position: "relative",
  },
  previewImg: {
    width: "100%",
    height: 180,
  },
  removeBtn: {
    position: "absolute",
    top: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(13, 34, 69, 0.78)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  removeBtnText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 12,
    color: "#FFFFFF",
  },
  submitBtn: {
    backgroundColor: VisitmePalette.yellow,
    minHeight: 52,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  submitText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 15,
    color: VisitmePalette.yellowInk,
  },
});

export default memo(FeedbackPanel);
