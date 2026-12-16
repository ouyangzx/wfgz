import { XP_TABLE_EXTENDED } from '../core/balanceFormulas';
import { BossSpec, EnemyArchetype, MinionRole, StageSpec, StageTeaserInfo, WaveSpec } from '../core/types';
import {
  REALM_BY_ID,
  REALM_CATALOG,
  STAGE_CATALOG,
  getStageByChapter,
  getStageSpec,
  getStagesInRealm,
  resolveCanonicalStageId,
} from './stages30';

export {
  REALM_BY_ID,
  REALM_CATALOG,
  STAGE_CATALOG,
  getStageByChapter,
  getStageSpec,
  getStagesInRealm,
  resolveCanonicalStageId,
};

export const ENEMY_ARCHETYPES: EnemyArchetype[] = [
  // Row 0 (atlasRow = 0, cols 0..3): Classic Vanguard Demons with Shan Hai Jing lineage
  {
    id: 'crimson_imp',
    name: '赤血小妖',
    baseHp: 26,
    speed: 2.65,
    scale: 0.62,
    colorHex: 0xb91c1c,
    hornColorHex: 0xffa94d,
    xpValue: 2,
    gateDamage: 3,
    element: 'fire',
    weight: 50,
    role: 'fodder',
    minChapter: 1,
    atlasCol: 0,
    atlasRow: 0,
    shanhaiOrigin: '《西山经》· 朱厌火卒',
    traitNote: '成群蜂拥突进，惧寒水冰封',
  },
  {
    id: 'shadow_runner',
    name: '幽影疾妖',
    baseHp: 19,
    speed: 3.55,
    scale: 0.54,
    colorHex: 0x6b21a8,
    hornColorHex: 0xe879f9,
    xpValue: 2,
    gateDamage: 2,
    element: 'void',
    weight: 28,
    role: 'rusher',
    minChapter: 1,
    atlasCol: 1,
    atlasRow: 0,
    shanhaiOrigin: '《海内经》· 魍魉影魅',
    traitNote: '身法迅捷游走，惧九霄神雷与金剑',
  },
  {
    id: 'venom_crawler',
    name: '毒林精怪',
    baseHp: 34,
    speed: 2.35,
    scale: 0.66,
    colorHex: 0x15803d,
    hornColorHex: 0xa3e635,
    xpValue: 3,
    gateDamage: 3,
    element: 'wood',
    weight: 16,
    role: 'fodder',
    minChapter: 1,
    atlasCol: 2,
    atlasRow: 0,
    shanhaiOrigin: '《南山经》· 蛊雕毒雏',
    traitNote: '身携草木毒瘴，遇金剑破防、遇火雷连环引爆',
  },
  {
    id: 'crimson_brute',
    name: '血甲妖卒',
    baseHp: 78,
    speed: 1.95,
    scale: 0.96,
    colorHex: 0xe11d48,
    hornColorHex: 0xfde047,
    xpValue: 5,
    gateDamage: 6,
    element: 'fire',
    weight: 10,
    role: 'heavy',
    minChapter: 1,
    atlasCol: 3,
    atlasRow: 0,
    shanhaiOrigin: '《中山经》· 犀渠铁卒',
    traitNote: '厚血重躯压阵，迫近山门威胁极高',
  },
  // Row 1 (atlasRow = 1, cols 0..3): 4 Shan Hai Jing Tactical Minions
  {
    id: 'bi_fang_spark',
    name: '毕方火雀',
    baseHp: 24,
    speed: 3.3,
    scale: 0.68,
    colorHex: 0xf97316,
    hornColorHex: 0x38e8d8,
    xpValue: 3,
    gateDamage: 4,
    element: 'fire',
    weight: 14,
    role: 'tactical',
    minChapter: 4,
    atlasCol: 0,
    atlasRow: 1,
    behaviorTag: 'ember_dive',
    shanhaiOrigin: '《西山经》· 毕方',
    traitNote: '陨落炸裂赤炎余烬，飞剑穿火可反借附魔',
  },
  {
    id: 'fei_yi_frost',
    name: '肥遗寒蛇',
    baseHp: 42,
    speed: 2.45,
    scale: 0.72,
    colorHex: 0x06b6d4,
    hornColorHex: 0xbae6fd,
    xpValue: 4,
    gateDamage: 3,
    element: 'water',
    weight: 12,
    role: 'tactical',
    minChapter: 1,
    atlasCol: 1,
    atlasRow: 1,
    behaviorTag: 'frost_mist',
    shanhaiOrigin: '《北山经》· 肥遗',
    traitNote: '周身寒雾迟滞灵塔，雷链击之立触发超导',
  },
  {
    id: 'qiong_qi_raider',
    name: '穷奇雷翼',
    baseHp: 38,
    speed: 3.15,
    scale: 0.74,
    colorHex: 0x9333ea,
    hornColorHex: 0xfde047,
    xpValue: 4,
    gateDamage: 4,
    element: 'thunder',
    weight: 11,
    role: 'rusher',
    minChapter: 6,
    atlasCol: 2,
    atlasRow: 1,
    behaviorTag: 'thunder_blink',
    shanhaiOrigin: '《海内北经》· 穷奇',
    traitNote: '周期振翼雷闪突进，冰封或土/木克制截断',
  },
  {
    id: 'xuan_gui_shell',
    name: '旋龟岩甲',
    baseHp: 96,
    speed: 1.72,
    scale: 0.98,
    colorHex: 0xb45309,
    hornColorHex: 0xfbbf24,
    xpValue: 6,
    gateDamage: 7,
    element: 'earth',
    weight: 10,
    role: 'heavy',
    minChapter: 3,
    atlasCol: 3,
    atlasRow: 1,
    behaviorTag: 'rock_shell',
    shanhaiOrigin: '《南山经》· 旋龟',
    traitNote: '玄岩背甲减免四成半外伤，五行因果反应可震碎',
  },
  // Ch.16+ & Ch.26+ Late-Game Ecological Specialists (§5.2, reuse atlas cells with signature tint, 0 extra DC!)
  {
    id: 'spirit_bloom_flower',
    name: '噬灵妖花',
    baseHp: 52,
    speed: 2.0,
    scale: 0.78,
    colorHex: 0x10b981,
    hornColorHex: 0xf472b6,
    xpValue: 5,
    gateDamage: 4,
    element: 'wood',
    weight: 12,
    role: 'tactical',
    minChapter: 16,
    atlasCol: 2,
    atlasRow: 0,
    behaviorTag: 'heal_pulse',
    shanhaiOrigin: '《中山经》· 帝休妖莲',
    traitNote: '周期绽放灵脉为周边妖众回血，灼烧禁疗或金剑优先点杀',
  },
  {
    id: 'void_rift_stalker',
    name: '虚空裂隙使',
    baseHp: 58,
    speed: 3.4,
    scale: 0.76,
    colorHex: 0x4f46e5,
    hornColorHex: 0x38bdf8,
    xpValue: 6,
    gateDamage: 5,
    element: 'void',
    weight: 12,
    role: 'tactical',
    minChapter: 26,
    atlasCol: 1,
    atlasRow: 0,
    behaviorTag: 'void_phase',
    shanhaiOrigin: '《大荒西经》· 归墟影使',
    traitNote: '周期穿梭虚空闪现突袭，惧九霄天雷正法镇压',
  },
];

export const BOSS_CATALOG: Record<string, BossSpec> = {
  flame_lord: {
    id: 'flame_lord',
    name: '焚天炎魔',
    element: 'fire',
    baseHp: 6800,
    baseShield: 2400, // 0.353
    speed: 1.05,
    telegraphInterval: 3.5,
    telegraphCount: 3,
    trait: 'flame_aura',
    traitHint: '烈焰厚盾 · 💧冰龙极速破盾×300%',
    shanhaiOrigin: '《大荒西经》· 炎荒魔君',
    spriteFile: 'boss_flame_lord.webp',
  },
  ancient_treant: {
    id: 'ancient_treant',
    name: '幽冥古树王',
    element: 'wood',
    baseHp: 7600,
    baseShield: 2630, // 0.346 (Ch.1 final = 1.16万 / 0.40万!)
    speed: 0.88,
    telegraphInterval: 3.3,
    telegraphCount: 3,
    trait: 'regen_roots',
    traitHint: '疯狂回血 · 🔥灼烧禁疗 / ⚔️金系破甲',
    shanhaiOrigin: '《海内经》· 建木枯妖',
    spriteFile: 'boss_ancient_treant.png',
  },
  iron_golem: {
    id: 'iron_golem',
    name: '玄铁石傀',
    element: 'earth',
    baseHp: 8400,
    baseShield: 2900, // 0.345
    speed: 0.82,
    telegraphInterval: 3.0,
    telegraphCount: 4,
    trait: 'iron_armor',
    traitHint: '重甲减伤 · 🌿木毒/⚡🔥雷火超载双倍破盾破霸体',
    shanhaiOrigin: '《中山经》· 昆吾玄傀',
    spriteFile: 'boss_iron_golem.png',
  },
  abyss_dragon: {
    id: 'abyss_dragon',
    name: '沧溟蛟龙',
    element: 'water',
    baseHp: 7900,
    baseShield: 2700, // 0.342
    speed: 1.15,
    telegraphInterval: 2.8,
    telegraphCount: 4,
    trait: 'frost_surge',
    traitHint: '寒雾护体 · ⚡雷链水面导电 / ⛰️土系镇压破盾',
    shanhaiOrigin: '《中山经》· 沧渊应蛟',
    spriteFile: 'boss_abyss_dragon.png',
  },
  sword_fiend: {
    id: 'sword_fiend',
    name: '剑冢魔君',
    element: 'metal',
    baseHp: 8100,
    baseShield: 2780, // 0.343
    speed: 1.2,
    telegraphInterval: 2.6,
    telegraphCount: 4,
    trait: 'blade_reflect',
    traitHint: '剑甲偏折 · 🔥烈焰熔金破甲 / 🌀虚空副克',
    shanhaiOrigin: '《大荒东经》· 蚩尤剑煞',
    spriteFile: 'boss_sword_fiend.png',
  },
  xiang_liu: {
    id: 'xiang_liu',
    name: '相柳 · 九首毒蛟',
    element: 'wood',
    baseHp: 7800,
    baseShield: 2650, // 0.340
    speed: 0.96,
    telegraphInterval: 2.85,
    telegraphCount: 4,
    trait: 'venom_hydra',
    traitHint: '九首毒泽 · ⚔️金剑主克 / 🔥业火焚毒 / 💧水生木凝丹反噬',
    shanhaiOrigin: '《海外北经》· 共工之臣九首毒蛟',
    spriteFile: 'boss_xiang_liu.png',
  },
  tao_tie: {
    id: 'tao_tie',
    name: '饕餮 · 吞天凶兽',
    element: 'earth',
    baseHp: 8500,
    baseShield: 2950, // 0.347
    speed: 0.9,
    telegraphInterval: 2.75,
    telegraphCount: 4,
    trait: 'devour_vortex',
    traitHint: '吞天噬灵 · 🌿木系主克 / ⚡🔥雷火过载双倍反噬巨口',
    shanhaiOrigin: '《北山经》· 钩吾山食人凶兽',
    spriteFile: 'boss_tao_tie.png',
  },
  jiu_wei_hu: {
    id: 'jiu_wei_hu',
    name: '九尾天狐 · 青丘妖圣',
    element: 'thunder',
    baseHp: 7300,
    baseShield: 2520, // 0.345
    speed: 1.24,
    telegraphInterval: 2.6,
    telegraphCount: 4,
    trait: 'nine_tail_mirage',
    traitHint: '青丘幻影 · ⛰️土/🌿木克制 / ❄️⚡极寒超导与极限闪避破妖雾',
    shanhaiOrigin: '《南山经》· 青丘之山九尾妖圣',
    spriteFile: 'boss_jiu_wei_hu.png',
  },
  zhu_yin: {
    id: 'zhu_yin',
    name: '烛阴 · 衔烛昼夜神',
    element: 'void',
    baseHp: 7600,
    baseShield: 2630, // 0.346 (Ch.30 exact 320万 / 110万!)
    speed: 1.08,
    telegraphInterval: 2.55,
    telegraphCount: 5,
    trait: 'day_night_shift',
    traitHint: '昼夜轮转 · ⚡神雷恒克虚空 / 昼惧💧极寒破炎，夜惧⚡天雷破冥',
    shanhaiOrigin: '《大荒北经》· 钟山衔烛之神',
    spriteFile: 'boss_zhu_yin.png',
  },
};

export const BOSS_SEQUENCE = [
  'flame_lord',
  'ancient_treant',
  'iron_golem',
  'xiang_liu',
  'abyss_dragon',
  'tao_tie',
  'jiu_wei_hu',
  'sword_fiend',
  'zhu_yin',
];

/** Exact tuned 15-level Plan A XP curve & 5-wave target realm levels (smooth +2/wave arc!) */
export const XP_TABLE: readonly number[] = XP_TABLE_EXTENDED;
export const WAVE_TARGET_LEVELS: readonly number[] = [2, 4, 6, 8, 10];

/**
 * Returns the dark-silhouette next-chapter teaser for Victory/Stage-Select curiosity hooks.
 */
export function getNextStageTeaser(currentStageId: string): StageTeaserInfo | null {
  const cur = getStageSpec(currentStageId);
  const next = STAGE_CATALOG[cur.index + 1];
  if (!next) return null;
  const finalBoss = BOSS_CATALOG[next.finalBossId];
  return {
    stageId: next.id,
    index: next.index,
    name: next.name,
    subtitle: next.subtitle,
    terrainTitle: next.terrainTitle,
    terrainDesc: next.terrainDesc,
    teaserText: cur.teaserText ?? next.envDesc,
    finalBossName: finalBoss?.name ?? '秘境大妖',
    firstClearStones: next.firstClearStones,
    firstClearBlueprints: next.firstClearBlueprints ?? 2,
  };
}

/**
 * v0.20 Golden Mini-Game 5-Wave Tension-Release Pacing Script:
 * - Ch.1–Ch.2 Fast-Hook Onboarding (~190s / 3.1m crisp arc so new players hit Mid-Boss by 80s & clear < 3.5m!):
 *     W1 (30s) -> W2 (35s) -> W3 Mid-Boss (40s) -> W4 Peak Musou + Fusion Awake (40s) -> W5 Final Boss (45s)
 * - Ch.3+ Strategic Chapters (~235s / 3.9m with escalating frontline pressure for true Near-Miss [15-45%] tension!)
 */
export function getStageWaveSpec(stageId: string, wave: number): WaveSpec {
  const stage = getStageSpec(stageId);
  const fastHook = stage.chapter <= 2;

  if (wave === 1) {
    return {
      wave: 1,
      durationSec: fastHook ? 30 : 35,
      targetDensity: fastHook ? 22 : 24,
      spawnRate: fastHook ? 5.6 : 5.4,
      burstInterval: fastHook ? 12 : 14,
      burstSize: fastHook ? 8 : 8,
    };
  }
  if (wave === 2) {
    return {
      wave: 2,
      durationSec: fastHook ? 35 : 42,
      targetDensity: fastHook ? 54 : 58,
      spawnRate: fastHook ? 12.5 : 12.0,
      burstInterval: fastHook ? 11.5 : 12.5,
      burstSize: fastHook ? 14 : 15,
    };
  }
  if (wave === 3) {
    return {
      wave: 3,
      durationSec: fastHook ? 40 : 48,
      targetDensity: fastHook ? 82 : 90,
      spawnRate: fastHook ? 18.0 : 18.5,
      bossId: stage.midBossId,
      burstInterval: fastHook ? 10.5 : 11.0,
      burstSize: fastHook ? 20 : 22,
    };
  }
  if (wave === 4) {
    return {
      wave: 4,
      durationSec: fastHook ? 40 : 50,
      targetDensity: fastHook ? 160 : 170,
      spawnRate: fastHook ? 34 : 35,
      burstInterval: fastHook ? 9.5 : 10.0,
      burstSize: fastHook ? 30 : 32,
    };
  }
  if (wave === 5) {
    return {
      wave: 5,
      durationSec: fastHook ? 45 : 60,
      targetDensity: fastHook ? 130 : 145,
      spawnRate: fastHook ? 26 : 28,
      bossId: stage.finalBossId,
      burstInterval: fastHook ? 10.0 : 10.5,
      burstSize: fastHook ? 26 : 28,
    };
  }

  // Endless mode (Wave 6+)
  const endlessOffset = wave - 6;
  return {
    wave,
    durationSec: 58,
    targetDensity: Math.min(240, 150 + endlessOffset * 15),
    spawnRate: Math.min(48, 28 + endlessOffset * 3),
    bossId: BOSS_SEQUENCE[(stage.index + endlessOffset) % BOSS_SEQUENCE.length],
    burstInterval: Math.max(8.0, 11.0 - endlessOffset * 0.35),
    burstSize: Math.min(42, 26 + endlessOffset * 3),
  };
}

/** Backwards-compatible wrapper defaulting to Stage 1 (`stage_qingyun`). */
export function getWaveSpec(wave: number): WaveSpec {
  return getStageWaveSpec('stage_qingyun', wave);
}

/** Exact Wave 1..5 Role Ratios (§5.2): fodder / rusher / heavy / tactical */
const WAVE_ROLE_WEIGHTS: readonly Record<MinionRole, number>[] = [
  { fodder: 0.72, rusher: 0.2, heavy: 0.08, tactical: 0.0 }, // W1: 0 tactical
  { fodder: 0.54, rusher: 0.22, heavy: 0.12, tactical: 0.12 }, // W2
  { fodder: 0.45, rusher: 0.2, heavy: 0.15, tactical: 0.2 }, // W3
  { fodder: 0.6, rusher: 0.15, heavy: 0.1, tactical: 0.15 }, // W4: Peak fodder musou flood!
  { fodder: 0.4, rusher: 0.2, heavy: 0.2, tactical: 0.2 }, // W5: Heavy + tactical vanguard
];

/**
 * Ecological + Wave-Role Weighted Minion Selector (§5.2):
 * 1. Picks a combat role from the wave's tension-release ratio (e.g. W1 has 0% tactical, W4 has 60% fodder).
 * 2. Filters archetypes unlocked at `chapterNum` (`a.minChapter <= chapterNum`) and applies the realm's
 *    `archetypeWeightOverride` so each of the 6 Secret Realms has a distinct battlefield identity.
 */
export function pickWeightedArchetype(
  wave = 1,
  stageIndex = 0,
  stageSpec?: StageSpec
): EnemyArchetype {
  const spec = stageSpec ?? STAGE_CATALOG[Math.max(0, Math.min(STAGE_CATALOG.length - 1, stageIndex))] ?? STAGE_CATALOG[0];
  const chapter = spec.chapter ?? stageIndex + 1;
  const overrides = spec.archetypeWeightOverride;

  const roleDist = WAVE_ROLE_WEIGHTS[Math.min(WAVE_ROLE_WEIGHTS.length - 1, Math.max(0, wave - 1))];
  // Roll target role first
  const roleRoll = Math.random();
  let accRole = 0;
  let desiredRole: MinionRole = 'fodder';
  const roles: readonly MinionRole[] = ['fodder', 'rusher', 'heavy', 'tactical'];
  for (let i = 0; i < roles.length; i++) {
    accRole += roleDist[roles[i]];
    if (roleRoll <= accRole) {
      desiredRole = roles[i];
      break;
    }
  }

  // First try picking within the rolled role; fall back to any unlocked archetype if empty
  const pickFromCandidates = (matchRole: boolean): EnemyArchetype | null => {
    let total = 0;
    for (let i = 0; i < ENEMY_ARCHETYPES.length; i++) {
      const a = ENEMY_ARCHETYPES[i];
      if ((a.minChapter ?? 1) > chapter) continue;
      if (wave === 1 && chapter <= 5 && a.role === 'tactical') continue;
      if (matchRole && (a.role ?? 'fodder') !== desiredRole) continue;
      const mult = overrides?.[a.id] ?? 1.0;
      total += a.weight * mult;
    }
    if (total <= 0) return null;
    let roll = Math.random() * total;
    for (let i = 0; i < ENEMY_ARCHETYPES.length; i++) {
      const a = ENEMY_ARCHETYPES[i];
      if ((a.minChapter ?? 1) > chapter) continue;
      if (wave === 1 && chapter <= 5 && a.role === 'tactical') continue;
      if (matchRole && (a.role ?? 'fodder') !== desiredRole) continue;
      const mult = overrides?.[a.id] ?? 1.0;
      roll -= a.weight * mult;
      if (roll <= 0) return a;
    }
    return null;
  };

  return pickFromCandidates(true) ?? pickFromCandidates(false) ?? ENEMY_ARCHETYPES[0];
}
