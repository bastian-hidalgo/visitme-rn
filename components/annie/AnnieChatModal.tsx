import { AnimatedAnnieMessage } from "@/components/annie/AnimatedAnnieMessage";
import { AnnieAvatar } from "@/components/annie/AnnieAvatar";
import { PendingActionCard } from "@/components/annie/PendingActionCard";
import { VisitmeFonts, VisitmePalette } from "@/constants/theme";
import type {
  AnnieErrorState,
  AnnieMessage,
} from "@/hooks/useAnnieAssistant";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import type { AssistantMeta } from "@/services/assistantApi";
import * as Haptics from "expo-haptics";
import {
  AlertCircle,
  ArrowUp,
  Info,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react-native";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  type KeyboardEvent,
  type LayoutChangeEvent,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface AnnieChatModalProps {
  visible: boolean;
  meta: AssistantMeta;
  messages: AnnieMessage[];
  sending: boolean;
  error: AnnieErrorState | null;
  onClose: () => void;
  onReset: () => void;
  onSend: (text: string) => Promise<{ ok: boolean; retryable: boolean }>;
  onRetry: () => Promise<{ ok: boolean; retryable: boolean }>;
  onConfirmAction: (
    messageId: string,
    token: string,
    expiresAt?: number,
  ) => void;
  onDismissAction: (messageId: string) => void;
  onMessageAnimated: (messageId: string) => void;
  onClearError: () => void;
}

export function AnnieChatModal({
  visible,
  meta,
  messages,
  sending,
  error,
  onClose,
  onReset,
  onSend,
  onRetry,
  onConfirmAction,
  onDismissAction,
  onMessageAnimated,
  onClearError,
}: AnnieChatModalProps) {
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const scrollRef = useRef<ScrollView>(null);
  const initialBackdropHeightRef = useRef(0);
  const currentBackdropHeightRef = useRef(0);
  const lastKeyboardHeightRef = useRef(0);
  const [draft, setDraft] = useState("");
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [androidKeyboardOffset, setAndroidKeyboardOffset] = useState(0);
  const [rendered, setRendered] = useState(visible);

  if (visible && !rendered) {
    setRendered(true);
  }

  const progress = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const transitionAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const prevVisibleRef = useRef(visible);

  useEffect(() => {
    if (prevVisibleRef.current === visible) return;
    prevVisibleRef.current = visible;

    transitionAnimRef.current?.stop();

    if (visible) {
      const openAnim = Animated.timing(progress, {
        toValue: 1,
        duration: 320,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      });
      transitionAnimRef.current = openAnim;
      openAnim.start();
    } else {
      const closeAnim = Animated.timing(progress, {
        toValue: 0,
        duration: 240,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      });
      transitionAnimRef.current = closeAnim;
      closeAnim.start(({ finished }) => {
        if (finished) {
          setRendered(false);
        }
      });
    }
  }, [visible, progress]);

  useEffect(() => {
    return () => {
      transitionAnimRef.current?.stop();
    };
  }, []);

  const scrollToBottom = useCallback((animated = true) => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollToEnd({ animated });
    });
  }, []);

  const recomputeAndroidOffset = useCallback(() => {
    if (Platform.OS !== "android") return;
    const kbHeight = lastKeyboardHeightRef.current;
    if (kbHeight <= 0) {
      setAndroidKeyboardOffset(0);
      return;
    }
    // En Android 11+ edge-to-edge, RN reporta endCoordinates.height = imeInsets.bottom - barInsets.bottom,
    // mientras que el Modal statusBarTranslucent llega hasta el borde inferior físico (incluyendo insets.bottom).
    const fullImeHeight = kbHeight + insets.bottom;
    const osShrink = Math.max(
      initialBackdropHeightRef.current - currentBackdropHeightRef.current,
      0,
    );
    setAndroidKeyboardOffset(Math.max(fullImeHeight - osShrink, 0));
  }, [insets.bottom]);

  const handleBackdropLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { height } = event.nativeEvent.layout;
      currentBackdropHeightRef.current = height;
      if (lastKeyboardHeightRef.current === 0 && height > 0) {
        initialBackdropHeightRef.current = Math.max(
          initialBackdropHeightRef.current,
          height,
        );
      }
      recomputeAndroidOffset();
    },
    [recomputeAndroidOffset],
  );

  const handleClose = useCallback(() => {
    Keyboard.dismiss();
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (visible) {
      scrollToBottom(false);
    }
  }, [visible, messages.length, sending, scrollToBottom]);

  useEffect(() => {
    if (!visible) {
      setKeyboardVisible(false);
      lastKeyboardHeightRef.current = 0;
      initialBackdropHeightRef.current = 0;
      setAndroidKeyboardOffset(0);
      return;
    }

    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (event: KeyboardEvent) => {
      setKeyboardVisible(true);
      if (Platform.OS === "android") {
        lastKeyboardHeightRef.current = event.endCoordinates.height;
        recomputeAndroidOffset();
      }
      setTimeout(() => scrollToBottom(true), 80);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardVisible(false);
      if (Platform.OS === "android") {
        lastKeyboardHeightRef.current = 0;
        setAndroidKeyboardOffset(0);
      }
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [visible, recomputeAndroidOffset, scrollToBottom]);

  useEffect(() => {
    if (Platform.OS !== "android" || !visible) return;
    const backSub = BackHandler.addEventListener("hardwareBackPress", () => {
      handleClose();
      return true;
    });
    return () => backSub.remove();
  }, [visible, handleClose]);

  const handleSendText = useCallback(
    async (textToSend: string, fromInput: boolean) => {
      const trimmed = textToSend.trim();
      if (!trimmed || sending) return;

      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      if (fromInput) {
        setDraft("");
      }

      const result = await onSend(trimmed);
      if (!result.ok && fromInput) {
        // Conservar el texto escrito si falló el envío
        setDraft(trimmed);
      }
    },
    [onSend, sending],
  );

  const handleSubmit = () => {
    void handleSendText(draft, true);
  };

  const handleSuggestionPress = (suggestion: string) => {
    void handleSendText(suggestion, false);
  };

  const handleRetry = async () => {
    void Haptics.selectionAsync();
    const result = await onRetry();
    if (result.ok) {
      setDraft("");
    }
  };

  const handleReset = () => {
    void Haptics.selectionAsync();
    onReset();
  };

  const isDark = theme.mode === "dark";
  const canSend = draft.trim().length > 0 && !sending;
  const topSpacerHeight = keyboardVisible
    ? insets.top + 28
    : Math.max(insets.top + 44, Math.round(windowHeight * 0.11));

  if (!rendered) {
    return null;
  }

  const sheetOffscreenY = Math.max(windowHeight, 640);
  const sheetTranslateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [sheetOffscreenY, 0],
  });

  const sheetContent = (
    <>
      <Animated.View
        pointerEvents="none"
        style={[styles.backdropDim, { opacity: progress }]}
      />

      <Pressable
        style={{ height: topSpacerHeight, width: "100%" }}
        onPress={handleClose}
        accessibilityLabel="Cerrar chat de Annie"
      />

      <Animated.View
        style={[
          styles.sheet,
          {
            backgroundColor: theme.background,
            borderColor: theme.line,
            transform: [{ translateY: sheetTranslateY }],
          },
        ]}
      >
            {/* Header con avatar sobresaliendo sutilmente del borde superior */}
            <View
              style={[
                styles.header,
                {
                  backgroundColor: theme.card,
                  borderBottomColor: theme.line,
                },
              ]}
            >
              <View style={styles.headerLeft}>
                <View
                  style={[
                    styles.avatarProtrudeWrap,
                    {
                      borderColor: theme.card,
                      backgroundColor: theme.card,
                    },
                  ]}
                >
                  <AnnieAvatar
                    size={54}
                    borderRadius={16}
                    thinking={sending}
                    animate={visible}
                    showOnlineDot
                    dotBorderColor={theme.card}
                  />
                </View>

                <View style={styles.headerTitles}>
                  <Text
                    numberOfLines={1}
                    style={[styles.headerTitle, { color: theme.ink }]}
                  >
                    Annie · Asistente Visitme
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.headerSubtitle,
                      { color: sending ? theme.tint : theme.muted },
                    ]}
                  >
                    {sending ? "Consultando..." : meta.communityName}
                  </Text>
                </View>
              </View>

              <View style={styles.headerActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Limpiar conversación"
                  onPress={handleReset}
                  disabled={sending && messages.length === 0}
                  style={({ pressed }) => [
                    styles.iconBtn,
                    {
                      backgroundColor: theme.cardSubtle,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <RotateCcw size={17} color={theme.ink} />
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Cerrar asistente"
                  onPress={handleClose}
                  style={({ pressed }) => [
                    styles.iconBtn,
                    {
                      backgroundColor: theme.cardSubtle,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <X size={18} color={theme.ink} />
                </Pressable>
              </View>
            </View>

            {/* Franja discreta obligatoria */}
            <View
              style={[
                styles.disclaimerBar,
                {
                  backgroundColor: isDark
                    ? "rgba(255, 255, 255, 0.04)"
                    : "rgba(13, 34, 69, 0.04)",
                  borderBottomColor: theme.line,
                },
              ]}
            >
              <Info size={13} color={theme.muted} />
              <Text style={[styles.disclaimerText, { color: theme.muted }]}>
                Asistente IA · No reemplaza conserjería ni atiende emergencias
              </Text>
            </View>

            {/* Conversación */}
            <ScrollView
              ref={scrollRef}
              style={styles.messagesScroll}
              contentContainerStyle={styles.messagesContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              onContentSizeChange={() => scrollToBottom(false)}
            >
              {messages.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <View
                    style={[
                      styles.assistantBubble,
                      styles.welcomeBubble,
                      {
                        backgroundColor: theme.card,
                        borderColor: theme.line,
                      },
                    ]}
                  >
                    <View style={styles.welcomeTag}>
                      <Sparkles size={13} color={theme.tint} />
                      <Text
                        style={[styles.welcomeTagText, { color: theme.tint }]}
                      >
                        Conserjería IA
                      </Text>
                    </View>
                    <Text style={[styles.welcomeText, { color: theme.ink }]}>
                      ¡Hola! Soy Annie, tu asistente de{" "}
                      <Text style={{ fontFamily: VisitmeFonts.bold }}>
                        {meta.communityName}
                      </Text>
                      . Pregúntame por tus gastos comunes, encomiendas, visitas
                      o reservas de espacios comunes.
                    </Text>
                  </View>

                  {meta.suggestions.length > 0 && (
                    <View style={styles.suggestionsWrap}>
                      <Text
                        style={[
                          styles.suggestionsLabel,
                          { color: theme.muted },
                        ]}
                      >
                        Preguntas sugeridas
                      </Text>
                      <View style={styles.suggestionsList}>
                        {meta.suggestions.map((suggestion) => (
                          <Pressable
                            key={suggestion}
                            accessibilityRole="button"
                            disabled={sending}
                            onPress={() => handleSuggestionPress(suggestion)}
                            style={({ pressed }) => [
                              styles.suggestionChip,
                              {
                                backgroundColor: theme.card,
                                borderColor: theme.line,
                                opacity: pressed ? 0.78 : 1,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.suggestionText,
                                { color: theme.ink },
                              ]}
                            >
                              {suggestion}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  )}
                </View>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === "user";

                  if (isUser) {
                    return (
                      <View key={msg.id} style={styles.userRow}>
                        <View
                          style={[
                            styles.userBubble,
                            {
                              backgroundColor: isDark
                                ? VisitmePalette.cobalt
                                : VisitmePalette.navy,
                            },
                          ]}
                        >
                          <Text style={styles.userText}>{msg.content}</Text>
                        </View>
                      </View>
                    );
                  }

                  return (
                    <View key={msg.id} style={styles.assistantRow}>
                      <View
                        style={[
                          styles.assistantBubble,
                          {
                            backgroundColor: theme.card,
                            borderColor: theme.line,
                          },
                        ]}
                      >
                        <AnimatedAnnieMessage
                          content={msg.content}
                          animate={Boolean(msg.animate)}
                          onProgress={() => scrollToBottom(false)}
                          onComplete={() => onMessageAnimated(msg.id)}
                        />
                      </View>

                      {msg.pendingAction && (
                        <PendingActionCard
                          action={msg.pendingAction}
                          status={msg.actionStatus ?? "pending"}
                          disabled={sending}
                          onConfirm={() =>
                            onConfirmAction(
                              msg.id,
                              msg.pendingAction!.token,
                              msg.pendingAction!.expiresAt,
                            )
                          }
                          onDismiss={() => onDismissAction(msg.id)}
                        />
                      )}
                    </View>
                  );
                })
              )}

              {sending && (
                <View style={styles.assistantRow}>
                  <View
                    style={[
                      styles.thinkingBubble,
                      {
                        backgroundColor: theme.card,
                        borderColor: theme.line,
                      },
                    ]}
                  >
                    <ActivityIndicator size="small" color={theme.tint} />
                    <Text
                      style={[styles.thinkingText, { color: theme.muted }]}
                    >
                      Annie está consultando...
                    </Text>
                  </View>
                </View>
              )}
            </ScrollView>

            {/* Banner de error con opción de reintento */}
            {error && (
              <View
                style={[
                  styles.errorBanner,
                  {
                    backgroundColor: isDark
                      ? "rgba(220, 38, 38, 0.16)"
                      : "#FEF2F2",
                    borderColor: isDark
                      ? "rgba(248, 113, 113, 0.35)"
                      : "#FECACA",
                  },
                ]}
              >
                <AlertCircle
                  size={16}
                  color={isDark ? "#FCA5A5" : VisitmePalette.danger}
                />
                <Text
                  style={[
                    styles.errorText,
                    { color: isDark ? "#FECACA" : "#991B1B" },
                  ]}
                >
                  {error.message}
                </Text>

                {error.retryable ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Reintentar envío"
                    onPress={handleRetry}
                    style={({ pressed }) => [
                      styles.retryBtn,
                      {
                        backgroundColor: isDark
                          ? "rgba(255,255,255,0.12)"
                          : "#FFFFFF",
                        opacity: pressed ? 0.75 : 1,
                      },
                    ]}
                  >
                    <RefreshCw
                      size={13}
                      color={isDark ? "#FFFFFF" : "#991B1B"}
                    />
                    <Text
                      style={[
                        styles.retryBtnText,
                        { color: isDark ? "#FFFFFF" : "#991B1B" },
                      ]}
                    >
                      Reintentar
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Cerrar aviso"
                    onPress={onClearError}
                    hitSlop={8}
                  >
                    <X
                      size={15}
                      color={isDark ? "#FCA5A5" : VisitmePalette.danger}
                    />
                  </Pressable>
                )}
              </View>
            )}

            {/* Barra de entrada */}
            <View
              style={[
                styles.inputBar,
                {
                  backgroundColor: theme.card,
                  borderTopColor: theme.line,
                  paddingBottom: keyboardVisible
                    ? 10
                    : Math.max(insets.bottom, 12),
                },
              ]}
            >
              <View
                style={[
                  styles.inputShell,
                  {
                    backgroundColor: theme.cardSubtle,
                    borderColor: theme.line,
                  },
                ]}
              >
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  placeholder="Pregúntale a Annie..."
                  placeholderTextColor={theme.muted}
                  multiline
                  maxLength={500}
                  editable={!sending}
                  returnKeyType="send"
                  blurOnSubmit={false}
                  onSubmitEditing={handleSubmit}
                  style={[styles.input, { color: theme.ink }]}
                />

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Enviar pregunta"
                  disabled={!canSend}
                  onPress={handleSubmit}
                  style={({ pressed }) => [
                    styles.sendBtn,
                    {
                      backgroundColor: canSend
                        ? isDark
                          ? VisitmePalette.yellow
                          : VisitmePalette.navy
                        : theme.line,
                      opacity: pressed && canSend ? 0.85 : 1,
                    },
                  ]}
                >
                  <ArrowUp
                    size={18}
                    strokeWidth={2.4}
                    color={
                      canSend
                        ? isDark
                          ? VisitmePalette.navy
                          : "#FFFFFF"
                        : theme.muted
                    }
                  />
                </Pressable>
              </View>

              {draft.length >= 420 && (
                <Text style={[styles.charCount, { color: theme.muted }]}>
                  {draft.length}/500
                </Text>
              )}
            </View>
          </Animated.View>
    </>
  );

  if (Platform.OS === "android") {
    return (
      <View
        style={styles.androidOverlay}
        pointerEvents={visible ? "box-none" : "none"}
      >
        <View
          onLayout={handleBackdropLayout}
          style={[
            styles.backdrop,
            androidKeyboardOffset > 0
              ? { paddingBottom: androidKeyboardOffset }
              : null,
          ]}
        >
          {sheetContent}
        </View>
      </View>
    );
  }

  return (
    <Modal
      visible={rendered}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
        {sheetContent}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  androidOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1000,
    elevation: 1000,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "transparent",
  },
  backdropDim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(7, 18, 38, 0.52)",
  },
  sheet: {
    flex: 1,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    overflow: "visible",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderBottomWidth: 1,
    overflow: "visible",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    marginRight: 8,
  },
  avatarProtrudeWrap: {
    marginTop: -24,
    padding: 3,
    borderRadius: 20,
    borderWidth: 2,
    shadowColor: VisitmePalette.navy,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 8,
  },
  headerTitles: {
    flex: 1,
    gap: 1,
  },
  headerTitle: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 15.5,
    letterSpacing: -0.2,
  },
  headerSubtitle: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 12.5,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  disclaimerBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderBottomWidth: 1,
  },
  disclaimerText: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 11.5,
    letterSpacing: -0.1,
  },
  messagesScroll: {
    flex: 1,
  },
  messagesContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 20,
    gap: 12,
  },
  emptyWrap: {
    gap: 16,
  },
  welcomeBubble: {
    maxWidth: "100%",
    gap: 6,
  },
  welcomeTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  welcomeTagText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 11.5,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  welcomeText: {
    fontFamily: VisitmeFonts.regular,
    fontSize: 14.5,
    lineHeight: 21,
  },
  suggestionsWrap: {
    gap: 8,
  },
  suggestionsLabel: {
    fontFamily: VisitmeFonts.semibold,
    fontSize: 12,
    paddingLeft: 2,
  },
  suggestionsList: {
    gap: 8,
  },
  suggestionChip: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  suggestionText: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 13.5,
    lineHeight: 19,
  },
  userRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  userBubble: {
    maxWidth: "82%",
    borderRadius: 18,
    borderBottomRightRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  userText: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 14.5,
    lineHeight: 20,
    color: "#FFFFFF",
  },
  assistantRow: {
    alignItems: "flex-start",
    width: "100%",
    maxWidth: "92%",
  },
  assistantBubble: {
    borderRadius: 18,
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  thinkingBubble: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 18,
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  thinkingText: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 13.5,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  errorText: {
    flex: 1,
    fontFamily: VisitmeFonts.medium,
    fontSize: 12.5,
    lineHeight: 17,
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryBtnText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 12,
  },
  inputBar: {
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  inputShell: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 22,
    borderWidth: 1,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 8,
  },
  input: {
    flex: 1,
    fontFamily: VisitmeFonts.regular,
    fontSize: 14.5,
    lineHeight: Platform.OS === "ios" ? 20 : undefined,
    maxHeight: 100,
    paddingTop: Platform.OS === "ios" ? 7 : 0,
    paddingBottom: Platform.OS === "ios" ? 7 : 0,
    textAlignVertical: "center",
    includeFontPadding: false,
  },
  sendBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  charCount: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 11,
    textAlign: "right",
    marginTop: 4,
    marginRight: 6,
  },
});
