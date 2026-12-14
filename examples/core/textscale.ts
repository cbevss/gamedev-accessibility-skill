// Target: engine-neutral TypeScript. Status: tested (tests/core.test.ts).
// Integrate: use these helpers to pick base sizes and to clamp a player scale setting.

/** Height in pixels that subtends the given visual angle (in arcminutes) at the given distance. */
export function pixelsForVisualAngle(arcMinutes: number, viewingDistanceMm: number, pixelsPerMm: number): number {
  if (![arcMinutes, viewingDistanceMm, pixelsPerMm].every((v) => Number.isFinite(v) && v > 0)) {
    throw new RangeError("all arguments must be positive and finite");
  }
  const angle = (arcMinutes / 60) * (Math.PI / 180);
  return 2 * viewingDistanceMm * Math.tan(angle / 2) * pixelsPerMm;
}

/**
 * Final font size in reference pixels: base times the player scale, then the platform text
 * scale if the platform exposes one, never below minPx. The scale is clamped to [min, max].
 */
export function scaledFontPx(basePx: number, playerScale: number, opts: { platformScale?: number; minPx?: number; minScale?: number; maxScale?: number } = {}): number {
  const { platformScale = 1, minPx = 0, minScale = 0.8, maxScale = 2 } = opts;
  if (![basePx, playerScale, platformScale].every((v) => Number.isFinite(v) && v > 0)) {
    throw new RangeError("sizes and scales must be positive and finite");
  }
  const scale = Math.min(maxScale, Math.max(minScale, playerScale * platformScale));
  return Math.max(minPx, basePx * scale);
}

/** True when text of the given width in pixels fits a container after scaling, so the UI should wrap or grow instead. */
export function fitsAfterScale(textWidthPx: number, containerPx: number, scale: number): boolean {
  if (![textWidthPx, containerPx, scale].every((v) => Number.isFinite(v) && v >= 0)) throw new RangeError("invalid size");
  return textWidthPx * scale <= containerPx;
}
