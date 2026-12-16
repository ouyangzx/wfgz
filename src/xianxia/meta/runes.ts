import { analytics } from '../../platform/analytics';
import { platform } from '../../platform/minigame';

export type RuneSlotId = 'sword' | 'robe' | 'jade' | 'array' | 'boots' | 'crown';

export type RuneTier = 'blue' | 'purple' | 'orange' | 'red' | 'supreme';

export type RuneAffixId =
  | 'gate_shield_blocks'
  | 'causal_instakill_chance'
  | 'cooldown_reduction'
  | 'starting_ult_charge'
  | 'xp_pickup_bonus'
  | 'start_with_lightning'
  | 'stone_gain_bonus'
  | 'crit_percent_hp'
  | 'frost_percent_hp'
  | 'boss_shield_shred'
  | 'counter_amp'
  | 'reaction_cdr';

export interface RuneSlotSpec {
  id: RuneSlotId;
  name: string;
  shortName: string;
  icon: string;
  themeDesc: string;
  affixPool: readonly RuneAffixId[];
}

export interface RuneTierSpec {
  id: RuneTier;
  rankIndex: number;
  label: string;
  shortLabel: string;
  color: string;
  bgTint: string;
  powerWeight: number;
  reforgeDewCost: number;
}

export interface RuneAffixSpec {
  id: RuneAffixId;
  name: string;
  shortTag: string;
  icon: string;
  accent: string;
  /** Value per tier index [blue, purple, orange, red, supreme] */
  tierValues: readonly [number, number, number, number, number];
  descTemplate: string;
  formatValue: (value: number) => string;
}

export interface RuneItem {
  id: string;
  slot: RuneSlotId;
  tier: RuneTier;
  affix: RuneAffixId;
  value: number;
  equipped: boolean;
  createdAt: number;
}

export interface RuneCombatBonuses {
  gateShieldBlocks: number;
  causalInstakillChance: number;
  cooldownReduction: number;
  startingUltCharge: number;
  xpPickupBonus: number;
  startWithLightning: boolean;
  stoneGainBonus: number;
  /** 因果暴百：暴击附带目标最大生命百分比真伤（对 Boss 单次封顶 6× 攻击力） */
  critPercentHp: number;
  /** 玄冰蚀骨：冻结目标每秒损失最大生命百分比（对 Boss 每秒封顶 4× 攻击力） */
  frostPercentHp: number;
  /** 破罡真意：对大妖与精英护盾额外削盾加成 */
  bossShieldShred: number;
  /** 五行洞玄：属性克制增伤额外提升 */
  counterAmp: number;
  /** 因果回流：触发元素反应缩减全神通调息秒数 */
  reactionCdrSec: number;
  equippedCount: number;
  powerScore: number;
}

export interface RuneMergeGroup {
  slot: RuneSlotId;
  tier: RuneTier;
  nextTier: RuneTier;
  count: number;
  mergeableCount: number;
  runeIds: string[];
}

export interface RuneChestOddsEntry {
  tier: RuneTier;
  label: string;
  weight: number;
  pctLabel: string;
}

export interface RuneStateSnapshot {
  runes: RuneItem[];
  runeShards: number;
  reforgeDew: number;
  freeChestsLeft: number;
  freeChestsMax: number;
  adChestsLeft: number;
  adChestsMax: number;
  pityToPurple: number;
  pityToOrange: number;
  bonuses: RuneCombatBonuses;
}

export interface RuneActionResult {
  ok: boolean;
  reason?: 'not_found' | 'slot_full' | 'already_equipped' | 'not_equipped';
  rune?: RuneItem;
}

export interface RuneMergeResult {
  ok: boolean;
  reason?: 'max_tier' | 'insufficient_runes';
  consumedIds: string[];
  createdRune?: RuneItem;
}

export interface RuneReforgeResult {
  ok: boolean;
  reason?: 'not_found' | 'insufficient_dew';
  dewSpent: number;
  remainingDew: number;
  previousAffix?: RuneAffixId;
  previousValue?: number;
  rune?: RuneItem;
}

export interface RuneChestResult {
  ok: boolean;
  reason?: 'daily_limit' | 'insufficient_shards';
  source: 'free' | 'ad' | 'shard_craft';
  rune?: RuneItem;
  bonusDew: number;
  remainingShards: number;
}

const RUNE_STORAGE_KEY = 'wanfa_runes_v1';

export const MAX_SOCKETS_PER_SLOT = 5;
export const SHARDS_PER_CRAFT = 10;
export const DAILY_FREE_CHEST_LIMIT = 1;
export const DAILY_AD_CHEST_LIMIT = 2;
export const MERGE_REQUIREMENT = 5;

export const RUNE_TIER_ORDER: readonly RuneTier[] = ['blue', 'purple', 'orange', 'red', 'supreme'];

export const RUNE_TIERS: Record<RuneTier, RuneTierSpec> = {
  blue: {
    id: 'blue',
    rankIndex: 0,
    label: '玄阶蓝纹',
    shortLabel: '玄阶',
    color: '#38bdf8',
    bgTint: 'rgba(56, 189, 248, 0.16)',
    powerWeight: 60,
    reforgeDewCost: 1,
  },
  purple: {
    id: 'purple',
    rankIndex: 1,
    label: '地阶紫纹',
    shortLabel: '地阶',
    color: '#c084fc',
    bgTint: 'rgba(192, 132, 252, 0.18)',
    powerWeight: 135,
    reforgeDewCost: 1,
  },
  orange: {
    id: 'orange',
    rankIndex: 2,
    label: '天阶橙纹',
    shortLabel: '天阶',
    color: '#fb923c',
    bgTint: 'rgba(251, 146, 60, 0.20)',
    powerWeight: 280,
    reforgeDewCost: 2,
  },
  red: {
    id: 'red',
    rankIndex: 3,
    label: '鸿蒙红纹',
    shortLabel: '鸿蒙',
    color: '#f87171',
    bgTint: 'rgba(248, 113, 113, 0.22)',
    powerWeight: 540,
    reforgeDewCost: 3,
  },
  supreme: {
    id: 'supreme',
    rankIndex: 4,
    label: '至尊仙纹',
    shortLabel: '至尊',
    color: '#fde047',
    bgTint: 'rgba(253, 224, 71, 0.24)',
    powerWeight: 980,
    reforgeDewCost: 5,
  },
};

export const RUNE_SLOTS: readonly RuneSlotSpec[] = [
  {
    id: 'sword',
    name: '本命飞剑',
    shortName: '飞剑',
    icon: '⚔️',
    themeDesc: '主掌天道斩杀、因果暴百与破罡真意',
    affixPool: ['causal_instakill_chance', 'crit_percent_hp', 'boss_shield_shred', 'cooldown_reduction'],
  },
  {
    id: 'robe',
    name: '九霄道袍',
    shortName: '道袍',
    icon: '👘',
    themeDesc: '主掌护山玄盾、玄冰蚀骨与灵石聚财',
    affixPool: ['gate_shield_blocks', 'frost_percent_hp', 'stone_gain_bonus'],
  },
  {
    id: 'jade',
    name: '太极玉佩',
    shortName: '玉佩',
    icon: '🧿',
    themeDesc: '主掌开局太极真元、因果暴百与五行洞玄',
    affixPool: ['starting_ult_charge', 'crit_percent_hp', 'counter_amp', 'stone_gain_bonus'],
  },
  {
    id: 'array',
    name: '八卦阵盘',
    shortName: '阵盘',
    icon: '🧭',
    themeDesc: '主掌先手天雷、因果回流与法阵调息',
    affixPool: ['start_with_lightning', 'reaction_cdr', 'cooldown_reduction', 'boss_shield_shred'],
  },
  {
    id: 'boots',
    name: '御风灵履',
    shortName: '灵履',
    icon: '🥾',
    themeDesc: '主掌灵气鲸吞、玄冰蚀骨与聚宝灵瞳',
    affixPool: ['xp_pickup_bonus', 'frost_percent_hp', 'stone_gain_bonus'],
  },
  {
    id: 'crown',
    name: '紫府道冠',
    shortName: '道冠',
    icon: '👑',
    themeDesc: '主掌缩地调息、五行洞玄与因果回流',
    affixPool: ['cooldown_reduction', 'counter_amp', 'reaction_cdr', 'causal_instakill_chance'],
  },
];

export const RUNE_SLOT_MAP: Record<RuneSlotId, RuneSlotSpec> = {
  sword: RUNE_SLOTS[0],
  robe: RUNE_SLOTS[1],
  jade: RUNE_SLOTS[2],
  array: RUNE_SLOTS[3],
  boots: RUNE_SLOTS[4],
  crown: RUNE_SLOTS[5],
};

export const RUNE_AFFIX_SPECS: Record<RuneAffixId, RuneAffixSpec> = {
  gate_shield_blocks: {
    id: 'gate_shield_blocks',
    name: '护山玄盾',
    shortTag: '免疫抵挡',
    icon: '🛡️',
    accent: '#34d399',
    tierValues: [1, 2, 3, 4, 5],
    descTemplate: '每局护山大阵前 {val} 次受袭完全免疫并震退妖潮',
    formatValue: (v) => `${Math.round(v)} 次`,
  },
  causal_instakill_chance: {
    id: 'causal_instakill_chance',
    name: '天道斩杀',
    shortTag: '因果瞬灭',
    icon: '☠️',
    accent: '#f472b6',
    tierValues: [0.008, 0.014, 0.022, 0.03, 0.04],
    descTemplate: '触发五行因果反应时有 {val} 概率直接斩灭普通妖魔',
    formatValue: (v) => `${(v * 100).toFixed(1)}%`,
  },
  cooldown_reduction: {
    id: 'cooldown_reduction',
    name: '缩地成寸',
    shortTag: '调息缩减',
    icon: '⏳',
    accent: '#a78bfa',
    tierValues: [0.025, 0.045, 0.07, 0.095, 0.12],
    descTemplate: '全部神通基础调息时间缩短 {val}',
    formatValue: (v) => `${(v * 100).toFixed(1)}%`,
  },
  starting_ult_charge: {
    id: 'starting_ult_charge',
    name: '太极初满',
    shortTag: '开局真元',
    icon: '☯️',
    accent: '#fde047',
    tierValues: [12, 20, 30, 40, 50],
    descTemplate: '进入战场初始自带 {val} 太极剑心真元',
    formatValue: (v) => `${Math.round(v)}%`,
  },
  xp_pickup_bonus: {
    id: 'xp_pickup_bonus',
    name: '灵气鲸吞',
    shortTag: '广域吸灵',
    icon: '🌀',
    accent: '#38bdf8',
    tierValues: [0.22, 0.42, 0.68, 0.95, 1.25],
    descTemplate: '战场灵气修为晶石吸取范围提升 {val}',
    formatValue: (v) => `+${Math.round(v * 100)}%`,
  },
  start_with_lightning: {
    id: 'start_with_lightning',
    name: '先手天雷',
    shortTag: '开局雷链',
    icon: '⚡',
    accent: '#60a5fa',
    tierValues: [1, 1, 1, 1, 1],
    descTemplate: '开局直接解封「九霄雷链」神通，纵横妖海无空白期',
    formatValue: () => '开局解封',
  },
  stone_gain_bonus: {
    id: 'stone_gain_bonus',
    name: '聚宝灵瞳',
    shortTag: '灵石增幅',
    icon: '💎',
    accent: '#fbbf24',
    tierValues: [0.04, 0.07, 0.11, 0.15, 0.2],
    descTemplate: '战局结算获取宗门灵石额外提升 {val}',
    formatValue: (v) => `+${Math.round(v * 100)}%`,
  },
  crit_percent_hp: {
    id: 'crit_percent_hp',
    name: '因果暴百',
    shortTag: '暴击真伤',
    icon: '💢',
    accent: '#fb7185',
    tierValues: [0.005, 0.008, 0.011, 0.014, 0.018],
    descTemplate: '会心暴击附带目标 {val} 最大生命真伤（对大妖单次封顶 6× 攻击底盘）',
    formatValue: (v) => `${(v * 100).toFixed(1)}%`,
  },
  frost_percent_hp: {
    id: 'frost_percent_hp',
    name: '玄冰蚀骨',
    shortTag: '冻结蚀血',
    icon: '🧊',
    accent: '#22d3ee',
    tierValues: [0.006, 0.01, 0.014, 0.018, 0.022],
    descTemplate: '冻结状态妖魔每秒蚀损 {val} 最大生命真伤（对大妖封顶 4× 攻击/秒）',
    formatValue: (v) => `${(v * 100).toFixed(1)}%/秒`,
  },
  boss_shield_shred: {
    id: 'boss_shield_shred',
    name: '破罡真意',
    shortTag: '高额破盾',
    icon: '🔨',
    accent: '#f59e0b',
    tierValues: [0.08, 0.12, 0.17, 0.22, 0.28],
    descTemplate: '对守关大妖与高阶精英护膜削盾效率提升 {val}',
    formatValue: (v) => `+${Math.round(v * 100)}%`,
  },
  counter_amp: {
    id: 'counter_amp',
    name: '五行洞玄',
    shortTag: '克制增幅',
    icon: '☯️',
    accent: '#10b981',
    tierValues: [0.04, 0.07, 0.11, 0.16, 0.22],
    descTemplate: '触发五行属性克制时额外增伤 {val}',
    formatValue: (v) => `+${Math.round(v * 100)}%`,
  },
  reaction_cdr: {
    id: 'reaction_cdr',
    name: '因果回流',
    shortTag: '反应减息',
    icon: '🌀',
    accent: '#818cf8',
    tierValues: [0.02, 0.028, 0.036, 0.044, 0.052],
    descTemplate: '触发元素因果反应时返还全部神通 {val} 调息（0.85秒内置冷却，受单循环上限约束）',
    formatValue: (v) => `${(v * 100).toFixed(1)}%`,
  },
};

/** Disclosed probability table for compliance (DOC-03 §3) */
export const RUNE_CHEST_ODDS: readonly RuneChestOddsEntry[] = [
  { tier: 'blue', label: '玄阶蓝纹', weight: 62, pctLabel: '62.0%' },
  { tier: 'purple', label: '地阶紫纹', weight: 28, pctLabel: '28.0%' },
  { tier: 'orange', label: '天阶橙纹', weight: 8, pctLabel: '8.0%' },
  { tier: 'red', label: '鸿蒙红纹', weight: 1.8, pctLabel: '1.8%' },
  { tier: 'supreme', label: '至尊仙纹', weight: 0.2, pctLabel: '0.2%' },
];

export function formatRuneAffixText(affix: RuneAffixId, value: number): string {
  const spec = RUNE_AFFIX_SPECS[affix];
  return spec.descTemplate.replace('{val}', spec.formatValue(value));
}

export function getNextRuneTier(tier: RuneTier): RuneTier | null {
  const idx = RUNE_TIER_ORDER.indexOf(tier);
  if (idx < 0 || idx >= RUNE_TIER_ORDER.length - 1) return null;
  return RUNE_TIER_ORDER[idx + 1];
}

interface RunePersistData {
  runes: RuneItem[];
  runeShards: number;
  reforgeDew: number;
  dailyDate: string;
  freeChestsUsed: number;
  adChestsUsed: number;
  pityCounter: number;
  orangePityCounter: number;
  nextIdSeq: number;
}

function getLocalDateKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function nonNegInt(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

function isValidSlot(v: unknown): v is RuneSlotId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(RUNE_SLOT_MAP, v);
}

function isValidTier(v: unknown): v is RuneTier {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(RUNE_TIERS, v);
}

function isValidAffix(v: unknown): v is RuneAffixId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(RUNE_AFFIX_SPECS, v);
}

function rollAffixValue(affix: RuneAffixId, tier: RuneTier): number {
  const spec = RUNE_AFFIX_SPECS[affix];
  const base = spec.tierValues[RUNE_TIERS[tier].rankIndex];
  if (affix === 'gate_shield_blocks' || affix === 'start_with_lightning') {
    return base;
  }
  if (affix === 'starting_ult_charge') {
    const jitter = Math.round((Math.random() - 0.5) * 4);
    return Math.max(8, base + jitter);
  }
  const factor = 0.92 + Math.random() * 0.16;
  return Number((base * factor).toFixed(4));
}

function pickRandomSlot(): RuneSlotId {
  const idx = Math.floor(Math.random() * RUNE_SLOTS.length);
  return RUNE_SLOTS[idx].id;
}

function pickAffixForSlot(slot: RuneSlotId, excludeAffix?: RuneAffixId): RuneAffixId {
  const pool = RUNE_SLOT_MAP[slot].affixPool;
  if (excludeAffix && pool.length > 1) {
    const filtered = pool.filter((a) => a !== excludeAffix);
    if (filtered.length > 0) {
      return filtered[Math.floor(Math.random() * filtered.length)];
    }
  }
  // Slightly favor the slot's signature primary affix (index 0)
  if (pool.length > 1 && Math.random() < 0.65) {
    return pool[0];
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

function rollTierWithPity(pityPurple: number, pityOrange: number): RuneTier {
  if (pityOrange >= 29) return 'orange';
  if (pityPurple >= 9) {
    return Math.random() < 0.18 ? 'orange' : 'purple';
  }
  const roll = Math.random() * 100;
  let acc = 0;
  for (let i = 0; i < RUNE_CHEST_ODDS.length; i++) {
    acc += RUNE_CHEST_ODDS[i].weight;
    if (roll <= acc) return RUNE_CHEST_ODDS[i].tier;
  }
  return 'blue';
}

function createStarterState(nowMs = Date.now()): RunePersistData {
  return {
    runes: [
      {
        id: 'rune_starter_1',
        slot: 'robe',
        tier: 'blue',
        affix: 'gate_shield_blocks',
        value: 1,
        equipped: true,
        createdAt: nowMs,
      },
      {
        id: 'rune_starter_2',
        slot: 'boots',
        tier: 'blue',
        affix: 'xp_pickup_bonus',
        value: 0.25,
        equipped: true,
        createdAt: nowMs,
      },
    ],
    runeShards: 15,
    reforgeDew: 3,
    dailyDate: getLocalDateKey(nowMs),
    freeChestsUsed: 0,
    adChestsUsed: 0,
    pityCounter: 0,
    orangePityCounter: 0,
    nextIdSeq: 3,
  };
}

class RuneWorkshopStore {
  private state: RunePersistData;
  private cachedBonuses: RuneCombatBonuses = {
    gateShieldBlocks: 0,
    causalInstakillChance: 0,
    cooldownReduction: 0,
    startingUltCharge: 0,
    xpPickupBonus: 0,
    startWithLightning: false,
    stoneGainBonus: 0,
    critPercentHp: 0,
    frostPercentHp: 0,
    bossShieldShred: 0,
    counterAmp: 0,
    reactionCdrSec: 0,
    equippedCount: 0,
    powerScore: 0,
  };

  constructor() {
    this.state = this.load();
    this.recomputeBonusesCache();
  }

  private load(): RunePersistData {
    const raw = platform.getStorage<Partial<RunePersistData> | null>(RUNE_STORAGE_KEY, null);
    if (!raw || typeof raw !== 'object') {
      const fresh = createStarterState();
      platform.setStorage(RUNE_STORAGE_KEY, fresh);
      return fresh;
    }

    const runes: RuneItem[] = [];
    const slotEquippedCounts: Record<RuneSlotId, number> = {
      sword: 0,
      robe: 0,
      jade: 0,
      array: 0,
      boots: 0,
      crown: 0,
    };

    if (Array.isArray(raw.runes)) {
      for (const item of raw.runes) {
        if (!item || typeof item !== 'object') continue;
        if (typeof item.id !== 'string' || !isValidSlot(item.slot) || !isValidTier(item.tier) || !isValidAffix(item.affix)) {
          continue;
        }
        const val =
          typeof item.value === 'number' && Number.isFinite(item.value) && item.value > 0
            ? item.value
            : RUNE_AFFIX_SPECS[item.affix].tierValues[RUNE_TIERS[item.tier].rankIndex];
        let equipped = Boolean(item.equipped);
        if (equipped) {
          if (slotEquippedCounts[item.slot] < MAX_SOCKETS_PER_SLOT) {
            slotEquippedCounts[item.slot] += 1;
          } else {
            equipped = false;
          }
        }
        runes.push({
          id: item.id,
          slot: item.slot,
          tier: item.tier,
          affix: item.affix,
          value: val,
          equipped,
          createdAt: nonNegInt(item.createdAt, Date.now()),
        });
      }
    }

    const today = getLocalDateKey();
    const isSameDay = raw.dailyDate === today;

    return {
      runes,
      runeShards: nonNegInt(raw.runeShards, 15),
      reforgeDew: nonNegInt(raw.reforgeDew, 3),
      dailyDate: today,
      freeChestsUsed: isSameDay ? nonNegInt(raw.freeChestsUsed, 0) : 0,
      adChestsUsed: isSameDay ? nonNegInt(raw.adChestsUsed, 0) : 0,
      pityCounter: nonNegInt(raw.pityCounter, 0),
      orangePityCounter: nonNegInt(raw.orangePityCounter, 0),
      nextIdSeq: Math.max(runes.length + 1, nonNegInt(raw.nextIdSeq, runes.length + 1)),
    };
  }

  private ensureToday(nowMs = Date.now()): void {
    const today = getLocalDateKey(nowMs);
    if (this.state.dailyDate !== today) {
      this.state.dailyDate = today;
      this.state.freeChestsUsed = 0;
      this.state.adChestsUsed = 0;
      this.save();
    }
  }

  private save(): void {
    platform.setStorage(RUNE_STORAGE_KEY, this.state);
    this.recomputeBonusesCache();
  }

  private recomputeBonusesCache(): void {
    let gateShieldBlocks = 0;
    let causalInstakillChance = 0;
    let cooldownReduction = 0;
    let startingUltCharge = 0;
    let xpPickupBonus = 0;
    let startWithLightning = false;
    let stoneGainBonus = 0;
    let critPercentHp = 0;
    let frostPercentHp = 0;
    let bossShieldShred = 0;
    let counterAmp = 0;
    let reactionCdrSec = 0;
    let equippedCount = 0;
    let powerScore = 0;

    for (let i = 0; i < this.state.runes.length; i++) {
      const r = this.state.runes[i];
      if (!r.equipped) continue;
      equippedCount += 1;
      powerScore += RUNE_TIERS[r.tier].powerWeight;

      switch (r.affix) {
        case 'gate_shield_blocks':
          gateShieldBlocks += Math.round(r.value);
          break;
        case 'causal_instakill_chance':
          causalInstakillChance += r.value;
          break;
        case 'cooldown_reduction':
          cooldownReduction += r.value;
          break;
        case 'starting_ult_charge':
          startingUltCharge += r.value;
          break;
        case 'xp_pickup_bonus':
          xpPickupBonus += r.value;
          break;
        case 'start_with_lightning':
          startWithLightning = true;
          break;
        case 'stone_gain_bonus':
          stoneGainBonus += r.value;
          break;
        case 'crit_percent_hp':
          critPercentHp += r.value;
          break;
        case 'frost_percent_hp':
          frostPercentHp += r.value;
          break;
        case 'boss_shield_shred':
          bossShieldShred += r.value;
          break;
        case 'counter_amp':
          counterAmp += r.value;
          break;
        case 'reaction_cdr':
          reactionCdrSec += r.value;
          break;
      }
    }

    // Caps calibrated to §7.1: Gate Shield 5 blocks, Instakill 3.5%-6%, Crit% 1.8%-2.5%, Frost% 2.2%-3.0%
    this.cachedBonuses.gateShieldBlocks = Math.min(5, gateShieldBlocks);
    this.cachedBonuses.causalInstakillChance = Math.min(0.06, Number(causalInstakillChance.toFixed(4)));
    this.cachedBonuses.cooldownReduction = Math.min(0.35, Number(cooldownReduction.toFixed(4)));
    this.cachedBonuses.startingUltCharge = Math.min(100, Math.round(startingUltCharge));
    this.cachedBonuses.xpPickupBonus = Math.min(2.5, Number(xpPickupBonus.toFixed(4)));
    this.cachedBonuses.startWithLightning = startWithLightning;
    this.cachedBonuses.stoneGainBonus = Math.min(1.0, Number(stoneGainBonus.toFixed(4)));
    this.cachedBonuses.critPercentHp = Math.min(0.025, Number(critPercentHp.toFixed(4)));
    this.cachedBonuses.frostPercentHp = Math.min(0.03, Number(frostPercentHp.toFixed(4)));
    this.cachedBonuses.bossShieldShred = Math.min(0.6, Number(bossShieldShred.toFixed(4)));
    this.cachedBonuses.counterAmp = Math.min(0.35, Number(counterAmp.toFixed(4)));
    // Plan A: reaction_cdr stores proportional refund fraction (capped at 10% per trigger, subject to 25% cycle cap)
    this.cachedBonuses.reactionCdrSec = Math.min(0.1, Number(reactionCdrSec.toFixed(4)));
    this.cachedBonuses.equippedCount = equippedCount;
    this.cachedBonuses.powerScore = powerScore;
  }

  private createRune(slot: RuneSlotId, tier: RuneTier, affix?: RuneAffixId, nowMs = Date.now()): RuneItem {
    const resolvedAffix = affix ?? pickAffixForSlot(slot);
    const id = `rune_${nowMs.toString(36)}_${this.state.nextIdSeq++}`;
    return {
      id,
      slot,
      tier,
      affix: resolvedAffix,
      value: rollAffixValue(resolvedAffix, tier),
      equipped: false,
      createdAt: nowMs,
    };
  }

  /** Zero-GC cached combat bonuses aggregated across all equipped runes */
  public computeBonuses(): Readonly<RuneCombatBonuses> {
    return this.cachedBonuses;
  }

  public getSnapshot(nowMs = Date.now()): RuneStateSnapshot {
    this.ensureToday(nowMs);
    const sorted = [...this.state.runes]
      .sort((a, b) => {
        if (a.equipped !== b.equipped) return a.equipped ? -1 : 1;
        const td = RUNE_TIERS[b.tier].rankIndex - RUNE_TIERS[a.tier].rankIndex;
        if (td !== 0) return td;
        return b.createdAt - a.createdAt;
      })
      .map((r) => ({ ...r }));

    return {
      runes: sorted,
      runeShards: this.state.runeShards,
      reforgeDew: this.state.reforgeDew,
      freeChestsLeft: Math.max(0, DAILY_FREE_CHEST_LIMIT - this.state.freeChestsUsed),
      freeChestsMax: DAILY_FREE_CHEST_LIMIT,
      adChestsLeft: Math.max(0, DAILY_AD_CHEST_LIMIT - this.state.adChestsUsed),
      adChestsMax: DAILY_AD_CHEST_LIMIT,
      pityToPurple: Math.max(1, 10 - (this.state.pityCounter % 10)),
      pityToOrange: Math.max(1, 30 - (this.state.orangePityCounter % 30)),
      bonuses: { ...this.cachedBonuses },
    };
  }

  public getEquippedInSlot(slot: RuneSlotId): RuneItem[] {
    return this.state.runes.filter((r) => r.slot === slot && r.equipped).map((r) => ({ ...r }));
  }

  public grantMaterials(runeShards: number, reforgeDew = 0): { runeShards: number; reforgeDew: number } {
    const ds = Math.max(0, Math.floor(runeShards));
    const dd = Math.max(0, Math.floor(reforgeDew));
    if (ds > 0 || dd > 0) {
      this.state.runeShards += ds;
      this.state.reforgeDew += dd;
      this.save();
    }
    return { runeShards: this.state.runeShards, reforgeDew: this.state.reforgeDew };
  }

  /** Grants a guaranteed rune (used by 7-day gifts & daily ad milestones) */
  public grantSpecificRune(
    slot: RuneSlotId,
    tier: RuneTier,
    affix?: RuneAffixId,
    autoEquipIfSpace = true
  ): RuneItem {
    const item = this.createRune(slot, tier, affix);
    if (autoEquipIfSpace) {
      const equippedCount = this.state.runes.filter((r) => r.slot === slot && r.equipped).length;
      if (equippedCount < MAX_SOCKETS_PER_SLOT) {
        item.equipped = true;
      }
    }
    this.state.runes.push(item);
    this.save();
    return { ...item };
  }

  public equipRune(runeId: string): RuneActionResult {
    const rune = this.state.runes.find((r) => r.id === runeId);
    if (!rune) return { ok: false, reason: 'not_found' };
    if (rune.equipped) return { ok: false, reason: 'already_equipped', rune: { ...rune } };

    const countInSlot = this.state.runes.filter((r) => r.slot === rune.slot && r.equipped).length;
    if (countInSlot >= MAX_SOCKETS_PER_SLOT) {
      return { ok: false, reason: 'slot_full', rune: { ...rune } };
    }

    rune.equipped = true;
    this.save();
    return { ok: true, rune: { ...rune } };
  }

  public unequipRune(runeId: string): RuneActionResult {
    const rune = this.state.runes.find((r) => r.id === runeId);
    if (!rune) return { ok: false, reason: 'not_found' };
    if (!rune.equipped) return { ok: false, reason: 'not_equipped', rune: { ...rune } };

    rune.equipped = false;
    this.save();
    return { ok: true, rune: { ...rune } };
  }

  /** Equips the highest-tier runes available per slot up to MAX_SOCKETS_PER_SLOT */
  public autoEquipBest(): number {
    let changed = 0;
    for (const slotSpec of RUNE_SLOTS) {
      const inSlot = this.state.runes
        .filter((r) => r.slot === slotSpec.id)
        .sort((a, b) => {
          const td = RUNE_TIERS[b.tier].rankIndex - RUNE_TIERS[a.tier].rankIndex;
          if (td !== 0) return td;
          return b.value - a.value;
        });
      for (let i = 0; i < inSlot.length; i++) {
        const shouldEquip = i < MAX_SOCKETS_PER_SLOT;
        if (inSlot[i].equipped !== shouldEquip) {
          inSlot[i].equipped = shouldEquip;
          changed += 1;
        }
      }
    }
    if (changed > 0) this.save();
    return changed;
  }

  /** Lists all (slot, tier) groups with >= 5 unequipped runes eligible for 5-to-1 synthesis */
  public getMergeableGroups(): RuneMergeGroup[] {
    const buckets = new Map<string, RuneItem[]>();
    for (const r of this.state.runes) {
      if (r.equipped || r.tier === 'supreme') continue;
      const key = `${r.slot}:${r.tier}`;
      const list = buckets.get(key);
      if (list) list.push(r);
      else buckets.set(key, [r]);
    }

    const groups: RuneMergeGroup[] = [];
    for (const list of buckets.values()) {
      if (list.length < MERGE_REQUIREMENT) continue;
      const first = list[0];
      const nextTier = getNextRuneTier(first.tier);
      if (!nextTier) continue;
      groups.push({
        slot: first.slot,
        tier: first.tier,
        nextTier,
        count: list.length,
        mergeableCount: Math.floor(list.length / MERGE_REQUIREMENT),
        runeIds: list.map((r) => r.id),
      });
    }

    groups.sort((a, b) => RUNE_TIERS[b.tier].rankIndex - RUNE_TIERS[a.tier].rankIndex);
    return groups;
  }

  /** Same-slot same-tier 5-to-1 synthesis (uses unequipped runes to protect equipped loadout) */
  public mergeFiveToOne(slot: RuneSlotId, tier: RuneTier): RuneMergeResult {
    const nextTier = getNextRuneTier(tier);
    if (!nextTier) {
      return { ok: false, reason: 'max_tier', consumedIds: [] };
    }
    const candidates = this.state.runes.filter((r) => !r.equipped && r.slot === slot && r.tier === tier);
    if (candidates.length < MERGE_REQUIREMENT) {
      return { ok: false, reason: 'insufficient_runes', consumedIds: [] };
    }

    // Consume 5 lowest-value unequipped candidates
    candidates.sort((a, b) => a.value - b.value);
    const toConsume = candidates.slice(0, MERGE_REQUIREMENT);
    const consumeSet = new Set(toConsume.map((r) => r.id));

    const powerBefore = this.cachedBonuses.powerScore;
    this.state.runes = this.state.runes.filter((r) => !consumeSet.has(r.id));
    const upgraded = this.createRune(slot, nextTier);
    this.state.runes.push(upgraded);
    this.save();

    analytics.track('rune_merge', {
      system: 'rune',
      item_id: `${slot}:${upgraded.affix}`,
      from_tier: tier,
      to_tier: nextTier,
      cost_currency: MERGE_REQUIREMENT,
      power_before: powerBefore,
      power_after: this.cachedBonuses.powerScore,
    });

    return {
      ok: true,
      consumedIds: Array.from(consumeSet),
      createdRune: { ...upgraded },
    };
  }

  /** Batch synthesize all eligible unequipped 5-to-1 rune stacks across all slots/tiers */
  public mergeAllPossible(): RuneItem[] {
    const created: RuneItem[] = [];
    for (let pass = 0; pass < 40; pass++) {
      const groups = this.getMergeableGroups();
      if (groups.length === 0) break;
      const g = groups[0];
      const res = this.mergeFiveToOne(g.slot, g.tier);
      if (!res.ok || !res.createdRune) break;
      created.push(res.createdRune);
    }
    return created;
  }

  /** Reforge a rune's qualitative affix using 洗髓露 */
  public reforgeRune(runeId: string): RuneReforgeResult {
    const rune = this.state.runes.find((r) => r.id === runeId);
    if (!rune) {
      return { ok: false, reason: 'not_found', dewSpent: 0, remainingDew: this.state.reforgeDew };
    }
    const cost = RUNE_TIERS[rune.tier].reforgeDewCost;
    if (this.state.reforgeDew < cost) {
      return {
        ok: false,
        reason: 'insufficient_dew',
        dewSpent: 0,
        remainingDew: this.state.reforgeDew,
        rune: { ...rune },
      };
    }

    const powerBefore = this.cachedBonuses.powerScore;
    const previousAffix = rune.affix;
    const previousValue = rune.value;
    const nextAffix = pickAffixForSlot(rune.slot, previousAffix);

    this.state.reforgeDew -= cost;
    rune.affix = nextAffix;
    rune.value = rollAffixValue(nextAffix, rune.tier);
    this.save();

    analytics.track('rune_reforge', {
      system: 'rune',
      item_id: `${rune.slot}:${rune.affix}`,
      cost_currency: cost,
      power_before: powerBefore,
      power_after: this.cachedBonuses.powerScore,
    });

    return {
      ok: true,
      dewSpent: cost,
      remainingDew: this.state.reforgeDew,
      previousAffix,
      previousValue,
      rune: { ...rune },
    };
  }

  /** Open a daily free chest, daily ad chest, or craft a rune from 10 道纹碎片 */
  public openRuneChest(source: 'free' | 'ad' | 'shard_craft', nowMs = Date.now()): RuneChestResult {
    this.ensureToday(nowMs);

    if (source === 'free') {
      if (this.state.freeChestsUsed >= DAILY_FREE_CHEST_LIMIT) {
        return {
          ok: false,
          reason: 'daily_limit',
          source,
          bonusDew: 0,
          remainingShards: this.state.runeShards,
        };
      }
      this.state.freeChestsUsed += 1;
    } else if (source === 'ad') {
      if (this.state.adChestsUsed >= DAILY_AD_CHEST_LIMIT) {
        return {
          ok: false,
          reason: 'daily_limit',
          source,
          bonusDew: 0,
          remainingShards: this.state.runeShards,
        };
      }
      this.state.adChestsUsed += 1;
    } else {
      if (this.state.runeShards < SHARDS_PER_CRAFT) {
        return {
          ok: false,
          reason: 'insufficient_shards',
          source,
          bonusDew: 0,
          remainingShards: this.state.runeShards,
        };
      }
      this.state.runeShards -= SHARDS_PER_CRAFT;
    }

    const tier = rollTierWithPity(this.state.pityCounter, this.state.orangePityCounter);
    this.state.pityCounter = RUNE_TIERS[tier].rankIndex >= 1 ? 0 : this.state.pityCounter + 1;
    this.state.orangePityCounter = RUNE_TIERS[tier].rankIndex >= 2 ? 0 : this.state.orangePityCounter + 1;

    const slot = pickRandomSlot();
    const rune = this.createRune(slot, tier, undefined, nowMs);
    this.state.runes.push(rune);

    // Bonus 洗髓露 on ad chest or purple+ pull
    const bonusDew = source === 'ad' || RUNE_TIERS[tier].rankIndex >= 2 ? 1 : 0;
    if (bonusDew > 0) {
      this.state.reforgeDew += bonusDew;
    }

    this.save();
    analytics.track('gacha_pull', {
      system: 'rune_chest',
      item_id: `${source}:${slot}`,
      cost_currency: source === 'shard_craft' ? SHARDS_PER_CRAFT : 0,
      result_tier: tier,
    });
    return {
      ok: true,
      source,
      rune: { ...rune },
      bonusDew,
      remainingShards: this.state.runeShards,
    };
  }

  public getRedDotCount(nowMs = Date.now()): number {
    this.ensureToday(nowMs);
    let dots = 0;
    if (this.state.freeChestsUsed < DAILY_FREE_CHEST_LIMIT) dots += 1;
    if (this.state.runeShards >= SHARDS_PER_CRAFT) dots += 1;
    if (this.getMergeableGroups().length > 0) dots += 1;
    return dots;
  }

  public reset(): void {
    this.state = createStarterState();
    this.save();
  }
}

export const runeStore = new RuneWorkshopStore();
