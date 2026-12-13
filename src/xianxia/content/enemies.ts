import { BossSpec, EnemyArchetype, StageSpec, WaveSpec } from '../core/types';

export const ENEMY_ARCHETYPES: EnemyArchetype[] = [
  {
    id: 'crimson_imp',
    name: '赤血小妖',
    baseHp: 26,
    speed: 3.1,
    scale: 0.62,
    colorHex: 0xb91c1c,
    hornColorHex: 0xffa94d,
    xpValue: 2,
    gateDamage: 3,
    element: 'fire',
    weight: 50,
  },
  {
    id: 'shadow_runner',
    name: '幽影疾妖',
    baseHp: 19,
    speed: 4.3,
    scale: 0.54,
    colorHex: 0x6b21a8,
    hornColorHex: 0xe879f9,
    xpValue: 2,
    gateDamage: 2,
    element: 'void',
    weight: 28,
  },
  {
    id: 'venom_crawler',
    name: '毒林精怪',
    baseHp: 34,
    speed: 2.7,
    scale: 0.66,
    colorHex: 0x15803d,
    hornColorHex: 0xa3e635,
    xpValue: 3,
    gateDamage: 3,
    element: 'wood',
    weight: 14,
  },
  {
    id: 'crimson_brute',
    name: '血甲妖卒',
    baseHp: 78,
    speed: 2.2,
    scale: 0.96,
    colorHex: 0xe11d48,
    hornColorHex: 0xfde047,
    xpValue: 5,
    gateDamage: 6,
    element: 'fire',
    weight: 8,
  },
];

export const BOSS_CATALOG: Record<string, BossSpec> = {
  flame_lord: {
    id: 'flame_lord',
    name: '焚天炎魔',
    element: 'fire',
    baseHp: 5800,
    baseShield: 2200,
    speed: 1.05,
    telegraphInterval: 3.5,
    telegraphCount: 3,
    trait: 'flame_aura',
    traitHint: '烈焰厚盾 · 💧冰龙极速破盾×300%',
  },
  ancient_treant: {
    id: 'ancient_treant',
    name: '幽冥古树王',
    element: 'wood',
    baseHp: 7600,
    baseShield: 2400,
    speed: 0.88,
    telegraphInterval: 3.3,
    telegraphCount: 3,
    trait: 'regen_roots',
    traitHint: '疯狂回血 · 🔥灼烧禁疗 / ⚔️金系破甲',
  },
  iron_golem: {
    id: 'iron_golem',
    name: '玄铁石傀',
    element: 'earth',
    baseHp: 9900,
    baseShield: 3300,
    speed: 0.82,
    telegraphInterval: 3.0,
    telegraphCount: 4,
    trait: 'iron_armor',
    traitHint: '重甲减伤 · 🌿木毒/⚡雷火超载破霸体',
  },
  abyss_dragon: {
    id: 'abyss_dragon',
    name: '沧溟蛟龙',
    element: 'water',
    baseHp: 13000,
    baseShield: 4050,
    speed: 1.15,
    telegraphInterval: 2.8,
    telegraphCount: 4,
    trait: 'frost_surge',
    traitHint: '寒雾护体 · ⚡雷链水面导电双倍破盾',
  },
  sword_fiend: {
    id: 'sword_fiend',
    name: '剑冢魔君',
    element: 'metal',
    baseHp: 16800,
    baseShield: 5000,
    speed: 1.2,
    telegraphInterval: 2.6,
    telegraphCount: 4,
    trait: 'blade_reflect',
    traitHint: '剑甲偏折 · 🔥烈焰熔金破甲',
  },
};

export const BOSS_SEQUENCE = ['flame_lord', 'ancient_treant', 'iron_golem', 'abyss_dragon', 'sword_fiend'];

/**
 * 3 Structured Xianxia Secret Realms (5 waves ~4 min each -> Victory + optional Endless Trial!)
 */
export const STAGE_CATALOG: StageSpec[] = [
  {
    id: 'stage_qingyun',
    index: 0,
    name: '第一重 · 青云山门',
    subtitle: '妖潮初现 · 凡剑问道',
    themeTag: '守山启蒙 · 冰火雷破封',
    totalWaves: 5,
    enemyHpMult: 1.0,
    enemySpeedMult: 1.0,
    rewardMult: 1.0,
    firstClearStones: 80,
    midBossId: 'flame_lord',
    finalBossId: 'ancient_treant',
    envDesc: '青云石桥灵脉温润，从凡人双剑起步，习得冰火雷神通镇压炎魔与古树王。',
  },
  {
    id: 'stage_magma',
    index: 1,
    name: '第二重 · 赤焰熔谷',
    subtitle: '地火狂涌 · 铁甲石魔',
    themeTag: '进阶渡劫 · 超导破甲',
    totalWaves: 5,
    enemyHpMult: 1.48,
    enemySpeedMult: 1.12,
    rewardMult: 1.45,
    firstClearStones: 140,
    midBossId: 'iron_golem',
    finalBossId: 'abyss_dragon',
    envDesc: '熔谷妖潮血厚疾行，玄铁石傀与沧溟蛟龙联袂来袭，考验分支构筑与大招爆发！',
  },
  {
    id: 'stage_swordtomb',
    index: 2,
    name: '第三重 · 九幽剑冢',
    subtitle: '万剑染煞 · 魔君亲临',
    themeTag: '宗师终试 · 禁忌誓约',
    totalWaves: 5,
    enemyHpMult: 2.05,
    enemySpeedMult: 1.24,
    rewardMult: 2.0,
    firstClearStones: 240,
    midBossId: 'abyss_dragon',
    finalBossId: 'sword_fiend',
    envDesc: '九幽剑煞漫天，唯有大成流派、三塔诛仙阵与禁忌誓约方能斩落剑冢魔君！',
  },
];

/** Exact tuned XP curve & target realm levels per wave (Zero-to-Hero pacing!) */
export const XP_TABLE: readonly number[] = [18, 32, 52, 78, 112, 155, 208, 272, 350, 440];
export const WAVE_TARGET_LEVELS: readonly number[] = [3, 5, 6, 8, 10];

export function getStageSpec(stageId: string): StageSpec {
  return STAGE_CATALOG.find((s) => s.id === stageId) ?? STAGE_CATALOG[0];
}

/**
 * 5-Wave dramatic run script per Stage (+ clean Endless Mode scaling for wave >= 6):
 * - Wave 1 (35s): Sparse 22-demon warm-up for mortal 2-sword opening -> fast 1st & 2nd unseals
 * - Wave 2 (45s): 75 demons + Elite + Qi Node event
 * - Wave 3 (55s): 125 demons + Mid-Stage Boss showdown
 * - Wave 4 (60s): 235+ massive horde + Twin Elites + Qi Node (power fantasy climax!)
 * - Wave 5 (70s): 190 demons + Final Stage Boss (defeating triggers Victory!)
 */
export function getStageWaveSpec(stageId: string, wave: number): WaveSpec {
  const stage = getStageSpec(stageId);

  if (wave === 1) {
    return {
      wave: 1,
      durationSec: 35,
      targetDensity: 22,
      spawnRate: 6,
      burstInterval: 14,
      burstSize: 8,
    };
  }
  if (wave === 2) {
    return {
      wave: 2,
      durationSec: 45,
      targetDensity: 75,
      spawnRate: 18,
      burstInterval: 11,
      burstSize: 18,
    };
  }
  if (wave === 3) {
    return {
      wave: 3,
      durationSec: 55,
      targetDensity: 125,
      spawnRate: 28,
      bossId: stage.midBossId,
      burstInterval: 10,
      burstSize: 26,
    };
  }
  if (wave === 4) {
    return {
      wave: 4,
      durationSec: 60,
      targetDensity: 235,
      spawnRate: 52,
      burstInterval: 8.5,
      burstSize: 44,
    };
  }
  if (wave === 5) {
    return {
      wave: 5,
      durationSec: 70,
      targetDensity: 190,
      spawnRate: 40,
      bossId: stage.finalBossId,
      burstInterval: 9,
      burstSize: 38,
    };
  }

  // Endless mode (Wave 6+)
  const endlessOffset = wave - 6;
  return {
    wave,
    durationSec: 52,
    targetDensity: Math.min(460, 240 + endlessOffset * 48),
    spawnRate: Math.min(78, 52 + endlessOffset * 8),
    bossId: BOSS_SEQUENCE[(stage.index + endlessOffset) % BOSS_SEQUENCE.length],
    burstInterval: Math.max(5.5, 8.2 - endlessOffset * 0.45),
    burstSize: Math.min(60, 42 + endlessOffset * 5),
  };
}

/** Backwards-compatible wrapper defaulting to Stage 1 (`stage_qingyun`). */
export function getWaveSpec(wave: number): WaveSpec {
  return getStageWaveSpec('stage_qingyun', wave);
}

export function pickWeightedArchetype(): EnemyArchetype {
  const total = ENEMY_ARCHETYPES.reduce((s, a) => s + a.weight, 0);
  let roll = Math.random() * total;
  for (const a of ENEMY_ARCHETYPES) {
    roll -= a.weight;
    if (roll <= 0) return a;
  }
  return ENEMY_ARCHETYPES[0];
}
