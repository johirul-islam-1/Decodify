# Decodify — The Last Ember

**Final Judge Edition | Decode December — Online Preliminary Hackathon**

A story-driven 2D action-platformer with Metroidvania-style exploration, built by our team on the original **Decodify** starter using **Phaser 3.90, TypeScript and Vite**. The campaign expands the starter's two levels into five realms and fifteen connected room definitions, with original pixel art, eight combat moves, five multi-phase bosses, story objectives and a persistent progression system.

> In the frozen kingdom of Elarune, Kio carries the last Ember Lantern toward the ancient Season Engine. Is the Long Winter a curse, or is it protecting the world from something worse?

**Campaign target:** approximately 30 minutes for the Judge Edition. This is a design target, not a measured full playthrough. The opening cinematic, main story route and ending are available through **New Journey (Prologue)**.

## 1. Run locally

Requirements: Node.js **22.12 or newer**, npm and a modern browser. No database, backend or AI credentials are required for the main campaign.

```bash
npm ci
npm run dev
```

Open the URL printed by Vite (usually `http://localhost:5173`). Select **New Journey (Prologue)** for the complete story introduction, or **Realms of Elarune** to select a chapter.

### Judge access and normal progression

- A fresh campaign starts with only Frostfall Kingdom unlocked.
- On Realm Select, press **U** to turn temporary Judge Mode on and access all five realms. Press **U again** to restore normal story-based access. Holding the key does not repeatedly toggle it.
- Earned realm access is calculated from consecutive completed chapters, not legacy unlock-all flags. Judge Mode is not saved; refreshing disables it. Preview runs do not replace normal campaign progression.
- Press **1–5** to launch an accessible realm, or use arrows and Enter. Press **B** for boss rematches when available (after completing the campaign or with Judge Mode enabled). Press **G** for an optional AI Echo Chamber.
- For the intended experience, turn Judge Mode off and follow the story and HUD objectives.

## 2. Added Levels and Redesigned World

We substantially redesigned the starter levels `1-1` and `1-2`, added chapters `1-3`, `1-4` and `1-5`, and added ten satellite rooms. Two-way room doors, ability gates, vertical routes and shortcuts extend exploration beyond a single horizontal platforming route.

| Chapter | Realm | Room IDs and locations | New challenges and objectives | Guardian |
|---|---|---|---|---|
| 1-1 | Frostfall Kingdom | `1-1` Village, `ff-tower` Bell Tower, `ff-crypt` Sealed Crypt | Ice barriers, frozen stream bridge, crypt exploration, Bell Tower memory | Frost Warden |
| 1-2 | Whisperwood | `1-2` Grove, `ww-canopy` Canopy Climb, `ww-roots` Root Sanctuary | Vertical climbing, three Living Root shrines, forest hazards and shortcuts | Rootbound Beast |
| 1-3 | Crystal Depths | `1-3` Depths, `cd-archive` Archive, `cd-vault` Resonance Vault | Crystal laser emitters, three Memory Shrines, hidden routes and Kio's past | Crystal Sentinel Prime |
| 1-4 | Ember Forge | `1-4` Foundry, `ef-workshop` Workshop, `ef-conduits` Conduits | Machinery, molten vents, three conduit mechanisms and Ivor's confession | Forge Warden |
| 1-5 | Sky Citadel | `1-5` Ascent, `sc-observatory` Observatory, `sc-engine` Season Engine | Wind updrafts, final memory, dual-mode Engine puzzle and ending | The Pale Keeper |

All 15 campaign room JSON files are in [`src/levels/world1/`](src/levels/world1/) and [`src/levels/rooms/`](src/levels/rooms/). The optional Echo Chamber is generated separately at runtime and is not counted in the 15 rooms.

### Main campaign loop

```mermaid
flowchart TD
    A[New Journey] --> B[Meet NPC and receive objective]
    B --> C[Explore rooms and collect resources]
    C --> D[Solve regional puzzles and discover memories]
    D --> E[Defeat regional guardian]
    E --> F[Earn permanent key, ability and rewards]
    F --> G{Final realm?}
    G -->|No| H[Unlock next realm]
    H --> B
    G -->|Yes| I[Balance the Season Engine]
    I --> J[Final cinematic and ending]
```

Story flags, puzzle requirements, guardian defeat and permanent keys govern chapter completion. The final chapter includes an Engine puzzle after the final boss. This replaces the original starter's simple goal-touch progression.

## 3. Custom Mechanics and Entities

### Seasonal Resonance — signature mechanic

Switch Kio's Ember Lantern between **Kindle** and **Preserve** with `T`. Kindle melts tagged ice barriers, reveals inscriptions and exposes certain disguised enemies. Preserve freezes flowing water into bridges, stabilizes molten vents and can interrupt heat-charged enemies. The same system ties exploration, puzzles, combat and the story together. The final Engine puzzle requires both modes: preserving the fractured seal and kindling the intact mechanism.

### Combat and movement

| Move | Function |
|---|---|
| Resonance Slash | Basic melee strike |
| Crosscut Combo | Three successive attacks with escalating damage |
| Rising Arc | Upward anti-air slash |
| Falling Strike / Pogo | Downward aerial strike and bounce |
| Ember Bolt | Ranged projectile; costs 25 Ember Energy |
| Rift Cleave | Charged armor-breaking strike |
| Winter Parry | Timed deflect and counter |
| Season Burst | Area attack; costs 50 Ember Energy |

Combat uses hit timing, energy, cooldowns, damage scaling, stagger, attack telegraphs and recovery windows. The player gains mobility abilities during progression, including Ember Dash, wall-cling/wall-jump and double jump. Twenty-two climbable ropes support vertical routes. The rope traversal hotfix calculates a safe top dismount using the adjacent platform surface; players can release the climbing key to hang, move sideways onto the platform or jump off.

**Warmth** is the player's health resource; **Ember Energy** fuels spells and healing. Rekindle healing costs 30 energy and can be interrupted. Hearth checkpoints and consumables provide additional recovery.

### Enemies and bosses

The team added 15 enemy archetypes, grouped by biome:

| Realm | Enemies |
|---|---|
| Frostfall | Frostling, Hush Wisp, Snow Stalker |
| Whisperwood | Briarthorn Crawler, Spore Moth, Root Mimic |
| Crystal Depths | Crystal Sentinel, Prism Caster, Echo Phantom |
| Ember Forge | Ash-Spark Drone, Gearbound Walker, Furnace Brute |
| Sky Citadel | Citadel Sentry, Shard Harrier, Oathbound Knight |

State-based enemy behavior includes detection, attack preparation, attack, recovery and stagger. Enemy overhead health bars are shown contextually. Guardians pursue the player and use phase-dependent attack patterns, warning zones, recovery windows and a dedicated dynamic health/stagger HUD.

| Boss | Base HP | Phases | Attack patterns | Permanent reward |
|---|---:|---:|---:|---|
| Frost Warden | 240 | 2 | 4 | Frost Sigil |
| Rootbound Beast | 340 | 2 | 5 | Root Sigil |
| Crystal Sentinel Prime | 460 | 2 | 5 | Crystal Memory Shard |
| Forge Warden | 620 | 3 | 6 | Forge Key |
| The Pale Keeper | 780 | 3 | 7 | Keeper Oath |

### Economy, inventory and rewards

**Ember Crowns** are spendable currency rather than just score. Shards and enemy defeats earn resources; merchants sell consumables, maps, equipment and blade upgrades. Enemy reward milestones provide Warmth Vials, Ember Tonics, Heart Fragments and Bell Fragments. Three Heart Fragments increase maximum Warmth by one; three Bell Fragments increase maximum Ember Energy by 20. Permanent progression keys cannot be sold or consumed.

| Item / reward | Gameplay purpose |
|---|---|
| Warmth Vial / Ember Tonic | Restore health or energy |
| Heart / Bell Fragment | Permanent resource upgrades |
| Ember Seeds | Equippable passives with a limited slot budget |
| Blade Upgrades I–III | Increase melee damage |
| Region maps / Echo Relics | Exploration and lore |
| Boss keys and abilities | Unlock progression gates and new traversal options |

The six Ember Seeds are Warm Thread, Quick Wick, Winter Guard, Deep Lens, Root Grip and Coin Magnet. Visit **Brann** for supplies, **Aerin** for remedies, **Tavi** for maps and **Ivor** for weapon upgrades. Open Inventory with `I` to manage items and equipment.

### Narrative and presentation

The campaign includes 15 authored narrative sequences (`CS00`–`CS14`), character memories, quests, a story journal and an interactive map. NPC proximity opens the first conversation automatically; modal dialogue freezes world physics and combat. Dialogue panels have a close button and Escape support. In-engine scenes use subtitles, portraits and transitions; spoken synthetic dialogue was removed in the final audio hotfix. These are in-engine sequences, not prerecorded animated films.

Custom pixel art, parallax environments, animation, contextual HUD, biome music, boss music and synthesized sound effects support the atmosphere.

## 4. Controls

| Action | Keyboard / mouse |
|---|---|
| Move | `A` / `D` or Left / Right arrows |
| Jump / double jump / wall jump | `Space`, `Z`, `W` or Up arrow |
| Rope climb / descend | `W` / `S` or Up / Down; release to hang |
| Rope dismount | Left / Right at the top; `Space` to jump away |
| Drop through one-way platform | `S` or Down + `Space` |
| Slash / combo | `J`, `X` or left mouse click; repeat for combo |
| Directional attacks | Up + `J` (rising), Down + `J` in air (pogo) |
| Rift Cleave | Hold attack for about 0.6 seconds, then release |
| Ember Dash | `Shift`, `K` or `C` |
| Ember Bolt / Winter Parry / Season Burst | `Q` / `L` / `F` |
| Rekindle Heal | Hold `V` |
| Switch Kindle / Preserve | `T` |
| Warmth Vial / Ember Tonic | `1` / `2` during gameplay |
| Interact with NPC, shrine, memory, lever or door | `E` |
| Inventory / map / journal | `I` / `Tab` or `M` / `N` |
| Lantern hint | `H` |
| Pause / resume | `Esc` or `P` |
| Advance dialogue or cinematic | `Space` / `Enter`; `Esc` to close or skip |
| Restart room | `R` |
| Live physics tuning | Backtick / tilde |
| Temporary judge unlock / relock | `U` on Realm Select only |
| Quick realm select / rematch / Echo Chamber | `1`–`5` / `B` / `G` on Realm Select |

Some moves and abilities unlock as the campaign progresses. Pause-menu settings include audio mute, assist mode and reduced motion. The controls above describe the final version; older starter documentation or generated hints may use legacy labels.

## 5. Asset Credits and Attribution

| Asset / contribution | Credit and source |
|---|---|
| Original starter framework, procedural fallback textures and documentation | Decode December organizers' Decodify starter, retained and extended by our team. |
| Character, NPC, enemy and guardian pixel art, tilesets, HUD, VFX and parallax art | Team's original AI-assisted **Decodify Asset Pack A**; art source atlases in [`assets/Decodify_Asset_Pack_A/`](assets/Decodify_Asset_Pack_A/), runtime sprites in [`public/assets/pack/`](public/assets/pack/). |
| Adaptive music and sound effects | Team/teammate's original procedural Web Audio implementation, extended in [`src/audio/MusicDirector.ts`](src/audio/MusicDirector.ts) and [`src/systems/AudioManager.ts`](src/systems/AudioManager.ts). No downloaded music is bundled in this release. |
| Typography | Trebuchet MS / system UI sans-serif and system monospace fallbacks. No external font files are bundled. |
| Game engine and tooling | Phaser 3 (MIT), TypeScript (Apache-2.0), Vite, Vitest and related packages under their respective upstream licenses; see [`package.json`](package.json) and [`package-lock.json`](package-lock.json). |
| Design inspiration | Hollow Knight (Team Cherry) and Ori (Moon Studios). Inspirations for exploration, combat and narrative only; no assets from either game are intentionally included. |

The final campaign combines work by our teammates and AI-assisted development. The original visuals, music, story and mechanics are credited as team contributions, not as a single person's work. Spoken NPC/cinematic voice files are not bundled. The game loads its artwork locally and synthesizes audio in the browser.

## 6. Optional AI Track and Offline Fallback

The core campaign does **not** depend on a live LLM. The optional features use the starter's OpenAI-compatible wrapper in [`src/ai/client.ts`](src/ai/client.ts), with orchestration and deterministic fallbacks in [`src/ai/oracle.ts`](src/ai/oracle.ts).

| Runtime feature | Live AI behavior | Offline or failed request behavior |
|---|---|---|
| Reactive NPC dialogue | Requests short context-sensitive lines asynchronously | Keeps authored NPC dialogue intact |
| Adaptive Lantern Whisper (`H`) | Requests a contextual gameplay hint | Uses a predefined biome-specific hint |
| AI Echo Chamber (`G`) | Requests level JSON and checks the schema and level validator | Builds a seeded local Echo Trial chamber |

Live calls use asynchronous requests with a 25-second timeout. Network failure, invalid responses, invalid level JSON or missing endpoint configuration use fallback paths rather than making the main story dependent on AI. Static production builds without an explicit `VITE_AI_BASE_URL` skip live AI calls. Live AI is optional and requires a reachable compatible gateway; successful live endpoint integration is not asserted by the unit test results below.

### Local optional setup

The supplied [`.env.example`](.env.example) and [`docs/AI.md`](docs/AI.md) describe the gateway configuration. For local development the Vite `/llm/v1` route proxies to `FREELLMAPI_URL` (default `http://localhost:3001`). The model can be set through `VITE_AI_MODEL`. Use a local compatible gateway if demonstrating the bonus track. Do not commit `.env.local` or real credentials. **Vite variables beginning with `VITE_` can be exposed in the client bundle; do not put a private provider key in a public Render deployment.** Use a secure server-side proxy for authenticated production AI if needed, or leave live AI unconfigured and use the offline features.

## 7. System Architecture

We preserved the starter's Phaser/TypeScript scene, registry and JSON level foundations, then added modular campaign, combat, narrative, economy, room-transition and presentation systems. Phaser Arcade Physics handles movement and collision; the game runs in the browser. Persistent campaign data is stored in browser localStorage (`decodify.save.v2`). V1 best scores are migrated, but old unlock-all flags are not proof of earned V2 progression.

```mermaid
flowchart LR
    INPUT[InputManager] --> GAME[GameScene / Arcade Physics]
    LEVEL[JSON levels / Registry] --> GAME
    GAME --> COMBAT[CombatController / EnemyBrain / BossBrain]
    GAME --> ROOMS[RoomTransitions / Seasonal Resonance]
    GAME --> STORY[Dialogue / Quest / Cutscene]
    COMBAT --> STATE[CampaignState]
    STORY --> STATE
    ROOMS --> STATE
    STATE --> SAVE[SaveV2 / localStorage]
    STATE --> ITEMS[Inventory / Shop rules]
    STATE --> UI[HUD / Map / Journal / Inventory]
    GAME --> AUDIO[AudioManager / MusicDirector]
    AI[Optional AI oracle] -.-> STORY
    AI -.-> LEVEL
```

| Module | Responsibility |
|---|---|
| [`src/scenes/`](src/scenes/) | Boot, title, realm selection, gameplay, HUD, pause and results |
| [`src/entities/KioPlayer.ts`](src/entities/KioPlayer.ts), [`src/systems/InputManager.ts`](src/systems/InputManager.ts) | Player movement, input and ability control |
| [`src/combat/`](src/combat/) | Move catalog, combat rules, controllers and state-based enemy/boss logic |
| [`src/campaign/`](src/campaign/) | Room graph, persistent campaign, progression gates and judge access rules |
| [`src/systems/SeasonResonance.ts`](src/systems/SeasonResonance.ts), [`src/systems/ropeTraversal.ts`](src/systems/ropeTraversal.ts) | Environmental mechanics and platform-aware rope exits |
| [`src/items/`](src/items/) | Item catalog, inventory and shop rules |
| [`src/narrative/`](src/narrative/) | Authored dialogue, cutscenes, memories and quest engine |
| [`src/ui/`](src/ui/) | Health bars, dialogue, inventory, shops, map and journal |
| [`src/core/`](src/core/) | Entity registry, event bus, textures, art loading and backgrounds |
| [`src/audio/`](src/audio/), [`src/systems/AudioManager.ts`](src/systems/AudioManager.ts) | Procedural score and sound effects |
| [`src/ai/`](src/ai/) | Optional model integration and local fallback generation |
| [`tests/`](tests/), [`scripts/`](scripts/) | Unit tests, browser regressions and the official verification gate |

### Changes relative to the organizer starter

| Original starter | Team's final edition |
|---|---|
| Two basic levels | Five realms, 15 room definitions and vertical exploration |
| Simple player movement and stompable Walker enemy | Expanded mobility, combat moves, 15 enemy archetypes and five guardians |
| Collectible score coins | Spendable currency, consumables, gear and meaningful rewards |
| Goal-based level completion | Story, puzzles, boss defeat and permanent item requirements |
| Basic NPC interaction and generated textures | Authored narrative sequences, modal dialogue and custom pixel art |
| No shipped audio manager | Procedural biome music and combat sound effects |
| Permanent judge unlock | Reversible, non-persistent U toggle with earned progress preserved |
| Reference AI wrapper | Optional gameplay hints, dialogue enrichment and validated bonus chamber |

## 8. Testing and Submission Verification

Run the original official verification gate from the repository root:

```bash
npm run check
```

It checks Decodify identity, source secret patterns, level validity, TypeScript, unit tests and production build. To run the checks individually:

```bash
npm run validate
npm run typecheck
npm test
npm run build
```

For browser regression tests:

```bash
npx playwright install chromium
npm run test:e2e
npx playwright test -g "U toggles all realms"
```

### Recorded results (8 December 2026, final U-toggle update)

The team's local terminal output recorded the following after applying the U-toggle patch, before the README-only update:

| Check | Result |
|---|---|
| Identity and hardcoded-key scan | PASS |
| Level validation | 15 valid, 0 warnings |
| TypeScript compilation | PASS |
| Vitest | 10 suites, 81 tests passed |
| Production build | PASS |
| Official `npm run check` | **All submission checks passed** |

Vite reported a non-blocking large JavaScript chunk warning. Full browser regression results and a timed manual run of the entire 30-minute campaign are still unverified; the unit and build results do not establish that every gameplay path is bug-free. Before judging, manually check all five guardian fights, puzzle gates, item rewards, dialogue safety, rope dismounts, U unlock/relock, ending and deployed audio. See [`docs/final-release/RELEASE_REPORT.md`](docs/final-release/RELEASE_REPORT.md) and [`docs/final-release/ROPE_AUDIO_HOTFIX.md`](docs/final-release/ROPE_AUDIO_HOTFIX.md) for earlier release evidence and limitations.

## 9. Production Build and Deployment

```bash
npm run build
npm run preview
```

For Render, use a **Static Site** linked to this repository:

| Setting | Value |
|---|---|
| Branch | `main` |
| Build command | `npm ci && npm run build` |
| Publish directory | `dist` |
| Node version | 22.16.0 (or a compatible version satisfying the package engine) |

The site needs no start command, database or mandatory external AI service. Set the Node version using Render's `NODE_VERSION` environment variable. Keep credentials out of client bundles and Git. The public URL is provided by the deployment dashboard.

## 10. Documentation

- [Final release report](docs/final-release/RELEASE_REPORT.md)
- [Rope and audio hotfix](docs/final-release/ROPE_AUDIO_HOTFIX.md)
- [Level format](docs/LEVEL_FORMAT.md)
- [Optional AI setup](docs/AI.md)
- [Original starter extension guide](docs/EXTENDING.md)
- [Full campaign master design](docs/final-release/v2-design/MASTER_PRD.md) — longer 5-hour design is retained for future development, not claimed as fully implemented.

**Decodify — The Last Ember:** Every battle, reward and new ability is designed to bring Kio closer to the truth behind the Long Winter.
