# Testing

Contents: [Limits](#limits) · [Automated checks](#automated-checks) · [Concrete test designs](#concrete-test-designs) · [Manual and player testing](#manual-and-player-testing) · [Acceptance criteria](#acceptance-criteria)

## Limits

Passing a checker is not certification and does not show that disabled players can play the game. The core tools are screening aids built from published definitions. The flash analyser is an approximation of the WCAG definition (per-pixel peak and valley tracking, then two area tests: transitions of the whole frame, and pixels that each flash too often), not an implementation of any certified analyser; it does not model HDR, eye movement or individual sensitivity. The colour simulation is one published model of dichromacy. Contrast ratios say nothing about legibility of fonts, glare or small sizes. Screen reader behaviour depends on platform, version and reader. Recruit players with the relevant disabilities, pay them, and act on their findings. Treat legal or platform compliance as a separate question for the publisher.

## Automated checks

| Check | Input | Failure means | Tool |
|---|---|---|---|
| Contrast | Foreground and background colours of every text style and UI state, including disabled and focus | Ratio below 4.5 (text) or 3 (large text, components) | `contrast`, `checkContrast` |
| Palette distance | Semantic colour table | Pair closer than the threshold in any view | `palette`, `paletteReport` |
| Captions | Cue files for every language | Overlap, speed, lines, width, empty, order | `captions`, `checkCues` |
| Bindings | Default binding table and sample rebinds | Conflict, reserved key, missing required action, wide chord | `bindings`, `checkBindings` |
| Flashing | Captures of all cutscenes, trailers, scripted effects, at output resolution | More than three flashes in a one-second window over the area limit | `flash`, `FlashAnalyzer` |
| Text scale | Layout at min and max scale, longest strings | Overflow or clipped controls | Engine layout tests plus `fitsAfterScale` |
| Reduced motion | Scene capture with the setting on | Any motion source still active | Engine test hooks reading each gate |
| Screen reader tree | Dump of nodes per screen | Unnamed controls, wrong role, off-screen frame | Engine dump, platform inspection tool |

## Concrete test designs

1. **Contrast regression.** Export every text style and background from the UI theme; assert ratio at least 4.5 (or 3 for large). Include semi-transparent panels composited over the darkest and lightest scene colours (`over`, `worstCaseContrast`).
2. **Palette distance.** For each semantic set (teams, rarity, status), run `paletteReport` at 10 and keep the report as an artefact. Fail on any pair. Verify the checker can fail: include a deliberately bad red and green pair in a fixture.
3. **Flash capture.** Record the build at output resolution and frame rate, convert to raw RGB (`ffmpeg -i clip.mp4 -vf scale=256:144 -f rawvideo -pix_fmt rgb24 clip.rgb`), run `node scripts/a11y-audit.ts flash clip.rgb --width 256 --height 144 --fps 60`. Keep known-bad and known-good clips as fixtures. Re-run after every change to lightning, explosions, UI flashes or post-processing. Unit fixtures in the repository: 6 Hz and 4 Hz strobes fail, 3 Hz passes, a 2 percent area strobe and low-contrast strobes do not count.
4. **Caption lint.** `a11y-audit.ts captions file.srt` per language with that language's limits; fail on any finding. Add a screenshot test of the longest cue per language at maximum text scale.
5. **Binding matrix.** For each default binding table, run `checkBindings` with the real context tree and reserved keys. Property test: apply random rebinds through `rebind` and assert no conflicting pair remains without an error.
6. **Text scale sweep.** Render each screen at 80, 100, 150 and 200 percent with the longest localised strings, assert no element's bounds leave the safe area and no interactive element is covered.
7. **Motion gate.** With `reduce motion` on, run a scripted camera tour and assert camera shake amplitude, head bob and FOV change are exactly zero (not just small).
8. **Screen reader smoke.** Per platform, script the screen reader (or follow a manual script) through title, settings, start game, pause, quit; assert every focus stop has a name and a role, order matches visual order, and every action reachable by touch is reachable by the reader.
9. **Settings persistence.** Save settings, update the build, load: values and bindings survive; unknown fields are ignored; a corrupt file falls back to defaults without losing the whole profile.
10. **Hostile input.** Oversized caption files, binary junk, huge frame dimensions: the tools return errors without crashing (covered by `tests/audit.test.ts`).

## Manual and player testing

- Simulated vision (platform or editor tools) is a quick pass; it is not a substitute for colour-blind or low-vision players.
- Turn off the monitor and play with a screen reader for menu flows; then ask a blind player to do the same.
- Play one-handed, with a single switch emulation, and with an adaptive controller where you have one.
- Play with the sound muted and captions only; ask a deaf or hard-of-hearing player to review the caption content and timing.
- Photosensitivity: expert review of flashing content before release and a clear off switch; never test by asking a susceptible person to watch hazardous content.
- Collect feedback in a way disabled players can use, and publish a list of known gaps.

## Acceptance criteria

| Area | Measurable criterion |
|---|---|
| Contrast | All text styles at least 4.5:1 (3:1 large text and UI components) on worst-case backgrounds |
| Colour | No semantic pair below the chosen delta E in any simulated view, and each state has a non-colour cue |
| Controls | Every gameplay action rebindable on every device; zero unresolved conflicts; no required simultaneous inputs above two without an alternative; hold-versus-toggle for every sustained action |
| Captions | Zero `checkCues` findings per language; subtitles on by default or prompted at first run; size, background and speaker options present |
| Text | Scale range at least 80 to 200 percent without clipping at the longest localised strings |
| Motion | Reduce motion removes every listed motion source exactly; setting defaults from the OS where available |
| Flashing | Captured analysis passes for all content; reduce-flashing option present; expert review recorded |
| Screen reader | Menus navigable with the target platform's reader, every control named, order matches visual order |
| Documentation | Feature list and known limits published without overclaiming |
| Players | At least one test session per major need with affected players, findings triaged |
