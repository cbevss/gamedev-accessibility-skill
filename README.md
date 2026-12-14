# Accessibility skill for Claude Code

Teaches Claude to design, build and audit game accessibility: remappable controls, subtitles and captions, colour vision, text scaling, screen reader support, reduced motion, photosensitivity and difficulty assists. It ships a tested engine-neutral TypeScript core and an audit script, with checked notes on what Unity, Unreal, Godot and the web provide today.

## What it covers

- Settings architecture: one owner, OS preferences as defaults, live application, persistence.
- Remapping and alternative input: conflict detection across contexts, chords, hold versus toggle, one-handed play.
- Subtitles and captions: cue data, line breaking including wide scripts, timing, retiming, linting, speaker and sound captions.
- Colour vision and contrast: redundant cues, dichromacy simulation, palette distance, WCAG contrast.
- Text scaling and reflow, reduced motion, difficulty assists.
- Photosensitivity: WCAG general and red flash thresholds, a screening analyser, a runtime limiter, and why a pass is not certification.
- Screen reader and narration support per engine and platform, with documented gaps.
- Testing with tools and with disabled players.

## Install

You need [Claude Code](https://code.claude.com/docs/en/setup) and Git. Clone the repository, read the script if you like, then run it. It copies files from your clone and downloads nothing.

Windows PowerShell:

```powershell
git clone https://github.com/cbevss/gamedev-accessibility-skill.git
cd gamedev-accessibility-skill
.\install.ps1
```

macOS, Linux or Git Bash:

```bash
git clone https://github.com/cbevss/gamedev-accessibility-skill.git
cd gamedev-accessibility-skill
bash install.sh
```

That installs for every project, into `~/.claude/skills/gamedev-accessibility` (on Windows `%USERPROFILE%\.claude\skills\gamedev-accessibility`), or under `CLAUDE_CONFIG_DIR` if you set it. To install into one project instead, use `.\install.ps1 -Project C:\path\to\game` or `bash install.sh --project /path/to/game`.

Only `SKILL.md`, `LICENSE`, `references/`, `examples/` and `scripts/` are installed. If your PowerShell execution policy blocks local scripts, leave the policy alone: run `install.sh` from Git Bash, or copy those items into the skill folder yourself.

## Update

```bash
git pull
bash install.sh
```

On Windows run `.\install.ps1` after pulling. The installer records the version and a hash of every file it writes. It stops and lists the differences if you have edited the installed copy, if a newer version is installed, or if the folder came from somewhere else. `--force` (`-Force`) backs the old copy up to `~/.claude/skill-backups/` before replacing it. `--status` (`-Status`) shows the installed version and your local changes. `--dry-run` (`-DryRun`) changes nothing.

## Uninstall

```bash
bash install.sh --uninstall
```

On Windows run `.\install.ps1 -Uninstall`. A copy you have edited is kept unless you add `--force`, and then it is backed up.

## Supported engines and platforms

| Target | Status |
|---|---|
| Engine-neutral TypeScript core and audit script | Tested |
| Unity 6.3 accessibility module and Input System rebinding | Documented, not tested |
| Unreal Engine 5.9 screen reader, text to speech, Enhanced Input settings | Documented, not tested |
| Godot 4.8 accessibility server and settings | Documented, not tested (syntax-checked) |
| Web and Three.js | Documented, not tested (type-checked) |
| Bevy `bevy_a11y` | Documented, not tested |
| Windows, macOS, Linux, Android, iOS, web | Documented, not tested |
| Consoles | Needs extra SDK |

## Use

Invoke manually with an argument:

```text
/gamedev-accessibility audit our colour palette and subtitles before the demo
```

Claude also loads the skill automatically when a request concerns accessibility features, such as rebinding, captions, colour-blind support, flashing effects or screen readers.

Example prompts:

- "Players with red-green colour blindness cannot tell team colours apart in our shooter."
- "Check whether our boss intro flashes too fast and give me a CI check."
- "Design the subtitle system for a 12-language Unity 6 game."
- "What can our Godot 4.8 menus do for screen reader users on each platform?"
- "Add key rebinding with conflict handling to our Input System project."
- "Our text is unreadable on Steam Deck; add a text size option without breaking layouts."

## Examples

`examples/core` holds the tested TypeScript core (contrast, colour vision, flash, subtitles, bindings, text scale). `examples/web`, `examples/godot` and `examples/unity` hold engine integrations with their status stated in the first lines. `scripts/a11y-audit.ts` runs the checks on project files from the command line.

## Testing and validation

[![Validate](https://github.com/cbevss/gamedev-accessibility-skill/actions/workflows/validate.yml/badge.svg)](https://github.com/cbevss/gamedev-accessibility-skill/actions/workflows/validate.yml)

The workflow runs the static checks, the code checks below, and the installer tests on Linux, macOS and Windows.

| Check | Runs in CI |
| --- | --- |
| install test dependencies | Yes |
| type-check core, web example and audit script | Yes |
| core and audit behaviour tests | Yes |
| godot accessibility settings syntax | Yes |

Run them yourself with `python tests/validate.py` (needs PyYAML) and `python tests/run.py`.

### Evaluation results

Each task was answered once by a fresh Claude Sonnet agent with the skill and once without it; a separate Claude Sonnet agent graded both answers against the rubric without knowing which was which. Activation was tested by asking an agent to pick from the descriptions of all 30 skills in this family. These are single runs, made inside a Claude Code session rather than with `claude plugin eval`, and the skill received small corrections afterwards.

- **Activation:** the expected choice on 12 of 12 prompts, when choosing among all 30 skills in this series.
- **Graded tasks:** rubric items met, by an answer written without the skill and one written with it.

| Task | Without | With |
| --- | --- | --- |
| flash-audit | 6 of 8 | 7 of 8 |
| subtitle-system | 6 of 8 | 7 of 8 |
| screen-reader-and-input | 6 of 8 | 8 of 8 |
| colour-and-motion | 6 of 8 | 7 of 8 |

That is one run per task and arm, so small differences are noise. Prompts, rubrics and per-item grades are in [evals/](evals/).

## Known limitations

- A passing check is not certification. The flash analyser approximates the WCAG definition and has not been compared with a certified analyser; use an established tool and specialist review.
- The colour simulation is one dichromacy model and does not represent partial deficiencies.
- No Unity, Unreal or Godot editor was available: engine integrations are not run, only syntax- or type-checked where stated. No screen reader was tried.
- Unreal screen reader support is documented as experimental on the page read; Unity's desktop support is documented for Narrator and VoiceOver only; web is not covered by Godot's accessibility server.
- No Unreal or Bevy code example is included, and storefront accessibility labels and console accessibility APIs are not covered.
- Caption numbers (line length, reading speed) are conventions from one style guide, not engine rules.
- Nothing replaces testing with disabled players.

## Related skills

- `gamedev-ui-hud` (not published yet) for HUD and menu layout.
- `gamedev-controller` (not published yet) for gamepad handling and glyphs.
- [gamedev-camera](https://github.com/cbevss/gamedev-camera-skill) for shake, field of view and motion comfort.
- `gamedev-npc-dialogue` (not published yet) for dialogue and voice timing.

## Contributing

Corrections backed by primary documentation are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md), and [SECURITY.md](SECURITY.md) for private reports.

## License

[MIT](LICENSE). The explanations and code are original. The sources in [references/sources.md](references/sources.md) remain under their owners' terms.
