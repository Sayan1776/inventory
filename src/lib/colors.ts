import type React from "react";
function parseHex(hex?: string | null): [number, number, number] | null {
  if (!hex || typeof hex !== "string") return null;
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isNaN(r + g + b) ? null : [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return Number.isNaN(r + g + b) ? null : [r, g, b];
  }
  return null;
}

export function relativeLuminance(rgb: [number, number, number]): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(rgb[0]) + 0.7152 * toLinear(rgb[1]) + 0.0722 * toLinear(rgb[2]);
}

export function toRgba(hex?: string | null, alpha = 0.24): string {
  const rgb = parseHex(hex);
  if (!rgb) return `rgba(217, 119, 54, ${alpha})`;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

/**
 * Ensures cover-supplied accent colors stay bright and legible for hero buttons
 * on dark cinema backdrops, returning safe fill + contrasting text ink.
 */
export function resolveHeroButtonColors(hex?: string | null): {
  bg: string;
  fg: string;
} {
  const rgb = parseHex(hex);
  if (!rgb) {
    return { bg: "var(--accent-default)", fg: "var(--accent-fg)" };
  }
  const lum = relativeLuminance(rgb);
  // Lift very dark cover colors so the primary CTA stands out over dark scrims
  if (lum < 0.2) {
    const lifted: [number, number, number] = [
      Math.min(255, Math.round(rgb[0] + (235 - rgb[0]) * 0.45)),
      Math.min(255, Math.round(rgb[1] + (235 - rgb[1]) * 0.45)),
      Math.min(255, Math.round(rgb[2] + (235 - rgb[2]) * 0.45)),
    ];
    const liftedHex = `rgb(${lifted[0]}, ${lifted[1]}, ${lifted[2]})`;
    return {
      bg: liftedHex,
      fg: relativeLuminance(lifted) > 0.36 ? "#111114" : "#f4f2ec",
    };
  }
  return {
    bg: hex as string,
    fg: lum > 0.36 ? "#111114" : "#f4f2ec",
  };
}

/** Inline style that exposes an entry's artwork colour to CSS as --cover. */
export function coverVars(hex?: string | null): React.CSSProperties {
  return (hex && /^#?[0-9a-f]{3,8}$/i.test(hex.trim())
    ? { "--cover": hex.startsWith("#") ? hex : `#${hex}` }
    : {}) as React.CSSProperties;
}
