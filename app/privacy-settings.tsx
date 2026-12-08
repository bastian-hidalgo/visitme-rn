import {
  SmoothReveal,
  TactilePressable,
} from "@/components/resident/MotionPrimitives";
import { VisitmeFonts, VisitmePalette } from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import { logoutUser as logoutOneSignalUser } from "@/lib/notifications/oneSignal";
import {
  deletePrivacyAccount,
  minimizePersonalData,
} from "@/lib/privacy/api";
import { useUser } from "@/providers/user-provider";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Minimize2,
  Shield,
  Trash2,
} from "lucide-react-native";
import React, { useState } from "react";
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

export default function PrivacySettingsScreen() {
  const router = useRouter();
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();
  const { logout, setUserData } = useUser();
  const [loading, setLoading] = useState(false);

  const minimize = () => {
    void Haptics.selectionAsync();
    Alert.alert(
      "Minimizar mis datos",
      "Se eliminarán datos accesorios como RUT, salud, vehículos y mascotas. Se conservará lo necesario para tu cuenta y obligaciones de la comunidad.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Confirmar y purgar",
          style: "destructive",
          onPress: async () => {
            setLoading(true);
            try {
              await minimizePersonalData();
              await logoutOneSignalUser();
              const keys = await AsyncStorage.getAllKeys();
              await AsyncStorage.multiRemove(
                keys.filter((key) => key.startsWith("onesignal_")),
              );
              setUserData({ dataProcessingStatus: "minimized" });
              Alert.alert("Listo", "Tus datos accesorios fueron suprimidos.");
            } catch (error) {
              Alert.alert(
                "Error",
                error instanceof Error
                  ? error.message
                  : "No se pudo completar la minimización.",
              );
            } finally {
              setLoading(false);
            }
          },
        },
      ],
    );
  };

  const removeAccount = () => {
    void Haptics.selectionAsync();
    Alert.alert(
      "Eliminar cuenta",
      "La eliminación es definitiva. Las reservas y cobros necesarios pueden permanecer asociados a tu departamento para los gastos comunes.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar mi cuenta",
          style: "destructive",
          onPress: async () => {
            setLoading(true);
            try {
              await deletePrivacyAccount();
              await logout();
            } catch (error) {
              Alert.alert(
                "Error",
                error instanceof Error
                  ? error.message
                  : "No se pudo procesar la eliminación.",
              );
              setLoading(false);
            }
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="light" translucent />

      {/* Deep Navy Hero */}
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
          <View style={styles.lawBadge}>
            <Shield size={13} color={VisitmePalette.yellow} />
            <Text style={styles.lawBadgeText}>Ley N° 21.719</Text>
          </View>
        </View>
        <Text style={styles.heroTitle}>Privacidad y derechos</Text>
        <Text style={styles.heroSub}>
          Controla qué información conservamos y cómo se procesa en tu comunidad.
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + 28, 40) },
        ]}
      >
        <SmoothReveal delay={40} distance={12}>
          <View
            style={[
              styles.cardGroup,
              { backgroundColor: theme.card, borderColor: theme.line },
            ]}
          >
            <TactilePressable
              onPress={minimize}
              disabled={loading}
              style={[
                styles.row,
                {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: theme.line,
                },
              ]}
            >
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: "rgba(250, 209, 46, 0.22)" },
                ]}
              >
                <Minimize2 size={19} color="#B45309" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: theme.ink }]}>
                  Minimizar datos personales
                </Text>
                <Text style={[styles.rowDesc, { color: theme.muted }]}>
                  Purga información accesoria conservando el acceso y registros
                  necesarios.
                </Text>
              </View>
              <ChevronRight size={17} color={theme.muted} />
            </TactilePressable>

            <TactilePressable
              onPress={removeAccount}
              disabled={loading}
              style={styles.row}
            >
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: "rgba(220, 38, 38, 0.12)" },
                ]}
              >
                <Trash2 size={19} color={VisitmePalette.danger} />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={[styles.rowTitle, { color: VisitmePalette.danger }]}
                >
                  Eliminar cuenta de Visitme
                </Text>
                <Text style={[styles.rowDesc, { color: theme.muted }]}>
                  Baja definitiva, desvinculación de notificaciones y
                  anonimización.
                </Text>
              </View>
              <ChevronRight size={17} color={theme.muted} />
            </TactilePressable>
          </View>
        </SmoothReveal>

        {loading && (
          <ActivityIndicator
            color={theme.tint}
            style={{ marginVertical: 10 }}
          />
        )}

        <SmoothReveal delay={95} distance={10}>
          <TactilePressable
            onPress={() => router.push("/privacy-policy" as never)}
            style={[
              styles.policyCard,
              { backgroundColor: theme.card, borderColor: theme.line },
            ]}
          >
            <Text style={[styles.policyText, { color: theme.tint }]}>
              Ver Política de Privacidad
            </Text>
            <ExternalLink size={16} color={theme.tint} />
          </TactilePressable>
        </SmoothReveal>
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
  lawBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.12)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  lawBadgeText: {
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
    marginTop: 4,
    lineHeight: 19,
  },
  content: {
    padding: 18,
    gap: 16,
  },
  cardGroup: {
    borderRadius: 24,
    borderWidth: 1,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    padding: 16,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 15,
  },
  rowDesc: {
    fontFamily: VisitmeFonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 3,
  },
  policyCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 18,
    borderWidth: 1,
    minHeight: 52,
  },
  policyText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 14,
  },
});
