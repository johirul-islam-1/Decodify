# V2 test, asset and release specification
## A. Tests before release
| ID | Test | Pass condition |
|---|---|---|
| T01 | Clean `npm ci` + `npm run check` | exit 0, original verifier untouched |
| T02 | `npm run test:e2e` | actual browser tests exit 0 |
| T03 | All registered chapters via U | no absent prerequisite/locked entry; normal save unaffected |
| T04 | Main campaign fresh save | every chapter/mandatory gate reachable and final credits |
| T05 | Graph validator | duplicate/invalid IDs, bad exits, impossible prerequisite cycles rejected |
| T06 | Room transition | correct spawn, no duplicate transitions, state preserved |
| T07 | Keys | no sale, drop, use duplication or loss on death |
| T08 | Economy | exact wallet and inventory transactions, insufficient funds rejected |
| T09 | Healing | proper resource use, cap, interrupted cast, no double application |
| T10 | Attacks | input, direction, combo window, cooldown, unlock, damage once |
| T11 | Enemy AI | each pattern readable, dodgeable, state cleanup and HP bar correct |
| T12 | Bosses | every individual pattern, phase transition, fair safe route, clean retry, reward once |
| T13 | Seasonal gates | reversible safe mode, no player entrapment, reset works |
| T14 | Dialogue and quest | each NPC changes by flags, journal persists, rewards once |
| T15 | Cutscenes | play/skip/replay produce same required flags; no stuck input/camera/audio; pause/restart handled |
| T16 | Flashback | return exact room/spawn/health/inventory; no duplicate rewards |
| T17 | Save | v1 migration, corruption, quota denied, refresh, resume, death, multiple profiles |
| T18 | Offline | no external requests needed for campaign; failure of optional video handled |
| T19 | Accessibility | keyboard, readable UI, reduced motion, subtitles, no color-only hazard cues |
| T20 | Performance | record FPS/frame times and memory across long room revisit/restart sessions; 60fps target not guaranteed |
| T21 | Pacing | >=3 blind first-time playtests; record active campaign times, deaths and reasons; target about 300m, not padded |
| T22 | Art/audio | missing asset checks, no malformed sprite frames, correct pivots, consistent mix and credits |
| T23 | Production preview | `npm run build`, `npm run preview`, no console errors on verified paths |
| T24 | Final package | `unzip -t`, checksum, clean repo without node_modules or .env.local, 2–5m actual demo |

### Evidence policy
Per checkpoint capture command, runtime version, exit code, logs, screenshots, actual manual steps and observed outcome. Mark `PASS`, `FAIL`, `BLOCKED`, `NOT RUN` distinctly. Test suite pass never proves absence of bugs; manual blind playthrough cannot be replaced by static map validation. No simulated or fake demonstration. P0 blockers: crashes, softlocks, save corruption, inaccessible mandatory key, unavoidable boss damage, stuck cinematic, broken U/check, missing attribution. P1: combat imbalance, performance stutter, incorrect animation, confusing objective. P2: optional polish.

## B. Art production delta
Reuse original PNG atlases and 134 runtime exports as foundation; inspect and slice manually where needed. Existing boss atlas has key poses, not full polished attack animation sequences. New art must be generated/drawn and reviewed; do not claim it already exists. Hero: idle/run, ascent/fall/land, slash1/2/3, upward/downward, charge, parry/counter, bolt, burst, dash, wall cling, double jump, heal, hurt/death, interaction, both Lantern modes. Target 4–8 frames per basic motion, 6–12 for key combat actions; use consistent canvas and foot pivot; split weapon effects from body. Each 15 enemy type needs idle/move/tell/attack/recover/hurt/death, projectile or hazard as appropriate. Five bosses require individual telegraph/active/recovery/phase/stagger/defeat animations; large sprites with independently authored hitboxes. NPC portraits for six existing/new supporting roles, speaking and idle variants; expression states (neutral, fear, regret, relief). Five biome tile sets, four parallax layers per biome, unique room landmarks, ice/heat variants, gate states, bridges, gears, foliage, foreground. Cutscene art: old kingdom before fracture, child Kio, young Sella, Ivor bypass, guardian sacrifice, corrupted seal, epilogue shoot; layers for in-engine pan/zoom and actor motion. UI: coin/charge/HP indicators, enemy bars, five boss plates, map/quest/item icons, inventory grid, settings panels, subtitle box. VFX: telegraph shapes, directional slashes, healing, freeze/thaw, parry, hitstop, projectile and boss phase effects. Audio: biome loops, boss themes, memory motif, ambient and combat SFX. Keep attribution/provenance for each original generated or licensed asset in README and asset manifest.

## C. Manual judge demo route (real recording only)
0:00–0:30 prologue and purpose; 0:30–1:15 Sella quest and Lantern seasonal puzzle; 1:15–2:00 enemy attacks, HP, healing, coins/shop; 2:00–2:50 boss and reward unlock; 2:50–3:30 show map/room transition and memory cutscene; 3:30–4:30 code, tests, save/graph; 4:30–5:00 U unlock and close. Show only implemented features. If AI omitted state offline no runtime AI. Verify final video duration 2–5 minutes and README credits.

## D. Packaging
`Decodify_V2_CP0_Baseline.zip`, `CP1_World_Save.zip`, `CP2_Combat_Economy.zip`, `CP3_Narrative_Slice.zip`, `CP4_Whisperwood.zip`, `CP5_Crystal.zip`, `CP6_Forge.zip`, `CP7_Citadel.zip`, `CP8_Content_Polish.zip`, `CP9_Release.zip` are proposed future checkpoint names, NOT files produced by this planning task. Each contains source, versioned content, docs, test evidence, asset manifest, no secrets and no node_modules. Current delivery is design docs only.
