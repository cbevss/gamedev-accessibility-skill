---
name: gamedev-accessibility
description: "Design, implement and audit game accessibility: remapping and alternative input, subtitles and captions, colour vision, text scaling, screen readers and menu narration, reduced motion, photosensitivity, difficulty assists. Use for accessibility features, platform accessibility tags or an audit. Not for general HUD design (gamedev-ui-hud)."
license: MIT
metadata:
  author: cbevss
  version: "1.0.0"
---

# Game accessibility

Design, build and audit the accessibility of a game: remappable controls and alternative input, subtitles and captions, colour vision and contrast, text scaling, screen reader and narration support, reduced motion, photosensitivity and difficulty assists. Core principle: every piece of information needs at least two channels and every required input needs an alternative that does not depend on speed, precision or simultaneous presses. Settings are data owned in one place and applied live. A checker passing is a screening result, never certification; real disabled players find what tools cannot.

## Settle first

Inspect the project before asking. Find: engine and version, UI system (UI Toolkit, uGUI, UMG, Control nodes, DOM or canvas), input layer (Input System, Enhanced Input, `InputMap`, raw keys), existing settings storage, audio and dialogue pipeline, target platforms and storefronts, and whether this is a feature build, a review or a pre-release audit. Ask only what changes the answer: usually "which platforms" and "which features are required for this release".

## Choose the approach

| Need | Use | Avoid |
|---|---|---|
| Rebinding | Engine binding overrides behind an action layer, conflict check in the binding table | `if (Input.GetKey(...))` in gameplay code |
| Subtitles | Cue data driven from the audio clock, one caption view, options for size, background, speakers | Per-line hand-timed code, text baked into video |
| Colour vision | Redundant cues plus designed palettes checked by simulation | A global filter as the only measure |
| Screen reader in Unity 6 | `UnityEngine.Accessibility` hierarchy built by you, per platform check | Assuming UI Toolkit exposes itself automatically |
| Screen reader in Unreal | Screen Reader plugins with `Accessibility.Enable=1`, treat as Experimental per the docs read | Promising platform coverage not on the doc page |
| Screen reader in Godot 4.8 | Built-in `AccessibilityServer`, set names and live regions, TTS fallback on unlisted platforms | Writing your own server |
| Screen reader on web | DOM UI with semantic markup or a DOM mirror of the canvas, live regions | An unlabelled canvas |
| Reduced motion | One setting gating every motion source, exact zero | A slider with a non-zero floor |
| Flashing | Authoring limits, runtime limiter, offline capture analysis, specialist review | Eyeballing, or a warning screen alone |
| Difficulty | Granular assists changeable at any time | A single hidden easy mode with shaming copy |

## Workflow

1. **Inventory.** List every channel the game uses (colour, sound, motion, timing, text, pointer, simultaneous input) and every place information or input depends on one. Exit: a table of barriers with the feature that removes each.
2. **Settings spine.** One settings object, platform signals as first-run defaults, persisted separately from saves, versioned, applied live. Exit: changing any option updates a running scene without restart.
3. **Input.** Action layer, rebinding with conflict handling, hold versus toggle, no required rapid repeats, one-hand viability. Exit: `checkBindings` clean on defaults and after random rebinds.
4. **Captions.** Cue data, one view, `checkCues` in CI per language, subtitles prompted or on by default. Exit: zero findings, longest string per language visible at maximum size.
5. **Vision.** Palette table with semantic names, redundant cues, `paletteReport` and contrast checks, high-contrast option. Exit: no pair below threshold in any simulated view; ratios meet 4.5:1 or 3:1.
6. **Text.** Scale factor with a range, reflowing layouts, base size from viewing angle. Exit: sweep at 80, 100, 150, 200 percent without clipping.
7. **Motion and flashing.** Enumerate motion sources, wire gates, add limiter and reduced-flash variants. Exit: motion off is exactly zero; flash capture analysis passes.
8. **Screen reader.** Names, roles, states, frames, focus order, live regions; fallback TTS where unsupported. Exit: platform reader completes the scripted menu flow.
9. **Assists.** Data-driven modifiers reachable from pause. Exit: changing an assist mid-run is safe.
10. **Verify with people.** Test with affected players; publish the feature list and known gaps. Exit: findings triaged; no overclaiming.

## Non-negotiable rules

| Rule | Why |
|---|---|
| Never rely on colour alone | Colour vision deficiency is common and screens vary; redundant cues survive every display |
| Never exceed three flashes in one second over a significant area, and avoid saturated red flashing; measure linear-light luminance in a sliding one-second window, including areas flashing in opposite phase | WCAG 2.2 thresholds; seizures are a safety issue, not a preference |
| A warning screen does not replace fixing a strobe | Players may not read it or know their sensitivity |
| Motion setting must be able to reach zero | A floor above zero still harms sensitive players |
| Never bind or hard-code input outside the action layer | Rebinding and alternative devices depend on it |
| No silent binding steals; no required action left unbound | The player can lock themselves out |
| Never claim certification or full accessibility from a tool pass | Tools are approximations of published definitions |
| Take timing from the audio clock, not frame counts | Pause, seek and slow-mo desynchronise captions otherwise |
| Treat user and mod files as hostile | Caption files and bindings are parsed input |
| Do not strip or alter platform accessibility signals; keep the in-game option as well | The OS value may be unknown, and players need control in both places |
| Name API surface only after checking the version's docs | Unity, Unreal and Godot accessibility APIs are recent and differ by version and platform |

## Common failures

| Symptom | Cause | Fix |
|---|---|---|
| Screen reader silent in Unity | Hierarchy not built or not re-assigned after the reader toggles | Build nodes, assign from `screenReaderStatusChanged` |
| Focus rectangle offset (Unity) | Frames in points, not pixels | Multiply by `scaledPixelsPerPoint` |
| Godot menu silent on web or iOS | Server documented for Android, Linux, macOS, Windows | TTS fallback and own navigation |
| First mouse move binds | Pointer delta accepted | Exclude pointer movement in capture |
| Subtitles drift after pause | Cue clock is game time | Use the audio playback clock |
| CJK subtitles overflow | Latin limits | Display-width limits per language |
| Palette fails for deuteranopes | Only one view checked, cues colour-only | `paletteReport` all views, add shapes |
| Text clips at large scale | Fixed boxes | Reflow containers; cap scale to capacity |
| Shake still present at 0 | Gate missing on one source | Enumerate sources, test exact zero |
| Strobe flagged on analysis | Rate or area above limit | Lower rate, area or contrast; add reduced variant |

## Acceptance criteria

Contrast at least 4.5:1 (3:1 for large text and components). No semantic colour pair below the chosen delta E in protan, deutan and tritan views, and a non-colour cue per state. Every gameplay action rebindable on every device with zero unresolved conflicts. Zero caption findings per language. Text scale 80 to 200 percent without clipping. Motion off equals zero. Flash capture analysis passes on all content with expert review recorded. Menus completable with the target platform's screen reader. Affected players tested. Full list: `references/testing.md`.

## Read when

| File | Open when |
|---|---|
| `references/architecture.md` | Planning the settings spine, feature data flow, team-size scoping or standards |
| `references/implementation.md` | Building any feature, thresholds, caption rules, flash limits, assists, security |
| `references/engines.md` | Naming engine APIs for Unity, Unreal, Godot, web or Bevy |
| `references/compatibility.md` | Stating what is tested, platforms or console limits |
| `references/performance.md` | Caption, tree or analysis cost, memory of the flash analyser |
| `references/troubleshooting.md` | Something is silent, drifting, clipped or failing |
| `references/testing.md` | Designing tests, acceptance criteria or player testing |
| `references/sources.md` | Citing a threshold or API |
| `examples/README.md` | Choosing an example; core files: `contrast.ts`, `colorvision.ts`, `flash.ts`, `subtitles.ts`, `bindings.ts`, `textscale.ts` |
| `scripts/a11y-audit.ts` | Running contrast, palette, caption, flash or binding checks on project files (`node scripts/a11y-audit.ts --help`) |

## Related skills

- `gamedev-ui-hud` for layout and hierarchy of HUDs and menus; if not installed, keep to the accessibility requirements here and make layouts reflow.
- `gamedev-controller` for device handling, dead zones, glyphs and haptics; if not installed, rely on the action layer rules here.
- `gamedev-camera` for shake, FOV and head bob implementation; if not installed, gate each source with the motion setting.
- `gamedev-npc-dialogue` for voice and subtitle timing in dialogue graphs; if not installed, use the cue format here.
- `gamedev-post-processing` for motion blur, bloom and flashes in the render chain; if not installed, route flashing effects through the limiter.
