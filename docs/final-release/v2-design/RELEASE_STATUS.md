# Release status — Judge Edition source candidate

## Evidence
- Offline content audit: original starter validator, five maps, 202 object references, 134 PNG dimensions and preload references, syntax diagnostics for 57 TypeScript files, identity, U shortcut source check, secret pattern scan. This is not full project typechecking or gameplay execution.
- Strict TypeScript compilation of the framework-free campaign rules; three independent rule tests exercise progression, keys, modes, resource caps, purchases, pickups and equipment.
- Official `npm run check`, full project typecheck and Playwright attempted: blocked because dependencies are not installed. Registry DNS resolution failed in this environment. No runtime or full compilation pass claimed. See evidence logs.
- Original `scripts/verify-submission.ts` unchanged. No network/API required in game. No `node_modules` or `.env.local` included.

## Requirements tracking
R1 title identity preserved; R3 maps expanded; R4 seasonal interactions and custom combat/entities implemented in source; R5 feedback/UI/audio improvements in source; R6 README updated. R2 actual playable build and R7 official check, full playthrough and 2–5 minute video still require local verification. U remains unchanged.

## Scope decision
The five-hour master plan remains in full in this package. This edition compresses main-story beats into five longer maps with 39 named landmarks, not 51 independent rooms. All five main bosses, 15 narrative scenes, 15 enemy profiles, major progression seals, core combat moves and item economy are represented in source. Not all full-design content is implemented: see JUDGE_GUIDE.md. No measured 20-minute playthrough, zero-bug or commercial-quality guarantee. Actual boss balance and reachability require manual testing. The previous V1 ZIP remains a rollback checkpoint.

## Local release gate
Use a fresh extraction, Node 22.12+, `npm ci`, `npm run check`, `npm run test:e2e` (after installing Chromium). Manually play all five chapters in order and with U shortcuts. Verify every required resonance node, save hearth, each boss, item use, gate and cutscene. Time the full route. Record official video only after passes. Do not submit this as verified until those checks succeed.
