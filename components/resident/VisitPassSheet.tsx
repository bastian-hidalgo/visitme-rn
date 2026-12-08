import { VisitmeLockMark } from "@/components/resident/VisitmeLockMark";
import {
  VISITME_EASE,
  VISITME_EASE_EXIT,
} from "@/constants/motion";
import {
  getVisitQrPayload,
  VisitmeFonts,
  VisitmePalette,
} from "@/constants/theme";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { ArrowUpRight, Copy, X } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import {
  Alert,
  Dimensions,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import QRCode from "react-native-qrcode-svg";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";

const SHEET_SLIDE_DISTANCE = Math.min(Dimensions.get("window").height * 0.72, 560);

export interface VisitItem {
  id: string;
  visitor_name?: string | null;
  type?: string | null;
  license_plate?: string | null;
  guests?: number | null;
  code: string;
  secret_code?: string | null;
  status?: string | null;
  scheduled_at?: string | null;
  department?: string | null;
}

interface Props {
  visit: VisitItem | null;
  visible: boolean;
  onClose: () => void;
  onRevoke?: (visitId: string) => Promise<{ ok: boolean; error?: string }>;
}

export function VisitPassSheet({ visit, visible, onClose, onRevoke }: Props) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [revoking, setRevoking] = useState(false);

  const backdropOpacity = useSharedValue(0);
  const sheetTranslateY = useSharedValue(SHEET_SLIDE_DISTANCE);

  useEffect(() => {
    if (visible && visit) {
      backdropOpacity.value = withTiming(1, {
        duration: 220,
        easing: VISITME_EASE,
      });
      sheetTranslateY.value = reducedMotion
        ? 0
        : withTiming(0, { duration: 320, easing: VISITME_EASE });
    }
  }, [backdropOpacity, reducedMotion, sheetTranslateY, visible, visit]);

  const animateClose = () => {
    backdropOpacity.value = withTiming(0, {
      duration: 180,
      easing: VISITME_EASE_EXIT,
    });
    if (reducedMotion) {
      onClose();
      return;
    }
    sheetTranslateY.value = withTiming(
      SHEET_SLIDE_DISTANCE,
      { duration: 220, easing: VISITME_EASE_EXIT },
      (finished) => {
        if (finished) {
          runOnJS(onClose)();
        }
      },
    );
  };

  const backdropAnimStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const sheetAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: sheetTranslateY.value }],
  }));

  if (!visit) return null;

  const qrValue = getVisitQrPayload(visit.code);
  const isCancelled = visit.status === "cancelled";

  const handleCopyCode = async () => {
    const valueToCopy = visit.secret_code || visit.code;
    await Clipboard.setStringAsync(valueToCopy);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Toast.show({
      type: "success",
      text1: "Código copiado",
      text2: valueToCopy,
    });
  };

  const handleShareWhatsApp = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const secretLine = visit.secret_code
      ? `\nCódigo de respaldo: *${visit.secret_code}*`
      : "";
    const msg = `Hola ${visit.visitor_name || ""}, aquí tienes tu pase de acceso Visitme:\n${qrValue}${secretLine}`;
    const url = `https://wa.me/?text=${encodeURIComponent(msg)}`;
    const supported = await Linking.canOpenURL(url);
    if (supported) {
      await Linking.openURL(url);
    } else {
      await Clipboard.setStringAsync(qrValue);
      Toast.show({
        type: "info",
        text1: "Enlace copiado",
        text2: "Pégalo directamente en WhatsApp",
      });
    }
  };

  const confirmRevoke = () => {
    if (!onRevoke || isCancelled) return;
    Alert.alert(
      "Revocar invitación",
      `¿Seguro que deseas revocar el pase de ${visit.visitor_name || "esta visita"}?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Revocar",
          style: "destructive",
          onPress: async () => {
            setRevoking(true);
            try {
              const result = await onRevoke(visit.id);
              if (result.ok) {
                void Haptics.notificationAsync(
                  Haptics.NotificationFeedbackType.Success,
                );
                Toast.show({
                  type: "success",
                  text1: "Invitación revocada",
                });
                animateClose();
              } else {
                Toast.show({
                  type: "error",
                  text1: "No se pudo revocar",
                  text2:
                    result.error ||
                    "Verifica tus permisos con administración.",
                });
              }
            } finally {
              setRevoking(false);
            }
          },
        },
      ],
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={animateClose}
    >
      <View style={styles.modalRoot}>
        <Animated.View style={[styles.backdrop, backdropAnimStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={animateClose} />
        </Animated.View>
        <Animated.View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom + 12, 26) },
            sheetAnimStyle,
          ]}
        >
          <View style={styles.grabber} />

          {/* Top Bar */}
          <View style={styles.topRow}>
            <View style={styles.passBadge}>
              <VisitmeLockMark size={19} />
              <Text style={styles.passBadgeText}>
                Pase de acceso
                {visit.department ? ` · Depto ${visit.department}` : ""}
              </Text>
            </View>
            <Pressable
              onPress={animateClose}
              accessibilityLabel="Cerrar pase QR"
              hitSlop={10}
              style={styles.closeBtn}
            >
              <X size={18} color="#FFFFFF" />
            </Pressable>
          </View>

          {/* Visitor Info */}
          <View style={styles.visitorHeader}>
            <Text style={styles.visitorName}>
              {visit.visitor_name || "Visita"}
            </Text>
            <Text style={styles.visitorMeta}>
              {visit.type === "vehicular" ? "Vehicular" : "Peatonal"}
              {visit.license_plate ? ` · Patente ${visit.license_plate}` : ""}
              {visit.scheduled_at ? ` · ${visit.scheduled_at}` : ""}
            </Text>
          </View>

          {/* High-Contrast QR Ticket */}
          <View style={styles.qrTicket}>
            <View style={styles.qrWrap}>
              <QRCode
                value={qrValue}
                size={196}
                color={VisitmePalette.navy}
                backgroundColor="#FFFFFF"
                quietZone={6}
              />
            </View>
            <View
              style={[
                styles.offlineBadge,
                isCancelled && { backgroundColor: "rgba(220,38,38,0.12)" },
              ]}
            >
              <View
                style={[
                  styles.offlineDot,
                  isCancelled && { backgroundColor: VisitmePalette.danger },
                ]}
              />
              <Text
                style={[
                  styles.offlineText,
                  isCancelled && { color: VisitmePalette.danger },
                ]}
              >
                {isCancelled ? "Pase revocado" : "Disponible sin conexión"}
              </Text>
            </View>
          </View>

          {/* Backup Code Pill */}
          <Pressable
            onPress={handleCopyCode}
            style={({ pressed }) => [
              styles.codePill,
              pressed && { opacity: 0.8 },
            ]}
          >
            <Text style={styles.codeLabel}>Código de respaldo</Text>
            <View style={styles.codeRight}>
              <Text style={styles.codeValue}>
                {visit.secret_code || visit.code}
              </Text>
              <Copy size={16} color="#A7C0E6" />
            </View>
          </Pressable>

          {/* Primary WhatsApp CTA */}
          <Pressable
            onPress={handleShareWhatsApp}
            disabled={isCancelled}
            style={({ pressed }) => [
              styles.whatsappBtn,
              isCancelled && { opacity: 0.45 },
              pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
            ]}
          >
            <Text style={styles.whatsappText}>Compartir por WhatsApp</Text>
            <ArrowUpRight
              size={17}
              color={VisitmePalette.yellowInk}
              strokeWidth={2.5}
            />
          </Pressable>

          {/* Revoke Link */}
          {onRevoke && !isCancelled && (
            <Pressable
              onPress={confirmRevoke}
              disabled={revoking}
              style={styles.revokeBtn}
            >
              <Text style={styles.revokeText}>
                {revoking ? "Revocando..." : "Revocar invitación"}
              </Text>
            </Pressable>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(7, 18, 38, 0.65)",
  },
  sheet: {
    backgroundColor: VisitmePalette.navy,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 10,
    paddingHorizontal: 22,
    gap: 16,
  },
  grabber: {
    width: 40,
    height: 4,
    borderRadius: 99,
    backgroundColor: "rgba(255,255,255,0.22)",
    alignSelf: "center",
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  passBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  miniLock: {
    width: 19,
    height: 22,
    borderRadius: 7,
    backgroundColor: VisitmePalette.coral,
    alignItems: "center",
    justifyContent: "center",
  },
  miniLockHole: {
    width: 5,
    height: 8,
    borderRadius: 3,
    backgroundColor: VisitmePalette.navy,
  },
  passBadgeText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13,
    color: "#93B2E1",
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 99,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  visitorHeader: {
    alignItems: "center",
    gap: 4,
  },
  visitorName: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 28,
    letterSpacing: -0.7,
    color: "#FFFFFF",
    textAlign: "center",
  },
  visitorMeta: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 13,
    color: "#A7C0E6",
    textAlign: "center",
  },
  qrTicket: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    paddingVertical: 22,
    paddingHorizontal: 18,
    alignItems: "center",
    gap: 12,
  },
  qrWrap: {
    padding: 4,
  },
  offlineBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: VisitmePalette.emeraldSoft,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  offlineDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: VisitmePalette.emerald,
  },
  offlineText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 11.5,
    color: VisitmePalette.emeraldInk,
  },
  codePill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(255,255,255,0.1)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    borderRadius: 18,
    paddingHorizontal: 16,
    minHeight: 50,
  },
  codeLabel: {
    fontFamily: VisitmeFonts.semibold,
    fontSize: 13,
    color: "#A7C0E6",
  },
  codeRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  codeValue: {
    fontFamily: VisitmeFonts.mono,
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 1.4,
    color: "#FFFFFF",
  },
  whatsappBtn: {
    backgroundColor: VisitmePalette.yellow,
    borderRadius: 999,
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  whatsappText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 15,
    color: VisitmePalette.yellowInk,
  },
  revokeBtn: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
  },
  revokeText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13.5,
    color: VisitmePalette.dangerSoft,
  },
});
