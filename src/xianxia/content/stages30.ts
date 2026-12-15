import {
  computeChapterGateDamageMult,
  computeChapterHpMult,
  computeChapterRecPower,
  computeChapterSpeedMult,
} from '../core/balanceFormulas';
import type { RealmId, StageSpec, TerrainMechanicId } from '../core/types';

export interface RealmRegionSpec {
  id: RealmId;
  index: number;
  name: string;
  shortName: string;
  icon: string;
  accent: string;
  chapterRange: [number, number];
  terrainMechanic: TerrainMechanicId;
  terrainTitle: string;
  terrainDesc: string;
  biomeAffix: string;
  archetypeWeightOverride: Partial<Record<string, number>>;
}

/**
 * 6 Major Xianxia Secret Realms × 5 Chapters = 30-Chapter Mainline Architecture (§3.1 & §5.2).
 * Each realm features a distinct terrain causality mechanic AND distinct ecological enemy weights!
 */
export const REALM_CATALOG: readonly RealmRegionSpec[] = [
  {
    id: 'qingyun',
    index: 0,
    name: '青云山门',
    shortName: '青云',
    icon: '⛩️',
    accent: '#38bdf8',
    chapterRange: [1, 5],
    terrainMechanic: 'none',
    terrainTitle: '⛩️ 护山灵泉 · 聚灵启蒙',
    terrainDesc: '温和灵脉护持，从凡人双剑起步，熟悉五行相克、阵眼蓄能与分支进化。',
    biomeAffix: '入门灵脉 · 前五章免属性抗性惩罚',
    archetypeWeightOverride: {
      crimson_imp: 1.25,
      shadow_runner: 1.15,
      xuan_gui_shell: 0.65,
    },
  },
  {
    id: 'magma',
    index: 1,
    name: '赤焰熔谷',
    shortName: '赤焰',
    icon: '🌋',
    accent: '#fb923c',
    chapterRange: [6, 10],
    terrainMechanic: 'lava_fissures',
    terrainTitle: '🌋 地火裂隙 · 借火附魔',
    terrainDesc: '战场周期裂开地火写入火域：妖魔踩火微加速，但我方飞剑/黑洞穿火立获白嫖附魔与吞火超新星！',
    biomeAffix: '炎脉狂潮 · 毕方火雀与血甲妖卒 ×1.6',
    archetypeWeightOverride: {
      bi_fang_spark: 1.65,
      crimson_brute: 1.6,
      crimson_imp: 1.15,
    },
  },
  {
    id: 'glacier',
    index: 2,
    name: '沧溟寒渊',
    shortName: '寒渊',
    icon: '🧊',
    accent: '#67e8f9',
    chapterRange: [11, 15],
    terrainMechanic: 'glacier_surge',
    terrainTitle: '🧊 极寒罡风 · 冰脉导电',
    terrainDesc: '周期寒潮在场域凝结宽广冰河：善用九霄雷链或万剑归宗穿冰，即可引爆全域极寒超导！',
    biomeAffix: '寒渊极导 · 肥遗寒蛇与穷奇雷翼 ×1.7 · 精英携护膜',
    archetypeWeightOverride: {
      fei_yi_frost: 1.7,
      qiong_qi_raider: 1.7,
    },
  },
  {
    id: 'venom',
    index: 3,
    name: '万毒灵森',
    shortName: '毒森',
    icon: '🌿',
    accent: '#4ade80',
    chapterRange: [16, 20],
    terrainMechanic: 'venom_mist',
    terrainTitle: '🌿 万毒灵瘴 · 灵丹核爆',
    terrainDesc: '古林周期弥漫毒木灵瘴：任其蔓延会强化妖潮，但以火焚毒或以水凝丹可将其变成我方连环核弹库！',
    biomeAffix: '万瘴相生 · 毒林精怪与噬灵妖花 ×1.8',
    archetypeWeightOverride: {
      venom_crawler: 1.8,
      spirit_bloom_flower: 1.85,
    },
  },
  {
    id: 'swordtomb',
    index: 4,
    name: '九幽剑冢',
    shortName: '剑冢',
    icon: '🗡️',
    accent: '#fbbf24',
    chapterRange: [21, 25],
    terrainMechanic: 'ancient_swords',
    terrainTitle: '🗡️ 古剑碑鸣 · 剑煞风暴',
    terrainDesc: '剑冢周期唤醒无主断剑降下剑雨洗地，配合万剑归宗与极限闪避反斩可打出毁天灭地连击！',
    biomeAffix: '煞阵重甲 · 旋龟岩甲与穷奇雷翼占比大增',
    archetypeWeightOverride: {
      xuan_gui_shell: 1.9,
      qiong_qi_raider: 1.75,
      crimson_brute: 1.35,
    },
  },
  {
    id: 'chaos',
    index: 5,
    name: '混沌归墟',
    shortName: '归墟',
    icon: '🌌',
    accent: '#c084fc',
    chapterRange: [26, 30],
    terrainMechanic: 'tribulation_bolts',
    terrainTitle: '🌩️ 归墟天劫 · 万法引爆',
    terrainDesc: '天劫紫雷周期劈落写入高压雷域：顺势铺设冰火毒场，即可触发四跳鸿蒙因果链清屏！',
    biomeAffix: '鸿蒙深渊 · 全山海精锐混编 + 虚空裂隙使突袭',
    archetypeWeightOverride: {
      void_rift_stalker: 1.8,
      xuan_gui_shell: 1.35,
      qiong_qi_raider: 1.35,
      spirit_bloom_flower: 1.25,
    },
  },
];

export const REALM_BY_ID: Record<RealmId, RealmRegionSpec> = {
  qingyun: REALM_CATALOG[0],
  magma: REALM_CATALOG[1],
  glacier: REALM_CATALOG[2],
  venom: REALM_CATALOG[3],
  swordtomb: REALM_CATALOG[4],
  chaos: REALM_CATALOG[5],
};

interface ChapterSeed {
  chapter: number;
  /** Preserves legacy 6-realm IDs for Ch.1/6/11/16/21/26 so old saves migrate seamlessly! */
  id: string;
  realmId: RealmId;
  title: string;
  subtitle: string;
  themeTag: string;
  midBossId: string;
  finalBossId: string;
  envDesc: string;
  isMilestone?: boolean;
  dualBossWave5?: boolean;
  vanguardBossId?: string;
}

const CHAPTER_SEEDS: readonly ChapterSeed[] = [
  // ==================== 第一大区 · 青云山门 (Ch.1 - Ch.5) ====================
  {
    chapter: 1,
    id: 'stage_qingyun',
    realmId: 'qingyun',
    title: '聚灵启蒙',
    subtitle: '妖潮初现 · 凡剑问道',
    themeTag: '必胜教学 · 冰火雷破封',
    midBossId: 'flame_lord',
    finalBossId: 'ancient_treant',
    envDesc: '青云石桥灵脉温润，从凡人双剑起步，习得冰火雷神通镇压炎魔与古树王。',
  },
  {
    chapter: 2,
    id: 'ch_2',
    realmId: 'qingyun',
    title: '凡剑问道',
    subtitle: '法宝初淬 · 御风试剑',
    themeTag: '爽推验货 · 万剑清屏',
    midBossId: 'ancient_treant',
    finalBossId: 'flame_lord',
    envDesc: '青云外峰妖潮渐盛，强化本命飞剑与宗门心法后剑气暴涨，立验割草爽感。',
  },
  {
    chapter: 3,
    id: 'ch_3',
    realmId: 'qingyun',
    title: '雷火初鸣',
    subtitle: '因果初现 · 参悟启幕',
    themeTag: '爽推收割 · 解锁参悟',
    midBossId: 'flame_lord',
    finalBossId: 'iron_golem',
    envDesc: '雷云汇聚石阶，冰雷超导与雷火天劫交织爆发，破开玄铁石傀重甲。',
  },
  {
    chapter: 4,
    id: 'ch_4',
    realmId: 'qingyun',
    title: '炎魔试炼',
    subtitle: '水克炎魔 · 临阵借法',
    themeTag: '🔥首卡点 · 水克破盾',
    midBossId: 'iron_golem',
    finalBossId: 'flame_lord',
    envDesc: '毕方火雀携烈焰扑袭山门，焚天炎魔重盾压境！善用冰龙破盾与临阵借法一举反杀。',
    isMilestone: true,
  },
  {
    chapter: 5,
    id: 'ch_5',
    realmId: 'qingyun',
    title: '古树镇山',
    subtitle: '青云终战 · 灼烧禁疗',
    themeTag: '大区收官 · 首通大礼',
    midBossId: 'flame_lord',
    finalBossId: 'ancient_treant',
    envDesc: '幽冥古树王盘根青云之巅，以火域禁疗并借万剑连斩即可开启赤焰熔谷！',
  },

  // ==================== 第二大区 · 赤焰熔谷 (Ch.6 - Ch.10) ====================
  {
    chapter: 6,
    id: 'stage_magma',
    realmId: 'magma',
    title: '地火裂隙',
    subtitle: '借火附魔 · 道纹启封',
    themeTag: '🔥破冰大卡 · 剑过火海',
    midBossId: 'flame_lord',
    finalBossId: 'tao_tie',
    envDesc: '火山熔谷间歇喷涌地火裂隙，飞剑穿火立获白嫖附魔，借雷火过载反噬饕餮巨口！',
    isMilestone: true,
  },
  {
    chapter: 7,
    id: 'ch_7',
    realmId: 'magma',
    title: '火雀焚原',
    subtitle: '赤炎漫野 · 碎冰蒸爆',
    themeTag: '爽推推进 · 冰火两重',
    midBossId: 'flame_lord',
    finalBossId: 'iron_golem',
    envDesc: '毕方火雀成群俯冲炸出满地赤焰，铺开沧溟冰河即可引发连绵极温蒸爆。',
  },
  {
    chapter: 8,
    id: 'ch_8',
    realmId: 'magma',
    title: '熔岩血甲',
    subtitle: '重甲压阵 · 破甲熔金',
    themeTag: '重甲突袭 · 反应碎甲',
    midBossId: 'iron_golem',
    finalBossId: 'flame_lord',
    envDesc: '血甲妖卒与旋龟岩甲联手压境，触发五行因果反应可震碎一切重甲防御。',
  },
  {
    chapter: 9,
    id: 'ch_9',
    realmId: 'magma',
    title: '饕餮前哨',
    subtitle: '吞天妖雾 · 蓄势破口',
    themeTag: '连爽收割 · 剑火合道',
    midBossId: 'tao_tie',
    finalBossId: 'ancient_treant',
    envDesc: '熔谷深处吞天漩涡翻涌，凑出「焚天剑火」双法合道瞬间熔穿重阵！',
  },
  {
    chapter: 10,
    id: 'ch_10',
    realmId: 'magma',
    title: '双王压境',
    subtitle: '炎魔饕餮 · 决战熔心',
    themeTag: '👑大里程碑 · 双王压境',
    midBossId: 'flame_lord',
    finalBossId: 'tao_tie',
    vanguardBossId: 'flame_lord',
    dualBossWave5: true,
    envDesc: '赤焰熔谷终末！焚天炎魔与吞天饕餮先后压境，斩双王立启通天剑塔深层试炼！',
    isMilestone: true,
  },

  // ==================== 第三大区 · 沧溟寒渊 (Ch.11 - Ch.15) ====================
  {
    chapter: 11,
    id: 'stage_glacier',
    realmId: 'glacier',
    title: '极寒罡风',
    subtitle: '冰柱导电 · 超导清屏',
    themeTag: '冰雷超导 · 精英护膜',
    midBossId: 'iron_golem',
    finalBossId: 'abyss_dragon',
    envDesc: '幽蓝冰川断桥寒雾弥漫，极寒罡风周期铺开导电冰脉，冰雷联动瞬间贯穿全屏！',
  },
  {
    chapter: 12,
    id: 'ch_12',
    realmId: 'glacier',
    title: '肥遗冰雾',
    subtitle: '寒蛇袭塔 · 雷链破雾',
    themeTag: '爽推期 · 导电冰河',
    midBossId: 'abyss_dragon',
    finalBossId: 'iron_golem',
    envDesc: '肥遗寒蛇沿路凝霜迟滞灵塔，九霄雷链直击寒蛇立触发全域极寒超导！',
  },
  {
    chapter: 13,
    id: 'ch_13',
    realmId: 'glacier',
    title: '穷奇雷影',
    subtitle: '闪现突袭 · 阵塔截杀',
    themeTag: '三塔大阵 · 极速清场',
    midBossId: 'jiu_wei_hu',
    finalBossId: 'abyss_dragon',
    envDesc: '穷奇雷翼振翅闪现直扑山门，布下三塔诛仙大阵与极寒冰潮织就天罗地网。',
  },
  {
    chapter: 14,
    id: 'ch_14',
    realmId: 'glacier',
    title: '沧蛟镇渊',
    subtitle: '渊龙现世 · 灵兽主战',
    themeTag: '🔥中盘卡点 · 紫橙验货',
    midBossId: 'iron_golem',
    finalBossId: 'abyss_dragon',
    envDesc: '沧溟蛟龙掀起滔天寒潮，携厚重水盾镇守冰渊！紫橙道纹与护法灵兽破盾齐发！',
    isMilestone: true,
  },
  {
    chapter: 15,
    id: 'ch_15',
    realmId: 'glacier',
    title: '寒脉终章',
    subtitle: '冰渊贯通 · 迈入毒森',
    themeTag: '大区收官 · 海量资粮',
    midBossId: 'abyss_dragon',
    finalBossId: 'tao_tie',
    envDesc: '击碎冰渊最后一道妖阵，海量灵石、图纸与灵兽祈愿符尽收囊中！',
  },

  // ==================== 第四大区 · 万毒灵森 (Ch.16 - Ch.20) ====================
  {
    chapter: 16,
    id: 'stage_venom',
    realmId: 'venom',
    title: '古藤妖花',
    subtitle: '毒瘴相生 · 灵丹核爆',
    themeTag: '五行相生 · 噬灵妖花',
    midBossId: 'ancient_treant',
    finalBossId: 'xiang_liu',
    envDesc: '翡翠古林瘴气重重，噬灵妖花为群妖回血；以冰水浇灌毒瘴结出青木灵丹再引爆反杀！',
  },
  {
    chapter: 17,
    id: 'ch_17',
    realmId: 'venom',
    title: '青木凝丹',
    subtitle: '超绽紫雷 · 烈绽莲华',
    themeTag: '爽推期 · 四系阵地',
    midBossId: 'xiang_liu',
    finalBossId: 'ancient_treant',
    envDesc: '群妖阵亡遍留毒木灵瘴，水木凝丹配合雷火引爆形成铺天盖地连环核爆！',
  },
  {
    chapter: 18,
    id: 'ch_18',
    realmId: 'venom',
    title: '相柳毒泽',
    subtitle: '九首毒蛟 · 业火焚泽',
    themeTag: '🔥相生卡点 · 禁疗破毒',
    midBossId: 'ancient_treant',
    finalBossId: 'xiang_liu',
    envDesc: '九首毒蛟相柳盘踞古泽，火域焚毒与青木烈绽放三击即可触发大禹镇妖彩蛋炸盾！',
    isMilestone: true,
  },
  {
    chapter: 19,
    id: 'ch_19',
    realmId: 'venom',
    title: '万藤蔽日',
    subtitle: '剧毒迷林 · 剑破千藤',
    themeTag: '金克木阵 · 暴击割草',
    midBossId: 'xiang_liu',
    finalBossId: 'sword_fiend',
    envDesc: '太白金剑主克草木，叠加双金共鸣与剑火合道斩断漫天毒藤。',
  },
  {
    chapter: 20,
    id: 'ch_20',
    realmId: 'venom',
    title: '万瘴终局',
    subtitle: '化神大关 · 橙红蜕变',
    themeTag: '👑化神大关 · 本命升星',
    midBossId: 'ancient_treant',
    finalBossId: 'xiang_liu',
    envDesc: '万毒灵森深处最后试炼！五合一橙红道纹与本命神通升星至此质变破关！',
    isMilestone: true,
  },

  // ==================== 第五大区 · 九幽剑冢 (Ch.21 - Ch.25) ====================
  {
    chapter: 21,
    id: 'stage_swordtomb',
    realmId: 'swordtomb',
    title: '万剑染煞',
    subtitle: '古剑碑鸣 · 剑煞风暴',
    themeTag: '宗师启幕 · 岩甲雷翼',
    midBossId: 'jiu_wei_hu',
    finalBossId: 'sword_fiend',
    envDesc: '九幽剑冢断剑悬空，旋龟岩甲与穷奇雷翼织就高压防线，唯有反应破甲与极限身法可破！',
  },
  {
    chapter: 22,
    id: 'ch_22',
    realmId: 'swordtomb',
    title: '青丘妖雾',
    subtitle: '九尾天狐 · 闪避破影',
    themeTag: '🔥剑冢卡点 · 土木破狐',
    midBossId: 'sword_fiend',
    finalBossId: 'jiu_wei_hu',
    envDesc: '青丘九尾天狐携雷霆幻影降临！土/木神通正克其雷盾，极寒超导与极限闪避直破妖雾！',
    isMilestone: true,
  },
  {
    chapter: 23,
    id: 'ch_23',
    realmId: 'swordtomb',
    title: '断剑孤峰',
    subtitle: '煞气冲霄 · 烈焰熔金',
    themeTag: '火克金煞 · 剑域回响',
    midBossId: 'iron_golem',
    finalBossId: 'sword_fiend',
    envDesc: '万千无主剑煞倾泻如雨，以八卦火域与红莲业火熔尽金煞重甲。',
  },
  {
    chapter: 24,
    id: 'ch_24',
    realmId: 'swordtomb',
    title: '四塔镇魔',
    subtitle: '奇门合围 · 灵脉沸腾',
    themeTag: '爽推冲刺 · 暴百蚀骨',
    midBossId: 'jiu_wei_hu',
    finalBossId: 'tao_tie',
    envDesc: '唤醒古剑碑四塔大阵，因果暴百与玄冰蚀骨道纹在此尽显百分比真伤神威！',
  },
  {
    chapter: 25,
    id: 'ch_25',
    realmId: 'swordtomb',
    title: '剑君临世',
    subtitle: '蚩尤剑煞 · 宗师终试',
    themeTag: '👑宗师守关 · 破妄斩魔',
    midBossId: 'jiu_wei_hu',
    finalBossId: 'sword_fiend',
    envDesc: '剑冢魔君亲临！连续两次极限闪避反斩触发隐藏破妄彩蛋，一举劈开混沌归墟入口！',
    isMilestone: true,
  },

  // ==================== 第六大区 · 混沌归墟 (Ch.26 - Ch.30) ====================
  {
    chapter: 26,
    id: 'stage_chaos',
    realmId: 'chaos',
    title: '紫霄天劫',
    subtitle: '归墟启幕 · 虚空突袭',
    themeTag: '深渊启幕 · 裂隙潜行',
    midBossId: 'tao_tie',
    finalBossId: 'zhu_yin',
    envDesc: '星海裂隙紫金天雷滚滚，虚空裂隙使隐身突袭，顺势铺设冰火毒场引爆四跳鸿蒙因果链！',
  },
  {
    chapter: 27,
    id: 'ch_27',
    realmId: 'chaos',
    title: '星海折跃',
    subtitle: '乾坤对撞 · 四象齐鸣',
    themeTag: '合体深水 · 全怪混编',
    midBossId: 'jiu_wei_hu',
    finalBossId: 'abyss_dragon',
    envDesc: '山海八大战术妖将齐聚归墟，祭出四象护法灵兽羁绊与乾坤折跃门逆转战局！',
  },
  {
    chapter: 28,
    id: 'ch_28',
    realmId: 'chaos',
    title: '万劫洪炉',
    subtitle: '业火紫雷 · 鸿蒙洗地',
    themeTag: '深渊试炼 · 鸿蒙红纹',
    midBossId: 'xiang_liu',
    finalBossId: 'sword_fiend',
    envDesc: '紫霄天雷劈落成海，借天劫雷域无限引爆雷火天劫与极寒超导清屏。',
  },
  {
    chapter: 29,
    id: 'ch_29',
    realmId: 'chaos',
    title: '太初魔潮',
    subtitle: '诸妖并起 · 大乘前夜',
    themeTag: '终战前夕 · 混沌至宝',
    midBossId: 'tao_tie',
    finalBossId: 'jiu_wei_hu',
    envDesc: '混沌至宝与至尊仙纹共鸣！斩灭太初妖潮，直面钟山衔烛之神烛阴！',
  },
  {
    chapter: 30,
    id: 'ch_30',
    realmId: 'chaos',
    title: '昼夜烛阴',
    subtitle: '衔烛神龙 · 大乘飞升',
    themeTag: '👑大乘终章 · 昼夜动态弱点',
    midBossId: 'sword_fiend',
    finalBossId: 'zhu_yin',
    vanguardBossId: 'tao_tie',
    dualBossWave5: true,
    envDesc: '钟山衔烛之神烛阴携饕餮镇守归墟尽头！昼惧极寒水龙、夜惧九霄神雷，斩之登临大乘飞升！',
    isMilestone: true,
  },
];

function buildStageCatalog(): StageSpec[] {
  return CHAPTER_SEEDS.map((seed, idx) => {
    const realm = REALM_BY_ID[seed.realmId];
    const hpMult = computeChapterHpMult(seed.chapter);
    const speedMult = computeChapterSpeedMult(seed.chapter);
    const gateDamageMult = computeChapterGateDamageMult(seed.chapter);
    const recCombatPower = computeChapterRecPower(hpMult);
    const rewardMult = Number((1 + (seed.chapter - 1) * 0.24 + (seed.isMilestone ? 0.35 : 0)).toFixed(2));
    const firstClearStones = Math.round(80 + (seed.chapter - 1) * 28 + (seed.isMilestone ? 95 : 0));
    const firstClearBlueprints = Math.round(2 + (seed.chapter - 1) * 0.45 + (seed.isMilestone ? 2 : 0));

    const nextSeed = CHAPTER_SEEDS[idx + 1];
    const teaserText = nextSeed
      ? `下一章【第${nextSeed.chapter}章 · ${nextSeed.title}】（推荐战力 ${recCombatPower < computeChapterRecPower(computeChapterHpMult(nextSeed.chapter)) ? computeChapterRecPower(computeChapterHpMult(nextSeed.chapter)).toLocaleString() : recCombatPower.toLocaleString()}）首通赠 💎${Math.round(80 + (nextSeed.chapter - 1) * 28 + (nextSeed.isMilestone ? 95 : 0))} 灵石！`
      : '已登临大乘归墟三十章之巅！可继续挑战百层通天剑塔、无尽渡劫与妖王混沌榜！';

    return {
      id: seed.id,
      index: idx,
      chapter: seed.chapter,
      realmId: seed.realmId,
      realmIndex: realm.index,
      realmName: realm.name,
      name: `第${seed.chapter}章 · ${realm.name}·${seed.title}`,
      subtitle: seed.subtitle,
      themeTag: seed.themeTag,
      totalWaves: 5,
      enemyHpMult: hpMult,
      enemySpeedMult: speedMult,
      gateDamageMult,
      recCombatPower,
      rewardMult,
      firstClearStones,
      firstClearBlueprints,
      midBossId: seed.midBossId,
      finalBossId: seed.finalBossId,
      envDesc: seed.envDesc,
      terrainMechanic: realm.terrainMechanic,
      terrainTitle: realm.terrainTitle,
      terrainDesc: realm.terrainDesc,
      teaserText,
      isMilestone: seed.isMilestone,
      dualBossWave5: seed.dualBossWave5,
      vanguardBossId: seed.vanguardBossId,
      biomeAffix: realm.biomeAffix,
      archetypeWeightOverride: realm.archetypeWeightOverride,
    };
  });
}

export const STAGE_CATALOG: StageSpec[] = buildStageCatalog();

const LEGACY_STAGE_ALIASES: Record<string, string> = {
  stage_1: 'stage_qingyun',
  stage_2: 'stage_magma',
  stage_3: 'stage_glacier',
  stage_4: 'stage_venom',
  stage_5: 'stage_swordtomb',
  stage_6: 'stage_chaos',
  ch_1: 'stage_qingyun',
  ch_6: 'stage_magma',
  ch_11: 'stage_glacier',
  ch_16: 'stage_venom',
  ch_21: 'stage_swordtomb',
  ch_26: 'stage_chaos',
};

export function resolveCanonicalStageId(stageId: string): string {
  return LEGACY_STAGE_ALIASES[stageId] ?? stageId;
}

export function getStageSpec(stageId: string): StageSpec {
  const canonical = resolveCanonicalStageId(stageId);
  return STAGE_CATALOG.find((s) => s.id === canonical) ?? STAGE_CATALOG[0];
}

export function getStageByChapter(chapter: number): StageSpec {
  const idx = Math.max(0, Math.min(STAGE_CATALOG.length - 1, Math.floor(chapter) - 1));
  return STAGE_CATALOG[idx];
}

export function getStagesInRealm(realmId: RealmId): StageSpec[] {
  return STAGE_CATALOG.filter((s) => s.realmId === realmId);
}
