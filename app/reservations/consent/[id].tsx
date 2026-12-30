import {
  SmoothReveal,
  TactilePressable,
} from "@/components/resident/MotionPrimitives";
import { VisitmeLockMark } from "@/components/resident/VisitmeLockMark";
import { VisitmeFonts, VisitmePalette } from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import { supabase } from "@/lib/supabase";
import { format } from "@/lib/time";
import { formatReservationDate } from "@/lib/reservation-date";
import * as Haptics from "expo-haptics";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  Check,
  ChevronLeft,
  FileText,
  ShieldAlert,
} from "lucide-react-native";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function ConsentSignatureScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();

  const [reservation, setReservation] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!id) return;
    const fetchReservation = async () => {
      try {
        setLoading(true);
        const { data, error } = await supabase
          .from("common_space_reservations")
          .select(
            `
            *,
            common_spaces (
              name,
              consent_text,
              requires_consent
            )
          `,
          )
          .eq("id", id)
          .single();

        if (error) throw error;
        setReservation(data);
        if (data.resident_consent_given) {
          setAccepted(true);
        }
      } catch (error) {
        console.error("Error fetching reservation for consent:", error);
      } finally {
        setLoading(false);
      }
    };
    void fetchReservation();
  }, [id]);

  const handleAccept = async () => {
    if (!accepted || updating) return;

    try {
      setUpdating(true);
      const { error } = await supabase
        .from("common_space_reservations")
        .update({
          resident_consent_given: true,
          consent_timestamp: new Date().toISOString(),
        })
        .eq("id", id);

      if (error) throw error;

      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSuccess(true);
      setTimeout(() => {
        router.replace("/(tabs)/reservations");
      }, 1600);
    } catch (error) {
      console.error("Error updating consent:", error);
      setUpdating(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="light" translucent />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.tint} />
        </View>
      ) : !reservation ? (
        <View style={styles.center}>
          <Text style={[styles.errorText, { color: theme.ink }]}>
            No se encontró la reserva.
          </Text>
          <TactilePressable
            style={[styles.backBtn, { backgroundColor: theme.card }]}
            onPress={() => router.back()}
          >
            <Text style={[styles.backBtnText, { color: theme.ink }]}>
              Volver
            </Text>
          </TactilePressable>
        </View>
      ) : success ? (
        <View style={styles.successWrap}>
          <SmoothReveal distance={16}>
            <View style={styles.successCircle}>
              <Check size={48} color="#FFFFFF" strokeWidth={3} />
            </View>
          </SmoothReveal>
          <SmoothReveal delay={80} distance={10}>
            <Text style={[styles.successTitle, { color: theme.ink }]}>
              Consentimiento aceptado
            </Text>
            <Text style={[styles.successSub, { color: theme.muted }]}>
              Tu reserva quedó lista para el check-in.
            </Text>
          </SmoothReveal>
        </View>
      ) : (
        <>
          {/* Deep Navy Header */}
          <View style={[styles.hero, { paddingTop: insets.top + 12 }]}>
            <View style={styles.heroTop}>
              <Pressable
                onPress={() => router.back()}
                style={styles.heroBack}
                accessibilityLabel="Volver"
              >
                <ChevronLeft size={20} color="#FFFFFF" />
              </Pressable>
              <View style={styles.heroBadge}>
                <VisitmeLockMark size={16} />
                <Text style={styles.heroBadgeText}>
                  {formatReservationDate(reservation.date)}
                </Text>
              </View>
              <View style={{ width: 38 }} />
            </View>
            <Text style={styles.heroTitle}>Firma de consentimiento</Text>
            <Text style={styles.heroSub}>
              {reservation.common_spaces?.name || "Espacio común"}
            </Text>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {!reservation.resident_consent_given ? (
              <SmoothReveal delay={40} distance={10}>
                <View style={styles.warningBox}>
                  <ShieldAlert size={18} color={VisitmePalette.coral} />
                  <Text style={styles.warningText}>
                    Esta aceptación es obligatoria para iniciar tu reserva.
                  </Text>
                </View>
              </SmoothReveal>
            ) : (
              <View style={styles.acceptedPill}>
                <Check size={15} color={VisitmePalette.emeraldInk} />
                <Text style={styles.acceptedText}>
                  Aceptado el{" "}
                  {reservation.consent_timestamp
                    ? format(
                        reservation.consent_timestamp,
                        "DD/MM/YYYY [a las] HH:mm",
                      )
                    : "fecha registrada"}
                </Text>
              </View>
            )}

            <SmoothReveal delay={90} distance={12}>
              <View
                style={[
                  styles.legalCard,
                  { backgroundColor: theme.card, borderColor: theme.line },
                ]}
              >
                <View style={styles.legalHeader}>
                  <View
                    style={[
                      styles.legalIcon,
                      { backgroundColor: theme.cardSubtle },
                    ]}
                  >
                    <FileText size={18} color={theme.tint} />
                  </View>
                  <Text style={[styles.legalTitle, { color: theme.ink }]}>
                    Términos de uso y responsabilidad
                  </Text>
                </View>
                <View
                  style={[styles.divider, { backgroundColor: theme.line }]}
                />
                <Text style={[styles.consentText, { color: theme.muted }]}>
                  {reservation.common_spaces?.consent_text ||
                    "No se han definido términos para este espacio."}
                </Text>
              </View>
            </SmoothReveal>
          </ScrollView>

          <View
            style={[
              styles.footer,
              {
                backgroundColor: theme.card,
                borderTopColor: theme.line,
                paddingBottom: Math.max(insets.bottom + 12, 22),
              },
            ]}
          >
            {!reservation.resident_consent_given ? (
              <>
                <Pressable
                  style={styles.checkboxRow}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setAccepted(!accepted);
                  }}
                >
                  <View
                    style={[
                      styles.checkbox,
                      { borderColor: theme.muted },
                      accepted && styles.checkboxActive,
                    ]}
                  >
                    {accepted && (
                      <Check size={14} color="#FFFFFF" strokeWidth={3} />
                    )}
                  </View>
                  <Text style={[styles.checkboxLabel, { color: theme.ink }]}>
                    He leído y acepto los términos y condiciones de este espacio.
                  </Text>
                </Pressable>

                <TactilePressable
                  onPress={handleAccept}
                  disabled={!accepted || updating}
                  style={[
                    styles.submitBtn,
                    (!accepted || updating) && { opacity: 0.45 },
                  ]}
                >
                  {updating ? (
                    <ActivityIndicator color={VisitmePalette.yellowInk} />
                  ) : (
                    <Text style={styles.submitBtnText}>
                      Confirmar y aceptar
                    </Text>
                  )}
                </TactilePressable>
              </>
            ) : (
              <TactilePressable
                style={[styles.submitBtn, { backgroundColor: VisitmePalette.navy }]}
                onPress={() => router.replace("/(tabs)/reservations")}
              >
                <Text style={[styles.submitBtnText, { color: "#FFFFFF" }]}>
                  Volver a mis reservas
                </Text>
              </TactilePressable>
            )}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 14,
  },
  hero: {
    backgroundColor: VisitmePalette.navy,
    paddingHorizontal: 20,
    paddingBottom: 22,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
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
  heroBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "rgba(255,255,255,0.12)",
    paddingVertical: 6,
    paddingLeft: 8,
    paddingRight: 12,
    borderRadius: 999,
  },
  miniLock: {
    width: 16,
    height: 18,
    borderRadius: 6,
    backgroundColor: VisitmePalette.coral,
    alignItems: "center",
    justifyContent: "center",
  },
  miniLockHole: {
    width: 4,
    height: 6,
    borderRadius: 2,
    backgroundColor: VisitmePalette.navy,
  },
  heroBadgeText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 12,
    color: "#FFFFFF",
  },
  heroTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 24,
    letterSpacing: -0.6,
    color: "#FFFFFF",
  },
  heroSub: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 14,
    color: "#93B2E1",
    marginTop: 2,
  },
  scrollContent: {
    padding: 18,
    gap: 14,
    paddingBottom: 32,
  },
  warningBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(230,90,59,0.12)",
    borderRadius: 18,
    padding: 14,
  },
  warningText: {
    flex: 1,
    fontFamily: VisitmeFonts.bold,
    fontSize: 13,
    color: VisitmePalette.coral,
  },
  acceptedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    alignSelf: "flex-start",
    backgroundColor: VisitmePalette.emeraldSoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  acceptedText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 12.5,
    color: VisitmePalette.emeraldInk,
  },
  legalCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
  },
  legalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 14,
  },
  legalIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  legalTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 15,
    flex: 1,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginBottom: 14,
  },
  consentText: {
    fontFamily: VisitmeFonts.regular,
    fontSize: 14.5,
    lineHeight: 23,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 14,
  },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxActive: {
    backgroundColor: VisitmePalette.navy,
    borderColor: VisitmePalette.navy,
  },
  checkboxLabel: {
    flex: 1,
    fontFamily: VisitmeFonts.semibold,
    fontSize: 13.5,
    lineHeight: 19,
  },
  submitBtn: {
    backgroundColor: VisitmePalette.yellow,
    minHeight: 52,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  submitBtnText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 15,
    color: VisitmePalette.yellowInk,
  },
  successWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    gap: 18,
  },
  successCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: VisitmePalette.emerald,
    alignItems: "center",
    justifyContent: "center",
  },
  successTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 24,
    textAlign: "center",
    letterSpacing: -0.5,
  },
  successSub: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 14.5,
    textAlign: "center",
    marginTop: 6,
  },
  errorText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 15,
  },
  backBtn: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 999,
  },
  backBtnText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 14,
  },
});
