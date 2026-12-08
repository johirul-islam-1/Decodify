import { ask, askJson, askLines } from '@/ai/client';
import { bus } from '@/core/EventBus';
import { registerLevel } from '@/levels/worlds';
import { validateLevel } from '@/utils/validateLevel';
import type { Npc } from '@/entities/Npc';
import type { BiomeThemeName, LevelDef } from '@/types';

let aiLiveEnabled = true;

export function isAiLiveEnabled(): boolean {
  return aiLiveEnabled;
}

export function setAiLiveEnabled(enabled: boolean): void {
  aiLiveEnabled = enabled;
}

/**
 * Only fire live HTTP requests when either:
 *  - an explicit VITE_AI_BASE_URL was provided, OR
 *  - we are in Vite dev mode (where `/llm` proxies to FREELLMAPI_URL).
 *
 * In static production builds without a configured endpoint (including CI /
 * Playwright `vite preview`), skip the doomed network fetch so the browser
 * never logs 404/500 console errors while falling back cleanly.
 */
export function canAttemptLiveAi(): boolean {
  if (!aiLiveEnabled) return false;
  const env = import.meta.env as Record<string, unknown> | undefined;
  const hasExplicitBase =
    typeof env?.VITE_AI_BASE_URL === 'string' && env.VITE_AI_BASE_URL.trim().length > 0;
  const isDev = Boolean(env?.DEV);
  return hasExplicitBase || isDev;
}

const OFFLINE_HINTS: Record<string, string[]> = {
  frostfall: [
    'Ember Whisper: Hold Down + X mid-air to pogo-bounce off icy spikes and foes.',
    'Ember Whisper: Crack the pale ice wall with your blade to uncover a hidden Echo Relic.',
    'Ember Whisper: Dash (Shift) through the Frost Warden’s shockwaves, then counter-slash.',
  ],
  whisperwood: [
    'Ember Whisper: Use double-jump and Ember Dash to clear the sunken root chasms.',
    'Ember Whisper: Press F with 2 Ember Charges to mend a lost Warmth Mask.',
    'Ember Whisper: Watch the floor beneath Rootbound Beast — leap before its root spikes erupt.',
  ],
  crystal: [
    'Ember Whisper: Crystal laser beams pulse three times before firing — dash cleanly between cycles.',
    'Ember Whisper: Press L for an Ember Flare to shatter Crystal Sentinels through their shields.',
    'Ember Whisper: Pogo-striking Crystal Sentinel Prime from above bypasses its forward ward.',
  ],
  forge: [
    'Ember Whisper: Strike the Ancient Levers with your blade or E to raise the Forge Gates.',
    'Ember Whisper: Ride the chain platforms calmly and pause when furnace vents glow bright orange.',
    'Ember Whisper: Against the Forge Warden, leap over his ground shockwaves and punish his recovery.',
  ],
  citadel: [
    'Ember Whisper: Ride the Aurora Wind Updrafts to reach the upper Engine walkways.',
    'Ember Whisper: When the Pale Keeper vanishes in Phase 2, dash away the instant frost flashes.',
    'Ember Whisper: Keep Ember Charge ready for Focus Heal (F) between the Keeper’s frost rings.',
  ],
};

export function offlineHintFor(biome: string, deaths: number): string {
  const pool = OFFLINE_HINTS[biome] ?? OFFLINE_HINTS.frostfall;
  return pool[deaths % pool.length];
}

/**
 * Demo A (Track E): Background reactive NPC dialogue via `askLines()`.
 * Never blocks gameplay; leaves authored lines intact if offline.
 */
export function enrichNpcDialogue(
  npc: Npc,
  context: {
    levelName: string;
    biome: string;
    deaths: number;
    shards: number;
    relics: number;
  },
): void {
  if (!canAttemptLiveAi()) {
    bus.emit('ai:status', { mode: 'offline' });
    return;
  }

  const prompt = [
    `You are ${npc.npcName} (${npc.npcRole}) in the atmospheric 2D action platformer Decodify: The Last Ember.`,
    `The world is Elarune, trapped in Long Winter to seal a deeper corruption inside the ancient Season Engine.`,
    `Hero Kio is in "${context.levelName}" (biome: ${context.biome}), carrying the Ember Lantern.`,
    `Player stats so far: ${context.shards} Resonance Shards, ${context.relics} Echo Relics, ${context.deaths} falls.`,
    `Write exactly 3 short poetic dialogue lines (max 14 words each). No numbering, no quotes.`,
  ].join('\n');

  void askLines(prompt, {
    system: 'Write melancholic, poetic, Hollow Knight-inspired NPC lines. Plain text only.',
    temperature: 0.75,
  }).then((lines) => {
    if (lines && lines.length > 0 && npc.active) {
      npc.setLines(lines.slice(0, 3));
      bus.emit('ai:status', { mode: 'live', note: `${npc.npcName} attuned` });
    } else {
      bus.emit('ai:status', { mode: 'offline' });
    }
  });
}

/**
 * Demo C (Track E): Context-aware Adaptive Ember Lantern Whisper via `ask()`.
 * Always returns a helpful tip even if the LLM server is offline.
 */
export async function requestLanternWhisper(context: {
  levelName: string;
  biome: string;
  deaths: number;
  lives: number;
  ember: number;
}): Promise<{ text: string; live: boolean }> {
  const fallback = offlineHintFor(context.biome, context.deaths);
  if (!canAttemptLiveAi()) {
    return { text: fallback, live: false };
  }

  const prompt = [
    `You are the Ember Lantern guiding Kio in Decodify: The Last Ember.`,
    `Stage: "${context.levelName}" (${context.biome}).`,
    `Kio has ${context.lives} Warmth Masks, ${context.ember} Ember Charges, and ${context.deaths} recent falls.`,
    `Controls: X slash (Down+X pogo), Shift dash, F heal (2 ember), L flare (1 ember), E lever.`,
    `Write ONE concise poetic tactical tip (max 18 words) starting with "Ember Whisper: ".`,
  ].join('\n');

  const reply = await ask(prompt, { temperature: 0.65 });
  if (reply) {
    const clean = reply.replace(/^["']|["']$/g, '').trim();
    bus.emit('ai:status', { mode: 'live' });
    return {
      text: clean.startsWith('Ember Whisper:') ? clean : `Ember Whisper: ${clean}`,
      live: true,
    };
  }

  bus.emit('ai:status', { mode: 'offline' });
  return { text: fallback, live: false };
}

/** Deterministic, schema-validated Echo Chamber fallback when AI is offline. */
export function buildFallbackEchoChamber(seed = Date.now()): LevelDef {
  const themes: BiomeThemeName[] = ['frostfall', 'whisperwood', 'crystal', 'forge', 'citadel'];
  const biome = themes[Math.abs(seed) % themes.length];
  const titles: Record<BiomeThemeName, string> = {
    frostfall: 'Echo Trial: Frozen Bastion',
    whisperwood: 'Echo Trial: Sunken Canopy',
    crystal: 'Echo Trial: Shattered Prism',
    forge: 'Echo Trial: Ember Foundry',
    citadel: 'Echo Trial: Pale Spire',
  };
  const enemyByBiome: Record<BiomeThemeName, string> = {
    frostfall: 'enemy.frostling',
    whisperwood: 'enemy.briarthorn',
    crystal: 'enemy.sentinel',
    forge: 'enemy.gearbound',
    citadel: 'enemy.wisp',
  };

  return {
    id: 'ai-echo',
    world: 2,
    name: titles[biome],
    subtitle: 'Memory Echo Chamber',
    theme: biome,
    playerStart: { x: 2, y: 12 },
    legend: { '#': 'solid', '=': 'oneway', '^': 'spike', S: 'spring' },
    hint: 'An Echo Chamber forged from fading memories. Reach the Portal Stone!',
    map: [
      '..............................................',
      '..............................................',
      '..............................................',
      '..............................................',
      '..............................................',
      '..............................................',
      '..............................................',
      '......................=====...................',
      '..............................................',
      '............====..................====........',
      '..............................................',
      '..............................................',
      '..............................................',
      '..................S......^^...................',
      '################....############....##########',
      '################....############....##########',
    ],
    objects: [
      { type: 'checkpoint', x: 5, y: 13, label: 'Echo Hearth' },
      { type: 'coin', x: 7, y: 13 },
      { type: 'coin', x: 13, y: 8 },
      { type: 'coin', x: 14, y: 8 },
      { type: 'coin', x: 23, y: 6 },
      { type: 'coin', x: 24, y: 6 },
      { type: 'coin', x: 35, y: 8 },
      { type: enemyByBiome[biome], x: 11, y: 13 },
      { type: 'enemy.wisp', x: 23, y: 10 },
      { type: enemyByBiome[biome], x: 30, y: 13 },
      {
        type: 'relic',
        x: 24,
        y: 5,
        id: 'echo-trial-relic',
        name: 'Echo Fragment',
        kind: 'echo',
        icon: 'echoRelic',
        lore: 'Even shattered memories still remember the warmth of spring.',
      },
      { type: 'goal', x: 43, y: 13 },
    ],
  };
}

/**
 * Demo B (Track E): Schema-validated Procedural Echo Chamber via `askJson()` + `validateLevel()`.
 * Retries once on schema mismatch, and always falls back to a valid procedural Echo Trial offline.
 */
export async function generateEchoChamber(): Promise<{ level: LevelDef; live: boolean }> {
  const fallback = buildFallbackEchoChamber(Math.floor(Date.now() / 1000));

  if (!canAttemptLiveAi()) {
    registerLevel(fallback);
    return { level: fallback, live: false };
  }

  const system = `You design a compact 2D platformer stage for Decodify: The Last Ember.
Return ONE valid JSON object only. No markdown, no prose.
Schema:
{
  "id": "ai-echo",
  "world": 2,
  "name": string,
  "theme": "frostfall" | "whisperwood" | "crystal" | "forge" | "citadel",
  "playerStart": { "x": 2, "y": 11 },
  "legend": { "#": "solid", "=": "oneway", "^": "spike", "S": "spring" },
  "map": string[], // exactly 14 rows, each exactly 40 characters wide. Bottom 2 rows have '#' floors with small 3-tile gaps.
  "objects": [
    { "type": "coin" | "enemy.frostling" | "enemy.wisp" | "enemy.briarthorn" | "checkpoint" | "goal", "x": number, "y": number }
  ],
  "hint": string
}
Rules:
- Every map row MUST have identical length (40 chars). Only use '.', '#', '=', '^', 'S'.
- playerStart must be on '.' above '#' ground.
- Include exactly ONE "goal" object on '.' directly above '#' ground near x=37.
- Include 6-10 "coin" objects and 2-3 enemies.`;

  const guard = (value: unknown): value is LevelDef => {
    const res = validateLevel(value, 'ai-echo');
    return res.errors.length === 0;
  };

  let generated = await askJson<LevelDef>(
    'Create a short atmospheric Echo Trial chamber in Elarune with platforms, coins, 2 enemies, and a portal goal.',
    guard,
    { system, temperature: 0.5 },
  );

  if (!generated) {
    generated = await askJson<LevelDef>(
      'Retry: make sure all 14 rows in "map" are exactly 40 chars, playerStart is on ".", and objects has exactly 1 "goal".',
      guard,
      { system, temperature: 0.3 },
    );
  }

  if (generated) {
    const level: LevelDef = { ...generated, id: 'ai-echo', world: 2, subtitle: 'AI Echo Chamber' };
    registerLevel(level);
    bus.emit('ai:status', { mode: 'live', note: 'Echo Chamber forged' });
    return { level, live: true };
  }

  registerLevel(fallback);
  bus.emit('ai:status', { mode: 'offline' });
  return { level: fallback, live: false };
}
