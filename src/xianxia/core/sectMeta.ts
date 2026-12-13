import { platform } from '../../platform/minigame';

export type SectTalentId =
  | 'sword_body'
  | 'gate_ward'
  | 'qi_flow'
  | 'element_mastery'
  | 'tower_craft'
  | 'dao_insight';

export const SECT_META_STORAGE_KEY = 'wanfa_sect_meta_v1';
export const SECT_TALENT_MAX_LEVEL = 5;
export const SECT_TALENT_COSTS: readonly number[] = [30, 65, 110, 175, 260];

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
  damageMult: number;
  bonusMaxHp: number;
  cooldownMult: number;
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

function towerBonusAt(lv: number): number {
  return (lv >= 1 ? 1 : 0) + (lv >= 3 ? 1 : 0) + (lv >= 5 ? 1 : 0);
}

function forgeBonusAt(lv: number): number {
  return (lv >= 1 ? 1 : 0) + (lv >= 4 ? 1 : 0);
}

function rerollBonusAt(lv: number): number {
  return (lv >= 2 ? 1 : 0) + (lv >= 5 ? 1 : 0);
}

export const SECT_TALENTS: SectTalentSpec[] = [
  {
    id: 'sword_body',
    name: '剑元淬体',
    icon: '⚔️',
    accent: '#fbbf24',
    maxLevel: SECT_TALENT_MAX_LEVEL,
    costs: SECT_TALENT_COSTS,
    desc: '全法术基础伤害每级永久 +8%',
    formatBonus: (lv) => `全法术伤害 +${lv * 8}%`,
    formatNextBonus: (lv) => `全法术伤害 +${(lv + 1) * 8}%`,
  },
  {
    id: 'gate_ward',
    name: '护山金阵',
    icon: '⛩️',
    accent: '#34d399',
    maxLevel: SECT_TALENT_MAX_LEVEL,
    costs: SECT_TALENT_COSTS,
    desc: '护山阵与修士气血上限每级永久 +25',
    formatBonus: (lv) => `护山阵/气血上限 +${lv * 25}`,
    formatNextBonus: (lv) => `护山阵/气血上限 +${(lv + 1) * 25}`,
  },
  {
    id: 'qi_flow',
    name: '灵脉通玄',
    icon: '⚡',
    accent: '#c084fc',
    maxLevel: SECT_TALENT_MAX_LEVEL,
    costs: SECT_TALENT_COSTS,
    desc: '全法术施放冷却每级永久 -4%',
    formatBonus: (lv) => `全法术冷却 -${lv * 4}%`,
    formatNextBonus: (lv) => `全法术冷却 -${(lv + 1) * 4}%`,
  },
  {
    id: 'element_mastery',
    name: '五行共鸣',
    icon: '❄️',
    accent: '#38bdf8',
    maxLevel: SECT_TALENT_MAX_LEVEL,
    costs: SECT_TALENT_COSTS,
    desc: '288 格灵脉场域与元素反应伤害每级 +10%',
    formatBonus: (lv) => `场域/反应伤害 +${lv * 10}%`,
    formatNextBonus: (lv) => `场域/反应伤害 +${(lv + 1) * 10}%`,
  },
  {
    id: 'tower_craft',
    name: '奇门藏塔',
    icon: '🏯',
    accent: '#f472b6',
    maxLevel: SECT_TALENT_MAX_LEVEL,
    costs: SECT_TALENT_COSTS,
    desc: 'Lv1/3/5 开局灵塔 +1，每级灵塔存续 +12%',
    formatBonus: (lv) => `开局灵塔 +${towerBonusAt(lv)} · 存续 +${lv * 12}%`,
    formatNextBonus: (lv) => `开局灵塔 +${towerBonusAt(lv + 1)} · 存续 +${(lv + 1) * 12}%`,
  },
  {
    id: 'dao_insight',
    name: '悟道灵根',
    icon: '☯️',
    accent: '#fde047',
    maxLevel: SECT_TALENT_MAX_LEVEL,
    costs: SECT_TALENT_COSTS,
    desc: 'Lv1/4 开局免费创法 +1，Lv2/5 免费换一批 +1',
    formatBonus: (lv) => `免费创法 +${forgeBonusAt(lv)} · 免费换一批 +${rerollBonusAt(lv)}`,
    formatNextBonus: (lv) => `免费创法 +${forgeBonusAt(lv + 1)} · 免费换一批 +${rerollBonusAt(lv + 1)}`,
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
      ? raw.clearedStageIds.filter((s): s is string => typeof s === 'string' && s.length > 0)
      : [];
    const stageBestStars: Record<string, number> = {};
    if (raw.stageBestStars && typeof raw.stageBestStars === 'object') {
      for (const [k, v] of Object.entries(raw.stageBestStars as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
          stageBestStars[k] = Math.min(3, Math.max(1, Math.floor(v)));
        }
      }
    }
    return {
      spiritStones: nonNegInt(raw.spiritStones, base.spiritStones),
      totalStonesEarned: nonNegInt(raw.totalStonesEarned, base.totalStonesEarned),
      runsPlayed: nonNegInt(raw.runsPlayed, 0),
      bestWave: Math.max(1, nonNegInt(raw.bestWave, 1)),
      bestKills: nonNegInt(raw.bestKills, 0),
      totalKills: nonNegInt(raw.totalKills, 0),
      totalBossKills: nonNegInt(raw.totalBossKills, 0),
      bestCausalCombo: nonNegInt(raw.bestCausalCombo, 0),
      unlockedStageIndex: nonNegInt(raw.unlockedStageIndex, 0),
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

  public computeBonuses(): SectBonuses {
    const t = this.profile.talents;
    return {
      damageMult: 1 + t.sword_body * 0.08,
      bonusMaxHp: t.gate_ward * 25,
      cooldownMult: Math.max(0.75, 1 - t.qi_flow * 0.04),
      reactionDamageMult: 1 + t.element_mastery * 0.1,
      bonusTowerCharges: towerBonusAt(t.tower_craft),
      towerDurationMult: 1 + t.tower_craft * 0.12,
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
    const safeKills = Math.max(0, Math.floor(kills));
    const safeWave = Math.max(1, Math.floor(wave));
    const safeBoss = Math.max(0, Math.floor(bossKills));
    const safeCombo = Math.max(0, Math.floor(maxCausalCombo));
    const clampedStars = Math.max(1, Math.min(3, Math.floor(stars)));

    const isFirstClear = !this.profile.clearedStageIds.includes(stageId);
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
      this.profile.clearedStageIds.push(stageId);
    }
    const prevStars = this.profile.stageBestStars[stageId] ?? 0;
    const bestStars = Math.max(prevStars, clampedStars);
    this.profile.stageBestStars[stageId] = bestStars;

    const prevUnlocked = this.profile.unlockedStageIndex;
    const nextIdx = stageIndex + 1;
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
