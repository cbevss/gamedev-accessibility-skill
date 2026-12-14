# Compatibility

Status words: `Tested` only when a check in `tests/tests.json` runs or compiles the item.

| Target | Version | Status | Evidence |
|---|---|---|---|
| Engine-neutral core: contrast, colour vision, flash, subtitles, bindings, text scale | TypeScript 7.0.2, Node 24+ | Tested | `tests/core.test.ts` runs the behaviour tests; type-checked with `tsc` strict |
| Audit script (`scripts/a11y-audit.ts`) | Node 24+ | Tested | `tests/audit.test.ts` covers each command, exit codes and hostile input |
| Web helpers (`examples/web/accessibleUi.ts`) | ES2023 with DOM types | Documented, not tested | Type-checked only; not run in a browser, no screen reader testing |
| Three.js | r187 | Documented, not tested | No accessibility layer in the library; DOM approach described |
| Godot GDScript settings autoload | 4.8 | Documented, not tested | Syntax-checked by `gdparse`; API names read from the 4.8-stable class reference |
| Godot screen reader (`AccessibilityServer`) | 4.8 | Documented, not tested | Class reference; implemented on Android, Linux, macOS, Windows |
| Unity accessibility module and Input System rebinding | 6000.3, Input System 1.14 | Documented, not tested | `examples/unity/AccessibleMenu.cs` is not compiled (no Unity on the authoring machine) |
| Unreal screen reader, TTS, Enhanced Input user settings | 5.9 documentation | Documented, not tested | Documentation pages only; screen reader page labels the feature Experimental |
| Bevy `bevy_a11y` | current docs.rs | Documented, not tested | docs.rs page only |
| Windows, macOS, Linux desktop | n/a | Documented, not tested | Platform screen readers named in engine docs; none tried here |
| Android and iOS | n/a | Documented, not tested | Unity module and Godot server list them; OS text-scale APIs Android and iOS in Unity |
| Web browsers | n/a | Documented, not tested | MDN media features; behaviour with screen readers varies and was not tested |
| Consoles | n/a | Needs extra SDK | Platform-holder accessibility APIs and certification rules require platform-holder access; none described |
| Disabled-player testing | n/a | Unsupported | Cannot be replaced by tooling; see [testing](testing.md) |

Platform notes:
- Windows: Narrator ships with Windows; NVDA and JAWS are widely used third-party readers. Unity documents Narrator; Unreal's page names NVDA and JAWS.
- macOS and iOS: VoiceOver. iOS requires touch exploration to work, so frames must be accurate.
- Android: TalkBack. Frames and focus must match drawn UI.
- Linux: AT-SPI with Orca is the usual stack; Godot lists Linux, Unity's module table does not.
- Web: screen reader plus browser pairs behave differently; test at least NVDA with Firefox or Chrome, JAWS with Chrome, VoiceOver with Safari on the browsers you support.
