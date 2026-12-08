/**
 * Visitme Tactile Editorial Design System
 * Light mode: Caliza (#FAF7F2) · Dark mode: Tinta (#0B1933)
 */

import { Platform } from "react-native";

export const VisitmePalette = {
  navy: "#0D2245",
  navySoft: "#16315E",
  cobalt: "#1849B2",
  yellow: "#FCD535",
  yellowCard: "#FAD12E",
  yellowInk: "#172033",
  coral: "#E65A3B",
  lavender: "#EAE2FF",
  emerald: "#0E9F6E",
  emeraldSoft: "#E8F8F0",
  emeraldInk: "#0B7A53",
  danger: "#DC2626",
  dangerSoft: "#FCA5A5",
} as const;

export const VisitmeThemes = {
  light: {
    mode: "light" as const,
    canvas: "#F3EFE7",
    background: "#FAF7F2", // Caliza cálida
    card: "#FFFFFF",
    cardSubtle: "#F4EFE6",
    hero: "#0D2245",
    heroText: "#FFFFFF",
    heroMuted: "#93B2E1",
    ink: "#0D2245",
    muted: "#5C6B82",
    line: "rgba(13, 34, 69, 0.09)",
    tint: "#1849B2",
    accent: "#FCD535",
    accentInk: "#172033",
    coral: "#E65A3B",
    lavender: "#EAE2FF",
    badgeWaitBg: "rgba(24, 73, 178, 0.12)",
    badgeWaitInk: "#1849B2",
    badgeOkBg: "#E8F8F0",
    badgeOkInk: "#0B7A53",
    dockBg: "#FFFFFF",
    dockActiveBg: "#0D2245",
    dockActiveInk: "#FFFFFF",
    dockInactiveInk: "#5C6B82",
    segmentedTrack: "rgba(13, 34, 69, 0.06)",
  },
  dark: {
    mode: "dark" as const,
    canvas: "#071226",
    background: "#0B1933", // Tinta noche
    card: "#13284D",
    cardSubtle: "#18325E",
    hero: "#0D2245",
    heroText: "#FFFFFF",
    heroMuted: "#9DB2D1",
    ink: "#F8FAFC",
    muted: "#9DB2D1",
    line: "rgba(255, 255, 255, 0.10)",
    tint: "#93B7F2",
    accent: "#FCD535",
    accentInk: "#0D2245",
    coral: "#E65A3B",
    lavender: "#2B2452",
    badgeWaitBg: "rgba(96, 165, 250, 0.18)",
    badgeWaitInk: "#93C5FD",
    badgeOkBg: "rgba(14, 159, 110, 0.22)",
    badgeOkInk: "#6EE7B7",
    dockBg: "#13284D",
    dockActiveBg: "#FCD535",
    dockActiveInk: "#0D2245",
    dockInactiveInk: "#9DB2D1",
    segmentedTrack: "rgba(255, 255, 255, 0.08)",
  },
} as const;

export type VisitmeTheme = (typeof VisitmeThemes)["light"] | (typeof VisitmeThemes)["dark"];

export const VisitmeFonts = {
  regular: "PlusJakartaSans_400Regular",
  medium: "PlusJakartaSans_500Medium",
  semibold: "PlusJakartaSans_600SemiBold",
  bold: "PlusJakartaSans_700Bold",
  extrabold: "PlusJakartaSans_800ExtraBold",
  serifItalic: "Fraunces_500Medium_Italic",
  mono: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
} as const;

export const VisitmePieces = {
  keyfobEnvelope: require("@/assets/images/arte-candado-visitme.webp"),
  keyfobClean: require("@/assets/images/arte-candado-visitme.webp"),
  doorwayKeyhole: require("@/assets/img/visitme-pieces/doorway-keyhole.webp"),
  postitMagnet: require("@/assets/img/visitme-pieces/postit-magnet.webp"),
  heroCondo: require("@/assets/img/visitme-pieces/hero-condo.jpg"),
  reservationsBook: require("@/assets/img/visitme-pieces/reservations-book.jpg"),
  conciergeAvatar: require("@/assets/img/visitme-pieces/concierge-piocha.png"),
  package3d: require("@/assets/img/visitme-pieces/paquete 3d.png"),
} as const;

export const VisitmeHeroBackgrounds = {
  day: [
    require("@/assets/backgrounds/day-7ad417a2-f2ce-4cb6-b180-3025f90403db.png"),
    require("@/assets/backgrounds/day-c028bfef-0ff1-454b-9645-2cfb5755acef.png"),
    require("@/assets/backgrounds/day-dfe1c62a-ec62-4eab-95d5-a2361223d5e4.png"),
    require("@/assets/backgrounds/day-e4f855cf-ddaa-4938-9998-11632b18e1a4.png"),
  ],
  night: [
    require("@/assets/backgrounds/night-16a27fcc-d034-4295-a0fd-6e36fd10e943.png"),
    require("@/assets/backgrounds/night-843119f1-e4c6-4104-b0a4-063def8fc025.png"),
    require("@/assets/backgrounds/night-8996a70f-4a8b-436c-9e3e-11d00acf20ba.png"),
    require("@/assets/backgrounds/night-eb980e60-40ae-4685-90c7-26f5cce709c4.png"),
  ],
} as const;

export function pickHeroBackground(hour: number, previous?: number) {
  const pool =
    hour >= 7 && hour < 20
      ? VisitmeHeroBackgrounds.day
      : VisitmeHeroBackgrounds.night;
  if (pool.length <= 1) return pool[0];
  let candidate = pool[Math.floor(Math.random() * pool.length)];
  if (previous !== undefined && candidate === previous) {
    const idx = pool.indexOf(candidate);
    candidate = pool[(idx + 1) % pool.length];
  }
  return candidate;
}

export const getVisitQrPayload = (code: string) => {
  const baseUrl = (
    process.env.EXPO_PUBLIC_URL_VISITME ||
    process.env.EXPO_BASE_URL ||
    "https://www.visitme.cl"
  ).replace(/\/$/, "");
  return `${baseUrl}/v/${code}`;
};

// Backwards-compatible exports for existing template components
export const Colors = {
  light: {
    text: VisitmeThemes.light.ink,
    background: VisitmeThemes.light.background,
    tint: VisitmeThemes.light.tint,
    icon: VisitmeThemes.light.muted,
    tabIconDefault: VisitmeThemes.light.muted,
    tabIconSelected: VisitmeThemes.light.tint,
  },
  dark: {
    text: VisitmeThemes.dark.ink,
    background: VisitmeThemes.dark.background,
    tint: VisitmeThemes.dark.tint,
    icon: VisitmeThemes.dark.muted,
    tabIconDefault: VisitmeThemes.dark.muted,
    tabIconSelected: VisitmeThemes.dark.tint,
  },
};

export const Fonts = Platform.select({
  ios: {
    sans: VisitmeFonts.regular,
    serif: VisitmeFonts.serifItalic,
    rounded: VisitmeFonts.semibold,
    mono: "ui-monospace",
  },
  default: {
    sans: VisitmeFonts.regular,
    serif: VisitmeFonts.serifItalic,
    rounded: VisitmeFonts.semibold,
    mono: "monospace",
  },
  web: {
    sans: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    serif: "'Fraunces', Georgia, serif",
    rounded: "'Plus Jakarta Sans', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  },
});
