# Implementation plan | DECODIFY 2.0
Status: planning only. No V2 code changed. Existing source candidate is the baseline. Use small integration loops; do not promise a commercial five-hour campaign within a two-hour build.

## 1. Approach selection
A: stretch the current five maps — fastest but repetitive and no real persistence; reject. B: rewrite engine — high compliance and integration risk; reject. C: retain Phaser starter and existing physics/registry, build modular campaign systems and authored interconnected rooms — selected. Preserve current release separately. User has delegated implementation choices; proposed design should be checked against the official PDF before changing the code.

## 2. Ownership and files
| Owner | Existing files | New proposed files and responsibilities |
|---|---|---|
| A world/persistence | `src/types.ts`, `src/levels/worlds.ts`, `src/systems/LevelManager.ts`, `src/systems/SaveManager.ts`, `src/scenes/GameScene.ts` (sole integration owner) | `src/campaign/types.ts`, `src/campaign/rooms.ts`, `src/campaign/graph.ts`, `src/campaign/CampaignState.ts`, `src/campaign/SaveV2.ts`, `src/systems/RoomTransitions.ts`, `src/entities/RoomDoor.ts`, `src/entities/SeasonGate.ts`, `src/levels/rooms/**/*.json`, `scripts/validate-campaign.ts` |
| B gameplay | `src/entities/Player.ts`, `src/content/player.ts`, `src/config/physics.ts`, `src/systems/InputManager.ts`, `src/entities/Enemy.ts`, `src/entities/enemies/EmberEnemy.ts`, `src/entities/enemies/Guardian.ts` | `src/combat/CombatRules.ts`, `src/combat/MoveCatalog.ts`, `src/combat/CombatController.ts`, `src/combat/ProjectilePool.ts`, `src/combat/EnemyBrain.ts`, `src/combat/BossBrain.ts`, `src/content/enemies/*.ts`, `src/content/bosses/*.ts`, `src/systems/SeasonResonance.ts`, `src/ui/EnemyHealthBar.ts`, `src/ui/BossHealthBar.ts` |
| A narrative | `src/entities/Npc.ts`, `src/entities/EmberRelic.ts` | `src/narrative/DialogueEngine.ts`, `src/narrative/QuestEngine.ts`, `src/narrative/CutsceneDirector.ts`, `src/narrative/MemorySession.ts`, `src/content/story/*.json`, `src/ui/DialoguePanel.ts`, `src/ui/JournalPanel.ts` |
| B progression/polish | `src/systems/GameState.ts`, `src/scenes/HudScene.ts`, `src/core/background.ts`, `src/core/animations.ts`, `src/content/emberAssets.ts`, `src/systems/EmberAudio.ts` | `src/items/ItemCatalog.ts`, `src/items/InventoryRules.ts`, `src/items/ShopRules.ts`, `src/ui/InventoryPanel.ts`, `src/ui/ShopPanel.ts`, `src/ui/MapPanel.ts`, `src/ui/SettingsPanel.ts`, `src/audio/MusicDirector.ts` |
| A menu | `src/scenes/BootScene.ts`, `src/scenes/LevelSelectScene.ts`, `src/scenes/ResultScene.ts`, `src/scenes/PauseScene.ts` | `src/scenes/CutsceneScene.ts` if director overlay insufficient, `src/scenes/CreditsScene.ts` |
| Both QA | `tests/`, `scripts/`, `README.md`, `docs/release/` | `tests/campaign/*.test.ts`, `tests/combat/*.test.ts`, `tests/narrative/*.test.ts`, `tests/e2e/campaign.spec.ts`, `docs/v2/` evidence and release notes |

File names for new modules are proposed, not existing. Use actual starter alias/config patterns; avoid redundant classes if a current module already owns the responsibility. A owns `GameScene` and shared contracts; B supplies interfaces for integration. No simultaneous edits to shared files.

## 3. Checkpoint workflow
Each checkpoint: write acceptance test first; record failing result when executable; implement minimal logic; run focused tests; run full `npm run check` and E2E appropriate to change; inspect screenshots/actual gameplay; fix regressions; commit and package source ZIP excluding dependencies/secrets; append changed files, commands, results, blockers, known gaps. No claim of pass without executed output. Keep prior checkpoint intact. Include checksums and build version in release manifest. Browser test required for mechanics/visual claims. If a gate fails, fix or stop progression; don't hide the error. No external services needed.

### CP0 Baseline (half day–1 day estimate)
1. Extract prior source in new directory. Record SHA256 ZIP and versions. Create Git baseline and branch `v2/campaign`.
2. `node -v`, `npm ci`, `npm run check`, `npx playwright install chromium`, `npm run test:e2e`. Run dev server and play V1. Save logs/screenshots. Resolve npm/dependency/type/runtime issues before extending.
3. Inspect existing collision, save and event contracts; write baseline regression tests for old controls and U. Package CP0 only after recording actual status.

### CP1 Campaign foundation (2–4 working days estimate)
1. Write tests for V1 migration, malformed save, duplicate collection, isolated judge profile, unknown gate ID, graph cycles, reachable mandatory milestones.
2. Implement save v2 and `CampaignState` as single source of truth. Preserve old best-score data without falsely granting story completion.
3. Introduce room graph and room loader; make 3 connected Frostfall rooms with two-way doors. Use explicit spawn IDs, transition guard, fade; retain health/inventory, clear transient objects. Create checkpoint and respawn transaction.
4. Implement data-driven gate requirements and a permanent Frost Sigil test fixture (not production free reward). Confirm missing key denies and acquired key opens both directions where designed.
5. Preserve official chapter registry/goal requirements and U. Tests: chapter preview prerequisites, no contamination of normal save, reload at valid checkpoint. Run gates; export CP1.

### CP2 Combat + economy (3–6 working days estimate)
1. Test move damage, once-per-attack collision, resource/cooldowns, heal cancellation, invulnerability, enemy HP, one-time drop, shop transactions and inventory capacities.
2. Implement move catalog, hitbox lifecycle, charge, damage and healing; add slash/combo/up/down, dash, then bolt, charged slash and parry; unlock timing as PRD. Add distinct AI for Frostling and Wisp first; Frostling lunge and Wisp projectile verified in browser.
3. Add HP bars on enemies, phase-aware boss bar, stagger, hit feedback. Create Frost Warden with four patterns and deterministic recovery. Add safe boss checkpoint, arena and reward.
4. Coins, consumable quick slots, inventory, shop, permanent key reward. Test insufficient balance, no duplicate pickups on restart, death retaining keys.
5. Run focused+full checks, browser combat clear, CP2.

### CP3 Narrative vertical slice (3–5 working days estimate)
1. Test dialogue conditions, branch/quest actions, skip idempotence, mid-transition restart, memory return and story reward persistence.
2. Create Sella dialogue graph and village quest; unique services, portrait, objective journal and one-time reward. Implement cutscene timeline + cleanup.
3. Build prologue, interactive Bell Tower memory and post-Warden scene. Add cinematic camera controls, subtitles, accessible skip, safe autosave.
4. Seasonal Resonance toggle: tagged ice gate and reversible frozen stream, occupancy checks. Integrate Frost Sigil door and Dash Core unlock. Test no softlock.
5. Record one complete beginning-to-boss-to-next-chapter run. CP3 is recommended contest-quality vertical slice; not five-hour game.

### CP4–CP7 Regional content (roughly 3–7 working days per region, may overlap)
For each new biome: room graph/layout greybox; unique local puzzle and ability gate; 2–3 original enemy behaviors; character service/quest; playable memory; boss patterns and phase; resource tuning; art and audio; offline playthrough. Add Whisperwood then Crystal, Forge then Sky. Keep all prior chapters reachable. For each: write graph and gameplay rule tests, implement, E2E traverse, complete boss blind, revisit prior gate, measure duration, export CP4/5/6/7. Add final Engine puzzle and epilogue in CP7. Never generate room count purely by copying maps.

### CP8 World completion and production polish (1–3 weeks estimate)
Build optional rooms, shortcuts, map pins, shops, equipment, side quests, soundtrack, additional sprite poses and animations, cutscene portraits, accessibility, controller/touch, postgame mode. Use visual regression screenshots and blind playtests. Adjust pacing after each test. Content lock once all main paths playable. Collect actual first-time play duration and investigate repetitive segments, then cut or improve them; do not slow game artificially.

### CP9 Release verification (several working days estimate)
Fresh clone, install, official check, e2e, production preview, network-offline after assets loaded, all stages including U, manual complete campaign, saves through reload/death, performance capture, credits/README and real demo recording. Package source, optional verified dist, docs and SHA256. Release only if critical gates green; otherwise label candidate and disclose failures.

## 4. Hackathon contingency (if deadline remains)
Full target campaign is incompatible with a remaining 2-hour sprint. Deliver focused slice rather than low-quality fake content: 0–15m baseline; 15–40m quest/key/inventory; 40–65m combat variants and enemy HP; 65–90m Frost Warden + one midlevel memory cutscene; 90–120m integrate and verify. This is an aspirational 2-hour sprint, not a promise; protect official final 45m for check, README, recording and submission if the contest clock requires it. Do not disable starter stages or U. If baseline is broken, fix it before adding systems. Longer full-campaign schedule is approximately 6–12+ weeks for two developers with substantial reuse/AI assistance, highly dependent on actual art/content production, QA and experience; no guaranteed date. Re-estimate after CP3.
