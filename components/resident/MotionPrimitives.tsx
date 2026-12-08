import {
  VISITME_DURATIONS,
  VISITME_EASE,
  VISITME_SPRING_SNAPPY,
} from "@/constants/motion";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import { useIsFocused } from "@react-navigation/native";
import {
  LayoutChangeEvent,
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { VisitmeFonts, VisitmePalette } from "@/constants/theme";
import * as Haptics from "expo-haptics";
import React, { useEffect, useState } from "react";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface TactilePressableProps extends PressableProps {
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  children: React.ReactNode;
}

export function TactilePressable({
  style,
  scaleTo = 0.975,
  onPressIn,
  onPressOut,
  children,
  ...rest
}: TactilePressableProps) {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <AnimatedPressable
      {...rest}
      style={[style, animatedStyle]}
      onPressIn={(e) => {
        if (!reducedMotion) {
          scale.value = withTiming(scaleTo, {
            duration: VISITME_DURATIONS.pressIn,
            easing: VISITME_EASE,
          });
        }
        opacity.value = withTiming(0.92, {
          duration: VISITME_DURATIONS.pressIn,
        });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.value = withSpring(1, VISITME_SPRING_SNAPPY);
        opacity.value = withTiming(1, { duration: 150 });
        onPressOut?.(e);
      }}
    >
      {children}
    </AnimatedPressable>
  );
}

interface SmoothRevealProps {
  delay?: number;
  distance?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

export function SmoothReveal({
  delay = 0,
  distance = 10,
  duration = 540,
  style,
  children,
}: SmoothRevealProps & { duration?: number }) {
  const reducedMotion = useReducedMotion();
  const safeDelay = Math.min(delay, 5000);
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(reducedMotion ? 0 : distance);

  useEffect(() => {
    const smoothEase = Easing.bezier(0.22, 1, 0.36, 1);
    opacity.value = withDelay(
      safeDelay,
      withTiming(1, {
        duration,
        easing: smoothEase,
      }),
    );
    if (!reducedMotion) {
      translateY.value = withDelay(
        safeDelay,
        withTiming(0, {
          duration: duration + 60,
          easing: smoothEase,
        }),
      );
    }
  }, [duration, opacity, reducedMotion, safeDelay, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>
  );
}

export function SmoothTabScreen({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const isFocused = useIsFocused();
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  const translateY = useSharedValue(0);

  useEffect(() => {
    if (isFocused) {
      opacity.value = 0.25;
      translateY.value = reducedMotion ? 0 : 8;
      opacity.value = withTiming(1, {
        duration: VISITME_DURATIONS.tabFade,
        easing: VISITME_EASE,
      });
      if (!reducedMotion) {
        translateY.value = withTiming(0, {
          duration: VISITME_DURATIONS.tabFade + 40,
          easing: VISITME_EASE,
        });
      }
    }
  }, [isFocused, opacity, reducedMotion, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View style={[{ flex: 1 }, style, animatedStyle]}>
      {children}
    </Animated.View>
  );
}

export function VisitmeSkeleton({
  height,
  borderRadius = 22,
  style,
}: {
  height: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useVisitmeTheme();
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(0.55);

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 0.65;
      return;
    }
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.92, { duration: 820, easing: VISITME_EASE }),
        withTiming(0.45, { duration: 820, easing: VISITME_EASE }),
      ),
      -1,
      false,
    );
  }, [opacity, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      style={[
        {
          height,
          borderRadius,
          backgroundColor: theme.cardSubtle,
        },
        style,
        animatedStyle,
      ]}
    />
  );
}

export interface NarrativeSegment {
  text: string;
  style?: any;
}

function StreamingWord({
  word,
  index,
  baseDelay = 0,
  style,
  reducedMotion,
}: {
  word: string;
  index: number;
  baseDelay?: number;
  style?: any;
  reducedMotion: boolean;
}) {
  const opacity = useSharedValue(reducedMotion ? 1 : 0);
  const translateY = useSharedValue(reducedMotion ? 0 : 3);

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    const liquidEase = Easing.bezier(0.22, 1, 0.36, 1);
    const delay = baseDelay + index * 52;
    opacity.value = withDelay(
      delay,
      withTiming(1, { duration: 540, easing: liquidEase }),
    );
    translateY.value = withDelay(
      delay,
      withTiming(0, { duration: 580, easing: liquidEase }),
    );
  }, [baseDelay, index, opacity, reducedMotion, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.Text style={[style, animStyle]}>
      {word}{" "}
    </Animated.Text>
  );
}

export function StreamingNarrativeText({
  segments,
  baseStyle,
  animationKey,
  baseDelay = 0,
}: {
  segments: NarrativeSegment[];
  baseStyle?: any;
  animationKey: string;
  baseDelay?: number;
}) {
  const reducedMotion = useReducedMotion();

  const words = React.useMemo(() => {
    const out: { word: string; style?: any }[] = [];
    for (const seg of segments) {
      const parts = seg.text.trim().split(/\s+/).filter(Boolean);
      for (const word of parts) {
        out.push({ word, style: seg.style });
      }
    }
    return out;
  }, [segments]);

  return (
    <View
      key={animationKey}
      style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline" }}
    >
      {words.map((item, idx) => (
        <StreamingWord
          key={`${animationKey}-${idx}`}
          word={item.word}
          index={idx}
          baseDelay={baseDelay}
          style={[baseStyle, item.style]}
          reducedMotion={Boolean(reducedMotion)}
        />
      ))}
    </View>
  );
}

export function HomeBootSkeleton() {
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View
        style={{
          backgroundColor: VisitmePalette.navy,
          paddingTop: insets.top + 12,
          paddingHorizontal: 20,
          paddingBottom: 24,
          minHeight: 344 + insets.top,
          borderBottomLeftRadius: 32,
          borderBottomRightRadius: 32,
          justifyContent: "space-between",
        }}
      >
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <VisitmeSkeleton
            height={38}
            borderRadius={99}
            style={{ width: 200, backgroundColor: "rgba(255,255,255,0.12)" }}
          />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <VisitmeSkeleton
              height={40}
              borderRadius={20}
              style={{ width: 40, backgroundColor: "rgba(255,255,255,0.12)" }}
            />
            <VisitmeSkeleton
              height={40}
              borderRadius={20}
              style={{ width: 40, backgroundColor: "rgba(255,255,255,0.12)" }}
            />
          </View>
        </View>
        <VisitmeSkeleton
          height={14}
          borderRadius={7}
          style={{ width: 140, backgroundColor: "rgba(255,255,255,0.12)" }}
        />
        <View style={{ gap: 8 }}>
          <VisitmeSkeleton
            height={24}
            borderRadius={10}
            style={{ width: "92%", backgroundColor: "rgba(255,255,255,0.14)" }}
          />
          <VisitmeSkeleton
            height={24}
            borderRadius={10}
            style={{ width: "74%", backgroundColor: "rgba(255,255,255,0.14)" }}
          />
        </View>
        <View style={{ flexDirection: "row", gap: 10, marginTop: 6 }}>
          <VisitmeSkeleton
            height={48}
            borderRadius={99}
            style={{ flex: 1.3, backgroundColor: "rgba(252,213,53,0.3)" }}
          />
          <VisitmeSkeleton
            height={48}
            borderRadius={99}
            style={{ flex: 1, backgroundColor: "rgba(255,255,255,0.12)" }}
          />
        </View>
      </View>

      <View style={{ padding: 16, gap: 13 }}>
        <VisitmeSkeleton height={162} borderRadius={26} />
        <View style={{ flexDirection: "row", gap: 12 }}>
          <VisitmeSkeleton height={186} borderRadius={26} style={{ flex: 1 }} />
          <VisitmeSkeleton height={186} borderRadius={26} style={{ flex: 1 }} />
        </View>
      </View>
    </View>
  );
}

export function AnimatedSegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
}) {
  const theme = useVisitmeTheme();
  const reducedMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const thumbX = useSharedValue(0);

  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.key === value),
  );
  const itemWidth = trackWidth > 0 ? (trackWidth - 8) / options.length : 0;

  useEffect(() => {
    if (itemWidth <= 0) return;
    const target = activeIdx * itemWidth;
    thumbX.value = reducedMotion
      ? withTiming(target, { duration: 140 })
      : withSpring(target, VISITME_SPRING_SNAPPY);
  }, [activeIdx, itemWidth, reducedMotion, thumbX]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w !== trackWidth) {
      setTrackWidth(w);
      thumbX.value = activeIdx * ((w - 8) / options.length);
    }
  };

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: thumbX.value }],
  }));

  return (
    <View
      onLayout={handleLayout}
      style={[segStyles.track, { backgroundColor: theme.segmentedTrack }]}
    >
      {itemWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            segStyles.thumb,
            {
              width: itemWidth,
              backgroundColor: theme.card,
            },
            thumbStyle,
          ]}
        />
      )}
      {options.map((opt) => {
        const active = opt.key === value;
        return (
          <Pressable
            key={opt.key}
            onPress={() => {
              if (!active) {
                void Haptics.selectionAsync();
                onChange(opt.key);
              }
            }}
            style={segStyles.item}
          >
            <Text
              numberOfLines={1}
              style={[
                segStyles.text,
                { color: active ? theme.ink : theme.muted },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const segStyles = StyleSheet.create({
  track: {
    flexDirection: "row",
    borderRadius: 16,
    padding: 4,
    position: "relative",
  },
  thumb: {
    position: "absolute",
    left: 4,
    top: 4,
    bottom: 4,
    borderRadius: 12,
    shadowColor: VisitmePalette.navy,
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  item: {
    flex: 1,
    minHeight: 38,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  text: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 12.5,
  },
});
