import {
  ElementType,
  IcdGroup,
  SkillBranchSpec,
  SkillRoleTag,
  SpellCarrier,
  SpellModifier,
  SpellRank,
  SpellTrigger,
  TowerKind,
  TrajectoryBehavior,
} from '../core/types';

// ==================== 3-SLOT DAO IMPRINT VOCABULARY (法相印 × 灵脉印 × 真意印) ====================

export type DaoFormSealId =
  | 'sword_domain'
  | 'sword_rain'
  | 'ice_dragon'
  | 'frost_wave'
  | 'flame_vortex'
  | 'chain_nova'
  | 'deploy_turret'
  | 'meteor_slam'
  | 'black_hole';

export type DaoIntentSealId =
  | 'domain_echo'
  | 'boomerang_split'
  | 'dash_surge'
  | 'shatter_exec'
  | 'corpse_chain'
  | 'vortex_collapse';

export interface DaoFormSealSpec {
  id: DaoFormSealId;
  name: string;
  icon: string;
  carrier: SpellCarrier;
  tagline: string;
  roleTag: SkillRoleTag;
}

export interface DaoIntentSealSpec {
  id: DaoIntentSealId;
  name: string;
  icon: string;
  tagline: string;
  trajectory: TrajectoryBehavior;
  modifiers: readonly SpellModifier[];
  triggers: readonly SpellTrigger[];
  accent: string;
}

export const DAO_FORM_SEALS: readonly DaoFormSealSpec[] = [
  { id: 'sword_domain', name: '剑域阵', icon: '☯️', carrier: 'sword_domain', tagline: '山门阵眼+回响连发', roleTag: 'off_field' },
  { id: 'sword_rain', name: '天剑雨', icon: '⚔️', carrier: 'sword_rain', tagline: '漫天剑落+齐爆割草', roleTag: 'on_field' },
  { id: 'ice_dragon', name: '真龙相', icon: '🐉', carrier: 'ice_dragon', tagline: '跃潜游龙+长河挂脉', roleTag: 'primer' },
  { id: 'frost_wave', name: '寒潮浪', icon: '🌊', carrier: 'frost_wave', tagline: '宽幅推浪+破盾控场', roleTag: 'primer' },
  { id: 'flame_vortex', name: '青铜丹炉', icon: '🔥', carrier: 'flame_vortex', tagline: '古鼎聚怪+持续灼烧', roleTag: 'off_field' },
  { id: 'chain_nova', name: '紫霄雷柱', icon: '⚡', carrier: 'chain_nova', tagline: '高压跳链+天雷锁将', roleTag: 'detonator' },
  { id: 'deploy_turret', name: '奇门灵塔', icon: '⛩️', carrier: 'deploy_turret', tagline: '立塔拉栅+脱手协击', roleTag: 'off_field' },
  { id: 'meteor_slam', name: '翻天镇印', icon: '⛰️', carrier: 'meteor_slam', tagline: '天降重印+斩杀破盾', roleTag: 'detonator' },
  { id: 'black_hole', name: '浑天归墟', icon: '🌀', carrier: 'black_hole', tagline: '黑洞吸聚+星炎吞火', roleTag: 'off_field' },
];

export const DAO_ELEMENT_SEALS: readonly ElementType[] = [
  'metal',
  'water',
  'fire',
  'thunder',
  'earth',
  'wood',
  'void',
];

export const DAO_INTENT_SEALS: readonly DaoIntentSealSpec[] = [
  {
    id: 'domain_echo',
    name: '剑域增幅',
    icon: '☯️',
    tagline: '急促连发 · 命中分裂 + 阵法共鸣',
    trajectory: 'homing',
    modifiers: ['rapid', 'pierce'],
    triggers: ['on_hit_split', 'on_expire_nova'],
    accent: '#fde047',
  },
  {
    id: 'boomerang_split',
    name: '回旋分裂',
    icon: '🪃',
    tagline: '二段折返 · 命中分裂副元素灵刃',
    trajectory: 'boomerang',
    modifiers: ['split', 'pierce'],
    triggers: ['on_hit_split', 'on_kill_explode'],
    accent: '#38bdf8',
  },
  {
    id: 'dash_surge',
    name: '破招借法',
    icon: '💨',
    tagline: '剑意破招联动免费唤法 + 终结环爆',
    trajectory: 'slither',
    modifiers: ['rapid', 'split'],
    triggers: ['on_dash_cast', 'on_expire_nova'],
    accent: '#67e8f9',
  },
  {
    id: 'shatter_exec',
    name: '破盾处决',
    icon: '💥',
    tagline: '高暴碎盾 · 暴击/反应劈落天雷',
    trajectory: 'homing',
    modifiers: ['shatter', 'giant'],
    triggers: ['on_crit_lightning', 'on_kill_explode'],
    accent: '#fbbf24',
  },
  {
    id: 'corpse_chain',
    name: '连环尸爆',
    icon: '🧨',
    tagline: '多米诺骨牌清屏 · 终结再爆剑环',
    trajectory: 'homing',
    modifiers: ['vortex', 'shatter'],
    triggers: ['on_kill_explode', 'on_expire_nova'],
    accent: '#fb7185',
  },
  {
    id: 'vortex_collapse',
    name: '聚怪坍缩',
    icon: '🌀',
    tagline: '向心牵引聚拢 · 暴击引雷 + 终结环爆',
    trajectory: 'homing',
    modifiers: ['vortex', 'giant'],
    triggers: ['on_expire_nova', 'on_crit_lightning'],
    accent: '#c084fc',
  },
];

// ==================== 12 HANDCRAFTED SECRET DAO RECIPES (精雕预设神通库) ====================

export interface DaoRecipeSpec {
  id: string;
  title: string;
  rank: Extract<SpellRank, '天阶神通' | '鸿蒙仙法'>;
  form: DaoFormSealId;
  element: ElementType;
  intent: DaoIntentSealId;
  secondary: ElementType;
  trajectory: TrajectoryBehavior;
  modifiers: readonly SpellModifier[];
  triggers: readonly SpellTrigger[];
  baseCooldown: number;
  baseRadius: number;
  baseCount: number;
  pierce: number;
  icdGroup: IcdGroup;
  gaugeUnits: number;
  roleTag: SkillRoleTag;
  towerKind?: TowerKind;
  /** Whether the player starts with this scroll clue in their notebook on run 1. */
  starterClue?: boolean;
  /** Evocative Xianxia scroll clue guiding the player to assemble the 3 seals. */
  clue: string;
  /** Short source hint shown when clue itself is still undiscovered. */
  sourceHint: string;
  verdict: string;
  partnerHint: string;
  /** 2 handcrafted Lv.3 irreversible evolution branches for BD depth. */
  branches: [SkillBranchSpec, SkillBranchSpec];
}

export const DAO_RECIPES: readonly DaoRecipeSpec[] = [
  {
    id: 'dao_sword_domain',
    title: '太白诛仙剑域',
    rank: '鸿蒙仙法',
    form: 'sword_domain',
    element: 'metal',
    intent: 'domain_echo',
    secondary: 'thunder',
    trajectory: 'homing',
    modifiers: ['rapid', 'pierce'],
    triggers: ['on_hit_split', 'on_crit_lightning', 'on_expire_nova'],
    baseCooldown: 5.0,
    baseRadius: 6.8,
    baseCount: 1,
    pierce: 6,
    icdGroup: 'standard_3hit',
    gaugeUnits: 0.7,
    roleTag: 'off_field',
    starterClue: true,
    clue: '《太白剑典·残页》：「以庚金灵脉铺开剑域阵眼，辅以剑域增幅真意，站阵之内全法急速并唤紫霄回响。」',
    sourceHint: '宗门入门即赠残卷',
    verdict: '脚下展开金雷八卦剑域，站阵内全法术冷却大幅缩短并连环唤出回响剑雨！',
    partnerHint: '站阵内连发【青云剑诀】触发剑域回响，搭配双灵塔光栅瞬秒妖潮',
    branches: [
      {
        id: 'dao_sword_domain_a',
        slotKey: 'custom',
        side: 'A',
        name: '诛仙剑海回响',
        subtitle: '攻速暴走 · 剑气齐鸣',
        icon: '⚔️',
        accent: '#fde047',
        pros: '剑域存在期间每次周期斩击额外分裂 3 道庚金子剑，终结剑环增至 12 刃',
        cons: '阵域半径略缩 10%',
        summary: '以极致高频剑幕覆盖阵内全部妖魔，把站阵增幅推向极致。',
      },
      {
        id: 'dao_sword_domain_b',
        slotKey: 'custom',
        side: 'B',
        name: '紫霄镇域天雷',
        subtitle: '雷金交织 · 破甲镇妖',
        icon: '⚡',
        accent: '#c084fc',
        pros: '阵内每轮脉冲必引紫霄天雷劈向最强敌人，阵域持续 +1.8 秒',
        cons: '施法冷却 +12%',
        summary: '剑阵化雷狱，专治冲阵精英与护盾大妖，稳定提供紫雷感电。',
      },
    ],
  },
  {
    id: 'dao_pantian_seal',
    title: '玄黄五岳翻天印',
    rank: '鸿蒙仙法',
    form: 'meteor_slam',
    element: 'earth',
    intent: 'shatter_exec',
    secondary: 'fire',
    trajectory: 'homing',
    modifiers: ['shatter', 'giant'],
    triggers: ['on_crit_lightning', 'on_kill_explode', 'on_expire_nova'],
    baseCooldown: 3.1,
    baseRadius: 5.6,
    baseCount: 3,
    pierce: 4,
    icdGroup: 'zero_icd',
    gaugeUnits: 1.0,
    roleTag: 'detonator',
    starterClue: true,
    clue: '《昆仑镇岳图·残页》：「玄黄戊土铸就翻天镇印，融破盾处决真意，凡遇冻妖一印拍碎，遇火则裂岩成浆。」',
    sourceHint: '宗门入门即赠残卷',
    verdict: '商周青铜翻天大印从天镇压，冻结妖魔一印处决，灼烧目标引爆熔岩震爆！',
    partnerHint: '配【沧溟冰龙】触发冻结即死碎冰，配【八卦火域】连爆熔岩震荡',
    branches: [
      {
        id: 'dao_pantian_seal_a',
        slotKey: 'custom',
        side: 'A',
        name: '碎冰镇岳绝杀',
        subtitle: '破盾暴击 · 终结剑环',
        icon: '💎',
        accent: '#fbbf24',
        pros: '大印砸地必绽放 12 道离火震波剑环，对护盾与冻结目标伤害 +40%',
        cons: '落印数量固定 3 印',
        summary: '专为击碎大妖霸体护盾与冰冻精英而生的重型处决核爆。',
      },
      {
        id: 'dao_pantian_seal_b',
        slotKey: 'custom',
        side: 'B',
        name: '五岳连镇崩山',
        subtitle: '五印连砸 · 全屏地震',
        icon: '⛰️',
        accent: '#f97316',
        pros: '额外追加 2 座翻天大印连环镇落，铺涂大片岩火灵脉并触发暴击落雷',
        cons: '冷却 +14%',
        summary: '五岳齐降覆盖半场，配合尸爆与熔岩反应打出毁天灭地清屏感。',
      },
    ],
  },
  {
    id: 'dao_lotus_furnace',
    title: '太古红莲业火炉',
    rank: '鸿蒙仙法',
    form: 'flame_vortex',
    element: 'fire',
    intent: 'corpse_chain',
    secondary: 'earth',
    trajectory: 'homing',
    modifiers: ['vortex', 'giant'],
    triggers: ['on_kill_explode', 'on_expire_nova'],
    baseCooldown: 4.3,
    baseRadius: 6.2,
    baseCount: 1,
    pierce: 8,
    icdGroup: 'standard_3hit',
    gaugeUnits: 1.0,
    roleTag: 'off_field',
    clue: '《太古丹经·残页》：「以离火温养青铜丹炉，引连环尸爆真意，聚妖入鼎，炉裂之时红莲业火吞没八方。」',
    sourceHint: '斩杀大妖或唤醒秘境奇遇获得',
    verdict: '祭出商周青铜古炉吸聚妖潮，焚杀即刻触发多米诺业火尸爆，收尾红莲坍缩！',
    partnerHint: '让【青云剑诀】穿炉燃刃，或靠近【浑天归墟】喂火化作星炎超新星',
    branches: [
      {
        id: 'dao_lotus_furnace_a',
        slotKey: 'custom',
        side: 'A',
        name: '红莲业火坍缩',
        subtitle: '极温核爆 · 多米诺连炸',
        icon: '🌋',
        accent: '#ff5a26',
        pros: '丹炉消散时额外降下 3 枚离火陨星并引爆范围内灼烧妖魔',
        cons: '丹炉定点不再移动',
        summary: '极限吸聚+收尾坍缩核爆，一炉清掉整波密集妖潮。',
      },
      {
        id: 'dao_lotus_furnace_b',
        slotKey: 'custom',
        side: 'B',
        name: '双炉焚剑护阵',
        subtitle: '双鼎齐燃 · 喷射炎剑',
        icon: '🔥',
        accent: '#fb923c',
        pros: '同时祭出 2 座疾行小丹炉并周期向四周喷射追踪业火剑气',
        cons: '单炉半径 -20%',
        summary: '双线铺满火脉，让全场飞剑时刻吃满「剑过火海」燃刃增伤。',
      },
    ],
  },
  {
    id: 'dao_double_ice_dragon',
    title: '沧溟双龙破盾潮',
    rank: '鸿蒙仙法',
    form: 'ice_dragon',
    element: 'water',
    intent: 'dash_surge',
    secondary: 'thunder',
    trajectory: 'slither',
    modifiers: ['rapid', 'split'],
    triggers: ['on_dash_cast', 'on_expire_nova', 'on_kill_explode'],
    baseCooldown: 3.2,
    baseRadius: 4.5,
    baseCount: 2,
    pierce: 9,
    icdGroup: 'zero_icd',
    gaugeUnits: 1.0,
    roleTag: 'primer',
    clue: '《四海龙吟录·残页》：「沧水灵脉化真龙相，借身法借法真意御风冲刺，双龙跃潜留寒河，专碎炎魔火盾。」',
    sourceHint: '唤醒护山灵泉或击败大妖获得',
    verdict: '跃潜双生玄冰真龙铺出导电寒河，每次御剑冲刺可再唤游龙并爆出十二冰环！',
    partnerHint: '铺出宽广寒河后接【九霄雷链】，瞬发全图极寒超导（易伤+35%～70%）',
    branches: [
      {
        id: 'dao_double_ice_dragon_a',
        slotKey: 'custom',
        side: 'A',
        name: '沧溟冰海长龙',
        subtitle: '全图冻土 · 超导温床',
        icon: '🌊',
        accent: '#38bdf8',
        pros: '双龙冰河宽度与持续大幅提升，终结必绽放 12 道导电雷冰刃',
        cons: '单次撞击直伤 -10%',
        summary: '把半个战场铺成导电寒渊，让雷系与剑系联动伤害翻倍。',
      },
      {
        id: 'dao_double_ice_dragon_b',
        slotKey: 'custom',
        side: 'B',
        name: '龙吟破盾玄笋',
        subtitle: '极速穿刺 · 破盾斩妖',
        icon: '❄️',
        accent: '#67e8f9',
        pros: '游龙疾驰加速 +30%，沿途喷发玄冰陨笋，对冻结与大妖护盾伤害 +45%',
        cons: '冰河宽度略窄',
        summary: '走位冲刺连环唤龙，专克焚天炎魔等高护盾大妖。',
      },
    ],
  },
  {
    id: 'dao_zixiao_pillar',
    title: '九霄紫霄天雷柱',
    rank: '鸿蒙仙法',
    form: 'chain_nova',
    element: 'thunder',
    intent: 'shatter_exec',
    secondary: 'water',
    trajectory: 'homing',
    modifiers: ['shatter', 'giant'],
    triggers: ['on_crit_lightning', 'on_hit_split'],
    baseCooldown: 2.6,
    baseRadius: 16.0,
    baseCount: 10,
    pierce: 4,
    icdGroup: 'zero_icd',
    gaugeUnits: 1.0,
    roleTag: 'detonator',
    clue: '《神霄雷法·残页》：「紫雷贯入紫霄雷柱，合破盾处决真意，九天劫雷专锁妖将重甲，一击碎盾。」',
    sourceHint: '触动九霄雷桩或击破大妖护盾获得',
    verdict: '九霄紫雷凝柱直劈精英与大妖，高暴碎甲并触发二次天雷补刀与寒水电弧分裂！',
    partnerHint: '打在【沧溟冰龙】寒河上全图跳电，打在【八卦火域】上触发过载天爆',
    branches: [
      {
        id: 'dao_zixiao_pillar_a',
        slotKey: 'custom',
        side: 'A',
        name: '太虚灭魔劫柱',
        subtitle: '三柱镇妖 · 无视半盾',
        icon: '⛈️',
        accent: '#c084fc',
        pros: '对大妖与精英连降紫霄天雷柱，破盾伤害无视 50% 护盾减伤',
        cons: '普通连跳目标数 -30%',
        summary: '极致攻坚利器，三秒蒸发大妖二阶段狂暴盾条。',
      },
      {
        id: 'dao_zixiao_pillar_b',
        slotKey: 'custom',
        side: 'B',
        name: '全图感电雷海',
        subtitle: '裂空分叉 · 冰面全清',
        icon: '⚡',
        accent: '#67e8f9',
        pros: '雷链跳数与分叉大幅翻倍，命中分裂出追踪寒水电弧自动铺水感电',
        cons: '单体单跳伤害 -15%',
        summary: '自带水雷双脉自循环，一发紫霄雷网横扫满屏妖潮。',
      },
    ],
  },
  {
    id: 'dao_armillary_void',
    title: '浑天星渊归墟仪',
    rank: '鸿蒙仙法',
    form: 'black_hole',
    element: 'void',
    intent: 'vortex_collapse',
    secondary: 'thunder',
    trajectory: 'homing',
    modifiers: ['vortex', 'giant'],
    triggers: ['on_expire_nova', 'on_crit_lightning'],
    baseCooldown: 3.9,
    baseRadius: 6.4,
    baseCount: 1,
    pierce: 8,
    icdGroup: 'zero_icd',
    gaugeUnits: 1.0,
    roleTag: 'off_field',
    clue: '《太虚星经·残页》：「归墟虚空注入浑天归墟仪，辅以聚怪坍缩真意，可吸纳满屏妖潮，若逢烈火更化超新星。」',
    sourceHint: '开启黄金财宝裂隙或击败大妖获得',
    verdict: '祭出青铜三环浑天归墟黑洞强力聚怪，吞噬火龙卷晋升星炎超新星，消散爆紫雷剑环！',
    partnerHint: '靠近【八卦火域】触发「黑洞吞火」，聚拢后接任意范围技与尸爆瞬清全屏',
    branches: [
      {
        id: 'dao_armillary_void_a',
        slotKey: 'custom',
        side: 'A',
        name: '吞火星炎超新星',
        subtitle: '聚怪吞火 · 半径暴涨',
        icon: '🌟',
        accent: '#f97316',
        pros: '归墟仪落地自动引动星火尾流并扩大引力半径 +25%，坍缩伤害 +45%',
        cons: '持续时间缩短 0.5 秒（更早引爆）',
        summary: '快节奏聚怪秒爆流，一吸一炸爽感拉满。',
      },
      {
        id: 'dao_armillary_void_b',
        slotKey: 'custom',
        side: 'B',
        name: '星渊十二紫雷环',
        subtitle: '持久牵引 · 终结齐射',
        icon: '🌀',
        accent: '#a855f7',
        pros: '持续时间 +1.2 秒，持续期间周期劈落天雷，消散绽放双倍追踪雷剑环',
        cons: '冷却 +10%',
        summary: '极致控场阵眼，把整波妖潮死死钉在原地等全队收割。',
      },
    ],
  },
  {
    id: 'dao_qinglian_rain',
    title: '青莲回旋剑雨',
    rank: '天阶神通',
    form: 'sword_rain',
    element: 'metal',
    intent: 'boomerang_split',
    secondary: 'fire',
    trajectory: 'boomerang',
    modifiers: ['split', 'pierce'],
    triggers: ['on_hit_split', 'on_kill_explode'],
    baseCooldown: 2.5,
    baseRadius: 5.5,
    baseCount: 12,
    pierce: 6,
    icdGroup: 'standard_3hit',
    gaugeUnits: 0.45,
    roleTag: 'on_field',
    clue: '《青莲剑歌·残页》：「庚金灵脉引动天剑雨，刻入回旋分裂真意，剑落插石而后倒拔回旋，穿火则化烈焰剑海。」',
    sourceHint: '唤醒上古剑碑或通关首章获得',
    verdict: '天降青莲飞剑插地齐爆，随即倒拔回旋穿刺折返并分裂烈焰子剑，双段割草！',
    partnerHint: '飞剑回旋穿过【八卦火域】自动燃刃，斩妖接连环尸爆一路炸穿屏幕',
    branches: [
      {
        id: 'dao_qinglian_rain_a',
        slotKey: 'custom',
        side: 'A',
        name: '焚空回旋剑潮',
        subtitle: '回旋铺火 · 双段割草',
        icon: '🔥',
        accent: '#fb923c',
        pros: '天剑插地爆炸后倒拔回旋飞剑数 +4，并自动附带离火灼烧涂抹地脉',
        cons: '单柄飞剑基础伤 -8%',
        summary: '漫天火剑来回拉锯，割草清屏手感堪称一绝。',
      },
      {
        id: 'dao_qinglian_rain_b',
        slotKey: 'custom',
        side: 'B',
        name: '青莲破空巨刃',
        subtitle: '天剑合斩 · 穿透大妖',
        icon: '🗡️',
        accent: '#fde047',
        pros: '每次剑雨必伴随 1 柄 6.8 米商周破空巨剑贯阵，穿透 +4 且暴击破盾',
        cons: '冷却 +12%',
        summary: '兼顾剑雨清杂与巨剑斩大妖，万金油强攻核心。',
      },
    ],
  },
  {
    id: 'dao_frost_tsunami',
    title: '玄霜极寒海啸',
    rank: '天阶神通',
    form: 'frost_wave',
    element: 'water',
    intent: 'shatter_exec',
    secondary: 'metal',
    trajectory: 'boomerang',
    modifiers: ['shatter', 'split'],
    triggers: ['on_crit_lightning', 'on_expire_nova'],
    baseCooldown: 2.6,
    baseRadius: 5.2,
    baseCount: 2,
    pierce: 8,
    icdGroup: 'zero_icd',
    gaugeUnits: 1.0,
    roleTag: 'primer',
    clue: '《北溟寒潮志·残页》：「沧水凝作寒潮浪，佐破盾处决真意，浪推千里冰封妖潮，碎盾如摧枯朽。」',
    sourceHint: '唤醒护山灵泉或击败炎魔获得',
    verdict: '双叠宽幅玄霜海啸碾压冻结全线妖潮，高碎盾倍率并在浪尾爆出庚金碎冰刃！',
    partnerHint: '冻结整排妖潮后接【玄黄翻天印】直接秒杀，或接【九霄雷链】引爆超导',
    branches: [
      {
        id: 'dao_frost_tsunami_a',
        slotKey: 'custom',
        side: 'A',
        name: '折返怒涛寒潮',
        subtitle: '来回双推 · 永冻防线',
        icon: '🌊',
        accent: '#38bdf8',
        pros: '寒潮推至远端后倒卷回涌二次碾压，彻底把妖潮推离护山大阵',
        cons: '单次推进速度略缓',
        summary: '最强守门神技，波次高压时稳如磐石。',
      },
      {
        id: 'dao_frost_tsunami_b',
        slotKey: 'custom',
        side: 'B',
        name: '碎星玄冰断浪',
        subtitle: '碎甲暴击 · 庚金冰刃',
        icon: '❄️',
        accent: '#e0f2fe',
        pros: '海啸命中冻结目标立刻触发 2.2× 碎冰斩并向四周迸射庚金碎冰环',
        cons: '波浪宽度 -12%',
        summary: '挂冰+碎冰自己就能打出双段爆发，破炎魔盾极快。',
      },
    ],
  },
  {
    id: 'dao_flame_dragon',
    title: '南明焚世炎龙',
    rank: '天阶神通',
    form: 'ice_dragon',
    element: 'fire',
    intent: 'boomerang_split',
    secondary: 'metal',
    trajectory: 'slither',
    modifiers: ['split', 'pierce'],
    triggers: ['on_hit_split', 'on_kill_explode'],
    baseCooldown: 3.1,
    baseRadius: 4.4,
    baseCount: 2,
    pierce: 8,
    icdGroup: 'zero_icd',
    gaugeUnits: 1.0,
    roleTag: 'primer',
    clue: '《离火龙象经·残页》：「以南明离火重塑真龙相，刻回旋分裂真意，赤龙跃潜留熔岩火河，鳞落化剑。」',
    sourceHint: '击败幽冥古树王或开启封印魔碑获得',
    verdict: '双生赤金炎龙跃潜巡场铺出炽烈火河，沿途分裂追踪炎剑并禁疗木系回血大妖！',
    partnerHint: '火河铺满后让【青云剑诀】全线燃刃，或接【九霄雷链】满屏引爆雷火天劫',
    branches: [
      {
        id: 'dao_flame_dragon_a',
        slotKey: 'custom',
        side: 'A',
        name: '熔岩赤龙吞天',
        subtitle: '宽幅火河 · 落地爆焰',
        icon: '🐉',
        accent: '#f97316',
        pros: '炎龙俯冲拍地触发巨幅业火红莲爆破，火河宽度 +35% 并强化灼烧尸爆',
        cons: '冷却 +10%',
        summary: '整条战线化作火海，兼顾清杂与强力禁疗压制。',
      },
      {
        id: 'dao_flame_dragon_b',
        slotKey: 'custom',
        side: 'B',
        name: '龙鳞裂刃炎剑',
        subtitle: '高频裂剑 · 剑火双修',
        icon: '⚔️',
        accent: '#fbbf24',
        pros: '炎龙游走期间高频向四周迸射追踪金火飞剑，完美触发剑火周天',
        cons: '火河持续略短',
        summary: '游龙变身移动炎剑发射台，单体与群攻输出全面拉高。',
      },
    ],
  },
  {
    id: 'dao_thunder_pagoda',
    title: '神霄雷暴奇门塔',
    rank: '天阶神通',
    form: 'deploy_turret',
    element: 'thunder',
    intent: 'domain_echo',
    secondary: 'metal',
    trajectory: 'homing',
    modifiers: ['rapid', 'split'],
    triggers: ['on_crit_lightning', 'on_hit_split'],
    baseCooldown: 4.8,
    baseRadius: 6.0,
    baseCount: 1,
    pierce: 4,
    icdGroup: 'zero_icd',
    gaugeUnits: 0.8,
    roleTag: 'off_field',
    clue: '《奇门阵谱·残页》：「紫雷灌注奇门灵塔，佐以剑域增幅真意，塔成则自动拉起高压雷栅，三塔相连即成诛仙阵。」',
    sourceHint: '触动九霄雷桩或激活双塔激光栅获得',
    verdict: '凭空立起继承全额秘传伤害与暴击引雷的紫霄奇门塔，极速成阵触发三塔诛仙大阵！',
    partnerHint: '配合手动灵塔秒凑 3 塔三角光栅，触发【阵塔协击】与【万碑御剑天罗】',
    branches: [
      {
        id: 'dao_thunder_pagoda_a',
        slotKey: 'custom',
        side: 'A',
        name: '双塔齐落成阵',
        subtitle: '一念双塔 · 瞬拉光栅',
        icon: '⛩️',
        accent: '#c084fc',
        pros: '单次施法直接落阵 2 座雷塔，秒拉紫金高压光栅封锁妖道',
        cons: '单塔持续时间 -15%',
        summary: '躺赢阵修核心，一按键立刻铺开高压激光防线。',
      },
      {
        id: 'dao_thunder_pagoda_b',
        slotKey: 'custom',
        side: 'B',
        name: '雷塔引劫天矛',
        subtitle: '射程激增 · 塔击落雷',
        icon: '⚡',
        accent: '#fde047',
        pros: '灵塔射程 +35%，每次塔击额外分裂庚金剑气并高概率劈落天雷',
        cons: '单次落阵 1 座主塔',
        summary: '超远距炮台流，把灵塔变成自动锁头天劫主炮。',
      },
    ],
  },
  {
    id: 'dao_wood_venom_furnace',
    title: '青帝万藤毒炎阵',
    rank: '天阶神通',
    form: 'flame_vortex',
    element: 'wood',
    intent: 'corpse_chain',
    secondary: 'fire',
    trajectory: 'homing',
    modifiers: ['vortex', 'shatter'],
    triggers: ['on_kill_explode', 'on_expire_nova'],
    baseCooldown: 3.8,
    baseRadius: 5.8,
    baseCount: 1,
    pierce: 8,
    icdGroup: 'standard_3hit',
    gaugeUnits: 1.0,
    roleTag: 'off_field',
    clue: '《青帝长生录·残页》：「乙木毒藤入青铜丹炉，合连环尸爆真意，先以万藤毒瘴缠妖，再借一点离火引爆毒林。」',
    sourceHint: '探索秘境奇遇或击败毒瘴精英获得',
    verdict: '青帝翡翠毒炉聚拢妖潮并铺开万毒木脉，自带离火副脉自爆「业火毒爆」与连环尸爆！',
    partnerHint: '配【沧溟冰龙】催生青木灵丹，再让雷/火引爆超绽放，伤害炸裂',
    branches: [
      {
        id: 'dao_wood_venom_furnace_a',
        slotKey: 'custom',
        side: 'A',
        name: '万毒森罗蔓延',
        subtitle: '毒脉铺场 · 灵丹绽放',
        icon: '🌿',
        accent: '#34d399',
        pros: '毒炉范围 +30% 且大幅铺涂乙木灵脉，遇水高频催生青木灵丹',
        cons: '直伤倍率略低',
        summary: '生态毒爆核心，与水火雷三系都能撞出恐怖的满屏连锁。',
      },
      {
        id: 'dao_wood_venom_furnace_b',
        slotKey: 'custom',
        side: 'B',
        name: '薪火毒爆灭根',
        subtitle: '毒火自爆 · 尸爆翻倍',
        icon: '💥',
        accent: '#fb923c',
        pros: '炉心定时引燃离火主动引爆场内毒瘴，斩杀触发双倍范围业火尸爆',
        cons: '持续时间缩短 0.6 秒',
        summary: '自给自足的毒火双修爆破炉，无脑清屏最省心。',
      },
    ],
  },
  {
    id: 'dao_void_sword_meteor',
    title: '无极归墟剑陨',
    rank: '天阶神通',
    form: 'meteor_slam',
    element: 'void',
    intent: 'vortex_collapse',
    secondary: 'metal',
    trajectory: 'homing',
    modifiers: ['vortex', 'giant'],
    triggers: ['on_expire_nova', 'on_hit_split'],
    baseCooldown: 3.3,
    baseRadius: 5.5,
    baseCount: 3,
    pierce: 6,
    icdGroup: 'zero_icd',
    gaugeUnits: 1.0,
    roleTag: 'detonator',
    clue: '《归墟剑冢录·残页》：「归墟星力镇入翻天镇印，融聚怪坍缩真意，先引力收束妖魔，再以星陨剑环碎灭虚空。」',
    sourceHint: '开启黄金财宝裂隙或击败剑冢魔君获得',
    verdict: '虚空星陨镇压落点先吸附聚怪，砸地瞬间向四周炸出十二道庚金虚空剑环！',
    partnerHint: '自带归墟吸聚+庚金双脉，搭配【八卦火域】可高频触发归墟镇岳周天',
    branches: [
      {
        id: 'dao_void_sword_meteor_a',
        slotKey: 'custom',
        side: 'A',
        name: '奇点引力星陨',
        subtitle: '强力聚怪 · 星渊震荡',
        icon: '🌀',
        accent: '#a855f7',
        pros: '陨星落地前产生强力向心聚怪，砸地范围 +28% 并挂 5 秒脆弱易伤',
        cons: '延迟下落多 0.15 秒',
        summary: '先聚后砸一网打尽，让所有妖魔无处可逃。',
      },
      {
        id: 'dao_void_sword_meteor_b',
        slotKey: 'custom',
        side: 'B',
        name: '归墟裂空剑幕',
        subtitle: '砸地剑雨 · 分裂追击',
        icon: '⚔️',
        accent: '#fde047',
        pros: '每枚虚空星陨砸地必炸出 12 道追踪庚金剑气，命中再分裂子刃',
        cons: '陨石单砸直伤 -12%',
        summary: '陨石+万剑二合一，视觉与弹幕密度双重拉满。',
      },
    ],
  },
];

const RECIPE_BY_ID = new Map<string, DaoRecipeSpec>(DAO_RECIPES.map((r) => [r.id, r]));
const FORM_BY_ID = new Map<DaoFormSealId, DaoFormSealSpec>(DAO_FORM_SEALS.map((f) => [f.id, f]));
const INTENT_BY_ID = new Map<DaoIntentSealId, DaoIntentSealSpec>(DAO_INTENT_SEALS.map((i) => [i.id, i]));

export function getDaoFormSeal(id: DaoFormSealId): DaoFormSealSpec {
  return FORM_BY_ID.get(id) ?? DAO_FORM_SEALS[0];
}

export function getDaoIntentSeal(id: DaoIntentSealId): DaoIntentSealSpec {
  return INTENT_BY_ID.get(id) ?? DAO_INTENT_SEALS[0];
}

export function getDaoRecipeById(id: string): DaoRecipeSpec | null {
  return RECIPE_BY_ID.get(id) ?? null;
}

export function getDaoRecipeBranches(recipeId?: string): [SkillBranchSpec, SkillBranchSpec] | null {
  if (!recipeId) return null;
  const r = RECIPE_BY_ID.get(recipeId);
  return r ? r.branches : null;
}

export function matchDaoRecipe(
  form: DaoFormSealId,
  element: ElementType,
  intent: DaoIntentSealId
): DaoRecipeSpec | null {
  for (let i = 0; i < DAO_RECIPES.length; i++) {
    const r = DAO_RECIPES[i];
    if (r.form === form && r.element === element && r.intent === intent) {
      return r;
    }
  }
  return null;
}

export interface DaoResonanceHint {
  matchedScore: 0 | 1 | 2 | 3;
  exactRecipe: DaoRecipeSpec | null;
  closestRecipe: DaoRecipeSpec | null;
  missingSlotLabel: '法相印' | '灵脉印' | '真意印' | null;
  message: string;
}

/**
 * Real-time Hot/Cold Resonance Compass (zero forge cost while experimenting!).
 * Guides the player toward undiscovered or owned secret recipes without blind trial-and-error frustration.
 */
export function evaluateDaoResonance(
  form: DaoFormSealId,
  element: ElementType,
  intent: DaoIntentSealId,
  discoveredRecipeIds: readonly string[]
): DaoResonanceHint {
  const exact = matchDaoRecipe(form, element, intent);
  if (exact) {
    const alreadyKnown = discoveredRecipeIds.includes(exact.id);
    return {
      matchedScore: 3,
      exactRecipe: exact,
      closestRecipe: exact,
      missingSlotLabel: null,
      message: alreadyKnown
        ? `✨ 道韵圆满！已共鸣秘传绝学《${exact.title}》（${exact.rank}）`
        : `🔥 天地异象！三印天成，即将破封隐世绝学《${exact.title}》（${exact.rank}）！`,
    };
  }

  let bestRecipe: DaoRecipeSpec | null = null;
  let bestScore = 0;
  let bestUndiscovered = false;

  for (let i = 0; i < DAO_RECIPES.length; i++) {
    const r = DAO_RECIPES[i];
    let score = 0;
    if (r.form === form) score += 1;
    if (r.element === element) score += 1;
    if (r.intent === intent) score += 1;
    const isUndiscovered = !discoveredRecipeIds.includes(r.id);
    if (
      score > bestScore ||
      (score === bestScore && isUndiscovered && !bestUndiscovered)
    ) {
      bestScore = score;
      bestRecipe = r;
      bestUndiscovered = isUndiscovered;
    }
  }

  if (bestRecipe && bestScore === 2) {
    const missing: '法相印' | '灵脉印' | '真意印' =
      bestRecipe.form !== form
        ? '法相印'
        : bestRecipe.element !== element
          ? '灵脉印'
          : '真意印';
    const known = discoveredRecipeIds.includes(bestRecipe.id);
    return {
      matchedScore: 2,
      exactRecipe: null,
      closestRecipe: bestRecipe,
      missingSlotLabel: missing,
      message: known
        ? `⚡ 道韵激荡（2/3）：微调【${missing}】即可化作已悟绝学《${bestRecipe.title}》`
        : `⚡ 道韵激荡（2/3）：已感应到一门隐世秘卷！试着微调【${missing}】即可破境！`,
    };
  }

  if (bestRecipe && bestScore === 1) {
    return {
      matchedScore: 1,
      exactRecipe: null,
      closestRecipe: bestRecipe,
      missingSlotLabel: null,
      message: `🌙 微弱灵机（1/3）：可按宗门正统神通推演，或参阅「秘卷残页」探索隐世绝学`,
    };
  }

  return {
    matchedScore: 0,
    exactRecipe: null,
    closestRecipe: null,
    missingSlotLabel: null,
    message: `☯ 五行平缓：当前印记将推演为均衡的宗门正统神通`,
  };
}
