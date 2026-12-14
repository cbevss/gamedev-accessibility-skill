# Examples

| File | Purpose | Status |
|---|---|---|
| `core/contrast.ts` | WCAG relative luminance, contrast ratio, thresholds, alpha compositing, worst-case contrast | Tested |
| `core/colorvision.ts` | Dichromacy simulation (Machado 2009 matrices), CIEDE2000, palette distance report | Tested |
| `core/flash.ts` | Screening analyser for general and red flash thresholds over frames, area helpers, runtime flash limiter | Tested on synthetic strobes |
| `core/subtitles.ts` | Line breaking with CJK width and punctuation rules, cue splitting, retiming, lint, tolerant SRT parser, active cue lookup | Tested |
| `core/bindings.ts` | Binding conflict, chord shadowing, reserved, required and wide-chord checks; rebind with swap | Tested |
| `core/textscale.ts` | Visual-angle pixel size, scale clamping, fit check | Tested |
| `web/accessibleUi.ts` | Preference queries, live-region announcer, caption view, DOM mirror for canvas controls | Type-checked only |
| `godot/accessibility_settings.gd` | Godot 4.8 settings autoload: OS preferences, persistence, rebinding with conflicts, live regions | Syntax-checked only |
| `unity/AccessibleMenu.cs` | Unity 6.3 screen reader hierarchy for a UI Toolkit button and Input System rebinding | Untested |

No Unreal or Bevy example is shipped: signatures that could not be confirmed against the current documentation were left out (see `references/engines.md`).

## Expected behaviour

- `checkContrast(#777, white, "text")` fails at 4.48:1; `#767676` passes.
- `FlashAnalyzer` fails a full-screen 6 Hz or 4 Hz strobe, passes 3 Hz, ignores strobes under the area limit, with a darker state above 0.8, or with steps under 0.1, and fails an equal-luminance red and green strobe as a red flash.
- `breakLines` returns balanced lines no longer than the limit, or `null` when more than the allowed lines are needed.
- `checkBindings` reports conflicts across active contexts, chord shadowing and missing required actions.

## Running

```text
npm ci --ignore-scripts
node node_modules/typescript/bin/tsc -p tests/tsconfig.json
node --test tests/core.test.ts tests/audit.test.ts
node scripts/a11y-audit.ts --help
python tests/run.py --strict
```
