// Target: engine-neutral TypeScript, Node 24+ or any ES2023 runtime. Status: tested (tests/core.test.ts).
// Integrate: copy this file, or port the formulas. Colours are sRGB with channels in 0..1 unless a function says 0..255.
// Formulas follow WCAG 2.2 "relative luminance" and "contrast ratio" definitions.

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** Parses #rgb, #rrggbb or rrggbb. Throws RangeError on anything else. */
export function parseHex(text: string): Rgb {
  const m = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(text.trim());
  if (!m || m[1] === undefined) throw new RangeError(`not a hex colour: ${JSON.stringify(text.slice(0, 20))}`);
  let h = m[1];
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  const n = Number.parseInt(h, 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

function checkChannel(v: number): void {
  if (!Number.isFinite(v) || v < 0 || v > 1) throw new RangeError(`channel out of range 0..1: ${v}`);
}

/** sRGB electro-optical transfer: encoded 0..1 to linear 0..1. */
export function srgbToLinear(v: number): number {
  checkChannel(v);
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

/** Inverse of srgbToLinear. Input is clamped to 0..1 because simulations can overshoot slightly. */
export function linearToSrgb(v: number): number {
  const c = Math.min(1, Math.max(0, v));
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function relativeLuminance(c: Rgb): number {
  return 0.2126 * srgbToLinear(c.r) + 0.7152 * srgbToLinear(c.g) + 0.0722 * srgbToLinear(c.b);
}

/** WCAG contrast ratio, 1 to 21. Order of arguments does not matter. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Composites a foreground with alpha over an opaque background, in encoded sRGB as WCAG tools do. */
export function over(fg: Rgb, alpha: number, bg: Rgb): Rgb {
  checkChannel(alpha);
  return { r: fg.r * alpha + bg.r * (1 - alpha), g: fg.g * alpha + bg.g * (1 - alpha), b: fg.b * alpha + bg.b * (1 - alpha) };
}

export type ContrastUse = "text" | "large-text" | "ui-component";

/** Minimum ratios for WCAG 2.2 level AA: 4.5 for text, 3 for large text and for UI components and graphics. */
export const AA_MINIMUM: Record<ContrastUse, number> = { text: 4.5, "large-text": 3, "ui-component": 3 };
/** Level AAA text thresholds: 7 for text, 4.5 for large text. */
export const AAA_MINIMUM: Record<"text" | "large-text", number> = { text: 7, "large-text": 4.5 };

/**
 * Large text per WCAG is at least 18 point, or 14 point bold. A point is 1/72 inch, so the
 * CSS pixel equivalents are 24 px and 18.66 px at 96 dpi. Games must convert from their own
 * reference resolution, so pass the size in points at the intended viewing size.
 */
export function isLargeText(pointSize: number, bold: boolean): boolean {
  if (!Number.isFinite(pointSize) || pointSize <= 0) throw new RangeError("pointSize must be positive");
  return pointSize >= 18 || (bold && pointSize >= 14);
}

export interface ContrastResult {
  ratio: number;
  required: number;
  passes: boolean;
}

export function checkContrast(fg: Rgb, bg: Rgb, use: ContrastUse): ContrastResult {
  const ratio = contrastRatio(fg, bg);
  const required = AA_MINIMUM[use];
  // Compare the unrounded ratio. Rounding 4.499 up to 4.5 would pass a failing pair.
  return { ratio, required, passes: ratio >= required };
}

/**
 * Worst-case contrast of text over a background that varies: test against the lightest and the
 * darkest background the text can land on, for example a bright sky and a dark wall.
 */
export function worstCaseContrast(fg: Rgb, backgrounds: readonly Rgb[]): number {
  if (backgrounds.length === 0) throw new RangeError("need at least one background");
  return Math.min(...backgrounds.map((b) => contrastRatio(fg, b)));
}
