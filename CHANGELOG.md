# Changelog

## [1.0.0] - 2026-12-14

- Skill workflow, decision tables and non-negotiable rules for game accessibility: remapping, alternative input, subtitles and captions, colour vision, text scaling, screen reader support, reduced motion, photosensitivity, difficulty assists and testing.
- References for architecture, implementation, engines (Unity 6.3, Unreal 5.9, Godot 4.8, web and Three.js, Bevy), compatibility, performance, troubleshooting, testing and sources, with checked API names and flash thresholds taken from WCAG 2.2.
- Tested TypeScript core: WCAG contrast, colour vision simulation with CIEDE2000 palette distance, a flash analyser with runtime limiter, subtitle line breaking, retiming, lint and SRT parsing, binding conflict checks, text scale helpers.
- Audit script `scripts/a11y-audit.ts` for contrast, palette, caption, flash capture and binding checks, with exit codes and hostile-input handling.
- Engine examples: Godot 4.8 settings autoload (syntax-checked), web helpers (type-checked), Unity 6.3 screen reader and rebinding example (untested).
- Evals with triggers and four tasks, including a misleading-premise case.
