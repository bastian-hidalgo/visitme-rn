import { SmoothReveal } from "@/components/resident/MotionPrimitives";
import { VisitmeFonts, VisitmePalette } from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetBackdropProps,
} from "@gorhom/bottom-sheet";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import {
  Check,
  CheckCircle2,
  Clock,
  Package,
  PenLine,
  X,
} from "lucide-react-native";
import React, { forwardRef, useCallback } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export type PackageStatusLabel =
  | "Recibida"
  | "Retirada"
  | "Esperando"
  | "Anulada";

export type PackageDetailSheetProps = {
  imageUrl: string;
  status: PackageStatusLabel;
  apartment?: string;
  date: string;
  receivedAtLabel?: string;
  receivedRelativeLabel?: string;
  pickedUpAtLabel?: string | null;
  pickedUpRelativeLabel?: string | null;
  signatureImageUrl?: string | null;
  signatureCompleted?: boolean;
  detailDescription?: string;
  onClose?: () => void;
};

export const PackageDetailSheet = forwardRef<
  BottomSheetModal,
  PackageDetailSheetProps
>(
  (
    {
      imageUrl,
      status,
      apartment,
      date,
      receivedAtLabel,
      receivedRelativeLabel,
      pickedUpAtLabel,
      pickedUpRelativeLabel,
      signatureImageUrl,
      signatureCompleted,
      detailDescription,
      onClose,
    },
    ref,
  ) => {
    const theme = useVisitmeTheme();
    const insets = useSafeAreaInsets();

    const renderBackdrop = useCallback(
      (props: BottomSheetBackdropProps) => (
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

    const handleDismiss = useCallback(() => {
      onClose?.();
    }, [onClose]);

    const handleClosePress = () => {
      if (ref && typeof ref !== "function" && ref.current) {
        ref.current.dismiss();
      } else {
        onClose?.();
      }
    };

    const isPickedUp =
      status === "Retirada" || Boolean(pickedUpAtLabel || signatureCompleted);
    const isCancelled = status === "Anulada";

    const statusBadgeStyle = isPickedUp
      ? { bg: VisitmePalette.emerald, ink: "#FFFFFF" }
      : isCancelled
        ? { bg: VisitmePalette.danger, ink: "#FFFFFF" }
        : { bg: VisitmePalette.cobalt, ink: "#FFFFFF" };

    const normalizedApartment = apartment
      ? apartment.toLowerCase().startsWith("departamento") ||
        apartment.toLowerCase().startsWith("depto")
        ? apartment
        : `Departamento ${apartment}`
      : "Tu departamento";

    return (
      <BottomSheetModal
        ref={ref}
        index={0}
        snapPoints={["90%"]}
        enablePanDownToClose
        backdropComponent={renderBackdrop}
        backgroundStyle={[
          styles.sheetBackground,
          { backgroundColor: theme.background },
        ]}
        handleIndicatorStyle={[
          styles.handleIndicator,
          {
            backgroundColor:
              theme.mode === "dark"
                ? "rgba(255,255,255,0.22)"
                : "rgba(13,34,69,0.18)",
          },
        ]}
        onDismiss={handleDismiss}
        animateOnMount
        stackBehavior="push"
      >
        <BottomSheetScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + 28, 40) },
          ]}
        >
          {/* Tactile Photo Hero */}
          <SmoothReveal distance={10}>
            <View style={styles.photoCard}>
              <Image
                source={{ uri: imageUrl }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                transition={250}
              />
              <LinearGradient
                colors={[
                  "rgba(13, 34, 69, 0.22)",
                  "rgba(13, 34, 69, 0.08)",
                  "rgba(13, 34, 69, 0.88)",
                ]}
                locations={[0, 0.42, 1]}
                style={StyleSheet.absoluteFill}
              />

              <View style={styles.photoTopRow}>
                <View
                  style={[
                    styles.statusPill,
                    { backgroundColor: statusBadgeStyle.bg },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      { color: statusBadgeStyle.ink },
                    ]}
                  >
                    {status}
                  </Text>
                </View>

                <Pressable
                  onPress={handleClosePress}
                  accessibilityLabel="Cerrar detalle"
                  hitSlop={10}
                  style={styles.closeBtn}
                >
                  <X size={18} color="#FFFFFF" />
                </Pressable>
              </View>

              <View style={styles.photoBottom}>
                <Text style={styles.photoTitle}>{normalizedApartment}</Text>
                {Boolean(date) && <Text style={styles.photoDate}>{date}</Text>}
              </View>
            </View>
          </SmoothReveal>

          {/* Summary Guidance Card */}
          <SmoothReveal delay={50} distance={10}>
            <View
              style={[
                styles.infoBanner,
                {
                  backgroundColor: isPickedUp
                    ? theme.badgeOkBg
                    : VisitmePalette.yellowCard,
                },
              ]}
            >
              <View
                style={[
                  styles.infoIcon,
                  {
                    backgroundColor: isPickedUp
                      ? "rgba(14, 159, 110, 0.16)"
                      : "rgba(13, 34, 69, 0.10)",
                  },
                ]}
              >
                {isPickedUp ? (
                  <CheckCircle2 size={20} color={theme.badgeOkInk} />
                ) : (
                  <Package size={20} color={VisitmePalette.navy} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.infoTitle,
                    {
                      color: isPickedUp
                        ? theme.badgeOkInk
                        : VisitmePalette.navy,
                    },
                  ]}
                >
                  {detailDescription ||
                    (isPickedUp
                      ? "Entrega completada"
                      : "Lista para retirar en conserjería")}
                </Text>
                <Text
                  style={[
                    styles.infoSub,
                    {
                      color: isPickedUp
                        ? theme.badgeOkInk
                        : "rgba(13, 34, 69, 0.78)",
                    },
                  ]}
                >
                  {isPickedUp
                    ? "Esta encomienda ya fue retirada y firmada en portería."
                    : "Acércate a conserjería e indica tu número de departamento para retirar."}
                </Text>
              </View>
            </View>
          </SmoothReveal>

          {/* Custody Timeline Card */}
          <SmoothReveal delay={95} distance={12}>
            <View
              style={[
                styles.card,
                { backgroundColor: theme.card, borderColor: theme.line },
              ]}
            >
              <View style={styles.cardHeaderRow}>
                <Clock size={16} color={theme.tint} />
                <Text style={[styles.cardTitle, { color: theme.ink }]}>
                  Seguimiento de custodia
                </Text>
              </View>

              <View style={styles.timeline}>
                {/* Step 1: Received */}
                <View style={styles.timelineRow}>
                  <View style={styles.railCol}>
                    <View style={styles.dotDone} />
                    <View
                      style={[
                        styles.railLine,
                        { backgroundColor: theme.line },
                      ]}
                    />
                  </View>
                  <View style={styles.timelineContent}>
                    <Text style={[styles.stepLabel, { color: theme.ink }]}>
                      Llegó a conserjería
                    </Text>
                    <Text style={[styles.stepValue, { color: theme.muted }]}>
                      {receivedAtLabel || "Sin registro"}
                    </Text>
                    {Boolean(receivedRelativeLabel) && (
                      <Text style={[styles.stepHint, { color: theme.muted }]}>
                        {receivedRelativeLabel}
                      </Text>
                    )}
                  </View>
                </View>

                {/* Step 2: Picked up or pending */}
                <View style={styles.timelineRow}>
                  <View style={styles.railCol}>
                    {isPickedUp ? (
                      <View style={styles.dotEmerald}>
                        <Check size={10} color="#FFFFFF" strokeWidth={3} />
                      </View>
                    ) : (
                      <View style={styles.dotPending} />
                    )}
                  </View>
                  <View style={styles.timelineContent}>
                    <Text style={[styles.stepLabel, { color: theme.ink }]}>
                      {isPickedUp
                        ? "Retirada por el residente"
                        : "Pendiente de retiro"}
                    </Text>
                    <Text style={[styles.stepValue, { color: theme.muted }]}>
                      {pickedUpAtLabel || "Disponible en portería"}
                    </Text>
                    {Boolean(pickedUpRelativeLabel) && (
                      <Text style={[styles.stepHint, { color: theme.muted }]}>
                        {pickedUpRelativeLabel}
                      </Text>
                    )}
                  </View>
                </View>
              </View>
            </View>
          </SmoothReveal>

          {/* Signature Card */}
          <SmoothReveal delay={140} distance={12}>
            <View
              style={[
                styles.card,
                { backgroundColor: theme.card, borderColor: theme.line },
              ]}
            >
              <View style={styles.cardHeaderRow}>
                <PenLine size={16} color={theme.tint} />
                <Text style={[styles.cardTitle, { color: theme.ink }]}>
                  Firma de recepción
                </Text>
              </View>

              {signatureCompleted ? (
                <View
                  style={[
                    styles.signatureBoxSigned,
                    { backgroundColor: theme.badgeOkBg },
                  ]}
                >
                  {signatureImageUrl ? (
                    <Image
                      source={{ uri: signatureImageUrl }}
                      style={styles.signatureImage}
                      contentFit="contain"
                    />
                  ) : (
                    <Text
                      style={[
                        styles.signatureConfirmed,
                        { color: theme.badgeOkInk },
                      ]}
                    >
                      Firma confirmada
                    </Text>
                  )}
                  <Text
                    style={[
                      styles.signatureCaption,
                      { color: theme.badgeOkInk },
                    ]}
                  >
                    Firma registrada al retirar
                  </Text>
                </View>
              ) : (
                <View
                  style={[
                    styles.signaturePlaceholder,
                    {
                      backgroundColor: theme.cardSubtle,
                      borderColor: theme.line,
                    },
                  ]}
                >
                  <PenLine size={20} color={theme.muted} />
                  <Text
                    style={[styles.signaturePendingTitle, { color: theme.ink }]}
                  >
                    Firma pendiente
                  </Text>
                  <Text
                    style={[styles.signaturePendingSub, { color: theme.muted }]}
                  >
                    Se solicitará al retirar en conserjería
                  </Text>
                </View>
              )}
            </View>
          </SmoothReveal>
        </BottomSheetScrollView>
      </BottomSheetModal>
    );
  },
);

PackageDetailSheet.displayName = "PackageDetailSheet";

const styles = StyleSheet.create({
  sheetBackground: {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
  },
  handleIndicator: {
    width: 40,
    height: 4,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 8,
    gap: 14,
  },
  photoCard: {
    height: 236,
    borderRadius: 26,
    overflow: "hidden",
    justifyContent: "space-between",
    padding: 16,
    backgroundColor: VisitmePalette.navy,
  },
  photoTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  statusPillText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 12,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 99,
    backgroundColor: "rgba(13, 34, 69, 0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  photoBottom: {
    gap: 2,
  },
  photoTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 22,
    letterSpacing: -0.5,
    color: "#FFFFFF",
  },
  photoDate: {
    fontFamily: VisitmeFonts.semibold,
    fontSize: 13,
    color: "rgba(255,255,255,0.86)",
  },
  infoBanner: {
    borderRadius: 22,
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  infoIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  infoTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 14.5,
  },
  infoSub: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 2,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  cardTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 15,
  },
  timeline: {
    gap: 4,
  },
  timelineRow: {
    flexDirection: "row",
    gap: 12,
  },
  railCol: {
    width: 18,
    alignItems: "center",
  },
  dotDone: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: VisitmePalette.cobalt,
    marginTop: 3,
  },
  dotEmerald: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: VisitmePalette.emerald,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  dotPending: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: VisitmePalette.coral,
    marginTop: 3,
  },
  railLine: {
    width: 2,
    flex: 1,
    minHeight: 28,
    marginVertical: 4,
    borderRadius: 1,
  },
  timelineContent: {
    flex: 1,
    paddingBottom: 14,
    gap: 2,
  },
  stepLabel: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 14,
  },
  stepValue: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 13,
  },
  stepHint: {
    fontFamily: VisitmeFonts.regular,
    fontSize: 11.5,
  },
  signatureBoxSigned: {
    borderRadius: 18,
    padding: 16,
    alignItems: "center",
    gap: 10,
  },
  signatureImage: {
    width: "100%",
    height: 110,
  },
  signatureConfirmed: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 15,
  },
  signatureCaption: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 12,
  },
  signaturePlaceholder: {
    borderRadius: 18,
    borderWidth: 1.5,
    borderStyle: "dashed",
    paddingVertical: 22,
    paddingHorizontal: 16,
    alignItems: "center",
    gap: 5,
  },
  signaturePendingTitle: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 14,
    marginTop: 2,
  },
  signaturePendingSub: {
    fontFamily: VisitmeFonts.regular,
    fontSize: 12.5,
    textAlign: "center",
  },
});
