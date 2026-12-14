import assert from "node:assert/strict";
import { test } from "node:test";
import { checkContrast, contrastRatio, isLargeText, over, parseHex, relativeLuminance, worstCaseContrast } from "../examples/core/contrast.ts";
import { deltaE2000, paletteReport, simulate, toLab } from "../examples/core/colorvision.ts";
import { FlashAnalyzer, REFERENCE_AREA_FRACTION, areaFractionFromGeometry, limitFlashTimes, type FrameRgb } from "../examples/core/flash.ts";
import { activeCues, breakLines, checkCues, displayWidth, parseSrt, retime, splitCue, DEFAULT_STYLE, type Cue } from "../examples/core/subtitles.ts";
import { checkBindings, rebind, type Binding } from "../examples/core/bindings.ts";
import { fitsAfterScale, pixelsForVisualAngle, scaledFontPx } from "../examples/core/textscale.ts";

const white = parseHex("#fff");
const black = parseHex("#000");

test("contrast: extremes and known pairs", () => {
  assert.equal(relativeLuminance(white), 1);
  assert.equal(relativeLuminance(black), 0);
  assert.ok(Math.abs(contrastRatio(white, black) - 21) < 1e-9);
  const g76 = checkContrast(parseHex("#767676"), white, "text");
  assert.ok(g76.passes, `ratio ${g76.ratio}`);
  const g77 = checkContrast(parseHex("#777777"), white, "text");
  assert.ok(!g77.passes && g77.ratio > 4.4 && g77.ratio < 4.5, `ratio ${g77.ratio}`);
  assert.ok(checkContrast(parseHex("#777777"), white, "large-text").passes);
  assert.equal(contrastRatio(white, black), contrastRatio(black, white));
});

test("contrast: input validation and helpers", () => {
  assert.throws(() => parseHex("#12"), RangeError);
  assert.throws(() => parseHex("not a colour"), RangeError);
  assert.throws(() => relativeLuminance({ r: 1.2, g: 0, b: 0 }), RangeError);
  assert.throws(() => relativeLuminance({ r: Number.NaN, g: 0, b: 0 }), RangeError);
  assert.equal(isLargeText(18, false), true);
  assert.equal(isLargeText(14, true), true);
  assert.equal(isLargeText(14, false), false);
  assert.throws(() => worstCaseContrast(white, []), RangeError);
  const half = over(white, 0.5, black);
  assert.ok(Math.abs(half.r - 0.5) < 1e-12);
  // The worst case over a light and a dark background is the weaker pair.
  const grey = parseHex("#808080");
  assert.equal(worstCaseContrast(grey, [white, black]), Math.min(contrastRatio(grey, white), contrastRatio(grey, black)));
});

test("colour difference: Sharma reference pairs", () => {
  const d = (a: [number, number, number], b: [number, number, number]) => deltaE2000({ l: a[0], a: a[1], b: a[2] }, { l: b[0], a: b[1], b: b[2] });
  assert.ok(Math.abs(d([50, 2.6772, -79.7751], [50, 0, -82.7485]) - 2.0425) < 1e-4);
  assert.ok(Math.abs(d([50, 3.1571, -77.2803], [50, 0, -82.7485]) - 2.8615) < 1e-4);
  assert.ok(Math.abs(d([50, 2.5, 0], [50, 0, -2.5]) - 4.3065) < 1e-4);
  assert.equal(d([50, 10, 10], [50, 10, 10]), 0);
  const w = toLab(white);
  assert.ok(Math.abs(w.l - 100) < 0.01 && Math.abs(w.a) < 0.02 && Math.abs(w.b) < 0.02);
});

test("simulation: greys unchanged, red and green converge for deutan and protan", () => {
  const grey = parseHex("#808080");
  for (const k of ["protan", "deutan", "tritan"] as const) {
    const s = simulate(grey, k);
    assert.ok(Math.abs(s.r - grey.r) < 0.01 && Math.abs(s.g - grey.g) < 0.01 && Math.abs(s.b - grey.b) < 0.01, k);
  }
  const red = parseHex("#e03c31");
  const green = parseHex("#3cb043");
  const normal = deltaE2000(toLab(red), toLab(green));
  for (const k of ["protan", "deutan"] as const) {
    const sim = deltaE2000(toLab(simulate(red, k)), toLab(simulate(green, k)));
    assert.ok(sim < normal / 2, `${k}: ${sim} vs ${normal}`);
  }
});

test("palette report: flags red and green, passes a designed palette", () => {
  const bad = paletteReport([{ name: "enemy", colour: parseHex("#e03c31") }, { name: "ally", colour: parseHex("#3cb043") }], 15);
  assert.ok(bad.some((i) => i.view === "deutan" || i.view === "protan"));
  // Okabe-Ito subset used for team colours: blue, vermillion-free pair.
  const ok = paletteReport([{ name: "a", colour: parseHex("#0072B2") }, { name: "b", colour: parseHex("#E69F00") }, { name: "c", colour: parseHex("#000000") }], 15);
  assert.deepEqual(ok, []);
  assert.throws(() => paletteReport([{ name: "x", colour: white }, { name: "x", colour: black }]), RangeError);
});

function frame(w: number, h: number, fill: (x: number, y: number) => [number, number, number]): FrameRgb {
  const data = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(fill(x, y), (y * w + x) * 3);
  return { width: w, height: h, data, channels: 3 };
}
const grey = (v: number) => (): [number, number, number] => [v, v, v];

function strobe(opts: { hz: number; seconds: number; fps?: number; hi?: number; lo?: number; area?: number }) {
  const { hz, seconds, fps = 60, hi = 255, lo = 0, area = 1 } = opts;
  const a = new FlashAnalyzer({ fps });
  const W = 32;
  const H = 24;
  for (let f = 0; f < seconds * fps; f++) {
    const on = Math.floor((f / fps) * hz * 2) % 2 === 0;
    a.push(frame(W, H, (x, y) => (y * W + x < W * H * area ? grey(on ? hi : lo)() : [0, 0, 0])));
  }
  return a.report();
}

test("flash: 6 Hz full-screen strobe fails, 3 Hz passes, 4 Hz fails", () => {
  const r6 = strobe({ hz: 6, seconds: 2 });
  assert.equal(r6.passes, false);
  assert.ok(r6.general.worst.transitions >= 11, String(r6.general.worst.transitions));
  assert.equal(strobe({ hz: 3, seconds: 2 }).passes, true);
  assert.equal(strobe({ hz: 4, seconds: 2 }).passes, false);
});

test("flash: small area, bright-only and low-contrast strobes do not count", () => {
  // 2 percent of the pixels is under the 2.8 percent reference area.
  assert.equal(strobe({ hz: 10, seconds: 1, area: 0.02 }).general.transitions, 0);
  assert.equal(strobe({ hz: 10, seconds: 1, hi: 255, lo: 235 }).passes, true, "darker state above 0.8");
  assert.equal(strobe({ hz: 10, seconds: 1, hi: 120, lo: 100 }).passes, true, "step below 0.1");
});

test("flash: smooth sine at 6 Hz is caught by peak and valley tracking", () => {
  const fps = 60;
  const a = new FlashAnalyzer({ fps });
  for (let f = 0; f < 120; f++) {
    const v = Math.round(255 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 6 * (f / fps))));
    a.push(frame(16, 16, grey(v)));
  }
  assert.equal(a.report().passes, false);
});

test("flash: red-green strobe at equal luminance is a red flash only", () => {
  const a = new FlashAnalyzer({ fps: 60 });
  for (let f = 0; f < 120; f++) {
    const on = Math.floor(f / 5) % 2 === 0;
    a.push(frame(16, 16, () => (on ? [255, 0, 0] : [0, 148, 0])));
  }
  const r = a.report();
  assert.equal(r.general.transitions, 0);
  assert.equal(r.red.passes, false);
});

test("flash: input validation", () => {
  const a = new FlashAnalyzer();
  assert.throws(() => a.push({ width: 4, height: 4, data: new Uint8Array(10), channels: 3 }), RangeError);
  assert.throws(() => a.push({ width: 0, height: 4, data: new Uint8Array(0), channels: 3 }), RangeError);
  assert.throws(() => a.push({ width: 100000, height: 1, data: new Uint8Array(0), channels: 3 }), RangeError);
  a.push(frame(4, 4, grey(0)), 1);
  assert.throws(() => a.push(frame(4, 4, grey(0)), 1), RangeError, "non-increasing time");
  assert.throws(() => a.push(frame(5, 4, grey(0)), 2), RangeError, "size change");
  assert.throws(() => new FlashAnalyzer({ areaFraction: 0 }), RangeError);
  assert.equal(new FlashAnalyzer().report().passes, true, "no frames");
});

test("flash: area helpers and runtime limiter", () => {
  assert.ok(Math.abs(REFERENCE_AREA_FRACTION - 0.02775) < 1e-4);
  const f = areaFractionFromGeometry(340, 270, 600);
  assert.ok(f > 0.02 && f < 0.03, String(f));
  assert.throws(() => areaFractionFromGeometry(0, 1, 1), RangeError);
  const { kept, dropped } = limitFlashTimes([0, 0.1, 0.2, 0.3, 0.4, 1.05, 1.1], 3, 1);
  assert.deepEqual(kept, [0, 0.1, 0.2, 1.05, 1.1]);
  assert.deepEqual(dropped, [0.3, 0.4]);
  assert.throws(() => limitFlashTimes([Number.NaN]), RangeError);
});

test("subtitles: line breaking balances, respects punctuation and CJK width", () => {
  const text = "I told you that we should never have come to this place at night.";
  const lines = breakLines(text, 42, 2, "en");
  assert.ok(lines && lines.length === 2 && lines.every((l) => l.length <= 42), JSON.stringify(lines));
  assert.ok(Math.abs((lines as string[])[0]!.length - (lines as string[])[1]!.length) < 14);
  assert.deepEqual(breakLines("Short line.", 42, 2, "en"), ["Short line."]);
  assert.equal(breakLines("word ".repeat(30), 42, 2, "en"), null);
  assert.equal(displayWidth("abc"), 3);
  assert.equal(displayWidth("日本語"), 6);
  const withPunct = breakLines("He said that she would arrive soon, but nobody believed him at all.", 30, 3, "en") as string[];
  assert.ok(withPunct.every((l) => !/^[,.]/.test(l)));
  const longWord = breakLines("x".repeat(100), 42, 3, "en") as string[];
  assert.ok(longWord.length === 3 && longWord.every((l) => l.length <= 42));
  const jp = breakLines("私はあなたにここに来るべきではなかったと何度も言いました。", 32, 2, "ja") as string[];
  assert.ok(jp.length >= 2 && jp.every((l) => displayWidth(l) <= 32) && !/^。/.test(jp[1]!), JSON.stringify(jp));
  assert.deepEqual(breakLines("   ", 42, 2), []);
});

test("subtitles: split, retime, check, parse, lookup", () => {
  const long: Cue = { id: "c1", startMs: 1000, endMs: 9000, text: "First sentence is here and it goes on for a while. Second sentence follows right after it, long enough too. Third one ends it." };
  const parts = splitCue(long, DEFAULT_STYLE, "en");
  assert.ok(parts.length >= 2);
  assert.equal(parts[0]!.startMs, 1000);
  assert.equal(parts.at(-1)!.endMs, 9000);
  for (let i = 1; i < parts.length; i++) assert.equal(parts[i]!.startMs, parts[i - 1]!.endMs);
  assert.throws(() => splitCue({ ...long, endMs: 1000 }, DEFAULT_STYLE), RangeError);

  const fast: Cue[] = [
    { id: "a", startMs: 0, endMs: 500, text: "This line is far too quick to read." },
    { id: "b", startMs: 1200, endMs: 3000, text: "Next." },
  ];
  assert.ok(checkCues(fast).some((i) => i.id === "a" && i.rule === "speed"));
  const fixed = retime(fast, DEFAULT_STYLE, "en");
  assert.ok(fixed[0]!.endMs > 500 && fixed[0]!.endMs <= 1200 - DEFAULT_STYLE.minGapMs);
  assert.equal(fixed[0]!.startMs, 0);
  const tight: Cue[] = [{ id: "a", startMs: 0, endMs: 500, text: "This line is far too quick to read." }, { id: "b", startMs: 700, endMs: 3000, text: "Next." }];
  assert.ok(retime(tight, DEFAULT_STYLE)[0]!.endMs <= 700 - DEFAULT_STYLE.minGapMs, "never runs into the next cue");
  assert.ok(checkCues([{ id: "o1", startMs: 0, endMs: 2000, text: "a b c" }, { id: "o2", startMs: 1500, endMs: 3000, text: "d" }]).some((i) => i.rule === "overlap"));
  assert.ok(checkCues([{ id: "e", startMs: 0, endMs: 2000, text: "" }]).some((i) => i.rule === "empty"));
  assert.ok(checkCues([{ id: "r", startMs: 5, endMs: 5, text: "x" }]).some((i) => i.rule === "order"));

  const srt = "\uFEFF1\r\n00:00:01,000 --> 00:00:03,500\r\nHello\r\nthere\r\n\r\n2\r\nbroken --> time\r\nlost\r\n\r\n3\r\n00:00:04.000 --> 00:00:05,000 X1:1\r\nBye\r\n";
  const { cues, errors } = parseSrt(srt);
  assert.equal(cues.length, 2);
  assert.equal(cues[0]!.text, "Hello\nthere");
  assert.equal(cues[0]!.endMs, 3500);
  assert.equal(errors.length, 1);
  assert.equal(parseSrt("x".repeat(5_000_000)).cues.length, 0);
  assert.equal(parseSrt("").cues.length, 0);

  const list: Cue[] = [{ id: "1", startMs: 0, endMs: 1000, text: "a" }, { id: "2", startMs: 500, endMs: 2000, text: "b" }, { id: "3", startMs: 3000, endMs: 4000, text: "c" }];
  assert.deepEqual(activeCues(list, 700).map((c) => c.id), ["1", "2"]);
  assert.deepEqual(activeCues(list, 2500), []);
  assert.deepEqual(activeCues(list, -5), []);
  assert.deepEqual(activeCues(list, 3000).map((c) => c.id), ["3"]);
});

const B = (action: string, inputs: string[], context = "gameplay", mode?: "press" | "hold" | "toggle"): Binding => ({ action, context, inputs, ...(mode ? { mode } : {}) });

test("bindings: conflicts, shared contexts, chords, reserved, required", () => {
  const base = [B("jump", ["key:Space"]), B("crouch", ["key:C"]), B("menu", ["key:Space"], "menu")];
  assert.deepEqual(checkBindings(base), [], "different contexts do not conflict");
  assert.equal(checkBindings([...base, B("vault", ["key:Space"])]).filter((i) => i.kind === "conflict").length, 1);
  const parents = { vehicle: ["gameplay"] };
  assert.equal(checkBindings([B("jump", ["key:Space"]), B("brake", ["key:Space"], "vehicle")], { parents }).filter((i) => i.kind === "conflict").length, 1);
  assert.equal(checkBindings([B("interact", ["key:E"]), B("talk", ["key:E"])], { allowShared: [["interact", "talk"]] }).length, 0);
  const shadow = checkBindings([B("sprint", ["key:Shift"]), B("dash", ["key:Shift", "key:W"])]);
  assert.ok(shadow.some((i) => i.kind === "shadowed-by-chord"));
  assert.ok(checkBindings([B("a", ["key:Escape"])], { reserved: ["key:Escape"] }).some((i) => i.kind === "reserved"));
  assert.ok(checkBindings([B("a", [])]).some((i) => i.kind === "empty-binding"));
  assert.ok(checkBindings([B("a", ["key:A"])], { required: ["a", "b"] }).some((i) => i.kind === "unbound-required" && i.actions[0] === "b"));
  const wide = checkBindings([B("combo", ["pad:LB", "pad:RB", "pad:A"])]);
  assert.ok(wide.some((i) => i.kind === "chord-too-wide"));
  assert.ok(!checkBindings([B("combo", ["pad:LB", "pad:RB", "pad:A"]), B("combo", ["pad:Y"])]).some((i) => i.kind === "chord-too-wide"));
  assert.ok(checkBindings([B("tap", ["key:F"], "gameplay", "press"), B("hold", ["key:F"], "gameplay", "hold")]).some((i) => i.kind === "hold-and-tap"));
  assert.equal(checkBindings([B("a", ["key:A", "key:B"]), B("b", ["key:B", "key:A"])]).filter((i) => i.kind === "conflict").length, 1, "order of chord inputs does not matter");
});

test("bindings: rebind clears or swaps the displaced action", () => {
  const list = [B("jump", ["key:Space"]), B("crouch", ["key:C"])];
  const cleared = rebind(list, "jump", "gameplay", ["key:C"]);
  assert.deepEqual(cleared.displaced, ["crouch"]);
  assert.deepEqual(cleared.bindings.find((b) => b.action === "crouch")!.inputs, []);
  const swapped = rebind(list, "jump", "gameplay", ["key:C"], {}, true);
  assert.deepEqual(swapped.bindings.find((b) => b.action === "crouch")!.inputs, ["key:Space"]);
  assert.deepEqual(checkBindings(swapped.bindings), []);
  assert.deepEqual(list[0]!.inputs, ["key:Space"], "input list not mutated");
  assert.throws(() => rebind(list, "fly", "gameplay", ["key:F"]), RangeError);
  assert.throws(() => rebind(list, "jump", "gameplay", []), RangeError);
});

test("text scale helpers", () => {
  const px = pixelsForVisualAngle(20, 3000, 0.5);
  assert.ok(px > 8 && px < 9.5, String(px));
  assert.equal(scaledFontPx(20, 1.5), 30);
  assert.equal(scaledFontPx(20, 5), 40, "clamped to the maximum scale");
  assert.equal(scaledFontPx(10, 0.1, { minPx: 12 }), 12);
  assert.equal(scaledFontPx(20, 1.5, { platformScale: 1.2 }), 36);
  assert.throws(() => scaledFontPx(0, 1), RangeError);
  assert.equal(fitsAfterScale(100, 160, 1.5), true);
  assert.equal(fitsAfterScale(100, 140, 1.5), false);
  assert.throws(() => pixelsForVisualAngle(-1, 1, 1), RangeError);
});

// Frames for the cases a whole-frame transition count can miss: paint(x, y, frame) returns an sRGB triple.
function analysePainted(frames: number, fps: number, paint: (x: number, y: number, f: number) => readonly [number, number, number]) {
  const analyser = new FlashAnalyzer({ fps });
  const [width, height] = [20, 10];
  for (let f = 0; f < frames; f++) {
    const data = new Uint8Array(width * height * 3);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(paint(x, y, f), (y * width + x) * 3);
    analyser.push({ width, height, data, channels: 3 });
  }
  return analyser.report();
}
const BLACK = [0, 0, 0] as const;
const WHITE = [255, 255, 255] as const;

test("flash: two halves alternating in antiphase fail", () => {
  const r = analysePainted(60, 60, (x, _y, f) => ((Math.floor(f / 3) % 2 === 0) === (x < 10) ? WHITE : BLACK));
  assert.equal(r.general.passes, false);
});

test("flash: a strobe whose rows switch on different frames fails", () => {
  // 4 of 200 pixels switch per frame, below the area limit; together they strobe the whole frame at 6 Hz.
  const r = analysePainted(120, 600, (x, y, f) => (Math.floor((f + ((y * 20 + x) >> 2)) / 50) % 2 === 0 ? WHITE : BLACK));
  const slow = analysePainted(1200, 600, (x, y, f) => (Math.floor((f + ((y * 20 + x) >> 2)) / 50) % 2 === 0 ? WHITE : BLACK));
  assert.equal(r.general.passes, true, "0.2 s holds too few flashes");
  assert.equal(slow.general.passes, false);
});

test("flash: the saturated red ratio uses linear light", () => {
  // Encoded ratio 0.68, linear ratio 0.92. Both states are within 0.1 relative luminance, so only the red test can catch it.
  const r = analysePainted(60, 60, (_x, _y, f) => (Math.floor(f / 3) % 2 === 0 ? [255, 60, 60] : [128, 128, 128]));
  assert.equal(r.general.passes, true);
  assert.equal(r.red.passes, false);
});

test("flash: three flashes in one second still pass", () => {
  const r = analysePainted(60, 60, (x, _y, f) => (f < 36 && (Math.floor(f / 6) % 2 === 1) === (x < 10) ? WHITE : BLACK));
  assert.equal(r.general.passes, true);
});
