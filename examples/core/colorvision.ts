// Target: engine-neutral TypeScript, Node 24+. Status: tested (tests/core.test.ts).
// Integrate: use paletteReport() in an editor tool or CI step on the game's team, rarity and state colours.
// Simulation: Machado, Oliveira and Fernandes (2009) matrices at severity 1.0 (dichromacy), applied in linear RGB.
// The simulation is an approximation of one model; it is a screening aid and not a substitute for player testing.

import { linearToSrgb, srgbToLinear, type Rgb } from "./contrast.ts";

export type Deficiency = "protan" | "deutan" | "tritan";
export const DEFICIENCIES: readonly Deficiency[] = ["protan", "deutan", "tritan"];

type Mat3 = readonly [number, number, number, number, number, number, number, number, number];

const MACHADO_SEVERITY_1: Record<Deficiency, Mat3> = {
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};

/** Simulates how a dichromat sees an sRGB colour. Output is clamped to the sRGB gamut. */
export function simulate(c: Rgb, kind: Deficiency): Rgb {
  const m = MACHADO_SEVERITY_1[kind];
  const r = srgbToLinear(c.r);
  const g = srgbToLinear(c.g);
  const b = srgbToLinear(c.b);
  return {
    r: linearToSrgb(m[0] * r + m[1] * g + m[2] * b),
    g: linearToSrgb(m[3] * r + m[4] * g + m[5] * b),
    b: linearToSrgb(m[6] * r + m[7] * g + m[8] * b),
  };
}

export interface Lab {
  l: number;
  a: number;
  b: number;
}

/** sRGB (D65) to CIE L*a*b* with a D65 white point. */
export function toLab(c: Rgb): Lab {
  const r = srgbToLinear(c.r);
  const g = srgbToLinear(c.g);
  const b = srgbToLinear(c.b);
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
  const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883;
  const f = (t: number): number => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return { l: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

const rad = (d: number): number => (d * Math.PI) / 180;
const deg = (r: number): number => (r * 180) / Math.PI;

/** CIEDE2000 colour difference (Sharma, Wu and Dalal formulation). About 2.3 is a just-noticeable difference. */
export function deltaE2000(p: Lab, q: Lab): number {
  const c1 = Math.hypot(p.a, p.b);
  const c2 = Math.hypot(q.a, q.b);
  const cBar7 = ((c1 + c2) / 2) ** 7;
  const g = 0.5 * (1 - Math.sqrt(cBar7 / (cBar7 + 25 ** 7)));
  const a1 = (1 + g) * p.a;
  const a2 = (1 + g) * q.a;
  const cp1 = Math.hypot(a1, p.b);
  const cp2 = Math.hypot(a2, q.b);
  const hue = (b: number, a: number): number => (b === 0 && a === 0 ? 0 : (deg(Math.atan2(b, a)) + 360) % 360);
  const h1 = hue(p.b, a1);
  const h2 = hue(q.b, a2);
  const dL = q.l - p.l;
  const dC = cp2 - cp1;
  let dh = 0;
  if (cp1 * cp2 !== 0) {
    dh = h2 - h1;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
  }
  const dH = 2 * Math.sqrt(cp1 * cp2) * Math.sin(rad(dh / 2));
  const lBar = (p.l + q.l) / 2;
  const cBar = (cp1 + cp2) / 2;
  let hBar = h1 + h2;
  if (cp1 * cp2 === 0) hBar = h1 + h2;
  else if (Math.abs(h1 - h2) <= 180) hBar = (h1 + h2) / 2;
  else hBar = (h1 + h2 + (h1 + h2 < 360 ? 360 : -360)) / 2;
  const t = 1 - 0.17 * Math.cos(rad(hBar - 30)) + 0.24 * Math.cos(rad(2 * hBar)) + 0.32 * Math.cos(rad(3 * hBar + 6)) - 0.2 * Math.cos(rad(4 * hBar - 63));
  const dTheta = 30 * Math.exp(-(((hBar - 275) / 25) ** 2));
  const rc = 2 * Math.sqrt(cBar ** 7 / (cBar ** 7 + 25 ** 7));
  const sl = 1 + (0.015 * (lBar - 50) ** 2) / Math.sqrt(20 + (lBar - 50) ** 2);
  const sc = 1 + 0.045 * cBar;
  const sh = 1 + 0.015 * cBar * t;
  const rt = -Math.sin(rad(2 * dTheta)) * rc;
  return Math.sqrt((dL / sl) ** 2 + (dC / sc) ** 2 + (dH / sh) ** 2 + rt * (dC / sc) * (dH / sh));
}

export interface NamedColour {
  name: string;
  colour: Rgb;
}

export interface PairIssue {
  a: string;
  b: string;
  view: "normal" | Deficiency;
  deltaE: number;
}

/**
 * Reports every pair of colours whose CIEDE2000 distance falls below minDeltaE in normal vision
 * or under any simulated deficiency. The default of 10 is an illustrative target for small
 * game-state markers; raise it for thin or small shapes, and rely on shape and label as well.
 */
export function paletteReport(colours: readonly NamedColour[], minDeltaE = 10): PairIssue[] {
  if (!Number.isFinite(minDeltaE) || minDeltaE < 0) throw new RangeError("minDeltaE must be non-negative");
  const names = new Set<string>();
  for (const c of colours) {
    if (names.has(c.name)) throw new RangeError(`duplicate colour name: ${c.name}`);
    names.add(c.name);
  }
  const views: ("normal" | Deficiency)[] = ["normal", ...DEFICIENCIES];
  const issues: PairIssue[] = [];
  for (const view of views) {
    const labs = colours.map((c) => toLab(view === "normal" ? c.colour : simulate(c.colour, view)));
    for (let i = 0; i < colours.length; i++) {
      for (let j = i + 1; j < colours.length; j++) {
        const d = deltaE2000(labs[i] as Lab, labs[j] as Lab);
        if (d < minDeltaE) issues.push({ a: (colours[i] as NamedColour).name, b: (colours[j] as NamedColour).name, view, deltaE: d });
      }
    }
  }
  return issues;
}
