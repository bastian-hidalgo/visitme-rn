import {
  SmoothReveal,
  TactilePressable,
} from "@/components/resident/MotionPrimitives";
import {
  VisitmeFonts,
  VisitmePalette,
  VisitmePieces,
} from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import getUrlImageFromStorage from "@/lib/getUrlImageFromStorage";
import { getTZ } from "@/lib/time";
import { formatReservationDate, reservationDateKey, reservationTodayKey } from "@/lib/reservation-date";
import { type ReservationWithWeather } from "@/lib/useWeatherForReservations";
import {
  formatTimeRange,
  STUDY_THERAPY_CODE,
} from "@/utils/commonSpaceSchedule";
import {
  BottomSheetBackdrop,
  BottomSheetFooter,
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetTextInput,
  type BottomSheetBackdropProps,
  type BottomSheetFooterProps,
} from "@gorhom/bottom-sheet";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import {
  Calendar,
  ChevronRight,
  Clock,
  Cloud,
  CloudRain,
  Download,
  Info,
  MapPin,
  ShieldAlert,
  Sun,
  Wallet,
  Wind,
  X,
} from "lucide-react-native";
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export type ReservationDetailSheetProps = {
  reservation: ReservationWithWeather | null;
  onClose: () => void;
  onCancelReservation: (id: string, reason: string) => Promise<void>;
  onDownloadCalendar: (reservation: ReservationWithWeather) => Promise<void>;
  isCancelling?: boolean;
  isDownloading?: boolean;
};

export const ReservationDetailSheet = forwardRef<
  BottomSheetModal,
  ReservationDetailSheetProps
>(
  (
    {
      reservation,
      onClose,
      onCancelReservation,
      onDownloadCalendar,
      isCancelling,
      isDownloading,
    },
    ref,
  ) => {
    const theme = useVisitmeTheme();
    const insets = useSafeAreaInsets();
    const snapPoints = useMemo(() => ["92%"], []);
    const [showCancellationForm, setShowCancellationForm] = useState(false);
    const [justification, setJustification] = useState("");
    const [cancellationError, setCancellationError] = useState("");
    const scrollRef = useRef<any>(null);

    useEffect(() => {
      if (showCancellationForm) {
        setTimeout(() => {
          scrollRef.current?.scrollToEnd({ animated: true });
        }, 300);
      }
    }, [showCancellationForm]);

    const handleDismiss = useCallback(() => {
      onClose();
      setTimeout(() => {
        setShowCancellationForm(false);
        setJustification("");
        setCancellationError("");
      }, 200);
    }, [onClose]);

    const handleClosePress = () => {
      if (ref && typeof ref !== "function" && ref.current) {
        ref.current.dismiss();
      } else {
        onClose();
      }
    };

    const handleConfirmCancel = useCallback(() => {
      if (justification.trim().length < 5) {
        setCancellationError(
          "Ingresa una justificación de al menos 5 caracteres.",
        );
        return;
      }

      if (!reservation?.id) return;
      const reservationId = reservation.id;

      Alert.alert(
        "Confirmar anulación",
        "¿Estás seguro de que deseas anular esta reserva?",
        [
          { text: "Mantener", style: "cancel" },
          {
            text: "Sí, anular",
            style: "destructive",
            onPress: () => onCancelReservation(reservationId, justification),
          },
        ],
      );
    }, [justification, onCancelReservation, reservation]);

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

    const renderFooter = useCallback(
      (props: BottomSheetFooterProps) => (
        <BottomSheetFooter
          {...props}
          bottomInset={Platform.OS === "ios" ? Math.max(insets.bottom, 16) : 12}
        >
          <View
            style={[
              styles.stickyFooter,
              { backgroundColor: theme.background, borderTopColor: theme.line },
            ]}
          >
            <TactilePressable
              style={[styles.confirmCancelBtn, isCancelling && { opacity: 0.5 }]}
              onPress={handleConfirmCancel}
              disabled={isCancelling}
            >
              {isCancelling ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.confirmCancelText}>
                  Confirmar anulación
                </Text>
              )}
            </TactilePressable>
          </View>
        </BottomSheetFooter>
      ),
      [
        handleConfirmCancel,
        insets.bottom,
        isCancelling,
        theme.background,
        theme.line,
      ],
    );

    if (!reservation) return null;

    const today = reservationTodayKey(new Date(), getTZ());
    const dateKey = reservationDateKey(reservation.date);
    const isPast = !!dateKey && dateKey < today;
    const isTodayReservation = dateKey === today;
    const isCancelled = reservation.status === "cancelado";

    const statusBadge = isCancelled
      ? { label: "Cancelada", bg: VisitmePalette.danger, ink: "#FFFFFF" }
      : isPast
        ? { label: "Finalizada", bg: "rgba(13,34,69,0.72)", ink: "#FFFFFF" }
        : { label: "Confirmada", bg: VisitmePalette.emerald, ink: "#FFFFFF" };

    const timeRange =
      (reservation as any).start_time && (reservation as any).end_time
        ? formatTimeRange(
            String((reservation as any).start_time),
            String((reservation as any).end_time),
          )
        : reservation.block === "morning"
          ? "Mañana · 08:00 – 14:00"
          : reservation.block === "afternoon"
            ? "Tarde · 15:00 – 21:00"
            : "Todo el día";

    const isStudyTherapy =
      (reservation as any).booking_type_code === STUDY_THERAPY_CODE;

    const weatherIcon = (() => {
      switch (reservation.weather) {
        case "rainy":
          return <CloudRain size={18} color={theme.tint} />;
        case "cloudy":
          return <Cloud size={18} color={theme.tint} />;
        case "windy":
          return <Wind size={18} color={theme.tint} />;
        default:
          return <Sun size={18} color="#D97706" />;
      }
    })();

    const remoteHeroUrl = reservation.common_space_image_url
      ? getUrlImageFromStorage(
          reservation.common_space_image_url,
          "common-spaces",
        )
      : null;

    const costApplied = Number((reservation as any).cost_applied || 0);
    const isGraceUse = Boolean((reservation as any).is_grace_use);

    return (
      <BottomSheetModal
        ref={ref}
        index={0}
        snapPoints={snapPoints}
        enablePanDownToClose
        backdropComponent={renderBackdrop}
        backgroundStyle={[
          styles.sheetBackground,
          { backgroundColor: theme.background },
        ]}
        handleIndicatorStyle={[
          styles.sheetHandle,
          {
            backgroundColor:
              theme.mode === "dark"
                ? "rgba(255,255,255,0.22)"
                : "rgba(13,34,69,0.18)",
          },
        ]}
        onDismiss={handleDismiss}
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore"
        footerComponent={showCancellationForm ? renderFooter : undefined}
      >
        <BottomSheetScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingBottom: showCancellationForm
                ? Platform.OS === "ios"
                  ? 230
                  : 190
                : Math.max(insets.bottom + 28, 40),
            },
          ]}
        >
          {/* Tactile Photo Hero */}
          <SmoothReveal distance={10}>
            <View style={styles.photoCard}>
              <Image
                source={
                  remoteHeroUrl
                    ? { uri: remoteHeroUrl }
                    : VisitmePieces.reservationsBook
                }
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                transition={300}
              />
              <LinearGradient
                colors={[
                  "rgba(13, 34, 69, 0.22)",
                  "rgba(13, 34, 69, 0.08)",
                  "rgba(13, 34, 69, 0.90)",
                ]}
                locations={[0, 0.42, 1]}
                style={StyleSheet.absoluteFill}
              />

              <View style={styles.photoTopRow}>
                <View
                  style={[
                    styles.statusPill,
                    { backgroundColor: statusBadge.bg },
                  ]}
                >
                  <Text
                    style={[styles.statusPillText, { color: statusBadge.ink }]}
                  >
                    {statusBadge.label}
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
                <Text style={styles.photoTitle}>
                  {reservation.common_space_name ?? "Espacio común"}
                </Text>
                <View style={styles.locationRow}>
                  <MapPin size={13} color="rgba(255,255,255,0.82)" />
                  <Text style={styles.locationText}>
                    Departamento {reservation.department_number ?? "-"}
                  </Text>
                </View>
              </View>
            </View>
          </SmoothReveal>

          {/* Date / Time / Weather Strip */}
          <SmoothReveal delay={45} distance={10}>
            <View style={styles.infoGrid}>
              <View
                style={[
                  styles.infoTile,
                  { backgroundColor: theme.card, borderColor: theme.line },
                ]}
              >
                <Calendar size={18} color={theme.tint} />
                <Text style={[styles.infoTileVal, { color: theme.ink }]}>
                  {formatReservationDate(dateKey, "DD MMM")}
                </Text>
                <Text style={[styles.infoTileLbl, { color: theme.muted }]}>
                  Fecha
                </Text>
              </View>

              <View
                style={[
                  styles.infoTile,
                  { backgroundColor: theme.card, borderColor: theme.line },
                ]}
              >
                <Clock size={18} color={theme.tint} />
                <Text
                  numberOfLines={1}
                  style={[styles.infoTileVal, { color: theme.ink }]}
                >
                  {timeRange}
                </Text>
                <Text style={[styles.infoTileLbl, { color: theme.muted }]}>
                  Horario
                </Text>
              </View>

              <View
                style={[
                  styles.infoTile,
                  { backgroundColor: theme.card, borderColor: theme.line },
                ]}
              >
                {weatherIcon}
                <Text
                  numberOfLines={1}
                  style={[styles.infoTileVal, { color: theme.ink }]}
                >
                  {reservation.weather_description
                    ? reservation.weather_description.split(" ")[0]
                    : "Clima"}
                </Text>
                <Text style={[styles.infoTileLbl, { color: theme.muted }]}>
                  Pronóstico
                </Text>
              </View>
            </View>
          </SmoothReveal>

          {/* Add to Calendar CTA */}
          {!isCancelled && (
            <SmoothReveal delay={80} distance={10}>
              <TactilePressable
                onPress={() => {
                  void Haptics.selectionAsync();
                  void onDownloadCalendar(reservation);
                }}
                disabled={isDownloading}
                style={styles.calendarBtn}
              >
                {isDownloading ? (
                  <ActivityIndicator
                    size="small"
                    color={VisitmePalette.yellowInk}
                  />
                ) : (
                  <Download
                    size={16}
                    color={VisitmePalette.yellowInk}
                    strokeWidth={2.4}
                  />
                )}
                <Text style={styles.calendarBtnText}>
                  Guardar en mi calendario
                </Text>
              </TactilePressable>
            </SmoothReveal>
          )}

          {/* Billing Transparency Card */}
          <SmoothReveal delay={115} distance={12}>
            <View
              style={[
                styles.card,
                { backgroundColor: theme.card, borderColor: theme.line },
              ]}
            >
              <View style={styles.cardHeaderRow}>
                <Wallet size={16} color={theme.tint} />
                <Text style={[styles.cardTitle, { color: theme.ink }]}>
                  Transparencia y cobros
                </Text>
              </View>

              <View style={styles.priceRow}>
                <Text style={[styles.priceLabel, { color: theme.muted }]}>
                  Monto aplicado
                </Text>
                <Text style={[styles.priceValue, { color: theme.ink }]}>
                  {costApplied > 0
                    ? `$${Math.round(costApplied).toLocaleString("es-CL")}`
                    : "Gratis"}
                </Text>
              </View>

              {isStudyTherapy && (
                <View
                  style={[
                    styles.gracePill,
                    { backgroundColor: "#d1fae5" },
                  ]}
                >
                  <View
                    style={[
                      styles.graceDot,
                      { backgroundColor: "#065f46" },
                    ]}
                  />
                  <Text style={[styles.graceText, { color: "#065f46" }]}>
                    Estudio o terapia · Gratis
                  </Text>
                </View>
              )}

              {isGraceUse && !isStudyTherapy && (
                <View
                  style={[
                    styles.gracePill,
                    { backgroundColor: theme.badgeOkBg },
                  ]}
                >
                  <View
                    style={[
                      styles.graceDot,
                      { backgroundColor: theme.badgeOkInk },
                    ]}
                  />
                  <Text style={[styles.graceText, { color: theme.badgeOkInk }]}>
                    Día de gracia utilizado
                  </Text>
                </View>
              )}
            </View>
          </SmoothReveal>

          {/* Cancellation Management Card */}
          {!(isCancelled || isPast) && (
            <SmoothReveal delay={150} distance={12}>
              <View
                style={[
                  styles.card,
                  { backgroundColor: theme.card, borderColor: theme.line },
                ]}
              >
                <Text style={[styles.cardTitle, { color: theme.ink }]}>
                  Gestión
                </Text>

                {!showCancellationForm ? (
                  <Pressable
                    disabled={isTodayReservation}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setShowCancellationForm(true);
                    }}
                    style={({ pressed }) => [
                      styles.cancelRow,
                      { backgroundColor: theme.cardSubtle },
                      isTodayReservation && { opacity: 0.45 },
                      pressed && !isTodayReservation && { opacity: 0.75 },
                    ]}
                  >
                    <View style={styles.cancelIconCircle}>
                      <X size={15} color={VisitmePalette.danger} />
                    </View>
                    <Text style={[styles.cancelRowText, { color: theme.ink }]}>
                      Anular mi reserva
                    </Text>
                    <ChevronRight size={17} color={theme.muted} />
                  </Pressable>
                ) : (
                  <View style={styles.cancelForm}>
                    <View style={styles.cancelFormHead}>
                      <Text
                        style={[styles.cancelFormTitle, { color: theme.ink }]}
                      >
                        Motivo de la anulación
                      </Text>
                      <Pressable
                        onPress={() => setShowCancellationForm(false)}
                        hitSlop={8}
                      >
                        <Text
                          style={[styles.cancelFormClose, { color: theme.tint }]}
                        >
                          Cerrar
                        </Text>
                      </Pressable>
                    </View>

                    <BottomSheetTextInput
                      placeholder="Ej: Ya no podré asistir..."
                      placeholderTextColor={theme.muted}
                      multiline
                      value={justification}
                      onChangeText={(text) => {
                        setJustification(text);
                        if (cancellationError) setCancellationError("");
                      }}
                      style={[
                        styles.cancelInput,
                        {
                          backgroundColor: theme.cardSubtle,
                          borderColor: theme.line,
                          color: theme.ink,
                        },
                      ]}
                      onFocus={() => {
                        setTimeout(() => {
                          scrollRef.current?.scrollToEnd({ animated: true });
                        }, 320);
                      }}
                    />

                    {Boolean(cancellationError) && (
                      <Text style={styles.errorText}>{cancellationError}</Text>
                    )}
                  </View>
                )}

                {isTodayReservation && (
                  <View
                    style={[
                      styles.warningRow,
                      { backgroundColor: theme.cardSubtle },
                    ]}
                  >
                    <Info size={14} color={theme.muted} />
                    <Text style={[styles.warningText, { color: theme.muted }]}>
                      No se pueden anular reservas el mismo día.
                    </Text>
                  </View>
                )}
              </View>
            </SmoothReveal>
          )}

          {/* Cancellation Reason (if already cancelled) */}
          {isCancelled && Boolean(reservation.cancellation_reason) && (
            <SmoothReveal delay={140} distance={10}>
              <View
                style={[
                  styles.reasonCard,
                  { backgroundColor: "rgba(220, 38, 38, 0.08)" },
                ]}
              >
                <ShieldAlert size={18} color={VisitmePalette.danger} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.reasonTitle}>Motivo de la anulación</Text>
                  <Text style={[styles.reasonBody, { color: theme.ink }]}>
                    {reservation.cancellation_reason}
                  </Text>
                </View>
              </View>
            </SmoothReveal>
          )}
        </BottomSheetScrollView>
      </BottomSheetModal>
    );
  },
);

ReservationDetailSheet.displayName = "ReservationDetailSheet";

const styles = StyleSheet.create({
  sheetBackground: {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
  },
  sheetHandle: {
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
    gap: 4,
  },
  photoTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 23,
    letterSpacing: -0.5,
    color: "#FFFFFF",
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  locationText: {
    fontFamily: VisitmeFonts.semibold,
    fontSize: 13,
    color: "rgba(255,255,255,0.86)",
  },
  infoGrid: {
    flexDirection: "row",
    gap: 10,
  },
  infoTile: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: "center",
    gap: 5,
  },
  infoTileVal: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 13,
    textAlign: "center",
  },
  infoTileLbl: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 11,
  },
  calendarBtn: {
    backgroundColor: VisitmePalette.yellow,
    borderRadius: 999,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  calendarBtnText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 14,
    color: VisitmePalette.yellowInk,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 12,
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
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  priceLabel: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 13.5,
  },
  priceValue: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 19,
    letterSpacing: -0.4,
  },
  gracePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  graceDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  graceText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 12,
  },
  cancelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
    minHeight: 50,
  },
  cancelIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(220, 38, 38, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  cancelRowText: {
    flex: 1,
    fontFamily: VisitmeFonts.bold,
    fontSize: 14,
  },
  cancelForm: {
    gap: 10,
  },
  cancelFormHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cancelFormTitle: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13.5,
  },
  cancelFormClose: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13,
  },
  cancelInput: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 88,
    fontFamily: VisitmeFonts.medium,
    fontSize: 14.5,
    textAlignVertical: "top",
  },
  errorText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 12,
    color: VisitmePalette.danger,
  },
  warningRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  warningText: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 12,
    flex: 1,
  },
  reasonCard: {
    borderRadius: 20,
    padding: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  reasonTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 13,
    color: VisitmePalette.danger,
  },
  reasonBody: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 13.5,
    lineHeight: 19,
  },
  stickyFooter: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  confirmCancelBtn: {
    backgroundColor: VisitmePalette.danger,
    minHeight: 50,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmCancelText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 14.5,
    color: "#FFFFFF",
  },
});
