import { useResidentContext } from "@/components/contexts/ResidentContext";
import FeedbackPanel from "@/components/resident/FeedbackPanel";
import {
  type NarrativeSegment,
  SmoothReveal,
  SmoothTabScreen,
  StreamingNarrativeText,
  TactilePressable,
  VisitmeSkeleton,
} from "@/components/resident/MotionPrimitives";
import NewsDetailModal from "@/components/resident/NewsDetailModal";
import { PackageDetailSheet } from "@/components/resident/PackageDetailSheet";
import { ProfileMenuModal } from "@/components/resident/ProfileMenuModal";
import { ReservationDetailSheet } from "@/components/resident/ReservationDetailSheet";
import SurveyPanel from "@/components/resident/SurveyPanel";
import { VisitmeLockMark } from "@/components/resident/VisitmeLockMark";
import {
  pickHeroBackground,
  VisitmeFonts,
  VisitmePalette,
  VisitmePieces,
} from "@/constants/theme";
import { VISITME_EASE } from "@/constants/motion";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import { useChatConversations } from "@/lib/chat/useChat";
import getUrlImageFromStorage from "@/lib/getUrlImageFromStorage";
import { supabase } from "@/lib/supabase";
import { format, fromNow, getTZ, now } from "@/lib/time";
import { formatReservationDate, reservationDateKey, reservationDayLabel, reservationTodayKey } from "@/lib/reservation-date";
import { useUser } from "@/providers/user-provider";
import { formatTimeRange } from "@/utils/commonSpaceSchedule";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { useIsFocused } from "@react-navigation/native";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  ArrowUpRight,
  Calendar,
  ChevronDown,
  MessageCircle,
  NotebookPen,
  QrCode,
} from "lucide-react-native";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const isActiveReservation = (status?: string | null) =>
  status !== "cancelado" && status !== "expirado";

export default function ResidentDashboard() {
  const theme = useVisitmeTheme();
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { name, communityName, avatarUrl } = useUser();
  const { conversations } = useChatConversations();

  const {
    packages,
    reservations,
    alerts,
    surveys,
    residentDepartments,
    selectedDepartmentId,
    selectedParcel,
    selectedReservation,
    isReservationPanelOpen,
    setParcelDetail,
    setReservationDetail,
    setReservationPanelOpen,
    setAlertDetail,
    openAlertPanel,
    setSelectedSurvey,
    openSurveyPanel,
    setPendingParcelId,
    setPendingAlertId,
    setPendingReservationId,
    refreshAll,
    loadingPackages,
    loadingReservations,
    loadingAlerts,
    unreadFeedbackCount,
    unreadFeedbackReplyCount,
    openFeedbackPanel,
  } = useResidentContext();

  const isInitialLoading =
    loadingPackages &&
    loadingReservations &&
    loadingAlerts &&
    packages.length === 0 &&
    reservations.length === 0 &&
    alerts.length === 0;

  const { parcelId, alertId, reservationId } = useLocalSearchParams<{
    parcelId: string;
    alertId: string;
    reservationId: string;
  }>();

  const [isProfileOpen, setProfileOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [heroBackground, setHeroBackground] = useState<number>(() =>
    pickHeroBackground(now().hour()),
  );
  const [narrativeRunId, setNarrativeRunId] = useState(0);

  // Choreographed 120Hz Hero camera drift (landscape left -> buildings right) & delayed scrim veil
  const reducedMotion = useReducedMotion();
  const bgScale = useSharedValue(reducedMotion ? 1.06 : 1.02);
  const bgTranslateX = useSharedValue(reducedMotion ? 0 : 28);
  const scrimOpacity = useSharedValue(reducedMotion ? 1 : 0.14);

  useEffect(() => {
    if (reducedMotion) {
      bgScale.value = 1.06;
      bgTranslateX.value = 0;
      scrimOpacity.value = 1;
      return;
    }
    bgScale.value = 1.02;
    bgTranslateX.value = 28;
    scrimOpacity.value = 0.14;

    const filmicEase = Easing.bezier(0.22, 1, 0.36, 1);
    const veilEase = Easing.bezier(0.22, 1, 0.36, 1);
    bgScale.value = withTiming(1.12, { duration: 1800, easing: filmicEase });
    bgTranslateX.value = withTiming(-18, { duration: 1800, easing: filmicEase });
    scrimOpacity.value = withDelay(
      1650,
      withTiming(1, { duration: 760, easing: veilEase }),
    );
  }, [bgScale, bgTranslateX, narrativeRunId, reducedMotion, scrimOpacity]);

  const heroBgAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: bgScale.value },
      { translateX: bgTranslateX.value },
    ],
  }));

  const scrimAnimStyle = useAnimatedStyle(() => ({
    opacity: scrimOpacity.value,
  }));

  const packageSheetRef = useRef<BottomSheetModal>(null);
  const reservationSheetRef = useRef<BottomSheetModal>(null);
  const hasPresentedPackage = useRef<string | null>(null);
  const processedParcelIdRef = useRef<string | null>(null);
  const processedAlertIdRef = useRef<string | null>(null);
  const processedReservationIdRef = useRef<string | null>(null);

  // Deep-link handlers
  useEffect(() => {
    if (parcelId && parcelId !== processedParcelIdRef.current) {
      processedParcelIdRef.current = parcelId;
      setPendingParcelId(parcelId);
      setTimeout(() => router.setParams({ parcelId: undefined }), 500);
    }
  }, [parcelId, setPendingParcelId, router]);

  useEffect(() => {
    if (alertId && alertId !== processedAlertIdRef.current) {
      processedAlertIdRef.current = alertId;
      setPendingAlertId(alertId);
      setTimeout(() => router.setParams({ alertId: undefined }), 500);
    }
  }, [alertId, setPendingAlertId, router]);

  useEffect(() => {
    if (reservationId && reservationId !== processedReservationIdRef.current) {
      processedReservationIdRef.current = reservationId;
      setPendingReservationId(reservationId);
      setTimeout(() => router.setParams({ reservationId: undefined }), 500);
    }
  }, [reservationId, setPendingReservationId, router]);

  useEffect(() => {
    if (selectedParcel && packageSheetRef.current) {
      if (hasPresentedPackage.current !== selectedParcel.id) {
        packageSheetRef.current.present();
        hasPresentedPackage.current = selectedParcel.id;
      }
    } else if (!selectedParcel) {
      hasPresentedPackage.current = null;
    }
  }, [selectedParcel]);

  useEffect(() => {
    if (isReservationPanelOpen && selectedReservation) {
      const frame = requestAnimationFrame(() => {
        reservationSheetRef.current?.present();
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [isReservationPanelOpen, selectedReservation]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    setHeroBackground((prev) => pickHeroBackground(now().hour(), prev));
    setNarrativeRunId((n) => n + 1);
    try {
      await refreshAll();
    } finally {
      setRefreshing(false);
    }
  }, [refreshAll]);

  // Filter by selected department when multi-unit
  const filteredPackages = useMemo(() => {
    if (selectedDepartmentId === "all") return packages;
    return packages.filter((p) => p.department_id === selectedDepartmentId);
  }, [packages, selectedDepartmentId]);

  const filteredReservations = useMemo(() => {
    if (selectedDepartmentId === "all") return reservations;
    return reservations.filter((r) => r.department_id === selectedDepartmentId);
  }, [reservations, selectedDepartmentId]);

  const pendingPackages = useMemo(
    () =>
      filteredPackages.filter(
        (p) => p.status === "pending" || p.status === "received",
      ),
    [filteredPackages],
  );

  const todayStr = reservationTodayKey(new Date(), getTZ());
  const nextReservation = useMemo(() => {
    const upcoming = filteredReservations
      .filter((r) => isActiveReservation(r.status) && reservationDateKey(r.date) >= todayStr)
      .sort((a, b) => reservationDateKey(a.date).localeCompare(reservationDateKey(b.date)) || (a.start_time ?? "").localeCompare(b.start_time ?? ""));
    return upcoming[0] ?? null;
  }, [filteredReservations, todayStr]);

  const latestSurvey = surveys[0] ?? null;
  const latestAlert = alerts[0] ?? null;

  const unreadChatCount = useMemo(
    () =>
      conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0),
    [conversations],
  );

  const firstName = useMemo(() => {
    const raw = (name || "Residente").trim();
    return raw.split(" ")[0] || "Residente";
  }, [name]);

  const initials = useMemo(() => {
    const parts = (name || "V").trim().split(/\s+/);
    return (
      ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || "V"
    );
  }, [name]);

  const activeUnitLabel = useMemo(() => {
    if (selectedDepartmentId !== "all") {
      const found = residentDepartments.find(
        (d) => d.department_id === selectedDepartmentId,
      );
      if (found) return found.label;
    }
    if (residentDepartments.length === 1) return residentDepartments[0].label;
    return communityName || "Mi hogar";
  }, [communityName, residentDepartments, selectedDepartmentId]);

  const todayLabel = useMemo(() => {
    const raw = formatReservationDate(todayStr, "dddd D [de] MMMM");
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, [todayStr]);

  const nextReservationTimeLabel = useMemo(() => {
    if (!nextReservation) return "";
    const dayPrefix = reservationDayLabel(nextReservation.date, todayStr);
    if (nextReservation.start_time && nextReservation.end_time) {
      return `${dayPrefix} · ${formatTimeRange(nextReservation.start_time, nextReservation.end_time)}`;
    }
    const blockText =
      nextReservation.block === "morning"
        ? "08:00 – 14:00"
        : nextReservation.block === "afternoon"
          ? "15:00 – 21:00"
          : "Todo el día";
    return `${dayPrefix} · ${blockText}`;
  }, [nextReservation, todayStr]);

  const narrativeSegments = useMemo<NarrativeSegment[]>(() => {
    // Unread replies take precedence over the generic "everything is fine"
    // greeting. The existing tokens still show parcels and reservations.
    if (unreadFeedbackCount > 0) {
      const replies = Math.min(unreadFeedbackReplyCount, unreadFeedbackCount);
      const statusUpdates = unreadFeedbackCount - replies;
      const segments: NarrativeSegment[] = [
        { text: `Hola, ${firstName}.`, style: styles.narrativeStrong },
        { text: "Tienes" },
      ];
      if (replies > 0) {
        segments.push({
          text: replies === 1 ? "una nueva respuesta" : `${replies} nuevas respuestas`,
          style: styles.narrativeHighlight,
        });
      }
      if (statusUpdates > 0) {
        if (replies > 0) segments.push({ text: "y" });
        segments.push({
          text: statusUpdates === 1 ? "una solicitud actualizada" : `${statusUpdates} solicitudes actualizadas`,
          style: styles.narrativeHighlight,
        });
      }
      segments.push({ text: "en tu libro de reclamos." });
      return segments;
    }
    if (pendingPackages.length > 0 && nextReservation) {
      return [
        { text: `Hola, ${firstName}.`, style: styles.narrativeStrong },
        { text: "Hoy tienes" },
        {
          text: `${pendingPackages.length} ${pendingPackages.length === 1 ? "encomienda" : "encomiendas"}`,
          style: styles.narrativeHighlight,
        },
        { text: "en portería y tu próxima reserva:" },
        {
          text: `${nextReservation.common_space_name || "reserva"}.`,
          style: styles.narrativeStrong,
        },
      ];
    }
    if (pendingPackages.length > 0) {
      return [
        { text: `Hola, ${firstName}.`, style: styles.narrativeStrong },
        { text: "Tienes" },
        {
          text: `${pendingPackages.length} ${pendingPackages.length === 1 ? "encomienda" : "encomiendas"}`,
          style: styles.narrativeHighlight,
        },
        { text: "esperando retiro en conserjería." },
      ];
    }
    if (nextReservation) {
      return [
        { text: `Hola, ${firstName}.`, style: styles.narrativeStrong },
        { text: "Todo listo para" },
        {
          text: `${nextReservation.common_space_name || "tu reserva"}.`,
          style: styles.narrativeHighlight,
        },
        { text: "Sin encomiendas pendientes." },
      ];
    }
    return [
      { text: `Todo en orden, ${firstName}.`, style: styles.narrativeStrong },
      { text: "Tu departamento está" },
      { text: "al día", style: styles.narrativeItalic },
      { text: "— sin encomiendas ni reservas hoy." },
    ];
  }, [firstName, nextReservation, pendingPackages.length, unreadFeedbackCount, unreadFeedbackReplyCount]);

  const narrativeKey = `${narrativeRunId}-${pendingPackages.length}-${nextReservation?.id ?? "none"}-${firstName}-${unreadFeedbackCount}-${unreadFeedbackReplyCount}`;

  const packageSheetProps = useMemo(() => {
    const p = selectedParcel;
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
  }, [selectedParcel]);

  return (
    <SmoothTabScreen style={[styles.root, { backgroundColor: theme.background }]}>
      <StatusBar
        style={isFocused ? "light" : theme.mode === "dark" ? "light" : "dark"}
        translucent
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: insets.bottom + 116,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={VisitmePalette.yellow}
            colors={[VisitmePalette.cobalt]}
          />
        }
      >
        {/* ============ NARRATIVE DEEP NAVY HERO ============ */}
        <View
          style={[
            styles.hero,
            { paddingTop: insets.top + 12, minHeight: 344 + insets.top },
          ]}
        >
          <Animated.View
            pointerEvents="none"
            style={[styles.heroBgWrap, heroBgAnimStyle]}
          >
            <Image
              source={heroBackground}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              contentPosition="right"
              transition={350}
            />
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, scrimAnimStyle]}
          >
            <LinearGradient
              colors={[
                "rgba(13, 34, 69, 0.94)",
                "rgba(13, 34, 69, 0.78)",
                "rgba(13, 34, 69, 0.56)",
              ]}
              locations={[0, 0.52, 1]}
              start={{ x: 0, y: 0.15 }}
              end={{ x: 1, y: 0.9 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>

          <View style={styles.heroTopRow}>
            <SmoothReveal delay={1800} distance={6} duration={560} style={{ maxWidth: "70%" }}>
              <Pressable
                onPress={() => {
                  void Haptics.selectionAsync();
                  setProfileOpen(true);
                }}
                style={({ pressed }) => [
                  styles.unitChip,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <VisitmeLockMark size={19} />
                <Text numberOfLines={1} style={styles.unitChipText}>
                  {activeUnitLabel}
                  {communityName && activeUnitLabel !== communityName
                    ? ` · ${communityName}`
                    : ""}
                </Text>
                <ChevronDown size={14} color="#A9C2E6" />
              </Pressable>
            </SmoothReveal>

            <SmoothReveal delay={1880} distance={6} duration={560}>
              <View style={styles.heroIcons}>
                <Pressable
                  onPress={() => router.push("/chat" as never)}
                  accessibilityLabel="Chat con conserjería"
                  style={({ pressed }) => [
                    styles.iconCircle,
                    pressed && { opacity: 0.75 },
                  ]}
                >
                  <MessageCircle size={18} color="#FFFFFF" strokeWidth={2.1} />
                  {unreadChatCount > 0 && <View style={styles.unreadDot} />}
                </Pressable>

                <Pressable
                  onPress={() => setProfileOpen(true)}
                  accessibilityLabel={unreadFeedbackCount > 0 ? `Perfil y configuración, ${unreadFeedbackCount} solicitudes con novedades` : "Perfil y configuración"}
                  style={({ pressed }) => [
                    styles.iconCircle,
                    styles.avatarCircle,
                    pressed && { opacity: 0.78 },
                  ]}
                >
                  <Image
                    source={
                      avatarUrl
                        ? { uri: avatarUrl }
                        : require("@/assets/img/avatar.webp")
                    }
                    style={styles.avatarImg}
                    contentFit="cover"
                  />
                  {unreadFeedbackCount > 0 && <View style={styles.unreadDot} />}
                </Pressable>
              </View>
            </SmoothReveal>
          </View>

          <SmoothReveal delay={1980} distance={6} duration={540}>
            <View style={styles.dateRow}>
              <View style={styles.coralDot} />
              <Text style={styles.dateText}>{todayLabel}</Text>
            </View>
          </SmoothReveal>

          {/* AI-Style Streaming Narrative Headline */}
          <StreamingNarrativeText
            segments={narrativeSegments}
            baseStyle={styles.narrativeHeadline}
            animationKey={narrativeKey}
            baseDelay={2050}
          />

          {/* Inline Tactile Status Tokens */}
          <SmoothReveal delay={2420} distance={8} duration={560}>
            <View style={styles.tokenStrip}>
            {unreadFeedbackCount > 0 && (
              <TactilePressable
                onPress={openFeedbackPanel}
                accessibilityRole="button"
                accessibilityLabel="Ver novedades del libro de reclamos"
                style={[styles.inlineToken, styles.inlineTokenYellow, styles.feedbackToken]}
              >
                <NotebookPen size={16} color={VisitmePalette.yellowInk} strokeWidth={2.2} />
                <Text style={styles.inlineTokenYellowText}>Ver libro de reclamos</Text>
                <ArrowUpRight size={14} color={VisitmePalette.yellowInk} />
              </TactilePressable>
            )}
            {pendingPackages.length > 0 ? (
              <Pressable
                onPress={() => router.navigate("/(tabs)/packages")}
                style={[styles.inlineToken, styles.inlineTokenYellow]}
              >
                <Image
                  source={VisitmePieces.package3d}
                  style={styles.packageTokenThumb}
                  contentFit="contain"
                />
                <Text style={styles.inlineTokenYellowText}>
                  {pendingPackages.length}{" "}
                  {pendingPackages.length === 1 ? "encomienda" : "encomiendas"}
                </Text>
              </Pressable>
            ) : unreadFeedbackCount === 0 ? (
              <View style={[styles.inlineToken, styles.inlineTokenYellow]}>
                <View style={styles.conciergeCircle}>
                  <Image
                    source={VisitmePieces.conciergeAvatar}
                    style={styles.conciergeAvatarImg}
                    contentFit="cover"
                    contentPosition="top"
                  />
                </View>
                <Text style={styles.inlineTokenYellowText}>
                  Conserjería al día
                </Text>
              </View>
            ) : null}

            {nextReservation && (
              <Pressable
                onPress={() => {
                  setReservationDetail(nextReservation);
                  setReservationPanelOpen(true);
                }}
                style={styles.inlineToken}
              >
                <Image
                  source={VisitmePieces.reservationsBook}
                  style={styles.tokenThumb}
                  contentFit="cover"
                />
                <Text numberOfLines={1} style={styles.inlineTokenText}>
                  {nextReservation.common_space_name || "Reserva"} ·{" "}
                  {nextReservationTimeLabel}
                </Text>
              </Pressable>
            )}
            </View>
          </SmoothReveal>

          {/* Immediate Express CTAs */}
          <SmoothReveal delay={2520} distance={8} duration={560}>
            <View style={styles.heroActions}>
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

            <TactilePressable
              onPress={() => {
                void Haptics.selectionAsync();
                router.push("/reservations/new");
              }}
              style={styles.secondaryCta}
            >
              <Calendar size={16} color="#FFFFFF" strokeWidth={2.1} />
              <Text style={styles.secondaryCtaText}>Reservar</Text>
            </TactilePressable>
          </View>
          </SmoothReveal>
        </View>

        {/* ============ TACTILE VISITME PIECES DECK ============ */}
        <View style={styles.body}>
          {isInitialLoading ? (
            <>
              <VisitmeSkeleton height={162} borderRadius={26} />
              <View style={styles.bentoPair}>
                <VisitmeSkeleton height={186} borderRadius={26} style={{ flex: 1 }} />
                <VisitmeSkeleton height={186} borderRadius={26} style={{ flex: 1 }} />
              </View>
            </>
          ) : (
            <>
              {/* Main Sunny Yellow Tactile Card */}
              <SmoothReveal delay={2620} distance={12} duration={600}>
                <TactilePressable
                  onPress={() => {
                    void Haptics.selectionAsync();
                    if (pendingPackages.length > 0) {
                      router.navigate("/(tabs)/packages");
                    } else {
                      router.push("/invitations/new");
                    }
                  }}
                  style={styles.yellowCard}
                >
            <Image
              source={
                pendingPackages.length > 0
                  ? VisitmePieces.keyfobEnvelope
                  : VisitmePieces.keyfobClean
              }
              style={styles.yellowCardArt}
              contentFit="cover"
            />
            <LinearGradient
              colors={[
                VisitmePalette.yellowCard,
                VisitmePalette.yellowCard,
                "rgba(250, 209, 46, 0)",
              ]}
              locations={[0, 0.44, 0.72]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />

            <View style={styles.yellowTag}>
              <Text style={styles.yellowTagText}>
                {pendingPackages.length > 0
                  ? "En conserjería"
                  : "✓ Conserjería al día"}
              </Text>
            </View>

            <View style={styles.yellowMain}>
              <Text style={styles.yellowBig}>
                {pendingPackages.length > 0
                  ? String(pendingPackages.length)
                  : "Al día"}
              </Text>
              <Text style={styles.yellowTitle}>
                {pendingPackages.length > 0
                  ? pendingPackages.length === 1
                    ? "encomienda por retirar"
                    : "encomiendas por retirar"
                  : "Sin pendientes hoy"}
              </Text>
              <Text style={styles.yellowSub}>
                {pendingPackages.length > 0
                  ? `Última ${fromNow(pendingPackages[0].created_at)} →`
                  : "Crea un pase QR en 5 segundos →"}
              </Text>
            </View>
          </TactilePressable>
          </SmoothReveal>

          {/* Secondary Tactile Bento Pair */}
          <SmoothReveal delay={2730} distance={12} duration={600}>
          <View style={styles.bentoPair}>
            {/* Left: Doorway Keyhole — Reservation or Discovery */}
            <TactilePressable
              onPress={() => {
                void Haptics.selectionAsync();
                if (nextReservation) {
                  setReservationDetail(nextReservation);
                  setReservationPanelOpen(true);
                } else {
                  router.push("/reservations/new");
                }
              }}
              style={[
                styles.bentoTile,
                { backgroundColor: VisitmePalette.navy },
              ]}
            >
              <Image
                source={
                  nextReservation
                    ? VisitmePieces.reservationsBook
                    : VisitmePieces.doorwayKeyhole
                }
                style={styles.bentoArt}
                contentFit="cover"
                contentPosition={nextReservation ? "center" : "right"}
              />
              <LinearGradient
                colors={["rgba(13,34,69,0.22)", "rgba(13,34,69,0.90)"]}
                locations={[0.15, 0.85]}
                style={StyleSheet.absoluteFill}
              />

              <View
                style={[
                  styles.bentoPill,
                  {
                    backgroundColor: nextReservation
                      ? "rgba(14, 159, 110, 0.92)"
                      : "rgba(255, 255, 255, 0.22)",
                  },
                ]}
              >
                <Text style={styles.bentoPillText}>
                  {nextReservation ? "Confirmada" : "Disponible"}
                </Text>
              </View>

              <View>
                <Text numberOfLines={2} style={styles.bentoTitle}>
                  {nextReservation
                    ? nextReservation.common_space_name || "Tu reserva"
                    : "Reservar espacio"}
                </Text>
                <Text numberOfLines={2} style={styles.bentoSub}>
                  {nextReservation
                    ? nextReservationTimeLabel
                    : "Quincho y espacios comunes →"}
                </Text>
              </View>
            </TactilePressable>

            {/* Right: Post-it Magnet — Survey / Alert / Library */}
            <TactilePressable
              onPress={() => {
                void Haptics.selectionAsync();
                if (latestSurvey) {
                  setSelectedSurvey(latestSurvey);
                  openSurveyPanel();
                } else if (latestAlert) {
                  setAlertDetail(latestAlert);
                  openAlertPanel();
                } else {
                  router.push("/library" as never);
                }
              }}
              style={[
                styles.bentoTile,
                { backgroundColor: VisitmePalette.coral },
              ]}
            >
              <Image
                source={VisitmePieces.postitMagnet}
                style={styles.bentoArt}
                contentFit="cover"
              />
              <LinearGradient
                colors={["rgba(230,90,59,0.12)", "rgba(23,28,44,0.86)"]}
                locations={[0.1, 0.82]}
                style={StyleSheet.absoluteFill}
              />

              <View style={styles.bentoPill}>
                <Text style={styles.bentoPillText}>
                  {latestSurvey
                    ? "Encuesta activa"
                    : latestAlert
                      ? "Aviso comunidad"
                      : "Documentos"}
                </Text>
              </View>

              <View>
                <Text numberOfLines={2} style={styles.bentoTitle}>
                  {latestSurvey
                    ? latestSurvey.title
                    : latestAlert
                      ? latestAlert.title
                      : "Biblioteca digital"}
                </Text>
                <Text numberOfLines={2} style={styles.bentoSub}>
                  {latestSurvey
                    ? "Votar ahora →"
                    : latestAlert
                      ? format(latestAlert.created_at, "D MMM · HH:mm")
                      : "Reglamentos y actas →"}
                </Text>
              </View>
            </TactilePressable>
          </View>
          </SmoothReveal>

          {/* Compact Community Feed Preview if >1 alerts */}
          {alerts.length > 1 && (
            <SmoothReveal delay={2840} distance={10} duration={580}>
            <View
              style={[
                styles.moreAlertsCard,
                { backgroundColor: theme.card, borderColor: theme.line },
              ]}
            >
              <Text style={[styles.moreTitle, { color: theme.ink }]}>
                Más avisos recientes
              </Text>
              {alerts.slice(1, 3).map((alert, idx) => (
                <Pressable
                  key={alert.id}
                  onPress={() => {
                    setAlertDetail(alert);
                    openAlertPanel();
                  }}
                  style={({ pressed }) => [
                    styles.alertRow,
                    idx === 0 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: theme.line,
                    },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      numberOfLines={1}
                      style={[styles.alertRowTitle, { color: theme.ink }]}
                    >
                      {alert.title}
                    </Text>
                    <Text style={[styles.alertRowSub, { color: theme.muted }]}>
                      {format(alert.created_at, "D MMM · HH:mm")}
                    </Text>
                  </View>
                  <ArrowUpRight size={16} color={theme.muted} />
                </Pressable>
              ))}
            </View>
            </SmoothReveal>
          )}
            </>
          )}
        </View>
      </ScrollView>

      {/* Mounted Sheets & Modals */}
      <ProfileMenuModal
        visible={isProfileOpen}
        onClose={() => setProfileOpen(false)}
      />
      <NewsDetailModal />
      <SurveyPanel />
      <FeedbackPanel />
      <PackageDetailSheet
        ref={packageSheetRef}
        {...packageSheetProps}
        onClose={() => setParcelDetail(null)}
      />
      <ReservationDetailSheet
        ref={reservationSheetRef}
        reservation={selectedReservation as any}
        onClose={() => {
          setReservationPanelOpen(false);
          setReservationDetail(null);
        }}
        onCancelReservation={async (resId, reason) => {
          const { error } = await supabase
            .from("common_space_reservations")
            .update({ status: "cancelado", cancellation_reason: reason })
            .eq("id", resId);
          if (!error) {
            reservationSheetRef.current?.dismiss();
            setReservationPanelOpen(false);
            setReservationDetail(null);
            await refreshAll();
          }
        }}
        onDownloadCalendar={async () => {}}
      />
    </SmoothTabScreen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  hero: {
    backgroundColor: VisitmePalette.navy,
    paddingHorizontal: 20,
    paddingBottom: 24,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: "hidden",
    position: "relative",
  },
  heroBgWrap: {
    position: "absolute",
    top: -10,
    bottom: -10,
    left: "-10%",
    width: "120%",
    opacity: 0.82,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 20,
  },
  unitChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255,255,255,0.11)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    paddingVertical: 7,
    paddingLeft: 8,
    paddingRight: 12,
    borderRadius: 999,
    minHeight: 38,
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
  unitChipText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 12.5,
    color: "#FFFFFF",
    flexShrink: 1,
  },
  heroIcons: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.11)",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    position: "relative",
  },
  unreadDot: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: VisitmePalette.coral,
    borderWidth: 1.5,
    borderColor: VisitmePalette.navy,
  },
  avatarCircle: {
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.35)",
  },
  avatarImg: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  initialsText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 13,
    color: "#FFFFFF",
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 8,
  },
  coralDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: VisitmePalette.coral,
  },
  dateText: {
    fontFamily: VisitmeFonts.semibold,
    fontSize: 12,
    color: "#93B2E1",
  },
  narrativeHeadline: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 23,
    lineHeight: 31,
    letterSpacing: -0.6,
    color: "rgba(255,255,255,0.72)",
  },
  narrativeStrong: {
    fontFamily: VisitmeFonts.extrabold,
    color: "#FFFFFF",
  },
  narrativeHighlight: {
    fontFamily: VisitmeFonts.extrabold,
    color: VisitmePalette.yellow,
  },
  narrativeItalic: {
    fontFamily: VisitmeFonts.serifItalic,
    color: VisitmePalette.yellow,
    fontSize: 25,
  },
  tokenStrip: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
  },
  inlineToken: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "rgba(255,255,255,0.13)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: 11,
    borderRadius: 12,
    maxWidth: "100%",
  },
  feedbackToken: { minHeight: 38, paddingHorizontal: 10 },
  inlineTokenYellow: {
    backgroundColor: VisitmePalette.yellow,
    borderColor: "transparent",
  },
  tokenThumb: {
    width: 24,
    height: 24,
    borderRadius: 8,
  },
  packageTokenThumb: {
    width: 30,
    height: 30,
  },
  conciergeCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: VisitmePalette.navy,
    borderWidth: 1.5,
    borderColor: "rgba(13, 34, 69, 0.25)",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  conciergeAvatarImg: {
    width: 30,
    height: 30,
  },
  inlineTokenText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 12.5,
    color: "#FFFFFF",
    flexShrink: 1,
  },
  inlineTokenYellowText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 12.5,
    color: VisitmePalette.yellowInk,
  },
  heroActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  primaryCta: {
    flex: 1.35,
    backgroundColor: VisitmePalette.yellow,
    borderRadius: 999,
    minHeight: 48,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  primaryCtaText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 14,
    color: VisitmePalette.yellowInk,
  },
  secondaryCta: {
    flex: 1,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
    borderRadius: 999,
    minHeight: 48,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  secondaryCtaText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13.5,
    color: "#FFFFFF",
  },
  body: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 13,
  },
  yellowCard: {
    backgroundColor: VisitmePalette.yellowCard,
    borderRadius: 26,
    minHeight: 162,
    padding: 18,
    justifyContent: "space-between",
    overflow: "hidden",
    shadowColor: VisitmePalette.navy,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  },
  yellowCardArt: {
    position: "absolute",
    right: -10,
    bottom: -8,
    width: "64%",
    height: "114%",
  },
  yellowTag: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(13, 34, 69, 0.11)",
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  yellowTagText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 11.5,
    color: VisitmePalette.navy,
  },
  yellowMain: {
    maxWidth: "60%",
    marginTop: 10,
  },
  yellowBig: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 38,
    lineHeight: 40,
    letterSpacing: -1.4,
    color: VisitmePalette.navy,
  },
  yellowTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 16,
    lineHeight: 20,
    letterSpacing: -0.3,
    color: VisitmePalette.navy,
    marginTop: 2,
  },
  yellowSub: {
    fontFamily: VisitmeFonts.semibold,
    fontSize: 12.5,
    color: "rgba(13, 34, 69, 0.78)",
    marginTop: 5,
  },
  bentoPair: {
    flexDirection: "row",
    gap: 12,
  },
  bentoTile: {
    flex: 1,
    minHeight: 186,
    borderRadius: 26,
    padding: 15,
    justifyContent: "space-between",
    overflow: "hidden",
    shadowColor: VisitmePalette.navy,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 4,
  },
  bentoArt: {
    ...StyleSheet.absoluteFillObject,
  },
  bentoPill: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.22)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  bentoPillText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 11,
    color: "#FFFFFF",
  },
  bentoTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 16,
    lineHeight: 20,
    letterSpacing: -0.3,
    color: "#FFFFFF",
  },
  bentoSub: {
    fontFamily: VisitmeFonts.semibold,
    fontSize: 12,
    color: "rgba(255,255,255,0.85)",
    marginTop: 4,
  },
  moreAlertsCard: {
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  moreTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 13.5,
    marginBottom: 6,
  },
  alertRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 11,
  },
  alertRowTitle: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 14,
  },
  alertRowSub: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 12,
    marginTop: 2,
  },
});
