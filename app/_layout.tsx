import { ResidentProvider } from "@/components/contexts/ResidentContext";
import {
  Fraunces_500Medium_Italic,
} from "@expo-google-fonts/fraunces";
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from "@expo-google-fonts/plus-jakarta-sans";
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider,
} from "@react-navigation/native";
import { useFonts } from "expo-font";
import { Stack, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "react-native-reanimated";
import Toast from "react-native-toast-message";

import { useColorScheme } from "@/hooks/use-color-scheme";
import { AppProviders } from "@/providers/AppProviders";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ConsentGateModal } from "@/components/privacy/ConsentGateModal";
import { useUser } from "@/providers/user-provider";
import { AppState } from "react-native";
import { useEffect } from "react";

import { supabase } from "@/lib/supabase";
import { useNotificationSound } from "@/components/resident/invitations/hooks/useNotificationSound";

export const unstable_settings = {
  anchor: "(tabs)",
};

function ChatForegroundNotificationListener({
  userId,
}: {
  userId: string | null;
}) {
  const { play } = useNotificationSound();

  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`chat-foreground-notifications-${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages" },
        (payload) => {
          const message = payload.new as {
            id?: string;
            sender_id?: string | null;
            conversation_id?: string | null;
          };

          if (!message.id || message.sender_id === userId) return;

          console.log("[ChatNotifications] Incoming message", {
            messageId: message.id,
            conversationId: message.conversation_id ?? null,
            senderId: message.sender_id ?? null,
          });
          void play();
        },
      )
      .subscribe((status) => {
        console.log("[ChatNotifications] Realtime status", status);
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [play, userId]);

  return null;
}

function RootNavigation() {
  const colorScheme = useColorScheme();
  const pathname = usePathname();
  useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    Fraunces_500Medium_Italic,
  });

  const {
    session,
    loading,
    id,
    name,
    communityName,
    privacyConsentAt,
    dataProcessingStatus,
    updateUserConsent,
    logout,
  } = useUser();

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      console.log("[RootNavigation] AppState changed", {
        nextState,
        pathname,
      });
    });
    return () => subscription.remove();
  }, [pathname]);

  return (
    <ResidentProvider>
      <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
        <ChatForegroundNotificationListener
          userId={session?.user?.id ?? id ?? null}
        />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen
            name="choose-community"
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="modal"
            options={{ presentation: "modal", title: "Modal" }}
          />
          <Stack.Screen
            name="reservations/new"
            options={{ headerShown: false, presentation: "card" }}
          />
          <Stack.Screen
            name="reservations/[id]"
            options={{
              headerShown: false,
              presentation: "transparentModal",
              animation: "fade",
            }}
          />
          <Stack.Screen
            name="packages/[id]"
            options={{
              headerShown: false,
              presentation: "transparentModal",
              animation: "fade",
            }}
          />
          <Stack.Screen
            name="alerts/index"
            options={{
              headerShown: false,
              presentation: "transparentModal",
              animation: "fade",
            }}
          />
          <Stack.Screen name="unit-profile" options={{ headerShown: false }} />
          <Stack.Screen name="chat/index" options={{ headerShown: false }} />
          <Stack.Screen
            name="chat/new"
            options={{ headerShown: false, presentation: "card" }}
          />
          <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
        </Stack>
        <StatusBar
          style={colorScheme === "dark" ? "light" : "dark"}
          translucent
        />
        <Toast />
        <ConsentGateModal
          visible={Boolean(
            session &&
            id &&
            !loading &&
            (!privacyConsentAt || dataProcessingStatus === "pending_consent"),
          )}
          userName={name}
          communityName={communityName}
          onConsentSuccess={() => updateUserConsent()}
          onLogout={logout}
          onOpenPrivacyPolicy={() => undefined}
        />
      </ThemeProvider>
    </ResidentProvider>
  );
}

export default function RootLayout() {
  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <AppProviders>
          <RootNavigation />
        </AppProviders>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}
