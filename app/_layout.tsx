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
import {
  Animated,
  AppState,
  Image,
  Platform,
  StyleSheet,
} from "react-native";
import { useEffect, useRef, useState } from "react";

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

const ANDROID_SPLASH_ASSET = require("@/assets/images/splash.png");

function AndroidSplashOverlay({ ready }: { ready: boolean }) {
  const [visible, setVisible] = useState(true);
  const [timedOut, setTimedOut] = useState(false);
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), 3000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!ready && !timedOut) return;
    Animated.timing(opacity, {
      toValue: 0,
      duration: 280,
      useNativeDriver: true,
    }).start(() => {
      setVisible(false);
    });
  }, [ready, timedOut, opacity]);

  if (!visible) return null;

  return (
    <Animated.View
      pointerEvents={ready || timedOut ? "none" : "auto"}
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: "#a3c3f8", opacity, zIndex: 9999 },
      ]}
    >
      <Image
        source={ANDROID_SPLASH_ASSET}
        resizeMode="cover"
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

function RootNavigation() {
  const colorScheme = useColorScheme();
  const pathname = usePathname();
  const [fontsLoaded, fontError] = useFonts({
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
        {Platform.OS === "android" && (
          <AndroidSplashOverlay
            ready={(fontsLoaded || Boolean(fontError)) && !loading}
          />
        )}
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
