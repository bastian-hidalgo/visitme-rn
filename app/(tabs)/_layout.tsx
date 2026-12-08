import { AnnieFloatingAssistant } from "@/components/annie/AnnieFloatingAssistant";
import { useResidentContext } from "@/components/contexts/ResidentContext";
import { HomeBootSkeleton } from "@/components/resident/MotionPrimitives";
import { VisitmeTabBar } from "@/components/resident/VisitmeTabBar";
import { useSupabaseAuth } from "@/providers/supabase-auth-provider";
import { Redirect, Tabs } from "expo-router";
import React, { useMemo } from "react";
import { View } from "react-native";

export default function ResidentTabsLayout() {
  const { session, isLoading } = useSupabaseAuth();
  const { packages } = useResidentContext();

  const pendingPackagesCount = useMemo(
    () =>
      packages.filter((p) => p.status === "pending" || p.status === "received")
        .length,
    [packages],
  );

  if (isLoading) {
    return <HomeBootSkeleton />;
  }

  if (!session) {
    return <Redirect href="/login" />;
  }

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        tabBar={(props) => <VisitmeTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          animation: "fade",
        }}
      >
        <Tabs.Screen name="index" options={{ title: "Inicio" }} />
        <Tabs.Screen name="reservations" options={{ title: "Reservas" }} />
        <Tabs.Screen
          name="packages"
          options={{
            title: "Encomiendas",
            tabBarBadge:
              pendingPackagesCount > 0 ? pendingPackagesCount : undefined,
          }}
        />
        <Tabs.Screen name="visits" options={{ title: "Visitas" }} />
        <Tabs.Screen name="library" options={{ href: null }} />
      </Tabs>
      <AnnieFloatingAssistant />
    </View>
  );
}
