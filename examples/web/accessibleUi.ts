// Target: browsers with ES2023 and DOM types (Three.js r187 or any canvas game). Status: type-checked only, not run in a browser.
// Integrate: create one Announcer and one SubtitleView per page, read prefs on start and on change, and keep a DOM
// mirror for any control that exists only on the canvas (see mirrorControl).
// Web accessibility is DOM based: a canvas is one opaque element to assistive technology.

import { activeCues, type Cue } from "../core/subtitles.ts";

export interface UserPrefs {
  reduceMotion: boolean;
  moreContrast: boolean;
}

/** Reads the operating system preferences exposed as CSS media features. */
export function readPrefs(win: Window): UserPrefs {
  return {
    reduceMotion: win.matchMedia("(prefers-reduced-motion: reduce)").matches,
    moreContrast: win.matchMedia("(prefers-contrast: more)").matches,
  };
}

/** Calls back when either preference changes. Returns an unsubscribe function. */
export function watchPrefs(win: Window, onChange: (p: UserPrefs) => void): () => void {
  const queries = [win.matchMedia("(prefers-reduced-motion: reduce)"), win.matchMedia("(prefers-contrast: more)")];
  const handler = (): void => onChange(readPrefs(win));
  for (const q of queries) q.addEventListener("change", handler);
  return () => {
    for (const q of queries) q.removeEventListener("change", handler);
  };
}

/** A visually hidden live region. Polite waits for the reader to finish; assertive interrupts and should be rare. */
export class Announcer {
  private readonly polite: HTMLElement;
  private readonly assertive: HTMLElement;

  constructor(doc: Document) {
    this.polite = this.region(doc, "polite");
    this.assertive = this.region(doc, "assertive");
  }

  private region(doc: Document, mode: "polite" | "assertive"): HTMLElement {
    const el = doc.createElement("div");
    el.setAttribute("aria-live", mode);
    el.setAttribute("aria-atomic", "true");
    // Off-screen but still in the accessibility tree; display:none would remove it.
    el.style.cssText = "position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden";
    doc.body.appendChild(el);
    return el;
  }

  say(text: string, mode: "polite" | "assertive" = "polite"): void {
    const el = mode === "polite" ? this.polite : this.assertive;
    // Clear first so repeating the same text is announced again.
    el.textContent = "";
    queueMicrotask(() => {
      el.textContent = text;
    });
  }
}

/** Renders the cues active at the audio clock into a caption box. Text, never pixels in the canvas, so size and colour follow settings. */
export class SubtitleView {
  private last = "";
  private readonly box: HTMLElement;
  private cues: readonly Cue[];

  constructor(box: HTMLElement, cues: readonly Cue[]) {
    this.box = box;
    this.cues = cues;
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", "Subtitles");
  }

  setCues(cues: readonly Cue[]): void {
    this.cues = cues;
  }

  setStyle(opts: { scale: number; backgroundOpacity: number }): void {
    const s = this.box.style;
    s.fontSize = `${Math.round(100 * Math.min(2, Math.max(0.8, opts.scale)))}%`;
    s.backgroundColor = `rgba(0,0,0,${Math.min(1, Math.max(0, opts.backgroundOpacity))})`;
    s.color = "#fff";
  }

  /** Call every frame with the audio clock in milliseconds. Only touches the DOM when the text changes. */
  update(audioClockMs: number, showSpeakers: boolean): void {
    const text = activeCues(this.cues, audioClockMs)
      .map((c) => (showSpeakers && c.speaker ? `${c.speaker}: ${c.text}` : c.text))
      .join("\n");
    if (text === this.last) return;
    this.last = text;
    this.box.textContent = text;
    this.box.hidden = text === "";
  }
}

/** Creates a real button in the DOM that forwards activation to a canvas-drawn control, so keyboard and screen reader users can reach it. */
export function mirrorControl(doc: Document, parent: HTMLElement, label: string, activate: () => void): HTMLButtonElement {
  const b = doc.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.addEventListener("click", activate);
  parent.appendChild(b);
  return b;
}
