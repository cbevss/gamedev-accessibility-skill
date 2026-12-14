# Architecture

Contents: [Scope and model](#scope-and-model) · [Settings architecture](#settings-architecture) · [Data flow per feature](#data-flow-per-feature) · [Technology selection](#technology-selection) · [Indie versus large team](#indie-versus-large-team) · [Extensibility](#extensibility) · [Standards map](#standards-map)

## Scope and model

Accessibility in a game is a set of independent channels, each of which must be able to carry the game's information and accept the player's intent without relying on one sense, one motor pattern or one pace:

| Channel | Information out | Intent in | Typical barriers |
|---|---|---|---|
| Vision | Colour, contrast, size, motion, flashing | Pointing, reading | Low vision, colour vision deficiency, blindness, photosensitivity, vestibular disorders |
| Hearing | Dialogue, sound cues, music | Voice chat, audio-timed input | Deaf and hard of hearing players, noisy rooms, muted devices |
| Motor | Timing and force demanded | Buttons, sticks, pointer, gestures | One-handed play, tremor, fatigue, limited reach, adaptive controllers |
| Cognitive | Reading load, memory, pace, clarity | Decisions under time pressure | Dyslexia, attention, memory, anxiety, learning differences |
| Speech and social | Voice and text chat | Speaking, typing | Mute players, stammer, communication differences |

Design rule: every piece of information needs at least two channels (for example colour plus shape plus sound plus text), and every required input needs an alternative that does not depend on speed, precision or simultaneous presses. The Game Accessibility Guidelines and the Xbox Accessibility Guidelines are checklists of exactly this, see [sources](sources.md). Neither is a legal compliance test; the Xbox guidelines say so themselves.

## Settings architecture

Treat accessibility options as first-class settings with these properties:

1. **One owner.** A single `AccessibilitySettings` object (data only) holds every option. Systems read it; menus write it. No system caches its own copy of a value without subscribing to change events.
2. **Defaults from the platform where the platform offers a signal.** Reduce motion, increase contrast, bold text, font scale, closed captioning and screen reader status are operating-system settings on several platforms. Use them as first-run defaults, keep the player's saved choice afterwards, and expose the option in-game anyway, because the OS signal may be unknown (Godot returns -1 for unknown).
3. **Offered before the first scene that needs them.** A first-launch screen (or the title screen) asks about subtitles, text size, controls and motion. Players cannot fix what they cannot read, so this screen must itself be readable at default settings and operable with any input.
4. **Persisted separately from save games.** Settings apply across profiles and survive save deletion; they live in the settings store, not the save slot. Bindings are per device family (keyboard, pad).
5. **Applied live, previewed in place.** Changing text size or subtitle background shows a real sample immediately. Applying only after a restart makes tuning impractical.
6. **Versioned.** Settings files carry a version so renamed or new options migrate cleanly (see `gamedev-save-load` if it is installed).

```text
Platform signals --> AccessibilitySettings (single source) --> subscribers
  OS prefs                |  persisted per user                 UI scaler, caption view, VFX, camera,
  player menu ------------+                                     audio mixer, input mapper, narration
```

## Data flow per feature

- **Subtitles and captions.** Cue data (id, start, end, text, speaker, kind) is authored beside the audio, localised as data, and rendered from the audio playback clock by one caption view that applies size, background, speaker labels and position. Gameplay never draws its own subtitles.
- **Remapping.** Game code asks for actions, never for keys. An input layer maps devices to actions through a binding table; the binding table is the only thing the remapping UI edits. Conflict checks run in the table, not in the UI.
- **Colour.** Colours used for game state come from a palette table with a semantic name, not from literals in prefabs. Each semantic colour has a redundant cue (shape, icon, pattern or text). Palette and contrast checks run over the table.
- **Text scaling.** Text sizes derive from a base size and a scale factor; layouts are containers that reflow (wrap, scroll or grow), never fixed pixel boxes.
- **Motion.** Every motion source (screen shake, head bob, camera sway, motion blur, field-of-view kicks, parallax, UI transitions, damage flashes) reads one `motion` setting through a scalar or an on/off gate, and zero must mean exactly zero.
- **Flashing.** Effects that can flash (lightning, muzzle flash, strobes, damage vignettes, full-screen white) go through a limiter or a reduced variant selected by a setting. Content captured from cutscenes and trailers is analysed offline.
- **Screen reader and narration.** UI elements expose name, role, state and bounds to the platform accessibility layer where the engine supports it; otherwise a text-to-speech fallback speaks focus changes and events. See [engines](engines.md) for what each engine provides.
- **Difficulty and assists.** Assists are data-driven modifiers (damage taken, game speed, aim assist, timing windows, auto-sprint, skip puzzle) that read from the settings object, can change mid-game, and are shown without shaming wording.

## Technology selection

| Need | Prefer | Avoid |
|---|---|---|
| Screen reader on desktop and mobile | Engine-native accessibility API where the engine documents it for the target platform, with a text-to-speech fallback | A plugin that hooks one screen reader only, unless the engine has nothing |
| Remapping | Engine input layer with binding overrides (Unity Input System, Unreal Enhanced Input user settings, Godot `InputMap`) | Hard-coded key checks; rebuilding the input layer |
| Captions rendering | Engine UI text with a data-driven cue list | Burned-in video text; per-line hand-timed coroutines |
| Colour vision | Designed palettes plus redundant cues, checked by simulation | A single full-screen filter as the only measure |
| Flash safety | Design limits at source, runtime limiter, offline analysis of captures | Eyeballing; a warning screen as the only mitigation |
| Text rendering | Vector or SDF fonts that scale cleanly, layout containers | Bitmap fonts at one size, text baked into textures |

## Indie versus large team

| Area | Small team minimum | Larger team addition |
|---|---|---|
| Controls | Full remap on every input device, hold-versus-toggle, no required rapid repeats | Adaptive-controller testing, per-action sensitivity, input recording for assist macros |
| Captions | Subtitles on by default, size, background, speaker names | Sound captions, direction indicators, per-language style, caption QA vendor |
| Vision | Two-channel cues, contrast checked, text scale up to 150 percent | Colour palettes designed per mode, high-contrast UI theme, audio description for cutscenes |
| Screen reader | Menus operable by keyboard and navigable by focus order with spoken names | Full menu narration through the platform API, gameplay audio cues for navigation |
| Motion and flashing | Motion slider that reaches zero, flash-free or reduced alternative for strobes | Automated capture analysis in CI, specialist review |
| Testing | Playtest with a handful of players who have relevant needs | Standing accessibility panel, consultancy audit, platform-holder review |

## Extensibility

- Add options by adding a field to the settings schema and a subscriber, not by touching callers.
- Keep checks (contrast, palette, flash, caption, binding) as pure functions on data so they run in the editor, in CI and at runtime on user-supplied content such as mods or custom colours.
- Mod and user content (custom subtitles, custom colour themes) should pass through the same validators; reject or warn rather than render unreadable text.
- Telemetry on option usage is useful for prioritisation but must not identify a player as disabled; collect it aggregated and with the same consent as other analytics, and never gate features on it.

## Standards map

| Standard | Applies to games as | Note |
|---|---|---|
| WCAG 2.2 | Contrast, flashing, text spacing, target size, motion from interaction: normative maths and definitions used here | Written for web content; use the definitions, apply judgement elsewhere |
| ITU-R BT.1702 | Photosensitive epilepsy guidance for broadcast; WCAG's understanding page cites it for HDR luminance values | Paid or restricted text; not read in full here |
| Game Accessibility Guidelines | Practical basic, intermediate and advanced list | Community resource, not a legal test |
| Xbox Accessibility Guidelines 3.2 | Platform holder's design guidance | States it is not a compliance checklist |
| Legal regimes (for example CVAA in the United States, European Accessibility Act) | May apply to communication features or online services | Scope depends on the product; not legal advice, ask counsel |
