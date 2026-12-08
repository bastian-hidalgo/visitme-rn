import { VisitmeFonts } from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import {
  parseAssistantTokens,
  type ParsedToken,
  type TokenKind,
} from "@/utils/parseAssistantTokens";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  StyleSheet,
  Text,
  View,
} from "react-native";

interface DisplayChunk {
  key: string;
  kind: TokenKind;
  value: string;
  lineIndex: number;
}

interface AnimatedAnnieMessageProps {
  content: string;
  animate?: boolean;
  onProgress?: () => void;
  onComplete?: () => void;
}

function buildDisplayChunks(content: string): DisplayChunk[] {
  const lines = content.split("\n");
  const chunks: DisplayChunk[] = [];
  let seq = 0;

  lines.forEach((line, lineIndex) => {
    const tokens: ParsedToken[] = parseAssistantTokens(line);
    tokens.forEach((token) => {
      if (token.kind === "text") {
        const parts = token.value.match(/\S+\s*|\s+/g);
        if (!parts) return;
        parts.forEach((part) => {
          chunks.push({
            key: `c-${seq++}`,
            kind: "text",
            value: part,
            lineIndex,
          });
        });
      } else {
        chunks.push({
          key: `c-${seq++}`,
          kind: token.kind,
          value: token.value,
          lineIndex,
        });
      }
    });
  });

  return chunks;
}

function FadeInToken({
  shouldFade,
  children,
}: {
  shouldFade: boolean;
  children: React.ReactNode;
}) {
  const opacity = useRef(new Animated.Value(shouldFade ? 0 : 1)).current;

  useEffect(() => {
    if (!shouldFade) return;
    Animated.timing(opacity, {
      toValue: 1,
      duration: 240,
      useNativeDriver: true,
    }).start();
  }, [opacity, shouldFade]);

  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}

function getBadgeColors(kind: TokenKind, isDark: boolean) {
  switch (kind) {
    case "unit":
      return isDark
        ? { bg: "rgba(139, 92, 246, 0.25)", fg: "#DDD6FE" }
        : { bg: "#EDE9FE", fg: "#6D28D9" };
    case "code":
      return isDark
        ? { bg: "rgba(14, 165, 233, 0.24)", fg: "#BAE6FD" }
        : { bg: "#E0F2FE", fg: "#0369A1" };
    case "time":
      return isDark
        ? { bg: "rgba(245, 158, 11, 0.22)", fg: "#FDE68A" }
        : { bg: "#FEF3C7", fg: "#92400E" };
    case "money":
    case "status_ok":
      return isDark
        ? { bg: "rgba(16, 185, 129, 0.24)", fg: "#A7F3D0" }
        : { bg: "#D1FAE5", fg: "#047857" };
    case "rut":
      return isDark
        ? { bg: "rgba(148, 163, 184, 0.24)", fg: "#E2E8F0" }
        : { bg: "#E2E8F0", fg: "#1E293B" };
    case "status_alert":
      return isDark
        ? { bg: "rgba(244, 63, 94, 0.24)", fg: "#FECDD3" }
        : { bg: "#FFE4E6", fg: "#BE123C" };
    default:
      return null;
  }
}

export function AnimatedAnnieMessage({
  content,
  animate = false,
  onProgress,
  onComplete,
}: AnimatedAnnieMessageProps) {
  const theme = useVisitmeTheme();
  const isDark = theme.mode === "dark";

  const chunks = useMemo(() => buildDisplayChunks(content), [content]);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotion(enabled);
      })
      .catch(() => undefined);

    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (enabled) => {
        setReduceMotion(enabled);
      },
    );

    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  const shouldAnimate = animate && !reduceMotion;
  const [visibleCount, setVisibleCount] = useState(
    shouldAnimate ? 0 : chunks.length,
  );

  const onProgressRef = useRef(onProgress);
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onProgressRef.current = onProgress;
    onCompleteRef.current = onComplete;
  }, [onComplete, onProgress]);

  useEffect(() => {
    if (!shouldAnimate) {
      setVisibleCount(chunks.length);
      return;
    }

    if (visibleCount >= chunks.length) {
      onCompleteRef.current?.();
      return;
    }

    const step = chunks.length > 80 ? 3 : chunks.length > 40 ? 2 : 1;
    const timer = setTimeout(() => {
      setVisibleCount((prev) => Math.min(chunks.length, prev + step));
      onProgressRef.current?.();
    }, 26);

    return () => clearTimeout(timer);
  }, [chunks.length, shouldAnimate, visibleCount]);

  // Agrupar chunks visibles por línea para respetar saltos de línea (\n)
  const visibleLines = useMemo(() => {
    const sliced = chunks.slice(0, visibleCount);
    const map = new Map<number, DisplayChunk[]>();
    sliced.forEach((chunk) => {
      const arr = map.get(chunk.lineIndex);
      if (arr) {
        arr.push(chunk);
      } else {
        map.set(chunk.lineIndex, [chunk]);
      }
    });
    return Array.from(map.entries());
  }, [chunks, visibleCount]);

  return (
    <View style={styles.container}>
      {visibleLines.map(([lineIdx, lineChunks]) => (
        <View
          key={`line-${lineIdx}`}
          style={[styles.lineRow, lineIdx > 0 && styles.paragraphGap]}
        >
          {lineChunks.map((chunk) => {
            const badge = getBadgeColors(chunk.kind, isDark);

            if (badge) {
              const isMono = chunk.kind === "code" || chunk.kind === "rut";
              return (
                <FadeInToken key={chunk.key} shouldFade={shouldAnimate}>
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: badge.bg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        { color: badge.fg },
                        isMono && styles.monoText,
                      ]}
                    >
                      {chunk.value}
                    </Text>
                  </View>
                </FadeInToken>
              );
            }

            if (chunk.kind === "bold") {
              return (
                <FadeInToken key={chunk.key} shouldFade={shouldAnimate}>
                  <Text style={[styles.boldText, { color: theme.ink }]}>
                    {chunk.value}
                  </Text>
                </FadeInToken>
              );
            }

            return (
              <FadeInToken key={chunk.key} shouldFade={shouldAnimate}>
                <Text style={[styles.bodyText, { color: theme.ink }]}>
                  {chunk.value}
                </Text>
              </FadeInToken>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "column",
  },
  lineRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
  },
  paragraphGap: {
    marginTop: 6,
  },
  bodyText: {
    fontFamily: VisitmeFonts.regular,
    fontSize: 14.5,
    lineHeight: 21,
  },
  boldText: {
    fontFamily: VisitmeFonts.bold,
    fontWeight: "700",
    fontSize: 14.5,
    lineHeight: 21,
  },
  badge: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    marginHorizontal: 2,
    marginVertical: 1,
  },
  badgeText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13,
    lineHeight: 18,
  },
  monoText: {
    fontFamily: VisitmeFonts.mono,
    letterSpacing: 0.2,
  },
});
