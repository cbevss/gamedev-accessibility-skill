// Target: Node 24+ (runs TypeScript directly by type stripping). Status: tested (tests/audit.test.ts).
// Usage: node scripts/a11y-audit.ts --help
// Standard library only. Exit codes: 0 no findings, 1 findings, 2 usage or input error.
// A clean run is a screening result, not certification of accessibility.

import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { closeSync, openSync, readFileSync, readSync, statSync } from "node:fs";
import { checkContrast, parseHex, type ContrastUse } from "../examples/core/contrast.ts";
import { paletteReport } from "../examples/core/colorvision.ts";
import { FlashAnalyzer, REFERENCE_AREA_FRACTION } from "../examples/core/flash.ts";
import { DEFAULT_STYLE, checkCues, parseSrt } from "../examples/core/subtitles.ts";
import { checkBindings, type Binding, type Rules } from "../examples/core/bindings.ts";

const HELP = `a11y-audit: screening checks for game accessibility data. Not a certification.

  contrast <fg> <bg> [--use text|large-text|ui-component]   WCAG contrast ratio
  palette <name=#hex>... [--min DELTA_E]                    palette distance, normal and simulated colour vision
  captions <file.srt> [--max-units N] [--max-lines N] [--max-cps N]
  flash <file.rgb> --width W --height H --fps F [--channels 3|4] [--area FRACTION]
        raw interleaved 8-bit frames, e.g. ffmpeg -i in.mp4 -f rawvideo -pix_fmt rgb24 out.rgb
  bindings <bindings.json> [--rules rules.json]             binding conflicts

Exit codes: 0 no findings, 1 findings, 2 usage or input error.
`;

class UsageError extends Error {}

function opts(args: string[]): { pos: string[]; flags: Map<string, string> } {
  const pos: string[] = [];
  const flags = new Map<string, string>();
  for (let i = 0; i < args.length; i++) {
    const a = args[i] as string;
    if (a.startsWith("--")) {
      const v = args[i + 1];
      if (v === undefined || v.startsWith("--")) throw new UsageError(`${a} needs a value`);
      flags.set(a.slice(2), v);
      i++;
    } else pos.push(a);
  }
  return { pos, flags };
}

function num(flags: Map<string, string>, name: string, fallback?: number): number {
  const raw = flags.get(name);
  if (raw === undefined) {
    if (fallback === undefined) throw new UsageError(`--${name} is required`);
    return fallback;
  }
  const v = Number(raw);
  if (!Number.isFinite(v) || v <= 0) throw new UsageError(`--${name} must be a positive number`);
  return v;
}

function readJson(path: string): unknown {
  if (statSync(path).size > 4_000_000) throw new UsageError(`${path} is too large`);
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new UsageError(`${path} is not valid JSON`);
  }
}

function colour(text: string) {
  try {
    return parseHex(text);
  } catch (e) {
    throw new UsageError((e as Error).message);
  }
}

export function run(argv: string[], out: (line: string) => void): number {
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === "--help" || cmd === "-h") {
    out(HELP);
    return cmd ? 0 : 2;
  }
  try {
    const { pos, flags } = opts(rest);
    switch (cmd) {
      case "contrast": {
        if (pos.length !== 2) throw new UsageError("contrast needs a foreground and a background");
        const use = (flags.get("use") ?? "text") as ContrastUse;
        if (!["text", "large-text", "ui-component"].includes(use)) throw new UsageError("--use must be text, large-text or ui-component");
        const r = checkContrast(colour(pos[0] as string), colour(pos[1] as string), use);
        out(`${r.ratio.toFixed(2)}:1, needs ${r.required}:1 for ${use}: ${r.passes ? "pass" : "FAIL"}`);
        return r.passes ? 0 : 1;
      }
      case "palette": {
        if (pos.length < 2) throw new UsageError("palette needs at least two name=#hex entries");
        const colours = pos.map((p) => {
          const [name, hex] = p.split("=");
          if (!name || !hex) throw new UsageError(`expected name=#hex, got ${JSON.stringify(p.slice(0, 30))}`);
          return { name, colour: colour(hex) };
        });
        const issues = paletteReport(colours, num(flags, "min", 10));
        for (const i of issues) out(`${i.a} / ${i.b}: delta E ${i.deltaE.toFixed(1)} in ${i.view} view`);
        out(issues.length ? `${issues.length} pair(s) too close` : "no pairs below the threshold");
        return issues.length ? 1 : 0;
      }
      case "captions": {
        if (pos.length !== 1) throw new UsageError("captions needs one .srt file");
        const style = { ...DEFAULT_STYLE, maxUnitsPerLine: num(flags, "max-units", DEFAULT_STYLE.maxUnitsPerLine), maxLines: num(flags, "max-lines", DEFAULT_STYLE.maxLines), maxCps: num(flags, "max-cps", DEFAULT_STYLE.maxCps) };
        const { cues, errors } = parseSrt(readFileSync(pos[0] as string, "utf8"));
        const issues = checkCues(cues, style);
        for (const e of errors) out(`parse: ${e}`);
        for (const i of issues) out(`cue ${i.id}: ${i.rule}: ${i.detail}`);
        out(`${cues.length} cue(s), ${errors.length + issues.length} finding(s)`);
        return errors.length + issues.length ? 1 : 0;
      }
      case "flash": {
        if (pos.length !== 1) throw new UsageError("flash needs one raw frame file");
        const width = num(flags, "width");
        const height = num(flags, "height");
        const fps = num(flags, "fps");
        const channels = num(flags, "channels", 3);
        if (channels !== 3 && channels !== 4) throw new UsageError("--channels must be 3 or 4");
        if (!Number.isInteger(width) || !Number.isInteger(height) || width > 2048 || height > 2048) throw new UsageError("width and height must be integers up to 2048; downscale first");
        const frameBytes = width * height * channels;
        const analyzer = new FlashAnalyzer({ fps, areaFraction: num(flags, "area", REFERENCE_AREA_FRACTION) });
        const fd = openSync(pos[0] as string, "r");
        try {
          const buf = new Uint8Array(frameBytes);
          for (;;) {
            let got = 0;
            while (got < frameBytes) {
              const n = readSync(fd, buf, got, frameBytes - got, null);
              if (n === 0) break;
              got += n;
            }
            if (got === 0) break;
            if (got < frameBytes) throw new UsageError("file ends with a partial frame; check width, height and channels");
            analyzer.push({ width, height, data: buf, channels });
          }
        } finally {
          closeSync(fd);
        }
        const r = analyzer.report();
        out(`${r.frames} frames, ${r.seconds.toFixed(2)} s`);
        out(`general: worst window ${r.general.worst.transitions} transitions (${r.general.worst.flashes} flashes) from ${r.general.worst.startSeconds.toFixed(2)} s: ${r.general.passes ? "pass" : "FAIL"}`);
        out(`red: worst window ${r.red.worst.transitions} transitions from ${r.red.worst.startSeconds.toFixed(2)} s: ${r.red.passes ? "pass" : "FAIL"}`);
        out(`largest area over the flash limit: general ${(100 * r.general.worstArea).toFixed(1)}%, red ${(100 * r.red.worstArea).toFixed(1)}% of the screen`);
        out("screening result only; not a certification");
        return r.passes ? 0 : 1;
      }
      case "bindings": {
        if (pos.length !== 1) throw new UsageError("bindings needs one JSON file");
        const data = readJson(pos[0] as string);
        if (!Array.isArray(data)) throw new UsageError("bindings file must be a JSON array");
        const rulesPath = flags.get("rules");
        const rules = rulesPath ? (readJson(rulesPath) as Rules) : {};
        for (const b of data) {
          const x = b as Binding;
          if (typeof x?.action !== "string" || typeof x?.context !== "string" || !Array.isArray(x?.inputs)) throw new UsageError("each binding needs action, context and inputs");
        }
        const issues = checkBindings(data as Binding[], rules);
        for (const i of issues) out(`${i.severity}: ${i.kind}: ${i.detail}`);
        out(issues.length ? `${issues.length} finding(s)` : "no findings");
        return issues.some((i) => i.severity === "error") ? 1 : 0;
      }
      default:
        throw new UsageError(`unknown command ${JSON.stringify(cmd.slice(0, 20))}`);
    }
  } catch (e) {
    if (e instanceof UsageError || (e as NodeJS.ErrnoException).code === "ENOENT") {
      out(`error: ${(e as Error).message}`);
      return 2;
    }
    throw e;
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) process.exit(run(process.argv.slice(2), (l) => console.log(l)));
