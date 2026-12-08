import { useResidentContext } from "@/components/contexts/ResidentContext";
import {
  SmoothReveal,
  TactilePressable,
  VisitmeSkeleton,
} from "@/components/resident/MotionPrimitives";
import { VisitmeLockMark } from "@/components/resident/VisitmeLockMark";
import {
  pickHeroBackground,
  VisitmeFonts,
  VisitmePalette,
} from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import {
  recordError,
  reportSupabaseError,
  useCrashlytics,
  useUserActionTracking,
} from "@/lib/monitoring";
import { supabase } from "@/lib/supabase";
import { now } from "@/lib/time";
import { useSupabaseAuth } from "@/providers/supabase-auth-provider";
import { useUser } from "@/providers/user-provider";
import type { CommunityMembershipRow } from "@/types/communities";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  LogOut,
} from "lucide-react-native";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const SELECTED_COMMUNITY_KEY = "selected_community";
const SELECTED_COMMUNITY_ID_KEY = "selected_community_id";
const SELECTED_COMMUNITY_NAME_KEY = "selected_community_name";
const SKIP_COMMUNITY_AUTO_REDIRECT_KEY = "skip_auto_redirect";
const SESSION_CACHE_KEYS = [
  "visitme_user",
  SELECTED_COMMUNITY_KEY,
  SELECTED_COMMUNITY_ID_KEY,
  SELECTED_COMMUNITY_NAME_KEY,
  SKIP_COMMUNITY_AUTO_REDIRECT_KEY,
];

interface CommunityOption {
  id: string;
  slug: string;
  name: string;
}

export default function ChooseCommunityScreen() {
  const { session, isLoading: authLoading } = useSupabaseAuth();
  const {
    setUserData,
    communityId: activeCommunityId,
    communitySlug: activeCommunitySlug,
  } = useUser();
  const {
    resetCommunityData,
    fetchAlerts,
    fetchReservations,
    fetchVisits,
    fetchPackages,
    refreshSurveys,
  } = useResidentContext();
  const router = useRouter();
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();

  const { addBreadcrumb } = useCrashlytics();
  const { addBreadcrumb: addActionBreadcrumb } = useUserActionTracking();

  const [communities, setCommunities] = useState<CommunityOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [heroBg] = useState<number>(() => pickHeroBackground(now().hour()));
  const hasSelectedRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      resetCommunityData({ loadingState: false });
      return () => {
        if (hasSelectedRef.current) return;
        resetCommunityData({ loadingState: true });
        fetchAlerts();
        fetchReservations();
        fetchVisits();
        fetchPackages();
        refreshSurveys();
      };
    }, [
      fetchAlerts,
      fetchPackages,
      fetchReservations,
      fetchVisits,
      refreshSurveys,
      resetCommunityData,
    ]),
  );

  const loadCommunities = useCallback(async () => {
    setLoading(true);
    setError(null);
    setCommunities([]);
    addBreadcrumb("Loading communities", "data_fetch");

    try {
      if (!session?.user) {
        await AsyncStorage.multiRemove(SESSION_CACHE_KEYS);
        router.replace("/login");
        return;
      }

      const { data, error: membershipsError } = await supabase
        .from("user_communities")
        .select("community:community_id(id, slug, name)")
        .eq("user_id", session.user.id)
        .returns<CommunityMembershipRow[]>();

      if (membershipsError) {
        reportSupabaseError(
          membershipsError,
          "choose-community.loadCommunities",
        );
        throw membershipsError;
      }

      const formatted = (data ?? [])
        .map((entry) => entry.community)
        .filter(
          (c): c is { id: string; slug: string; name: string | null } =>
            !!c?.id && !!c?.slug,
        )
        .map((c) => ({
          id: c.id,
          slug: c.slug,
          name: c.name?.trim() || c.slug,
        }));

      if (formatted.length === 0) {
        setError("No encontramos comunidades asociadas a tu cuenta.");
        return;
      }

      setCommunities(formatted);
    } catch (err) {
      recordError(err as Error, "choose-community.loadCommunities");
      setError("No pudimos cargar tus comunidades. Intenta nuevamente.");
    } finally {
      setLoading(false);
    }
  }, [session, router, addBreadcrumb]);

  useEffect(() => {
    if (!authLoading) void loadCommunities();
  }, [authLoading, loadCommunities]);

  const handleSelect = async (community: CommunityOption) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectingId(community.id);
    hasSelectedRef.current = true;

    addActionBreadcrumb("Community selected", {
      communityId: community.id,
      communityName: community.name,
    });

    const isSameCommunity =
      (!!activeCommunityId && community.id === activeCommunityId) ||
      (!!activeCommunitySlug && community.slug === activeCommunitySlug);

    resetCommunityData({ loadingState: true });

    try {
      await AsyncStorage.multiSet([
        [SELECTED_COMMUNITY_KEY, community.slug],
        [SELECTED_COMMUNITY_ID_KEY, community.id],
        [SELECTED_COMMUNITY_NAME_KEY, community.name],
      ]);
      await setUserData({
        communitySlug: community.slug,
        communityId: community.id,
        communityName: community.name,
      });
      await AsyncStorage.removeItem(SKIP_COMMUNITY_AUTO_REDIRECT_KEY);

      if (isSameCommunity) {
        Promise.all([
          fetchAlerts(),
          fetchReservations(),
          fetchVisits(),
          fetchPackages(),
          refreshSurveys(),
        ]).catch((err) => {
          recordError(err as Error, "choose-community.refreshAfterSelect");
        });
      }

      router.replace({
        pathname: "/(tabs)",
        params: { community: community.slug },
      });
    } catch (err) {
      recordError(err as Error, "choose-community.handleSelect");
      Alert.alert(
        "Ups, algo falló",
        "No pudimos ingresar a la comunidad seleccionada.",
      );
    } finally {
      setSelectingId(null);
    }
  };

  const handleSignOut = async () => {
    addActionBreadcrumb("User signed out from choose-community");
    try {
      await supabase.auth.signOut();
    } catch (err) {
      recordError(err as Error, "choose-community.signOut");
    } finally {
      await AsyncStorage.multiRemove(SESSION_CACHE_KEYS);
      router.replace("/login");
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <StatusBar style="light" translucent />

      {/* Deep Navy Architectural Hero */}
      <View style={[styles.hero, { paddingTop: insets.top + 12 }]}>
        <Image source={heroBg} style={styles.heroBg} contentFit="cover" />
        <LinearGradient
          colors={[
            "rgba(13, 34, 69, 0.94)",
            "rgba(13, 34, 69, 0.78)",
            "rgba(13, 34, 69, 0.60)",
          ]}
          locations={[0, 0.55, 1]}
          style={StyleSheet.absoluteFill}
        />

        <View style={styles.heroTop}>
          {router.canGoBack() ? (
            <Pressable
              onPress={() => router.back()}
              accessibilityLabel="Volver"
              hitSlop={10}
              style={styles.heroBack}
            >
              <ChevronLeft size={20} color="#FFFFFF" />
            </Pressable>
          ) : (
            <View style={styles.brandRow}>
              <VisitmeLockMark size={22} />
              <Text style={styles.brandText}>Visitme</Text>
            </View>
          )}
        </View>

        <Text style={styles.heroTitle}>Elige tu comunidad</Text>
        <Text style={styles.heroSub}>
          Selecciona el edificio o condominio con el que quieres operar hoy.
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + 28, 40) },
        ]}
      >
        {authLoading || loading ? (
          <View style={{ gap: 12 }}>
            {[0, 1, 2].map((i) => (
              <VisitmeSkeleton key={i} height={74} borderRadius={22} />
            ))}
          </View>
        ) : error ? (
          <SmoothReveal distance={10}>
            <View
              style={[
                styles.errorCard,
                { backgroundColor: theme.card, borderColor: theme.line },
              ]}
            >
              <Text style={[styles.errorText, { color: VisitmePalette.danger }]}>
                {error}
              </Text>
              <TactilePressable
                onPress={loadCommunities}
                style={styles.retryBtn}
              >
                <Text style={styles.retryText}>Reintentar</Text>
              </TactilePressable>
            </View>
          </SmoothReveal>
        ) : (
          <View style={{ gap: 12 }}>
            {communities.map((c, idx) => {
              const isCurrent =
                c.id === activeCommunityId || c.slug === activeCommunitySlug;
              const isBusy = selectingId === c.id;
              return (
                <SmoothReveal
                  key={c.id}
                  delay={Math.min(idx * 50, 200)}
                  distance={12}
                >
                  <TactilePressable
                    onPress={() => void handleSelect(c)}
                    disabled={Boolean(selectingId) && !isBusy}
                    style={[
                      styles.commCard,
                      {
                        backgroundColor: theme.card,
                        borderColor: isCurrent
                          ? VisitmePalette.cobalt
                          : theme.line,
                        borderWidth: isCurrent ? 1.5 : 1,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.commIcon,
                        {
                          backgroundColor: isCurrent
                            ? VisitmePalette.navy
                            : theme.cardSubtle,
                        },
                      ]}
                    >
                      <Building2
                        size={20}
                        color={isCurrent ? "#FFFFFF" : theme.tint}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.commName, { color: theme.ink }]}>
                        {c.name}
                      </Text>
                      <Text style={[styles.commMeta, { color: theme.muted }]}>
                        {isCurrent ? "Comunidad activa" : "Tocar para ingresar"}
                      </Text>
                    </View>
                    {isBusy ? (
                      <ActivityIndicator size="small" color={theme.tint} />
                    ) : isCurrent ? (
                      <View style={styles.activeCheck}>
                        <Check size={14} color="#FFFFFF" strokeWidth={3} />
                      </View>
                    ) : (
                      <ChevronRight size={18} color={theme.muted} />
                    )}
                  </TactilePressable>
                </SmoothReveal>
              );
            })}
          </View>
        )}

        <TactilePressable
          onPress={handleSignOut}
          style={[
            styles.signOutBtn,
            { backgroundColor: theme.card, borderColor: theme.line },
          ]}
        >
          <LogOut size={16} color={VisitmePalette.danger} />
          <Text style={styles.signOutText}>Cerrar sesión</Text>
        </TactilePressable>
      </ScrollView>
    </View>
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
    overflow: "hidden",
    position: "relative",
  },
  heroBg: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.65,
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  heroBack: {
    width: 38,
    height: 38,
    borderRadius: 99,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  miniLock: {
    width: 22,
    height: 25,
    borderRadius: 8,
    backgroundColor: VisitmePalette.coral,
    alignItems: "center",
    justifyContent: "center",
  },
  miniLockHole: {
    width: 6,
    height: 9,
    borderRadius: 3,
    backgroundColor: VisitmePalette.navy,
  },
  brandText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 18,
    color: "#FFFFFF",
    letterSpacing: -0.4,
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
    gap: 18,
  },
  commCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    borderRadius: 22,
    padding: 15,
    minHeight: 74,
  },
  commIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  commName: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 15.5,
  },
  commMeta: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 12,
    marginTop: 2,
  },
  activeCheck: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: VisitmePalette.cobalt,
    alignItems: "center",
    justifyContent: "center",
  },
  errorCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 20,
    gap: 12,
    alignItems: "center",
  },
  errorText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 14,
    textAlign: "center",
  },
  retryBtn: {
    backgroundColor: VisitmePalette.navy,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
  },
  retryText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13.5,
    color: "#FFFFFF",
  },
  signOutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 18,
    borderWidth: 1,
    minHeight: 48,
    marginTop: 6,
  },
  signOutText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 14,
    color: VisitmePalette.danger,
  },
});
