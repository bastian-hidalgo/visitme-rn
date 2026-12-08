import { VISITME_SPRING_SNAPPY } from "@/constants/motion";
import { VisitmeFonts, VisitmePalette } from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import * as Haptics from "expo-haptics";
import { Calendar, Home, Package, QrCode } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const TAB_CONFIG: Record<
  string,
  { label: string; Icon: React.ComponentType<any> }
> = {
  index: { label: "Inicio", Icon: Home },
  reservations: { label: "Reservas", Icon: Calendar },
  packages: { label: "Encomiendas", Icon: Package },
  visits: { label: "Visitas", Icon: QrCode },
};

const DOCK_PADDING = 6;

export function VisitmeTabBar({
  state,
  descriptors,
  navigation,
}: BottomTabBarProps) {
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();

  const visibleRoutes = state.routes.filter((r) => Boolean(TAB_CONFIG[r.name]));
  const activeVisibleIndex = Math.max(
    0,
    visibleRoutes.findIndex(
      (r) => r.key === state.routes[state.index]?.key,
    ),
  );

  const [dockWidth, setDockWidth] = useState(0);
  const pillTranslateX = useSharedValue(0);

  // Choreographed bottom-up entrance after the Home reveal settles
  const startedOnHome = state.routes[state.index]?.name === "index";
  const dockTranslateY = useSharedValue(reducedMotion ? 0 : 96);
  const dockOpacity = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      dockTranslateY.value = 0;
      dockOpacity.value = 1;
      return;
    }
    const entranceDelay = startedOnHome ? 3050 : 180;
    const smoothEase = Easing.bezier(0.22, 1, 0.36, 1);
    dockTranslateY.value = withDelay(
      entranceDelay,
      withTiming(0, { duration: 680, easing: smoothEase }),
    );
    dockOpacity.value = withDelay(
      entranceDelay,
      withTiming(1, { duration: 540, easing: smoothEase }),
    );
    // Intentionally run once on mount so tab switches never re-trigger dock entrance
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);

  const dockEntranceStyle = useAnimatedStyle(() => ({
    opacity: dockOpacity.value,
    transform: [{ translateY: dockTranslateY.value }],
  }));

  const tabWidth =
    dockWidth > 0 ? (dockWidth - DOCK_PADDING * 2) / visibleRoutes.length : 0;

  useEffect(() => {
    if (tabWidth <= 0) return;
    const targetX = activeVisibleIndex * tabWidth;
    if (reducedMotion) {
      pillTranslateX.value = withTiming(targetX, { duration: 140 });
    } else {
      pillTranslateX.value = withSpring(targetX, VISITME_SPRING_SNAPPY);
    }
  }, [activeVisibleIndex, pillTranslateX, reducedMotion, tabWidth]);

  const handleDockLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w !== dockWidth) {
      setDockWidth(w);
      const nextTabWidth = (w - DOCK_PADDING * 2) / visibleRoutes.length;
      pillTranslateX.value = activeVisibleIndex * nextTabWidth;
    }
  };

  const pillAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillTranslateX.value }],
  }));

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        { paddingBottom: Math.max(insets.bottom, 12) },
        dockEntranceStyle,
      ]}
    >
      <View
        onLayout={handleDockLayout}
        style={[
          styles.dock,
          {
            backgroundColor: theme.dockBg,
            borderColor: theme.line,
          },
        ]}
      >
        {/* Sliding Active Pill Indicator */}
        {tabWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.activePill,
              {
                width: tabWidth,
                backgroundColor: theme.dockActiveBg,
              },
              pillAnimatedStyle,
            ]}
          />
        )}

        {visibleRoutes.map((route) => {
          const config = TAB_CONFIG[route.name];
          const isFocused = state.routes[state.index]?.key === route.key;
          const Icon = config.Icon;
          const badge = descriptors[route.key]?.options?.tabBarBadge;

          const onPress = () => {
            const event = navigation.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              void Haptics.selectionAsync();
              navigation.navigate(route.name, route.params);
            }
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={config.label}
              onPress={onPress}
              style={styles.item}
            >
              <View style={styles.iconWrap}>
                <Icon
                  size={19}
                  strokeWidth={isFocused ? 2.3 : 1.9}
                  color={isFocused ? theme.dockActiveInk : theme.dockInactiveInk}
                />
                {badge !== undefined && Number(badge) > 0 && !isFocused && (
                  <View style={styles.dot} />
                )}
              </View>
              <Text
                numberOfLines={1}
                style={[
                  styles.label,
                  {
                    color: isFocused
                      ? theme.dockActiveInk
                      : theme.dockInactiveInk,
                  },
                ]}
              >
                {config.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  dock: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    padding: DOCK_PADDING,
    position: "relative",
    shadowColor: VisitmePalette.navy,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 10,
  },
  activePill: {
    position: "absolute",
    left: DOCK_PADDING,
    top: DOCK_PADDING,
    bottom: DOCK_PADDING,
    borderRadius: 999,
  },
  item: {
    flex: 1,
    minHeight: 48,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    gap: 2,
    zIndex: 2,
  },
  iconWrap: {
    position: "relative",
  },
  dot: {
    position: "absolute",
    top: -2,
    right: -4,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: VisitmePalette.coral,
  },
  label: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 10.5,
    letterSpacing: -0.1,
  },
});
