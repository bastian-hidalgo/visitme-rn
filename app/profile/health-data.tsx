import {
  SmoothReveal,
  TactilePressable,
  VisitmeSkeleton,
} from "@/components/resident/MotionPrimitives";
import { VisitmeFonts, VisitmePalette } from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import { supabase } from "@/lib/supabase";
import { useUser } from "@/providers/user-provider";
import * as Haptics from "expo-haptics";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Check, ChevronLeft, HeartPulse, Shield } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function HealthDataScreen() {
  const router = useRouter();
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();
  const { id } = useUser();

  const [electro, setElectro] = useState(false);
  const [mobility, setMobility] = useState(false);
  const [notes, setNotes] = useState("");
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    void (async () => {
      const { data } = await supabase
        .from("resident_profiles")
        .select("is_electro_dependent, has_reduced_mobility, additional_notes")
        .eq("user_id", id)
        .maybeSingle();
      if (data) {
        setElectro(Boolean(data.is_electro_dependent));
        setMobility(Boolean(data.has_reduced_mobility));
        setNotes(data.additional_notes ?? "");
      }
      setLoading(false);
    })();
  }, [id]);

  const hasSensitiveData = electro || mobility || notes.trim().length > 0;

  const save = async () => {
    if (!id) return;
    if (hasSensitiveData && !consent) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert(
        "Consentimiento requerido",
        "Debes autorizar expresamente el tratamiento de estos datos para emergencias.",
      );
      return;
    }
    setSaving(true);
    const { error } = await (supabase.from("resident_profiles") as any).upsert(
      {
        user_id: id,
        is_electro_dependent: electro,
        has_reduced_mobility: mobility,
        additional_notes: notes.trim() || null,
        health_consent_at: hasSensitiveData ? new Date().toISOString() : null,
      },
      { onConflict: "user_id" },
    );
    setSaving(false);
    if (error) {
      Alert.alert("Error", "No pudimos guardar tu ficha.");
    } else {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert("Listo", "Ficha de emergencia actualizada.");
      router.back();
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: theme.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="light" translucent />

      {/* Deep Navy Hero */}
      <View style={[styles.hero, { paddingTop: insets.top + 12 }]}>
        <View style={styles.heroTop}>
          <Pressable
            onPress={() => router.back()}
            accessibilityLabel="Volver"
            hitSlop={10}
            style={styles.heroBack}
          >
            <ChevronLeft size={20} color="#FFFFFF" />
          </Pressable>
          <View style={styles.heroPill}>
            <HeartPulse size={13} color={VisitmePalette.coral} />
            <Text style={styles.heroPillText}>Uso exclusivo auxilio</Text>
          </View>
        </View>
        <Text style={styles.heroTitle}>Datos de emergencia</Text>
        <Text style={styles.heroSub}>
          Información opcional para priorizar asistencia con conserjería y bomberos.
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + 100, 120) },
        ]}
      >
        {loading ? (
          <View style={{ gap: 14 }}>
            <VisitmeSkeleton height={76} borderRadius={20} />
            <VisitmeSkeleton height={230} borderRadius={24} />
          </View>
        ) : (
          <>
            <SmoothReveal delay={30} distance={10}>
              <View
                style={[
                  styles.noticeBox,
                  { backgroundColor: theme.badgeWaitBg },
                ]}
              >
                <Shield size={18} color={theme.badgeWaitInk} />
                <Text
                  style={[styles.noticeText, { color: theme.badgeWaitInk }]}
                >
                  Estos datos son voluntarios y solo se muestran ante una
                  emergencia real en tu edificio.
                </Text>
              </View>
            </SmoothReveal>

            <SmoothReveal delay={75} distance={12}>
              <View
                style={[
                  styles.card,
                  { backgroundColor: theme.card, borderColor: theme.line },
                ]}
              >
                <View
                  style={[
                    styles.switchRow,
                    {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: theme.line,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: theme.ink }]}>
                      Soy electrodependiente
                    </Text>
                    <Text style={[styles.rowSub, { color: theme.muted }]}>
                      Prioridad ante cortes de suministro eléctrico
                    </Text>
                  </View>
                  <Switch
                    value={electro}
                    onValueChange={(v) => {
                      void Haptics.selectionAsync();
                      setElectro(v);
                    }}
                    trackColor={{
                      true: VisitmePalette.cobalt,
                      false: "rgba(100,116,139,0.28)",
                    }}
                    thumbColor="#FFFFFF"
                  />
                </View>

                <View
                  style={[
                    styles.switchRow,
                    {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: theme.line,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: theme.ink }]}>
                      Movilidad reducida
                    </Text>
                    <Text style={[styles.rowSub, { color: theme.muted }]}>
                      Asistencia prioritaria en evacuaciones
                    </Text>
                  </View>
                  <Switch
                    value={mobility}
                    onValueChange={(v) => {
                      void Haptics.selectionAsync();
                      setMobility(v);
                    }}
                    trackColor={{
                      true: VisitmePalette.cobalt,
                      false: "rgba(100,116,139,0.28)",
                    }}
                    thumbColor="#FFFFFF"
                  />
                </View>

                <View style={styles.notesWrap}>
                  <Text style={[styles.rowTitle, { color: theme.ink }]}>
                    Información adicional
                  </Text>
                  <TextInput
                    value={notes}
                    onChangeText={setNotes}
                    multiline
                    placeholder="Indica solo lo necesario para una emergencia"
                    placeholderTextColor={theme.muted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: theme.cardSubtle,
                        borderColor: theme.line,
                        color: theme.ink,
                      },
                    ]}
                  />
                </View>
              </View>
            </SmoothReveal>

            {hasSensitiveData && (
              <SmoothReveal delay={110} distance={10}>
                <Pressable
                  style={[
                    styles.consentCard,
                    { backgroundColor: theme.card, borderColor: theme.line },
                  ]}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setConsent((v) => !v);
                  }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: consent }}
                >
                  <View
                    style={[
                      styles.checkbox,
                      { borderColor: theme.muted },
                      consent && styles.checkboxActive,
                    ]}
                  >
                    {consent && (
                      <Check size={14} color="#FFFFFF" strokeWidth={3} />
                    )}
                  </View>
                  <Text style={[styles.consentText, { color: theme.ink }]}>
                    <Text style={{ fontFamily: VisitmeFonts.extrabold }}>
                      Consentimiento explícito (Art. 16):{" "}
                    </Text>
                    Autorizo el uso de estos datos exclusivamente para auxilio y
                    priorización en emergencias.
                  </Text>
                </Pressable>
              </SmoothReveal>
            )}
          </>
        )}
      </ScrollView>

      {!loading && (
        <View
          style={[
            styles.stickyFooter,
            {
              backgroundColor: theme.background,
              borderTopColor: theme.line,
              paddingBottom: Math.max(insets.bottom + 12, 20),
            },
          ]}
        >
          <TactilePressable
            onPress={save}
            disabled={saving}
            style={[styles.saveBtn, saving && { opacity: 0.55 }]}
          >
            {saving ? (
              <ActivityIndicator color={VisitmePalette.yellowInk} />
            ) : (
              <Text style={styles.saveBtnText}>Guardar ficha</Text>
            )}
          </TactilePressable>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hero: {
    backgroundColor: VisitmePalette.navy,
    paddingHorizontal: 20,
    paddingBottom: 24,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  heroBack: {
    width: 38,
    height: 38,
    borderRadius: 99,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.12)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  heroPillText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 12,
    color: "#FFFFFF",
  },
  heroTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 28,
    letterSpacing: -0.7,
    color: "#FFFFFF",
  },
  heroSub: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 13.5,
    color: "#93B2E1",
    marginTop: 4,
    lineHeight: 19,
  },
  content: {
    padding: 18,
    gap: 15,
  },
  noticeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 18,
    padding: 14,
  },
  noticeText: {
    flex: 1,
    fontFamily: VisitmeFonts.semibold,
    fontSize: 12.5,
    lineHeight: 18,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    overflow: "hidden",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  rowTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 14.5,
  },
  rowSub: {
    fontFamily: VisitmeFonts.regular,
    fontSize: 12,
    marginTop: 2,
  },
  notesWrap: {
    padding: 16,
    gap: 9,
  },
  input: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    minHeight: 96,
    textAlignVertical: "top",
    fontFamily: VisitmeFonts.medium,
    fontSize: 14.5,
  },
  consentCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    borderRadius: 20,
    borderWidth: 1,
    padding: 15,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checkboxActive: {
    backgroundColor: VisitmePalette.navy,
    borderColor: VisitmePalette.navy,
  },
  consentText: {
    flex: 1,
    fontFamily: VisitmeFonts.medium,
    fontSize: 13,
    lineHeight: 19,
  },
  stickyFooter: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  saveBtn: {
    backgroundColor: VisitmePalette.yellow,
    minHeight: 52,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtnText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 15,
    color: VisitmePalette.yellowInk,
  },
});
