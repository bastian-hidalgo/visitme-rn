import { useResidentContext } from "@/components/contexts/ResidentContext";
import {
  AnimatedSegmentedControl,
  SmoothReveal,
  SmoothTabScreen,
  VisitmeSkeleton,
} from "@/components/resident/MotionPrimitives";
import { PackageDetailSheet } from "@/components/resident/PackageDetailSheet";
import {
  VisitmeFonts,
  VisitmePalette,
  VisitmePieces,
} from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import getUrlImageFromStorage from "@/lib/getUrlImageFromStorage";
import { format, fromNow } from "@/lib/time";
import type { Parcel } from "@/types/parcel";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { ChevronRight, Package } from "lucide-react-native";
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

type ParcelFilter = "waiting" | "picked_up" | "all";

export default function PackagesTabScreen() {
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();
  const {
    packages,
    residentDepartments,
    selectedDepartmentId,
    fetchPackages,
    loadingPackages,
  } = useResidentContext();

  const [filter, setFilter] = useState<ParcelFilter>("waiting");
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<Parcel | null>(null);
  const sheetRef = useRef<BottomSheetModal>(null);

  useEffect(() => {
    void fetchPackages(true);
  }, [fetchPackages]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await fetchPackages(true);
    } finally {
      setRefreshing(false);
    }
  }, [fetchPackages]);

  const unitPackages = useMemo(() => {
    if (selectedDepartmentId === "all") return packages;
    return packages.filter((p) => p.department_id === selectedDepartmentId);
  }, [packages, selectedDepartmentId]);

  const waitingList = useMemo(
    () =>
      unitPackages.filter(
        (p) => p.status === "pending" || p.status === "received",
      ),
    [unitPackages],
  );

  const pickedUpList = useMemo(
    () => unitPackages.filter((p) => p.status === "picked_up"),
    [unitPackages],
  );

  const displayedList =
    filter === "waiting"
      ? waitingList
      : filter === "picked_up"
        ? pickedUpList
        : unitPackages;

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

  const latestWaiting = waitingList[0] ?? null;

  const sheetProps = useMemo(() => {
    const p = selected;
    const fallbackImage =
      "https://www.visitme.cl/img/placeholder-package.webp";
    if (!p) {
      return {
        imageUrl: fallbackImage,
        status: "Recibida" as const,
        date: "",
        apartment: "",
        detailDescription: "",
        receivedAtLabel: "",
        receivedRelativeLabel: "",
      };
    }
    const statusMap: Record<
      string,
      "Recibida" | "Esperando" | "Retirada" | "Anulada"
    > = {
      received: "Recibida",
      pending: "Esperando",
      picked_up: "Retirada",
      cancelled: "Anulada",
    };
    const isPickedUp = p.status === "picked_up";
    const summaryDate =
      isPickedUp && p.picked_up_at ? p.picked_up_at : p.created_at;
    return {
      imageUrl: p.photo_url
        ? getUrlImageFromStorage(p.photo_url, "parcel-photos")
        : fallbackImage,
      status: (p.status ? statusMap[p.status] : undefined) || "Recibida",
      date: summaryDate
        ? `${isPickedUp ? "Retirada" : "Recibida"} • ${format(summaryDate, "DD MMM • HH:mm")}`
        : "",
      apartment: p.department?.number
        ? `Departamento ${p.department.number}`
        : "",
      detailDescription: p.quantity ? `${p.quantity} bulto(s)` : "Encomienda",
      receivedAtLabel: p.created_at
        ? format(p.created_at, "DD MMM · HH:mm")
        : "",
      receivedRelativeLabel: p.created_at ? fromNow(p.created_at) : "",
      pickedUpAtLabel: p.picked_up_at
        ? format(p.picked_up_at, "DD MMM · HH:mm")
        : null,
      pickedUpRelativeLabel: p.picked_up_at ? fromNow(p.picked_up_at) : null,
      signatureImageUrl: p.signature_url
        ? getUrlImageFromStorage(p.signature_url, "parcel-photos")
        : null,
      signatureCompleted: Boolean(p.signature_url),
    };
  }, [selected]);

  const openParcel = (parcel: Parcel) => {
    void Haptics.selectionAsync();
    setSelected(parcel);
    sheetRef.current?.present();
  };

  return (
    <SmoothTabScreen style={[styles.root, { backgroundColor: theme.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 14,
          paddingHorizontal: 18,
          paddingBottom: insets.bottom + 116,
          gap: 15,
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
          <Text style={[styles.title, { color: theme.ink }]}>Encomiendas</Text>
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

        {/* Sliding Segmented Control */}
        <SmoothReveal delay={40} distance={10}>
          <AnimatedSegmentedControl
            value={filter}
            onChange={setFilter}
            options={[
              { key: "waiting", label: `Esperando (${waitingList.length})` },
              { key: "picked_up", label: "Retiradas" },
              { key: "all", label: "Todas" },
            ]}
          />
        </SmoothReveal>

        {/* Tactile Visitme Yellow Banner */}
        <SmoothReveal delay={90} distance={12}>
          {loadingPackages && unitPackages.length === 0 ? (
            <VisitmeSkeleton height={118} borderRadius={24} />
          ) : (
            <View style={styles.banner}>
              <Image
                source={
                  waitingList.length > 0
                    ? VisitmePieces.keyfobEnvelope
                    : VisitmePieces.keyfobClean
                }
                style={styles.bannerArt}
                contentFit="cover"
              />
              <LinearGradient
                colors={[
                  VisitmePalette.yellowCard,
                  VisitmePalette.yellowCard,
                  "rgba(250, 209, 46, 0)",
                ]}
                locations={[0, 0.48, 0.76]}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.bannerCopy}>
                <Text style={styles.bannerEyebrow}>
                  {waitingList.length > 0
                    ? "Listas en portería"
                    : "Conserjería al día"}
                </Text>
                <Text style={styles.bannerHeadline}>
                  {waitingList.length > 0
                    ? `${waitingList.length} ${waitingList.length === 1 ? "entrega esperando" : "entregas esperando"}`
                    : "Sin entregas pendientes"}
                </Text>
              </View>
            </View>
          )}
        </SmoothReveal>

        {/* Parcel List */}
        {loadingPackages ? (
          <View style={{ gap: 14 }}>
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
                    height={48}
                    borderRadius={14}
                    style={{ width: 48 }}
                  />
                  <View style={{ flex: 1, gap: 7 }}>
                    <VisitmeSkeleton
                      height={14}
                      borderRadius={7}
                      style={{ width: "68%" }}
                    />
                    <VisitmeSkeleton
                      height={11}
                      borderRadius={6}
                      style={{ width: "46%" }}
                    />
                  </View>
                  <VisitmeSkeleton
                    height={24}
                    borderRadius={99}
                    style={{ width: 72 }}
                  />
                </View>
              ))}
            </View>
            <VisitmeSkeleton height={138} borderRadius={24} />
          </View>
        ) : displayedList.length === 0 ? (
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
              <Package size={22} color={theme.tint} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.ink }]}>
              {filter === "waiting"
                ? "No tienes encomiendas pendientes"
                : "Sin registros en esta vista"}
            </Text>
            <Text style={[styles.emptySub, { color: theme.muted }]}>
              Te avisaremos apenas conserjería registre una nueva entrega para tu departamento.
            </Text>
          </View>
        ) : (
          <View
            style={[
              styles.listCard,
              { backgroundColor: theme.card, borderColor: theme.line },
            ]}
          >
            {displayedList.map((item, idx) => {
              const isPickedUp = item.status === "picked_up";
              const thumb = item.photo_url
                ? getUrlImageFromStorage(item.photo_url, "parcel-photos")
                : null;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => openParcel(item)}
                  style={({ pressed }) => [
                    styles.row,
                    idx < displayedList.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: theme.line,
                    },
                    pressed && { opacity: 0.72 },
                  ]}
                >
                  {thumb ? (
                    <Image
                      source={{ uri: thumb }}
                      style={styles.thumb}
                      contentFit="cover"
                    />
                  ) : (
                    <View
                      style={[
                        styles.thumbFallback,
                        { backgroundColor: theme.cardSubtle },
                      ]}
                    >
                      <Package size={20} color={theme.tint} />
                    </View>
                  )}

                  <View style={{ flex: 1 }}>
                    <Text
                      numberOfLines={1}
                      style={[styles.rowTitle, { color: theme.ink }]}
                    >
                      {item.quantity && item.quantity > 1
                        ? `Encomienda · ${item.quantity} bultos`
                        : "Encomienda en conserjería"}
                    </Text>
                    <Text style={[styles.rowSub, { color: theme.muted }]}>
                      {format(item.created_at, "DD MMM · HH:mm")}
                      {item.department?.number
                        ? ` · Depto ${item.department.number}`
                        : ""}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.badge,
                      {
                        backgroundColor: isPickedUp
                          ? theme.badgeOkBg
                          : theme.badgeWaitBg,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        {
                          color: isPickedUp
                            ? theme.badgeOkInk
                            : theme.badgeWaitInk,
                        },
                      ]}
                    >
                      {isPickedUp ? "Retirada" : "Esperando"}
                    </Text>
                  </View>
                  <ChevronRight size={17} color={theme.muted} />
                </Pressable>
              );
            })}
          </View>
        )}

        {/* Quick Custody Timeline for Latest Waiting Parcel */}
        {!loadingPackages && latestWaiting && (
          <SmoothReveal delay={110} distance={10}>
            <Pressable
              onPress={() => openParcel(latestWaiting)}
              style={[
                styles.timelineCard,
                { backgroundColor: theme.card, borderColor: theme.line },
              ]}
            >
            <Text style={[styles.timelineHeading, { color: theme.ink }]}>
              Seguimiento · Última entrega
            </Text>
            <View style={styles.step}>
              <View style={styles.dotDone} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.stepTitle, { color: theme.ink }]}>
                  Recibida en conserjería
                </Text>
                <Text style={[styles.stepSub, { color: theme.muted }]}>
                  {format(latestWaiting.created_at, "DD MMM · HH:mm")} ·{" "}
                  {fromNow(latestWaiting.created_at)}
                </Text>
              </View>
            </View>
            <View style={styles.step}>
              <View style={styles.dotPending} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.stepTitle, { color: theme.ink }]}>
                  Pendiente de retiro
                </Text>
                <Text style={[styles.stepSub, { color: theme.muted }]}>
                  Indica tu departamento en portería para firmar
                </Text>
              </View>
            </View>
            </Pressable>
          </SmoothReveal>
        )}
      </ScrollView>

      <PackageDetailSheet
        ref={sheetRef}
        {...sheetProps}
        onClose={() => setSelected(null)}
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
    fontSize: 12.5,
  },
  banner: {
    height: 118,
    borderRadius: 24,
    backgroundColor: VisitmePalette.yellowCard,
    overflow: "hidden",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  bannerArt: {
    position: "absolute",
    right: -8,
    bottom: -8,
    width: "58%",
    height: "118%",
  },
  bannerCopy: {
    maxWidth: "60%",
  },
  bannerEyebrow: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 11.5,
    color: "rgba(13, 34, 69, 0.72)",
  },
  bannerHeadline: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 21,
    lineHeight: 24,
    letterSpacing: -0.5,
    color: VisitmePalette.navy,
    marginTop: 3,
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
    paddingVertical: 13,
    minHeight: 72,
  },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: 14,
  },
  thumbFallback: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 14.5,
  },
  rowSub: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 12,
    marginTop: 2,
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
  timelineCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  timelineHeading: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 13.5,
  },
  step: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  dotDone: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: VisitmePalette.cobalt,
    marginTop: 3,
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
  stepTitle: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13.5,
  },
  stepSub: {
    fontFamily: VisitmeFonts.regular,
    fontSize: 12,
    marginTop: 1,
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
