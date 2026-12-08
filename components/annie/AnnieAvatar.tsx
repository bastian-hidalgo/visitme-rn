import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";

const ANNIE_STILL = require("@/assets/annie/ejecutiva-piocha-500.webp");
const ANNIE_IDLE_VIDEO = require("@/assets/annie/ejecutiva-video-1.mp4");
const ANNIE_THINKING_VIDEO = require("@/assets/annie/thinking.mp4");

export interface AnnieAvatarProps {
  size: number;
  borderRadius?: number;
  thinking?: boolean;
  /** Permite pausar/desmontar videos cuando no está visible */
  animate?: boolean;
  showOnlineDot?: boolean;
  dotBorderColor?: string;
  style?: ViewStyle;
}

function AnnieAvatarAnimated({
  thinking,
  borderRadius,
}: {
  thinking: boolean;
  borderRadius: number;
}) {
  // La foto fija va ENCIMA del VideoView y es la única capa a la que se le anima `opacity`.
  // Así el VideoView siempre permanece opaco (opacity: 1) y nunca sufre el bug de Android
  // donde animar alpha sobre PlayerView/TextureView mezcla el shutter negro sobre la imagen.
  const stillOpacity = useRef(new Animated.Value(1)).current;
  const [activeLayer, setActiveLayer] = useState<"idle" | "thinking">(
    thinking ? "thinking" : "idle",
  );
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idleWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const revealFallbackRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idlePendingPlayRef = useRef(false);
  const idlePhaseRef = useRef<"hidden" | "starting" | "visible" | "fadingOut">(
    "hidden",
  );
  const thinkingRevealedRef = useRef(false);
  const thinkingRef = useRef(thinking);

  useEffect(() => {
    thinkingRef.current = thinking;
  }, [thinking]);

  const idlePlayer = useVideoPlayer(ANNIE_IDLE_VIDEO, (player) => {
    player.loop = false;
    player.muted = true;
    player.audioMixingMode = "mixWithOthers";
    player.allowsExternalPlayback = false;
    player.timeUpdateEventInterval = 0.1;
    player.pause();
  });

  const thinkingPlayer = useVideoPlayer(ANNIE_THINKING_VIDEO, (player) => {
    player.loop = true;
    player.muted = true;
    player.audioMixingMode = "mixWithOthers";
    player.allowsExternalPlayback = false;
    player.timeUpdateEventInterval = 0.1;
    player.pause();
  });

  const clearTimers = () => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (idleWatchdogRef.current) {
      clearTimeout(idleWatchdogRef.current);
      idleWatchdogRef.current = null;
    }
    if (revealFallbackRef.current) {
      clearTimeout(revealFallbackRef.current);
      revealFallbackRef.current = null;
    }
  };

  useEffect(() => {
    let active = true;

    const revealIdleVideo = () => {
      if (!active || thinkingRef.current || idlePhaseRef.current !== "starting") {
        return;
      }
      if (revealFallbackRef.current) {
        clearTimeout(revealFallbackRef.current);
        revealFallbackRef.current = null;
      }
      idlePhaseRef.current = "visible";
      Animated.timing(stillOpacity, {
        toValue: 0,
        duration: 550,
        useNativeDriver: true,
      }).start();
    };

    const revealThinkingVideo = () => {
      if (!active || !thinkingRef.current || thinkingRevealedRef.current) {
        return;
      }
      if (revealFallbackRef.current) {
        clearTimeout(revealFallbackRef.current);
        revealFallbackRef.current = null;
      }
      thinkingRevealedRef.current = true;
      Animated.timing(stillOpacity, {
        toValue: 0,
        duration: 400,
        useNativeDriver: true,
      }).start();
    };

    const finishIdlePulse = () => {
      if (
        !active ||
        idlePhaseRef.current === "hidden" ||
        idlePhaseRef.current === "fadingOut"
      ) {
        return;
      }
      idlePhaseRef.current = "fadingOut";
      idlePendingPlayRef.current = false;
      if (idleWatchdogRef.current) {
        clearTimeout(idleWatchdogRef.current);
        idleWatchdogRef.current = null;
      }
      if (revealFallbackRef.current) {
        clearTimeout(revealFallbackRef.current);
        revealFallbackRef.current = null;
      }

      Animated.timing(stillOpacity, {
        toValue: 1,
        duration: 550,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished && !active) return;
        try {
          idlePlayer.pause();
        } catch {
          // Player may already be released on unmount
        }
        idlePhaseRef.current = "hidden";
        if (active && !thinkingRef.current) {
          scheduleIdlePulse(false);
        }
      });
    };

    const startIdlePulse = () => {
      if (!active || thinkingRef.current) return;
      if (idlePlayer.status !== "readyToPlay") {
        idlePendingPlayRef.current = true;
        return;
      }
      idlePendingPlayRef.current = false;
      idlePhaseRef.current = "starting";
      try {
        idlePlayer.replay();
      } catch {
        idlePhaseRef.current = "hidden";
        scheduleIdlePulse(false);
        return;
      }

      revealFallbackRef.current = setTimeout(() => {
        revealIdleVideo();
      }, 320);

      const fallbackMs =
        idlePlayer.duration > 0
          ? Math.max(Math.round((idlePlayer.duration - 0.7) * 1000), 1200)
          : 5200;
      idleWatchdogRef.current = setTimeout(() => {
        finishIdlePulse();
      }, fallbackMs);
    };

    const scheduleIdlePulse = (isFirst: boolean) => {
      clearTimers();
      if (!active || thinkingRef.current) return;
      const delayMs = isFirst
        ? 1200
        : 3500 + Math.floor(Math.random() * 1200);
      idleTimerRef.current = setTimeout(() => {
        startIdlePulse();
      }, delayMs);
    };

    const idleTimeSub = idlePlayer.addListener(
      "timeUpdate",
      ({ currentTime }) => {
        if (!active || thinkingRef.current) return;
        if (idlePhaseRef.current === "starting" && currentTime >= 0.15) {
          revealIdleVideo();
        }
        const duration = idlePlayer.duration;
        if (
          idlePhaseRef.current === "visible" &&
          duration > 1 &&
          currentTime >= duration - 0.75
        ) {
          finishIdlePulse();
        }
      },
    );

    const endSub = idlePlayer.addListener("playToEnd", () => {
      finishIdlePulse();
    });

    const idleStatusSub = idlePlayer.addListener("statusChange", ({ status }) => {
      if (
        active &&
        status === "readyToPlay" &&
        idlePendingPlayRef.current &&
        !thinkingRef.current
      ) {
        startIdlePulse();
      }
    });

    const thinkingTimeSub = thinkingPlayer.addListener(
      "timeUpdate",
      ({ currentTime }) => {
        if (
          active &&
          thinkingRef.current &&
          !thinkingRevealedRef.current &&
          currentTime >= 0.15
        ) {
          revealThinkingVideo();
        }
      },
    );

    const thinkingStatusSub = thinkingPlayer.addListener(
      "statusChange",
      ({ status }) => {
        if (active && status === "readyToPlay" && thinkingRef.current) {
          try {
            thinkingPlayer.play();
          } catch {
            // ignore
          }
        }
      },
    );

    if (thinking) {
      clearTimers();
      idlePendingPlayRef.current = false;
      idlePhaseRef.current = "hidden";
      thinkingRevealedRef.current = false;

      // Cubrimos brevemente con la foto antes de cambiar de video para evitar cortes
      Animated.timing(stillOpacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }).start(() => {
        if (!active || !thinkingRef.current) return;
        try {
          idlePlayer.pause();
        } catch {
          // ignore
        }
        setActiveLayer("thinking");
        try {
          thinkingPlayer.replay();
        } catch {
          // ignore
        }
        revealFallbackRef.current = setTimeout(() => {
          revealThinkingVideo();
        }, 320);
      });
    } else {
      thinkingRevealedRef.current = false;
      Animated.timing(stillOpacity, {
        toValue: 1,
        duration: 350,
        useNativeDriver: true,
      }).start(() => {
        if (!active || thinkingRef.current) return;
        try {
          thinkingPlayer.pause();
        } catch {
          // ignore
        }
        setActiveLayer("idle");
        scheduleIdlePulse(true);
      });
    }

    return () => {
      active = false;
      idlePendingPlayRef.current = false;
      idlePhaseRef.current = "hidden";
      thinkingRevealedRef.current = false;
      clearTimers();
      idleTimeSub.remove();
      endSub.remove();
      idleStatusSub.remove();
      thinkingTimeSub.remove();
      thinkingStatusSub.remove();
      try {
        idlePlayer.pause();
        thinkingPlayer.pause();
      } catch {
        // ignore
      }
    };
  }, [idlePlayer, stillOpacity, thinking, thinkingPlayer]);

  return (
    <>
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { borderRadius, overflow: "hidden" }]}
      >
        {activeLayer === "thinking" ? (
          /* Encuadre centrado verticalmente ~45% para ver a Annie con su tablet */
          <VideoView
            key="thinking"
            player={thinkingPlayer}
            style={styles.thinkingVideo}
            contentFit="cover"
            surfaceType="textureView"
            nativeControls={false}
            allowsFullscreen={false}
            allowsPictureInPicture={false}
          />
        ) : (
          <VideoView
            key="idle"
            player={idlePlayer}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            surfaceType="textureView"
            nativeControls={false}
            allowsFullscreen={false}
            allowsPictureInPicture={false}
          />
        )}
      </View>

      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { opacity: stillOpacity, borderRadius, overflow: "hidden" },
        ]}
      >
        <Image
          source={ANNIE_STILL}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition="top"
          transition={0}
        />
      </Animated.View>
    </>
  );
}

export function AnnieAvatar({
  size,
  borderRadius = size / 2,
  thinking = false,
  animate = true,
  showOnlineDot = true,
  dotBorderColor = "#FFFFFF",
  style,
}: AnnieAvatarProps) {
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

  const dotSize = Math.max(10, Math.round(size * 0.22));

  return (
    <View style={[{ width: size, height: size }, style]}>
      <View
        style={[
          styles.frame,
          {
            width: size,
            height: size,
            borderRadius,
          },
        ]}
      >
        {animate && !reduceMotion ? (
          <AnnieAvatarAnimated
            thinking={thinking}
            borderRadius={borderRadius}
          />
        ) : (
          <Image
            source={ANNIE_STILL}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            contentPosition="top"
            transition={0}
          />
        )}
      </View>

      {showOnlineDot && (
        <View
          style={[
            styles.onlineDot,
            {
              width: dotSize,
              height: dotSize,
              borderRadius: dotSize / 2,
              borderColor: dotBorderColor,
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: "hidden",
    backgroundColor: "#E8EEF6",
  },
  thinkingVideo: {
    position: "absolute",
    top: "-5%",
    left: 0,
    right: 0,
    height: "110%",
  },
  onlineDot: {
    position: "absolute",
    right: -1,
    bottom: -1,
    backgroundColor: "#10B981",
    borderWidth: 2,
  },
});
