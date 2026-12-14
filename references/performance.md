# Performance

Budgets here are illustrative targets, not measurements, unless stated. Measure on the lowest target device.

| Feature | Cost driver | Illustrative target | How to measure |
|---|---|---|---|
| Caption view | Layout of text per cue change, not per frame | Update only when the active cue text changes; no allocation per frame | Profiler: allocations and layout passes per frame with a 60 s dialogue scene |
| Cue lookup | `activeCues` binary search | O(log n) per frame with a short backward scan; no list scan | Benchmark with 10,000 cues |
| Line breaking | `breakLines` dynamic programme, O(tokens squared) per line set | Run at load or build time, cache per language; never per frame | Time a full localisation pass in CI |
| Accessibility tree | Rebuilding nodes and frames on every layout change | Update frames on geometry change only; Godot `updates_per_second` throttles updates; Auto mode skips work when no assistive app is active | Profile menu open and resize with a screen reader on |
| Colour palette checks | Simulation per colour pair | Editor or CI only; trivial at runtime for under 50 colours | Time `paletteReport` on the full palette |
| Flash analysis | One pass over every pixel per frame | Offline, on downscaled capture (for example 256 by 144 or lower): cost scales with pixel count times frames; this repository did not time it | Time the audit script on a representative capture |
| Text scaling | Re-layout at scale change | Only on setting change; avoid text mesh regeneration each frame | Count layout rebuilds when dragging the slider |
| Text to speech | Platform speech engines allocate and may stall | Queue short strings; interrupt old speech; do not speak per frame | Check hitches when speaking during gameplay on target hardware |
| Reduced motion | Branches that skip effects | Reduces cost as a side effect; keep the gates free of per-frame allocations | Frame time with the option on and off |

Memory: a flash analyser keeps several float buffers the size of the frame (about 74 bytes per pixel in the core); a 2048 by 2048 capture is about 310 MB, so the script caps dimensions there and expects downscaled input. Downscaling averages away small high-contrast regions, so pick a scale that keeps the area criterion visible: at 1024 by 768 the area limit is about 21,800 pixels; scaling to 256 by 192 makes it about 1,400.

Measuring downscale error: compare results at full and downscaled resolution on a few known-bad clips and keep the lowest resolution that still fails them.
