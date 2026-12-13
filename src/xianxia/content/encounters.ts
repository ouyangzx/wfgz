import {
  BossSecretCounterId,
  BossSecretCounterSpec,
  DynamicEncounterId,
  DynamicEncounterSpec,
  ElementType,
  StageForkId,
  StageForkOption,
  TerrainMechanicId,
} from '../core/types';

// ==================== 1. 8 DYNAMIC BATTLEFIELD ENCOUNTERS (DOC-06 §4.2) ====================

export const DYNAMIC_ENCOUNTERS: readonly DynamicEncounterSpec[] = [
  {
    id: 'qi_node',
    name: '聚灵阵眼',
    icon: '⛩️',
    accent: '#fde047',
    colorHex: 0xfde047,
    weight: 22,
    minWave: 1,
    durationSec: 13,
    captureRadius: 3.3,
    captureSec: 2.5,
    riskTag: '走位占圈',
    rewardTag: '剑心充能 +45% · 气血恢复',
    desc: '踏入金色聚灵阵眼坚守 2.5 秒，立充太极剑心并恢复修士与护山阵气血。',
    promptText: '⛩️ 聚灵阵眼降临 · 踏入光圈 2.5 秒充剑心！',
  },
  {
    id: 'elite_chest',
    name: '仙宝灵匣',
    icon: '🎁',
    accent: '#fbbf24',
    colorHex: 0xfbbf24,
    weight: 18,
    minWave: 1,
    durationSec: 22,
    captureRadius: 2.4,
    captureSec: 0.1,
    riskTag: '靠近启封',
    rewardTag: '免费八卦灵匣三选一（可触发天胡暴击）',
    desc: '走近开启遗落仙宝灵匣，立刻获得一次免费悟道突破，并有机会暴击天胡！',
    promptText: '🎁 仙宝灵匣现世 · 走近拾取免费悟道！',
  },
  {
    id: 'ancient_sword_stele',
    name: '上古剑碑',
    icon: '🗡️',
    accent: '#67e8f9',
    colorHex: 0x67e8f9,
    weight: 15,
    minWave: 2,
    durationSec: 16,
    captureRadius: 3.0,
    captureSec: 1.6,
    riskTag: '近碑引剑',
    rewardTag: '唤醒免费青莲剑意残碑 + 剑雨齐射',
    desc: '以灵气唤醒沉睡的上古断剑碑，原地立起一座免费剑意残碑并降下全屏天剑雨！',
    promptText: '🗡️ 发现沉睡上古剑碑 · 靠近引动免费剑塔！',
  },
  {
    id: 'demon_altar',
    name: '封印魔碑',
    icon: '🗿',
    accent: '#fb7185',
    colorHex: 0xfb7185,
    weight: 13,
    minWave: 2,
    durationSec: 15,
    captureRadius: 3.1,
    captureSec: 1.5,
    riskTag: '高危解封',
    rewardTag: '斩杀古妖将必掉双倍灵石 + 仙宝灵匣',
    desc: '主动踏入血纹祭坛破除封印，释放强悍古妖将；斩杀后立获巨额灵石与仙宝灵匣！',
    promptText: '🗿 封印魔碑震颤 · 靠近解封赢双倍仙宝！',
  },
  {
    id: 'spirit_spring',
    name: '护山灵泉',
    icon: '💧',
    accent: '#34d399',
    colorHex: 0x34d399,
    weight: 14,
    minWave: 1,
    durationSec: 14,
    captureRadius: 3.4,
    captureSec: 1.8,
    riskTag: '沐泉回元',
    rewardTag: '护山阵与修士双回 25% 气血 + 灵脉水泽',
    desc: '在清澈灵泉中短暂停留，大幅修补护山大阵并在脚下铺开宽广冰水灵脉助阵。',
    promptText: '💧 护山灵泉涌出 · 踏入双回气血并铺水脉！',
  },
  {
    id: 'thunder_pylon',
    name: '九霄雷桩',
    icon: '⚡',
    accent: '#c084fc',
    colorHex: 0xc084fc,
    weight: 13,
    minWave: 2,
    durationSec: 15,
    captureRadius: 3.0,
    captureSec: 1.5,
    riskTag: '触桩引雷',
    rewardTag: '召唤九霄连环天雷 + 12 秒全法术急速',
    desc: '靠近引动上古引雷桩，立即劈落 6 道九霄神雷清空妖潮并赋予 12 秒灵脉急速！',
    promptText: '⚡ 九霄雷桩现身 · 靠近引雷轰杀全场！',
  },
  {
    id: 'golden_bounty_imp',
    name: '金光运宝妖',
    icon: '🦝',
    accent: '#facc15',
    colorHex: 0xfacc15,
    weight: 12,
    minWave: 2,
    durationSec: 12,
    captureRadius: 2.8,
    captureSec: 0.2,
    riskTag: '限时拦截',
    rewardTag: '拦截立爆 +35 灵石 + 满地天道灵珠',
    desc: '背负金囊的运宝妖限时横穿山门！在它逃离前贴身截杀，立爆大量灵石与充能灵珠。',
    promptText: '🦝 金光运宝妖窜过！快截停爆巨额灵石！',
  },
  {
    id: 'realm_rift',
    name: '黄金财宝裂隙',
    icon: '🌀',
    accent: '#e879f9',
    colorHex: 0xe879f9,
    weight: 8,
    minWave: 2,
    durationSec: 14,
    captureRadius: 3.2,
    captureSec: 1.2,
    riskTag: '稀有秘境 12%',
    rewardTag: '全屏经验喷泉 + 额外法宝图纸 ×1 + 剑心满盈',
    desc: '极为罕见的紫金归墟裂隙！触碰开启后天降灵气星河，赠送法宝图纸并直接灌满剑心！',
    promptText: '🌀 罕见【黄金财宝裂隙】降临 · 速去采撷！',
  },
];

export const ENCOUNTER_BY_ID = new Map<DynamicEncounterId, DynamicEncounterSpec>(
  DYNAMIC_ENCOUNTERS.map((e) => [e.id, e])
);

export function getEncounterSpec(id: DynamicEncounterId): DynamicEncounterSpec {
  return ENCOUNTER_BY_ID.get(id) ?? DYNAMIC_ENCOUNTERS[0];
}

// Reusable scratch pool to keep rollRunEncounterSequence lightweight (tiny 4-element output)
const ENCOUNTER_CANDIDATE_POOL: DynamicEncounterSpec[] = [];

/**
 * Selects `count` non-repeating dynamic encounters for a single run, ensuring variety across runs
 * and honoring minimum wave & stage pacing.
 */
export function rollRunEncounterSequence(
  count = 3,
  stageIndex = 0,
  wave = 2
): DynamicEncounterId[] {
  const safeCount = Math.max(1, Math.min(DYNAMIC_ENCOUNTERS.length, count));
  ENCOUNTER_CANDIDATE_POOL.length = 0;
  for (let i = 0; i < DYNAMIC_ENCOUNTERS.length; i++) {
    const spec = DYNAMIC_ENCOUNTERS[i];
    if (spec.minWave <= wave) {
      ENCOUNTER_CANDIDATE_POOL.push(spec);
    }
  }

  const picked: DynamicEncounterId[] = [];
  for (let n = 0; n < safeCount && ENCOUNTER_CANDIDATE_POOL.length > 0; n++) {
    let totalWeight = 0;
    for (let i = 0; i < ENCOUNTER_CANDIDATE_POOL.length; i++) {
      const sp = ENCOUNTER_CANDIDATE_POOL[i];
      // Higher stages slightly boost rare encounters (realm_rift, ancient_sword_stele, demon_altar)
      const stageBoost = sp.id === 'realm_rift' || sp.id === 'ancient_sword_stele' ? stageIndex * 2 : 0;
      totalWeight += sp.weight + stageBoost;
    }
    let roll = Math.random() * totalWeight;
    let chosenIdx = 0;
    for (let i = 0; i < ENCOUNTER_CANDIDATE_POOL.length; i++) {
      const sp = ENCOUNTER_CANDIDATE_POOL[i];
      const stageBoost = sp.id === 'realm_rift' || sp.id === 'ancient_sword_stele' ? stageIndex * 2 : 0;
      roll -= sp.weight + stageBoost;
      if (roll <= 0) {
        chosenIdx = i;
        break;
      }
    }
    picked.push(ENCOUNTER_CANDIDATE_POOL[chosenIdx].id);
    ENCOUNTER_CANDIDATE_POOL.splice(chosenIdx, 1);
  }
  return picked;
}

// ==================== 2. MID-RUN STAGE FORK (WAVE 2 -> 3, DOC-06 §4.3) ====================

export const STAGE_FORK_CATALOG: Record<StageForkId, StageForkOption> = {
  blood_canyon: {
    id: 'blood_canyon',
    side: 'risk',
    name: '险路 · 血妖峡',
    icon: '🔥',
    accent: '#fb7185',
    tag: '高危高爆',
    benefit: '必刷金光运宝妖 · 灵石收益 +40% · 合道权重 ×2',
    risk: '下两波妖潮密度 +30%',
    enemyDensityMult: 1.3,
    stoneRewardMult: 1.4,
    spawnEncounterId: 'golden_bounty_imp',
    fusionWeightMult: 2.0,
  },
  flame_nest: {
    id: 'flame_nest',
    side: 'risk',
    name: '险路 · 赤焰妖巢',
    icon: '🌋',
    accent: '#f97316',
    tag: '烈焰狂飙',
    benefit: '立赠免费升级灵匣 · 结算灵石 +35%',
    risk: '妖潮疾涌 +25% · 烈焰精英逼近',
    enemyDensityMult: 1.25,
    stoneRewardMult: 1.35,
    spawnEncounterId: 'elite_chest',
    fusionWeightMult: 1.6,
  },
  dao_spring: {
    id: 'dao_spring',
    side: 'safe',
    name: '灵路 · 悟道泉',
    icon: '💧',
    accent: '#34d399',
    tag: '稳健发育',
    benefit: '护山灵泉涌出 · 立即回血并稳步蓄剑心',
    risk: '妖潮平稳无额外压力',
    enemyDensityMult: 0.95,
    stoneRewardMult: 1.0,
    spawnEncounterId: 'spirit_spring',
  },
  ancient_array: {
    id: 'ancient_array',
    side: 'safe',
    name: '灵路 · 上古残阵',
    icon: '⛩️',
    accent: '#38bdf8',
    tag: '阵法助战',
    benefit: '免费白送 1 座古灵塔落阵 + 上古剑碑助阵',
    risk: '收益平缓，安全保山门',
    enemyDensityMult: 1.0,
    stoneRewardMult: 1.05,
    spawnEncounterId: 'ancient_sword_stele',
    grantFreeTowers: 1,
  },
  treasure_abyss: {
    id: 'treasure_abyss',
    side: 'risk',
    name: '财路 · 聚宝渊',
    icon: '💰',
    accent: '#facc15',
    tag: '灵石翻涌',
    benefit: '灵石收益 +50% · 引动九霄雷桩劈妖潮',
    risk: '妖潮数量 +22%',
    enemyDensityMult: 1.22,
    stoneRewardMult: 1.5,
    spawnEncounterId: 'thunder_pylon',
  },
  void_mist: {
    id: 'void_mist',
    side: 'mystery',
    name: '神秘 · 归墟迷雾',
    icon: '❓',
    accent: '#c084fc',
    tag: '稀有未知 18%',
    benefit: '未知奇遇（大概率触发黄金财宝裂隙 + 法宝图纸！）',
    risk: '灵脉异变，福祸难料',
    enemyDensityMult: 1.15,
    stoneRewardMult: 1.45,
    spawnEncounterId: 'realm_rift',
    fusionWeightMult: 1.8,
    isMystery: true,
  },
};

export const STAGE_FORK_PAIRS: readonly [StageForkId, StageForkId][] = [
  ['blood_canyon', 'dao_spring'],
  ['flame_nest', 'ancient_array'],
  ['treasure_abyss', 'dao_spring'],
];

/**
 * Rolls 2 (or 3 with 18% rare mystery fork!) mid-run tactical route choices between Wave 2 -> Wave 3.
 */
export function rollStageForkChoices(stageIndex = 0): StageForkOption[] {
  const pair = STAGE_FORK_PAIRS[(stageIndex + Math.floor(Math.random() * STAGE_FORK_PAIRS.length)) % STAGE_FORK_PAIRS.length];
  const choices: StageForkOption[] = [
    STAGE_FORK_CATALOG[pair[0]],
    STAGE_FORK_CATALOG[pair[1]],
  ];
  if (Math.random() < 0.18 + Math.min(0.1, stageIndex * 0.02)) {
    choices.push(STAGE_FORK_CATALOG.void_mist);
  }
  return choices;
}

// ==================== 3. 9 BOSS HIDDEN EASTER-EGG COUNTERS (DOC-06 §4.4 + DOC-07) ====================

export const BOSS_SECRET_COUNTERS: readonly BossSecretCounterSpec[] = [
  {
    id: 'flame_lord_ice_thunder',
    bossId: 'flame_lord',
    title: '冰雷镇炎魔',
    icon: '❄️⚡',
    accent: '#38bdf8',
    clue: '「焚天炎魔二阶段烈焰重燃之际，以极温蒸发或冰雷超导破其炎甲，可令魔焰反噬…」',
    triggerDesc: '焚天炎魔二阶段期间触发水火蒸发或极寒超导破盾',
    bonusShieldShredPct: 0.35,
    bonusHpTrueDmgPct: 0.12,
    rewardStones: 15,
  },
  {
    id: 'ancient_treant_fire_bloom',
    bossId: 'ancient_treant',
    title: '薪火焚古树',
    icon: '🔥🌿',
    accent: '#fb923c',
    clue: '「幽冥古树王回春之时最忌业火噬根——若在灼烧禁疗状态下引爆火系反应，枯木必焚…」',
    triggerDesc: '在幽冥古树王处于灼烧禁疗时触发业火反应或烈绽放',
    bonusShieldShredPct: 0.3,
    bonusHpTrueDmgPct: 0.14,
    rewardStones: 15,
  },
  {
    id: 'iron_golem_overload_shatter',
    bossId: 'iron_golem',
    title: '天雷碎玄铁',
    icon: '⚡🌋',
    accent: '#c084fc',
    clue: '「玄铁石傀金身难伤，唯以雷火超载或岩火震荡击其重甲，方可震碎霸体内核…」',
    triggerDesc: '以雷火超载或岩火地裂震撼玄铁石傀护盾',
    bonusShieldShredPct: 0.4,
    bonusHpTrueDmgPct: 0.12,
    rewardStones: 15,
  },
  {
    id: 'abyss_dragon_superconduct_surge',
    bossId: 'abyss_dragon',
    title: '九霄伏沧蛟',
    icon: '🐉⚡',
    accent: '#67e8f9',
    clue: '「沧溟蛟龙挟寒雾游弋，却不知寒水最易导引九霄神雷——引超导贯体即可伏蛟…」',
    triggerDesc: '对沧溟蛟龙连续引动极寒超导导电贯体',
    bonusShieldShredPct: 0.38,
    bonusHpTrueDmgPct: 0.13,
    rewardStones: 15,
  },
  {
    id: 'sword_fiend_double_perfect_dash',
    bossId: 'sword_fiend',
    title: '以剑破剑',
    icon: '⚔️💨',
    accent: '#fde047',
    clue: '「剑冢魔君傲视群剑，唯有在其威压之下连展两次极限身法反斩，方能震碎其护体剑罡…」',
    triggerDesc: '与剑冢魔君交锋期间累计触发 2 次极限闪避反斩',
    bonusShieldShredPct: 0.55,
    bonusHpTrueDmgPct: 0.15,
    rewardStones: 15,
  },
  {
    id: 'xiang_liu_yu_purge',
    bossId: 'xiang_liu',
    title: '大禹镇毒蛟',
    icon: '🐍🔥',
    accent: '#4ade80',
    clue: '「相柳九首所过皆成毒泽，唯以水凝青木灵丹再借烈火或天雷引爆，可效大禹三仞镇蛟…」',
    triggerDesc: '对相柳触发毒瘴引爆或水木绽放反噬其九首毒泽',
    bonusShieldShredPct: 0.42,
    bonusHpTrueDmgPct: 0.14,
    rewardStones: 15,
  },
  {
    id: 'zhu_yin_eclipse_break',
    bossId: 'zhu_yin',
    title: '晦明断烛龙',
    icon: '☀️🌙',
    accent: '#facc15',
    clue: '「烛阴瞑目为夜、视目为昼——于其昼夜交替之际以水火蒸发或极寒超导逆乱阴阳，可断神烛…」',
    triggerDesc: '在烛阴昼夜轮转期间触发水火蒸发或极寒超导破其护盾',
    bonusShieldShredPct: 0.45,
    bonusHpTrueDmgPct: 0.15,
    rewardStones: 15,
  },
  {
    id: 'tao_tie_glutton_burst',
    bossId: 'tao_tie',
    title: '以毒喂凶兽',
    icon: '👹💥',
    accent: '#f59e0b',
    clue: '「饕餮贪食万物，张开吞天巨口之际将雷火过载或岩火震荡送入腹中，必令其自内炸裂…」',
    triggerDesc: '在饕餮蓄力吞天期间以雷火过载或岩火震荡反噬其躯',
    bonusShieldShredPct: 0.42,
    bonusHpTrueDmgPct: 0.14,
    rewardStones: 15,
  },
  {
    id: 'jiu_wei_mirage_pierce',
    bossId: 'jiu_wei_hu',
    title: '明心破青丘',
    icon: '🦊⚡',
    accent: '#e879f9',
    clue: '「九尾天狐擅惑心幻影，以极限身法破妄或连续引动极寒超导贯体，即可一剑戳破青丘妖雾…」',
    triggerDesc: '与九尾天狐交锋时触发极限闪避反斩或冰雷超导破影',
    bonusShieldShredPct: 0.44,
    bonusHpTrueDmgPct: 0.14,
    rewardStones: 15,
  },
];

export const BOSS_SECRET_BY_ID = new Map<BossSecretCounterId, BossSecretCounterSpec>(
  BOSS_SECRET_COUNTERS.map((s) => [s.id, s])
);

export const BOSS_SECRET_BY_BOSS_ID = new Map<string, BossSecretCounterSpec>(
  BOSS_SECRET_COUNTERS.map((s) => [s.bossId, s])
);

export function getBossSecretCounter(bossId: string): BossSecretCounterSpec | null {
  return BOSS_SECRET_BY_BOSS_ID.get(bossId) ?? null;
}

export function getBossSecretById(id: string): BossSecretCounterSpec | null {
  return BOSS_SECRET_BY_ID.get(id as BossSecretCounterId) ?? null;
}

// ==================== 4. 6-REALM TERRAIN MECHANIC PARAMETERS (DOC-06 §2.2) ====================

export interface TerrainMechanicRuntimeSpec {
  id: TerrainMechanicId;
  intervalSec: number;
  fieldElement: ElementType | null;
  fieldRadius: number;
  fieldStrength: number;
  announceText: string;
  accentHex: number;
  accentCss: string;
}

export const TERRAIN_MECHANIC_SPECS: Record<TerrainMechanicId, TerrainMechanicRuntimeSpec> = {
  none: {
    id: 'none',
    intervalSec: 999,
    fieldElement: null,
    fieldRadius: 0,
    fieldStrength: 0,
    announceText: '青云灵脉温润平稳',
    accentHex: 0x38e8d8,
    accentCss: '#38e8d8',
  },
  lava_fissures: {
    id: 'lava_fissures',
    intervalSec: 9.5,
    fieldElement: 'fire',
    fieldRadius: 4.4,
    fieldStrength: 0.95,
    announceText: '🌋 地火裂隙喷涌！飞剑穿火可白嫖「剑过火海」附魔！',
    accentHex: 0xf97316,
    accentCss: '#fb923c',
  },
  glacier_surge: {
    id: 'glacier_surge',
    intervalSec: 10.5,
    fieldElement: 'water',
    fieldRadius: 4.8,
    fieldStrength: 0.95,
    announceText: '🧊 极寒罡风席卷！冰脉铺路可导引全图超导雷链！',
    accentHex: 0x38bdf8,
    accentCss: '#38bdf8',
  },
  venom_mist: {
    id: 'venom_mist',
    intervalSec: 10.0,
    fieldElement: 'wood',
    fieldRadius: 4.6,
    fieldStrength: 0.92,
    announceText: '🌿 万毒灵瘴涌动！以火点燃或以水生木可反噬妖潮！',
    accentHex: 0x4ade80,
    accentCss: '#4ade80',
  },
  ancient_swords: {
    id: 'ancient_swords',
    intervalSec: 12.0,
    fieldElement: 'metal',
    fieldRadius: 4.2,
    fieldStrength: 0.85,
    announceText: '🗡️ 剑冢古碑共鸣！剑煞风暴降临，御剑破煞全伤爆发！',
    accentHex: 0xfde047,
    accentCss: '#fde047',
  },
  tribulation_bolts: {
    id: 'tribulation_bolts',
    intervalSec: 8.5,
    fieldElement: 'thunder',
    fieldRadius: 4.5,
    fieldStrength: 1.0,
    announceText: '🌩️ 归墟天劫紫雷劈落！借天雷引爆全场五行灵脉！',
    accentHex: 0xc084fc,
    accentCss: '#c084fc',
  },
};
