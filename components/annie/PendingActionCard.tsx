import { VisitmeFonts, VisitmePalette } from "@/constants/theme";
import type { PendingActionStatus } from "@/hooks/useAnnieAssistant";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import type { AssistantPendingAction } from "@/services/assistantApi";
import * as Haptics from "expo-haptics";
import {
  CalendarCheck2,
  CalendarX2,
  CheckCircle2,
  Clock,
  XCircle,
} from "lucide-react-native";
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

interface PendingActionCardProps {
  action: AssistantPendingAction;
  status: PendingActionStatus;
  disabled?: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}

export function PendingActionCard({
  action,
  status,
  disabled = false,
  onConfirm,
  onDismiss,
}: PendingActionCardProps) {
  const theme = useVisitmeTheme();
  const isCancel = action.type === "cancel_reservation";
  const isExpired = status === "expired" || Date.now() >= action.expiresAt;
  const effectiveStatus: PendingActionStatus =
    status === "pending" && isExpired ? "expired" : status;

  const entries = Object.entries(action.details || {});
  const confirmLabel = isCancel
    ? "Confirmar cancelación"
    : "Confirmar reserva";

  const handleConfirm = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onConfirm();
  };

  const handleDismiss = () => {
    void Haptics.selectionAsync();
    onDismiss();
  };

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.card,
          borderColor: theme.line,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <View
          style={[
            styles.iconBadge,
            {
              backgroundColor: isCancel
                ? "rgba(230, 90, 59, 0.14)"
                : theme.badgeOkBg,
            },
          ]}
        >
          {isCancel ? (
            <CalendarX2 size={16} color={VisitmePalette.coral} />
          ) : (
            <CalendarCheck2 size={16} color={theme.badgeOkInk} />
          )}
        </View>
        <View style={styles.headerTextWrap}>
          <Text style={[styles.title, { color: theme.ink }]}>
            {isCancel ? "Confirmación de cancelación" : "Confirmación de reserva"}
          </Text>
          <Text style={[styles.summary, { color: theme.muted }]}>
            {action.summary}
          </Text>
        </View>
      </View>

      {entries.length > 0 && (
        <View
          style={[
            styles.detailsBox,
            { backgroundColor: theme.cardSubtle, borderColor: theme.line },
          ]}
        >
          {entries.map(([key, value]) => (
            <View key={key} style={styles.detailRow}>
              <Text style={[styles.detailKey, { color: theme.muted }]}>
                {key}
              </Text>
              <Text style={[styles.detailValue, { color: theme.ink }]}>
                {value}
              </Text>
            </View>
          ))}
        </View>
      )}

      {effectiveStatus === "pending" || effectiveStatus === "confirming" ? (
        <View style={styles.actionsRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Descartar"
            disabled={disabled || effectiveStatus === "confirming"}
            onPress={handleDismiss}
            style={({ pressed }) => [
              styles.secondaryBtn,
              {
                borderColor: theme.line,
                opacity:
                  disabled || effectiveStatus === "confirming"
                    ? 0.5
                    : pressed
                      ? 0.75
                      : 1,
              },
            ]}
          >
            <Text style={[styles.secondaryBtnText, { color: theme.muted }]}>
              Descartar
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={confirmLabel}
            disabled={disabled || effectiveStatus === "confirming"}
            onPress={handleConfirm}
            style={({ pressed }) => [
              styles.primaryBtn,
              {
                backgroundColor: isCancel
                  ? VisitmePalette.coral
                  : VisitmePalette.emerald,
                opacity:
                  disabled || effectiveStatus === "confirming"
                    ? 0.7
                    : pressed
                      ? 0.85
                      : 1,
              },
            ]}
          >
            {effectiveStatus === "confirming" ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>{confirmLabel}</Text>
            )}
          </Pressable>
        </View>
      ) : (
        <View
          style={[
            styles.statusRow,
            {
              backgroundColor:
                effectiveStatus === "confirmed"
                  ? theme.badgeOkBg
                  : theme.cardSubtle,
            },
          ]}
        >
          {effectiveStatus === "confirmed" && (
            <>
              <CheckCircle2 size={15} color={theme.badgeOkInk} />
              <Text style={[styles.statusText, { color: theme.badgeOkInk }]}>
                Acción confirmada
              </Text>
            </>
          )}
          {effectiveStatus === "dismissed" && (
            <>
              <XCircle size={15} color={theme.muted} />
              <Text style={[styles.statusText, { color: theme.muted }]}>
                Acción descartada
              </Text>
            </>
          )}
          {effectiveStatus === "expired" && (
            <>
              <Clock size={15} color={theme.muted} />
              <Text style={[styles.statusText, { color: theme.muted }]}>
                Confirmación expirada · pídeselo nuevamente a Annie
              </Text>
            </>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    alignSelf: "stretch",
    marginTop: 8,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  iconBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
    flexShrink: 0,
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13.5,
    lineHeight: 18,
  },
  summary: {
    fontFamily: VisitmeFonts.regular,
    fontSize: 12.5,
    lineHeight: 17.5,
  },
  detailsBox: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  detailKey: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 12,
    lineHeight: 17,
    minWidth: 68,
    flexShrink: 0,
  },
  detailValue: {
    fontFamily: VisitmeFonts.semibold,
    fontSize: 12.5,
    lineHeight: 17,
    flex: 1,
    minWidth: 0,
    textAlign: "right",
  },
  actionsRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 2,
  },
  secondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: {
    fontFamily: VisitmeFonts.semibold,
    fontSize: 13,
    textAlign: "center",
  },
  primaryBtn: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13,
    color: "#FFFFFF",
    textAlign: "center",
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  statusText: {
    fontFamily: VisitmeFonts.semibold,
    fontSize: 12.5,
    flex: 1,
    minWidth: 0,
  },
});
