import { useResidentContext } from "@/components/contexts/ResidentContext";
import {
  AnimatedSegmentedControl,
  SmoothReveal,
  SmoothTabScreen,
  TactilePressable,
  VisitmeSkeleton,
} from "@/components/resident/MotionPrimitives";
import { ReservationDetailSheet } from "@/components/resident/ReservationDetailSheet";
import {
  VisitmeFonts,
  VisitmePalette,
  VisitmePieces,
} from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import { supabase } from "@/lib/supabase";
import { getTZ } from "@/lib/time";
import { formatReservationDate, reservationDateKey, reservationTodayKey } from "@/lib/reservation-date";
import type { Reservation } from "@/types/reservation";
import {
  formatTimeRange,
  STUDY_THERAPY_CODE,
} from "@/utils/commonSpaceSchedule";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { ArrowUpRight, Calendar, ChevronRight } from "lucide-react-native";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type FilterTab = "upcoming" | "history";

const isActiveStatus = (status?: string | null) =>
  status === "agendado" || status === "activo";

export default function ReservationsTabScreen() {
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    reservations,
    residentDepartments,
    selectedDepartmentId,
    fetchReservations,
    loadingReservations,
  } = useResidentContext();

  const [filter, setFilter] = useState<FilterTab>("upcoming");
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<Reservation | null>(null);
  const sheetRef = useRef<BottomSheetModal>(null);

  useEffect(() => {
    void fetchReservations(true);
  }, [fetchReservations]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await fetchReservations(true);
    } finally {
      setRefreshing(false);
    }
  }, [fetchReservations]);

  const filteredByUnit = useMemo(() => {
    if (selectedDepartmentId === "all") return reservations;
    return reservations.filter((r) => r.department_id === selectedDepartmentId);
  }, [reservations, selectedDepartmentId]);

  const todayStr = reservationTodayKey(new Date(), getTZ());

  const upcomingList = useMemo(
    () =>
      filteredByUnit
        .filter((r) => isActiveStatus(r.status) && reservationDateKey(r.date) >= todayStr)
        .sort((a, b) => reservationDateKey(a.date).localeCompare(reservationDateKey(b.date))),
    [filteredByUnit, todayStr],
  );

  const historyList = useMemo(
    () =>
      filteredByUnit
        .filter((r) => !isActiveStatus(r.status) || reservationDateKey(r.date) < todayStr)
        .sort((a, b) => reservationDateKey(b.date).localeCompare(reservationDateKey(a.date))),
    [filteredByUnit, todayStr],
  );

  const activeList = filter === "upcoming" ? upcomingList : historyList;

  const activeUnitLabel = useMemo(() => {
    if (selectedDepartmentId !== "all") {
      return (
        residentDepartments.find((d) => d.department_id === selectedDepartmentId)
          ?.label || "Mi depto"
      );
    }
    return residentDepartments.length === 1
      ? residentDepartments[0].label
      : "Todas";
  }, [residentDepartments, selectedDepartmentId]);

  useEffect(() => {
    if (!selected) return;
    const frame = requestAnimationFrame(() => {
      sheetRef.current?.present();
    });
    return () => cancelAnimationFrame(frame);
  }, [selected]);

  const openReservation = (item: Reservation) => {
    void Haptics.selectionAsync();
    if ((item as any).requires_consent && !item.resident_consent_given) {
      router.push(`/reservations/consent/${item.id}` as never);
      return;
    }
    if (selected?.id === item.id) {
      sheetRef.current?.present();
    } else {
      setSelected(item);
    }
  };

  const formatSlot = (item: Reservation) => {
    if (item.start_time && item.end_time) {
      return formatTimeRange(item.start_time, item.end_time);
    }
    if (item.block === "morning") return "Mañana · 08:00 – 14:00";
    if (item.block === "afternoon") return "Tarde · 15:00 – 21:00";
    return "Bloque reservado";
  };

  const getBadge = (item: Reservation) => {
    if (item.status === "cancelado") {
      return {
        label: "Cancelada",
        bg: "rgba(220,38,38,0.12)",
        ink: VisitmePalette.danger,
      };
    }
    if (reservationDateKey(item.date) < todayStr || item.status === "expirado") {
      return {
        label: "Finalizada",
        bg: theme.segmentedTrack,
        ink: theme.muted,
      };
    }
    return {
      label: "Confirmada",
      bg: theme.badgeOkBg,
      ink: theme.badgeOkInk,
    };
  };

  return (
    <SmoothTabScreen style={[styles.root, { backgroundColor: theme.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 14,
          paddingHorizontal: 18,
          paddingBottom: insets.bottom + 116,
          gap: 16,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.tint}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.ink }]}>Reservas</Text>
          <View
            style={[
              styles.unitPill,
              { backgroundColor: theme.card, borderColor: theme.line },
            ]}
          >
            <Text style={[styles.unitPillText, { color: theme.ink }]}>
              {activeUnitLabel}
            </Text>
          </View>
        </View>

        {/* Tactile Doorway Hero CTA */}
        <SmoothReveal delay={40} distance={12}>
          <TactilePressable
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push("/reservations/new");
            }}
            style={styles.heroCard}
          >
          <Image
            source={
              upcomingList.length > 0
                ? VisitmePieces.reservationsBook
                : VisitmePieces.doorwayKeyhole
            }
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            contentPosition={upcomingList.length > 0 ? "center" : "right"}
          />
          <LinearGradient
            colors={["rgba(13,34,69,0.28)", "rgba(13,34,69,0.92)"]}
            locations={[0.1, 0.9]}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.heroInner}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroTitle}>Reservar espacio común</Text>
              <Text style={styles.heroSub}>
                Quincho, sala de eventos y espacios de tu comunidad
              </Text>
            </View>
            <View style={styles.heroYellowBtn}>
              <Text style={styles.heroYellowBtnText}>Nueva</Text>
              <ArrowUpRight size={15} color={VisitmePalette.yellowInk} strokeWidth={2.5} />
            </View>
          </View>
        </TactilePressable>
        </SmoothReveal>

        {/* Native Sliding Segmented Control */}
        <SmoothReveal delay={90} distance={10}>
          <AnimatedSegmentedControl
            value={filter}
            onChange={setFilter}
            options={[
              { key: "upcoming", label: `Próximas (${upcomingList.length})` },
              { key: "history", label: `Historial (${historyList.length})` },
            ]}
          />
        </SmoothReveal>

        {/* Reservations List */}
        {loadingReservations ? (
          <View
            style={[
              styles.listCard,
              { backgroundColor: theme.card, borderColor: theme.line },
            ]}
          >
            {[0, 1, 2].map((i) => (
              <View
                key={i}
                style={[
                  styles.row,
                  i < 2 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: theme.line,
                  },
                ]}
              >
                <View style={{ flex: 1, gap: 7 }}>
                  <VisitmeSkeleton
                    height={15}
                    borderRadius={7}
                    style={{ width: "62%" }}
                  />
                  <VisitmeSkeleton
                    height={12}
                    borderRadius={6}
                    style={{ width: "48%" }}
                  />
                </View>
                <VisitmeSkeleton
                  height={24}
                  borderRadius={99}
                  style={{ width: 78 }}
                />
              </View>
            ))}
          </View>
        ) : activeList.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: theme.card, borderColor: theme.line },
            ]}
          >
            <View
              style={[
                styles.emptyIcon,
                { backgroundColor: theme.cardSubtle },
              ]}
            >
              <Calendar size={22} color={theme.tint} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.ink }]}>
              {filter === "upcoming"
                ? "Sin reservas próximas"
                : "Sin historial aún"}
            </Text>
            <Text style={[styles.emptySub, { color: theme.muted }]}>
              {filter === "upcoming"
                ? "Cuando agendes un espacio común, aparecerá aquí con su pase y detalles."
                : "Aquí verás tus reservas pasadas o canceladas."}
            </Text>
          </View>
        ) : (
          <View
            style={[
              styles.listCard,
              { backgroundColor: theme.card, borderColor: theme.line },
            ]}
          >
            {activeList.map((item, idx) => {
              const badge = getBadge(item);
              const dateText = item.date
                ? formatReservationDate(item.date, "ddd D MMM")
                : "";
              return (
                <TactilePressable
                  key={item.id}
                  scaleTo={0.985}
                  accessibilityRole="button"
                  onPress={() => openReservation(item)}
                  style={[
                    styles.row,
                    idx < activeList.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: theme.line,
                    },
                  ]}
                >
                  <View pointerEvents="none" style={{ flex: 1 }}>
                    <Text
                      numberOfLines={1}
                      style={[styles.rowTitle, { color: theme.ink }]}
                    >
                      {item.common_space_name || "Espacio común"}
                    </Text>
                    <Text style={[styles.rowSub, { color: theme.muted }]}>
                      {dateText} · {formatSlot(item)}
                    </Text>
                    {item.booking_type_code === STUDY_THERAPY_CODE ? (
                      <View style={styles.studyTherapyBadge}>
                        <Text style={styles.studyTherapyBadgeText}>
                          Estudio o terapia · Gratis
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <View
                    pointerEvents="none"
                    style={[styles.badge, { backgroundColor: badge.bg }]}
                  >
                    <Text style={[styles.badgeText, { color: badge.ink }]}>
                      {badge.label}
                    </Text>
                  </View>
                  <ChevronRight size={17} color={theme.muted} />
                </TactilePressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      <ReservationDetailSheet
        ref={sheetRef}
        reservation={selected as any}
        onClose={() => setSelected(null)}
        onCancelReservation={async (resId, reason) => {
          const { error } = await supabase
            .from("common_space_reservations")
            .update({ status: "cancelado", cancellation_reason: reason })
            .eq("id", resId);
          if (!error) {
            sheetRef.current?.dismiss();
            setSelected(null);
            await fetchReservations(true);
          }
        }}
        onDownloadCalendar={async () => {}}
      />
    </SmoothTabScreen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 30,
    letterSpacing: -0.9,
  },
  unitPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  unitPillText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 12.5,
  },
  heroCard: {
    height: 156,
    borderRadius: 26,
    overflow: "hidden",
    justifyContent: "flex-end",
    padding: 18,
    backgroundColor: VisitmePalette.navy,
  },
  heroInner: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 12,
  },
  heroTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 19,
    color: "#FFFFFF",
    letterSpacing: -0.4,
  },
  heroSub: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 12.5,
    color: "rgba(255,255,255,0.82)",
    marginTop: 3,
  },
  heroYellowBtn: {
    backgroundColor: VisitmePalette.yellow,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  heroYellowBtnText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 13,
    color: VisitmePalette.yellowInk,
  },
  segmented: {
    flexDirection: "row",
    borderRadius: 16,
    padding: 4,
    gap: 4,
  },
  segItem: {
    flex: 1,
    minHeight: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  segText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13,
  },
  listCard: {
    borderRadius: 24,
    borderWidth: 1,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 15,
    minHeight: 66,
  },
  rowTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 15,
  },
  rowSub: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 12.5,
    marginTop: 2,
  },
  studyTherapyBadge: {
    alignSelf: "flex-start",
    marginTop: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "#d1fae5",
  },
  studyTherapyBadgeText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 11,
    color: "#065f46",
  },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 11,
  },
  emptyCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 16,
  },
  emptySub: {
    fontFamily: VisitmeFonts.regular,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
  },
});
