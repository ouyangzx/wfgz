import {
  CursedOathSpec,
  SKILL_ROLE_LABELS,
  UpgradeArchetype,
  UpgradeBuildState,
  UpgradeSpec,
} from '../core/types';
import { FUSION_RECIPES, isFusionEligible } from './fusions';
import { BUILTIN_SPELLS, SPELL_MILESTONES, getBranchLv5Capstone, getNextSpellMilestone } from './spells';

function roleBadgeForSlot(slotKey: string): string {
  const role = BUILTIN_SPELLS[slotKey]?.roleTag;
  if (!role) return '';
  const meta = SKILL_ROLE_LABELS[role];
  return `${meta.icon}${meta.label}`;
}

const SLOT_DISPLAY_NAMES: Record<string, string> = {
  sword: '青云剑诀',
  ice: '沧溟冰龙',
  lightning: '九霄雷链',
  vortex: '八卦火域',
  custom: '自创神通',
};

function formatSlotUpgradeDelta(
  s: UpgradeBuildState,
  slotKey: string,
  delta = 1,
  extra?: string
): string {
  const cur = s.slotLevels[slotKey] ?? 1;
  const next = cur + delta;
  const label = SLOT_DISPLAY_NAMES[slotKey] ?? slotKey;
  const branch = s.branches?.[slotKey];
  const list = SPELL_MILESTONES[slotKey] ?? [];
  const hitMilestone = list.find((m) => m.level > cur && m.level <= next);
  if (hitMilestone) {
    const title =
      hitMilestone.level === 5 && branch
        ? getBranchLv5Capstone(branch)?.title ?? hitMilestone.title
        : hitMilestone.title;
    return `${label} ${cur}阶 → ${next}阶 ★质变「${title}」${extra ? ` · ${extra}` : ''}`;
  }
  const upcoming = getNextSpellMilestone(slotKey, next, branch);
  const hint = upcoming
    ? `（距 ${upcoming.level}阶「${upcoming.title}」差 ${upcoming.level - next} 阶）`
    : '（已入化境 · 持续叠层增幅）';
  return `${label} ${cur}阶 → ${next}阶${extra ? ` · ${extra}` : ''} ${hint}`;
}

/**
 * 4 Double-Edged Cursed Oaths for the ShanHai Compendium & high-stakes level-up tradeoffs.
 */
export const CURSED_OATH_CODEX: CursedOathSpec[] = [
  {
    id: 'blood_sword',
    name: '血祭剑心',
    icon: '🩸',
    accent: '#ef4444',
    benefit: '全法术与灵脉因果伤害永久 +55%',
    cost: '修士最大气血上限永久 -30%',
    summary: '以三成凡躯精血祭剑，换取摧枯拉朽的极致剑道杀伐！',
  },
  {
    id: 'lone_blade',
    name: '孤峰剑意',
    icon: '⚔️',
    accent: '#f59e0b',
    benefit: '全法术施放攻速 +45%，立刻获得 +4 把护体飞剑',
    cost: '永久封印灵塔布阵，且即刻撤去场上所有灵塔',
    summary: '弃绝一切奇门灵塔，凭一身极速飞剑与剑轮独断青云古桥！',
  },
  {
    id: 'heavy_cast',
    name: '重器晚成',
    icon: '🌋',
    accent: '#f97316',
    benefit: '全法术作用范围 +45%，元素反应与因果伤害 ×1.75',
    cost: '所有法术基础冷却时间永久 +35%',
    summary: '舍弃连射频率，将每一招法术淬炼成毁天灭地的巨幅灵脉核爆！',
  },
  {
    id: 'last_stand',
    name: '背水焚舟',
    icon: '🔥',
    accent: '#e11d48',
    benefit: '每损 1% 护山阵血量增伤 +1.2%，剑心大招蓄能速率 +60%',
    cost: '立刻献祭 20% 当前护山阵血量',
    summary: '破釜沉舟自损护山大阵，化死志为滔天剑意与极速大招循环！',
  },
];

/**
 * 4 Pinned Mythic Dual-Spell Fusion Cards generated directly from `FUSION_RECIPES`.
 */
export const FUSION_UPGRADE_CARDS: UpgradeSpec[] = FUSION_RECIPES.map((recipe) => ({
  id: recipe.upgradeId,
  title: `合道超武：${recipe.name}`,
  tag: '双法飞升',
  icon: recipe.icon,
  rarity: 'mythic',
  archetype: recipe.archetype,
  element: recipe.element,
  unique: true,
  description: recipe.description,
  synergyHint: recipe.synergyHint,
  requires: (s) => isFusionEligible(recipe, s),
  previewDelta: () => `☯ 激活合道超武【${recipe.name}】· 因果反应 +18% · 剑心 +25%`,
  apply: (ctx) => {
    ctx.activateFusion?.(recipe.id);
    ctx.boostReactionDamage(1.18);
    ctx.addUltimateCharge(25);
  },
}));

function hasTranscendenceEligibleSlot(s: UpgradeBuildState): boolean {
  if (s.level >= 9) return true;
  for (const key of s.unlockedSlots ?? ['sword']) {
    if ((s.slotLevels[key] ?? 0) >= 5) return true;
  }
  return false;
}

/**
 * Full Roguelike Upgrade Pool:
 * - 4 Unseal New Spell/Tower cards (Zero-to-Hero early progression)
 * - 4 Double-Edged Cursed Oath cards (high-stakes Lv3+ tradeoffs)
 * - 19 Core Archetype Build-Crafting Upgrades
 */
export const UPGRADE_POOL: UpgradeSpec[] = [
  // ==================== 0. 破封习得新神通 (4 Unseal Cards) ====================
  {
    id: 'unlock_ice_dragon',
    title: '习得：沧溟冰龙',
    tag: `破封神通 · ${roleBadgeForSlot('ice')}`,
    icon: '🐉',
    rarity: 'mythic',
    archetype: 'ice_thunder',
    element: 'water',
    unique: true,
    targetSlot: 'ice',
    unlocksSlot: 'ice',
    description: '破封解禁【沧溟冰龙】！先手强挂水冰铺满 288 格灵脉冰霜长河，专克火焰大妖护盾 ×300%！',
    synergyHint: '定位【先手挂元素 · 必触核爆】：飞剑穿冰触发【玄冰剑气】，雷链劈冰引爆全图【极寒超导】！',
    requires: (s) => !s.unlockedSlots.includes('ice'),
    previewDelta: () => '🔓 解锁 2 号槽【沧溟冰龙 1阶】· 剑心蓄能 +15%',
    apply: (ctx) => {
      ctx.unlockSlot('ice');
      ctx.addUltimateCharge(15);
    },
  },
  {
    id: 'unlock_thunder_chain',
    title: '习得：九霄雷链',
    tag: `破封神通 · ${roleBadgeForSlot('lightning')}`,
    icon: '⚡',
    rarity: 'mythic',
    archetype: 'ice_thunder',
    element: 'thunder',
    unique: true,
    targetSlot: 'lightning',
    unlocksSlot: 'lightning',
    description: '破封解禁【九霄雷链】！唤下高压紫电高速跳跃引爆冰雷超导、雷火天劫与青木灵丹！',
    synergyHint: '定位【高频引爆 · 必触核爆】：配合【沧溟冰龙】全图导电，配【万剑归宗】更可合道剑雷天网！',
    requires: (s) => !s.unlockedSlots.includes('lightning'),
    previewDelta: () => '🔓 解锁 3 号槽【九霄雷链 1阶】· 剑心蓄能 +15%',
    apply: (ctx) => {
      ctx.unlockSlot('lightning');
      ctx.addUltimateCharge(15);
    },
  },
  {
    id: 'unlock_flame_vortex',
    title: '习得：八卦火域',
    tag: `破封神通 · ${roleBadgeForSlot('vortex')}`,
    icon: '🔥',
    rarity: 'mythic',
    archetype: 'sword_fire',
    element: 'fire',
    unique: true,
    targetSlot: 'vortex',
    unlocksSlot: 'vortex',
    description: '破封解禁【八卦火域】！脱手召唤焚天火龙卷卷怪浮空并点燃地面火海，禁疗古树王并赋能飞剑！',
    synergyHint: '定位【脱手后台 · 强挂烈焰】：飞剑穿火触发【剑过火海】燃刃，靠近火域点燃【护体炎剑】！',
    requires: (s) => !s.unlockedSlots.includes('vortex'),
    previewDelta: () => '🔓 解锁 4 号槽【八卦火域 1阶】· 剑心蓄能 +15%',
    apply: (ctx) => {
      ctx.unlockSlot('vortex');
      ctx.addUltimateCharge(15);
    },
  },
  {
    id: 'unlock_thunder_tower',
    title: '习得：八卦引雷塔',
    tag: '破封灵塔',
    icon: '⛩️',
    rarity: 'epic',
    archetype: 'tower_array',
    element: 'thunder',
    unique: true,
    description: '解封奇门阵法【八卦引雷塔】并获赠 +2 次布阵！立起 ≥2 座灵塔即可拉起 3D 激光光栅绞杀妖潮！',
    synergyHint: '光栅挂【导电引印】，主角补刀触发【阵塔协击】；3 座连通激活【三塔诛仙大阵】！',
    requires: (s) => !s.towerSealed && !s.pickedUpgradeIds.includes('unlock_thunder_tower'),
    previewDelta: () => '🔓 解封【八卦引雷塔】· 灵塔次数 +2 · 剑心蓄能 +12%',
    apply: (ctx) => {
      ctx.unlockTowerKind('thunder_pagoda');
      ctx.grantTurretCharges(2);
      ctx.addUltimateCharge(12);
    },
  },

  // ==================== 0.5 禁忌誓约 (4 Double-Edged Cursed Oaths) ====================
  {
    id: 'oath_blood_sword',
    title: '禁忌誓约：血祭剑心',
    tag: '禁忌誓约',
    icon: '🩸',
    rarity: 'mythic',
    archetype: 'universal',
    element: 'fire',
    unique: true,
    isCursed: true,
    tradeoffText: '增益：全伤害 +55% ｜ 代价：最大气血永久 -30%',
    description: '立下血祭剑心誓约：以三成气血上限为代价，换取全法术与因果伤害永久飙升 +55%！',
    synergyHint: '高风险极限输出流，配合极限闪避无敌与护体剑轮实现刀尖割草！',
    requires: (s) => s.level >= 3 && !s.activeOaths.includes('blood_sword'),
    previewDelta: () => '⚠️ 全伤害 +55% ｜ 最大气血 -30% · 剑心蓄能 +25%',
    apply: (ctx) => {
      ctx.applyCursedOath('blood_sword');
      ctx.addUltimateCharge(25);
    },
  },
  {
    id: 'oath_lone_blade',
    title: '禁忌誓约：孤峰剑意',
    tag: '禁忌誓约',
    icon: '⚔️',
    rarity: 'mythic',
    archetype: 'sword_fire',
    element: 'metal',
    unique: true,
    isCursed: true,
    tradeoffText: '增益：攻速 +45% & 护体剑 +4 ｜ 代价：永久封印所有灵塔',
    description: '立下孤峰剑意誓约：永久封印灵塔布阵，换取全法术施放攻速 +45% 与 +4 把护体飞剑！',
    synergyHint: '纯剑修孤勇路线：不再刷出灵塔升级卡，全资源聚焦剑诀与因果爆发！',
    requires: (s) => s.level >= 3 && !s.activeOaths.includes('lone_blade'),
    previewDelta: () => '⚠️ 攻速 +45% · 护体剑 +4 ｜ 永久封塔 · 剑心 +25%',
    apply: (ctx) => {
      ctx.applyCursedOath('lone_blade');
      ctx.addUltimateCharge(25);
    },
  },
  {
    id: 'oath_heavy_cast',
    title: '禁忌誓约：重器晚成',
    tag: '禁忌誓约',
    icon: '🌋',
    rarity: 'mythic',
    archetype: 'causal_chain',
    element: 'earth',
    unique: true,
    isCursed: true,
    tradeoffText: '增益：范围 +45% & 因果伤害 ×1.75 ｜ 代价：冷却 +35%',
    description: '立下重器晚成誓约：全法术冷却延长 35%，但作用范围暴涨 +45% 且灵脉反应伤害 ×1.75！',
    synergyHint: '搭配【因果回溯】减冷或【太极剑心】6 秒双倍攻速，彻底抹平冷却代价！',
    requires: (s) => s.level >= 3 && !s.activeOaths.includes('heavy_cast'),
    previewDelta: () => '⚠️ 范围 +45% · 因果 ×1.75 ｜ 冷却 +35% · 剑心 +20%',
    apply: (ctx) => {
      ctx.applyCursedOath('heavy_cast');
      ctx.addUltimateCharge(20);
    },
  },
  {
    id: 'oath_last_stand',
    title: '禁忌誓约：背水焚舟',
    tag: '禁忌誓约',
    icon: '🔥',
    rarity: 'mythic',
    archetype: 'causal_chain',
    element: 'void',
    unique: true,
    isCursed: true,
    tradeoffText: '增益：残阵每损1%血增伤+1.2% & 剑心蓄能+60% ｜ 代价：献祭20%护山阵',
    description: '立下背水焚舟誓约：即刻献祭 20% 护山阵血量，换取残阵动态增伤与 +60% 剑心大招蓄能速率！',
    synergyHint: '高频开启「太极剑心 · 剑仙真身」全屏万剑天雨，以攻代守镇压山门！',
    requires: (s) => s.level >= 3 && !s.activeOaths.includes('last_stand'),
    previewDelta: () => '⚠️ 残阵动态增伤 · 蓄能 +60% ｜ 护山阵 -20% · 剑心 +35%',
    apply: (ctx) => {
      // applyCursedOath('last_stand') already grants the +35% instant ultimate charge (avoid double grant!)
      ctx.applyCursedOath('last_stand');
    },
  },

  // ==================== 0.75 双法合体 · 合道超武 (4 Pinned Fusion Cards) ====================
  ...FUSION_UPGRADE_CARDS,

  // ==================== 1. 剑火焚天 (sword_fire) ====================
  {
    id: 'sword_myriad_echo',
    title: '万剑归心 · 折返增殖',
    tag: '万剑归宗专属',
    icon: '✨',
    rarity: 'mythic',
    archetype: 'sword_fire',
    element: 'metal',
    unique: true,
    targetSlot: 'sword',
    description:
      '【万剑归宗】专属绝学：追踪仙剑完成第 2 次穿敌折返时，原地分裂 1 柄同元素追踪剑影并延长飞剑寿命 +0.5 秒！',
    synergyHint: '配合【九霄御剑天雷阵】合道超武，折返分裂出的追踪剑影同样拉出导电紫霄雷弧！',
    requires: (s) => s.branches?.sword === 'sword_myriad',
    previewDelta: (s) => formatSlotUpgradeDelta(s, 'sword', 1, '折返分裂剑影 · 剑心 +18%'),
    apply: (ctx) => {
      ctx.enableMyriadEcho?.();
      ctx.levelUpSlot('sword', 1);
      ctx.addUltimateCharge(18);
    },
  },
  {
    id: 'sword_boomerang_evo',
    title: '御剑回旋 · 二段收割',
    tag: `弹道质变 · ${roleBadgeForSlot('sword')}`,
    icon: '🪃',
    rarity: 'mythic',
    archetype: 'sword_fire',
    element: 'metal',
    unique: true,
    targetSlot: 'sword',
    description: '青云剑诀进化为回旋飞剑：穿怪后自动倒飞回身二次切割，并附加【命中分裂】！',
    synergyHint: '飞剑往返两次穿过火域燃刃、穿过冰霜道淬炼【玄冰剑气】；择【万剑归宗】时保留分裂词条！',
    requires: (s) => s.slotTrajectories.sword !== 'boomerang' && s.branches?.sword !== 'sword_myriad',
    previewDelta: (s) => formatSlotUpgradeDelta(s, 'sword', 1, '回旋弹道 + 分裂'),
    apply: (ctx) => {
      ctx.setSlotTrajectory('sword', 'boomerang');
      ctx.addTriggerToSlot('sword', 'on_hit_split');
      ctx.levelUpSlot('sword', 1);
    },
  },
  {
    id: 'orbit_fire_mastery',
    title: '护体炎剑 · 烈焰剑轮',
    tag: '炎剑常驻',
    icon: '🔥',
    rarity: 'epic',
    archetype: 'sword_fire',
    element: 'fire',
    unique: true,
    targetSlot: 'sword',
    description: '激活【护体炎剑】秘传：身周飞剑再增 3 把并常驻/极易点燃为橙红烈焰剑轮，近身切割附带灼烧与强击退！',
    synergyHint: '近身灼烧妖潮后接九霄雷链，瞬间满屏引爆【雷火天劫】！',
    previewDelta: (s) => formatSlotUpgradeDelta(s, 'sword', 1, '护体炎剑 +3'),
    apply: (ctx) => {
      ctx.enableOrbitFireMastery();
      ctx.addOrbitSwords(3);
      ctx.levelUpSlot('sword', 1);
    },
  },
  {
    id: 'dash_flame_step',
    title: '踏火流星步 · 身法焚原',
    tag: '走位即输出',
    icon: '☄️',
    rarity: 'epic',
    archetype: 'sword_fire',
    element: 'fire',
    unique: true,
    targetSlot: 'vortex',
    description: '每次按 Space 御剑闪避冲刺，沿途留下烈焰火墙并点燃途径妖潮！',
    synergyHint: '冲刺挂满灼烧后立刻接九霄雷链触发【雷火天劫】或接沧溟冰龙触发【极温蒸爆】！',
    requires: (s) => s.dashElement !== 'fire',
    previewDelta: (s) => formatSlotUpgradeDelta(s, 'vortex', 1, '闪避留烈焰火墙'),
    apply: (ctx) => {
      ctx.enableDashElement('fire');
      ctx.levelUpSlot('vortex', 1);
    },
  },
  {
    id: 'flame_vortex_expand',
    title: '八卦火域 · 焚天扩张',
    tag: '剑火引擎',
    icon: '🌋',
    rarity: 'rare',
    archetype: 'sword_fire',
    element: 'fire',
    targetSlot: 'vortex',
    description: '八卦火域升级并强化终结剑环，同时所有元素反应伤害 +15%！',
    synergyHint: '火域三重触发大道分歧（太古炎炉或双旋尸爆），既可燃刃又能喂养黑洞！',
    previewDelta: (s) => formatSlotUpgradeDelta(s, 'vortex', 1, '反应伤害 +15%'),
    apply: (ctx) => {
      ctx.levelUpSlot('vortex', 1);
      ctx.addTriggerToSlot('vortex', 'on_expire_nova');
      ctx.boostReactionDamage(1.15);
    },
  },

  // ==================== 2. 冰雷极导 (ice_thunder) ====================
  {
    id: 'sword_frost_resonance',
    title: '玄冰剑心 · 冰剑同鸣',
    tag: '冰剑共鸣',
    icon: '❄️',
    rarity: 'mythic',
    archetype: 'ice_thunder',
    element: 'water',
    unique: true,
    targetSlot: 'ice',
    description: '同时升级【青云剑诀】与【沧溟冰龙】并提升反应伤害 +18%：飞剑穿过冰霜道淬炼【玄冰剑气】时额外迸发冰棱溅射！',
    synergyHint: '沧溟冰龙铺出冰霜长河 + 飞剑穿冰淬刃 → 冰冻 + 碎冰斩 + 冰棱溅射连环清屏！',
    previewDelta: (s) => {
      const sw = formatSlotUpgradeDelta(s, 'sword', 1);
      const ic = s.slotLevels.ice ?? 1;
      return `${sw} · 沧溟冰龙 Lv${ic} → Lv${ic + 1} · 玄冰剑气冰棱溅射`;
    },
    apply: (ctx) => {
      ctx.levelUpSlot('sword', 1);
      ctx.levelUpSlot('ice', 1);
      ctx.addTriggerToSlot('sword', 'on_hit_split');
      ctx.boostReactionDamage(1.18);
      ctx.enableSwordFrostResonance?.();
    },
  },
  {
    id: 'ice_dragon_evolve',
    title: '双生冰龙 · 终结冰环',
    tag: '水克火 ×300%',
    icon: '🐉',
    rarity: 'epic',
    archetype: 'ice_thunder',
    element: 'water',
    unique: true,
    targetSlot: 'ice',
    description: '沧溟冰龙升级并注入【终结剑环】：游龙消散时向四周齐发 12 道冰刺，铺满导电冰霜道！',
    synergyHint: '冰龙三重触发大道分歧（双龙冰原或玄冰陨笋），喂养【玄冰剑气】与全屏【冰面导电】！',
    previewDelta: (s) => formatSlotUpgradeDelta(s, 'ice', 1, '终结 12 冰刺'),
    apply: (ctx) => {
      ctx.addTriggerToSlot('ice', 'on_expire_nova');
      ctx.levelUpSlot('ice', 1);
    },
  },
  {
    id: 'superconduct_amp',
    title: '极寒超导 · 雷暴增幅',
    tag: '超导易伤 +35%',
    icon: '⚡',
    rarity: 'mythic',
    archetype: 'ice_thunder',
    element: 'thunder',
    targetSlot: 'lightning',
    description: '九霄雷链进阶升级，全元素化学反应（含极寒超导与雷火天劫）伤害提升 +28%！',
    synergyHint: '雷击冻结目标必触发【极寒超导】叠加 35% 易伤，让后续飞剑爆发翻倍！',
    previewDelta: (s) => formatSlotUpgradeDelta(s, 'lightning', 1, '反应伤害 +28%'),
    apply: (ctx) => {
      ctx.levelUpSlot('lightning', 1);
      ctx.boostReactionDamage(1.28);
    },
  },
  {
    id: 'dash_thunder_step',
    title: '缩地雷闪 · 跨场电弧',
    tag: '走位拉电弧',
    icon: '🌩️',
    rarity: 'epic',
    archetype: 'ice_thunder',
    element: 'thunder',
    unique: true,
    targetSlot: 'lightning',
    description: '每次按 Space 冲刺，起点与终点间拉出高压紫电弧，劈穿冰道上所有冻结妖魔！',
    synergyHint: '穿梭沧溟冰龙铺出的冰霜道时，一闪触发全段【冰面导电】与【极寒超导】！',
    requires: (s) => s.dashElement !== 'thunder',
    previewDelta: (s) => formatSlotUpgradeDelta(s, 'lightning', 1, '闪避拉高压紫电'),
    apply: (ctx) => {
      ctx.enableDashElement('thunder');
      ctx.levelUpSlot('lightning', 1);
    },
  },
  {
    id: 'ice_shatter_frost',
    title: '沧溟玄冰 · 破盾碎冰',
    tag: '冻结破盾',
    icon: '❄️',
    rarity: 'rare',
    archetype: 'ice_thunder',
    element: 'water',
    targetSlot: 'ice',
    description: '沧溟冰龙升级并注入【命中分裂】，极速推进二重极寒长河与三重大道分歧！',
    synergyHint: '专克火焰大妖三倍破盾，搭配青云剑诀与九霄雷链高频触发碎冰与超导！',
    previewDelta: (s) => formatSlotUpgradeDelta(s, 'ice', 1, '命中分裂冰晶'),
    apply: (ctx) => {
      ctx.levelUpSlot('ice', 1);
      ctx.addTriggerToSlot('ice', 'on_hit_split');
    },
  },

  // ==================== 3. 因果连锁 (causal_chain) ====================
  {
    id: 'corpse_domino_chain',
    title: '业火尸爆 · 多米诺清屏',
    tag: '因果爆破',
    icon: '💣',
    rarity: 'mythic',
    archetype: 'causal_chain',
    element: 'fire',
    unique: true,
    targetSlot: 'vortex',
    description: '为青云剑诀与八卦火域注入【连环尸爆】且连锁深度 +1：杀 1 只炸一片，触发满屏多米诺爆散！',
    synergyHint: '高密度怪潮中每次连锁尸爆都狂叠【因果连击】，极速触发「天道顿悟」与剑心蓄能！',
    previewDelta: (s) => formatSlotUpgradeDelta(s, 'vortex', 1, '双技能尸爆 + 深度 +1'),
    apply: (ctx) => {
      ctx.addTriggerToSlot('sword', 'on_kill_explode');
      ctx.addTriggerToSlot('vortex', 'on_kill_explode');
      ctx.increaseCorpseDepth(1);
      ctx.levelUpSlot('vortex', 1);
    },
  },
  {
    id: 'crit_heavenly_thunder',
    title: '暴击引天劫 · 连锁落雷',
    tag: '因果天雷',
    icon: '🌩️',
    rarity: 'mythic',
    archetype: 'causal_chain',
    element: 'thunder',
    unique: true,
    targetSlot: 'lightning',
    description: '青云剑诀与沧溟冰龙触发暴击或元素反应时，自动降下紫色天雷劈碎强敌！',
    synergyHint: '落雷可二次引爆灼烧与冻结，形成「剑/冰 → 天雷 → 超导/天劫」无限因果链！',
    previewDelta: (s) => formatSlotUpgradeDelta(s, 'lightning', 1, '剑/冰暴击降天雷'),
    apply: (ctx) => {
      ctx.addTriggerToSlot('sword', 'on_crit_lightning');
      ctx.addTriggerToSlot('ice', 'on_crit_lightning');
      ctx.levelUpSlot('lightning', 1);
    },
  },
  {
    id: 'causal_cd_refund',
    title: '因果回溯 · 瞬息减冷',
    tag: '因果永动机',
    icon: '⏳',
    rarity: 'mythic',
    archetype: 'causal_chain',
    element: 'void',
    unique: true,
    description: '每次触发元素反应或跨法术因果，全法术冷却立刻返还 0.28 秒，且反应伤害 +18%！',
    synergyHint: '因果连击越快技能刷新越快，轻松打成永动法术连招并极速充满太极剑心！',
    requires: (s) => s.level >= 2 || s.causalCount >= 2,
    previewDelta: () => '全因果触发返还 0.28s 冷却 · 反应伤害 +18%',
    apply: (ctx) => {
      ctx.enableCausalCdRefund(0.28);
      ctx.boostReactionDamage(1.18);
    },
  },
  {
    id: 'domain_echo_mastery',
    title: '剑域回响 · 阵眼重鸣',
    tag: '双倍回响',
    icon: '☯️',
    rarity: 'mythic',
    archetype: 'causal_chain',
    element: 'metal',
    unique: true,
    targetSlot: 'custom',
    description: '激活【剑域回响】圆满共鸣：站于八卦剑域内释法必从阵眼拉出金芒额外回响一轮副剑/副雷，全体伤害 +12%！',
    synergyHint: '与 AI 悟道「八卦剑域」绝配；若尚未创法则随机强化一项已习得核心主法术！',
    previewDelta: (s) =>
      s.hasCustomSpell
        ? formatSlotUpgradeDelta(s, 'custom', 1, '阵眼必发回响 +12% 伤害')
        : '剑域阵眼必发回响 · 随机核心法术 +1 级 · 伤害 +12%',
    apply: (ctx) => {
      ctx.enableDomainEcho();
      ctx.levelUpCustomOrRandom(1);
      ctx.boostGlobalDamage(1.12);
    },
  },

  // ==================== 4. 灵塔奇门 (tower_array) ====================
  {
    id: 'tower_laser_grid',
    title: '阵法连线 · 引雷灵塔 +2',
    tag: '双塔光栅',
    icon: '⛩️',
    rarity: 'epic',
    archetype: 'tower_array',
    element: 'thunder',
    description: '获得 +2 座八卦引雷塔！场上立起 ≥2 座灵塔自动拉出 3D 激光光栅切割妖潮并挂【导电引印】！',
    synergyHint: '主角任意法术命中带导电引印的敌人，最近灵塔立即射出高能【阵塔协击】雷束！',
    requires: (s) =>
      !s.towerSealed &&
      (s.pickedUpgradeIds.includes('unlock_thunder_tower') ||
        s.activeTowerCount > 0 ||
        s.unlockedTowers.length > 1),
    previewDelta: (s) => `灵塔部署次数 +2（当前场上 ${s.activeTowerCount} 座）· 反应伤害 +12%`,
    apply: (ctx) => {
      ctx.unlockTowerKind('thunder_pagoda');
      ctx.grantTurretCharges(2);
      ctx.boostReactionDamage(1.12);
    },
  },
  {
    id: 'deploy_frost_altar',
    title: '寒冰聚灵坛 +2',
    tag: '导电冰塔',
    icon: '❄️',
    rarity: 'epic',
    archetype: 'tower_array',
    element: 'water',
    description: '解锁并获得 +2 座寒冰聚灵坛：周期冻结范围妖群并铺冰，推进全场冰雷循环！',
    synergyHint: '与八卦引雷塔交错布阵，既能拉激光光栅又能全自动循环触发【极寒超导】！',
    requires: (s) =>
      !s.towerSealed &&
      (s.pickedUpgradeIds.includes('unlock_thunder_tower') || s.activeTowerCount > 0 || s.level >= 3),
    previewDelta: (s) =>
      s.unlockedSlots.includes('ice')
        ? formatSlotUpgradeDelta(s, 'ice', 1, '解锁寒冰聚灵坛 +2')
        : '解锁【寒冰聚灵坛】· 灵塔次数 +2 · 剑心蓄能 +12%',
    apply: (ctx) => {
      ctx.unlockTowerKind('frost_altar');
      ctx.grantTurretCharges(2);
      // Only level ice if already unsealed so Zero-to-Hero sealing is never bypassed!
      ctx.levelUpSlotIfUnlocked?.('ice', 1);
      ctx.addUltimateCharge(12);
    },
  },
  {
    id: 'unlock_sword_monolith',
    title: '诛仙剑碑 · 剑塔解封',
    tag: '新灵塔解锁',
    icon: '🗡️',
    rarity: 'mythic',
    archetype: 'tower_array',
    element: 'metal',
    unique: true,
    targetSlot: 'sword',
    description: '解封【剑冢残碑】灵塔并获赠 +2 次布阵：高速齐发穿透飞剑群收割漏网妖潮，并升级青云剑诀！',
    synergyHint: '剑碑齐发飞剑也能穿过火海燃刃与冰道碎冰，还能与其他灵塔连成三塔诛仙大阵！',
    requires: (s) => !s.towerSealed && !s.unlockedTowers.includes('sword_monolith'),
    previewDelta: (s) => formatSlotUpgradeDelta(s, 'sword', 1, '解封诛仙剑碑 +2'),
    apply: (ctx) => {
      ctx.unlockTowerKind('sword_monolith');
      ctx.grantTurretCharges(2);
      ctx.levelUpSlot('sword', 1);
    },
  },
  {
    id: 'tri_tower_zhuxian',
    title: '三塔诛仙大阵 · 闭环灼世',
    tag: '大阵质变',
    icon: '🔺',
    rarity: 'mythic',
    archetype: 'tower_array',
    element: 'thunder',
    unique: true,
    description: '强化【三塔诛仙大阵】并获赠 +2 座灵塔：3 座灵塔连通闭环时升起紫金三角阵面，极速灼烧妖潮并重创大妖护盾！',
    synergyHint: '围绕中场呈三角形摆出 3 座灵塔，大阵持续输出 + 光栅导电引印 + 阵塔协击三重爆发！',
    requires: (s) =>
      !s.towerSealed && (s.activeTowerCount >= 1 || s.level >= 3 || s.unlockedTowers.length >= 2),
    previewDelta: (s) => `激活三塔诛仙阵增幅 · 灵塔 +2（当前场上 ${s.activeTowerCount} 座）· 伤害 +12%`,
    apply: (ctx) => {
      ctx.enableTriTowerArray();
      ctx.grantTurretCharges(2);
      ctx.boostGlobalDamage(1.12);
    },
  },
  {
    id: 'deploy_prism_mirror',
    title: '太极分光镜阵 · 三色折射',
    tag: '空间几何新塔',
    icon: '🪞',
    rarity: 'epic',
    archetype: 'tower_array',
    element: 'void',
    unique: true,
    description: '解封第四奇门灵塔【太极分光镜】并赠 +2 次布阵：任何飞剑与雷链掠过镜面，立即折射分裂为冰、火、雷三道炫彩灵束！',
    synergyHint: '摆在飞剑必经之路可让单轮剑气暴涨三倍，并同步铺冰、燃火、感电引爆连环因果！',
    requires: (s) =>
      !s.towerSealed && s.unlockedTowers.length >= 1 && !s.unlockedTowers.includes('prism_mirror'),
    previewDelta: () => '解封【太极分光镜】· 灵塔 +2 · 剑雷折射分裂 ×3',
    apply: (ctx) => {
      ctx.unlockTowerKind('prism_mirror');
      ctx.grantTurretCharges(2);
      ctx.boostReactionDamage(1.15);
    },
  },
  {
    id: 'qiankun_portals',
    title: '乾坤折跃门 · 空间增幅',
    tag: '鸿蒙空间奇术',
    icon: '🌀',
    rarity: 'mythic',
    archetype: 'causal_chain',
    element: 'void',
    unique: true,
    description: '在战场展开双生【乾坤折跃门】！飞剑穿过入口光环后瞬移至妖潮侧翼出射，伤害 +45%、穿透 +2 并获双重五行附魔！',
    synergyHint: '配合【万剑归宗】或【太极分光镜】可织出漫天跨空剑网，大妖破盾与清屏效率倍增！',
    requires: (s) => !s.portalsUnlocked && s.level >= 3,
    previewDelta: () => '展开双生乾坤折跃门 · 穿门飞剑伤害 +45% / 穿透 +2 / 双附魔',
    apply: (ctx) => {
      ctx.enableQiankunPortals?.();
      ctx.boostGlobalDamage(1.1);
      ctx.addUltimateCharge(20);
    },
  },

  // ==================== 5. 大道升华 / 自创神通 (universal) ====================
  {
    id: 'sword_qi_sharpen',
    title: '青云剑意 · 飞剑进阶',
    tag: `核心主剑 · ${roleBadgeForSlot('sword')}`,
    icon: '⚔️',
    rarity: 'rare',
    archetype: 'sword_fire',
    element: 'metal',
    targetSlot: 'sword',
    description: '打磨本命【青云剑诀】升级进阶，立刻追加 +2 把护体飞剑并充能 +15% 太极剑心！',
    synergyHint: '极速冲向 2阶【御剑追踪】与 3阶【大道分歧】（破空巨剑 / 旋风剑轮 / 万剑归宗）质变！',
    previewDelta: (s) => formatSlotUpgradeDelta(s, 'sword', 1, '护体剑 +2 · 剑心 +15%'),
    apply: (ctx) => {
      ctx.levelUpSlot('sword', 1);
      ctx.addOrbitSwords(2);
      ctx.addUltimateCharge(15);
    },
  },
  {
    id: 'custom_spell_ascend',
    title: '悟道升华 · 自创神通进阶',
    tag: '神通质变',
    icon: '✨',
    rarity: 'mythic',
    archetype: 'universal',
    element: 'void',
    targetSlot: 'custom',
    description: 'AI 悟道自创神通立即进阶 +1 重（推进二/三/五重多体与回响质变），再赠 +1 次免费创法与反应伤害 +15%！',
    synergyHint: '自创神通升至三重解锁大道连发，与全流派因果体系深度共振！',
    requires: (s) => s.hasCustomSpell,
    previewDelta: (s) => formatSlotUpgradeDelta(s, 'custom', 1, '免费创法 +1 · 反应 +15%'),
    apply: (ctx) => {
      ctx.levelUpCustomOrRandom(1);
      ctx.grantFreeForge(1);
      ctx.boostReactionDamage(1.15);
    },
  },
  {
    id: 'dao_insight_boost',
    title: '大道共鸣 · 全域+22% + 创法',
    tag: '全流派增幅',
    icon: '☯️',
    rarity: 'rare',
    archetype: 'universal',
    element: 'void',
    description: '所有法术与连环因果伤害 +22%，并赠送 +1 次免费 AI 悟道创法、35% 气血回复与 +20% 剑心蓄能！',
    synergyHint: '百搭核心卡：用免费创法锻造克制当前大妖的神通，瞬间扭转战局！',
    previewDelta: () => '全伤害 +22% · 免费创法 +1 · 回复 35% · 剑心 +20%',
    apply: (ctx) => {
      ctx.boostGlobalDamage(1.22);
      ctx.grantFreeForge(1);
      ctx.healSanctuaryAndHero(35);
      ctx.addUltimateCharge(20);
    },
  },

  // ==================== 6. 化境无极 · 满阶后叠层词条 (Endless Mode Scaling) ====================
  {
    id: 'transcend_cd_haste',
    title: '化境无极 · 太虚瞬息',
    tag: '化境叠层',
    icon: '⏳',
    rarity: 'mythic',
    archetype: 'universal',
    element: 'void',
    description: '突破五阶圆满步入化境！全法术化境层数叠加，基础施法间隔缩减 6% 且全域伤害 +12%！',
    synergyHint: '无尽试炼核心成长词条，可无限叠层让满阶神通持续越战越强！',
    requires: (s) => hasTranscendenceEligibleSlot(s),
    previewDelta: () => '✦ 化境叠层 +1 · 全冷却 -6% · 全伤害 +12%',
    apply: (ctx) => {
      ctx.grantTranscensionAffix?.('cd_haste');
      ctx.boostGlobalDamage(1.12);
    },
  },
  {
    id: 'transcend_extra_count',
    title: '化境无极 · 万法分化',
    tag: '化境叠层',
    icon: '✨',
    rarity: 'mythic',
    archetype: 'universal',
    element: 'metal',
    description: '法相分化再生！化境叠层 +1，所有已圆满核心神通额外多体 +1，并立刻充能 +20% 剑心！',
    synergyHint: '飞剑、雷链、陨火齐发规模随叠层持续攀升，无尽怪海轻松割草！',
    requires: (s) => hasTranscendenceEligibleSlot(s),
    previewDelta: () => '✦ 化境叠层 +1 · 圆满神通多体 +1 · 剑心 +20%',
    apply: (ctx) => {
      ctx.grantTranscensionAffix?.('extra_count');
      ctx.addUltimateCharge(20);
    },
  },
  {
    id: 'transcend_causal_amp',
    title: '化境无极 · 因果极境',
    tag: '化境叠层',
    icon: '⛓️',
    rarity: 'mythic',
    archetype: 'causal_chain',
    element: 'thunder',
    description: '灵脉因果登峰造极！化境叠层 +1，全元素反应与跨法术因果伤害再增 +24%！',
    synergyHint: '冲刺 30/50 连击【因果改写】与【鸿蒙天劫】天道异象的终极倍增器！',
    requires: (s) => hasTranscendenceEligibleSlot(s),
    previewDelta: () => '✦ 化境叠层 +1 · 灵脉因果与反应伤害 +24%',
    apply: (ctx) => {
      ctx.grantTranscensionAffix?.('causal_amp');
      ctx.boostReactionDamage(1.24);
    },
  },
  {
    id: 'transcend_shield_break',
    title: '化境无极 · 破穹斩盾',
    tag: '化境叠层',
    icon: '🗡️',
    rarity: 'mythic',
    archetype: 'sword_fire',
    element: 'fire',
    description: '斩破天地护盾！化境叠层 +1，全法术伤害 +18% 且对大妖护盾破坏力额外 +25%！',
    synergyHint: '专治无尽模式高血厚盾大妖二阶段狂暴，一轮合道爆发直接碎盾！',
    requires: (s) => hasTranscendenceEligibleSlot(s),
    previewDelta: () => '✦ 化境叠层 +1 · 全伤害 +18% · 破盾效率 +25%',
    apply: (ctx) => {
      ctx.grantTranscensionAffix?.('shield_break');
      ctx.boostGlobalDamage(1.18);
    },
  },
];

export function isFusionCard(u: UpgradeSpec): boolean {
  return u.id.startsWith('fusion_card_');
}

function isUnsealCard(u: UpgradeSpec): boolean {
  return Boolean(u.unlocksSlot) || u.id === 'unlock_thunder_tower';
}

function computeUpgradeWeight(u: UpgradeSpec, state: UpgradeBuildState): number {
  let w = u.rarity === 'mythic' ? 1.4 : u.rarity === 'epic' ? 1.22 : 1.0;

  // Strongly elevate unseal cards while core slots are still sealed
  if (isUnsealCard(u)) {
    w += state.unlockedSlots.length <= 2 ? 2.4 : 1.3;
  }

  // Elevate double-edged cursed oaths from Lv3+
  if (u.isCursed && state.level >= 3) {
    w += 1.45;
  }

  // Build archetype momentum
  const pickedArchetypeCounts: Partial<Record<UpgradeArchetype, number>> = {};
  for (const pid of state.pickedUpgradeIds) {
    const found = UPGRADE_POOL.find((item) => item.id === pid);
    if (found) {
      pickedArchetypeCounts[found.archetype] = (pickedArchetypeCounts[found.archetype] ?? 0) + 1;
    }
  }
  const archCount = pickedArchetypeCounts[u.archetype] ?? 0;
  if (archCount > 0) {
    w += Math.min(1.25, archCount * 0.5);
  }

  // Prioritize hitting Lv2 / Lv3 (branch divergence!) / Lv5 qualitative milestones
  if (u.targetSlot && !u.unlocksSlot) {
    const curLv = state.slotLevels[u.targetSlot] ?? 1;
    const nextM = getNextSpellMilestone(u.targetSlot, curLv);
    if (nextM && nextM.level === curLv + 1) {
      w += nextM.level === 3 ? 1.65 : 1.2;
    } else if (curLv >= 5) {
      w *= 0.55;
    }
  }

  // Boss weakness counter boost
  if (state.bossWeakness && u.element === state.bossWeakness) {
    w += 1.45;
  }

  // Custom spell synergy boost
  if (state.hasCustomSpell && (u.id === 'custom_spell_ascend' || u.id === 'domain_echo_mastery')) {
    w += 1.25;
  }

  // Sword-frost cross-synergy resonance boost
  if (
    u.id === 'sword_frost_resonance' &&
    ((state.slotLevels.ice ?? 1) >= 2 || (state.slotLevels.sword ?? 1) >= 2)
  ) {
    w += 1.1;
  }

  // Tower array momentum
  if (!state.towerSealed && state.activeTowerCount >= 2 && u.archetype === 'tower_array') {
    w += u.id === 'tri_tower_zhuxian' ? 1.7 : 0.75;
  }

  // Causal chain momentum
  if (state.causalCount >= 4 && u.archetype === 'causal_chain') {
    w += 0.9;
  }

  const timesPicked = state.pickedUpgradeIds.filter((id) => id === u.id).length;
  if (timesPicked > 0) {
    w *= Math.pow(0.7, timesPicked);
  }

  return Math.max(0.15, w);
}

function pickWeighted(candidates: { spec: UpgradeSpec; weight: number }[]): UpgradeSpec {
  let total = 0;
  for (const c of candidates) total += c.weight;
  let r = Math.random() * total;
  for (const c of candidates) {
    r -= c.weight;
    if (r <= 0) return c.spec;
  }
  return candidates[candidates.length - 1].spec;
}

/**
 * Smart Zero-to-Hero & Risk-Reward Upgrade Roller:
 * - Never offers upgrades for locked spells (`!unlockedSlots.includes(targetSlot)`) or sealed towers (`towerSealed`).
 * - Guarantees 1–2 「🔓 破封习得新神通」 cards during the first 3 level-ups for smooth Zero-to-Hero pacing.
 * - Mixes in high-stakes 「⚠️ 禁忌誓约」 double-edged cards from Lv.3+ so players face real tradeoffs!
 * - Zero dead cards, zero duplicates, clean `excludeIds` reroll support.
 */
export interface RollUpgradesOptions {
  /** Jackpot `rarity_up`: force all offered cards to be Epic/Mythic whenever pool permits. */
  forceHighRarity?: boolean;
  /** Stage Fork `fusionWeightMult`: boosts fusion & core synergy card weights (>1.0). */
  fusionWeightMult?: number;
}

export function rollUpgrades(
  state: UpgradeBuildState,
  count = 3,
  excludeIds: string[] = [],
  opts?: RollUpgradesOptions
): UpgradeSpec[] {
  const unlockedSlots = state.unlockedSlots ?? ['sword'];
  const forceHighRarity = Boolean(opts?.forceHighRarity);
  const fusionWeightMult = Math.max(1.0, opts?.fusionWeightMult ?? 1.0);

  const baseEligible = UPGRADE_POOL.filter((u) => {
    if (u.unique && state.pickedUpgradeIds.includes(u.id)) return false;
    if (state.towerSealed && u.archetype === 'tower_array') return false;
    if (u.unlocksSlot && unlockedSlots.includes(u.unlocksSlot)) return false;
    if (
      u.targetSlot &&
      u.targetSlot !== 'custom' &&
      !u.unlocksSlot &&
      !unlockedSlots.includes(u.targetSlot)
    ) {
      return false;
    }
    if (u.requires && !u.requires(state)) return false;
    return true;
  });

  const excludeSet = new Set(excludeIds);
  const preferredPool = baseEligible.filter((u) => !excludeSet.has(u.id));
  let pool = preferredPool.length >= count ? [...preferredPool] : [...baseEligible];
  if (forceHighRarity) {
    const highPool = pool.filter((u) => !u.isCursed && (u.rarity === 'mythic' || u.rarity === 'epic'));
    if (highPool.length >= count) {
      pool = highPool;
    } else {
      const anyHigh = baseEligible.filter((u) => !u.isCursed && (u.rarity === 'mythic' || u.rarity === 'epic'));
      if (anyHigh.length >= count) pool = anyHigh;
    }
  }

  const picked: UpgradeSpec[] = [];
  const usedIds = new Set<string>();
  const usedArchetypes = new Set<UpgradeArchetype>();

  const takeFrom = (subset: UpgradeSpec[]): boolean => {
    const avail = subset.filter((u) => !usedIds.has(u.id));
    if (avail.length === 0) return false;
    const chosen = pickWeighted(
      avail.map((spec) => {
        const fusionBoost =
          fusionWeightMult > 1 &&
          (isFusionCard(spec) ||
            spec.archetype === 'causal_chain' ||
            spec.archetype === 'sword_fire' ||
            spec.archetype === 'ice_thunder')
            ? fusionWeightMult
            : 1.0;
        const rarityBoost = forceHighRarity && spec.rarity === 'mythic' ? 1.65 : 1.0;
        return {
          spec,
          weight:
            computeUpgradeWeight(spec, state) *
            fusionBoost *
            rarityBoost *
            (usedArchetypes.has(spec.archetype) ? 0.55 : 1.0),
        };
      })
    );
    picked.push(chosen);
    usedIds.add(chosen.id);
    usedArchetypes.add(chosen.archetype);
    return true;
  };

  // 0. Pinned Mythic Dual-Spell Fusion Guarantee: surface 1 ready Ascended Resonance immediately!
  const fusionPool = pool.filter(isFusionCard);
  if (fusionPool.length > 0 && picked.length < count) {
    takeFrom(fusionPool);
  }

  // 1. Early Zero-to-Hero Unseal Guarantee (first 3 level-ups: level <= 4)
  const unsealPool = pool.filter(isUnsealCard);
  if (state.level <= 4 && unsealPool.length > 0) {
    // On the very first breakthrough (only starter sword unlocked), guarantee 2 distinct spell/tower unseal choices!
    const guaranteedUnseals = unlockedSlots.length <= 1 ? Math.min(2, count - 1) : 1;
    for (let i = 0; i < guaranteedUnseals && picked.length < count; i++) {
      if (!takeFrom(unsealPool)) break;
    }
  }

  // 2. High-Stakes Cursed Oath Dilemma (from Lv3+, reserve 1 slot frequently if oaths remain)
  const cursedPool = pool.filter((u) => u.isCursed);
  if (
    state.level >= 3 &&
    cursedPool.length > 0 &&
    picked.length < count &&
    (state.level % 2 === 1 || Math.random() < 0.45)
  ) {
    takeFrom(cursedPool);
  }

  // 3. Ensure at least 1 mythic/epic non-cursed evolutionary card if room remains
  if (picked.length < count && !picked.some((u) => !u.isCursed && (u.rarity === 'mythic' || u.rarity === 'epic'))) {
    takeFrom(pool.filter((u) => !u.isCursed && (u.rarity === 'mythic' || u.rarity === 'epic')));
  }

  // 4. Fill remaining slots with build-weighted variety (at most 1 cursed oath per roll so choices stay fair)
  while (picked.length < count) {
    const hasCursed = picked.some((u) => u.isCursed);
    let remaining = pool.filter((u) => !usedIds.has(u.id) && (!hasCursed || !u.isCursed));
    if (remaining.length === 0) {
      remaining = pool.filter((u) => !usedIds.has(u.id));
    }
    if (remaining.length === 0) break;
    takeFrom(remaining);
  }

  // Light Fisher-Yates shuffle
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }

  return picked;
}
