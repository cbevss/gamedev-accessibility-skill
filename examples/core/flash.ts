// Target: engine-neutral TypeScript, Node 24+. Status: tested on synthetic strobes (tests/core.test.ts).
// Integrate: feed captured frames (sRGB, 8-bit, RGB or RGBA) in display order, ideally from a capture of the
// real build after tone mapping, at the resolution and frame rate players see. See scripts/a11y-audit.ts for a CLI.
//
// What it implements: a screening version of the WCAG 2.2 general flash and red flash thresholds.
// A general flash is a pair of opposing changes in relative luminance of 0.1 or more where the darker state is below 0.8.
// More than three flashes in any one-second window, over enough screen area, fails. Two counts run side by side:
// transitions of the whole frame, and the area whose own pixels each flash too often. The second one catches strobes
// whose parts switch on different frames. Area is summed over the frame, which is stricter than one 10 degree field.
// Limits: an approximation; it tracks each pixel independently, does not model eye movement or HDR displays, and a pass
// is not certification. Use a recognised analyser and expert review before shipping flashing content.

import { relativeLuminance } from "./contrast.ts";

export interface FrameRgb {
  width: number;
  height: number;
  /** Interleaved sRGB bytes. */
  data: Uint8Array | Uint8ClampedArray;
  /** 3 for RGB, 4 for RGBA (alpha ignored). */
  channels: 3 | 4;
}

/** 25 percent of the 341 x 256 pixel rectangle that WCAG gives as the 10 degree field at 1024 x 768, as a screen fraction. */
export const REFERENCE_AREA_FRACTION = (0.25 * 341 * 256) / (1024 * 768);

/**
 * Screen fraction that corresponds to 0.006 steradians for a flat screen seen head on, using the small-angle
 * approximation (area / distance squared). Capped at 1. Use when the real screen size and distance are known.
 */
export function areaFractionFromGeometry(screenWidthMm: number, screenHeightMm: number, viewingDistanceMm: number): number {
  if (![screenWidthMm, screenHeightMm, viewingDistanceMm].every((v) => Number.isFinite(v) && v > 0)) throw new RangeError("dimensions must be positive");
  return Math.min(1, (0.006 * viewingDistanceMm ** 2) / (screenWidthMm * screenHeightMm));
}

export interface FlashOptions {
  /** Used when push() is called without a timestamp. */
  fps?: number;
  areaFraction?: number;
  maxFlashesPerSecond?: number;
  windowSeconds?: number;
  /** Relative luminance change that counts as a transition. WCAG: 0.1. */
  luminanceStep?: number;
  /** The darker state of a transition must be below this. WCAG: 0.8. */
  darkerBelow?: number;
  /** R/(R+G+B), in linear light, at or above which a state counts as saturated red. */
  redRatio?: number;
  /** u'v' distance between states for a red transition. */
  redChromaStep?: number;
}

export interface WindowReport {
  startSeconds: number;
  transitions: number;
  flashes: number;
}

export interface FlashResult {
  /** Whole-frame transitions over the area limit. */
  transitions: number;
  worst: WindowReport;
  /** Largest screen fraction whose own pixels exceeded the flash limit within one window. */
  worstArea: number;
  passes: boolean;
}

export interface FlashReport {
  frames: number;
  seconds: number;
  general: FlashResult;
  red: FlashResult;
  passes: boolean;
}

interface Event {
  t: number;
  dir: 1 | -1;
}

const DEFAULTS = {
  fps: 60,
  areaFraction: REFERENCE_AREA_FRACTION,
  maxFlashesPerSecond: 3,
  windowSeconds: 1,
  luminanceStep: 0.1,
  darkerBelow: 0.8,
  redRatio: 0.8,
  redChromaStep: 0.2,
};

const MAX_DIMENSION = 16384;
const LUT = new Float32Array(256).map((_, i) => relativeLuminance({ r: i / 255, g: i / 255, b: i / 255 }));

/** Linear light for 8-bit values, used for chromaticity. */
function lin(i: number): number {
  return LUT[i] as number;
}

export class FlashAnalyzer {
  private readonly o: typeof DEFAULTS;
  private width = 0;
  private height = 0;
  private ext = new Float32Array(0);
  private dir = new Int8Array(0);
  private refU = new Float32Array(0);
  private refV = new Float32Array(0);
  private refRed = new Uint8Array(0);
  private frames = 0;
  private lastT = 0;
  private readonly general: Event[] = [];
  private readonly red: Event[] = [];
  private generalPixels = new PixelHistory(0, 1);
  private redPixels = new PixelHistory(0, 1);

  constructor(options: FlashOptions = {}) {
    this.o = { ...DEFAULTS, ...options };
    const { fps, areaFraction, maxFlashesPerSecond, windowSeconds, luminanceStep } = this.o;
    if (!(fps > 0) || !(areaFraction > 0 && areaFraction <= 1) || !(maxFlashesPerSecond >= 0) || !(windowSeconds > 0) || !(luminanceStep > 0)) {
      throw new RangeError("invalid flash options");
    }
  }

  /** Adds one frame. Timestamps must increase; without one, frame index / fps is used. */
  push(frame: FrameRgb, timeSeconds?: number): void {
    const { width, height, data, channels } = frame;
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > MAX_DIMENSION || height > MAX_DIMENSION) {
      throw new RangeError("frame dimensions out of range");
    }
    if (data.length !== width * height * channels) throw new RangeError("frame data length does not match dimensions");
    const t = timeSeconds ?? this.frames / this.o.fps;
    if (!Number.isFinite(t) || (this.frames > 0 && t <= this.lastT)) throw new RangeError("timestamps must be finite and strictly increasing");
    const n = width * height;
    if (this.frames === 0) {
      this.width = width;
      this.height = height;
      this.ext = new Float32Array(n);
      this.dir = new Int8Array(n);
      this.refU = new Float32Array(n);
      this.refV = new Float32Array(n);
      this.refRed = new Uint8Array(n);
      const depth = Math.floor(2 * this.o.maxFlashesPerSecond) + 1;
      this.generalPixels = new PixelHistory(n, depth);
      this.redPixels = new PixelHistory(n, depth);
    } else if (width !== this.width || height !== this.height) {
      throw new RangeError("frame size changed during analysis");
    }
    const { luminanceStep: step, darkerBelow, redRatio, redChromaStep } = this.o;
    let up = 0;
    let down = 0;
    let redUp = 0;
    let redDown = 0;
    for (let p = 0, i = 0; p < n; p++, i += channels) {
      const r8 = data[i] as number;
      const g8 = data[i + 1] as number;
      const b8 = data[i + 2] as number;
      const rl = lin(r8);
      const gl = lin(g8);
      const bl = lin(b8);
      const lum = 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
      // Chromaticity u'v' from linear sRGB, for the red test.
      const X = 0.4124564 * rl + 0.3575761 * gl + 0.1804375 * bl;
      const Y = lum;
      const Z = 0.0193339 * rl + 0.119192 * gl + 0.9503041 * bl;
      const den = X + 15 * Y + 3 * Z;
      const u = den > 1e-9 ? (4 * X) / den : 0.1978;
      const v = den > 1e-9 ? (9 * Y) / den : 0.4683;
      const sum = rl + gl + bl;
      const isRed = sum > 0 && rl / sum >= redRatio ? 1 : 0;
      if (this.frames === 0) {
        this.ext[p] = lum;
        this.refU[p] = u;
        this.refV[p] = v;
        this.refRed[p] = isRed;
        continue;
      }
      // General flash: peak and valley tracking with a hysteresis of one luminance step.
      const e = this.ext[p] as number;
      const d = this.dir[p] as number;
      if (d === 0) {
        if (lum - e >= step) {
          if (e < darkerBelow) {
            up++;
            this.generalPixels.add(p, t);
          }
          this.dir[p] = 1;
          this.ext[p] = lum;
        } else if (e - lum >= step) {
          if (lum < darkerBelow) {
            down++;
            this.generalPixels.add(p, t);
          }
          this.dir[p] = -1;
          this.ext[p] = lum;
        }
      } else if (d === 1) {
        if (lum > e) this.ext[p] = lum;
        else if (e - lum >= step) {
          if (lum < darkerBelow) {
            down++;
            this.generalPixels.add(p, t);
          }
          this.dir[p] = -1;
          this.ext[p] = lum;
        }
      } else if (lum < e) this.ext[p] = lum;
      else if (lum - e >= step) {
        if (e < darkerBelow) {
            up++;
            this.generalPixels.add(p, t);
          }
        this.dir[p] = 1;
        this.ext[p] = lum;
      }
      // Red flash: a change of at least redChromaStep in u'v' where one of the two states is saturated red.
      const wasRed = this.refRed[p] as number;
      if ((isRed === 1 || wasRed === 1) && isRed !== wasRed) {
        const dist = Math.hypot(u - (this.refU[p] as number), v - (this.refV[p] as number));
        if (dist > redChromaStep) {
          if (isRed === 1) redUp++;
          else redDown++;
          this.redPixels.add(p, t);
          this.refU[p] = u;
          this.refV[p] = v;
          this.refRed[p] = isRed;
        }
      } else if (isRed === wasRed) {
        // Same side of the red test: follow the colour so slow drifts do not accumulate into a false transition.
        this.refU[p] = u;
        this.refV[p] = v;
      }
    }
    if (this.frames > 0) {
      const need = Math.max(1, Math.ceil(this.o.areaFraction * n));
      record(this.general, t, up, down, need);
      record(this.red, t, redUp, redDown, need);
      this.generalPixels.measure(t - this.o.windowSeconds);
      this.redPixels.measure(t - this.o.windowSeconds);
    }
    this.frames++;
    this.lastT = t;
  }

  report(): FlashReport {
    const { maxFlashesPerSecond, windowSeconds, areaFraction } = this.o;
    const n = Math.max(1, this.width * this.height);
    const result = (events: readonly Event[], pixels: PixelHistory): FlashResult => {
      const worst = worstWindow(events, windowSeconds);
      // Conservative reading of "a pair of opposing changes": more than 2 * max transitions in a window fails.
      const passes = worst.transitions <= 2 * maxFlashesPerSecond && pixels.worst < Math.max(1, Math.ceil(areaFraction * n));
      return { transitions: events.length, worst, worstArea: pixels.worst / n, passes };
    };
    const general = result(this.general, this.generalPixels);
    const red = result(this.red, this.redPixels);
    return { frames: this.frames, seconds: this.frames > 0 ? this.lastT : 0, general, red, passes: general.passes && red.passes };
  }
}

/** The last few transition times of every pixel, to find the area that flashes too often whatever the rest of the frame does. */
class PixelHistory {
  worst = 0;
  private readonly times: Float32Array;
  private readonly next: Uint16Array;
  private readonly depth: number;

  constructor(pixels: number, depth: number) {
    this.depth = depth;
    this.times = new Float32Array(pixels * depth).fill(-Infinity);
    this.next = new Uint16Array(pixels);
  }

  add(pixel: number, t: number): void {
    const slot = this.next[pixel] as number;
    this.times[pixel * this.depth + slot] = t;
    this.next[pixel] = (slot + 1) % this.depth;
  }

  /** Counts pixels whose oldest remembered transition is newer than `since`, so all of them fall inside one window. The millisecond covers 32-bit time rounding. */
  measure(since: number): void {
    let count = 0;
    for (let p = 0; p < this.next.length; p++) if ((this.times[p * this.depth + (this.next[p] as number)] as number) > since + 1e-3) count++;
    if (count > this.worst) this.worst = count;
  }
}

function record(list: Event[], t: number, up: number, down: number, need: number): void {
  const last = list[list.length - 1];
  let dir: 1 | -1 | 0 = 0;
  // Regions in antiphase brighten and darken in the same frame. Each such frame is a new transition.
  if (up >= need && down >= need) dir = last?.dir === 1 ? -1 : 1;
  else if (up >= need) dir = 1;
  else if (down >= need) dir = -1;
  if (dir === 0) return;
  if (last && last.dir === dir) return; // Same direction again: still the same transition.
  list.push({ t, dir });
}

function worstWindow(events: readonly Event[], windowSeconds: number): WindowReport {
  let worst: WindowReport = { startSeconds: 0, transitions: 0, flashes: 0 };
  let end = 0;
  for (let i = 0; i < events.length; i++) {
    const start = (events[i] as Event).t;
    if (end < i) end = i;
    while (end < events.length && (events[end] as Event).t < start + windowSeconds - 1e-9) end++;
    const count = end - i;
    if (count > worst.transitions) worst = { startSeconds: start, transitions: count, flashes: Math.floor(count / 2) };
  }
  return worst;
}

/**
 * Runtime guard for scripted flashes such as lightning or muzzle strobes. Given the times at which a full
 * flash is requested, returns the ones to play so no window of windowSeconds holds more than maxFlashes.
 */
export function limitFlashTimes(times: readonly number[], maxFlashes = 3, windowSeconds = 1): { kept: number[]; dropped: number[] } {
  if (!(maxFlashes >= 0) || !(windowSeconds > 0)) throw new RangeError("invalid limits");
  const sorted = [...times].sort((a, b) => a - b);
  if (sorted.some((t) => !Number.isFinite(t))) throw new RangeError("times must be finite");
  const kept: number[] = [];
  const dropped: number[] = [];
  for (const t of sorted) {
    const inWindow = kept.filter((k) => t - k < windowSeconds).length;
    (inWindow < maxFlashes ? kept : dropped).push(t);
  }
  return { kept, dropped };
}
