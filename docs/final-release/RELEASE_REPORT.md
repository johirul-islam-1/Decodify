# Decodify — The Last Ember | Final Judge Edition

**Historical merge report:** superseded for audio and rope handling by [ROPE_AUDIO_HOTFIX.md](ROPE_AUDIO_HOTFIX.md). The new build removes spoken voices and passes 78 tests.

## Merge and scope
- Base: teammate's submitted Decodify source archive (15 authored room maps, Combat 2.0, narrative, inventory/shop, quest system, local procedural score). The previous V2 art atlas originals are byte-identical to the assets in the teammate archive. Prior V2 design documentation is preserved under `v2-design/`.
- New: active boss pursuit, live HP geometry above the painted frame, proximity health bars, auto NPC dialogue and world pause, clear objective and explicit gated stage exits, mandatory boss keys and local puzzle/story flags, milestone enemy loot, rare guardian equipment, 22 rope entities across subrooms, offline character voices (108 clips), dialogue close button, cutscene choice hints, judge preview handling.
- Original verifier is byte-identical to teammate ZIP. No dependencies added. Source archive excludes node_modules, dist, reference video, Git metadata and local environment secrets.

## Verification (executed)
- `npm run check`: PASS. Identity, secret scan, 15 level validations (0 warnings), strict TypeScript, 75/75 unit tests in 9 suites, Vite production build all passed. Full output: final-check.txt. Vite reports a nonblocking large bundle warning.
- Teammate baseline: 70 tests passed. Added five focused campaign/pursuit/loot tests.
- Voice manifest checked: 108 local OGG files exist. All ten previous V2 art atlases found byte-identically in teammate asset tree.
- Browser execution: BLOCKED by environment Chromium managed URL policy (ERR_BLOCKED_BY_ADMINISTRATOR on localhost). New Playwright regression specifications included but not executed here. No claim of browser pass or verified 30-minute playthrough. Manual end-to-end play and audiovisual assessment remain required.

## Music / voice attribution and licensing
- Biome, boss, title, memory and ending music: teammate's supplied procedural Web Audio implementation, retained. Sound effects: teammate's synthesized AudioManager. Original Pack A PNGs: project-provided AI-assisted original artwork.
- 108 local English synthetic spoken dialogue clips generated from the project's own script using eSpeak, encoded as OGG with FFmpeg. Voice styles differ by character; they are synthetic, not human actors. No network calls required. Browser autoplay/mute rules still apply. Subtitles remain available. Rebuild optional: `python3 scripts/generate-voice.py` after installing espeak and ffmpeg and npm dependencies.
- External music candidate: Ruhinre, “Whispers in the Fog,” OpenGameArt, CC0 (https://opengameart.org/content/whispers-in-the-fog). Attempted download failed due to environment DNS/network restriction; NOT bundled or used. No downloaded third-party music is represented as included. Do not use Hollow Knight's original audio or art.

## Judge walkthrough (target 30 minutes; estimate, not measured)
1. New Journey / prologue, Frostfall bell tower memory and Frost Warden — 6 min.
2. Whisperwood: grove, canopy and roots; 3 nodes, Rootbound Beast — 6 min.
3. Crystal Depths: memory shrines and archive revelation, Sentinel Prime — 6 min.
4. Ember Forge: workshop confession and conduits, Forge Warden — 6 min.
5. Sky Citadel: Pale Keeper, Season Engine two-mode puzzle, final memory and ending — 6 min.
Use `E` at gates, `M` map, `N` journal, `I` inventory. `W/S` near ropes; `T` changes Kindle/Preserve. Normal story begins via New Journey, not the U shortcut.

## Release gate on the user's PC
`npm ci && npm run check` then `npx playwright install chromium && npm run test:e2e`. Verify actual movement, HP depletion, modal freeze, ability unlock, inventory effects, all room routes, checkpoint restoration, boss difficulty and full 5-chapter ending. Record 2–5 minute submission demo. Prior 5-hour 51-room campaign design preserved as design, not implemented in full. In-engine story panels and memory choices, not prerecorded cinematic video. No commercial-quality or bug-free guarantee.
