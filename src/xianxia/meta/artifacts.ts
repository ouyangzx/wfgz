import { analytics } from '../../platform/analytics';
import { platform } from '../../platform/minigame';
import { sectMeta } from '../core/sectMeta';

const ARTIFACT_STORAGE_KEY = 'wanfa_artifacts_v1';

export type ArtifactSlotId = 'sword' | 'robe' | 'jade' | 'array' | 'boots' | 'crown';

export type ArtifactQualityId = 'mortal' | 'spirit' | 'mystic' | 'earth' | 'heaven' | 'hongmeng' | 'chaos';

export interface ArtifactQualitySpec {
  id: ArtifactQualityId;
  rankIndex: number;
  label: string;
  shortLabel: string;
  color: string;
  bgTint: string;
  multiplier: number;
  requiredLevel: number;
  ascendStones: number;
  ascendBlueprints: number;
}

export interface ArtifactSlotSpec {
  id: ArtifactSlotId;
  name: string;
  shortName: string;
  icon: string;
  statName: string;
  desc: string;
  formatBonus: (level: number, qualityMult: number) => string;
}

export interface ArtifactSlotState {
  id: ArtifactSlotId;
  level: number;
  quality: ArtifactQualityId;
}

export interface ArtifactCost {
  spiritStones: number;
  blueprints: number;
}

export interface ArtifactCombatBonuses {
  damageMult: number;
  bonusMaxHp: number;
  critChanceBonus: number;
  critDamageBonus: number;
  towerDamageMult: number;
  moveSpeedMult: number;
  /** Additive reaction bonus pct (0 -> 2.00 at Lv.60 Chaos, paired additively with Sect Reaction!). */
  reactionBonusPct: number;
  reactionDamageMult: number;
  totalLevels: number;
  totalQualityRank: number;
  powerScore: number;
}

export interface ArtifactSlotView {
  spec: ArtifactSlotSpec;
  state: ArtifactSlotState;
  qualitySpec: ArtifactQualitySpec;
  nextQualitySpec: ArtifactQualitySpec | null;
  bonusText: string;
  reinforceCost: ArtifactCost | null;
  canReinforce: boolean;
  canAscend: boolean;
  ascendCost: ArtifactCost | null;
}

export interface ArtifactStateSnapshot {
  blueprints: number;
  availableSpiritStones: number;
  slots: ArtifactSlotView[];
  bonuses: ArtifactCombatBonuses;
}

export interface ArtifactUpgradeResult {
  ok: boolean;
  reason?: 'max_level' | 'max_quality' | 'level_too_low' | 'insufficient_stones' | 'insufficient_blueprints';
  slot: ArtifactSlotId;
  action: 'reinforce' | 'ascend';
  newLevel: number;
  newQuality: ArtifactQualityId;
  stonesSpent: number;
  blueprintsSpent: number;
  remainingBlueprints: number;
}

export const ARTIFACT_MAX_LEVEL = 60;
export const ARTIFACT_QUALITY_ORDER: readonly ArtifactQualityId[] = [
  'mortal',
  'spirit',
  'mystic',
  'earth',
  'heaven',
  'hongmeng',
  'chaos',
];

export const ARTIFACT_QUALITIES: Record<ArtifactQualityId, ArtifactQualitySpec> = {
  mortal: {
    id: 'mortal',
    rankIndex: 0,
    label: '凡品法宝',
    shortLabel: '凡品',
    color: '#cbd5e1',
    bgTint: 'rgba(203, 213, 225, 0.14)',
    multiplier: 1.0,
    requiredLevel: 1,
    ascendStones: 0,
    ascendBlueprints: 0,
  },
  spirit: {
    id: 'spirit',
    rankIndex: 1,
    label: '灵品法宝',
    shortLabel: '灵品',
    color: '#4ade80',
    bgTint: 'rgba(74, 222, 128, 0.16)',
    multiplier: 1.2,
    requiredLevel: 6,
    ascendStones: 90,
    ascendBlueprints: 6,
  },
  mystic: {
    id: 'mystic',
    rankIndex: 2,
    label: '玄品法宝',
    shortLabel: '玄品',
    color: '#38bdf8',
    bgTint: 'rgba(56, 189, 248, 0.18)',
    multiplier: 1.44,
    requiredLevel: 12,
    ascendStones: 180,
    ascendBlueprints: 12,
  },
  earth: {
    id: 'earth',
    rankIndex: 3,
    label: '地品法宝',
    shortLabel: '地品',
    color: '#c084fc',
    bgTint: 'rgba(192, 132, 252, 0.2)',
    multiplier: 1.72,
    requiredLevel: 20,
    ascendStones: 340,
    ascendBlueprints: 20,
  },
  heaven: {
    id: 'heaven',
    rankIndex: 4,
    label: '天品法宝',
    shortLabel: '天品',
    color: '#fb923c',
    bgTint: 'rgba(251, 146, 60, 0.22)',
    multiplier: 2.08,
    requiredLevel: 30,
    ascendStones: 620,
    ascendBlueprints: 32,
  },
  hongmeng: {
    id: 'hongmeng',
    rankIndex: 5,
    label: '鸿蒙法宝',
    shortLabel: '鸿蒙',
    color: '#f87171',
    bgTint: 'rgba(248, 113, 113, 0.24)',
    multiplier: 2.5,
    requiredLevel: 42,
    ascendStones: 1080,
    ascendBlueprints: 48,
  },
  chaos: {
    id: 'chaos',
    rankIndex: 6,
    label: '混沌至宝',
    shortLabel: '混沌',
    color: '#fde047',
    bgTint: 'rgba(253, 224, 71, 0.26)',
    multiplier: 3.0,
    requiredLevel: 54,
    ascendStones: 1800,
    ascendBlueprints: 70,
  },
};

// Calibrated to §7.1 & §7.2 D1->D30 caps at Lv.60 Chaos (qMult = 3.0):
// Sword 5.80x (paired with Sect+Beast+Codex+Realm -> 36.4x attack bucket), Robe +1700 HP,
// Jade +38% crit / +155% critDmg, Crown +200% reaction (paired with Sect +120% -> 4.20x reaction bucket).
function calcSwordBonusPct(level: number, qMult: number): number {
  return Number((level * 0.02667 * qMult).toFixed(4));
}
function calcRobeHpBonus(level: number, qMult: number): number {
  return Math.round(level * 9.445 * qMult);
}
function calcJadeCritChance(level: number, qMult: number): number {
  return Math.min(0.38, Number((level * 0.002112 * qMult).toFixed(4)));
}
function calcJadeCritDmg(level: number, qMult: number): number {
  return Math.min(1.55, Number((level * 0.008612 * qMult).toFixed(4)));
}
function calcArrayTowerPct(level: number, qMult: number): number {
  return Number((level * 0.025 * qMult).toFixed(4));
}
function calcBootsSpeedPct(level: number, qMult: number): number {
  return Math.min(0.4, Number((level * 0.0025 * qMult).toFixed(4)));
}
function calcCrownReactionPct(level: number, qMult: number): number {
  return Number((level * 0.01112 * qMult).toFixed(4));
}

export const ARTIFACT_SLOTS: readonly ArtifactSlotSpec[] = [
  {
    id: 'sword',
    name: '本命飞剑',
    shortName: '飞剑',
    icon: '⚔️',
    statName: '全法术攻击',
    desc: '槽位无损继承强化，稳步拔高全部神通基础威能',
    formatBonus: (lv, qm) => `全法术伤害 +${(calcSwordBonusPct(lv, qm) * 100).toFixed(1)}%`,
  },
  {
    id: 'robe',
    name: '九霄道袍',
    shortName: '道袍',
    icon: '👘',
    statName: '气血与护山阵',
    desc: '同步增幅修士气血与青云护山大阵耐久上限',
    formatBonus: (lv, qm) => `护山阵与气血上限 +${calcRobeHpBonus(lv, qm)}`,
  },
  {
    id: 'jade',
    name: '太极玉佩',
    shortName: '玉佩',
    icon: '🧿',
    statName: '会心与暴伤',
    desc: '永久提升全神通会心概率与暴击爆发倍率',
    formatBonus: (lv, qm) =>
      `会心 +${(calcJadeCritChance(lv, qm) * 100).toFixed(1)}% · 暴伤 +${Math.round(calcJadeCritDmg(lv, qm) * 100)}%`,
  },
  {
    id: 'array',
    name: '八卦阵盘',
    shortName: '阵盘',
    icon: '🧭',
    statName: '灵塔奇门威能',
    desc: '强化三系灵塔单体轰击与激光光栅阵法伤害',
    formatBonus: (lv, qm) => `灵塔威能 +${(calcArrayTowerPct(lv, qm) * 100).toFixed(1)}%`,
  },
  {
    id: 'boots',
    name: '御风灵履',
    shortName: '灵履',
    icon: '🥾',
    statName: '御风身法移速',
    desc: '提升战场御风游走速率，更从容闪避大妖红圈',
    formatBonus: (lv, qm) => `御风移速 +${(calcBootsSpeedPct(lv, qm) * 100).toFixed(1)}%`,
  },
  {
    id: 'crown',
    name: '紫府道冠',
    shortName: '道冠',
    icon: '👑',
    statName: '灵脉因果反应',
    desc: '全面放大二百八十八格灵脉场域元素反应威能',
    formatBonus: (lv, qm) => `因果反应伤害 +${(calcCrownReactionPct(lv, qm) * 100).toFixed(1)}%`,
  },
];

export const ARTIFACT_SLOT_MAP: Record<ArtifactSlotId, ArtifactSlotSpec> = {
  sword: ARTIFACT_SLOTS[0],
  robe: ARTIFACT_SLOTS[1],
  jade: ARTIFACT_SLOTS[2],
  array: ARTIFACT_SLOTS[3],
  boots: ARTIFACT_SLOTS[4],
  crown: ARTIFACT_SLOTS[5],
};

interface ArtifactPersist {
  blueprints: number;
  stoneSpendOffset: number;
  slots: Record<ArtifactSlotId, ArtifactSlotState>;
}

interface SectMetaSpendExt {
  spendStones?: (amount: number) => boolean;
}

function clampLevel(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : 1;
  return Math.max(1, Math.min(ARTIFACT_MAX_LEVEL, n));
}

function nonNegInt(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

function isQualityId(v: unknown): v is ArtifactQualityId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(ARTIFACT_QUALITIES, v);
}

function getNextQuality(q: ArtifactQualityId): ArtifactQualitySpec | null {
  const idx = ARTIFACT_QUALITY_ORDER.indexOf(q);
  if (idx < 0 || idx >= ARTIFACT_QUALITY_ORDER.length - 1) return null;
  return ARTIFACT_QUALITIES[ARTIFACT_QUALITY_ORDER[idx + 1]];
}

function defaultState(): ArtifactPersist {
  return {
    blueprints: 12, // Starter endowment so players can immediately experience slot reinforcement
    stoneSpendOffset: 0,
    slots: {
      sword: { id: 'sword', level: 1, quality: 'mortal' },
      robe: { id: 'robe', level: 1, quality: 'mortal' },
      jade: { id: 'jade', level: 1, quality: 'mortal' },
      array: { id: 'array', level: 1, quality: 'mortal' },
      boots: { id: 'boots', level: 1, quality: 'mortal' },
      crown: { id: 'crown', level: 1, quality: 'mortal' },
    },
  };
}

class ArtifactStore {
  private state: ArtifactPersist;
  private readonly cachedBonuses: ArtifactCombatBonuses = {
    damageMult: 1,
    bonusMaxHp: 0,
    critChanceBonus: 0,
    critDamageBonus: 0,
    towerDamageMult: 1,
    moveSpeedMult: 1,
    reactionBonusPct: 0,
    reactionDamageMult: 1,
    totalLevels: 6,
    totalQualityRank: 0,
    powerScore: 0,
  };

  constructor() {
    this.state = this.load();
    this.recomputeBonusesCache();
  }

  private load(): ArtifactPersist {
    const base = defaultState();
    const raw = platform.getStorage<Partial<ArtifactPersist> | null>(ARTIFACT_STORAGE_KEY, null);
    if (!raw || typeof raw !== 'object') {
      platform.setStorage(ARTIFACT_STORAGE_KEY, base);
      return base;
    }

    const rawSlots = (raw.slots ?? {}) as Partial<Record<ArtifactSlotId, Partial<ArtifactSlotState>>>;
    const slots: Record<ArtifactSlotId, ArtifactSlotState> = { ...base.slots };
    for (let i = 0; i < ARTIFACT_SLOTS.length; i++) {
      const id = ARTIFACT_SLOTS[i].id;
      const item = rawSlots[id];
      if (item && typeof item === 'object') {
        slots[id] = {
          id,
          level: clampLevel(item.level),
          quality: isQualityId(item.quality) ? item.quality : 'mortal',
        };
      }
    }

    return {
      blueprints: nonNegInt(raw.blueprints, base.blueprints),
      stoneSpendOffset: nonNegInt(raw.stoneSpendOffset, 0),
      slots,
    };
  }

  private save(): void {
    platform.setStorage(ARTIFACT_STORAGE_KEY, this.state);
    this.recomputeBonusesCache();
  }

  public getAvailableSpiritStones(): number {
    const ext = sectMeta as unknown as SectMetaSpendExt;
    const rawStones = sectMeta.getProfile().spiritStones;
    if (typeof ext.spendStones === 'function') {
      if (this.state.stoneSpendOffset > 0) {
        this.state.stoneSpendOffset = 0;
        platform.setStorage(ARTIFACT_STORAGE_KEY, this.state);
      }
      return rawStones;
    }
    return Math.max(0, rawStones - this.state.stoneSpendOffset);
  }

  private trySpendSpiritStones(amount: number): boolean {
    const need = Math.max(0, Math.floor(amount));
    if (need === 0) return true;
    const ext = sectMeta as unknown as SectMetaSpendExt;
    if (typeof ext.spendStones === 'function') {
      return ext.spendStones(need);
    }
    if (this.getAvailableSpiritStones() < need) return false;
    this.state.stoneSpendOffset += need;
    return true;
  }

  private recomputeBonusesCache(): void {
    const s = this.state.slots;
    const qSword = ARTIFACT_QUALITIES[s.sword.quality];
    const qRobe = ARTIFACT_QUALITIES[s.robe.quality];
    const qJade = ARTIFACT_QUALITIES[s.jade.quality];
    const qArray = ARTIFACT_QUALITIES[s.array.quality];
    const qBoots = ARTIFACT_QUALITIES[s.boots.quality];
    const qCrown = ARTIFACT_QUALITIES[s.crown.quality];

    const totalLevels =
      s.sword.level + s.robe.level + s.jade.level + s.array.level + s.boots.level + s.crown.level;
    const totalQualityRank =
      qSword.rankIndex +
      qRobe.rankIndex +
      qJade.rankIndex +
      qArray.rankIndex +
      qBoots.rankIndex +
      qCrown.rankIndex;

    this.cachedBonuses.damageMult = Number((1 + calcSwordBonusPct(s.sword.level, qSword.multiplier)).toFixed(4));
    this.cachedBonuses.bonusMaxHp = calcRobeHpBonus(s.robe.level, qRobe.multiplier);
    this.cachedBonuses.critChanceBonus = calcJadeCritChance(s.jade.level, qJade.multiplier);
    this.cachedBonuses.critDamageBonus = calcJadeCritDmg(s.jade.level, qJade.multiplier);
    this.cachedBonuses.towerDamageMult = Number((1 + calcArrayTowerPct(s.array.level, qArray.multiplier)).toFixed(4));
    this.cachedBonuses.moveSpeedMult = Number((1 + calcBootsSpeedPct(s.boots.level, qBoots.multiplier)).toFixed(4));
    const crownPct = calcCrownReactionPct(s.crown.level, qCrown.multiplier);
    this.cachedBonuses.reactionBonusPct = crownPct;
    this.cachedBonuses.reactionDamageMult = Number((1 + crownPct).toFixed(4));
    this.cachedBonuses.totalLevels = totalLevels;
    this.cachedBonuses.totalQualityRank = totalQualityRank;
    this.cachedBonuses.powerScore = Math.round((totalLevels - 6) * 28 + totalQualityRank * 145);
  }

  /** Zero-GC cached combat bonuses for progression.ts & engine.ts */
  public computeBonuses(): Readonly<ArtifactCombatBonuses> {
    return this.cachedBonuses;
  }

  public getBlueprints(): number {
    return this.state.blueprints;
  }

  public grantBlueprints(amount: number): number {
    const delta = Math.max(0, Math.floor(amount));
    if (delta > 0) {
      this.state.blueprints += delta;
      this.save();
    }
    return this.state.blueprints;
  }

  public getReinforceCost(slot: ArtifactSlotId): ArtifactCost | null {
    const cur = this.state.slots[slot];
    if (!cur || cur.level >= ARTIFACT_MAX_LEVEL) return null;
    const lv = cur.level;
    return {
      spiritStones: Math.round(22 + lv * 14 + Math.pow(lv, 1.72) * 1.1),
      blueprints: Math.max(1, Math.floor(1 + lv * 0.32)),
    };
  }

  public getAscendCost(slot: ArtifactSlotId): { cost: ArtifactCost; nextQuality: ArtifactQualitySpec } | null {
    const cur = this.state.slots[slot];
    if (!cur) return null;
    const nextQ = getNextQuality(cur.quality);
    if (!nextQ) return null;
    return {
      nextQuality: nextQ,
      cost: {
        spiritStones: nextQ.ascendStones,
        blueprints: nextQ.ascendBlueprints,
      },
    };
  }

  public reinforceSlot(slot: ArtifactSlotId): ArtifactUpgradeResult {
    const cur = this.state.slots[slot];
    const cost = this.getReinforceCost(slot);
    if (!cur || !cost) {
      return {
        ok: false,
        reason: 'max_level',
        slot,
        action: 'reinforce',
        newLevel: cur?.level ?? 1,
        newQuality: cur?.quality ?? 'mortal',
        stonesSpent: 0,
        blueprintsSpent: 0,
        remainingBlueprints: this.state.blueprints,
      };
    }
    if (this.state.blueprints < cost.blueprints) {
      return {
        ok: false,
        reason: 'insufficient_blueprints',
        slot,
        action: 'reinforce',
        newLevel: cur.level,
        newQuality: cur.quality,
        stonesSpent: 0,
        blueprintsSpent: 0,
        remainingBlueprints: this.state.blueprints,
      };
    }
    if (this.getAvailableSpiritStones() < cost.spiritStones) {
      return {
        ok: false,
        reason: 'insufficient_stones',
        slot,
        action: 'reinforce',
        newLevel: cur.level,
        newQuality: cur.quality,
        stonesSpent: 0,
        blueprintsSpent: 0,
        remainingBlueprints: this.state.blueprints,
      };
    }

    const powerBefore = this.cachedBonuses.powerScore;
    if (!this.trySpendSpiritStones(cost.spiritStones)) {
      return {
        ok: false,
        reason: 'insufficient_stones',
        slot,
        action: 'reinforce',
        newLevel: cur.level,
        newQuality: cur.quality,
        stonesSpent: 0,
        blueprintsSpent: 0,
        remainingBlueprints: this.state.blueprints,
      };
    }

    this.state.blueprints -= cost.blueprints;
    cur.level += 1;
    this.save();

    analytics.track('meta_upgrade', {
      system: 'artifact',
      item_id: `artifact_${slot}_lv${cur.level}`,
      cost_currency: cost.spiritStones,
      power_before: powerBefore,
      power_after: this.cachedBonuses.powerScore,
    });

    return {
      ok: true,
      slot,
      action: 'reinforce',
      newLevel: cur.level,
      newQuality: cur.quality,
      stonesSpent: cost.spiritStones,
      blueprintsSpent: cost.blueprints,
      remainingBlueprints: this.state.blueprints,
    };
  }

  public ascendSlot(slot: ArtifactSlotId): ArtifactUpgradeResult {
    const cur = this.state.slots[slot];
    const asc = this.getAscendCost(slot);
    if (!cur || !asc) {
      return {
        ok: false,
        reason: 'max_quality',
        slot,
        action: 'ascend',
        newLevel: cur?.level ?? 1,
        newQuality: cur?.quality ?? 'chaos',
        stonesSpent: 0,
        blueprintsSpent: 0,
        remainingBlueprints: this.state.blueprints,
      };
    }
    if (cur.level < asc.nextQuality.requiredLevel) {
      return {
        ok: false,
        reason: 'level_too_low',
        slot,
        action: 'ascend',
        newLevel: cur.level,
        newQuality: cur.quality,
        stonesSpent: 0,
        blueprintsSpent: 0,
        remainingBlueprints: this.state.blueprints,
      };
    }
    if (this.state.blueprints < asc.cost.blueprints) {
      return {
        ok: false,
        reason: 'insufficient_blueprints',
        slot,
        action: 'ascend',
        newLevel: cur.level,
        newQuality: cur.quality,
        stonesSpent: 0,
        blueprintsSpent: 0,
        remainingBlueprints: this.state.blueprints,
      };
    }
    if (this.getAvailableSpiritStones() < asc.cost.spiritStones) {
      return {
        ok: false,
        reason: 'insufficient_stones',
        slot,
        action: 'ascend',
        newLevel: cur.level,
        newQuality: cur.quality,
        stonesSpent: 0,
        blueprintsSpent: 0,
        remainingBlueprints: this.state.blueprints,
      };
    }

    const powerBefore = this.cachedBonuses.powerScore;
    if (!this.trySpendSpiritStones(asc.cost.spiritStones)) {
      return {
        ok: false,
        reason: 'insufficient_stones',
        slot,
        action: 'ascend',
        newLevel: cur.level,
        newQuality: cur.quality,
        stonesSpent: 0,
        blueprintsSpent: 0,
        remainingBlueprints: this.state.blueprints,
      };
    }

    this.state.blueprints -= asc.cost.blueprints;
    cur.quality = asc.nextQuality.id;
    this.save();

    analytics.track('meta_upgrade', {
      system: 'artifact',
      item_id: `artifact_${slot}_ascend_${cur.quality}`,
      cost_currency: asc.cost.spiritStones,
      power_before: powerBefore,
      power_after: this.cachedBonuses.powerScore,
    });

    return {
      ok: true,
      slot,
      action: 'ascend',
      newLevel: cur.level,
      newQuality: cur.quality,
      stonesSpent: asc.cost.spiritStones,
      blueprintsSpent: asc.cost.blueprints,
      remainingBlueprints: this.state.blueprints,
    };
  }

  public getSnapshot(): ArtifactStateSnapshot {
    const availStones = this.getAvailableSpiritStones();
    const bp = this.state.blueprints;
    const slots: ArtifactSlotView[] = ARTIFACT_SLOTS.map((spec) => {
      const st = this.state.slots[spec.id];
      const qSpec = ARTIFACT_QUALITIES[st.quality];
      const asc = this.getAscendCost(spec.id);
      const reinforceCost = this.getReinforceCost(spec.id);
      const canReinforce = Boolean(reinforceCost && availStones >= reinforceCost.spiritStones && bp >= reinforceCost.blueprints);
      const canAscend = Boolean(
        asc &&
          st.level >= asc.nextQuality.requiredLevel &&
          availStones >= asc.cost.spiritStones &&
          bp >= asc.cost.blueprints
      );

      return {
        spec,
        state: { ...st },
        qualitySpec: qSpec,
        nextQualitySpec: asc?.nextQuality ?? null,
        bonusText: spec.formatBonus(st.level, qSpec.multiplier),
        reinforceCost,
        canReinforce,
        canAscend,
        ascendCost: asc?.cost ?? null,
      };
    });

    return {
      blueprints: bp,
      availableSpiritStones: availStones,
      slots,
      bonuses: { ...this.cachedBonuses },
    };
  }

  public getRedDotCount(): number {
    const snap = this.getSnapshot();
    let count = 0;
    for (let i = 0; i < snap.slots.length; i++) {
      if (snap.slots[i].canAscend || snap.slots[i].canReinforce) {
        count += 1;
        break; // Cap aggregate red dot contribution at 1 crisp badge for artifacts
      }
    }
    return count;
  }

  public reset(): void {
    this.state = defaultState();
    this.save();
  }
}

export const artifactStore = new ArtifactStore();
