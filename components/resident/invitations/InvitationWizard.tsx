import { useResidentContext } from "@/components/contexts/ResidentContext";
import {
  AnimatedSegmentedControl,
  SmoothReveal,
  TactilePressable,
  VisitmeSkeleton,
} from "@/components/resident/MotionPrimitives";
import { VisitmeLockMark } from "@/components/resident/VisitmeLockMark";
import { env } from "@/constants/env";
import {
  getVisitQrPayload,
  VisitmeFonts,
  VisitmePalette,
} from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import { dayjs, now } from "@/lib/time";
import { useUser } from "@/providers/user-provider";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import {
  ArrowUpRight,
  CalendarDays,
  Car,
  Check,
  ChevronLeft,
  Copy,
  Minus,
  Plus,
  QrCode,
  User,
} from "lucide-react-native";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import QRCode from "react-native-qrcode-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";
import { useDepartments } from "./hooks/useDepartments";
import { useInvitationCreator } from "./hooks/useInvitationCreator";
import { useInvitationForm } from "./hooks/useInvitationForm";
import { useNotificationSound } from "./hooks/useNotificationSound";

const DATE_INPUT_FORMAT = env.datetimeFormat || "YYYY-MM-DD HH:mm";

function InvitationWizard({ onExit }: { onExit?: () => void }) {
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();
  const { id: userId, communityId, name: residentName } = useUser();
  const { fetchVisits, selectedDepartmentId: ctxDeptId } = useResidentContext();

  const { departments, loading, error, reload } = useDepartments(
    userId,
    communityId,
  );
  const {
    form,
    setForm,
    errors: formErrors,
    setErrors: setFormErrors,
    validate,
  } = useInvitationForm();
  const { play } = useNotificationSound();
  const { create } = useInvitationCreator({
    communityId,
    userId,
    residentName,
  });

  const [selectedDepartmentId, setSelectedDepartmentId] = useState<
    string | null
  >(null);
  const [success, setSuccess] = useState<{
    code: string;
    secret_code: string | null;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showExpectedPicker, setShowExpectedPicker] = useState(false);

  // Default to peatonal so single-screen flow is ready immediately
  useEffect(() => {
    if (!form.type) {
      setForm((prev: any) => ({ ...prev, type: "peatonal" }));
    }
  }, [form.type, setForm]);

  // Auto-preselect department from context or first available
  useEffect(() => {
    if (departments.length === 0) return;
    if (
      selectedDepartmentId &&
      departments.some((d) => d.id === selectedDepartmentId)
    ) {
      return;
    }
    const fromCtx =
      ctxDeptId && ctxDeptId !== "all"
        ? departments.find((d) => d.id === ctxDeptId)
        : null;
    setSelectedDepartmentId(fromCtx?.id ?? departments[0].id);
  }, [ctxDeptId, departments, selectedDepartmentId]);

  const selectedDepartment = useMemo(
    () => departments.find((d) => d.id === selectedDepartmentId) ?? null,
    [departments, selectedDepartmentId],
  );

  const expectedAtDate = useMemo(() => {
    const parsed = dayjs(form.expectedAt);
    return parsed.isValid() ? parsed.toDate() : now().toDate();
  }, [form.expectedAt]);

  const visitType = (form.type || "peatonal") as "peatonal" | "vehicular";
  const guestsCount = Math.max(1, Number(form.guests) || 1);

  const handleSubmit = async () => {
    if (!selectedDepartment) {
      Toast.show({
        type: "error",
        text1: "Sin departamento habilitado",
        text2: "Contacta a administración para verificar tu unidad.",
      });
      return;
    }
    if (!validate()) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }

    try {
      setSubmitting(true);
      const created = await create(
        { ...form, type: visitType },
        selectedDepartment,
      );
      if (!created?.code) {
        throw new Error("No se recibió el código de la invitación.");
      }
      void play();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSuccess(created);
      void fetchVisits(true);
    } catch (e: any) {
      Toast.show({
        type: "error",
        text1: "No se pudo crear la invitación",
        text2: e?.message || "Intenta nuevamente en unos segundos.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // ============ SUCCESS: DEEP NAVY QR PASS ============
  if (success) {
    const qrUrl = getVisitQrPayload(success.code);
    const shareWhatsApp = async () => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const secretLine = success.secret_code
        ? `\nCódigo de respaldo: *${success.secret_code}*`
        : "";
      const msg = `Hola ${form.visitorName.trim()}, aquí tienes tu pase de acceso Visitme:\n${qrUrl}${secretLine}`;
      const wa = `https://wa.me/?text=${encodeURIComponent(msg)}`;
      const supported = await Linking.canOpenURL(wa);
      if (supported) {
        await Linking.openURL(wa);
      } else {
        await Clipboard.setStringAsync(qrUrl);
        Toast.show({ type: "success", text1: "Enlace copiado" });
      }
    };

    const copyCode = async () => {
      const val = success.secret_code || success.code;
      await Clipboard.setStringAsync(val);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Toast.show({ type: "success", text1: "Código copiado", text2: val });
    };

    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: VisitmePalette.navy }}
        contentContainerStyle={[
          styles.successContainer,
          { paddingBottom: Math.max(insets.bottom + 24, 36) },
        ]}
      >
        <SmoothReveal distance={12}>
          <View style={styles.passBadgeRow}>
            <VisitmeLockMark size={19} />
            <Text style={styles.passBadgeText}>
              Pase generado · {selectedDepartment?.label || "Tu depto"}
            </Text>
          </View>

          <Text style={styles.passVisitorName}>{form.visitorName.trim()}</Text>
          <Text style={styles.passVisitorMeta}>
            {visitType === "vehicular" ? "Vehicular" : "Peatonal"}
            {visitType === "vehicular" && form.licensePlate.trim()
              ? ` · ${form.licensePlate.trim().toUpperCase()}`
              : ""}
            {` · ${guestsCount} ${guestsCount === 1 ? "persona" : "personas"}`}
          </Text>
        </SmoothReveal>

        <SmoothReveal delay={70} distance={16}>
          <View style={styles.qrTicket}>
            <QRCode
              value={qrUrl}
              size={200}
              color={VisitmePalette.navy}
              backgroundColor="#FFFFFF"
              quietZone={6}
            />
            <View style={styles.offlineBadge}>
              <View style={styles.offlineDot} />
              <Text style={styles.offlineText}>Disponible sin conexión</Text>
            </View>
          </View>
        </SmoothReveal>

        <SmoothReveal delay={130} distance={12} style={{ gap: 12 }}>
          <TactilePressable onPress={copyCode} style={styles.codePill}>
            <Text style={styles.codeLabel}>Código de respaldo</Text>
            <View style={styles.codeRight}>
              <Text style={styles.codeValue}>
                {success.secret_code || success.code}
              </Text>
              <Copy size={16} color="#A7C0E6" />
            </View>
          </TactilePressable>

          <TactilePressable onPress={shareWhatsApp} style={styles.yellowBtn}>
            <Text style={styles.yellowBtnText}>Compartir por WhatsApp</Text>
            <ArrowUpRight
              size={17}
              color={VisitmePalette.yellowInk}
              strokeWidth={2.5}
            />
          </TactilePressable>

          <Pressable onPress={onExit} style={styles.doneLink}>
            <Text style={styles.doneLinkText}>Listo, volver a visitas</Text>
          </Pressable>
        </SmoothReveal>
      </ScrollView>
    );
  }

  // ============ MAIN CREATION FORM ============
  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: theme.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={onExit}
          accessibilityLabel="Volver"
          hitSlop={10}
          style={[
            styles.backBtn,
            { backgroundColor: theme.card, borderColor: theme.line },
          ]}
        >
          <ChevronLeft size={20} color={theme.ink} />
        </Pressable>

        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.ink }]}>
            Nueva invitación
          </Text>
          <Text style={[styles.subtitle, { color: theme.muted }]}>
            {selectedDepartment?.label || "Genera un pase con QR al instante"}
          </Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 110, 130) },
        ]}
      >
        {loading ? (
          <View style={{ gap: 14 }}>
            <VisitmeSkeleton height={48} borderRadius={16} />
            <VisitmeSkeleton height={220} borderRadius={24} />
          </View>
        ) : error ? (
          <View
            style={[
              styles.card,
              { backgroundColor: theme.card, borderColor: theme.line },
            ]}
          >
            <Text style={[styles.errorText, { color: VisitmePalette.danger }]}>
              {error}
            </Text>
            <TactilePressable
              onPress={reload}
              style={[styles.retryBtn, { backgroundColor: VisitmePalette.navy }]}
            >
              <Text style={styles.retryBtnText}>Reintentar</Text>
            </TactilePressable>
          </View>
        ) : (
          <>
            {/* Multi-unit selector (only when >1 department) */}
            {departments.length > 1 && (
              <SmoothReveal delay={20} distance={10}>
                <Text style={[styles.sectionLabel, { color: theme.muted }]}>
                  Departamento
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.deptRow}
                >
                  {departments.map((dept) => {
                    const active = dept.id === selectedDepartmentId;
                    return (
                      <Pressable
                        key={dept.id}
                        onPress={() => {
                          void Haptics.selectionAsync();
                          setSelectedDepartmentId(dept.id);
                        }}
                        style={[
                          styles.deptChip,
                          {
                            backgroundColor: active
                              ? VisitmePalette.navy
                              : theme.card,
                            borderColor: active
                              ? VisitmePalette.navy
                              : theme.line,
                          },
                        ]}
                      >
                        {active && <Check size={14} color="#FFFFFF" />}
                        <Text
                          style={[
                            styles.deptChipText,
                            { color: active ? "#FFFFFF" : theme.ink },
                          ]}
                        >
                          {dept.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </SmoothReveal>
            )}

            {/* Sliding Visit Type Control */}
            <SmoothReveal delay={45} distance={10}>
              <Text style={[styles.sectionLabel, { color: theme.muted }]}>
                Tipo de acceso
              </Text>
              <AnimatedSegmentedControl
                value={visitType}
                onChange={(next) =>
                  setForm((prev: any) => ({ ...prev, type: next }))
                }
                options={[
                  { key: "peatonal", label: "Peatonal" },
                  { key: "vehicular", label: "Vehicular" },
                ]}
              />
            </SmoothReveal>

            {/* Tactile Form Card */}
            <SmoothReveal delay={90} distance={12}>
              <View
                style={[
                  styles.card,
                  { backgroundColor: theme.card, borderColor: theme.line },
                ]}
              >
                {/* Visitor Name */}
                <View style={styles.field}>
                  <Text style={[styles.label, { color: theme.ink }]}>
                    Nombre del invitado
                  </Text>
                  <View
                    style={[
                      styles.inputWrap,
                      {
                        backgroundColor: theme.cardSubtle,
                        borderColor: formErrors.visitorName
                          ? VisitmePalette.danger
                          : theme.line,
                      },
                    ]}
                  >
                    <User size={17} color={theme.muted} />
                    <TextInput
                      placeholder="Ej. Camila Rojas"
                      placeholderTextColor={theme.muted}
                      value={form.visitorName}
                      onChangeText={(text) => {
                        setForm((prev: any) => ({ ...prev, visitorName: text }));
                        if (formErrors.visitorName) {
                          setFormErrors((prev) => ({
                            ...prev,
                            visitorName: "",
                          }));
                        }
                      }}
                      style={[styles.input, { color: theme.ink }]}
                      returnKeyType="next"
                    />
                  </View>
                  {Boolean(formErrors.visitorName) && (
                    <Text style={styles.fieldError}>
                      {formErrors.visitorName}
                    </Text>
                  )}
                </View>

                {/* License Plate (Vehicular only) */}
                {visitType === "vehicular" && (
                  <SmoothReveal distance={8}>
                    <View style={styles.field}>
                      <Text style={[styles.label, { color: theme.ink }]}>
                        Patente del vehículo
                      </Text>
                      <View
                        style={[
                          styles.inputWrap,
                          {
                            backgroundColor: theme.cardSubtle,
                            borderColor: theme.line,
                          },
                        ]}
                      >
                        <Car size={17} color={theme.muted} />
                        <TextInput
                          placeholder="Ej. ABCD12"
                          placeholderTextColor={theme.muted}
                          autoCapitalize="characters"
                          value={form.licensePlate}
                          onChangeText={(text) =>
                            setForm((prev: any) => ({
                              ...prev,
                              licensePlate: text.toUpperCase(),
                            }))
                          }
                          style={[styles.input, { color: theme.ink }]}
                        />
                      </View>
                    </View>
                  </SmoothReveal>
                )}

                {/* Expected Date & Time */}
                <View style={styles.field}>
                  <Text style={[styles.label, { color: theme.ink }]}>
                    Fecha y hora estimada
                  </Text>
                  <Pressable
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setShowExpectedPicker((v) => !v);
                    }}
                    style={[
                      styles.inputWrap,
                      {
                        backgroundColor: theme.cardSubtle,
                        borderColor: theme.line,
                      },
                    ]}
                  >
                    <CalendarDays size={17} color={theme.tint} />
                    <Text style={[styles.dateValue, { color: theme.ink }]}>
                      {dayjs(expectedAtDate).format("ddd D MMM · HH:mm")}
                    </Text>
                  </Pressable>

                  {showExpectedPicker && (
                    <DateTimePicker
                      value={expectedAtDate}
                      mode="datetime"
                      display={Platform.OS === "ios" ? "spinner" : "default"}
                      minimumDate={now().subtract(10, "minute").toDate()}
                      onChange={(_, date) => {
                        if (Platform.OS !== "ios") setShowExpectedPicker(false);
                        if (date) {
                          setForm((prev: any) => ({
                            ...prev,
                            expectedAt: dayjs(date).format(DATE_INPUT_FORMAT),
                          }));
                        }
                      }}
                    />
                  )}
                </View>

                {/* Guests Stepper */}
                <View style={styles.stepperRow}>
                  <View>
                    <Text style={[styles.label, { color: theme.ink }]}>
                      Personas
                    </Text>
                    <Text style={[styles.helper, { color: theme.muted }]}>
                      Incluyendo al invitado principal
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.stepper,
                      {
                        backgroundColor: theme.cardSubtle,
                        borderColor: theme.line,
                      },
                    ]}
                  >
                    <Pressable
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setForm((prev: any) => ({
                          ...prev,
                          guests: String(Math.max(1, guestsCount - 1)),
                        }));
                      }}
                      hitSlop={8}
                      style={styles.stepBtn}
                    >
                      <Minus size={16} color={theme.ink} />
                    </Pressable>
                    <Text style={[styles.stepVal, { color: theme.ink }]}>
                      {guestsCount}
                    </Text>
                    <Pressable
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setForm((prev: any) => ({
                          ...prev,
                          guests: String(Math.min(20, guestsCount + 1)),
                        }));
                      }}
                      hitSlop={8}
                      style={styles.stepBtn}
                    >
                      <Plus size={16} color={theme.ink} />
                    </Pressable>
                  </View>
                </View>

                {/* Optional Contact */}
                <View style={styles.field}>
                  <Text style={[styles.label, { color: theme.ink }]}>
                    Contacto{" "}
                    <Text style={{ color: theme.muted, fontWeight: "400" }}>
                      (opcional)
                    </Text>
                  </Text>
                  <View
                    style={[
                      styles.inputWrap,
                      {
                        backgroundColor: theme.cardSubtle,
                        borderColor: theme.line,
                      },
                    ]}
                  >
                    <TextInput
                      placeholder="+56 9 1234 5678"
                      placeholderTextColor={theme.muted}
                      keyboardType="phone-pad"
                      value={form.contact}
                      onChangeText={(text) =>
                        setForm((prev: any) => ({ ...prev, contact: text }))
                      }
                      style={[styles.input, { color: theme.ink }]}
                    />
                  </View>
                </View>
              </View>
            </SmoothReveal>
          </>
        )}
      </ScrollView>

      {/* Sticky Sunny Yellow CTA */}
      {!loading && !error && (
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
            onPress={handleSubmit}
            disabled={submitting}
            style={[styles.yellowBtn, submitting && { opacity: 0.6 }]}
          >
            {submitting ? (
              <ActivityIndicator color={VisitmePalette.yellowInk} />
            ) : (
              <>
                <QrCode
                  size={17}
                  color={VisitmePalette.yellowInk}
                  strokeWidth={2.3}
                />
                <Text style={styles.yellowBtnText}>Generar pase QR</Text>
                <ArrowUpRight
                  size={17}
                  color={VisitmePalette.yellowInk}
                  strokeWidth={2.5}
                />
              </>
            )}
          </TactilePressable>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 14,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 99,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 24,
    letterSpacing: -0.6,
  },
  subtitle: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 13,
    marginTop: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    gap: 16,
  },
  sectionLabel: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 12.5,
    marginBottom: 8,
    paddingLeft: 4,
  },
  deptRow: {
    gap: 8,
    paddingBottom: 2,
  },
  deptChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  deptChipText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 16,
  },
  field: {
    gap: 7,
  },
  label: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13.5,
  },
  helper: {
    fontFamily: VisitmeFonts.regular,
    fontSize: 12,
    marginTop: 1,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    minHeight: 50,
  },
  input: {
    flex: 1,
    fontFamily: VisitmeFonts.semibold,
    fontSize: 15,
    paddingVertical: 10,
  },
  dateValue: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 14.5,
  },
  fieldError: {
    fontFamily: VisitmeFonts.semibold,
    fontSize: 12,
    color: VisitmePalette.danger,
  },
  stepperRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    padding: 4,
    gap: 8,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 99,
    alignItems: "center",
    justifyContent: "center",
  },
  stepVal: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 15,
    minWidth: 22,
    textAlign: "center",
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
  yellowBtn: {
    backgroundColor: VisitmePalette.yellow,
    minHeight: 52,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  yellowBtnText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 15,
    color: VisitmePalette.yellowInk,
  },
  errorText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 14,
  },
  retryBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
  },
  retryBtnText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13.5,
    color: "#FFFFFF",
  },
  // Success QR Pass styles
  successContainer: {
    paddingHorizontal: 22,
    paddingTop: 22,
    gap: 20,
  },
  passBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginBottom: 10,
  },
  miniLock: {
    width: 19,
    height: 22,
    borderRadius: 7,
    backgroundColor: VisitmePalette.coral,
    alignItems: "center",
    justifyContent: "center",
  },
  miniLockHole: {
    width: 5,
    height: 8,
    borderRadius: 3,
    backgroundColor: VisitmePalette.navy,
  },
  passBadgeText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13,
    color: "#93B2E1",
  },
  passVisitorName: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 28,
    letterSpacing: -0.7,
    color: "#FFFFFF",
    textAlign: "center",
  },
  passVisitorMeta: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 13.5,
    color: "#A7C0E6",
    textAlign: "center",
    marginTop: 4,
  },
  qrTicket: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: "center",
    gap: 14,
  },
  offlineBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: VisitmePalette.emeraldSoft,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  offlineDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: VisitmePalette.emerald,
  },
  offlineText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 11.5,
    color: VisitmePalette.emeraldInk,
  },
  codePill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(255,255,255,0.1)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    borderRadius: 18,
    paddingHorizontal: 16,
    minHeight: 52,
  },
  codeLabel: {
    fontFamily: VisitmeFonts.semibold,
    fontSize: 13,
    color: "#A7C0E6",
  },
  codeRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  codeValue: {
    fontFamily: VisitmeFonts.mono,
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 1.4,
    color: "#FFFFFF",
  },
  doneLink: {
    alignItems: "center",
    paddingVertical: 10,
  },
  doneLinkText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 14,
    color: "#93B2E1",
  },
});

export default InvitationWizard;
