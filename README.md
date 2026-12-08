# Decodify — The Last Ember (Final Judge Edition)

**Decodify** is a story-driven, Hollow Knight & Ori-inspired 2D Metroidvania built with **Phaser 3, TypeScript, and Vite** for the **Decode December: Online Preliminary Hackathon**.

Set in the frozen world of **Elarune**, you play as **Kio**, a lone apprentice carrying the **Ember Lantern**—the last living spark tied to the ancient **Season Engine**. Explore **15 interconnected rooms across 5 biomes**, master **Seasonal Resonance** (toggling **🔥 Kindle** and **❄️ Preserve**), wield an **8-move Combat 2.0 kit**, battle **15 unique enemy archetypes** and **5 multi-phase bosses**, speak with **7 evolving story NPCs**, experience **15 in-engine cinematic sequences and interactive memory scenes (`CS00`–`CS14`)**, and uncover the mystery behind the Long Winter:

> *"Winter was the lock. The Engine was the door."*

---

## Quick Start

```bash
npm ci
npm run dev
```

Open the Vite URL in your browser:
- Press **`Enter`** on the Title screen to jump into **Realms of Elarune** (or choose **New Journey (Prologue)** to experience `CS00: The Night the Bells Stopped`).
- **Judge Shortcuts (on Realm Select):**
  - **`U`** — Unlock all 5 Elarune realms and Postgame Boss Rematch immediately.
  - **`1`–`5`** — Quick launch directly into any biome chapter (`1-1` through `1-5`).
  - **`B`** — Open the **Postgame Boss Rematch Arena** (fight any of the 5 multi-phase bosses directly).
  - **`G`** — Forge a bonus schema-validated **AI Echo Chamber** trial.

---

## Final Judge Edition — start here

**New Journey (Prologue)** is the main story route. Realm Select + `U` toggles temporary Judge Mode on/off. Only the first realm and realms earned by completing the preceding story chapters are accessible with Judge Mode off. The toggle never writes unlocks to the story save; reloading the page disables it. The HUD shows the next required story or puzzle objective. Approach NPCs to open their first conversation automatically; all world combat and physics pause during modal dialogue. Click × or use Escape to close. Use `W/S` (or up/down) near ropes; release the keys to hang, use left/right at the top to step onto the platform or Space to jump away, and `E` to activate shrines, memories and portals. Defeat the region guardian, earn its permanent key and satisfy its local story/puzzle requirements before advancing. The last guardian is followed by the actual Engine puzzle and ending sequence.

Audio is fully local: the teammate's procedural scores and SFX; spoken NPC/cinematic voices are disabled. Dialogue subtitles and story panels remain. See `docs/final-release/RELEASE_REPORT.md` for test evidence, design decisions and remaining manual tests. The 30-minute target is not a measured playthrough.

## Interconnected World (5 Biomes · 15 Handcrafted Rooms)

Every chapter links seamlessly via two-way **`room.door`** passages with ability/key gates, backtracking shortcuts, secret chambers, and persistent `SaveV2` state (`decodify.save.v2`, auto-migrating `decodify.save.v1`):

| Chapter | Realm | Interconnected Rooms | Signature Puzzles & Shortcuts | NPCs | Multi-Phase Boss |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1-1** | **Frostfall Kingdom** | `1-1` Hub, `ff-tower` Bell Tower, `ff-crypt` Sealed Crypt | Kindle ice barrier, Preserve frozen stream bridge, Dash Core crypt gate, Wall Jump Heart Fragment shaft, Bell Tower flashback (`CS02`) | **Sella**, **Brann**, **Tavi** | **Frost Warden** (2 phases, 4 patterns) |
| **1-2** | **Whisperwood** | `1-2` Grove, `ww-canopy` Canopy Climb, `ww-roots` Root Sanctuary | Three Living Roots quest shrines, Preserve mossy streams, Wall Jump shortcut back to `ff-tower`, Guardian flashback (`CS04`) | **Root-Mother Aerin**, **Tavi** | **Rootbound Beast** (2 phases, 5 patterns) |
| **1-3** | **Crystal Depths** | `1-3` Depths, `cd-archive` Archive, `cd-vault` Resonance Vault | Crystal Laser Emitters, Three Memory Shrines, Echo Sight hidden shortcut to `ff-crypt`, Child-Kio Engine flashback (`CS06`) | **The Echo**, **Tavi** | **Crystal Sentinel Prime** (2 phases, 5 patterns) |
| **1-4** | **Ember Forge** | `1-4` Foundry, `ef-workshop` Ivor's Workshop, `ef-conduits` Conduits | Three Conduit valves & levers, Preserve molten vent stabilization, Repaired Lift shortcut back to `1-1`, Ivor Confession (`CS08`) | **Ivor**, **Brann**, **Tavi** | **Forge Warden** (3 phases, 6 patterns) |
| **1-5** | **Sky Citadel** | `1-5` Ascent, `sc-observatory` Observatory, `sc-engine` Season Engine | Aurora Wind Updrafts, Observatory Final Memory (`CS10`), Final Dual-Mode (**Preserve Fracture + Kindle Intact**) Season Engine puzzle (`CS13`) & **Mystery Ending (`CS14`)** | **The Echo**, **Tavi**, **The Pale Keeper** | **The Pale Keeper** (3 phases, 7 patterns) |

---

## Core V2 Mechanics & Systems

### 1. Signature Mechanic: Seasonal Resonance (`T`)
Toggle Kio's Ember Lantern at any time between two modes (with distinct visual glow, non-color glyphs, and audio cues):
- **🔥 KINDLE**: Melts tagged ice barriers (`ice_barrier`), reveals hidden lore inscriptions (`inscriptions`), activates frozen mechanisms, and exposes disguised enemies (`Snow Stalker`, `Root Mimic`).
- **❄️ PRESERVE**: Freezes flowing water streams (`season.stream`) into solid traversable ice bridges (with a safe occupancy guard so Kio is never trapped inside materialized geometry), stabilizes dangerous Forge molten vents (`molten_vent`), and interrupts glowing heat-charged enemies (`Ash-Spark Drone`, `Furnace Brute`).

### 2. Combat 2.0 (8 Moves + Wall-Jump + Warmth/Energy)
- **Warmth (5–9 Masks)** upgraded via **Heart Fragments** (3 fragments = +1 max Warmth) & **100–160 Ember Energy** upgraded via **Bell Fragments** (+8 Energy per melee hit, +12 with Deep Lens).
- **8 Combat Moves** scaling with Ivor's **Blade Upgrades I–III**:
  1. **Resonance Slash** (`J` / `X` / Click) — crisp starter strike
  2. **Crosscut 3-Hit Combo** (`J, J, J`) — escalating damage (`12 → 14 → 20`)
  3. **Rising Arc** (`Up + J`) — anti-air slash
  4. **Falling Strike / Pogo** (`Down + J` mid-air) — rebounds off enemies, bosses, and spikes while refreshing air mobility
  5. **Ember Bolt** (`Q`, -25 Energy) — ranged seasonal projectile
  6. **Rift Cleave** (Hold `J` 0.6s + release) — heavy armor-breaking, shield-shattering cleave
  7. **Winter Parry** (`L`) — timed deflect window negating melee & projectiles, dealing counter damage + instant stagger + Energy gain
  8. **Season Burst** (`F`, -50 Energy) — radial seasonal AoE that shatters shields and ice walls
- **Mobility & Healing**: Double Jump, Wall-Cling & Wall-Jump (**Rootstep**), **Ember Dash** (`Shift`/`K`/`C`), and interruptible **Rekindle Heal** (`V`, -30 Energy; preserves Energy if interrupted).

### 3. 15 Unique Enemy Archetypes & 5 Multi-Phase Bosses
- **15 Enemies (`src/combat/EnemyBrain.ts`, `src/entities/enemies/ElaruneEnemies.ts`)** with distinct telegraph -> attack -> recovery -> stagger AI states and auto-fading overhead HP/stagger bars:
  - *Frostfall*: Frostling, Hush Wisp, Snow Stalker
  - *Whisperwood*: Briarthorn Crawler, Spore Moth, Root Mimic
  - *Crystal Depths*: Crystal Sentinel, Prism Caster, Echo Phantom
  - *Ember Forge*: Ash-Spark Drone, Gearbound Walker, Furnace Brute
  - *Sky Citadel*: Citadel Sentry, Shard Harrier, Oathbound Knight
- **5 Multi-Phase Bosses (`src/combat/BossBrain.ts`, `src/entities/enemies/Bosses.ts`)** with full-width ornate HUD Boss Health Bar, phase gems, poise/stagger bar, fair recovery windows, Ember Crowns drops, and Postgame Boss Rematch.

### 4. Economy, Inventory, Equipment, Map & Narrative Suite
- **Ember Crowns & Merchants (`src/items/ShopRules.ts`, `src/ui/ShopPanel.ts`)**: Spend Ember Crowns at **Brann** (Vials, Tonics, Ember Seeds), **Aerin** (Remedies), **Tavi** (Regional Maps), and **Ivor** (Blade Reforging I–III). Permanent story keys (**Frost Sigil**, **Root Sigil**, **Crystal Memory Shard**, **Forge Key**, **Keeper Oath**) are never sellable, droppable, or lost on death.
- **6 Equippable Ember Seeds (`src/ui/InventoryPanel.ts`)**: *Warm Thread*, *Quick Wick*, *Winter Guard*, *Deep Lens*, *Root Grip*, and *Coin Magnet* within Kio's expandable slot cap (2 → 4).
- **Interactive World Map (`Tab` / `M`, `src/ui/MapPanel.ts`)** & **Journal (`N`, `src/ui/JournalPanel.ts`)**: Live room graph, visited & map-revealed rooms, shortcuts, regional quests, lore clues, and replayable **Echo Memories (`CS00`–`CS14`)**.
- **In-Engine Cutscenes & Interactive Memories (`src/narrative/CutsceneDirector.ts`, `src/narrative/MemorySession.ts`)**: All 15 canonical story beats (`CS00`–`CS14`) with letterbox framing, portraits, typewriter subtitles, skip-safe idempotence (`ESC`), and round-trip memory state preservation.
- **Procedural Audio & Biome Music (`src/systems/AudioManager.ts`, `src/audio/MusicDirector.ts`)**: Synthesized Web Audio SFX + biome-specific ambient music loops, escalating boss tension motifs, and memory arpeggios.

---

## Controls

| Action | Keys |
| :--- | :--- |
| Move Left / Right | `A` / `D` or `←` / `→` |
| Jump / Double Jump / Wall-Jump | `Space`, `Z`, `W`, or `↑` |
| Drop Through One-Way Platform / Down-Aim | `S` or `↓` (`+ Space` to drop) |
| Resonance Slash / 3-Hit Combo / Up-Slash / Down-Pogo | `J`, `X`, or Left Mouse Click |
| Rift Cleave (Charged Armor-Break) | Hold `J` / `X` / Click (0.6s) & release |
| Ember Dash | `Shift`, `K`, or `C` |
| Ember Bolt (-25 Energy) | `Q` |
| Winter Parry (Timed Deflect & Counter) | `L` |
| Season Burst AoE (-50 Energy) | `F` |
| Rekindle Heal (-30 Energy channel) | `V` |
| **Toggle Seasonal Resonance (🔥 Kindle / ❄️ Preserve)** | **`T`** |
| Quick Consumables (Warmth Vial / Ember Tonic) | `1` / `2` |
| Interact (NPC / Door / Memory / Quest Shrine / Lever) | `E` |
| Inventory & Ember Seeds / World Map / Journal | `I` / `Tab` or `M` / `N` |
| Adaptive Ember Lantern Hint (AI / Offline) | `H` |
| Pause / Assist Mode / Reduced Motion / Audio Mute | `Esc` or `P` |
| Skip Cutscene / Advance Beat | `Esc` / `Space` or `Enter` |
| Restart Current Room | `R` |
| Live Physics Tuning Panel | `` ` `` / `~` |
| Toggle Judge Unlock All / Boss Rematch / AI Echo Chamber (Realm Select) | `U` / `B` / `G` |

---

## Optional AI Track (Track E) & Offline Behavior

Built cleanly on top of `src/ai/client.ts` (`ask`, `askLines`, `askJson`) in `src/ai/oracle.ts` with **zero hardcoded API keys** and **100% deterministic offline operation**:

1. **Reactive NPC Dialogue (`enrichNpcDialogue`)**: Non-blocking background enrichment layered cleanly on top of `DialogueEngine`'s full hand-authored state-reactive dialogue graph; falls back instantaneously offline.
2. **Adaptive Ember Lantern Whispers (`requestLanternWhisper`)**: Pressing `H` (or after 2+ falls) requests a tactical hint via `ask()`, falling back immediately to curated biome hints offline.
3. **Schema-Validated AI Echo Chamber (`generateEchoChamber`)**: Pressing `G` on Realm Select requests a custom chamber validated strictly via `validateLevel()`; offline or invalid responses immediately forge a deterministic valid Echo Trial chamber.

In production static builds (`npm run preview`) without `VITE_AI_BASE_URL`, live network fetches are skipped cleanly so **zero console or network errors occur**.

---

## Asset & Audio Credits

- **Visual Art**: Custom pixel-art sprites for Kio, NPCs, enemy families, 5 bosses, HUD plates, icons, VFX strips, biome tilesets, and parallax backgrounds sliced from `assets/Decodify_Asset_Pack_A/` into `public/assets/pack/` (with procedural canvas fallbacks in `src/core/textures.ts`).
- **Audio & Music**: 100% original procedural Web Audio synthesizer and adaptive music director (`src/systems/AudioManager.ts`, `src/audio/MusicDirector.ts`) with zero external licensed audio dependencies.

---

## Verification Gate

```bash
npm run check
```

Runs identity verification (`Decodify` preserved), secret scan, level validation (`15/15 valid, 0 warnings`), strict TypeScript typecheck (`tsc --noEmit`), full Vitest unit test suite (70+ tests covering world graph, SaveV2 migration, shop/inventory rules, Seasonal Resonance, Combat 2.0, bosses, cutscenes, dialogue, and quests), and Vite production build.
