/**
 * Hukora design tokens — single source of truth for identity.
 * Source: /hukora-brand-assets (Styleguide v1.0) — R1 wordmark (Poppins) — superseded 2026-12-25 by Instrument Serif direction B + A Play-O tile.
 * Nothing here is invented where the brand defines it. Items marked DERIVED
 * were calculated from brand colours to fill gaps the spec asked us to derive.
 */
export const brand = {
  color: {
    // — From brand styleguide (exact) —
    ink: "#131315", // primary text, tile background
    signal: "#FF3B1F", // the play — primary action / active state ONLY
    paper: "#FFFFFF", // light background
    bone: "#F8F8F6", // soft light surface
    surface: "#17171C", // dark UI card
    slate: "#71717A", // captions / metadata on light
    borderDark: "#26262E", // hairline on dark
    boneBorder: "#E4E4DE", // hairline on light (derived: bone darkened ~8%)
    mutedOnDark: "#A1A1AA", // secondary text on dark (from styleguide greys)

    // — DERIVED state colours (not in brand pack; derived by hue family) —
    success: "#34D399", // styleguide "Proof green" — results/success only
    successInk: "#065F46", // darker green for small text on light (AA)
    warning: "#B45309", // amber-700: warm relative of Signal, AA on white for bold/labels
    warningBg: "#FEF3E2", // tint of warning for callouts
    danger: "#C81E1E", // Signal hue, darkened for text-safe red on light
    dangerBg: "#FDECEA", // tint of danger for callouts
    focusRing: "#FF3B1F", // Signal doubles as focus ring (brand accent)
    signalInk: "#B42318", // DERIVED: Signal darkened ~28% for AA small text on light (AA ≥4.5:1 on bone/paper). Brand Signal itself stays #FF3B1F for the play/graphics.

    // — DERIVED surfaces —
    elevatedDark: "#1E1E24", // surface lifted one step (hover/raised cards on dark)
    elevatedLight: "#FFFFFF", // paper on bone
    overlay: "rgba(19,19,21,0.72)", // scrim behind processing state

    // — Campaign only (styleguide: never in UI chrome, never the logo) —
    gradient: "linear-gradient(135deg,#7C3AED,#06B6D4)",
  },
  font: {
    family: "Geist, -apple-system, 'Segoe UI', Arial, sans-serif",
    weights: { regular: 400, medium: 500, semibold: 600, extrabold: 800 },
  },
  motion: {
    fast: "150ms",
    standard: "260ms",
    slow: "400ms",
    easing: "cubic-bezier(0.22, 1, 0.36, 1)", // ease-out expo-ish
  },
  radius: { sm: 8, md: 14, lg: 20, tile: 26 },
  layout: {
    clearSpaceUnit: "x = height of the wordmark 'o' ring",
    minWordmarkWidth: 110,
    minTileSize: 16,
  },
} as const;

export type Brand = typeof brand;
