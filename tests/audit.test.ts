import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { run } from "../scripts/a11y-audit.ts";

function call(...args: string[]): { code: number; text: string } {
  const lines: string[] = [];
  const code = run(args, (l) => lines.push(l));
  return { code, text: lines.join("\n") };
}

test("audit: contrast and palette commands", () => {
  assert.equal(call("contrast", "#000", "#fff").code, 0);
  assert.equal(call("contrast", "#777", "#fff").code, 1);
  assert.equal(call("contrast", "#777", "#fff", "--use", "large-text").code, 0);
  assert.equal(call("contrast", "#zzz", "#fff").code, 2);
  assert.equal(call("contrast", "#000").code, 2);
  assert.equal(call("palette", "enemy=#e03c31", "ally=#3cb043", "--min", "15").code, 1);
  assert.equal(call("palette", "a=#0072B2", "b=#E69F00").code, 0);
  assert.equal(call("palette", "broken", "a=#fff").code, 2);
  assert.equal(call("nonsense").code, 2);
  assert.equal(call("--help").code, 0);
  assert.equal(call().code, 2);
});

test("audit: files, frames and hostile input", () => {
  const dir = mkdtempSync(join(tmpdir(), "a11y-"));
  try {
    writeFileSync(join(dir, "ok.srt"), "1\n00:00:01,000 --> 00:00:03,000\nHello there.\n");
    writeFileSync(join(dir, "bad.srt"), "1\n00:00:01,000 --> 00:00:01,200\nThis is much too fast to read at all.\n\ngarbage\n");
    assert.equal(call("captions", join(dir, "ok.srt")).code, 0);
    const bad = call("captions", join(dir, "bad.srt"));
    assert.equal(bad.code, 1);
    assert.match(bad.text, /speed/);
    assert.equal(call("captions", join(dir, "missing.srt")).code, 2);

    // 2 seconds at 10 fps, 8x8 pixels: alternate white and black every frame (5 Hz flashes).
    const frames = Buffer.alloc(8 * 8 * 3 * 20);
    for (let f = 0; f < 20; f++) if (f % 2 === 0) frames.fill(255, f * 192, (f + 1) * 192);
    writeFileSync(join(dir, "strobe.rgb"), frames);
    const r = call("flash", join(dir, "strobe.rgb"), "--width", "8", "--height", "8", "--fps", "10");
    assert.equal(r.code, 1, r.text);
    writeFileSync(join(dir, "partial.rgb"), frames.subarray(0, 200));
    assert.equal(call("flash", join(dir, "partial.rgb"), "--width", "8", "--height", "8", "--fps", "10").code, 2);
    assert.equal(call("flash", join(dir, "strobe.rgb"), "--width", "99999", "--height", "8", "--fps", "10").code, 2);
    assert.equal(call("flash", join(dir, "strobe.rgb"), "--width", "8", "--height", "8").code, 2);

    writeFileSync(join(dir, "b.json"), JSON.stringify([{ action: "jump", context: "g", inputs: ["k:Space"] }, { action: "vault", context: "g", inputs: ["k:Space"] }]));
    assert.equal(call("bindings", join(dir, "b.json")).code, 1);
    writeFileSync(join(dir, "notjson.json"), "{oops");
    assert.equal(call("bindings", join(dir, "notjson.json")).code, 2);
    writeFileSync(join(dir, "shape.json"), JSON.stringify([{ action: 1 }]));
    assert.equal(call("bindings", join(dir, "shape.json")).code, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
