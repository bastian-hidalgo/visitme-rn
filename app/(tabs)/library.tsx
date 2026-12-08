import DocumentCard from "@/components/resident/documents/DocumentCard";
import {
  SmoothReveal,
  VisitmeSkeleton,
} from "@/components/resident/MotionPrimitives";
import { SKIP_COMMUNITY_AUTO_REDIRECT_KEY } from "@/constants/storageKeys";
import {
  VisitmeFonts,
  VisitmePalette,
  VisitmePieces,
} from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import {
  COMMUNITY_DOCUMENT_CATEGORY_OPTIONS,
  sortCommunityDocuments,
  type CommunityDocument,
  type CommunityDocumentCategory,
} from "@/lib/community-documents";
import { supabase } from "@/lib/supabase";
import { useSupabaseAuth } from "@/providers/supabase-auth-provider";
import { useUser } from "@/providers/user-provider";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ChevronLeft, FileText, Search } from "lucide-react-native";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";

export default function CommunityLibraryScreen() {
  const router = useRouter();
  const theme = useVisitmeTheme();
  const params = useLocalSearchParams();
  const { session, isLoading: authLoading } = useSupabaseAuth();
  const {
    id,
    communityId,
    communitySlug: userCommunitySlug,
    communityName,
    loading: userLoading,
  } = useUser();
  const insets = useSafeAreaInsets();

  const [allowed, setAllowed] = useState(false);
  const [documents, setDocuments] = useState<CommunityDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<
    "all" | CommunityDocumentCategory
  >("all");

  const routeCommunitySlug = Array.isArray(params.community)
    ? params.community[0]
    : (params.community as string | undefined);

  useEffect(() => {
    if (authLoading || userLoading) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    if (!id) {
      router.replace("/choose-community");
      return;
    }

    const checkCommunity = async () => {
      setAllowed(false);
      const selected =
        (await AsyncStorage.getItem("selected_community")) || userCommunitySlug;

      if (!selected) {
        await AsyncStorage.setItem(SKIP_COMMUNITY_AUTO_REDIRECT_KEY, "true");
        router.replace("/choose-community");
        return;
      }

      if (routeCommunitySlug && routeCommunitySlug !== selected) {
        router.replace({
          pathname: "/library",
          params: { community: selected },
        });
        return;
      }
      setAllowed(true);
    };

    void checkCommunity();
  }, [
    authLoading,
    userLoading,
    session,
    id,
    routeCommunitySlug,
    router,
    userCommunitySlug,
  ]);

  const fetchDocuments = useCallback(async () => {
    if (!communityId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("community_documents")
      .select("*")
      .eq("community_id", communityId)
      .order("published_at", { ascending: false });

    if (error) {
      console.error("[CommunityLibraryScreen] Error fetching documents", error);
      Toast.show({ type: "error", text1: "No pudimos cargar la biblioteca" });
      setDocuments([]);
    } else {
      setDocuments(sortCommunityDocuments(data ?? []));
    }
    setLoading(false);
  }, [communityId]);

  useEffect(() => {
    if (!allowed || !communityId) return;
    void fetchDocuments();
  }, [allowed, communityId, fetchDocuments]);

  const filteredDocuments = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();
    return documents.filter((doc) => {
      const category =
        (doc.category as CommunityDocumentCategory | null) ?? "otro";
      const matchesCategory =
        categoryFilter === "all" || category === categoryFilter;
      if (!matchesCategory) return false;
      if (!normalizedSearch) return true;
      return (
        doc.title.toLowerCase().includes(normalizedSearch) ||
        (doc.description ?? "").toLowerCase().includes(normalizedSearch)
      );
    });
  }, [documents, searchTerm, categoryFilter]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchDocuments();
    setRefreshing(false);
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="light" translucent />

      {/* Deep Navy Hero with Subtle Book Backdrop */}
      <View style={[styles.hero, { paddingTop: insets.top + 12 }]}>
        <Image
          source={VisitmePieces.reservationsBook}
          style={styles.heroBg}
          contentFit="cover"
        />
        <LinearGradient
          colors={[
            "rgba(13, 34, 69, 0.94)",
            "rgba(13, 34, 69, 0.80)",
            "rgba(13, 34, 69, 0.62)",
          ]}
          locations={[0, 0.55, 1]}
          start={{ x: 0, y: 0.2 }}
          end={{ x: 1, y: 0.9 }}
          style={StyleSheet.absoluteFill}
        />

        <View style={styles.heroTop}>
          <Pressable
            onPress={() => router.back()}
            accessibilityLabel="Volver"
            hitSlop={10}
            style={styles.heroBack}
          >
            <ChevronLeft size={20} color="#FFFFFF" />
          </Pressable>

          <View style={styles.countPill}>
            <FileText size={13} color={VisitmePalette.yellow} />
            <Text style={styles.countPillText}>
              {loading ? "…" : `${documents.length} archivos`}
            </Text>
          </View>
        </View>

        <Text style={styles.heroTitle}>Biblioteca digital</Text>
        <Text style={styles.heroSub} numberOfLines={2}>
          Reglamentos, actas y documentos de {communityName || "tu comunidad"}
        </Text>
      </View>

      {/* Search & Category Chips */}
      <View style={styles.filtersWrap}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: theme.card, borderColor: theme.line },
          ]}
        >
          <Search size={17} color={theme.muted} />
          <TextInput
            placeholder="Buscar documento..."
            placeholderTextColor={theme.muted}
            value={searchTerm}
            onChangeText={setSearchTerm}
            style={[styles.searchInput, { color: theme.ink }]}
            autoCorrect={false}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {[
            { value: "all" as const, label: "Todas" },
            ...COMMUNITY_DOCUMENT_CATEGORY_OPTIONS,
          ].map((option) => {
            const active = categoryFilter === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setCategoryFilter(option.value);
                }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? VisitmePalette.navy : theme.card,
                    borderColor: active ? VisitmePalette.navy : theme.line,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? "#FFFFFF" : theme.ink },
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Content */}
      {authLoading || userLoading || !allowed || loading ? (
        <View style={styles.skeletonList}>
          {[0, 1, 2].map((i) => (
            <VisitmeSkeleton key={i} height={96} borderRadius={22} />
          ))}
        </View>
      ) : filteredDocuments.length === 0 ? (
        <SmoothReveal delay={50} distance={12} style={styles.emptyWrap}>
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: theme.card, borderColor: theme.line },
            ]}
          >
            <View
              style={[styles.emptyIcon, { backgroundColor: theme.cardSubtle }]}
            >
              <FileText size={24} color={theme.tint} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.ink }]}>
              Aún no hay documentos
            </Text>
            <Text style={[styles.emptySub, { color: theme.muted }]}>
              Cuando tu administración publique reglamentos o actas, aparecerán aquí.
            </Text>
          </View>
        </SmoothReveal>
      ) : (
        <FlatList
          data={filteredDocuments}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 18,
            paddingTop: 6,
            paddingBottom: Math.max(insets.bottom + 116, 128),
            gap: 12,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={theme.tint}
            />
          }
          renderItem={({ item, index }) => (
            <SmoothReveal delay={Math.min(index * 45, 180)} distance={12}>
              <DocumentCard document={item} />
            </SmoothReveal>
          )}
        />
      )}

      <Toast />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hero: {
    backgroundColor: VisitmePalette.navy,
    paddingHorizontal: 20,
    paddingBottom: 22,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: "hidden",
    position: "relative",
  },
  heroBg: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.6,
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
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  countPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.14)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  countPillText: {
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
    marginTop: 3,
  },
  filtersWrap: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 10,
    gap: 10,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    minHeight: 48,
  },
  searchInput: {
    flex: 1,
    fontFamily: VisitmeFonts.medium,
    fontSize: 14.5,
    paddingVertical: 8,
  },
  chipsRow: {
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 12.5,
  },
  skeletonList: {
    paddingHorizontal: 18,
    paddingTop: 6,
    gap: 12,
  },
  emptyWrap: {
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  emptyCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 26,
    alignItems: "center",
    gap: 8,
  },
  emptyIcon: {
    width: 50,
    height: 50,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 17,
  },
  emptySub: {
    fontFamily: VisitmeFonts.regular,
    fontSize: 13.5,
    textAlign: "center",
    lineHeight: 20,
  },
});
