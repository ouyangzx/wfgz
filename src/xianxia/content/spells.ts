import {
  AnySkillBranchId,
  BranchCapstoneSpec,
  CoreSlotKey,
  SkillBranchId,
  SkillBranchSpec,
  SpellLv4ImprintSpec,
  SpellMilestoneSpec,
  SpellSpec,
} from '../core/types';

/**
 * Zero-to-Hero Starter Spells:
 * - Hero begins as a humble sword cultivator with only 2-blade straight `青云剑诀` (`sword`) unlocked.
 * - `ice`, `lightning`, and `vortex` start sealed (`unlocked: false`) and unlock via early level-ups,
 *   then diverge into irreversible A/B masteries at Lv.3!
 */
export const BUILTIN_SPELLS: Record<string, SpellSpec> = {
  sword: {
    id: 'builtin_sword_fan',
    name: '青云剑诀',
    icon: '⚔️',
    primary: 'metal',
    secondary: 'metal',
    carrier: 'sword_fan',
    trajectory: 'straight', // Humble mortal start -> upgrades into homing / boomerang / Giant Sword or Tempest Blades!
    modifiers: [],
    triggers: [],
    baseCooldown: 1.45,
    baseDamage: 34,
    baseRadius: 1.2,
    baseCount: 2,
    pierce: 1,
    icdGroup: 'standard_3hit',
    gaugeUnits: 0.35,
    roleTag: 'on_field',
  },
  ice: {
    id: 'builtin_ice_dragon',
    name: '沧溟冰龙',
    icon: '🐉',
    primary: 'water',
    secondary: 'water',
    carrier: 'ice_dragon', // Slithers in an S-curve painting a Frost River on the 288-cell field!
    trajectory: 'slither',
    modifiers: ['pierce'],
    triggers: ['on_kill_explode'],
    baseCooldown: 5.8,
    baseDamage: 58,
    baseRadius: 4.2,
    baseCount: 1,
    pierce: 99,
    icdGroup: 'zero_icd',
    gaugeUnits: 1.0,
    roleTag: 'primer',
  },
  lightning: {
    id: 'builtin_thunder_chain',
    name: '九霄雷链',
    icon: '⚡',
    primary: 'thunder',
    secondary: 'thunder',
    carrier: 'chain_nova', // Conducts across Frost Rivers & triggers Overload on Burning fields!
    trajectory: 'straight',
    modifiers: ['split'],
    triggers: ['on_crit_lightning'],
    baseCooldown: 4.8,
    baseDamage: 64,
    baseRadius: 15.0,
    baseCount: 8,
    pierce: 1,
    icdGroup: 'zero_icd',
    gaugeUnits: 1.0,
    roleTag: 'detonator',
  },
  vortex: {
    id: 'builtin_flame_vortex',
    name: '八卦火域',
    icon: '🔥',
    primary: 'fire',
    secondary: 'metal',
    carrier: 'flame_vortex', // Ignites flying swords passing through it + feeds Black Holes + anti-heals Wood Boss!
    trajectory: 'straight',
    modifiers: ['vortex'],
    triggers: ['on_expire_nova'],
    baseCooldown: 7.8,
    baseDamage: 34,
    baseRadius: 5.0,
    baseCount: 1,
    pierce: 99,
    icdGroup: 'standard_3hit',
    gaugeUnits: 1.0,
    roleTag: 'off_field',
  },
};

/**
 * Irreversible Lv.3 Skill Evolution Branches:
 * - `sword` offers 3-way A/B/C sword cultivation paths (破空巨剑 / 旋风剑轮 / 万剑归宗)!
 * - `ice`, `lightning`, `vortex` offer 2-way A/B paths.
 */
export const SKILL_BRANCHES: Record<CoreSlotKey, SkillBranchSpec[]> = {
  sword: [
    {
      id: 'sword_giant',
      slotKey: 'sword',
      side: 'A',
      name: '破空巨剑',
      subtitle: '重剑无锋 · 纵贯破盾',
      icon: '🗡️',
      accent: '#fbbf24',
      pros: '正中必斩 6 米实体金色破空巨剑，超高单体破盾与全图贯穿伤害',
      cons: '副飞剑保持 2 柄，施法冷却 +20%',
      summary: '放弃剑海数量，以惊世巨剑一剑贯阵、专斩大妖与重甲强敌！',
    },
    {
      id: 'sword_tempest',
      slotKey: 'sword',
      side: 'B',
      name: '旋风剑轮',
      subtitle: '回旋分裂 · 万刃清屏',
      icon: '🪃',
      accent: '#38bdf8',
      pros: '飞剑进化为高速回旋剑轮，命中分裂 3 枚追踪子刃且高频穿火/穿冰',
      cons: '单柄飞剑基础伤害 -28%，单体硬破盾略逊于巨剑',
      summary: '以极速回旋剑雨织成天罗地网，极速触发剑过火海与玄冰剑气！',
    },
    {
      id: 'sword_myriad',
      slotKey: 'sword',
      side: 'C',
      name: '万剑归宗',
      subtitle: '凌霄悬剑 · 追踪连杀',
      icon: '✨',
      accent: '#67e8f9',
      pros: '背后凌霄剑环悬空齐发 5–7 柄强追踪仙剑，防溢伤智能分摊锁敌，穿敌急转折返连追并绕斩大妖',
      cons: '单剑基础伤害 -22% 且击退力 -40%，不附带巨剑霸体震击',
      summary: '浮空成阵、弧线强追踪、穿敌折返连杀！满阶每三轮更唤 14 柄双环诛仙剑海！',
    },
  ],
  ice: [
    {
      id: 'ice_twin',
      slotKey: 'ice',
      side: 'A',
      name: '双龙冰原',
      subtitle: '双生夹击 · 全图冻土',
      icon: '🐉',
      accent: '#38bdf8',
      pros: '同时召唤 2 条反相位沧溟冰龙，铺出超宽持久冰霜长河助力全图导电',
      cons: '单条冰龙直伤 -22%，施法冷却 +15%',
      summary: '铺场流终极形态：双龙封锁全场，为九霄雷链与玄冰剑气提供无尽冰原！',
    },
    {
      id: 'ice_meteor',
      slotKey: 'ice',
      side: 'B',
      name: '玄冰陨笋',
      subtitle: '极速穿刺 · 碎冰处决',
      icon: '🧊',
      accent: '#a5f3fc',
      pros: '冰龙疾驰穿透沿途爆发巨型玄冰笋，对冻结目标触发 2.2× 碎冰处决',
      cons: '冰霜道覆盖宽度与存续减半，全图导电铺场能力降低',
      summary: '舍弃大面积铺冰，化作极寒破盾长矛专杀火焰大妖与精英妖将！',
    },
  ],
  lightning: [
    {
      id: 'thunder_pillar',
      slotKey: 'lightning',
      side: 'A',
      name: '九霄天雷柱',
      subtitle: '三连天劫 · 锁定大妖',
      icon: '🌩️',
      accent: '#c084fc',
      pros: '精准锁定大妖与精英妖将连降 3 道九霄天雷柱，超高点爆雷火天劫',
      cons: '常规连锁跳跃目标数 -40%，分散清杂范围收缩',
      summary: '天劫狙杀流：将散射雷链聚束为三连毁灭天柱，秒破重甲与二阶段狂暴！',
    },
    {
      id: 'thunder_grid',
      slotKey: 'lightning',
      side: 'B',
      name: '全图超导电',
      subtitle: '裂空分叉 · 冰面暴走',
      icon: '⚡',
      accent: '#67e8f9',
      pros: '跳跃目标与分叉电弧翻倍，击中冰域瞬间全图传导极寒超导（易伤 +35%）',
      cons: '单点直击爆发 -20%，更依赖冰道/灵塔光栅协同',
      summary: '全屏电弧收割流：配合冰龙或寒冰坛，一记紫雷让整片青石广场化作雷海！',
    },
  ],
  vortex: [
    {
      id: 'vortex_furnace',
      slotKey: 'vortex',
      side: 'A',
      name: '太古炎炉',
      subtitle: '定点巨吸 · 熔岩陨爆',
      icon: '🌋',
      accent: '#f97316',
      pros: '召唤超大半径定点太古八卦炎炉强力聚怪，消散必砸落 3 枚熔岩火陨',
      cons: '炎炉原地定阵不再前推，施法冷却 +22%',
      summary: '聚怪核爆流：把整片妖潮吸成一团再砸下熔岩陨石，绝配虚空黑洞吞火！',
    },
    {
      id: 'vortex_twin',
      slotKey: 'vortex',
      side: 'B',
      name: '双旋尸爆',
      subtitle: '双焰席卷 · 业火连爆',
      icon: '🔥',
      accent: '#fb923c',
      pros: '同时席卷 2 道疾行烈焰龙卷并自带【连环尸爆】，极易点燃整扇万剑诀',
      cons: '单旋牵引半径 -25%，单旋持续时间略短',
      summary: '双火横推流：满场铺开灼烧火海与连环尸爆，让飞剑与雷链火力全开！',
    },
  ],
};

const BRANCH_LOOKUP = new Map<AnySkillBranchId, SkillBranchSpec>();
for (const list of Object.values(SKILL_BRANCHES)) {
  for (const b of list) {
    BRANCH_LOOKUP.set(b.id, b);
  }
}

export function getBranchSpec(id: AnySkillBranchId | undefined): SkillBranchSpec | null {
  if (!id) return null;
  return BRANCH_LOOKUP.get(id) ?? null;
}

/**
 * Lv.4 因果铸印：彻底消除空心级，为 5 大槽位赋予专属跨系统因果连接器！
 */
export const SPELL_LV4_IMPRINTS: Record<CoreSlotKey | 'custom', SpellLv4ImprintSpec> = {
  sword: {
    id: 'sword_cd_refund',
    slotKey: 'sword',
    title: '剑势蓄锋',
    icon: '⚔️',
    desc: '飞剑命中带元素状态妖魔时，为全队叠 1 层【剑势】（下次释法增伤 +4%，上限 6 层）并强化破盾穿透 +25%',
  },
  ice: {
    id: 'ice_tower_haste',
    slotKey: 'ice',
    title: '寒脉聚塔',
    icon: '❄️',
    desc: '冰域范围内的友方灵塔攻速 +22%，飞剑穿过冰霜道额外增伤 +20%',
  },
  lightning: {
    id: 'lightning_tower_volley',
    slotKey: 'lightning',
    title: '引雷共鸣',
    icon: '⚡',
    desc: '九霄雷链触发元素反应时，驱动最近一座灵塔额外齐射一轮（2.5 秒调息）',
  },
  vortex: {
    id: 'vortex_fire_pill',
    slotKey: 'vortex',
    title: '真火炼丹',
    icon: '🔥',
    desc: '火域每灼烧 5 只妖魔恢复 3% 护山阵气血，并自动点亮护体炎剑',
  },
  custom: {
    id: 'custom_field_paint',
    slotKey: 'custom',
    title: '双脉同涂',
    icon: '✨',
    desc: '自创神通的副元素同步涂抹 288 格灵脉场，并可触发全部基础因果联动',
  },
};

/**
 * Lv.5 分支分化圆满法相：每个 Lv.3 互斥分支在满级时走向截然不同的终极形态！
 */
export const BRANCH_LV5_CAPSTONES: Record<SkillBranchId, BranchCapstoneSpec> = {
  sword_giant: {
    branchId: 'sword_giant',
    title: '天剑斩仙',
    icon: '🗡️',
    desc: '破空巨剑升华为天剑真形，每第 3 轮额外唤落镇地天剑震荡波重创大妖护盾',
  },
  sword_tempest: {
    branchId: 'sword_tempest',
    title: '天罗剑狱',
    icon: '🪃',
    desc: '旋风剑轮圆满蓄势，每第 3 轮触发 360° 十剑环形剑幕齐发清屏',
  },
  sword_myriad: {
    branchId: 'sword_myriad',
    title: '万剑归宗 · 诛仙剑海',
    icon: '✨',
    desc: '每第 3 轮背后升起 14 柄金青双环仙剑蓄势齐射，追踪穿火或穿冰额外化出 1 道追踪剑影分身',
  },
  ice_twin: {
    branchId: 'ice_twin',
    title: '沧溟冰海',
    icon: '🐉',
    desc: '双龙冰原大幅扩容，每第 2 轮消散时向四周齐炸 10 道追踪冰棱并补满全图冰域',
  },
  ice_meteor: {
    branchId: 'ice_meteor',
    title: '绝对零度',
    icon: '🧊',
    desc: '玄冰陨笋极速穿刺，每第 2 轮触发全域碎冰处决（低于 18% 气血小妖即死）',
  },
  thunder_pillar: {
    branchId: 'thunder_pillar',
    title: '太虚紫霄劫',
    icon: '🌩️',
    desc: '每第 2 轮九霄天雷柱跃升至 4 道，并附带无视大妖 50% 护盾减伤的渡劫真伤',
  },
  thunder_grid: {
    branchId: 'thunder_grid',
    title: '雷域永动',
    icon: '⚡',
    desc: '全图超导电弧跳跃再跃迁，每第 2 轮引爆全域紫霄震荡环形成高压电网',
  },
  vortex_furnace: {
    branchId: 'vortex_furnace',
    title: '红莲业火阵',
    icon: '🌋',
    desc: '太古炎炉每第 2 轮消散陨火增至 4 枚，并将阵内灼烧一次性折算为 250% 业火真伤',
  },
  vortex_twin: {
    branchId: 'vortex_twin',
    title: '焚天火海',
    icon: '🔥',
    desc: '双旋龙卷每第 2 轮消散炸出 3 枚流星火陨并铺开持续 5 秒的全域焚世火海',
  },
};

export function getLv4Imprint(slotKey: string): SpellLv4ImprintSpec | null {
  return (SPELL_LV4_IMPRINTS as Record<string, SpellLv4ImprintSpec | undefined>)[slotKey] ?? null;
}

export function getBranchLv5Capstone(branchId: AnySkillBranchId | undefined): BranchCapstoneSpec | null {
  if (!branchId) return null;
  return (BRANCH_LV5_CAPSTONES as Record<string, BranchCapstoneSpec | undefined>)[branchId] ?? null;
}

export interface TranscensionScaling {
  extraLevels: number;
  damageMult: number;
  cooldownMult: number;
  extraCount: number;
  shieldBreakMult: number;
}

/**
 * Lv6+ 化境无极缩放：保证无尽试炼与满级后每层化境皆有可感知正向成长。
 */
export function computeTranscensionStats(level: number, ascendStacks = 0): TranscensionScaling {
  const extraLevels = Math.max(0, level - 5) + Math.max(0, ascendStacks);
  if (extraLevels <= 0) {
    return {
      extraLevels: 0,
      damageMult: 1,
      cooldownMult: 1,
      extraCount: 0,
      shieldBreakMult: 1,
    };
  }
  const hasteBonus = Math.min(0.24, extraLevels * 0.04);
  return {
    extraLevels,
    damageMult: 1 + extraLevels * 0.1,
    cooldownMult: Number((1 / (1 + hasteBonus)).toFixed(4)),
    extraCount: Math.min(4, Math.floor((extraLevels + 1) / 2)),
    shieldBreakMult: 1 + extraLevels * 0.15,
  };
}

export function isTranscendedLevel(level: number, ascendStacks = 0): boolean {
  return level >= 6 || ascendStacks > 0;
}

/**
 * Qualitative Lv2 / Lv3 / Lv4 / Lv5 Skill Evolution Milestones for every spell slot.
 */
export const SPELL_MILESTONES: Record<string, SpellMilestoneSpec[]> = {
  sword: [
    { level: 2, title: '御剑追踪', desc: '飞剑增至 3 柄、解锁自动锁敌追踪与穿透强化' },
    { level: 3, title: '大道分歧', desc: '三选一：【破空巨剑】贯场破盾 / 【旋风剑轮】回旋分裂 / 【万剑归宗】悬剑强追踪连杀' },
    { level: 4, title: '因果铸印·剑势蓄锋', desc: SPELL_LV4_IMPRINTS.sword.desc },
    { level: 5, title: '天剑 / 天罗 / 诛仙剑海', desc: '按分支每 3 轮圆满爆发：【天剑斩仙】/【天罗剑狱】/【万剑归宗 · 诛仙剑海】' },
  ],
  ice: [
    { level: 2, title: '极寒长河', desc: '冰霜道更宽更持久，轻松覆盖 288 格灵脉场域' },
    { level: 3, title: '大道分歧', desc: '互斥二选一：【双龙冰原】铺场导电 或【玄冰陨笋】极速处决' },
    { level: 4, title: '因果铸印·寒脉聚塔', desc: SPELL_LV4_IMPRINTS.ice.desc },
    { level: 5, title: '沧溟冰海 / 绝对零度', desc: '按分支圆满：【沧溟冰海】12 追踪冰棱 或【绝对零度】残血即死处决' },
  ],
  lightning: [
    { level: 2, title: '裂空分叉', desc: '连锁跳跃次数与分叉支雷弧翻倍轰击妖群' },
    { level: 3, title: '大道分歧', desc: '互斥二选一：【九霄天雷柱】锁大妖 或【全图超导电】暴走电网' },
    { level: 4, title: '因果铸印·引雷共鸣', desc: SPELL_LV4_IMPRINTS.lightning.desc },
    { level: 5, title: '紫霄劫 / 雷域永动', desc: '按分支圆满：【太虚紫霄劫】破盾真伤 或【雷域永动】全图高压电网' },
  ],
  vortex: [
    { level: 2, title: '烈焰牵引', desc: '龙卷吸聚牵引与浮空卷怪半径显著扩大' },
    { level: 3, title: '大道分歧', desc: '互斥二选一：【太古炎炉】巨吸陨爆 或【双旋尸爆】双焰推线' },
    { level: 4, title: '因果铸印·真火炼丹', desc: SPELL_LV4_IMPRINTS.vortex.desc },
    { level: 5, title: '红莲业火 / 焚天火海', desc: '按分支圆满：【红莲业火阵】灼烧折算爆伤 或【焚天火海】双旋陨火' },
  ],
  custom: [
    { level: 2, title: '神通初成', desc: '本命秘传神通多体数量、范围与基础威力大幅跃升' },
    { level: 3, title: '大道分歧 · 连发', desc: '秘传绝学开启专属二选一分道演化，并触发施法回响连发' },
    { level: 4, title: '因果铸印·双脉同涂', desc: SPELL_LV4_IMPRINTS.custom.desc },
    { level: 5, title: '鸿蒙极境', desc: '法相圆满，全域多体暴走并强力倍增因果连击' },
  ],
};

export function getNextSpellMilestone(
  slotKey: string,
  level: number,
  branch?: AnySkillBranchId
): SpellMilestoneSpec | null {
  const list = SPELL_MILESTONES[slotKey];
  if (!list) return null;
  for (const m of list) {
    if (m.level > level) {
      if (m.level === 5 && branch) {
        const cap = getBranchLv5Capstone(branch);
        if (cap) {
          return { level: 5, title: cap.title, desc: cap.desc };
        }
      }
      return m;
    }
  }
  return null;
}

export function getSpellEvolvedTier(level: number): number {
  if (level >= 5) return 3;
  if (level >= 3) return 2;
  if (level >= 2) return 1;
  return 0;
}

export function formatNextMilestone(
  slotKey: string,
  level: number,
  branch?: AnySkillBranchId
): string | undefined {
  const next = getNextSpellMilestone(slotKey, level, branch);
  if (!next) {
    return level >= 5 ? `化境无极（第 ${Math.max(1, level - 4)} 重）：每重急速 +4% · 伤害 +10%` : undefined;
  }
  return `第${next.level}阶「${next.title}」：${next.desc}`;
}
