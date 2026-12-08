import { Easing } from "react-native-reanimated";

/**
 * Visitme Motion System (Impeccable Animate — Operate Mode)
 * Confident expo-out deceleration, zero cartoonish bounce, exits faster than entrances.
 */
export const VISITME_EASE = Easing.bezier(0.16, 1, 0.3, 1);
export const VISITME_EASE_EXIT = Easing.bezier(0.4, 0, 1, 1);

export const VISITME_SPRING_SNAPPY = {
  damping: 26,
  stiffness: 340,
  mass: 0.85,
};

export const VISITME_DURATIONS = {
  pressIn: 110,
  state: 220,
  tabFade: 240,
  entrance: 360,
  sheet: 340,
  stagger: 55,
  maxStagger: 220,
} as const;
