import {
  TactilePressable,
  VisitmeSkeleton,
} from "@/components/resident/MotionPrimitives";
import {
  VISITME_EASE,
  VISITME_SPRING_SNAPPY,
} from "@/constants/motion";
import { VisitmeFonts, VisitmePalette } from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import type { ChatMessage } from "@/lib/chat/types";
import { useChatConversation } from "@/lib/chat/useChat";
import { useSupabaseAuth } from "@/providers/supabase-auth-provider";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ArrowUp, ChevronLeft, RotateCcw } from "lucide-react-native";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const statusLabels: Record<string, string> = {
  open: "Abierta",
  assigned: "En atención",
  pending_resident: "Tu turno",
  pending_internal: "En revisión",
  resolved: "Resuelta",
  closed: "Cerrada",
};

const timeLabel = (value: string) =>
  new Date(value).toLocaleTimeString("es-CL", {
    hour: "2-digit",
    minute: "2-digit",
  });

function AnimatedMessageBubble({
  item,
  local,
  onRetry,
}: {
  item: ChatMessage;
  local: boolean;
  onRetry: (msg: ChatMessage) => void;
}) {
  const theme = useVisitmeTheme();
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(reducedMotion ? 0 : 12);
  const scale = useSharedValue(reducedMotion ? 1 : 0.96);

  useEffect(() => {
    opacity.value = withTiming(1, { duration: 240, easing: VISITME_EASE });
    if (!reducedMotion) {
      translateY.value = withTiming(0, { duration: 280, easing: VISITME_EASE });
      scale.value = withSpring(1, VISITME_SPRING_SNAPPY);
    }
  }, [opacity, reducedMotion, scale, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }));

  if (item.message_type === "system") {
    return (
      <Animated.View style={[styles.system, animStyle]}>
        <View
          style={[
            styles.systemPill,
            { backgroundColor: theme.cardSubtle, borderColor: theme.line },
          ]}
        >
          <Text style={[styles.systemText, { color: theme.muted }]}>
            {item.body}
          </Text>
        </View>
      </Animated.View>
    );
  }

  return (
    <Animated.View
      style={[
        styles.messageRow,
        local && styles.messageRowLocal,
        animStyle,
      ]}
    >
      <View
        style={[
          styles.bubble,
          local
            ? {
                backgroundColor:
                  theme.mode === "dark"
                    ? VisitmePalette.cobalt
                    : VisitmePalette.navy,
                borderBottomRightRadius: 6,
              }
            : {
                backgroundColor: theme.card,
                borderColor: theme.line,
                borderWidth: 1,
                borderBottomLeftRadius: 6,
              },
        ]}
      >
        <Text
          style={[
            styles.body,
            { color: local ? "#FFFFFF" : theme.ink },
          ]}
        >
          {item.body}
        </Text>
        <View style={styles.messageMeta}>
          <Text
            style={[
              styles.time,
              {
                color: local ? "rgba(255,255,255,0.68)" : theme.muted,
              },
            ]}
          >
            {timeLabel(item.created_at)}
          </Text>
          {local && item.delivery_status === "sending" && (
            <Text style={[styles.time, { color: VisitmePalette.yellow }]}>
              Enviando…
            </Text>
          )}
          {local && item.delivery_status === "failed" && (
            <Pressable
              onPress={() => onRetry(item)}
              style={styles.retryRow}
            >
              <RotateCcw size={11} color={VisitmePalette.dangerSoft} />
              <Text style={styles.retry}>Reintentar</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Animated.View>
  );
}

export default function ChatDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversationId = Array.isArray(id) ? id[0] : id;
  const router = useRouter();
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const { session } = useSupabaseAuth();
  const chat = useChatConversation(conversationId);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const messageListRef = useRef<FlatList<ChatMessage>>(null);

  const canSend = draft.trim().length > 0 && !sending;
  const sendScale = useSharedValue(0.88);
  const pulseOpacity = useSharedValue(1);

  useEffect(() => {
    sendScale.value = withSpring(canSend ? 1 : 0.88, VISITME_SPRING_SNAPPY);
  }, [canSend, sendScale]);

  useEffect(() => {
    if (reducedMotion || !chat.connected) {
      pulseOpacity.value = 1;
      return;
    }
    pulseOpacity.value = withRepeat(
      withSequence(
        withTiming(0.4, { duration: 1100 }),
        withTiming(1, { duration: 1100 }),
      ),
      -1,
      false,
    );
  }, [chat.connected, pulseOpacity, reducedMotion]);

  const sendBtnStyle = useAnimatedStyle(() => ({
    transform: [{ scale: sendScale.value }],
  }));

  const pulseDotStyle = useAnimatedStyle(() => ({
    opacity: pulseOpacity.value,
  }));

  const scrollToBottom = () => {
    requestAnimationFrame(() => {
      messageListRef.current?.scrollToEnd({ animated: true });
    });
  };

  useEffect(() => {
    if (!chat.messages.length) return;
    const frame = requestAnimationFrame(() => {
      messageListRef.current?.scrollToEnd({ animated: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [chat.messages.length]);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const subShow = Keyboard.addListener(showEvent, () =>
      setTimeout(scrollToBottom, 80),
    );
    const subHide = Keyboard.addListener(hideEvent, () =>
      setTimeout(scrollToBottom, 80),
    );
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);

  const send = async () => {
    if (!draft.trim() || sending) return;
    const value = draft;
    setDraft("");
    setSending(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await chat.sendMessage(value);
    } catch {
      /* Failed message remains visible with retry button */
    } finally {
      setSending(false);
    }
  };

  if (!conversationId) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Text style={{ color: theme.ink, fontFamily: VisitmeFonts.bold }}>
          Conversación no encontrada.
        </Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: theme.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <StatusBar style="light" translucent />

      {/* Deep Navy Header */}
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <Pressable
          onPress={() => router.back()}
          accessibilityLabel="Volver"
          hitSlop={10}
          style={styles.backBtn}
        >
          <ChevronLeft size={20} color="#FFFFFF" />
        </Pressable>

        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={styles.headerTitle}>
            {chat.conversation?.subject ||
              chat.conversation?.category ||
              "Conversación"}
          </Text>
          <View style={styles.statusRow}>
            <Animated.View
              style={[
                styles.liveDot,
                {
                  backgroundColor: chat.connected
                    ? VisitmePalette.emerald
                    : VisitmePalette.yellow,
                },
                pulseDotStyle,
              ]}
            />
            <Text numberOfLines={1} style={styles.headerSub}>
              {statusLabels[chat.conversation?.status || ""] || "Chat"} ·{" "}
              {chat.connected ? "En línea" : "Reconectando…"}
              {(chat.conversation?.assignee?.name ||
                chat.conversation?.assigned_to_name) &&
                ` · ${chat.conversation?.assignee?.name || chat.conversation?.assigned_to_name}`}
            </Text>
          </View>
        </View>
      </View>

      {/* Body */}
      {chat.loading && !chat.conversation ? (
        <View style={styles.skeletonMessages}>
          <VisitmeSkeleton
            height={54}
            borderRadius={20}
            style={{ width: "68%", alignSelf: "flex-start" }}
          />
          <VisitmeSkeleton
            height={46}
            borderRadius={20}
            style={{ width: "56%", alignSelf: "flex-end" }}
          />
          <VisitmeSkeleton
            height={68}
            borderRadius={20}
            style={{ width: "74%", alignSelf: "flex-start" }}
          />
        </View>
      ) : chat.error && !chat.conversation ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{chat.error}</Text>
          <TactilePressable
            onPress={() => void chat.refresh()}
            style={styles.retryBtn}
          >
            <Text style={styles.retryBtnText}>Reintentar</Text>
          </TactilePressable>
        </View>
      ) : (
        <FlatList
          ref={messageListRef}
          style={{ flex: 1 }}
          data={chat.messages}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <AnimatedMessageBubble
              item={item}
              local={
                item.id.startsWith("local-") ||
                item.sender_id === session?.user.id
              }
              onRetry={(msg) => void chat.retryMessage(msg)}
            />
          )}
          contentContainerStyle={styles.messages}
          contentInsetAdjustmentBehavior="never"
          onLayout={scrollToBottom}
          onContentSizeChange={() => {
            if (chat.messages.length) scrollToBottom();
          }}
          keyboardShouldPersistTaps="handled"
          onEndReached={() => void chat.loadOlder()}
          onEndReachedThreshold={0.15}
          ListHeaderComponent={
            chat.loadingOlder ? (
              <ActivityIndicator
                color={theme.tint}
                style={{ marginBottom: 12 }}
              />
            ) : null
          }
          ListFooterComponent={<View style={{ height: 14 }} />}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={[styles.empty, { color: theme.muted }]}>
                Todavía no hay mensajes.
              </Text>
            </View>
          }
        />
      )}

      {/* Tactile Pill Composer */}
      <View
        style={[
          styles.composerWrap,
          {
            backgroundColor: theme.background,
            borderTopColor: theme.line,
            paddingBottom: Math.max(insets.bottom + 8, 14),
          },
        ]}
      >
        <View
          style={[
            styles.composerPill,
            { backgroundColor: theme.card, borderColor: theme.line },
          ]}
        >
          <TextInput
            value={draft}
            onChangeText={setDraft}
            style={[styles.composerInput, { color: theme.ink }]}
            placeholder="Escribe un mensaje..."
            placeholderTextColor={theme.muted}
            multiline
            maxLength={4000}
            blurOnSubmit={false}
          />
          <Animated.View style={sendBtnStyle}>
            <Pressable
              onPress={() => void send()}
              disabled={!canSend}
              accessibilityLabel="Enviar mensaje"
              style={[
                styles.sendCircle,
                {
                  backgroundColor: canSend
                    ? VisitmePalette.yellow
                    : theme.cardSubtle,
                },
              ]}
            >
              <ArrowUp
                size={19}
                strokeWidth={2.6}
                color={canSend ? VisitmePalette.yellowInk : theme.muted}
              />
            </Pressable>
          </Animated.View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  header: {
    backgroundColor: VisitmePalette.navy,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 18,
    paddingBottom: 16,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 99,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 17,
    color: "#FFFFFF",
    letterSpacing: -0.3,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 2,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  headerSub: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 12,
    color: "#93B2E1",
    flexShrink: 1,
  },
  skeletonMessages: {
    flex: 1,
    padding: 18,
    gap: 14,
  },
  messages: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 10,
    flexGrow: 1,
  },
  messageRow: {
    alignItems: "flex-start",
    width: "100%",
  },
  messageRowLocal: {
    alignItems: "flex-end",
  },
  bubble: {
    maxWidth: "82%",
    borderRadius: 22,
    paddingHorizontal: 15,
    paddingVertical: 11,
  },
  body: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 15,
    lineHeight: 21,
  },
  messageMeta: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 8,
    marginTop: 5,
  },
  time: {
    fontFamily: VisitmeFonts.semibold,
    fontSize: 10.5,
  },
  retryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  retry: {
    fontFamily: VisitmeFonts.bold,
    color: VisitmePalette.dangerSoft,
    fontSize: 11,
  },
  system: {
    alignItems: "center",
    paddingVertical: 6,
  },
  systemPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  systemText: {
    fontFamily: VisitmeFonts.semibold,
    fontSize: 11.5,
    textAlign: "center",
  },
  composerWrap: {
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  composerPill: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    borderRadius: 28,
    borderWidth: 1,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
  },
  composerInput: {
    flex: 1,
    maxHeight: 110,
    fontFamily: VisitmeFonts.medium,
    fontSize: 15,
    paddingVertical: 8,
  },
  sendCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  empty: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 14,
  },
  errorText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 14,
    color: VisitmePalette.danger,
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
