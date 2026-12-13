import { BossSpec, EnemyArchetype, StageSpec, StageTeaserInfo, WaveSpec } from '../core/types';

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
 * 6 Distinct Xianxia Secret Realms (DOC-06 §2.2 + DOC-02 "爽3卡1" difficulty curve).
 * Each realm features a double-edged terrain causality mechanic tied to the 288-cell Spirit Field!
 * Preserves legacy saved IDs (`stage_qingyun`, `stage_magma`, `stage_swordtomb`) AND `stage_1`..`stage_6` aliases.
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
    firstClearBlueprints: 2,
    midBossId: 'flame_lord',
    finalBossId: 'ancient_treant',
    envDesc: '青云石桥灵脉温润，从凡人双剑起步，习得冰火雷神通镇压炎魔与古树王。',
    terrainMechanic: 'none',
    terrainTitle: '⛩️ 护山灵泉 · 聚灵启蒙',
    terrainDesc: '温和灵脉护持，适合熟悉五行相克、阵眼蓄能与分支进化。',
    teaserText: '下一重【赤焰熔谷】藏有可借火附魔的喷涌地火裂隙，首通赠 140 灵石与 3 份法宝图纸！',
  },
  {
    id: 'stage_magma',
    index: 1,
    name: '第二重 · 赤焰熔谷',
    subtitle: '地火裂隙 · 借火附魔',
    themeTag: '双刃地形 · 剑过火海',
    totalWaves: 5,
    enemyHpMult: 1.32,
    enemySpeedMult: 1.08,
    rewardMult: 1.35,
    firstClearStones: 140,
    firstClearBlueprints: 3,
    midBossId: 'flame_lord',
    finalBossId: 'iron_golem',
    envDesc: '火山熔谷间歇喷涌地火裂隙，站位引飞剑与黑洞穿火，可白嫖全屏烈焰附魔！',
    terrainMechanic: 'lava_fissures',
    terrainTitle: '🌋 地火裂隙 · 借火附魔',
    terrainDesc: '战场周期裂开地火写入火域：妖魔踩火微加速，但我方飞剑/黑洞穿火立获白嫖附魔与吞火超新星！',
    teaserText: '下一重【沧溟寒渊】将卷起极寒罡风与导电冰川，助你体验全图冰雷超导清屏！',
  },
  {
    id: 'stage_glacier',
    index: 2,
    name: '第三重 · 沧溟寒渊',
    subtitle: '极寒罡风 · 冰柱导电',
    themeTag: '寒脉极导 · 顺风御剑',
    totalWaves: 5,
    enemyHpMult: 1.62,
    enemySpeedMult: 1.14,
    rewardMult: 1.65,
    firstClearStones: 180,
    firstClearBlueprints: 4,
    midBossId: 'iron_golem',
    finalBossId: 'abyss_dragon',
    envDesc: '幽蓝冰川断桥寒雾弥漫，极寒罡风周期铺开导电冰脉，冰雷联动可瞬间贯穿全屏！',
    terrainMechanic: 'glacier_surge',
    terrainTitle: '🧊 极寒罡风 · 冰脉导电',
    terrainDesc: '周期寒潮在场域凝结宽广冰河：善用九霄雷链或万剑归宗穿冰，即可引爆全域极寒超导！',
    teaserText: '下一重【万毒灵森】是首个高能试炼关，善用「水生木·青木灵丹」与法宝强化可反客为主！',
  },
  {
    id: 'stage_venom',
    index: 3,
    name: '第四重 · 万毒灵森',
    subtitle: '古藤妖花 · 相生反噬',
    themeTag: '试炼卡点 · 五行相生',
    totalWaves: 5,
    enemyHpMult: 2.15,
    enemySpeedMult: 1.22,
    rewardMult: 2.15,
    firstClearStones: 220,
    firstClearBlueprints: 5,
    midBossId: 'ancient_treant',
    finalBossId: 'abyss_dragon',
    envDesc: '翡翠古林瘴气重重，妖潮攻势陡增；以冰水浇灌毒瘴结出青木灵丹，再以雷火引爆反杀！',
    terrainMechanic: 'venom_mist',
    terrainTitle: '🌿 万毒灵瘴 · 灵丹核爆',
    terrainDesc: '古林周期弥漫毒木灵瘴：任其蔓延会强化妖潮，但以火焚毒或以水凝丹可将其变成我方连环核弹库！',
    teaserText: '下一重【九幽剑冢】沉睡着可被唤醒的上古剑碑，剑冢魔君亲临等待你以剑破剑！',
  },
  {
    id: 'stage_swordtomb',
    index: 4,
    name: '第五重 · 九幽剑冢',
    subtitle: '万剑染煞 · 魔君亲临',
    themeTag: '宗师试炼 · 剑煞反斩',
    totalWaves: 5,
    enemyHpMult: 2.55,
    enemySpeedMult: 1.28,
    rewardMult: 2.6,
    firstClearStones: 280,
    firstClearBlueprints: 6,
    midBossId: 'abyss_dragon',
    finalBossId: 'sword_fiend',
    envDesc: '九幽剑冢断剑悬空，古剑碑周期激荡天剑雨；唯有大成流派与极限身法方能斩落剑冢魔君！',
    terrainMechanic: 'ancient_swords',
    terrainTitle: '🗡️ 古剑碑鸣 · 剑煞风暴',
    terrainDesc: '剑冢周期唤醒无主断剑降下剑雨洗地，配合万剑归宗与极限闪避反斩可打出毁天灭地连击！',
    teaserText: '终极秘境【混沌归墟】紫霄天劫纵横，双大妖轮番镇守，等你登临大罗金仙之巅！',
  },
  {
    id: 'stage_chaos',
    index: 5,
    name: '第六重 · 混沌归墟',
    subtitle: '紫霄天劫 · 乾坤折跃',
    themeTag: '飞升终章 · 天劫共鸣',
    totalWaves: 5,
    enemyHpMult: 3.15,
    enemySpeedMult: 1.34,
    rewardMult: 3.2,
    firstClearStones: 380,
    firstClearBlueprints: 8,
    midBossId: 'flame_lord',
    finalBossId: 'sword_fiend',
    envDesc: '星海裂隙紫金天雷滚滚，周期降下混沌天劫直劈妖潮并引燃全场五行因果，登顶飞升！',
    terrainMechanic: 'tribulation_bolts',
    terrainTitle: '🌩️ 归墟天劫 · 万法引爆',
    terrainDesc: '天劫紫雷周期劈落写入高压雷域：顺势铺设冰火毒场，即可触发四跳鸿蒙因果链清屏！',
    teaserText: '已登临当前最高秘境之巅！可继续挑战无尽试炼与通天剑塔冲击仙界榜首！',
  },
];

const LEGACY_STAGE_ALIASES: Record<string, string> = {
  stage_1: 'stage_qingyun',
  stage_2: 'stage_magma',
  stage_3: 'stage_glacier',
  stage_4: 'stage_venom',
  stage_5: 'stage_swordtomb',
  stage_6: 'stage_chaos',
};

/** Exact tuned XP curve & target realm levels per wave (Zero-to-Hero pacing!) */
export const XP_TABLE: readonly number[] = [18, 32, 52, 78, 112, 155, 208, 272, 350, 440];
export const WAVE_TARGET_LEVELS: readonly number[] = [3, 5, 6, 8, 10];

export function resolveCanonicalStageId(stageId: string): string {
  return LEGACY_STAGE_ALIASES[stageId] ?? stageId;
}

export function getStageSpec(stageId: string): StageSpec {
  const canonical = resolveCanonicalStageId(stageId);
  return STAGE_CATALOG.find((s) => s.id === canonical) ?? STAGE_CATALOG[0];
}

/**
 * Returns the dark-silhouette next-realm teaser (DOC-06 §4.6) for Victory/Stage-Select curiosity hooks.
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
