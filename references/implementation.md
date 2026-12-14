# Implementation

Contents: [Remapping and input](#remapping-and-input) · [Alternative input devices](#alternative-input-devices) · [Subtitles and captions](#subtitles-and-captions) · [Colour vision and contrast](#colour-vision-and-contrast) · [Text scaling](#text-scaling) · [Reduced motion](#reduced-motion) · [Photosensitivity](#photosensitivity) · [Screen readers and narration](#screen-readers-and-narration) · [Difficulty accommodations](#difficulty-accommodations) · [Security and privacy](#security-and-privacy) · [Deployment](#deployment)

The tested core in `examples/core` implements the maths; engine glue is in `examples/unity`, `examples/godot` and `examples/web`.

## Remapping and input

Requirements:

1. Every gameplay action is rebindable on every device family the game supports: keyboard, mouse buttons, gamepad buttons and sticks, and (where relevant) touch. Fixed menu navigation keys are acceptable only if a second, rebindable route exists.
2. Bindings are data: `{action, context, inputs[], mode}`. `inputs` is a chord (all held). Detect conflicts per active context, including parent contexts that are active together (a vehicle context on top of on-foot), using `checkBindings`.
3. The capture step ignores pointer movement and position (otherwise the first mouse twitch binds), allows a cancel input that cannot itself be bound, and ignores the input that opened the dialog (release first).
4. On conflict, offer swap, replace (leaving the other action unbound and flagged) or cancel. Never silently steal and never leave a required action unbound: `unbound-required` blocks leaving the screen.
5. Allow more than one binding per action (alternate slots), including a single-input alternative for any chord.
6. Offer **hold versus toggle** for every sustained action (aim, sprint, crouch, block, grab, zoom), **auto-repeat versus mash** for rapid repeats (offer hold-to-repeat or a speed-independent alternative), and a tap-versus-hold threshold setting if the game distinguishes them.
7. Persist per device family, reset per action and reset all. Store physical key codes and show localised key names so AZERTY and Dvorak layouts stay coherent.
8. Show glyphs from the live binding, not from art assets baked at design time (device glyph handling belongs to `gamedev-controller`).
9. Timing: no required input window under a configurable minimum; allow longer hold thresholds and a larger double-tap window; consider pausing (or slowing) during quick-time events with an option to skip them.

Binding-table pitfalls: modifiers bound as normal buttons make `Shift` a conflict with `Shift+W` (reported by the `shadowed-by-chord` warning); gamepad triggers report analogue values, so a threshold must be configurable; a chord needing three simultaneous inputs fails players with one hand or limited dexterity, hence the `chord-too-wide` warning.

## Alternative input devices

- Treat any device that presents as a standard gamepad or keyboard as supported through the action layer; test with the adaptive controllers players actually use (they usually appear as standard devices). Do not special-case a device by name.
- Keep full play possible with: one hand (all actions reachable from half a keyboard or one controller side), no simultaneous presses, no analogue-only actions (stick actions need a digital alternative), a pointer-free menu path, and a keyboard-only menu path.
- Mouse-only and gaze or switch users: menus need large targets, dwell-friendly spacing and no hover-only reveals. WCAG 2.5.8 (target size, minimum) and 2.5.1 (pointer gestures) are useful reference points for menus; check the criteria text for exact figures.
- Voice control and speech recognition are platform features that act on accessible names; unnamed or duplicated labels make them fail. Naming controls helps screen readers and voice control together.
- Provide an input-assist layer where fast sequences are unavoidable: auto-aim strength, auto-run, sticky targeting, one-button combos. Implement as modifiers in the action layer, not per ability.

## Subtitles and captions

Terminology: **subtitles** carry speech; **captions** add speaker identity and meaningful non-speech audio ([door slams], [alarm sounding]). Games usually need captions, and the Game Accessibility Guidelines note that many players use subtitles for reasons beyond hearing loss (noise, poor speakers, dynamic mixes), so default them on.

Data format (per cue, `examples/core/subtitles.ts`):

```json
{ "id": "ch1_guard_017", "startMs": 12400, "endMs": 15100, "speaker": "Guard", "kind": "speech",
  "text": "Stay back. I will not ask twice." }
```

Rules the caption view should follow:

| Topic | Rule | Basis |
|---|---|---|
| Line length | About 42 characters per line in Latin scripts, at most two lines | Netflix English timed text guide gives 42 and two lines; treat as a convention, set per language |
| Reading speed | Up to about 20 characters per second for adult content, 17 for children's | Same guide; games with dense dialogue may need the player to be able to slow or pause |
| Wide scripts | Count display width (Chinese, Japanese and Korean characters occupy two cells) and take per-language limits from the localisation team or style guide | Do not reuse Latin limits |
| Line breaks | Balance lines, never split a word, keep closing punctuation off the start of a line and opening punctuation off the end | `breakLines` |
| Timing | Cue is visible from the first word of audio until the audio ends; extend into silence only, with a minimum gap between cues | `retime`; never move starts |
| Overlap | Simultaneous speakers: stack with speaker labels in separate boxes or sequence by importance; do not merge | |
| Speakers | Name or colour plus name; never colour alone. Offscreen speaker indication (direction arrow or name) | |
| Sound captions | Only sounds that carry gameplay or story information; short and consistent; same position setting | |
| Appearance | Player options for size (base text plus a scale), background opacity, outline or shadow, colour from a contrast-checked set; default high contrast (white on dark box) | Contrast thresholds: [contrast.ts](../examples/core/contrast.ts) |
| Position | Bottom centre by default, avoid covering the HUD, allow moving | |

Pipeline: author cue timing against the final audio, export as data (SRT or JSON; the core parses tolerant SRT), run `checkCues` in CI, localise text only (timing is shared unless a language needs more time, in which case `retime` may extend), and drive display from the audio playback time so pausing, seeking and slowed game time stay in step. Cutscene video needs captions as a sidecar track or rendered through the same view.

Localisation: text expands (German and Finnish often run longer than English, but do not rely on a percentage), CJK needs per-language break rules, right-to-left scripts need base-direction handling and mirrored speaker label placement, and fonts need fallbacks for every shipped language. Test the longest string per language, not the average.

Edge cases to handle: interrupted or skipped lines (clear at once), lines triggered while another plays (queue or stack by priority), barks that outlast their trigger, pause menu opened mid-line (freeze the cue clock with the audio), video seek, speed changes, and cues shorter than the minimum duration (extend, but flag authors).

## Colour vision and contrast

Facts: colour vision deficiency is common enough that any large team has affected players. The approach that works is not a filter but not relying on colour alone:

1. Give each semantic state a shape, icon, pattern, position or text label in addition to colour (team markers, rarity, health, status effects, puzzle pieces, map overlays, damage numbers).
2. Choose palettes that stay distinct under simulation. `paletteReport` simulates protan, deutan and tritan dichromacy using the Machado, Oliveira and Fernandes (2009) matrices at severity 1.0 in linear RGB, then measures CIEDE2000 distance. The default 10 is an illustrative target for small markers; larger areas tolerate less, thin lines need more. The simulation is one model of dichromacy and cannot represent anomalous trichromacy at partial severity or individual variation.
3. Offer palette presets for the colour-coded systems that matter (team colours, enemy highlights, UI accents) rather than a global filter. Unity ships `VisionUtility.GetColorBlindSafePalette` for generating a palette intended to be distinguishable under normal vision, deuteranopia, protanopia and tritanopia. A post-process daltonisation filter can be offered as an extra, labelled as a filter; it recolours everything including art and can reduce legibility for other players.
4. Contrast: WCAG 2.2 requires 4.5:1 for normal text, 3:1 for large text and for meaningful UI components and graphics (1.4.3 and 1.4.11). The ratio is computed from relative luminance of the final composited colours, so measure text on its actual background, including worst-case backgrounds (`worstCaseContrast`) and with semi-transparent panels composited (`over`). Large text means at least 18 point or 14 point bold.
5. High-contrast theme: solid backgrounds behind text, outlines on interactive elements, no decorative low-contrast text for required information. Honour the OS signal where the engine exposes it (Godot `DisplayServer.accessibility_should_increase_contrast()`, CSS `prefers-contrast`).
6. Do not encode state by luminance alone for low-vision players either; combine size, outline and motion-free cues.
7. Game-specific: enemy and ally outlines, projectile visibility against backgrounds (contrast or outline option), crosshair colour and size options, minimap colours, and "where is my character" markers.

## Text scaling

- Define text in a layout unit relative to a reference resolution and multiply by one scale factor. Offer at least a range such as 80 to 200 percent in steps; the factor multiplies platform text scale when the platform provides one (Unity `AccessibilitySettings.fontScale` on Android and iOS only).
- Pick the base size from visual angle, not pixel count: `pixelsForVisualAngle` converts an angle at a viewing distance and pixel density into pixels; handheld distance (about 30 to 40 cm) and living-room TV distance (2 to 3 m) differ by roughly an order of magnitude in required angular size. Choose the target angle from your own research; 20 arcminutes in the tests is only an arithmetic example.
- Layouts reflow: wrap, grow containers, scroll or paginate, and keep controls reachable at the maximum scale. Test the longest localised string at the maximum scale (`fitsAfterScale` flags fixed boxes).
- Avoid text in images and baked textures; where unavoidable (logos), supply a text equivalent.
- Dyslexia and readability options: a font with distinct letterforms, adjustable letter and line spacing (WCAG 1.4.12 describes spacing values that content should tolerate), left-aligned text, short lines, no all caps for long text.
- Keep HUD readable at scale: scaling must not push critical information off screen; let the player scale HUD groups separately from menus where the layout allows (layout design itself belongs to `gamedev-ui-hud`).

## Reduced motion

Sources of motion that trigger vestibular symptoms or distraction: camera shake and sway, head bob, field-of-view kicks and speed lines, motion blur, depth of field pulsing, parallax and scrolling backgrounds, screen transitions and zooms, spinning or large moving UI, auto-scrolling text, and particle floods.

- One **Reduce motion** setting that defaults from the OS where available and maps to per-source controls in an advanced panel. A slider with a non-zero floor does not satisfy it; zero must remove the effect. Camera specifics (shake, FOV, head bob) are owned by `gamedev-camera`; this skill requires the gates and the zero.
- Replace motion with a non-moving cue (a flash-free fade, an icon or a sound) so information is not lost.
- UI: instant or cross-fade transitions, no parallax menus, pause for auto-playing animation that lasts more than a few seconds (WCAG 2.2.2) and avoid animation triggered by interaction that is not essential (2.3.3).
- Offer a fixed-frame option (a persistent horizon reference or a "cockpit" frame) for first-person motion comfort, plus the ability to turn off view bob independently of other effects.
- Web: respect `prefers-reduced-motion` and still offer the in-game control.

## Photosensitivity

Thresholds (read from WCAG 2.2 on 2026-12-14):

- A **general flash** is a pair of opposing changes in relative luminance of 10 percent or more of the maximum (0.1 on the 0 to 1 scale) where the darker image is below 0.80.
- A **red flash** is a pair of opposing transitions involving saturated red: one state with R/(R+G+B) of at least 0.8 computed from linear-light values (gamma-encoded bytes understate the ratio and miss real red flashes), and a difference between states of more than 0.2 in CIE 1976 UCS chromaticity (u'v').
- Content passes if there are no more than three general flashes and no more than three red flashes in any one-second period, or if the combined area of flashes occurring concurrently is no more than 0.006 steradians within any 10 degree visual field (25 percent of that field). For general content, a 341 by 256 pixel rectangle at 1024 by 768 approximates a 10 degree field, so the area limit is about 2.8 percent of that screen. Larger screens viewed closer, or smaller screens viewed further, change this; `areaFractionFromGeometry` gives the small-angle estimate.
- For video in colour spaces other than sRGB, the Understanding document notes the ITU-R BT.1702 values for HDR content: a luminance change of 20 cd/m2 or more where the darker image is below 160 cd/m2.
- The Understanding document points to the Harding FPA service and the Trace Center PEAT tool as established analysers. The tested core in this skill is a screening approximation of the WCAG definition, not a replacement.

Implementation:

1. **Author to the limits**: no more than three flashes per second, counted across everything on screen (two lights alternating left and right flash just as much as one blinking light), avoid saturated red flashing, avoid large-area high-contrast patterns (stripes, checkerboards, spirals) that are separately hazardous (the WCAG definitions mention pattern limits), and keep lightning and muzzle flash small or dim.
2. **Runtime limiter**: scripted flash effects request a flash from one service; `limitFlashTimes` shows the policy (drop or dim beyond three per second). Combine with a **Reduce flashing** option that replaces flashes with a soft fade, defaulting on when the OS signals it (Godot documents `accessibility_should_reduce_animation()` for flashing and blinking content on Android, macOS and Windows).
3. **Offline analysis**: capture the real build (after tone mapping, at output resolution and frame rate, SDR and HDR), including trailers and cutscenes, and run `FlashAnalyzer` or the script; then use an established analyser for release candidates.
4. **Warnings** are a complement. A warning screen with an off switch does not make a strobing sequence safe for players who do not read it or who are not aware of their sensitivity.

## Screen readers and narration

Native support differs sharply by engine and platform; see [engines](engines.md). Common requirements:

- Every interactive control has a name (what it is), role (button, slider, toggle), state (disabled, checked, value) and screen bounds; focus order follows reading order; focus is always visible and mirrors the screen reader's cursor.
- Announce changes that happen while focus is elsewhere through live regions (toasts, objective updates, match start). Use polite by default; assertive only for urgent content.
- Navigation: activating, increment and decrement, scroll and dismiss gestures map to events on the accessible node (Unity exposes `invoked`, `incremented`, `decremented`, `scrolled`, `dismissed`).
- Text to speech as fallback where the platform has no screen reader hook (Godot `DisplayServer.tts_speak`, Unreal Text To Speech plugin): speak focus changes, queue and interrupt deliberately, respect volume and rate settings, and do not talk over the game's own dialogue. Voices and languages are platform dependent.
- Gameplay for blind players is design work beyond menus: audio cues, spatial sound, navigation aids, and text or audio description of important visuals. Treat menu access as the minimum and gameplay accessibility as a per-game decision.
- Do not hold a screen reader open on a poor tree: a wrong or stale tree is worse than none. Update nodes when layout changes (bounds are in screen pixels in Unity, not UI points).

## Difficulty accommodations

- Prefer granular assists to a single easy mode: game speed, damage taken and dealt, enemy aggression, timer extensions or removal, checkpoint frequency, aim assist strength, auto-aim, lock-on, resource gain, puzzle hints and skip, navigation markers, and combat or platforming skip-with-consequence rules.
- Make assists changeable at any time, from the pause menu, without losing progress or achievements unless the game states so clearly beforehand. Avoid shaming copy ("Easy for beginners"); describe effects.
- Reduce cognitive load: objective reminders, journal, map markers on demand, optional tutorials replay, adjustable text speed and auto-advance, control to pause during cutscenes and dialogue, colour-independent puzzles.
- Timing tolerance (quick-time events, parry windows, hold durations) scales as data, never as hard-coded frames.

## Security and privacy

- Treat subtitle files, bindings, themes and settings from users or mods as hostile: bound file sizes and cue counts (the SRT parser caps input at 4 MB), validate colours and ranges, ignore unknown fields, never evaluate them.
- Do not log which accessibility features a player uses as a persistent identity attribute; it can reveal health information. Aggregate, and follow the platform and legal rules that apply (privacy law may classify disability as sensitive).
- Text-to-speech and caption text can contain player-supplied names and chat; sanitise control characters and markup before passing to platform speech APIs (Godot documents SSML support on Windows and Linux, so unescaped markup in a name can alter speech).

## Deployment

- Ship accessibility settings on by default where they cost nothing (subtitles on, no forced motion), expose them on the first-run screen and the main menu, and list them in store pages and documentation. Store and platform accessibility labels and programmes are platform-holder specific and change; check current documentation for each storefront before claiming a feature. This skill did not verify any storefront's label requirements.
- Update with care: settings migrations must not reset accessibility choices; patch notes should say when options change.
- Keep a feature list and known gaps in plain language for players; overclaiming ("fully accessible") is worse than an honest list.
