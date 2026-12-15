import { platform } from '../../platform/minigame';
import { STAGE_CATALOG, resolveCanonicalStageId } from '../content/stages30';

export type SectTalentId =
  | 'sword_body'
  | 'gate_ward'
  | 'qi_flow'
  | 'element_mastery'
  | 'tower_craft'
  | 'dao_insight';

export const SECT_META_STORAGE_KEY = 'wanfa_sect_meta_v1';
/** Expanded from Lv.5 -> Lv.30 (6 cultivation tiers × 5 sub-levels) for D1-D30 long-term progression (§7.1). */
export const SECT_TALENT_MAX_LEVEL = 30;

function buildTalentCosts(): readonly number[] {
  const starter = [30, 65, 110, 175, 260];
  const costs: number[] = [...starter];
  for (let lv = 5; lv < SECT_TALENT_MAX_LEVEL; lv++) {
    const prev = costs[lv - 1];
    const step = lv < 12 ? 1.18 : lv < 20 ? 1.15 : 1.13;
    costs.push(Math.round((prev * step) / 5) * 5);
  }
  return costs;
}

export const SECT_TALENT_COSTS: readonly number[] = buildTalentCosts();

export const SECT_TIER_LABELS: readonly string[] = [
  '炼气篇',
  '筑基篇',
  '金丹篇',
  '元婴篇',
  '化神篇',
  '大乘篇',
];

export function getSectTalentTierLabel(level: number): string {
  const idx = Math.min(SECT_TIER_LABELS.length - 1, Math.floor(Math.max(0, level) / 5));
  return SECT_TIER_LABELS[idx];
}

export interface SectTalentSpec {
  id: SectTalentId;
  name: string;
  icon: string;
  accent: string;
  maxLevel: number;
  costs: readonly number[];
  desc: string;
  formatBonus: (level: number) => string;
  formatNextBonus: (level: number) => string;
}

export interface SectProfile {
  spiritStones: number;
  totalStonesEarned: number;
  runsPlayed: number;
  bestWave: number;
  bestKills: number;
  totalKills: number;
  totalBossKills: number;
  bestCausalCombo: number;
  unlockedStageIndex: number;
  clearedStageIds: string[];
  stageBestStars: Record<string, number>;
  talents: Record<SectTalentId, number>;
}

export interface VictoryRecordResult {
  earnedStones: number;
  firstClearBonus: number;
  totalRewardStones: number;
  totalStones: number;
  isFirstClear: boolean;
  unlockedNextStage: boolean;
  bestStars: number;
}

export interface SectBonuses {
  /** Additive attack bonus pct (0 -> 1.80 at Lv.30 => 2.80x standalone). */
  damageBonusPct: number;
  damageMult: number;
  bonusMaxHp: number;
  cooldownMult: number;
  /** Additive reaction bonus pct (0 -> 1.20 at Lv.30 => 2.20x standalone). */
  reactionBonusPct: number;
  reactionDamageMult: number;
  bonusTowerCharges: number;
  towerDurationMult: number;
  bonusFreeForges: number;
  bonusFreeRerolls: number;
}

export interface TalentUpgradeResult {
  ok: boolean;
  reason?: 'max_level' | 'insufficient_stones';
  id: SectTalentId;
  newLevel: number;
  costPaid: number;
  remainingStones: number;
}

export interface RunRecordResult {
  earnedStones: number;
  totalStones: number;
  isNewBestWave: boolean;
  isNewBestKills: boolean;
}

/** Piecewise smooth formulas: preserve punchy Lv.1-5 D1 feel while hitting exact §7.1 Lv.30 targets! */
export function calcSectSwordBonusPct(lv: number): number {
  const safe = Math.max(0, Math.min(SECT_TALENT_MAX_LEVEL, Math.floor(lv)));
  const early = Math.min(5, safe) * 0.08; // Lv.5 = +40%
  const late = Math.max(0, safe - 5) * 0.056; // Lv.30 = +40% + 140% = +180% (2.80x)
  return Number((early + late).toFixed(4));
}

export function calcSectGateHpBonus(lv: number): number {
  const safe = Math.max(0, Math.min(SECT_TALENT_MAX_LEVEL, Math.floor(lv)));
  return Math.min(5, safe) * 25 + Math.max(0, safe - 5) * 19; // Lv.5 = +125, Lv.30 = +600
}

export function calcSectCooldownReduction(lv: number): number {
  const safe = Math.max(0, Math.min(SECT_TALENT_MAX_LEVEL, Math.floor(lv)));
  const early = Math.min(5, safe) * 0.016; // Lv.5 = -8%
  const late = Math.max(0, safe - 5) * 0.0048; // Lv.30 = -20% (0.80x)
  return Number(Math.min(0.2, early + late).toFixed(4));
}

export function calcSectReactionBonusPct(lv: number): number {
  const safe = Math.max(0, Math.min(SECT_TALENT_MAX_LEVEL, Math.floor(lv)));
  const early = Math.min(5, safe) * 0.08; // Lv.5 = +40%
  const late = Math.max(0, safe - 5) * 0.032; // Lv.30 = +120% (2.20x)
  return Number((early + late).toFixed(4));
}

function towerBonusAt(lv: number): number {
  return (lv >= 1 ? 1 : 0) + (lv >= 5 ? 1 : 0) + (lv >= 12 ? 1 : 0) + (lv >= 20 ? 1 : 0) + (lv >= 30 ? 1 : 0);
}

function forgeBonusAt(lv: number): number {
  return (lv >= 1 ? 1 : 0) + (lv >= 8 ? 1 : 0) + (lv >= 18 ? 1 : 0) + (lv >= 28 ? 1 : 0);
}

function rerollBonusAt(lv: number): number {
  return (lv >= 2 ? 1 : 0) + (lv >= 10 ? 1 : 0) + (lv >= 20 ? 1 : 0) + (lv >= 30 ? 1 : 0);
}

export const SECT_TALENTS: SectTalentSpec[] = [
  {
    id: 'sword_body',
    name: '剑元淬体',
    icon: '⚔️',
    accent: '#fbbf24',
    maxLevel: SECT_TALENT_MAX_LEVEL,
    costs: SECT_TALENT_COSTS,
    desc: '全法术攻击底盘永久提升（满级 +180%）',
    formatBonus: (lv) => `全法术伤害 +${(calcSectSwordBonusPct(lv) * 100).toFixed(1)}%`,
    formatNextBonus: (lv) => `全法术伤害 +${(calcSectSwordBonusPct(lv + 1) * 100).toFixed(1)}%`,
  },
  {
    id: 'gate_ward',
    name: '护山金阵',
    icon: '⛩️',
    accent: '#34d399',
    maxLevel: SECT_TALENT_MAX_LEVEL,
    costs: SECT_TALENT_COSTS,
    desc: '护山大阵与修士气血上限永久提升（满级 +600）',
    formatBonus: (lv) => `护山阵/气血上限 +${calcSectGateHpBonus(lv)}`,
    formatNextBonus: (lv) => `护山阵/气血上限 +${calcSectGateHpBonus(lv + 1)}`,
  },
  {
    id: 'qi_flow',
    name: '灵脉通玄',
    icon: '⚡',
    accent: '#c084fc',
    maxLevel: SECT_TALENT_MAX_LEVEL,
    costs: SECT_TALENT_COSTS,
    desc: '全法术施放调息永久缩短（满级 -20%）',
    formatBonus: (lv) => `全法术冷却 -${(calcSectCooldownReduction(lv) * 100).toFixed(1)}%`,
    formatNextBonus: (lv) => `全法术冷却 -${(calcSectCooldownReduction(lv + 1) * 100).toFixed(1)}%`,
  },
  {
    id: 'element_mastery',
    name: '五行共鸣',
    icon: '❄️',
    accent: '#38bdf8',
    maxLevel: SECT_TALENT_MAX_LEVEL,
    costs: SECT_TALENT_COSTS,
    desc: '288 格灵脉场域与三轨元素反应威能提升（满级 +120%）',
    formatBonus: (lv) => `场域/反应伤害 +${(calcSectReactionBonusPct(lv) * 100).toFixed(1)}%`,
    formatNextBonus: (lv) => `场域/反应伤害 +${(calcSectReactionBonusPct(lv + 1) * 100).toFixed(1)}%`,
  },
  {
    id: 'tower_craft',
    name: '奇门藏塔',
    icon: '🏯',
    accent: '#f472b6',
    maxLevel: SECT_TALENT_MAX_LEVEL,
    costs: SECT_TALENT_COSTS,
    desc: '1/5/12/20/30 重开局灵塔 +1，每重灵塔存续 +4%',
    formatBonus: (lv) => `开局灵塔 +${towerBonusAt(lv)} · 存续 +${lv * 4}%`,
    formatNextBonus: (lv) => `开局灵塔 +${towerBonusAt(lv + 1)} · 存续 +${(lv + 1) * 4}%`,
  },
  {
    id: 'dao_insight',
    name: '悟道灵根',
    icon: '☯️',
    accent: '#fde047',
    maxLevel: SECT_TALENT_MAX_LEVEL,
    costs: SECT_TALENT_COSTS,
    desc: '提升开局免费万法参悟与免费换一批次数',
    formatBonus: (lv) => `免费参悟 +${forgeBonusAt(lv)} · 免费换一批 +${rerollBonusAt(lv)}`,
    formatNextBonus: (lv) => `免费参悟 +${forgeBonusAt(lv + 1)} · 免费换一批 +${rerollBonusAt(lv + 1)}`,
  },
];

function defaultTalents(): Record<SectTalentId, number> {
  return {
    sword_body: 0,
    gate_ward: 0,
    qi_flow: 0,
    element_mastery: 0,
    tower_craft: 0,
    dao_insight: 0,
  };
}

function defaultProfile(): SectProfile {
  return {
    spiritStones: 60, // Starter sect endowment so players can experience an upgrade immediately
    totalStonesEarned: 60,
    runsPlayed: 0,
    bestWave: 1,
    bestKills: 0,
    totalKills: 0,
    totalBossKills: 0,
    bestCausalCombo: 0,
    unlockedStageIndex: 0,
    clearedStageIds: [],
    stageBestStars: {},
    talents: defaultTalents(),
  };
}

function clampTalentLevel(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : 0;
  return Math.max(0, Math.min(SECT_TALENT_MAX_LEVEL, n));
}

function nonNegInt(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

class SectMetaStore {
  private profile: SectProfile;

  constructor() {
    this.profile = this.load();
  }

  private load(): SectProfile {
    const base = defaultProfile();
    const raw = platform.getStorage<Partial<SectProfile> | null>(SECT_META_STORAGE_KEY, null);
    if (!raw || typeof raw !== 'object') {
      return base;
    }
    const rawTalents = (raw.talents ?? {}) as Partial<Record<SectTalentId, unknown>>;
    const clearedStageIds = Array.isArray(raw.clearedStageIds)
      ? Array.from(
          new Set(
            raw.clearedStageIds
              .filter((s): s is string => typeof s === 'string' && s.length > 0)
              .map((s) => resolveCanonicalStageId(s))
          )
        )
      : [];
    const stageBestStars: Record<string, number> = {};
    if (raw.stageBestStars && typeof raw.stageBestStars === 'object') {
      for (const [k, v] of Object.entries(raw.stageBestStars as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
          const canon = resolveCanonicalStageId(k);
          stageBestStars[canon] = Math.max(stageBestStars[canon] ?? 0, Math.min(3, Math.max(1, Math.floor(v))));
        }
      }
    }

    // Legacy 6-stage save migration: if a veteran cleared e.g. stage_magma (now Ch.6 idx 5), preserve unlock!
    let highestClearedIdx = -1;
    for (let i = 0; i < clearedStageIds.length; i++) {
      const idx = STAGE_CATALOG.findIndex((s) => s.id === clearedStageIds[i]);
      if (idx > highestClearedIdx) highestClearedIdx = idx;
    }
    const maxStageIdx = Math.max(0, STAGE_CATALOG.length - 1);
    const unlockedStageIndex = Math.min(
      maxStageIdx,
      Math.max(nonNegInt(raw.unlockedStageIndex, 0), highestClearedIdx + 1)
    );

    return {
      spiritStones: nonNegInt(raw.spiritStones, base.spiritStones),
      totalStonesEarned: nonNegInt(raw.totalStonesEarned, base.totalStonesEarned),
      runsPlayed: nonNegInt(raw.runsPlayed, 0),
      bestWave: Math.max(1, nonNegInt(raw.bestWave, 1)),
      bestKills: nonNegInt(raw.bestKills, 0),
      totalKills: nonNegInt(raw.totalKills, 0),
      totalBossKills: nonNegInt(raw.totalBossKills, 0),
      bestCausalCombo: nonNegInt(raw.bestCausalCombo, 0),
      unlockedStageIndex,
      clearedStageIds,
      stageBestStars,
      talents: {
        sword_body: clampTalentLevel(rawTalents.sword_body),
        gate_ward: clampTalentLevel(rawTalents.gate_ward),
        qi_flow: clampTalentLevel(rawTalents.qi_flow),
        element_mastery: clampTalentLevel(rawTalents.element_mastery),
        tower_craft: clampTalentLevel(rawTalents.tower_craft),
        dao_insight: clampTalentLevel(rawTalents.dao_insight),
      },
    };
  }

  private save(): void {
    platform.setStorage(SECT_META_STORAGE_KEY, this.profile);
  }

  public getProfile(): SectProfile {
    return {
      ...this.profile,
      clearedStageIds: [...this.profile.clearedStageIds],
      stageBestStars: { ...this.profile.stageBestStars },
      talents: { ...this.profile.talents },
    };
  }

  /** Highest cleared 1-based mainline chapter (0 if none cleared yet). */
  public getHighestClearedChapter(): number {
    let highest = 0;
    for (let i = 0; i < this.profile.clearedStageIds.length; i++) {
      const found = STAGE_CATALOG.find((s) => s.id === this.profile.clearedStageIds[i]);
      if (found && found.chapter > highest) highest = found.chapter;
    }
    return highest;
  }

  public computeBonuses(): SectBonuses {
    const t = this.profile.talents;
    const damageBonusPct = calcSectSwordBonusPct(t.sword_body);
    const reactionBonusPct = calcSectReactionBonusPct(t.element_mastery);
    return {
      damageBonusPct,
      damageMult: Number((1 + damageBonusPct).toFixed(4)),
      bonusMaxHp: calcSectGateHpBonus(t.gate_ward),
      cooldownMult: Number(Math.max(0.8, 1 - calcSectCooldownReduction(t.qi_flow)).toFixed(4)),
      reactionBonusPct,
      reactionDamageMult: Number((1 + reactionBonusPct).toFixed(4)),
      bonusTowerCharges: towerBonusAt(t.tower_craft),
      towerDurationMult: Number((1 + t.tower_craft * 0.04).toFixed(4)),
      bonusFreeForges: forgeBonusAt(t.dao_insight),
      bonusFreeRerolls: rerollBonusAt(t.dao_insight),
    };
  }

  public calculateRunStones(kills: number, wave: number, bossKills: number): number {
    const safeKills = Math.max(0, Math.floor(kills));
    const safeWave = Math.max(1, Math.floor(wave));
    const safeBoss = Math.max(0, Math.floor(bossKills));
    return Math.max(12, Math.floor(safeKills * 0.22) + safeWave * 14 + safeBoss * 35);
  }

  public grantStones(amount: number): number {
    const delta = Math.max(0, Math.floor(amount));
    if (delta > 0) {
      this.profile.spiritStones += delta;
      this.profile.totalStonesEarned += delta;
      this.save();
    }
    return this.profile.spiritStones;
  }

  public spendStones(amount: number): boolean {
    const cost = Math.max(0, Math.floor(amount));
    if (cost === 0) return true;
    if (!Number.isFinite(amount) || this.profile.spiritStones < cost) return false;
    this.profile.spiritStones -= cost;
    this.save();
    return true;
  }

  public getTalentCost(id: SectTalentId): number | null {
    const cur = this.profile.talents[id] ?? 0;
    if (cur >= SECT_TALENT_MAX_LEVEL) return null;
    return SECT_TALENT_COSTS[cur] ?? null;
  }

  public upgradeTalent(id: SectTalentId): TalentUpgradeResult {
    const cur = this.profile.talents[id] ?? 0;
    const cost = this.getTalentCost(id);
    if (cost === null || cur >= SECT_TALENT_MAX_LEVEL) {
      return {
        ok: false,
        reason: 'max_level',
        id,
        newLevel: cur,
        costPaid: 0,
        remainingStones: this.profile.spiritStones,
      };
    }
    if (this.profile.spiritStones < cost) {
      return {
        ok: false,
        reason: 'insufficient_stones',
        id,
        newLevel: cur,
        costPaid: 0,
        remainingStones: this.profile.spiritStones,
      };
    }

    this.profile.spiritStones -= cost;
    this.profile.talents[id] = cur + 1;
    this.save();
    return {
      ok: true,
      id,
      newLevel: cur + 1,
      costPaid: cost,
      remainingStones: this.profile.spiritStones,
    };
  }

  public recordRun(
    kills: number,
    wave: number,
    bossKills: number,
    maxCausalCombo: number
  ): RunRecordResult {
    const safeKills = Math.max(0, Math.floor(kills));
    const safeWave = Math.max(1, Math.floor(wave));
    const safeBoss = Math.max(0, Math.floor(bossKills));
    const safeCombo = Math.max(0, Math.floor(maxCausalCombo));

    const isNewBestWave = safeWave > this.profile.bestWave;
    const isNewBestKills = safeKills > this.profile.bestKills;
    const earnedStones = this.calculateRunStones(safeKills, safeWave, safeBoss);

    this.profile.runsPlayed += 1;
    this.profile.totalKills += safeKills;
    this.profile.totalBossKills += safeBoss;
    if (isNewBestWave) this.profile.bestWave = safeWave;
    if (isNewBestKills) this.profile.bestKills = safeKills;
    if (safeCombo > this.profile.bestCausalCombo) {
      this.profile.bestCausalCombo = safeCombo;
    }
    this.profile.spiritStones += earnedStones;
    this.profile.totalStonesEarned += earnedStones;
    this.save();

    return {
      earnedStones,
      totalStones: this.profile.spiritStones,
      isNewBestWave,
      isNewBestKills,
    };
  }

  public recordVictory(
    stageId: string,
    stageIndex: number,
    stars: number,
    kills: number,
    wave: number,
    bossKills: number,
    maxCausalCombo: number,
    firstClearBonus: number,
    rewardMult = 1.0
  ): VictoryRecordResult {
    const canonId = resolveCanonicalStageId(stageId);
    const safeKills = Math.max(0, Math.floor(kills));
    const safeWave = Math.max(1, Math.floor(wave));
    const safeBoss = Math.max(0, Math.floor(bossKills));
    const safeCombo = Math.max(0, Math.floor(maxCausalCombo));
    const clampedStars = Math.max(1, Math.min(3, Math.floor(stars)));

    const isFirstClear = !this.profile.clearedStageIds.includes(canonId);
    const actualFirstClear = isFirstClear ? Math.max(0, Math.floor(firstClearBonus)) : 0;
    const baseEarned = Math.round(
      this.calculateRunStones(safeKills, safeWave, safeBoss) * Math.max(1, rewardMult)
    );
    const totalRewardStones = baseEarned + actualFirstClear;

    this.profile.runsPlayed += 1;
    this.profile.totalKills += safeKills;
    this.profile.totalBossKills += safeBoss;
    if (safeWave > this.profile.bestWave) this.profile.bestWave = safeWave;
    if (safeKills > this.profile.bestKills) this.profile.bestKills = safeKills;
    if (safeCombo > this.profile.bestCausalCombo) this.profile.bestCausalCombo = safeCombo;

    if (isFirstClear) {
      this.profile.clearedStageIds.push(canonId);
    }
    const prevStars = this.profile.stageBestStars[canonId] ?? 0;
    const bestStars = Math.max(prevStars, clampedStars);
    this.profile.stageBestStars[canonId] = bestStars;

    const prevUnlocked = this.profile.unlockedStageIndex;
    const nextIdx = Math.min(STAGE_CATALOG.length - 1, stageIndex + 1);
    if (nextIdx > this.profile.unlockedStageIndex) {
      this.profile.unlockedStageIndex = nextIdx;
    }
    const unlockedNextStage = this.profile.unlockedStageIndex > prevUnlocked;

    this.profile.spiritStones += totalRewardStones;
    this.profile.totalStonesEarned += totalRewardStones;
    this.save();

    return {
      earnedStones: baseEarned,
      firstClearBonus: actualFirstClear,
      totalRewardStones,
      totalStones: this.profile.spiritStones,
      isFirstClear,
      unlockedNextStage,
      bestStars,
    };
  }

  public resetProfile(): void {
    this.profile = defaultProfile();
    this.save();
  }
}

export const sectMeta = new SectMetaStore();
