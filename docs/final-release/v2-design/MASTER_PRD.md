# DECODIFY | THE LAST EMBER
## Version 2.0 — story-driven metroidvania production specification
**Status:** Proposed design, not implemented. **Date:** 2026-12-08. **Platform:** browser, Phaser 3.90 / TypeScript / Vite; keyboard-first, gamepad/touch as secondary targets.

## 1. Product goals and boundaries
Build an original five-chapter campaign in Elarune starring Kio, the Ember Lantern, the ancient Season Engine and the mysterious Pale Keeper. The player should understand their immediate purpose without reading optional lore, yet discover deeper mysteries by exploring. Every biome introduces a distinct gameplay verb or rule. Target five hours for a first-time main-story playthrough, with optional content additional. This is a design budget, not measured duration; calibrate by blind playtests. No forced grinding, repetitive corridor padding, or artificial boss HP inflation. Preserve DECODIFY identity and the U judge shortcut. No copied franchise assets or runtime network requirement. Commercial Hollow Knight parity and zero bugs cannot be guaranteed. Full scope requires substantially more development than a two-hour or five-hour hackathon build.

### Pillars
1. Explore: interconnected rooms, return paths, secret landmarks and meaningful upgrades.
2. Decode: use recovered memories to understand and alter seasonal mechanisms.
3. Fight: learn telegraphs, combine moves, manage warmth, recover by earned opportunities.
4. Care: NPCs change their behavior and services in response to story events.
5. Discover: compelling main plot, optional clues, ambiguous final revelation.

### Existing source audit
Inspected the available V1 source at `/mnt/data/work/Decodify`. Five maps have widths 64, 68, 72, 76, 72 tiles and height 17. `Npc.ts` cycles lines with a bubble and timer. `EmberEnemy.ts` has shared flying/patrol/charging logic across six visual types; the art does not equal six distinct combat systems. `Guardian.ts` has two alternating attacks, one recovery vulnerability state and ten HP; `GameScene.ts` already draws a basic boss bar. `GameState.ts` tracks coins, score, lives and level counters; `SaveManager.ts` persists unlocks and best scores, not a campaign inventory. V2 must extend these rather than misrepresent V1 as complete. Full V1 browser verification was previously blocked by dependency installation; re-establish baseline before editing.

## 2. Narrative bible
### Canon and proposed additions
Keep original hero, setting, central relic, machine, winter guardian and mystery ending. New supporting details proposed here: Kio was a junior apprentice who survived the Engine fracture; Sella hid Kio and the Lantern; Ivor helped build a dangerous bypass; Aerin witnessed winter protect living roots; Echo is a fragmented recording of an apprentice's memories, not necessarily a living person. An unknown presence beyond the Engine is called the Hollow Thaw (working name). These additions are design decisions, not earlier approved canon. No definitive identity for the presence is revealed.

### Story acts
**Prologue — The Night the Bells Stopped.** A 45–75 second in-engine sequence shows the bells ringing in the old kingdom, the Engine cracking and the guardian sealing a door. A gloved hand pushes a lantern toward a child; cut to Kio waking in snow. Player learns walk, jump, strike and Kindle. Immediate objective: find Sella and restore the village hearth.
**I — Frostfall Kingdom: The False Enemy.** Sella sends Kio to the bell tower for the Frost Sigil. Frozen citizens and broken bridges make the consequences tangible. A short playable memory shows the Frost Warden guarding evacuating villagers before becoming trapped in his oath. Defeat him; the Sigil opens the northern gate and awakens Dash Core. Sella now questions her original assumptions.
**II — Whisperwood: Life Under Ice.** Aerin asks Kio to rescue three living roots, each found through distinct puzzle or combat encounters. An interactive flashback shows the guardian choosing to freeze a root before a dark thread could spread. Defeat Rootbound Beast, obtain Root Sigil and Rootstep (wall cling/jump on tagged walls). Choose which optional village route to thaw, with reversible world effects. Aerin later sells healing supplies.
**III — Crystal Depths: The Broken Memory.** Echo guides the player through recordings in nonchronological order. Decode three resonant symbols to reconstruct the fracture. Kio recognizes their own hand carrying the Lantern. Defeat Crystal Sentinel Prime; recover Memory Shard, Echo Sight and double jump. Reveal that Ivor opened the bypass before the Long Winter; winter was a response. Return to Frostfall or Whisperwood via shortcuts for additional truths.
**IV — Ember Forge: The Cost of Repair.** Ivor admits the bypass was meant to save failing harvests. The Forge operates on dangerous timed valves and rotating lifts. Kio must restore three conduits using both cold and heat. A playable memory from Ivor's viewpoint shows his failed decision; it is a controlled short vignette, not a separate full character system. Defeat Forge Warden; obtain Forge Key and upgraded Lantern. Repair the lift to Sky Citadel, not the Engine itself.
**V — Sky Citadel: Winter Was the Lock.** The Pale Keeper first asks Kio to leave the seal intact. Through a memory, the player sees the guardian sacrifice their warmth to freeze the fracture. Defeat the guardian in a three-phase battle. At the Engine, perform a final playable sequence: freeze the fractured conduit, kindle the intact one, then insert the five seals. Partial restoration produces thawed snow near the hearths, but the sealed chamber pulses in an unfamiliar rhythm. Echo speaks a line that only Kio should remember. End with a distant bell ringing from behind the sealed door. No final explanation of the deeper force.
**Epilogue.** Return to changed Frostfall; NPCs react to decisions. A small green shoot is the visual payoff. Postgame exploration and boss rematches remain possible.

### Character matrix
| Character | Motivation | Gameplay service | Change by chapter |
|---|---|---|---|
| Kio | Learn origin and save survivors | Player, relic decoding, combat | Uncertainty → agency → restraint |
| Sella | Protect Kio; conceal dangerous past | Tutorial, journal, quest hub, hearth | Fear of guardian → admission → reunion |
| Aerin | Preserve the roots | Healing shop, root quest, shortcut | Distrust → alliance |
| Echo | Reassemble memory | Flashback replay, glyph clue | Incomplete → contradictory → mysterious |
| Ivor | Atone for bypass | Weapon upgrade, gear puzzles | Evasion → confession → repair |
| Pale Keeper | Contain corruption | Boss, final dilemma | Threat → tragic protector |
| Tavi (new) | Map abandoned routes | Maps, travel pins | Moves into newly safe hubs |
| Brann (new) | Rebuild trade | Shop, equipment | Expands stock after bosses |

### NPC implementation contract
Stable NPC IDs, portrait and animation, dialogue graph nodes with speaker/text/conditions/effects, unique service interaction, quest state, one-time rewards and persistent event flags. Mandatory clues cannot be lost due to NPC absence: journal records them, and fallback interaction remains. Interaction selects nearest eligible object and never triggers a damaging pulse simultaneously. Dialogue has typewriter toggle, advance, skip, and clear objective. Main-story dialogue concise; optional lore branches deepen character. Example Sella nodes: FIRST_MEET -> HEARTH_RESTORED -> WARDEN_DEFEATED -> ENDING; Aerin uses ROOTS_RESCUED flags; Ivor opens upgrade menu after first conversation. No runtime AI needed.

## 3. World structure and content budget
Five registered chapter IDs 1-1 through 1-5 remain visible in judge menu. Inside chapters, load multiple named rooms with stable IDs and explicit doors. Campaign uses one shared save; chapter completion is recorded at boss/relic milestone, not at every doorway. Revisit earlier rooms after acquiring abilities. Keep one reachable official goal/milestone per registered stage; extend validators and tests without weakening official check. Internal room data may use a distinct schema/loader to avoid falsely treating every doorway as a stage goal.

```
Frostfall Hub <-> Bell Tower <-> Whisperwood <-> Crystal Depths
     ^                  |           ^              |
     |          sealed old aqueduct +-- Echo bridge+
     +----------- repaired lift -- Ember Forge <---+
                                       |
                                  Sky Citadel
                                       |
                                  Season Engine
```

Target pacing: Prologue 8m; Frostfall 45m; Whisperwood 50m; Crystal 60m; Forge 65m; Sky 65m; epilogue 7m = 300m. Include expected exploration, puzzles, battles, learning and narrative; no required repeated deaths. Optional quests, secret rooms and boss rematches excluded. Room counts below are full-release targets, not shipped content.

| Chapter | Main-path rooms | Optional rooms | Core rhythm |
|---|---|---|---|
| Frostfall | 7 | 2 | 3 exploration, 1 tutorial, 1 puzzle, 1 NPC, 1 boss |
| Whisperwood | 8 | 2 | vertical exploration, three root tasks, chase, boss |
| Crystal | 8 | 3 | branching shafts, resonance puzzle, playable memory, boss |
| Forge | 8 | 3 | timed machinery, valve routing, lift, boss |
| Citadel | 8 | 2 | ascent, elite encounters, memory, guardian, Engine |
| Total | 39 | 12 | 51 authored room nodes |

### Room manifest (proposed)
- Frostfall F01 awakening, F02 village/hub, F03 frozen bridge, F04 buried watchtower, F05 bell mechanism, F06 Warden approach/memory, F07 Warden arena; F08 sealed crypt, F09 aqueduct shortcut.
- Whisperwood W01 root entrance, W02 Aerin grove, W03 canopy climb, W04 frozen roots, W05 spore marsh, W06 root switch maze, W07 refuge/chase, W08 Beast arena; W09 upper nest, W10 Echo bridge.
- Crystal C01 descent, C02 Echo shrine, C03 prism shaft, C04 mirror tunnels, C05 chamber of records, C06 playable fracture memory, C07 resonance vault, C08 Sentinel arena; C09 hidden archive, C10 dark aqueduct, C11 crystal mine.
- Forge E01 furnace entrance, E02 Ivor workshop, E03 valve chamber, E04 gearworks, E05 pressure tunnels, E06 conduit switchboard, E07 lift and memory, E08 Warden arena; E09 ore vault, E10 boiler shortcut, E11 abandoned workshop.
- Sky S01 lift terminus, S02 floating bridge, S03 observatory, S04 wind corridors, S05 sealed sanctum, S06 guardian memory, S07 Keeper arena, S08 Engine chamber; S09 celestial vault, S10 upper bell tower.

Room sizes: typical 2–4 screen widths and/or heights; complex rooms 4–8 screens total; boss rooms 1–2 screens. Use 32-px collision tiles, keep 960x540 base canvas, camera bounds by room, authored verticality. Large rooms use tilemap chunks and bounded entity activation; not a single giant horizontal corridor. Each room must have a distinct purpose, safe entry/exit and a meaningful reward or narrative beat. Navigation graph validator checks all mandatory goals with obtained items and abilities, reciprocal doors, unique IDs, valid entry points, and safe return routes. Physics playtests remain necessary.

## 4. Signature mechanic: Seasonal Resonance
Kio toggles Lantern mode (Kindle / Preserve) after early tutorial. Kindle melts tagged ice locks and reveals hidden inscriptions; Preserve freezes specific streams into platforms or stabilizes corrupted machinery. Both modes have a local charge/cooldown budget. Room state changes are explicit and reversible at reachable controls; no global arbitrary collision changes. Before materializing a tile, verify the player is not overlapping it; provide safe reset at hearth. Visual and sound cues distinguish both modes without relying on color alone. In combat, selected enemy weak points respond to a mode; all mandatory bosses can be beaten without optional upgrades. Puzzles combine artifact ownership, decoded clues and mode switches. Finale uses the exact mechanic learned in the first chapter, delivering mechanical and narrative payoff.

### Ability gates
| Gate | Requires | Obtained | Opens |
|---|---|---|---|
| Northern gate | Frost Sigil | Frost Warden | Whisperwood |
| Gap and low tunnel | Dash Core | Frostfall boss reward | Secret crypt/bridge |
| Root elevator | Root Sigil + Preserve switch | Beast | Crystal entrance |
| High walls | Rootstep | Whisperwood | Vertical paths |
| Memory door | Echo Sight + correct three glyphs | Crystal boss | Hidden archive / Forge |
| Vertical ledges | Echo Leap | Crystal boss | Earlier optional routes |
| Citadel lift | Forge Key + 3 repaired conduits | Forge boss/quest | Sky Citadel |
| Engine seal | Five chamber flags (4 relics + Keeper oath) | Main campaign | Ending |

Essential keys are never sellable, consumable or lost on death. A judge start at later chapter must give only the required prerequisite abilities and quest flags, in an isolated preview profile, so U does not permanently cheat normal campaign progression. Judge mode still requires completing that chapter's mechanics and boss.

## 5. Combat specification
Initial tuning targets (not measured): start 5 warmth, max 9 through four shard-combination upgrades; melee damage units independent of player HP. 100 max Ember charge, +8 per successful basic hit (not per overlap frame); spells consume it. Player attack FSM: idle/move, windup, active, recovery, dash, hurt, dead; use animation events or fixed timing data for hitbox activation. Attack IDs ensure one damage application per target per swing. Separate body and hurtbox. Clear all transient hitboxes/timers on scene exit. Add 80ms jump buffer during eligible recovery only; no infinite cancel loops.

| Move | Input | Unlock | Base damage | Cost / timing / role |
|---|---|---|---|---|
| Resonance Slash | J | Start | 12 | 70/100/180ms windup/active/recovery; quick strike |
| Crosscut combo | J,J,J | Start | 12,14,20 | 350ms chain window; third swing commitment |
| Rising Arc | Up+J | Start | 14 | 80/100/200ms; anti-air |
| Falling Strike | Down+J airborne | Start | 16 | 90/110/220ms; small rebound on valid hit |
| Ember Bolt | Q | Frostfall | 25 | 25 Ember; ranged, projectile collision |
| Rift Cleave | Hold J 600ms release | Crystal | 36 | charge tells; 280ms recovery; armor break |
| Winter Parry | L | Whisperwood | 0 then 24 counter | 140ms initial parry window, 650ms cooldown; no unblockable bypass |
| Season Burst | F | Forge | 45 | 50 Ember; area attack with long recovery |
| Ember Dash | Shift/K | Frostfall | 0 | 140ms movement, 600ms cooldown; one aerial use until landing |
| Rekindle | Hold H 850ms | Start | heal 1 | 30 Ember, uninterrupted channel; cancel on damage, no cost if canceled |

Numbers are starting proposals; balance with encounter tests. Keep J/X alternate if compatible, arrows/WASD and Space jump, E interact, M mute, Esc pause, R deliberate restart with confirmation in campaign, U on level select, ~ tuning. Separate mode toggle T, inventory I, map Tab, journal N. Remapping and gamepad add after keyboard contract; mouse/touch menus and touch gameplay remain secondary. Distinguish wall cling and double jump from dash; no baseline jumps requiring an unavailable ability. Player hurt grants approximately 750ms immunity; limit contact damage to one per immunity interval. Optional upgrade may lengthen it. Hitstop 35–70ms with reduced motion setting, limited camera shake, visible damage numbers toggle.

### Standard enemy roster
| Enemy | Biome | HP | Behavior and counter |
|---|---|---|---|
| Frostling | Frost | 24 | stalk, short bite lunge after crouch; sidestep and punish |
| Hush Wisp | Frost/Crystal | 28 | hover, slow aimed ice orb; rising arc or bolt |
| Snow Stalker | Frost | 38 | hides in snow, leaves track cue, ambush; lantern reveals |
| Briarthorn | Wood | 40 | thorn lash, retreat; jump over lash |
| Spore Moth | Wood | 32 | aerial dive and lingering spore zone; dodge and wait |
| Root Mimic | Wood | 50 | disguises as vegetation with tell; Kindle exposes weak point |
| Crystal Sentinel | Crystal | 72 | shield facing player; rear/charged attack opens guard |
| Prism Caster | Crystal | 45 | visible beam alignment then burst; move between lanes |
| Echo Phantom | Crystal | 40 | replays delayed attack path; change position |
| Ash-Spark Drone | Forge | 44 | flying burst shots, heat charge; Preserve interrupts charge |
| Gearbound Walker | Forge | 80 | windup charge, turns slowly, stuns on wall |
| Furnace Brute | Forge | 95 | hammer and hot floor; timed punish |
| Citadel Sentry | Sky | 80 | two-hit sword chain, guard; parry or flank |
| Shard Harrier | Sky | 60 | aerial tracking dive, recovery landing |
| Oathbound Knight | Sky | 110 | elite mix of melee and shockwave, readable alternation |

Enemy state machine common interface (idle, patrol, detect, telegraph, attack, recover, stagger, dead), but distinct behavior modules, timings and hitboxes for each family. Enemy UI: visible on damage/nearby target, current/max HP, trailing damage segment, fade after 2s, optional always-on, avoid clutter. Rank enemies by mechanics, not just palette swaps. Spawn caps, projectile pool, no attacks from unseen offscreen enemies unless telegraphed. Drop currency once; reset common enemies after resting but permanent quest/boss enemies remain defeated.

## 6. Boss encounter design
Every boss arena has a nearby checkpoint, cinematic introduction, full-width segmented HP bar, name, phase marker, attack audio/visual tell, recovery windows, and reward cutscene. Disable exits only after safe entry; restore on victory/death/reset. Save reward and defeat flag atomically. No healing or rewards from an already defeated boss except isolated rematch rewards. On death retry begins clean, skip previously seen intro. Attack patterns use a seeded selection with no unsafe overlap and no immediate repetitive spam. No random unavoidable damage. Initial HP targets are provisional and tuned against expected weapon tier; phase thresholds are percentage-based. Difficulty rises via combinations, arena demands, quicker telegraphs and new counters, not HP alone.

| Boss | HP / phases | Attacks | Core skill / reward |
|---|---|---|---|
| Frost Warden | 240 / 2 (60%) | fist slam, low ice wave, overhead sweep, marked falling icicles | dodge / Dash Core, Frost Sigil |
| Rootbound Beast | 340 / 2 (50%) | vine lash, root eruption, pounce, overhead seed rain, sweeping roots | wall mobility / Root Sigil, Rootstep |
| Crystal Sentinel Prime | 460 / 2 (55%) | beam lane, shard fan, rotating prism beam, shield charge, mirrored clone tell | mode switch / Memory Shard, Echo Sight & Leap |
| Forge Warden | 620 / 3 (70%, 35%) | hammer slam, flame arc, piston lane, molten floor, drone summon, charge | combine movement and seasonal valves / Forge Key |
| Pale Keeper | 780 / 3 (70%, 35%) | frost lance sweep, ice wave, teleport lunge, falling shards, ring burst, memory echoes, alternating safe-zone storm | mastery and restraint / Keeper Oath, ending |

First-pass timing: common tells 650–1000ms early and 450–800ms late; active 150–400ms; recovery 500–1600ms depending on risk. Player damage 1 for standard hit, 2 for clearly marked heavy late attacks. No unavoidable arena-wide damage. Bosses may be attacked in neutral or during recovery depending on shield; not permanently invulnerable with only a single repetitive punish loop. Add stagger based on damage/poise, cap stun chaining, permit healing during earned openings. Phase cutscene max 3–5s, pause hazards and input safely; always signal changed attack rules. Each pattern needs deterministic single-pattern test, combinations test and full blind clear. Target first successful boss clears 3–7 minutes depending on difficulty, adjust by test, not artificially lengthen.

## 7. Economy, inventory and progression
**Coins = Ember Crowns** (existing score coins become actual currency, score remains separate). Small enemy drops 3–12, elite 15–25, optional chest 40–100, chapter boss 80–150; tune so a normal chapter gives access to at least one useful upgrade without farming. Existing coin graphics may be replaced by a gold/amber readable icon. **Resonance Shards** are a separate rare upgrade resource, not confused with Ember combat charge. Main route supplies all necessary keys and movement upgrades free. Optional upgrades spend Crowns or shards, not both unless clearly labeled. On death retain coins and permanent items; common enemies reset at hearth, one-time pickups never duplicate. Optional hard mode may introduce recoverable coin loss only after core stable.

| Item | Class | Behavior |
|---|---|---|
| Warmth Vial | consumable | heal 2, cap 3 carried; use via quick slot; no use at full health |
| Ember Tonic | consumable | +30 Ember, cap 2 |
| Frost/Root Sigil, Memory Shard, Forge Key, Keeper Oath | key | permanently unlock relevant gate; never consumed/sold |
| Dash Core, Rootstep, Echo Leap, Lantern upgrade | ability | persistent unlock, auto-equip |
| Heart Fragment | upgrade | 3 fragments add +1 max warmth up to 9 |
| Bell Fragment | upgrade | 3 increase charge capacity by 20 up to 160 |
| Echo Relic | lore | optional journal memory |
| Map Fragment | exploration | reveals room outline and known gate hint |
| Ember Seed | equipment | passive choices, 3 initial slots, max 5 |

Shop offers example prices: Vial 20, Tonic 30, regional map 45, first weapon forge 100, second 180, third 260; weapon damage multipliers 1.0/1.2/1.4/1.6. All bosses remain beatable with base damage. Equipment examples: Warm Thread (+1 temporary warmth), Quick Wick (-15% cast recovery), Winter Guard (+parry window 30ms), Deep Lens (+2 charge per strike), Root Grip (+wall stamina if implemented), Coin Magnet (pickup radius). Equipment changes at hearth only; explicit previews and costs. Inventory tabs: keys, consumables, equipment, lore. Item acquisition toast with icon and useful explanation; journal logs gate association. Quick slot keys 1–3 only in game, level select uses 1–5. Transactions validate affordability/cap, update wallet and inventory once, persist together. No selling keys or mandatory upgrades.

## 8. Cinematic and narrative director
Use in-engine cutscenes by default: local PNG layers, portraits, camera pan/zoom, actor movement, subtitle tracks, music cue, fade and interactive beats. Optional local WebM video only as a nonblocking enhancement; if video fails or autoplay blocked, fall back to equivalent in-engine storyboard; no external streams. No fake claims that videos have been produced. Implement data-driven timeline commands `say`, `camera`, `actorMove`, `playAnim`, `fade`, `sound`, `setFlag`, `grant`, `waitForInput`, `loadMemory`, `returnFromMemory`. Story effects and seen markers commit atomically and once; skip completes necessary effects but not optional rewards; player cannot take damage in cinematic; restore camera/input/physics/audio even if interrupted by restart/scene shutdown. Dialogue accessibility: readable text, adjustable speed, subtitles, skip/hold with confirmation, replay in journal. Never interrupt active combat except explicitly designed safe phase breaks.

| ID | Trigger | Format | Duration target | Narrative purpose |
|---|---|---|---|---|
| CS00 | New game | in-engine intro | 60s | fracture + Lantern mystery |
| CS01 | First hearth | dialogue/camera | 25s | Sella and objective |
| CS02 | Bell tower memory | playable flashback | 90s | Warden protected civilians |
| CS03 | Warden victory | cinematic | 25s | new direction and artifact |
| CS04 | Root sanctuary | playable memory | 120s | cold preserved life |
| CS05 | Beast victory | cinematic | 25s | Aerin ally |
| CS06 | Crystal archive | playable memory | 150s | Kio's hidden past |
| CS07 | Sentinel victory | cinematic | 30s | truth of bypass |
| CS08 | Ivor confession | dialogue + memory | 100s | guilt and stakes |
| CS09 | Forge victory | cinematic | 30s | partial repair route |
| CS10 | Citadel arrival | camera and dialogue | 30s | final threat |
| CS11 | Keeper intro/phase | cinematic | 20s + short transitions | attack motivation |
| CS12 | Keeper defeated | cinematic | 45s | guardian's sacrifice |
| CS13 | Engine seal | playable puzzle + cinematic | 120s | winter is containment |
| CS14 | Epilogue | cinematic | 50s | warmth returns, mystery remains |

Flashbacks should alter playable experience: rescue a fleeing figure, move through unfrozen architecture, decode a memory by interacting with objects. Store pre-memory room, spawn, HP, charge, inventory and story context; return without accidental death or lost items. Optional memory replays cannot duplicate rewards.

## 9. Game modes and UX
Story campaign (default), Guided (optional objective markers, 75% incoming damage rounded via fractional accumulator or simpler extra health, generous windows), Explorer (standard), Warden (stronger enemies and tighter tells, unlock after ending), boss rematch mode (postgame, isolated). Judge chapter preview via U on Level Select separate from normal save. Difficulty assists are transparent and never affect judging access. Menus: New Game, Continue, Chapter Select, Options, Credits; pause inventory/map/journal; Save/Exit at hearth plus autosave on room transitions and narrative milestones. Map tracks visited rooms, unknown exits and optional user pins. HUD shows warmth, Ember charge, coins, equipped item, boss/enemy bars and current objective when changed. Optional timer and completion stats do not clutter exploration. Settings: volume sliders, mute, reduced shake/flash, high contrast cues, text speed, remap, subtitles. Music changes by chapter/arena; use original/appropriately licensed assets with documented provenance. Keep title, package identity and browser tab Decodify.

## 10. Technical architecture & data contracts
Preserve starter framework, registry and compatible validator. Refactor only where required. Pure TS domain rules independent of Phaser for unit tests. Rendering and input adapt domain state; no giant GameScene holding every quest or attack. New features use stable IDs. Proposed modules and ownership in IMPLEMENTATION_PLAN.md.

- `CampaignSaveV2`: version, profileId, currentRoomId, spawnId, checkpoint, unlockedChapterIds, completedChapterIds, health/maxHealth, charge/maxCharge, wallet, inventory counts, ability IDs, equipment slots, quest flags, boss defeat IDs, collected persistent IDs, opened gates, visited rooms, seen cutscenes, settings, playtime. Validate/clamp malformed values and migrate V1 best/unlocks without inventing campaign achievements. Judge profile not persisted to story. Storage failures show warning and remain playable. Write one JSON transaction at durable checkpoints; backup previous valid snapshot if possible.
- `RoomDef`: roomId, chapterId, theme, map, legend, spawn points, exits `{targetRoom,targetSpawn,requires}`, entities with unique IDs, story triggers, optional goal/milestone. Room loader checks both graph and per-room data, then instantiates active entities. `GateRequirement` supports allOf abilities, items, flags. Reachability simulation from prologue evaluates acquisition prerequisites until fixed point, flags cycles and unreachable mandatory milestones. Does not prove platforming geometry.
- `CombatMoveDef`: moveId, input, prerequisites, windup/active/recovery, damage, resource cost, hitbox, cancel rules, anim key, cooldown. `EnemyDef`: kind, stats, attack patterns, tells, loot. `BossDef`: phase thresholds, allowed attacks, pattern constraints, reward, arena.
- `DialogueNode`: id, speaker, text, conditions, next nodes, actions; `QuestDef`: stages, objectives, completion conditions, reward. `CutsceneDef`: id, trigger, timeline steps, once flag, skip effects and restoration rules. `ItemDef`: id, category, icon, maxStack, effect, price, persistent/mandatory. Version each content schema and reject unknown references in build.
- `EventBus`: typed events health/charge/coins/inventory/quest/gate/room/boss/cutscene; unsubscribe on scene shutdown. Avoid duplicate global listeners across restarts. Use fixed-step Arcade physics, delta-aware AI timers, pooled projectiles/particles and camera culling. Keep assets local and load per-biome bundles. Target 60 FPS desktop after measurement; stress test lower end machines, bounded entity count and particle budget. No runtime AI dependency.

## 11. Official compliance matrix
Source: supplied Decodify Problem Statement, pp.3–8 (local PDF). R1 identity keep all four required places; R2 end-to-end clean play; R3 substantially redesigned stages and at least two new playable stages as conservative target; R4 original Seasonal Resonance mechanic; R5 combat/visual/audio/HUD; R6 README lists stages/mechanics/controls/credits/offline AI behavior; R7 clean repository, original check gate green, real 2–5 minute demo. U unlock all registered chapters and valid chapter start with prerequisites. No .env.local or node_modules committed; no hardcoded keys; no copied team work. AI bonus optional, deferred. Original verifier stays intact, extended tests supplement it. Deadline feature freeze 45m early is the published workflow recommendation. 5-hour playtime target is NOT an official requirement and is separate from contest's 5-hour build window.

## 12. Acceptance gates
P0 playable slice: prologue, Frostfall 3–4 rooms, Sella quest, key unlock, two truly different enemies, boss 4 patterns, health/coins/healing/inventory, core Lantern toggle, save/reload, chapter select U, clean checks. Full release: 39 main + 12 optional rooms (subject to playtest revision), five bosses, 15 enemy behaviors, 15 cinematic/story beats, 5-hour measured main route, completion without optional items, all keys used, all NPC arcs and persistent states, no reproducible critical blocker. All claims require evidence. See TEST_AND_RELEASE.md. 

## Research references
- Team Cherry official game site: https://www.hollowknight.com/ — interconnected world, original visual style.
- PC Gamer, Team Cherry interview (2017, updated Aug 2025): https://www.pcgamer.com/how-to-design-a-great-metroidvania-map/ — geography, meaningful revisits, scope cuts.
- Nintendo Australia Team Cherry interview: https://www.nintendo.com/au/news-and-articles/the-metamorphosis-of-hollow-knight-with-team-cherry-aussie-developer-interview/ — evolving characters, worldbuilding, jam origins.
- Hollow Knight community wiki: https://hollowknight.wiki/w/Combat_(Hollow_Knight) and https://hollowknight.wiki/w/Spells — directional melee, resource and recovery system.
- Xbox Wire, June 2019: https://news.xbox.com/en-us/2019/06/09/e3-2019-ori-and-the-will-of-the-wisps-launches-on-feb-11-2020/ — story-driven adventure and skill customization.
- Ubisoft: https://news.ubisoft.com/en-us/article/e1SD5gR3TWqk5GPAjWHSz/prince-of-persia-the-lost-crown-will-put-your-combat-platforming-and-puzzlesolving-skills-to-the-test — powers serving combat and exploration.
- All Decodify V2 names, story beats, stats, counts and mechanics above are proposed original design, not claims about reference games or existing implementation.
