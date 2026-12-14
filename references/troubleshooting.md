# Troubleshooting

Contents: [Symptom table](#symptom-table) · [Debugging procedure](#debugging-procedure)

## Symptom table

| Symptom | Confirm | Cause | Fix |
|---|---|---|---|
| Screen reader reads nothing in a Unity build | Is `AssistiveSupport.isScreenReaderEnabled` true? Is `activeHierarchy` non-null at runtime? | The tree is not built automatically; it was never assigned, or Unity cleared it when the reader was turned off and it was not re-assigned | Build nodes, assign from `screenReaderStatusChanged`, see `examples/unity/AccessibleMenu.cs` |
| Screen reader focus box is offset in Unity | Log `node.frame` against the screen size | Frames are screen pixels; UI Toolkit bounds are points | Multiply by `panel.scaledPixelsPerPoint`; update on `GeometryChangedEvent` |
| Godot controls are silent | Print `DisplayServer.accessibility_screen_reader_active()`; check the project setting `accessibility/general/accessibility_support` | Platform not in the documented list (web, iOS), setting is Disabled, or custom-drawn control has no name | Set `accessibility_name`; test with Always Active and an inspection tool; add a TTS fallback on unsupported platforms |
| Unreal UI is not narrated | Is `Accessibility.Enable=1` in the config the build reads? | Variable not set or accessibility compiled out (`bCompileWithAccessibilitySupport` false) | Set the variable, enable the Slate Screen Reader plugin, verify on the target platform |
| First mouse movement binds in the rebind dialog | Rebind with the mouse still | Pointer delta is a valid control | Exclude `<Pointer>/delta` and position (Unity), filter `InputEventMouseMotion` (Godot) |
| Rebinding crashes or hangs in Unity | Check for an enabled action and an undisposed operation | Rebinding an enabled action; the operation is not disposed | Disable the action first, dispose in both complete and cancel |
| A rebound key triggers two actions | Run `checkBindings` over the saved table | Conflict in a parent context or a chord shadowed by a single key | Resolve with swap or replace; block leaving the screen with unresolved errors |
| Saved bindings disappear after a patch | Diff the settings file versions | Settings tied to save slots or no migration | Store settings separately and version the file |
| Subtitles run ahead or behind after pausing | Compare cue clock with audio time | Cue clock is game time, audio continued or vice versa | Drive cues from the audio playback clock and freeze both together |
| Subtitle words break mid-word or punctuation starts a line | Run `breakLines` on the string | Engine word wrap with no break rules for the language | Pre-break with per-language rules, or supply break opportunities |
| CJK subtitles overflow | Compare `displayWidth` with box width | Latin character limits reused | Per-language `maxUnitsPerLine` |
| Captions unreadable on bright scenes | Contrast of text over worst-case frame | No background or outline | Offer background opacity; default to a dark box |
| Colour-blind palette still confuses players | `paletteReport` all views plus a real player | Distance only checked for one deficiency, or cues are colour-only | Add redundant cues; test with affected players |
| A filter "colour-blind mode" makes things worse | Compare screenshots with the filter | Global filter recolours art and UI | Replace with per-category palettes and cues |
| Text clips at 150 percent | Run the layout at maximum scale with the longest string | Fixed-size containers | Wrap, grow or scroll; clamp scale to the layout's capacity |
| Motion slider at minimum still causes nausea | Compare frames with the slider at minimum | Non-zero floor, or motion sources not wired | Make zero exact; list every motion source; test each |
| Strobe passes eyeball review but fails analysis | Run `a11y-audit.ts flash` on a capture | Per-pixel tracking sees ramps and areas the eye misses | Reduce flash rate, area or contrast; do not argue with the measurement |
| Flash analyser reports nothing on a clear strobe | Check capture resolution, frame rate and `--area` | Capture is tone-mapped to a narrow range, downscaled too far, or the flash covers less than the area fraction | Capture the real output; adjust only with justification |
| Flash analyser fails a harmless fade | Plot luminance over time | A fade down and up within one second that crosses more than 0.1 repeatedly | Lengthen the cycle or lower the contrast |
| Screen reader repeats announcements | Count live region updates | Live region updated every frame or with identical text | Update on change; throttle |
| TTS speaks injected markup | Log strings sent to speech | Player names with markup | Strip or escape before speaking |
| `NavigationSubmitEvent` does nothing from `invoked` | Check event target and focus | Event not sent to the focused element | Send to the element that handles submit, as in the example |

## Debugging procedure

1. Reproduce with the platform's own tool first: Narrator, VoiceOver, TalkBack, NVDA or Orca; or an inspection tool (Accessibility Insights for Windows, Accessibility Inspector on macOS, AT-SPI Browser on Linux) to see the tree the platform sees.
2. Confirm the signal: OS preference queries, screen reader status, setting values. Log them at startup.
3. Check the data before the presentation: run the core checkers over bindings, cues and palettes.
4. Isolate by feature flag: turn off one accessibility feature at a time to find interactions (text scale plus captions, reduced motion plus camera shake).
5. Capture evidence: screenshots at each text scale and palette, a screen recording with the screen reader audio, the audited capture for flashing.
6. Fix the cause, then add a case to the test list so it cannot return.
