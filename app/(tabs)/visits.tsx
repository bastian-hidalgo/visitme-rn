import { useResidentContext } from "@/components/contexts/ResidentContext";
import {
  SmoothReveal,
  SmoothTabScreen,
  TactilePressable,
  VisitmeSkeleton,
} from "@/components/resident/MotionPrimitives";
import {
  VisitItem,
  VisitPassSheet,
} from "@/components/resident/VisitPassSheet";
import { VisitmeLockMark } from "@/components/resident/VisitmeLockMark";
import { VisitmeFonts, VisitmePalette } from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { ArrowUpRight, Car, ChevronRight, QrCode, User } from "lucide-react-native";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function VisitsTabScreen() {
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    visits,
    residentDepartments,
    selectedDepartmentId,
    fetchVisits,
    revokeVisit,
    loadingVisits,
  } = useResidentContext();

  const [refreshing, setRefreshing] = useState(false);
  const [selectedVisit, setSelectedVisit] = useState<VisitItem | null>(null);

  useEffect(() => {
    void fetchVisits(true);
  }, [fetchVisits]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await fetchVisits(true);
    } finally {
      setRefreshing(false);
    }
  }, [fetchVisits]);

  const filteredVisits = useMemo(() => {
    if (selectedDepartmentId === "all") return visits;
    return visits.filter((v) => v.department_id === selectedDepartmentId);
  }, [visits, selectedDepartmentId]);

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
          <Text style={[styles.title, { color: theme.ink }]}>Visitas</Text>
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

        {/* Deep Navy QR Hero CTA */}
        <SmoothReveal delay={40} distance={12}>
        <View style={styles.heroCard}>
          <View style={styles.heroCopy}>
            <View style={styles.passTag}>
              <VisitmeLockMark size={18} />
              <Text style={styles.passTagText}>Pases con QR nativo</Text>
            </View>
            <Text style={styles.heroTitle}>Invita en 5 segundos</Text>
            <Text style={styles.heroSub}>
              Genera un pase QR listo para compartir por WhatsApp y escanear en portería.
            </Text>
          </View>

          <TactilePressable
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push("/invitations/new");
            }}
            style={styles.primaryCta}
          >
            <QrCode size={17} color={VisitmePalette.yellowInk} strokeWidth={2.3} />
            <Text style={styles.primaryCtaText}>Invitar con QR</Text>
            <ArrowUpRight size={16} color={VisitmePalette.yellowInk} strokeWidth={2.5} />
          </TactilePressable>
        </View>
        </SmoothReveal>

        {/* Visits List */}
        {loadingVisits ? (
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
                <VisitmeSkeleton
                  height={42}
                  borderRadius={14}
                  style={{ width: 42 }}
                />
                <View style={{ flex: 1, gap: 7 }}>
                  <VisitmeSkeleton
                    height={15}
                    borderRadius={7}
                    style={{ width: "58%" }}
                  />
                  <VisitmeSkeleton
                    height={12}
                    borderRadius={6}
                    style={{ width: "44%" }}
                  />
                </View>
                <VisitmeSkeleton
                  height={26}
                  borderRadius={99}
                  style={{ width: 64 }}
                />
              </View>
            ))}
          </View>
        ) : filteredVisits.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: theme.card, borderColor: theme.line },
            ]}
          >
            <View
              style={[styles.emptyIcon, { backgroundColor: theme.cardSubtle }]}
            >
              <QrCode size={22} color={theme.tint} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.ink }]}>
              Sin invitaciones recientes
            </Text>
            <Text style={[styles.emptySub, { color: theme.muted }]}>
              Crea un pase QR para tus visitas peatonales o vehiculares y compártelo al instante.
            </Text>
          </View>
        ) : (
          <View
            style={[
              styles.listCard,
              { backgroundColor: theme.card, borderColor: theme.line },
            ]}
          >
            {filteredVisits.map((item, idx) => {
              const isCancelled = item.status === "cancelled";
              const isVehicular = item.type === "vehicular";
              return (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setSelectedVisit(item as VisitItem);
                  }}
                  style={({ pressed }) => [
                    styles.row,
                    idx < filteredVisits.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: theme.line,
                    },
                    pressed && { opacity: 0.72 },
                  ]}
                >
                  <View
                    style={[
                      styles.rowIcon,
                      {
                        backgroundColor: isCancelled
                          ? "rgba(220,38,38,0.1)"
                          : theme.cardSubtle,
                      },
                    ]}
                  >
                    {isVehicular ? (
                      <Car
                        size={19}
                        color={isCancelled ? VisitmePalette.danger : theme.tint}
                      />
                    ) : (
                      <User
                        size={19}
                        color={isCancelled ? VisitmePalette.danger : theme.tint}
                      />
                    )}
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.rowTitle,
                        { color: theme.ink },
                        isCancelled && {
                          textDecorationLine: "line-through",
                          opacity: 0.6,
                        },
                      ]}
                    >
                      {item.visitor_name || "Visita"}
                    </Text>
                    <Text style={[styles.rowSub, { color: theme.muted }]}>
                      {isVehicular ? "Vehicular" : "Peatonal"}
                      {item.license_plate ? ` · ${item.license_plate}` : ""}
                      {item.scheduled_at ? ` · ${item.scheduled_at}` : ""}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.qrChip,
                      {
                        backgroundColor: isCancelled
                          ? "rgba(220,38,38,0.12)"
                          : theme.badgeWaitBg,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.qrChipText,
                        {
                          color: isCancelled
                            ? VisitmePalette.danger
                            : theme.badgeWaitInk,
                        },
                      ]}
                    >
                      {isCancelled ? "Revocada" : "Ver QR"}
                    </Text>
                  </View>
                  <ChevronRight size={17} color={theme.muted} />
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      <VisitPassSheet
        visit={selectedVisit}
        visible={Boolean(selectedVisit)}
        onClose={() => setSelectedVisit(null)}
        onRevoke={revokeVisit}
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
    backgroundColor: VisitmePalette.navy,
    borderRadius: 28,
    padding: 20,
    gap: 16,
  },
  heroCopy: { gap: 6 },
  passTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  miniLock: {
    width: 18,
    height: 20,
    borderRadius: 6,
    backgroundColor: VisitmePalette.coral,
    alignItems: "center",
    justifyContent: "center",
  },
  miniLockHole: {
    width: 5,
    height: 7,
    borderRadius: 3,
    backgroundColor: VisitmePalette.navy,
  },
  passTagText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 12,
    color: "#93B2E1",
  },
  heroTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 22,
    letterSpacing: -0.5,
    color: "#FFFFFF",
  },
  heroSub: {
    fontFamily: VisitmeFonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: "rgba(255,255,255,0.78)",
  },
  primaryCta: {
    backgroundColor: VisitmePalette.yellow,
    borderRadius: 999,
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  primaryCtaText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 14.5,
    color: VisitmePalette.yellowInk,
  },
  listCard: {
    borderRadius: 24,
    borderWidth: 1,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    minHeight: 68,
  },
  rowIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 15,
  },
  rowSub: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 12,
    marginTop: 2,
  },
  qrChip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  qrChipText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 11.5,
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
