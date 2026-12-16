import { analytics } from '../../platform/analytics';
import { getLocalDateKey, platform } from '../../platform/minigame';

const BEAST_STORAGE_KEY = 'wanfa_spirit_beasts_v1';

import type { BeastId } from '../core/types';
export type { BeastId };
export type BeastQualityTier = 'heaven' | 'hongmeng';
export type BeastPullSource = 'talisman' | 'free' | 'ad';

/** 8 Guardian Spirit Beasts (4 Permanent + 4 Seasonal Mythic, §7.1). */
export const BEAST_ORDER: readonly BeastId[] = [
  'ice_tiger',
  'thunder_roc',
  'flame_phoenix',
  'wood_tortoise',
  'gold_qilin',
  'void_kunpeng',
  'earth_xuanwu',
  'azure_dragon',
];

export const BEAST_MAX_STAR = 5;
export const BEAST_MAX_ASSISTS = 2;
export const BEAST_UNLOCK_SHARDS = 20;
export const BEAST_STAR_SHARD_COSTS: readonly number[] = [15, 30, 55, 90];
export const BEAST_PITY_HEAVEN = 40;
export const BEAST_PITY_HONGMENG = 80;
export const BEAST_FREE_DAILY_PULLS = 1;
export const BEAST_AD_DAILY_PULLS = 2;
export const BEAST_STARTER_TALISMANS = 3;
export const BEAST_ASSIST_AURA_RATIO = 0.65;

export interface BeastAuraStats {
  damageMultBonus: number;
  critChanceBonus: number;
  shieldBreakBonus: number;
  gateDmgReduction: number;
  xpPickupBonus: number;
}

export interface BeastSpec {
  id: BeastId;
  name: string;
  title: string;
  icon: string;
  accent: string;
  bgTint: string;
  tier: BeastQualityTier;
  tierLabel: string;
  activeIntervalSec: number;
  activeName: string;
  activeDesc: string;
  auraName: string;
  formatAuraAtStar: (star: number) => string;
}

export interface BeastItemState {
  id: BeastId;
  owned: boolean;
  starLevel: number;
  shards: number;
}

export interface BeastBondTierSpec {
  id: string;
  requiredOwned: number;
  name: string;
  desc: string;
  damageMultBonus: number;
  critChanceBonus: number;
  shieldBreakBonus: number;
  gateDmgReduction: number;
}

export interface BeastGachaOddsEntry {
  id: 'hongmeng_beast' | 'heaven_beast' | 'elite_shards' | 'common_shards';
  label: string;
  color: string;
  weight: number;
  pctLabel: string;
}

export interface BeastCombatBonuses {
  primaryBeastId: BeastId | null;
  primaryBeastStar: number;
  assistBeastIds: readonly BeastId[];
  damageMultBonus: number;
  critChanceBonus: number;
  shieldBreakBonus: number;
  gateDmgReduction: number;
  xpPickupBonus: number;
  ownedCount: number;
  totalStars: number;
  activeBondName: string | null;
  powerScore: number;
}

export interface BeastViewItem {
  spec: BeastSpec;
  state: BeastItemState;
  isPrimary: boolean;
  isAssist: boolean;
  auraText: string;
  nextStarCost: number | null;
  canStarUp: boolean;
}

export interface BeastStateSnapshot {
  dailyDateKey: string;
  talismans: number;
  freePullsLeft: number;
  freePullsMax: number;
  adPullsLeft: number;
  adPullsMax: number;
  totalPulls: number;
  pityToHeaven: number;
  pityToHongmeng: number;
  primaryBeastId: BeastId | null;
  assistBeastIds: BeastId[];
  beasts: BeastViewItem[];
  activeBonds: BeastBondTierSpec[];
  bonuses: BeastCombatBonuses;
}

export interface BeastPullItemResult {
  beastId: BeastId;
  kind: 'new_beast' | 'duplicate_beast' | 'shards';
  tier: 'common' | 'elite' | BeastQualityTier;
  shardsGained: number;
  autoUnlocked: boolean;
  label: string;
}

export interface BeastPullBatchResult {
  ok: boolean;
  reason?: 'daily_limit' | 'insufficient_talismans' | 'invalid_count';
  source: BeastPullSource;
  count: number;
  results: BeastPullItemResult[];
  talismansLeft: number;
  pityToHeaven: number;
  pityToHongmeng: number;
}

export interface BeastSlotActionResult {
  ok: boolean;
  reason?: 'not_owned' | 'already_primary';
  primaryBeastId: BeastId | null;
}

export interface BeastAssistToggleResult {
  ok: boolean;
  assisted: boolean;
  reason?: 'not_owned' | 'is_primary' | 'assist_full';
  assistBeastIds: BeastId[];
}

export interface BeastStarUpResult {
  ok: boolean;
  reason?: 'not_owned' | 'max_star' | 'insufficient_shards';
  beastId: BeastId;
  newStarLevel: number;
  shardsSpent: number;
  shardsLeft: number;
}

interface BeastPersist {
  dailyDateKey: string;
  talismans: number;
  freePullsUsed: number;
  adPullsUsed: number;
  totalPulls: number;
  pityHeavenCounter: number;
  pityHongmengCounter: number;
  primaryBeastId: BeastId | null;
  assistBeastIds: BeastId[];
  items: Record<BeastId, BeastItemState>;
}

export const BEAST_SPECS: Record<BeastId, BeastSpec> = {
  ice_tiger: {
    id: 'ice_tiger',
    name: '玄冰白虎',
    title: '寒渊镇岳灵兽',
    icon: '❄️',
    accent: '#38bdf8',
    bgTint: 'rgba(14, 72, 108, 0.42)',
    tier: 'heaven',
    tierLabel: '天阶神兽',
    activeIntervalSec: 11,
    activeName: '寒渊霜风',
    activeDesc: '主战每 11 秒喷吐寒渊霜风，大范围铺冰并大幅削减大妖护盾',
    auraName: '碎盾寒威',
    formatAuraAtStar: (star) => {
      const a = getBeastAuraStats('ice_tiger', star);
      return `大妖破盾效率 +${Math.round(a.shieldBreakBonus * 100)}%`;
    },
  },
  thunder_roc: {
    id: 'thunder_roc',
    name: '九霄雷鹏',
    title: '紫霄御雷神禽',
    icon: '⚡',
    accent: '#c084fc',
    bgTint: 'rgba(72, 24, 118, 0.44)',
    tier: 'hongmeng',
    tierLabel: '鸿蒙圣兽',
    activeIntervalSec: 10,
    activeName: '紫霄雷链',
    activeDesc: '主战每 10 秒锁敌精英或残血妖将，劈出四跳紫霄雷链并附加感电',
    auraName: '天雷破妄',
    formatAuraAtStar: (star) => {
      const a = getBeastAuraStats('thunder_roc', star);
      return `全法术暴击率 +${(a.critChanceBonus * 100).toFixed(1)}%`;
    },
  },
  flame_phoenix: {
    id: 'flame_phoenix',
    name: '焚天朱雀',
    title: '南明离火圣凰',
    icon: '🔥',
    accent: '#fb923c',
    bgTint: 'rgba(116, 38, 14, 0.44)',
    tier: 'hongmeng',
    tierLabel: '鸿蒙圣兽',
    activeIntervalSec: 12.5,
    activeName: '赤莲火羽环',
    activeDesc: '主战每 12.5 秒绽放赤莲火羽环焚尽近身妖潮，并回复护山阵 4% 气血',
    auraName: '焚穹火意',
    formatAuraAtStar: (star) => {
      const a = getBeastAuraStats('flame_phoenix', star);
      return `全法术伤害 +${Math.round(a.damageMultBonus * 100)}%`;
    },
  },
  wood_tortoise: {
    id: 'wood_tortoise',
    name: '青木玄龟',
    title: '长生青帝镇岳',
    icon: '🌿',
    accent: '#4ade80',
    bgTint: 'rgba(14, 78, 52, 0.42)',
    tier: 'heaven',
    tierLabel: '天阶神兽',
    activeIntervalSec: 11.5,
    activeName: '青木灵露',
    activeDesc: '主战每 11.5 秒播撒青木灵露，于场中催生两枚可引爆的「青木灵丹」',
    auraName: '青帝护脉',
    formatAuraAtStar: (star) => {
      const a = getBeastAuraStats('wood_tortoise', star);
      return `护山减伤 +${Math.round(a.gateDmgReduction * 100)}% · 吸灵 +${Math.round(a.xpPickupBonus * 100)}%`;
    },
  },
  gold_qilin: {
    id: 'gold_qilin',
    name: '鎏金麒麟',
    title: '太白瑞兽 · 赛季限定',
    icon: '🦁',
    accent: '#facc15',
    bgTint: 'rgba(120, 84, 14, 0.44)',
    tier: 'hongmeng',
    tierLabel: '鸿蒙圣兽',
    activeIntervalSec: 11.5,
    activeName: '太白麒麟印',
    activeDesc: '主战每 11.5 秒降下金霄瑞印斩裂妖潮并赋予目标【脆弱】易伤',
    auraName: '瑞金破军',
    formatAuraAtStar: (star) => {
      const a = getBeastAuraStats('gold_qilin', star);
      return `全法术伤害 +${Math.round(a.damageMultBonus * 100)}%`;
    },
  },
  void_kunpeng: {
    id: 'void_kunpeng',
    name: '归墟鲲鹏',
    title: '北冥扶摇 · 赛季限定',
    icon: '🐋',
    accent: '#818cf8',
    bgTint: 'rgba(42, 34, 108, 0.46)',
    tier: 'hongmeng',
    tierLabel: '鸿蒙圣兽',
    activeIntervalSec: 12.5,
    activeName: '北冥星涡',
    activeDesc: '主战每 12.5 秒掀动归墟星涡牵引妖潮并引爆虚空震荡',
    auraName: '扶摇九万',
    formatAuraAtStar: (star) => {
      const a = getBeastAuraStats('void_kunpeng', star);
      return `全法术伤害 +${Math.round(a.damageMultBonus * 100)}% · 暴击 +${(a.critChanceBonus * 100).toFixed(1)}%`;
    },
  },
  earth_xuanwu: {
    id: 'earth_xuanwu',
    name: '玄黄玄武',
    title: '昆仑镇渊 · 赛季限定',
    icon: '🐢',
    accent: '#d99b43',
    bgTint: 'rgba(92, 58, 18, 0.44)',
    tier: 'heaven',
    tierLabel: '天阶神兽',
    activeIntervalSec: 12.5,
    activeName: '五岳镇山震',
    activeDesc: '主战每 12.5 秒以土系重震眩晕妖潮克雷破盾，并回复护山大阵 5% 气血',
    auraName: '昆仑镇岳',
    formatAuraAtStar: (star) => {
      const a = getBeastAuraStats('earth_xuanwu', star);
      return `大妖破盾 +${Math.round(a.shieldBreakBonus * 100)}% · 护山减伤 +${Math.round(a.gateDmgReduction * 100)}%`;
    },
  },
  azure_dragon: {
    id: 'azure_dragon',
    name: '青霄应龙',
    title: '东海御雷 · 赛季限定',
    icon: '🐉',
    accent: '#2dd4bf',
    bgTint: 'rgba(13, 86, 82, 0.46)',
    tier: 'hongmeng',
    tierLabel: '鸿蒙圣兽',
    activeIntervalSec: 10.5,
    activeName: '青霄风雷吟',
    activeDesc: '主战每 10.5 秒呼唤风雷龙吟贯穿全场并引爆极寒超导与感电',
    auraName: '真龙天威',
    formatAuraAtStar: (star) => {
      const a = getBeastAuraStats('azure_dragon', star);
      return `暴击 +${(a.critChanceBonus * 100).toFixed(1)}% · 破盾 +${Math.round(a.shieldBreakBonus * 100)}%`;
    },
  },
};

export const BEAST_BOND_TIERS: readonly BeastBondTierSpec[] = [
  {
    id: 'bond_2',
    requiredOwned: 2,
    name: '双兽镇山',
    desc: '收录 2 只护法灵兽：全法术伤害 +6% · 护山减伤 +4%',
    damageMultBonus: 0.06,
    critChanceBonus: 0,
    shieldBreakBonus: 0,
    gateDmgReduction: 0.04,
  },
  {
    id: 'bond_3',
    requiredOwned: 3,
    name: '三灵齐鸣',
    desc: '收录 3 只护法灵兽：全法术伤害 +12% · 暴击率 +3% · 大妖破盾 +8%',
    damageMultBonus: 0.12,
    critChanceBonus: 0.03,
    shieldBreakBonus: 0.08,
    gateDmgReduction: 0.04,
  },
  {
    id: 'bond_4',
    requiredOwned: 4,
    name: '四象归宗',
    desc: '收录 4 只护法灵兽：全法术伤害 +20% · 暴击率 +6% · 破盾 +15% · 护山减伤 +8%',
    damageMultBonus: 0.2,
    critChanceBonus: 0.06,
    shieldBreakBonus: 0.15,
    gateDmgReduction: 0.08,
  },
  {
    id: 'bond_6',
    requiredOwned: 6,
    name: '六合镇岳',
    desc: '收录 6 只护法灵兽：全法术伤害 +28% · 暴击率 +9% · 破盾 +24% · 护山减伤 +10%',
    damageMultBonus: 0.28,
    critChanceBonus: 0.09,
    shieldBreakBonus: 0.24,
    gateDmgReduction: 0.1,
  },
  {
    id: 'bond_8',
    requiredOwned: 8,
    name: '八荒万兽',
    desc: '集齐八方圣兽：全法术伤害 +36% · 暴击率 +12% · 破盾 +32% · 护山减伤 +12%',
    damageMultBonus: 0.36,
    critChanceBonus: 0.12,
    shieldBreakBonus: 0.32,
    gateDmgReduction: 0.12,
  },
];

/** Publicly disclosed gacha odds (compliance requirement, sum = 100.0%). */
export const BEAST_GACHA_ODDS: readonly BeastGachaOddsEntry[] = [
  {
    id: 'hongmeng_beast',
    label: '鸿蒙整兽（朱雀 / 雷鹏 / 麒麟 / 鲲鹏 / 应龙）',
    color: '#fb923c',
    weight: 15,
    pctLabel: '1.5%',
  },
  {
    id: 'heaven_beast',
    label: '天阶整兽（玄冰白虎 / 青木玄龟 / 玄黄玄武）',
    color: '#c084fc',
    weight: 35,
    pctLabel: '3.5%',
  },
  {
    id: 'elite_shards',
    label: '高阶灵兽精魄 ×8',
    color: '#38bdf8',
    weight: 200,
    pctLabel: '20.0%',
  },
  {
    id: 'common_shards',
    label: '灵兽精魄 ×4',
    color: '#94a3b8',
    weight: 750,
    pctLabel: '75.0%',
  },
];

const HEAVEN_POOL: readonly BeastId[] = ['ice_tiger', 'wood_tortoise', 'earth_xuanwu'];
const HONGMENG_POOL: readonly BeastId[] = ['thunder_roc', 'flame_phoenix', 'gold_qilin', 'void_kunpeng', 'azure_dragon'];

function clampStar(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : 1;
  return Math.max(1, Math.min(BEAST_MAX_STAR, n));
}

function nonNegInt(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

function isValidBeastId(v: unknown): v is BeastId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(BEAST_SPECS, v);
}

export function getBeastStarUpCost(starLevel: number): number | null {
  const s = clampStar(starLevel);
  if (s >= BEAST_MAX_STAR) return null;
  return BEAST_STAR_SHARD_COSTS[s - 1] ?? null;
}

export function getBeastAuraStats(id: BeastId, starLevel: number): BeastAuraStats {
  const s = clampStar(starLevel);
  const delta = s - 1;
  switch (id) {
    case 'ice_tiger':
      return {
        damageMultBonus: 0,
        critChanceBonus: 0,
        shieldBreakBonus: Number((0.18 + delta * 0.05).toFixed(4)),
        gateDmgReduction: 0,
        xpPickupBonus: 0,
      };
    case 'thunder_roc':
      return {
        damageMultBonus: 0,
        critChanceBonus: Number((0.05 + delta * 0.02).toFixed(4)),
        shieldBreakBonus: 0,
        gateDmgReduction: 0,
        xpPickupBonus: 0,
      };
    case 'flame_phoenix':
      return {
        damageMultBonus: Number((0.12 + delta * 0.04).toFixed(4)),
        critChanceBonus: 0,
        shieldBreakBonus: 0,
        gateDmgReduction: 0,
        xpPickupBonus: 0,
      };
    case 'wood_tortoise':
      return {
        damageMultBonus: 0,
        critChanceBonus: 0,
        shieldBreakBonus: 0,
        gateDmgReduction: Number((0.12 + delta * 0.03).toFixed(4)),
        xpPickupBonus: Number((0.35 + delta * 0.1).toFixed(4)),
      };
    case 'gold_qilin':
      return {
        damageMultBonus: Number((0.14 + delta * 0.045).toFixed(4)),
        critChanceBonus: 0,
        shieldBreakBonus: 0,
        gateDmgReduction: 0,
        xpPickupBonus: 0,
      };
    case 'void_kunpeng':
      return {
        damageMultBonus: Number((0.1 + delta * 0.035).toFixed(4)),
        critChanceBonus: Number((0.03 + delta * 0.01).toFixed(4)),
        shieldBreakBonus: 0,
        gateDmgReduction: 0,
        xpPickupBonus: 0,
      };
    case 'earth_xuanwu':
      return {
        damageMultBonus: 0,
        critChanceBonus: 0,
        shieldBreakBonus: Number((0.12 + delta * 0.04).toFixed(4)),
        gateDmgReduction: Number((0.14 + delta * 0.03).toFixed(4)),
        xpPickupBonus: 0,
      };
    case 'azure_dragon':
      return {
        damageMultBonus: 0,
        critChanceBonus: Number((0.045 + delta * 0.018).toFixed(4)),
        shieldBreakBonus: Number((0.14 + delta * 0.045).toFixed(4)),
        gateDmgReduction: 0,
        xpPickupBonus: 0,
      };
  }
}

function createDefaultItems(): Record<BeastId, BeastItemState> {
  return {
    ice_tiger: { id: 'ice_tiger', owned: false, starLevel: 1, shards: 0 },
    thunder_roc: { id: 'thunder_roc', owned: false, starLevel: 1, shards: 0 },
    flame_phoenix: { id: 'flame_phoenix', owned: false, starLevel: 1, shards: 0 },
    wood_tortoise: { id: 'wood_tortoise', owned: false, starLevel: 1, shards: 0 },
    gold_qilin: { id: 'gold_qilin', owned: false, starLevel: 1, shards: 0 },
    void_kunpeng: { id: 'void_kunpeng', owned: false, starLevel: 1, shards: 0 },
    earth_xuanwu: { id: 'earth_xuanwu', owned: false, starLevel: 1, shards: 0 },
    azure_dragon: { id: 'azure_dragon', owned: false, starLevel: 1, shards: 0 },
  };
}

function createDefaultState(nowMs = Date.now()): BeastPersist {
  return {
    dailyDateKey: getLocalDateKey(nowMs),
    talismans: BEAST_STARTER_TALISMANS,
    freePullsUsed: 0,
    adPullsUsed: 0,
    totalPulls: 0,
    pityHeavenCounter: 0,
    pityHongmengCounter: 0,
    primaryBeastId: null,
    assistBeastIds: [],
    items: createDefaultItems(),
  };
}

class GuardianSpiritBeastStore {
  private state: BeastPersist;
  private readonly cachedAssists: BeastId[] = [];
  private readonly cachedBonuses: BeastCombatBonuses = {
    primaryBeastId: null,
    primaryBeastStar: 0,
    assistBeastIds: this.cachedAssists,
    damageMultBonus: 0,
    critChanceBonus: 0,
    shieldBreakBonus: 0,
    gateDmgReduction: 0,
    xpPickupBonus: 0,
    ownedCount: 0,
    totalStars: 0,
    activeBondName: null,
    powerScore: 0,
  };

  constructor() {
    this.state = this.load();
    this.reconcileSlots();
    this.recomputeBonusesCache();
  }

  private load(nowMs = Date.now()): BeastPersist {
    const today = getLocalDateKey(nowMs);
    const raw = platform.getStorage<Partial<BeastPersist> | null>(BEAST_STORAGE_KEY, null);
    if (!raw || typeof raw !== 'object') {
      const fresh = createDefaultState(nowMs);
      platform.setStorage(BEAST_STORAGE_KEY, fresh);
      return fresh;
    }

    const sameDay = raw.dailyDateKey === today;
    const items = createDefaultItems();
    if (raw.items && typeof raw.items === 'object') {
      for (const id of BEAST_ORDER) {
        const entry = (raw.items as Partial<Record<BeastId, Partial<BeastItemState>>>)[id];
        if (entry && typeof entry === 'object') {
          items[id] = {
            id,
            owned: Boolean(entry.owned),
            starLevel: clampStar(entry.starLevel ?? 1),
            shards: nonNegInt(entry.shards, 0),
          };
        }
      }
    }

    const primaryBeastId =
      isValidBeastId(raw.primaryBeastId) && items[raw.primaryBeastId].owned ? raw.primaryBeastId : null;
    const assistBeastIds: BeastId[] = [];
    if (Array.isArray(raw.assistBeastIds)) {
      for (const a of raw.assistBeastIds) {
        if (
          isValidBeastId(a) &&
          items[a].owned &&
          a !== primaryBeastId &&
          !assistBeastIds.includes(a) &&
          assistBeastIds.length < BEAST_MAX_ASSISTS
        ) {
          assistBeastIds.push(a);
        }
      }
    }

    const persisted: BeastPersist = {
      dailyDateKey: today,
      talismans: nonNegInt(raw.talismans, BEAST_STARTER_TALISMANS),
      freePullsUsed: sameDay ? nonNegInt(raw.freePullsUsed, 0) : 0,
      adPullsUsed: sameDay ? nonNegInt(raw.adPullsUsed, 0) : 0,
      totalPulls: nonNegInt(raw.totalPulls, 0),
      pityHeavenCounter: Math.min(BEAST_PITY_HEAVEN - 1, nonNegInt(raw.pityHeavenCounter, 0)),
      pityHongmengCounter: Math.min(BEAST_PITY_HONGMENG - 1, nonNegInt(raw.pityHongmengCounter, 0)),
      primaryBeastId,
      assistBeastIds,
      items,
    };
    platform.setStorage(BEAST_STORAGE_KEY, persisted);
    return persisted;
  }

  private ensureToday(nowMs = Date.now()): void {
    const today = getLocalDateKey(nowMs);
    if (this.state.dailyDateKey !== today) {
      this.state.dailyDateKey = today;
      this.state.freePullsUsed = 0;
      this.state.adPullsUsed = 0;
      this.save();
    }
  }

  private reconcileSlots(): void {
    if (this.state.primaryBeastId && !this.state.items[this.state.primaryBeastId].owned) {
      this.state.primaryBeastId = null;
    }
    this.state.assistBeastIds = this.state.assistBeastIds.filter(
      (id, idx, arr) =>
        this.state.items[id].owned && id !== this.state.primaryBeastId && arr.indexOf(id) === idx
    );
    if (this.state.assistBeastIds.length > BEAST_MAX_ASSISTS) {
      this.state.assistBeastIds.length = BEAST_MAX_ASSISTS;
    }
  }

  private autoSlotOnUnlock(id: BeastId): void {
    if (!this.state.primaryBeastId) {
      this.state.primaryBeastId = id;
      return;
    }
    if (
      this.state.primaryBeastId !== id &&
      !this.state.assistBeastIds.includes(id) &&
      this.state.assistBeastIds.length < BEAST_MAX_ASSISTS
    ) {
      this.state.assistBeastIds.push(id);
    }
  }

  private save(): void {
    this.reconcileSlots();
    this.recomputeBonusesCache();
    platform.setStorage(BEAST_STORAGE_KEY, this.state);
  }

  private recomputeBonusesCache(): void {
    let damageMultBonus = 0;
    let critChanceBonus = 0;
    let shieldBreakBonus = 0;
    let gateDmgReduction = 0;
    let xpPickupBonus = 0;
    let ownedCount = 0;
    let totalStars = 0;

    for (let i = 0; i < BEAST_ORDER.length; i++) {
      const item = this.state.items[BEAST_ORDER[i]];
      if (item.owned) {
        ownedCount += 1;
        totalStars += item.starLevel;
      }
    }

    const primaryId = this.state.primaryBeastId;
    let primaryStar = 0;
    if (primaryId && this.state.items[primaryId].owned) {
      primaryStar = this.state.items[primaryId].starLevel;
      const aura = getBeastAuraStats(primaryId, primaryStar);
      damageMultBonus += aura.damageMultBonus;
      critChanceBonus += aura.critChanceBonus;
      shieldBreakBonus += aura.shieldBreakBonus;
      gateDmgReduction += aura.gateDmgReduction;
      xpPickupBonus += aura.xpPickupBonus;
    }

    this.cachedAssists.length = 0;
    for (let i = 0; i < this.state.assistBeastIds.length; i++) {
      const aid = this.state.assistBeastIds[i];
      const item = this.state.items[aid];
      if (!item || !item.owned || aid === primaryId) continue;
      this.cachedAssists.push(aid);
      const aura = getBeastAuraStats(aid, item.starLevel);
      damageMultBonus += aura.damageMultBonus * BEAST_ASSIST_AURA_RATIO;
      critChanceBonus += aura.critChanceBonus * BEAST_ASSIST_AURA_RATIO;
      shieldBreakBonus += aura.shieldBreakBonus * BEAST_ASSIST_AURA_RATIO;
      gateDmgReduction += aura.gateDmgReduction * BEAST_ASSIST_AURA_RATIO;
      xpPickupBonus += aura.xpPickupBonus * BEAST_ASSIST_AURA_RATIO;
    }

    // Apply highest unlocked bond collection tier
    let activeBond: BeastBondTierSpec | null = null;
    for (let i = 0; i < BEAST_BOND_TIERS.length; i++) {
      if (ownedCount >= BEAST_BOND_TIERS[i].requiredOwned) {
        activeBond = BEAST_BOND_TIERS[i];
      }
    }
    if (activeBond) {
      damageMultBonus += activeBond.damageMultBonus;
      critChanceBonus += activeBond.critChanceBonus;
      shieldBreakBonus += activeBond.shieldBreakBonus;
      gateDmgReduction += activeBond.gateDmgReduction;
    }

    const powerScore = Math.round(
      ownedCount * 140 +
        totalStars * 95 +
        (primaryId ? 120 : 0) +
        this.cachedAssists.length * 60 +
        (activeBond ? activeBond.requiredOwned * 55 : 0)
    );

    this.cachedBonuses.primaryBeastId = primaryId;
    this.cachedBonuses.primaryBeastStar = primaryStar;
    // Cap totals cleanly to §7.1 budget (attack +65%, crit +14%, shield break +45%)
    this.cachedBonuses.damageMultBonus = Math.min(0.65, Number(damageMultBonus.toFixed(4)));
    this.cachedBonuses.critChanceBonus = Math.min(0.14, Number(critChanceBonus.toFixed(4)));
    this.cachedBonuses.shieldBreakBonus = Math.min(0.45, Number(shieldBreakBonus.toFixed(4)));
    this.cachedBonuses.gateDmgReduction = Math.min(0.45, Number(gateDmgReduction.toFixed(4)));
    this.cachedBonuses.xpPickupBonus = Number(xpPickupBonus.toFixed(4));
    this.cachedBonuses.ownedCount = ownedCount;
    this.cachedBonuses.totalStars = totalStars;
    this.cachedBonuses.activeBondName = activeBond ? activeBond.name : null;
    this.cachedBonuses.powerScore = powerScore;
  }

  /** Zero-GC combat snapshot consumed by progression.ts & Xianxia3DEngine. */
  public computeBonuses(): Readonly<BeastCombatBonuses> {
    return this.cachedBonuses;
  }

  public grantTalismans(amount: number): number {
    const delta = Math.max(0, Math.floor(amount));
    if (delta > 0) {
      this.state.talismans += delta;
      this.save();
    }
    return this.state.talismans;
  }

  public getSnapshot(nowMs = Date.now()): BeastStateSnapshot {
    this.ensureToday(nowMs);
    const ownedCount = this.cachedBonuses.ownedCount;
    const beasts: BeastViewItem[] = BEAST_ORDER.map((id) => {
      const spec = BEAST_SPECS[id];
      const st = this.state.items[id];
      const nextStarCost = st.owned ? getBeastStarUpCost(st.starLevel) : BEAST_UNLOCK_SHARDS;
      const canStarUp = nextStarCost !== null && st.shards >= nextStarCost;
      return {
        spec,
        state: { ...st },
        isPrimary: this.state.primaryBeastId === id,
        isAssist: this.state.assistBeastIds.includes(id),
        auraText: spec.formatAuraAtStar(st.starLevel),
        nextStarCost,
        canStarUp,
      };
    });

    const activeBonds = BEAST_BOND_TIERS.filter((b) => ownedCount >= b.requiredOwned);

    return {
      dailyDateKey: this.state.dailyDateKey,
      talismans: this.state.talismans,
      freePullsLeft: Math.max(0, BEAST_FREE_DAILY_PULLS - this.state.freePullsUsed),
      freePullsMax: BEAST_FREE_DAILY_PULLS,
      adPullsLeft: Math.max(0, BEAST_AD_DAILY_PULLS - this.state.adPullsUsed),
      adPullsMax: BEAST_AD_DAILY_PULLS,
      totalPulls: this.state.totalPulls,
      pityToHeaven: Math.max(1, BEAST_PITY_HEAVEN - this.state.pityHeavenCounter),
      pityToHongmeng: Math.max(1, BEAST_PITY_HONGMENG - this.state.pityHongmengCounter),
      primaryBeastId: this.state.primaryBeastId,
      assistBeastIds: [...this.state.assistBeastIds],
      beasts,
      activeBonds,
      bonuses: {
        ...this.cachedBonuses,
        assistBeastIds: [...this.cachedAssists],
      },
    };
  }

  private rollSinglePull(): BeastPullItemResult {
    const isFirstEverPull = this.state.totalPulls === 0;
    this.state.totalPulls += 1;
    this.state.pityHeavenCounter += 1;
    this.state.pityHongmengCounter += 1;

    let outcome: 'hongmeng' | 'heaven' | 'elite_shards' | 'common_shards';
    if (this.state.pityHongmengCounter >= BEAST_PITY_HONGMENG) {
      outcome = 'hongmeng';
    } else if (this.state.pityHeavenCounter >= BEAST_PITY_HEAVEN || isFirstEverPull) {
      outcome = 'heaven';
    } else {
      const r = Math.random() * 1000;
      if (r < 15) outcome = 'hongmeng';
      else if (r < 50) outcome = 'heaven';
      else if (r < 250) outcome = 'elite_shards';
      else outcome = 'common_shards';
    }

    if (outcome === 'hongmeng' || outcome === 'heaven') {
      const pool = outcome === 'hongmeng' ? HONGMENG_POOL : HEAVEN_POOL;
      // Favor an unowned beast in the tier first so collections feel rewarding
      const unownedInPool = pool.filter((id) => !this.state.items[id].owned);
      const chosenPool = unownedInPool.length > 0 ? unownedInPool : pool;
      const beastId = isFirstEverPull
        ? 'ice_tiger'
        : chosenPool[Math.floor(Math.random() * chosenPool.length)];
      const item = this.state.items[beastId];
      const spec = BEAST_SPECS[beastId];

      this.state.pityHeavenCounter = 0;
      if (outcome === 'hongmeng') {
        this.state.pityHongmengCounter = 0;
      }

      if (!item.owned) {
        item.owned = true;
        item.starLevel = 1;
        this.autoSlotOnUnlock(beastId);
        return {
          beastId,
          kind: 'new_beast',
          tier: outcome,
          shardsGained: 0,
          autoUnlocked: true,
          label: `✨ 契约新灵兽【${spec.tierLabel}】${spec.icon}${spec.name}`,
        };
      }

      const dupShards = outcome === 'hongmeng' ? 30 : 20;
      item.shards += dupShards;
      return {
        beastId,
        kind: 'duplicate_beast',
        tier: outcome,
        shardsGained: dupShards,
        autoUnlocked: false,
        label: `🌟 重逢${spec.icon}${spec.name}，自动化为精魄 ×${dupShards}`,
      };
    }

    const beastId = BEAST_ORDER[Math.floor(Math.random() * BEAST_ORDER.length)];
    const item = this.state.items[beastId];
    const spec = BEAST_SPECS[beastId];
    const shardsGained = outcome === 'elite_shards' ? 8 : 4;
    item.shards += shardsGained;

    let autoUnlocked = false;
    if (!item.owned && item.shards >= BEAST_UNLOCK_SHARDS) {
      item.shards -= BEAST_UNLOCK_SHARDS;
      item.owned = true;
      item.starLevel = 1;
      autoUnlocked = true;
      this.autoSlotOnUnlock(beastId);
    }

    return {
      beastId,
      kind: 'shards',
      tier: outcome === 'elite_shards' ? 'elite' : 'common',
      shardsGained,
      autoUnlocked,
      label: autoUnlocked
        ? `✨ 精魄圆满！唤醒${spec.icon}${spec.name}`
        : `${spec.icon}${spec.name}精魄 ×${shardsGained}`,
    };
  }

  public pullBeast(
    count: 1 | 10,
    source: BeastPullSource,
    nowMs = Date.now()
  ): BeastPullBatchResult {
    this.ensureToday(nowMs);
    if (count !== 1 && count !== 10) {
      return {
        ok: false,
        reason: 'invalid_count',
        source,
        count,
        results: [],
        talismansLeft: this.state.talismans,
        pityToHeaven: Math.max(1, BEAST_PITY_HEAVEN - this.state.pityHeavenCounter),
        pityToHongmeng: Math.max(1, BEAST_PITY_HONGMENG - this.state.pityHongmengCounter),
      };
    }

    if (source === 'free') {
      if (count !== 1 || this.state.freePullsUsed >= BEAST_FREE_DAILY_PULLS) {
        return {
          ok: false,
          reason: 'daily_limit',
          source,
          count,
          results: [],
          talismansLeft: this.state.talismans,
          pityToHeaven: Math.max(1, BEAST_PITY_HEAVEN - this.state.pityHeavenCounter),
          pityToHongmeng: Math.max(1, BEAST_PITY_HONGMENG - this.state.pityHongmengCounter),
        };
      }
      this.state.freePullsUsed += 1;
    } else if (source === 'ad') {
      if (count !== 1 || this.state.adPullsUsed >= BEAST_AD_DAILY_PULLS) {
        return {
          ok: false,
          reason: 'daily_limit',
          source,
          count,
          results: [],
          talismansLeft: this.state.talismans,
          pityToHeaven: Math.max(1, BEAST_PITY_HEAVEN - this.state.pityHeavenCounter),
          pityToHongmeng: Math.max(1, BEAST_PITY_HONGMENG - this.state.pityHongmengCounter),
        };
      }
      this.state.adPullsUsed += 1;
    } else {
      if (this.state.talismans < count) {
        return {
          ok: false,
          reason: 'insufficient_talismans',
          source,
          count,
          results: [],
          talismansLeft: this.state.talismans,
          pityToHeaven: Math.max(1, BEAST_PITY_HEAVEN - this.state.pityHeavenCounter),
          pityToHongmeng: Math.max(1, BEAST_PITY_HONGMENG - this.state.pityHongmengCounter),
        };
      }
      this.state.talismans -= count;
    }

    const results: BeastPullItemResult[] = [];
    for (let i = 0; i < count; i++) {
      results.push(this.rollSinglePull());
    }

    this.save();

    const highestTier = results.some((r) => r.tier === 'hongmeng')
      ? 'hongmeng'
      : results.some((r) => r.tier === 'heaven')
        ? 'heaven'
        : results.some((r) => r.tier === 'elite')
          ? 'elite'
          : 'common';

    analytics.track('gacha_pull', {
      system: 'spirit_beast',
      item_id: `${source}_x${count}`,
      cost_currency: source === 'talisman' ? count : 0,
      result_tier: highestTier,
    });

    return {
      ok: true,
      source,
      count,
      results,
      talismansLeft: this.state.talismans,
      pityToHeaven: Math.max(1, BEAST_PITY_HEAVEN - this.state.pityHeavenCounter),
      pityToHongmeng: Math.max(1, BEAST_PITY_HONGMENG - this.state.pityHongmengCounter),
    };
  }

  public grantBeast(id: BeastId): { newlyUnlocked: boolean; shardsGained: number } {
    const item = this.state.items[id];
    if (!item) return { newlyUnlocked: false, shardsGained: 0 };
    if (!item.owned) {
      item.owned = true;
      item.starLevel = Math.max(1, item.starLevel);
      this.autoSlotOnUnlock(id);
      this.save();
      return { newlyUnlocked: true, shardsGained: 0 };
    }
    const shardsGained = 20;
    item.shards += shardsGained;
    this.save();
    return { newlyUnlocked: false, shardsGained };
  }

  public setPrimaryBeast(id: BeastId | null): BeastSlotActionResult {
    if (id === null) {
      this.state.primaryBeastId = null;
      this.save();
      return { ok: true, primaryBeastId: null };
    }
    const item = this.state.items[id];
    if (!item || !item.owned) {
      return { ok: false, reason: 'not_owned', primaryBeastId: this.state.primaryBeastId };
    }
    if (this.state.primaryBeastId === id) {
      return { ok: true, reason: 'already_primary', primaryBeastId: id };
    }
    const prevPrimary = this.state.primaryBeastId;
    this.state.assistBeastIds = this.state.assistBeastIds.filter((a) => a !== id);
    this.state.primaryBeastId = id;
    // Move previous primary smoothly into assist if room exists
    if (
      prevPrimary &&
      prevPrimary !== id &&
      this.state.items[prevPrimary].owned &&
      !this.state.assistBeastIds.includes(prevPrimary) &&
      this.state.assistBeastIds.length < BEAST_MAX_ASSISTS
    ) {
      this.state.assistBeastIds.push(prevPrimary);
    }
    this.save();
    return { ok: true, primaryBeastId: this.state.primaryBeastId };
  }

  public toggleAssistBeast(id: BeastId): BeastAssistToggleResult {
    const item = this.state.items[id];
    if (!item || !item.owned) {
      return {
        ok: false,
        assisted: false,
        reason: 'not_owned',
        assistBeastIds: [...this.state.assistBeastIds],
      };
    }
    if (this.state.primaryBeastId === id) {
      return {
        ok: false,
        assisted: false,
        reason: 'is_primary',
        assistBeastIds: [...this.state.assistBeastIds],
      };
    }
    const idx = this.state.assistBeastIds.indexOf(id);
    if (idx >= 0) {
      this.state.assistBeastIds.splice(idx, 1);
      this.save();
      return { ok: true, assisted: false, assistBeastIds: [...this.state.assistBeastIds] };
    }
    if (this.state.assistBeastIds.length >= BEAST_MAX_ASSISTS) {
      return {
        ok: false,
        assisted: false,
        reason: 'assist_full',
        assistBeastIds: [...this.state.assistBeastIds],
      };
    }
    this.state.assistBeastIds.push(id);
    this.save();
    return { ok: true, assisted: true, assistBeastIds: [...this.state.assistBeastIds] };
  }

  public starUpBeast(id: BeastId): BeastStarUpResult {
    const item = this.state.items[id];
    if (!item) {
      return {
        ok: false,
        reason: 'not_owned',
        beastId: id,
        newStarLevel: 0,
        shardsSpent: 0,
        shardsLeft: 0,
      };
    }
    if (!item.owned) {
      if (item.shards < BEAST_UNLOCK_SHARDS) {
        return {
          ok: false,
          reason: 'not_owned',
          beastId: id,
          newStarLevel: 0,
          shardsSpent: 0,
          shardsLeft: item.shards,
        };
      }
      item.shards -= BEAST_UNLOCK_SHARDS;
      item.owned = true;
      item.starLevel = 1;
      this.autoSlotOnUnlock(id);
      this.save();
      return {
        ok: true,
        beastId: id,
        newStarLevel: 1,
        shardsSpent: BEAST_UNLOCK_SHARDS,
        shardsLeft: item.shards,
      };
    }

    const cost = getBeastStarUpCost(item.starLevel);
    if (cost === null || item.starLevel >= BEAST_MAX_STAR) {
      return {
        ok: false,
        reason: 'max_star',
        beastId: id,
        newStarLevel: item.starLevel,
        shardsSpent: 0,
        shardsLeft: item.shards,
      };
    }
    if (item.shards < cost) {
      return {
        ok: false,
        reason: 'insufficient_shards',
        beastId: id,
        newStarLevel: item.starLevel,
        shardsSpent: 0,
        shardsLeft: item.shards,
      };
    }

    item.shards -= cost;
    item.starLevel = clampStar(item.starLevel + 1);
    this.save();
    return {
      ok: true,
      beastId: id,
      newStarLevel: item.starLevel,
      shardsSpent: cost,
      shardsLeft: item.shards,
    };
  }

  public getRedDotCount(nowMs = Date.now()): number {
    this.ensureToday(nowMs);
    let dots = 0;
    if (this.state.freePullsUsed < BEAST_FREE_DAILY_PULLS) dots += 1;
    if (this.state.talismans > 0) dots += 1;
    for (let i = 0; i < BEAST_ORDER.length; i++) {
      const st = this.state.items[BEAST_ORDER[i]];
      if (st.owned) {
        const cost = getBeastStarUpCost(st.starLevel);
        if (cost !== null && st.shards >= cost) {
          dots += 1;
          break;
        }
      } else if (st.shards >= BEAST_UNLOCK_SHARDS) {
        dots += 1;
        break;
      }
    }
    return dots;
  }

  public reset(nowMs = Date.now()): void {
    this.state = createDefaultState(nowMs);
    this.save();
  }
}

export const beastStore = new GuardianSpiritBeastStore();
