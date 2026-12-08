import { AnnieAvatar } from "@/components/annie/AnnieAvatar";
import { AnnieChatModal } from "@/components/annie/AnnieChatModal";
import { VisitmeFonts, VisitmePalette } from "@/constants/theme";
import { useAnnieAssistant } from "@/hooks/useAnnieAssistant";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import { useUser } from "@/providers/user-provider";
import * as Haptics from "expo-haptics";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Botón flotante "Habla con Annie · IA Visitme" + modal conversacional.
 * Se muestra únicamente para usuarios autenticados con meta.enabled === true
 * y se posiciona sobre la VisitmeTabBar sin taparla.
 */
export function AnnieFloatingAssistant() {
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();
  const { session, id, communityId } = useUser();

  const activeCommunityId =
    session && id && communityId ? communityId : null;

  const {
    meta,
    messages,
    sending,
    error,
    sendMessage,
    retryLastMessage,
    confirmAction,
    dismissAction,
    resetConversation,
    clearError,
    markMessageAnimated,
  } = useAnnieAssistant(activeCommunityId);

  const [open, setOpen] = useState(false);

  // Cerrar el modal si el usuario cierra sesión o Annie se deshabilita
  useEffect(() => {
    if (!meta?.enabled) {
      setOpen(false);
    }
  }, [meta?.enabled]);

  if (!activeCommunityId || !meta?.enabled) {
    return null;
  }

  const handleOpen = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setOpen(true);
  };

  // VisitmeTabBar flota en bottom: Math.max(insets.bottom, 12) con ~62px de alto
  const floatingBottom = Math.max(insets.bottom, 12) + 74;

  return (
    <>
      {!open && (
        <View
          pointerEvents="box-none"
          style={[styles.fabContainer, { bottom: floatingBottom }]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Habla con Annie, IA Visitme"
            onPress={handleOpen}
            style={({ pressed }) => [
              styles.pill,
              {
                backgroundColor: theme.card,
                borderColor: theme.line,
                transform: [{ scale: pressed ? 0.97 : 1 }],
              },
            ]}
          >
            <View
              style={[
                styles.avatarProtrude,
                {
                  borderColor: theme.card,
                  backgroundColor: theme.card,
                },
              ]}
            >
              <AnnieAvatar
                size={46}
                borderRadius={23}
                thinking={false}
                animate={!open}
                showOnlineDot
                dotBorderColor={theme.card}
              />
            </View>

            <View style={styles.textBlock}>
              <Text
                numberOfLines={1}
                style={[styles.linePrimary, { color: theme.ink }]}
              >
                Habla con Annie
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.lineSecondary, { color: theme.tint }]}
              >
                IA Visitme
              </Text>
            </View>
          </Pressable>
        </View>
      )}

      <AnnieChatModal
        visible={open}
        meta={meta}
        messages={messages}
        sending={sending}
        error={error}
        onClose={() => setOpen(false)}
        onReset={resetConversation}
        onSend={sendMessage}
        onRetry={retryLastMessage}
        onConfirmAction={confirmAction}
        onDismissAction={dismissAction}
        onMessageAnimated={markMessageAnimated}
        onClearError={clearError}
      />
    </>
  );
}

const styles = StyleSheet.create({
  fabContainer: {
    position: "absolute",
    right: 16,
    zIndex: 40,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    paddingRight: 16,
    paddingLeft: 4,
    paddingVertical: 4,
    overflow: "visible",
    shadowColor: VisitmePalette.navy,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 9,
  },
  avatarProtrude: {
    marginLeft: -10,
    marginVertical: -6,
    borderRadius: 26,
    borderWidth: 2,
    padding: 1,
    shadowColor: VisitmePalette.navy,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 4,
  },
  textBlock: {
    marginLeft: 8,
    justifyContent: "center",
  },
  linePrimary: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13,
    lineHeight: 16,
    letterSpacing: -0.2,
  },
  lineSecondary: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.1,
  },
});
