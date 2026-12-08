import {
  SmoothReveal,
  TactilePressable,
  VisitmeSkeleton,
} from "@/components/resident/MotionPrimitives";
import { VisitmeFonts, VisitmePalette } from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import type { ChatConversation } from "@/lib/chat/types";
import { useChatConversations } from "@/lib/chat/useChat";
import { useSupabaseAuth } from "@/providers/supabase-auth-provider";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  ChevronLeft,
  ChevronRight,
  Info,
  MessageCircle,
  Plus,
} from "lucide-react-native";
import React, { useCallback } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const statusLabels: Record<string, string> = {
  open: "Abierta",
  assigned: "En atención",
  pending_resident: "Tu turno",
  pending_internal: "En revisión",
  resolved: "Resuelta",
  closed: "Cerrada",
};

const dateLabel = (value?: string | null) =>
  value
    ? new Date(value).toLocaleDateString("es-CL", {
        day: "2-digit",
        month: "short",
      })
    : "";

export default function ChatListScreen() {
  const router = useRouter();
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();
  const { session, isLoading: authLoading } = useSupabaseAuth();
  const { conversations, loading, error, refresh, loadMore } =
    useChatConversations();

  const getStatusStyle = useCallback(
    (status: string) => {
      if (status === "pending_resident") {
        return {
          bg: "rgba(230, 90, 59, 0.14)",
          ink: VisitmePalette.coral,
          avatarBg: VisitmePalette.coral,
        };
      }
      if (status === "resolved" || status === "closed") {
        return {
          bg: theme.badgeOkBg,
          ink: theme.badgeOkInk,
          avatarBg: VisitmePalette.emerald,
        };
      }
      return {
        bg: theme.badgeWaitBg,
        ink: theme.badgeWaitInk,
        avatarBg: VisitmePalette.navy,
      };
    },
    [theme.badgeOkBg, theme.badgeOkInk, theme.badgeWaitBg, theme.badgeWaitInk],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: ChatConversation; index: number }) => {
      const st = getStatusStyle(item.status);
      return (
        <SmoothReveal delay={Math.min(index * 45, 180)} distance={12}>
          <TactilePressable
            style={[
              styles.card,
              { backgroundColor: theme.card, borderColor: theme.line },
            ]}
            onPress={() => {
              void Haptics.selectionAsync();
              router.push({
                pathname: "/chat/[id]" as never,
                params: { id: item.id },
              });
            }}
            accessibilityRole="button"
          >
            <View style={[styles.avatar, { backgroundColor: st.avatarBg }]}>
              <MessageCircle size={19} color="#FFFFFF" strokeWidth={2.2} />
            </View>

            <View style={{ flex: 1 }}>
              <View style={styles.cardHeader}>
                <Text
                  numberOfLines={1}
                  style={[styles.subject, { color: theme.ink }]}
                >
                  {item.subject || item.category || "Consulta a conserjería"}
                </Text>
                <Text style={[styles.date, { color: theme.muted }]}>
                  {dateLabel(item.last_message_at || item.created_at)}
                </Text>
              </View>

              <Text
                numberOfLines={2}
                style={[styles.preview, { color: theme.muted }]}
              >
                {item.last_message?.body || "Sin mensajes todavía"}
              </Text>

              <View style={styles.cardFooter}>
                <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                  <Text style={[styles.statusText, { color: st.ink }]}>
                    {statusLabels[item.status] || item.status}
                  </Text>
                </View>

                {item.unread_count > 0 && (
                  <View style={styles.unreadBadge}>
                    <Text style={styles.unreadBadgeText}>
                      {item.unread_count}
                    </Text>
                  </View>
                )}

                {item.reopened && (
                  <Text style={[styles.reopened, { color: theme.badgeOkInk }]}>
                    Reabierta
                  </Text>
                )}
              </View>
            </View>

            <ChevronRight size={17} color={theme.muted} />
          </TactilePressable>
        </SmoothReveal>
      );
    },
    [getStatusStyle, router, theme.badgeOkInk, theme.card, theme.ink, theme.line, theme.muted],
  );

  if (authLoading || !session) {
    return (
      <View style={[styles.root, { backgroundColor: theme.background }]}>
        <View style={[styles.hero, { paddingTop: insets.top + 12 }]}>
          <VisitmeSkeleton
            height={36}
            borderRadius={12}
            style={{ width: 140, opacity: 0.25 }}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <StatusBar style="light" translucent />

      {/* Deep Navy Animated Header */}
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

          <TactilePressable
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push("/chat/new" as never);
            }}
            style={styles.newBtn}
          >
            <Plus size={16} color={VisitmePalette.yellowInk} strokeWidth={2.6} />
            <Text style={styles.newBtnText}>Nueva</Text>
          </TactilePressable>
        </View>

        <Text style={styles.heroTitle}>Chat</Text>
        <Text style={styles.heroSub}>Conversa directo con conserjería</Text>
      </View>

      {/* Notice Pill */}
      <View style={styles.noticeWrap}>
        <View
          style={[
            styles.noticeBar,
            { backgroundColor: theme.cardSubtle, borderColor: theme.line },
          ]}
        >
          <Info size={14} color={theme.muted} />
          <Text style={[styles.noticeText, { color: theme.muted }]}>
            Este chat no reemplaza los canales de emergencia.
          </Text>
        </View>
      </View>

      {loading && conversations.length === 0 ? (
        <View style={styles.skeletonList}>
          {[0, 1, 2, 3].map((i) => (
            <View
              key={i}
              style={[
                styles.card,
                { backgroundColor: theme.card, borderColor: theme.line },
              ]}
            >
              <VisitmeSkeleton
                height={44}
                borderRadius={15}
                style={{ width: 44 }}
              />
              <View style={{ flex: 1, gap: 8 }}>
                <VisitmeSkeleton
                  height={15}
                  borderRadius={7}
                  style={{ width: "64%" }}
                />
                <VisitmeSkeleton
                  height={12}
                  borderRadius={6}
                  style={{ width: "88%" }}
                />
                <VisitmeSkeleton
                  height={20}
                  borderRadius={99}
                  style={{ width: 76 }}
                />
              </View>
            </View>
          ))}
        </View>
      ) : error && conversations.length === 0 ? (
        <View style={styles.center}>
          <Text style={[styles.error, { color: VisitmePalette.danger }]}>
            {error}
          </Text>
          <TactilePressable
            onPress={() => void refresh()}
            style={styles.retryBtn}
          >
            <Text style={styles.retryBtnText}>Reintentar</Text>
          </TactilePressable>
        </View>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            conversations.length ? styles.list : styles.emptyList,
            { paddingBottom: Math.max(insets.bottom + 24, 36) },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={() => void refresh()}
              tintColor={theme.tint}
            />
          }
          onEndReached={() => void loadMore()}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={
            <SmoothReveal delay={60} distance={12} style={styles.center}>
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
                  <MessageCircle size={24} color={theme.tint} />
                </View>
                <Text style={[styles.emptyTitle, { color: theme.ink }]}>
                  Aún no tienes conversaciones
                </Text>
                <Text style={[styles.emptyText, { color: theme.muted }]}>
                  Crea una consulta para conserjería o administración y te responderemos por aquí.
                </Text>
              </View>
            </SmoothReveal>
          }
        />
      )}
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
  newBtn: {
    backgroundColor: VisitmePalette.yellow,
    borderRadius: 999,
    paddingHorizontal: 15,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  newBtnText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 13.5,
    color: VisitmePalette.yellowInk,
  },
  heroTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 30,
    letterSpacing: -0.8,
    color: "#FFFFFF",
  },
  heroSub: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 13.5,
    color: "#93B2E1",
    marginTop: 2,
  },
  noticeWrap: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 6,
  },
  noticeBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  noticeText: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 12,
    flex: 1,
  },
  skeletonList: {
    paddingHorizontal: 18,
    paddingTop: 10,
    gap: 11,
  },
  list: {
    paddingHorizontal: 18,
    paddingTop: 10,
    gap: 11,
  },
  emptyList: {
    flexGrow: 1,
    paddingHorizontal: 18,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 22,
    borderWidth: 1,
    padding: 14,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  subject: {
    flex: 1,
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 15,
  },
  date: {
    fontFamily: VisitmeFonts.semibold,
    fontSize: 11.5,
  },
  preview: {
    fontFamily: VisitmeFonts.regular,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 9,
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  statusText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 11,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    backgroundColor: VisitmePalette.coral,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadBadgeText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 11,
    color: "#FFFFFF",
  },
  reopened: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 11,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  emptyCard: {
    width: "100%",
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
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
    textAlign: "center",
  },
  emptyText: {
    fontFamily: VisitmeFonts.regular,
    fontSize: 13.5,
    textAlign: "center",
    lineHeight: 20,
  },
  error: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 14,
    textAlign: "center",
    marginBottom: 14,
  },
  retryBtn: {
    backgroundColor: VisitmePalette.navy,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 999,
  },
  retryBtnText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13.5,
    color: "#FFFFFF",
  },
});
