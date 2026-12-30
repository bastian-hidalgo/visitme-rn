import { useResidentContext } from "@/components/contexts/ResidentContext";
import {
  VISITME_EASE,
  VISITME_EASE_EXIT,
} from "@/constants/motion";
import { VisitmeFonts, VisitmePalette } from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import { useUser } from "@/providers/user-provider";
import { useRouter } from "expo-router";
import {
  BookOpen,
  Building2,
  Check,
  ChevronRight,
  HeartPulse,
  Home,
  LogOut,
  NotebookPen,
  Shield,
  UserPen,
  X,
} from "lucide-react-native";
import React, { useEffect } from "react";
import {
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const MENU_SLIDE_DISTANCE = Math.min(Dimensions.get("window").height * 0.78, 600);

interface Props {
  visible: boolean;
  onClose: () => void;
}

export function ProfileMenuModal({ visible, onClose }: Props) {
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const { name, communityName, communitySlug, logout } = useUser();

  const backdropOpacity = useSharedValue(0);
  const sheetTranslateY = useSharedValue(MENU_SLIDE_DISTANCE);

  useEffect(() => {
    if (visible) {
      backdropOpacity.value = withTiming(1, {
        duration: 210,
        easing: VISITME_EASE,
      });
      sheetTranslateY.value = reducedMotion
        ? 0
        : withTiming(0, { duration: 310, easing: VISITME_EASE });
    }
  }, [backdropOpacity, reducedMotion, sheetTranslateY, visible]);

  const animateClose = (after?: () => void) => {
    backdropOpacity.value = withTiming(0, {
      duration: 170,
      easing: VISITME_EASE_EXIT,
    });
    const finish = () => {
      onClose();
      after?.();
    };
    if (reducedMotion) {
      finish();
      return;
    }
    sheetTranslateY.value = withTiming(
      MENU_SLIDE_DISTANCE,
      { duration: 210, easing: VISITME_EASE_EXIT },
      (done) => {
        if (done) runOnJS(finish)();
      },
    );
  };

  const backdropAnimStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));
  const sheetAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: sheetTranslateY.value }],
  }));
  const {
    residentDepartments,
    selectedDepartmentId,
    setSelectedDepartmentId,
    openFeedbackPanel,
    unreadFeedbackCount,
  } = useResidentContext();

  const navigateTo = (path: string) => {
    animateClose(() => {
      setTimeout(() => {
        router.push(path as never);
      }, 60);
    });
  };

  const menuItems = [
    {
      label: "Mi hogar",
      sub: "Unidad, residentes y vehículos",
      Icon: Home,
      onPress: () => navigateTo("/unit-profile"),
    },
    {
      label: "Biblioteca digital",
      sub: "Reglamentos y documentos",
      Icon: BookOpen,
      onPress: () =>
        navigateTo(
          communitySlug ? `/library?community=${communitySlug}` : "/library",
        ),
    },
    {
      label: "Editar perfil",
      sub: "Nombre, foto y contacto",
      Icon: UserPen,
      onPress: () => navigateTo("/profile/edit-profile"),
    },
    {
      label: "Datos de emergencia",
      sub: "Contactos y salud",
      Icon: HeartPulse,
      onPress: () => navigateTo("/profile/health-data"),
    },
    {
      label: "Privacidad y mis derechos",
      sub: "Consentimiento y datos",
      Icon: Shield,
      onPress: () => navigateTo("/privacy-settings"),
    },
    {
      label: "Cambiar comunidad",
      sub: communityName || "Seleccionar edificio",
      Icon: Building2,
      onPress: () => navigateTo("/choose-community"),
    },
    {
      label: "Libro de reclamos",
      sub: unreadFeedbackCount > 0 ? (unreadFeedbackCount === 1 ? "1 solicitud con novedades" : `${unreadFeedbackCount} solicitudes con novedades`) : "Reclamos y sugerencias de tu comunidad",
      unread: unreadFeedbackCount,
      Icon: NotebookPen,
      onPress: () => {
        onClose();
        setTimeout(() => openFeedbackPanel(), 180);
      },
    },
  ];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={() => animateClose()}
    >
      <View style={styles.modalRoot}>
        <Animated.View style={[styles.backdrop, backdropAnimStyle]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => animateClose()}
          />
        </Animated.View>
        <Animated.View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.background,
              paddingBottom: Math.max(insets.bottom, 20),
            },
            sheetAnimStyle,
          ]}
        >
          <View style={styles.grabber} />
          <View style={styles.header}>
            <View>
              <Text style={[styles.name, { color: theme.ink }]}>
                {name || "Residente"}
              </Text>
              <Text style={[styles.community, { color: theme.muted }]}>
                {communityName || "Tu comunidad"}
              </Text>
            </View>
            <Pressable
              onPress={() => animateClose()}
              accessibilityLabel="Cerrar menú"
              hitSlop={10}
              style={[
                styles.closeBtn,
                { backgroundColor: theme.card, borderColor: theme.line },
              ]}
            >
              <X size={18} color={theme.ink} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {residentDepartments.length > 1 && (
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: theme.muted }]}>
                  Unidad activa
                </Text>
                <View style={styles.deptChips}>
                  <Pressable
                    onPress={() => setSelectedDepartmentId("all")}
                    style={[
                      styles.deptChip,
                      {
                        backgroundColor:
                          selectedDepartmentId === "all"
                            ? VisitmePalette.navy
                            : theme.card,
                        borderColor: theme.line,
                      },
                    ]}
                  >
                    {selectedDepartmentId === "all" && (
                      <Check size={14} color="#FFFFFF" />
                    )}
                    <Text
                      style={[
                        styles.deptChipText,
                        {
                          color:
                            selectedDepartmentId === "all"
                              ? "#FFFFFF"
                              : theme.ink,
                        },
                      ]}
                    >
                      Todas
                    </Text>
                  </Pressable>
                  {residentDepartments.map((dept) => {
                    const active = selectedDepartmentId === dept.department_id;
                    return (
                      <Pressable
                        key={dept.department_id}
                        onPress={() =>
                          setSelectedDepartmentId(dept.department_id)
                        }
                        style={[
                          styles.deptChip,
                          {
                            backgroundColor: active
                              ? VisitmePalette.navy
                              : theme.card,
                            borderColor: theme.line,
                          },
                        ]}
                      >
                        {active && <Check size={14} color="#FFFFFF" />}
                        <Text
                          style={[
                            styles.deptChipText,
                            { color: active ? "#FFFFFF" : theme.ink },
                          ]}
                        >
                          {dept.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}

            <View
              style={[
                styles.cardGroup,
                { backgroundColor: theme.card, borderColor: theme.line },
              ]}
            >
              {menuItems.map((item, idx) => {
                const Icon = item.Icon;
                return (
                  <Pressable
                    key={item.label}
                    onPress={item.onPress}
                    style={({ pressed }) => [
                      styles.row,
                      idx < menuItems.length - 1 && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: theme.line,
                      },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <View
                      style={[
                        styles.rowIcon,
                        { backgroundColor: theme.cardSubtle },
                      ]}
                    >
                      <Icon size={18} color={theme.tint} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowLabel, { color: theme.ink }]}>
                        {item.label}
                      </Text>
                      <Text style={[styles.rowSub, { color: theme.muted }]}>
                        {item.sub}
                      </Text>
                    </View>
                    {!!item.unread && (
                      <View style={{ backgroundColor: theme.coral, minWidth: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 5 }}>
                        <Text style={{ color: "#FFFFFF", fontFamily: VisitmeFonts.bold, fontSize: 12 }}>{item.unread > 99 ? "99+" : item.unread}</Text>
                      </View>
                    )}
                    <ChevronRight size={17} color={theme.muted} />
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={() => {
                onClose();
                void logout();
              }}
              style={({ pressed }) => [
                styles.logoutBtn,
                { backgroundColor: theme.card, borderColor: theme.line },
                pressed && { opacity: 0.75 },
              ]}
            >
              <LogOut size={17} color={VisitmePalette.danger} />
              <Text style={styles.logoutText}>Cerrar sesión</Text>
            </Pressable>
          </ScrollView>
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
    backgroundColor: "rgba(13, 34, 69, 0.48)",
  },
  sheet: {
    maxHeight: "86%",
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingTop: 10,
    paddingHorizontal: 20,
  },
  grabber: {
    width: 40,
    height: 4,
    borderRadius: 99,
    backgroundColor: "rgba(100, 116, 139, 0.35)",
    alignSelf: "center",
    marginBottom: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  name: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 22,
    letterSpacing: -0.5,
  },
  community: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 13.5,
    marginTop: 2,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 99,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: {
    gap: 16,
    paddingBottom: 12,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 12,
    paddingLeft: 4,
  },
  deptChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  deptChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 99,
    borderWidth: 1,
  },
  deptChipText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13,
  },
  cardGroup: {
    borderRadius: 24,
    borderWidth: 1,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    minHeight: 58,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  rowLabel: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 14.5,
  },
  rowSub: {
    fontFamily: VisitmeFonts.regular,
    fontSize: 12,
    marginTop: 1,
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 14,
    minHeight: 48,
  },
  logoutText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 14,
    color: VisitmePalette.danger,
  },
});
