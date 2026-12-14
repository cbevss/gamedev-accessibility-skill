// Target: engine-neutral TypeScript, Node 24+ (uses Intl.Segmenter). Status: tested (tests/core.test.ts).
// Integrate: run breakLines/retime/checkCues in the content pipeline or at load time; render activeCues() each frame
// from the audio clock, not from frame counts. Numeric defaults are illustrative conventions (they resemble common
// broadcast and streaming style guides), not engine rules; configure per language and per platform requirement.

export interface Cue {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
  speaker?: string;
  /** "sound" cues are captions for non-speech audio, such as [door slams]. */
  kind?: "speech" | "sound";
}

export interface CueStyle {
  /** Width budget per line in display units: Latin characters count 1, wide East Asian characters count 2. */
  maxUnitsPerLine: number;
  maxLines: number;
  /** Reading speed ceiling in characters (graphemes, spaces included) per second. */
  maxCps: number;
  minDurationMs: number;
  /** Smallest gap between consecutive cues that keeps them visibly separate. */
  minGapMs: number;
}

export const DEFAULT_STYLE: CueStyle = { maxUnitsPerLine: 42, maxLines: 2, maxCps: 20, minDurationMs: 833, minGapMs: 80 };

const WIDE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\uFF00-\uFF60\uFFE0-\uFFE6\u3000-\u303F]/u;
const NO_LINE_START = new Set([..."，。、．！？：；）」』】》〉,.!?:;)]}%…”’»"]);
const NO_LINE_END = new Set([..."（「『【《〈([{“‘«"]);

const graphemes = (s: string, locale?: string): string[] => [...new Intl.Segmenter(locale, { granularity: "grapheme" }).segment(s)].map((x) => x.segment);

export function displayWidth(text: string): number {
  let w = 0;
  for (const ch of text) w += WIDE.test(ch) ? 2 : 1;
  return w;
}

interface Token {
  text: string;
  /** True when a space follows this token in the source. */
  space: boolean;
}

function tokenise(text: string, locale: string | undefined, maxUnits: number): Token[] {
  const tokens: Token[] = [];
  const seg = new Intl.Segmenter(locale, { granularity: "word" });
  let pendingOpen = "";
  for (const part of seg.segment(text.replace(/\s+/g, " ").trim())) {
    if (part.segment === " ") {
      const last = tokens[tokens.length - 1];
      if (last) last.space = true;
      continue;
    }
    let s = pendingOpen + part.segment;
    pendingOpen = "";
    const last = tokens[tokens.length - 1];
    const first = [...s][0] as string;
    if (last && !last.space && NO_LINE_START.has(first)) {
      last.text += s;
      continue;
    }
    if ([...s].every((c) => NO_LINE_END.has(c))) {
      pendingOpen = s;
      continue;
    }
    // Split anything wider than a line so a long word or URL cannot overflow.
    while (displayWidth(s) > maxUnits) {
      let cut = 0;
      let w = 0;
      for (const ch of s) {
        const cw = WIDE.test(ch) ? 2 : 1;
        if (w + cw > maxUnits) break;
        w += cw;
        cut += ch.length;
      }
      if (cut === 0) cut = [...s][0]!.length;
      tokens.push({ text: s.slice(0, cut), space: false });
      s = s.slice(cut);
    }
    tokens.push({ text: s, space: false });
  }
  if (pendingOpen) tokens.push({ text: pendingOpen, space: false });
  return tokens;
}

/**
 * Breaks text into the fewest lines of at most maxUnits width, then chooses the breaks that make the lines
 * most even. Never breaks inside a word, before closing punctuation or after opening punctuation.
 * Returns null when more than maxLines would be needed; split the cue first with splitCue().
 */
export function breakLines(text: string, maxUnits: number, maxLines: number, locale?: string): string[] | null {
  if (!(maxUnits >= 2) || !(maxLines >= 1)) throw new RangeError("invalid line limits");
  const tokens = tokenise(text, locale, maxUnits);
  const n = tokens.length;
  if (n === 0) return [];
  const w = tokens.map((t) => displayWidth(t.text));
  const width = (i: number, j: number): number => {
    let s = 0;
    for (let k = i; k < j; k++) s += (w[k] as number) + (k < j - 1 && (tokens[k] as Token).space ? 1 : 0);
    return s;
  };
  const join = (i: number, j: number): string => tokens.slice(i, j).map((t, k, a) => t.text + (k < a.length - 1 && t.space ? " " : "")).join("");
  // Fewest lines by greedy fill.
  let lines = 1;
  let start = 0;
  for (let j = 1; j <= n; j++) {
    if (width(start, j) > maxUnits) {
      lines++;
      start = j - 1;
    }
  }
  if (lines > maxLines) return null;
  // Minimise the sum of squared slack over exactly `lines` lines.
  const INF = Number.POSITIVE_INFINITY;
  const best: number[][] = Array.from({ length: lines + 1 }, () => new Array<number>(n + 1).fill(INF));
  const from: number[][] = Array.from({ length: lines + 1 }, () => new Array<number>(n + 1).fill(0));
  best[0]![0] = 0;
  for (let k = 1; k <= lines; k++) {
    for (let j = 1; j <= n; j++) {
      for (let i = j - 1; i >= k - 1; i--) {
        const ww = width(i, j);
        if (ww > maxUnits) break;
        const prev = best[k - 1]![i] as number;
        if (prev === INF) continue;
        const cost = prev + (maxUnits - ww) ** 2;
        if (cost < (best[k]![j] as number)) {
          best[k]![j] = cost;
          from[k]![j] = i;
        }
      }
    }
  }
  if (best[lines]![n] === INF) return null;
  const out: string[] = [];
  for (let k = lines, j = n; k >= 1; k--) {
    const i = from[k]![j] as number;
    out.unshift(join(i, j));
    j = i;
  }
  return out;
}

/** Splits a cue that cannot fit maxLines into consecutive cues, sharing the time by text length. Prefers ends of sentences. */
export function splitCue(cue: Cue, style: CueStyle, locale?: string): Cue[] {
  if (cue.endMs <= cue.startMs) throw new RangeError(`cue ${cue.id}: end must be after start`);
  if (breakLines(cue.text, style.maxUnitsPerLine, style.maxLines, locale)) return [cue];
  const sentences = cue.text.match(/[^.!?。！？]+[.!?。！？]*\s*/gu)?.map((s) => s.trim()).filter(Boolean) ?? [cue.text];
  const pieces: string[] = [];
  let current = "";
  const push = (): void => {
    if (current) pieces.push(current);
    current = "";
  };
  for (const s of sentences) {
    const candidate = current ? `${current} ${s}` : s;
    if (breakLines(candidate, style.maxUnitsPerLine, style.maxLines, locale)) {
      current = candidate;
      continue;
    }
    push();
    if (breakLines(s, style.maxUnitsPerLine, style.maxLines, locale)) {
      current = s;
      continue;
    }
    // A single sentence that is too long: split on words by capacity.
    let chunk = "";
    for (const word of s.split(" ")) {
      const next = chunk ? `${chunk} ${word}` : word;
      if (breakLines(next, style.maxUnitsPerLine, style.maxLines, locale)) chunk = next;
      else {
        if (chunk) pieces.push(chunk);
        chunk = word;
      }
    }
    current = chunk;
  }
  push();
  const total = pieces.reduce((a, p) => a + graphemes(p, locale).length, 0);
  const span = cue.endMs - cue.startMs;
  let t = cue.startMs;
  return pieces.map((p, i) => {
    const end = i === pieces.length - 1 ? cue.endMs : t + Math.round((span * graphemes(p, locale).length) / total);
    const piece: Cue = { ...cue, id: `${cue.id}.${i + 1}`, text: p, startMs: t, endMs: end };
    t = end;
    return piece;
  });
}

/**
 * Extends cue ends so each cue lasts at least minDurationMs and respects maxCps, borrowing only the silence before
 * the next cue (keeping minGapMs). Never moves a start time and never shortens a cue. Cues must be sorted.
 */
export function retime(cues: readonly Cue[], style: CueStyle, locale?: string): Cue[] {
  return cues.map((c, i) => {
    const chars = graphemes(c.text.replace(/\n/g, ""), locale).length;
    const need = Math.max(style.minDurationMs, Math.ceil((chars / style.maxCps) * 1000));
    const next = cues[i + 1];
    const ceiling = next ? next.startMs - style.minGapMs : Number.POSITIVE_INFINITY;
    const end = Math.max(c.endMs, Math.min(c.startMs + need, ceiling));
    return { ...c, endMs: end };
  });
}

export interface CueIssue {
  id: string;
  rule: "empty" | "order" | "overlap" | "gap" | "duration" | "speed" | "lines" | "width";
  detail: string;
}

export function checkCues(cues: readonly Cue[], style: CueStyle = DEFAULT_STYLE, locale?: string): CueIssue[] {
  const issues: CueIssue[] = [];
  cues.forEach((c, i) => {
    const add = (rule: CueIssue["rule"], detail: string): void => void issues.push({ id: c.id, rule, detail });
    if (c.text.trim() === "") add("empty", "no text");
    if (!(c.endMs > c.startMs)) {
      add("order", "end is not after start");
      return;
    }
    const dur = c.endMs - c.startMs;
    if (dur < style.minDurationMs) add("duration", `${dur} ms is below ${style.minDurationMs} ms`);
    const chars = graphemes(c.text.replace(/\n/g, ""), locale).length;
    const cps = chars / (dur / 1000);
    if (cps > style.maxCps) add("speed", `${cps.toFixed(1)} characters per second exceeds ${style.maxCps}`);
    const lines = c.text.split("\n");
    if (lines.length > style.maxLines) add("lines", `${lines.length} lines`);
    for (const l of lines) if (displayWidth(l) > style.maxUnitsPerLine) add("width", `line is ${displayWidth(l)} units`);
    const next = cues[i + 1];
    if (next) {
      if (next.startMs < c.endMs) add("overlap", `overlaps ${next.id}`);
      else if (next.startMs - c.endMs < style.minGapMs && next.startMs !== c.endMs) add("gap", `gap to ${next.id} is ${next.startMs - c.endMs} ms`);
    }
  });
  return issues;
}

/** Cues visible at timeMs, for a list sorted by start. Binary search on start, then a short backward scan for overlaps. */
export function activeCues(cues: readonly Cue[], timeMs: number): Cue[] {
  let lo = 0;
  let hi = cues.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((cues[mid] as Cue).startMs <= timeMs) lo = mid + 1;
    else hi = mid;
  }
  const out: Cue[] = [];
  for (let i = lo - 1; i >= 0 && i >= lo - 16; i--) {
    const c = cues[i] as Cue;
    if (timeMs < c.endMs) out.unshift(c);
  }
  return out;
}

const MAX_SRT_BYTES = 4_000_000;
const SRT_TIME = /^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/;

function srtMs(s: string): number | null {
  const m = SRT_TIME.exec(s.trim());
  if (!m) return null;
  const [, h, mi, se, ms] = m;
  if (Number(mi) > 59 || Number(se) > 59) return null;
  return ((Number(h) * 60 + Number(mi)) * 60 + Number(se)) * 1000 + Number((ms as string).padEnd(3, "0"));
}

/** Tolerant SRT reader. Bad blocks are reported in errors and skipped; it never throws on content. */
export function parseSrt(source: string): { cues: Cue[]; errors: string[] } {
  const errors: string[] = [];
  const cues: Cue[] = [];
  if (source.length > MAX_SRT_BYTES) return { cues, errors: ["input too large"] };
  const blocks = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split("\n").filter((l, i, a) => !(l === "" && (i === 0 || i === a.length - 1)));
    if (lines.length === 0) continue;
    const timeIdx = lines.findIndex((l) => l.includes("-->"));
    if (timeIdx < 0) {
      errors.push(`no timing line in block starting ${JSON.stringify(lines[0]?.slice(0, 30))}`);
      continue;
    }
    const [a, b] = (lines[timeIdx] as string).split("-->");
    const start = srtMs(a ?? "");
    const end = srtMs((b ?? "").trim().split(/\s+/)[0] ?? "");
    if (start === null || end === null) {
      errors.push(`bad timestamp: ${JSON.stringify((lines[timeIdx] as string).slice(0, 40))}`);
      continue;
    }
    cues.push({ id: lines.slice(0, timeIdx).join("") || String(cues.length + 1), startMs: start, endMs: end, text: lines.slice(timeIdx + 1).join("\n") });
  }
  return { cues, errors };
}
