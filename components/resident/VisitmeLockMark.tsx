import { Image } from "expo-image";
import React from "react";

const VISITME_LOCK_ASSET = require("@/assets/images/visitme-candado.png");

/**
 * Official Visitme padlock icon asset (`assets/images/visitme-candado.png`).
 */
export function VisitmeLockMark({ size = 20 }: { size?: number }) {
  const height = Math.round(size * 1.18);
  return (
    <Image
      source={VISITME_LOCK_ASSET}
      style={{ width: size, height }}
      contentFit="contain"
    />
  );
}
