import InvitationWizard from "@/components/resident/invitations/InvitationWizard";
import { SKIP_COMMUNITY_AUTO_REDIRECT_KEY } from "@/constants/storageKeys";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import { useSupabaseAuth } from "@/providers/supabase-auth-provider";
import { useUser } from "@/providers/user-provider";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";

export default function NewInvitationPage() {
  const theme = useVisitmeTheme();
  const { session, isLoading: authLoading } = useSupabaseAuth();
  const {
    id,
    communitySlug: userCommunitySlug,
    loading: userLoading,
  } = useUser();
  const router = useRouter();
  const params = useLocalSearchParams();
  const [allowed, setAllowed] = useState(false);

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

    const ensureCommunity = async () => {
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
          pathname: "/invitations/new",
          params: { community: selected },
        });
        return;
      }

      setAllowed(true);
    };

    ensureCommunity();
  }, [
    authLoading,
    userLoading,
    session,
    id,
    routeCommunitySlug,
    router,
    userCommunitySlug,
  ]);

  if (authLoading || userLoading || !allowed) {
    return (
      <View
        style={[
          styles.loadingContainer,
          { backgroundColor: theme.background },
        ]}
      >
        <ActivityIndicator size="large" color={theme.tint} />
      </View>
    );
  }

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={["top", "left", "right"]}
    >
      <StatusBar style={theme.mode === "dark" ? "light" : "dark"} />
      <Stack.Screen options={{ headerShown: false }} />
      <InvitationWizard onExit={() => router.back()} />
      <Toast />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#f5f3ff",
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f5f3ff",
  },
});
