import { analytics } from '../../platform/analytics';
import { getLocalDateKey, platform } from '../../platform/minigame';
import { BOSS_SEQUENCE } from '../content/enemies';
import { computeTowerFloorHpMult } from '../core/balanceFormulas';
import { sectMeta } from '../core/sectMeta';
import { hashStringSeed } from '../core/seedCodec';
import { artifactStore } from './artifacts';
import { beastStore } from './beasts';
import { RuneItem, RuneSlotId, RuneTier, runeStore } from './runes';

const DUNGEON_STORAGE_KEY = 'wanfa_daily_dungeons_v1';

export const MINE_DURATION_SEC = 90;
export const MINE_FREE_DAILY_LIMIT = 2;
export const MINE_AD_DAILY_LIMIT = 1;

export const TOWER_MAX_FLOOR = 100;
export const TOWER_FLOOR_DURATION_SEC = 60;
export const TOWER_FREE_SWEEP_DAILY = 1;
export const TOWER_AD_SWEEP_DAILY = 1;

export const BOSS_TRIAL_DURATION_SEC = 120;
export const BOSS_TRIAL_FREE_DAILY_LIMIT = 2;
export const BOSS_TRIAL_AD_DAILY_LIMIT = 1;

export const WEEKLY_TRIAL_DURATION_SEC = 150;
export const WEEKLY_REWARD_DAILY_CAP = 3;

export type BossTrialRankTier =
  | '凡阶'
  | '玄阶'
  | '地阶'
  | '天阶'
  | '化神'
  | '仙尊'
  | '鸿蒙'
  | '混沌榜';

export interface BossTrialRankSpec {
  tier: BossTrialRankTier;
  minDamage: number;
  color: string;
  stones: number;
  blueprints: number;
  reforgeDew: number;
  talismans: number;
}

/** 8-Tier Logarithmic Boss Trial Ladder covering D1 -> D30+ combat power (§3.2). */
export const BOSS_TRIAL_RANKS: readonly BossTrialRankSpec[] = [
  { tier: '凡阶', minDamage: 0, color: '#94a3b8', stones: 65, blueprints: 2, reforgeDew: 1, talismans: 1 },
  { tier: '玄阶', minDamage: 20_000, color: '#38bdf8', stones: 120, blueprints: 4, reforgeDew: 1, talismans: 1 },
  { tier: '地阶', minDamage: 80_000, color: '#c084fc', stones: 195, blueprints: 6, reforgeDew: 2, talismans: 2 },
  { tier: '天阶', minDamage: 250_000, color: '#fb923c', stones: 300, blueprints: 9, reforgeDew: 3, talismans: 3 },
  { tier: '化神', minDamage: 800_000, color: '#f472b6', stones: 440, blueprints: 13, reforgeDew: 4, talismans: 4 },
  { tier: '仙尊', minDamage: 2_500_000, color: '#f87171', stones: 620, blueprints: 18, reforgeDew: 5, talismans: 5 },
  { tier: '鸿蒙', minDamage: 8_000_000, color: '#fbbf24', stones: 860, blueprints: 24, reforgeDew: 7, talismans: 6 },
  { tier: '混沌榜', minDamage: 25_000_000, color: '#fde047', stones: 1200, blueprints: 32, reforgeDew: 10, talismans: 8 },
];

export interface WeeklyAffixSpec {
  id: string;
  name: string;
  icon: string;
  desc: string;
  enemyHpMult: number;
  enemySpeedMult: number;
  playerDamageMult: number;
  playerCooldownMult: number;
  causalBonusMult: number;
}

export const WEEKLY_AFFIX_POOL: readonly WeeklyAffixSpec[] = [
  {
    id: 'blood_moon',
    name: '血月狂潮',
    icon: '🩸',
    desc: '妖潮气血 +25%，但全法术因果伤害额外 +30%',
    enemyHpMult: 1.25,
    enemySpeedMult: 1.0,
    playerDamageMult: 1.0,
    playerCooldownMult: 1.0,
    causalBonusMult: 1.3,
  },
  {
    id: 'thunder_tribulation',
    name: '九霄天劫',
    icon: '⚡',
    desc: '妖众移速 +15%，修士全法术调息缩短 18%',
    enemyHpMult: 1.0,
    enemySpeedMult: 1.15,
    playerDamageMult: 1.0,
    playerCooldownMult: 0.82,
    causalBonusMult: 1.0,
  },
  {
    id: 'glass_blade',
    name: '孤刃破妄',
    icon: '⚔️',
    desc: '妖物强韧 +18%，但全法术基础威能飙升 +35%',
    enemyHpMult: 1.18,
    enemySpeedMult: 1.06,
    playerDamageMult: 1.35,
    playerCooldownMult: 1.0,
    causalBonusMult: 1.0,
  },
  {
    id: 'frost_tide',
    name: '玄冥霜潮',
    icon: '❄️',
    desc: '妖众护体 +20%，但元素因果反应威能 +40%',
    enemyHpMult: 1.2,
    enemySpeedMult: 1.0,
    playerDamageMult: 1.0,
    playerCooldownMult: 0.94,
    causalBonusMult: 1.4,
  },
  {
    id: 'spirit_surge',
    name: '灵脉沸腾',
    icon: '🌀',
    desc: '全法术调息加速 20%，大妖精锐更早现身',
    enemyHpMult: 1.12,
    enemySpeedMult: 1.1,
    playerDamageMult: 1.1,
    playerCooldownMult: 0.8,
    causalBonusMult: 1.15,
  },
  {
    id: 'chaos_trial',
    name: '混沌考校',
    icon: '☯️',
    desc: '大妖气血 +30%，因果连携倍率跃升 +45%',
    enemyHpMult: 1.3,
    enemySpeedMult: 1.05,
    playerDamageMult: 1.08,
    playerCooldownMult: 0.92,
    causalBonusMult: 1.45,
  },
];

export interface WeeklySeedInfo {
  weekKey: string;
  seed: number;
  label: string;
}

export interface WeeklyTrialSpec extends WeeklySeedInfo {
  durationSec: number;
  affixes: [WeeklyAffixSpec, WeeklyAffixSpec];
  combinedEnemyHpMult: number;
  combinedEnemySpeedMult: number;
  combinedPlayerDamageMult: number;
  combinedPlayerCooldownMult: number;
  combinedCausalBonusMult: number;
}

export interface TowerFloorSpec {
  floor: number;
  title: string;
  durationSec: number;
  enemyHpMult: number;
  enemySpeedMult: number;
  eliteCount: number;
  bossId: string | null;
  isMilestoneFloor: boolean;
  clearStones: number;
  clearBlueprints: number;
  milestoneRuneTier: RuneTier | null;
}

export interface DungeonStateSnapshot {
  dailyDateKey: string;
  // ⛏️ 灵脉矿洞
  mineFreeLeft: number;
  mineFreeMax: number;
  mineAdLeft: number;
  mineAdMax: number;
  mineBestKills: number;
  mineRunsTotal: number;
  // 🗼 通天剑塔
  towerHighestFloor: number;
  towerNextFloor: number;
  towerMaxFloor: number;
  towerNextSpec: TowerFloorSpec;
  towerFreeSweepLeft: number;
  towerFreeSweepMax: number;
  towerAdSweepLeft: number;
  towerAdSweepMax: number;
  towerSweepPreview: {
    stones: number;
    blueprints: number;
    runeShards: number;
    reforgeDew: number;
  };
  // 👹 妖王试炼
  bossTrialFreeLeft: number;
  bossTrialFreeMax: number;
  bossTrialAdLeft: number;
  bossTrialAdMax: number;
  bossTrialBestDamage: number;
  bossTrialBestRank: BossTrialRankTier;
  bossTrialRunsTotal: number;
  // ⚡ 天劫周赛
  weeklySpec: WeeklyTrialSpec;
  weeklyBestScore: number;
  weeklyClearedThisWeek: boolean;
  weeklyRunsThisWeek: number;
  weeklyRewardClaimsLeft: number;
  weeklyRewardClaimsMax: number;
}

export interface BossTrialEntryResult {
  ok: boolean;
  reason?: 'daily_limit';
  channel: 'free' | 'ad';
  remainingFree: number;
  remainingAd: number;
}

export interface BossTrialCompletionResult {
  totalDamage: number;
  rankTier: BossTrialRankTier;
  isNewBest: boolean;
  stonesGained: number;
  blueprintsGained: number;
  reforgeDewGained: number;
  talismansGained: number;
  totalTalismans: number;
}

export interface WeeklyTrialCompletionResult {
  weekKey: string;
  score: number;
  cleared: boolean;
  isNewBest: boolean;
  isFirstWeeklyClear: boolean;
  stonesGained: number;
  talismansGained: number;
  totalTalismans: number;
}

export interface MineEntryResult {
  ok: boolean;
  reason?: 'daily_limit';
  channel: 'free' | 'ad';
  remainingFree: number;
  remainingAd: number;
}

export interface MineCompletionResult {
  kills: number;
  isNewBest: boolean;
  stonesGained: number;
  blueprintsGained: number;
  runeShardsGained: number;
  totalStones: number;
}

export interface TowerClearResult {
  floor: number;
  isFirstClear: boolean;
  stonesGained: number;
  blueprintsGained: number;
  runeShardsGained: number;
  reforgeDewGained: number;
  milestoneRune?: RuneItem;
  newHighestFloor: number;
}

export interface TowerSweepResult {
  ok: boolean;
  reason?: 'no_cleared_floor' | 'daily_limit';
  channel: 'free' | 'ad';
  floorsSwept: number;
  stonesGained: number;
  blueprintsGained: number;
  runeShardsGained: number;
  reforgeDewGained: number;
}

interface DungeonPersist {
  dailyDateKey: string;
  mineFreeUsed: number;
  mineAdUsed: number;
  mineBestKills: number;
  mineRunsTotal: number;
  towerHighestFloor: number;
  towerFreeSweepUsed: number;
  towerAdSweepUsed: number;
  bossTrialFreeUsed: number;
  bossTrialAdUsed: number;
  bossTrialBestDamage: number;
  bossTrialRunsTotal: number;
  weeklyKey: string;
  weeklyBestScore: number;
  weeklyClearedThisWeek: boolean;
  weeklyRunsThisWeek: number;
  weeklyRewardClaimsToday: number;
}

export function getBossTrialRankSpec(totalDamage: number): BossTrialRankSpec {
  const safeDmg = Math.max(0, Math.floor(totalDamage));
  let matched = BOSS_TRIAL_RANKS[0];
  for (let i = 0; i < BOSS_TRIAL_RANKS.length; i++) {
    if (safeDmg >= BOSS_TRIAL_RANKS[i].minDamage) {
      matched = BOSS_TRIAL_RANKS[i];
    }
  }
  return matched;
}

export function getBossTrialRankTier(totalDamage: number): BossTrialRankTier {
  return getBossTrialRankSpec(totalDamage).tier;
}

/**
 * Deterministic ISO-week seed for ⚡ 天劫周赛 (every player worldwide gets the same weekKey & seed).
 */
export function getCurrentWeeklySeed(nowMs = Date.now()): WeeklySeedInfo {
  const d = new Date(nowMs);
  // Shift to local noon to avoid DST boundary edge cases, compute ISO-8601 Monday week
  const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const isoYear = target.getUTCFullYear();
  const weekKey = `${isoYear}-W${String(weekNo).padStart(2, '0')}`;
  const seed = hashStringSeed(`wanfa_weekly_trial_${weekKey}`);
  return {
    weekKey,
    seed,
    label: `${isoYear}年 · 第 ${weekNo} 周天劫榜`,
  };
}

export function getWeeklyTrialSpec(nowMs = Date.now()): WeeklyTrialSpec {
  const seedInfo = getCurrentWeeklySeed(nowMs);
  const poolLen = WEEKLY_AFFIX_POOL.length;
  const idxA = seedInfo.seed % poolLen;
  const step = 1 + ((seedInfo.seed >>> 8) % (poolLen - 1));
  const idxB = (idxA + step) % poolLen;
  const a = WEEKLY_AFFIX_POOL[idxA];
  const b = WEEKLY_AFFIX_POOL[idxB];

  return {
    ...seedInfo,
    durationSec: WEEKLY_TRIAL_DURATION_SEC,
    affixes: [a, b],
    combinedEnemyHpMult: Number((a.enemyHpMult * b.enemyHpMult).toFixed(2)),
    combinedEnemySpeedMult: Number(Math.min(1.35, a.enemySpeedMult * b.enemySpeedMult).toFixed(2)),
    combinedPlayerDamageMult: Number((a.playerDamageMult * b.playerDamageMult).toFixed(2)),
    combinedPlayerCooldownMult: Number(Math.max(0.68, a.playerCooldownMult * b.playerCooldownMult).toFixed(2)),
    combinedCausalBonusMult: Number((a.causalBonusMult * b.causalBonusMult).toFixed(2)),
  };
}

function nonNegInt(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

export function getTowerFloorSpec(floor: number): TowerFloorSpec {
  const f = Math.max(1, Math.min(TOWER_MAX_FLOOR, Math.floor(floor)));
  const isMilestoneFloor = f % 5 === 0;
  const bossId = isMilestoneFloor
    ? BOSS_SEQUENCE[Math.floor((f / 5 - 1) % BOSS_SEQUENCE.length)]
    : null;
  const milestoneRuneTier: RuneTier | null = isMilestoneFloor
    ? f >= 90
      ? 'supreme'
      : f >= 55
        ? 'red'
        : f >= 25
          ? 'orange'
          : 'purple'
    : null;

  return {
    floor: f,
    title: isMilestoneFloor ? `通天剑塔 · 第 ${f} 层（镇塔大妖）` : `通天剑塔 · 第 ${f} 层`,
    durationSec: TOWER_FLOOR_DURATION_SEC,
    enemyHpMult: computeTowerFloorHpMult(f),
    enemySpeedMult: Number(Math.min(1.52, 1 + (f - 1) * 0.008).toFixed(2)),
    eliteCount: Math.min(10, 2 + Math.floor(f / 5)),
    bossId,
    isMilestoneFloor,
    clearStones: Math.round(55 + f * 22 + (isMilestoneFloor ? 110 : 0)),
    clearBlueprints: Math.max(2, Math.floor(2 + f * 0.42 + (isMilestoneFloor ? 4 : 0))),
    milestoneRuneTier,
  };
}

function computeSweepPreview(highestClearedFloor: number) {
  const f = Math.max(0, Math.floor(highestClearedFloor));
  if (f <= 0) {
    return { stones: 0, blueprints: 0, runeShards: 0, reforgeDew: 0 };
  }
  return {
    stones: 35 + f * 26,
    blueprints: Math.max(2, Math.floor(2 + f * 1.15)),
    runeShards: Math.max(4, f * 2 + 2),
    reforgeDew: Math.floor(f / 5),
  };
}

function createDefaultState(nowMs = Date.now()): DungeonPersist {
  return {
    dailyDateKey: getLocalDateKey(nowMs),
    mineFreeUsed: 0,
    mineAdUsed: 0,
    mineBestKills: 0,
    mineRunsTotal: 0,
    towerHighestFloor: 0,
    towerFreeSweepUsed: 0,
    towerAdSweepUsed: 0,
    bossTrialFreeUsed: 0,
    bossTrialAdUsed: 0,
    bossTrialBestDamage: 0,
    bossTrialRunsTotal: 0,
    weeklyKey: getCurrentWeeklySeed(nowMs).weekKey,
    weeklyBestScore: 0,
    weeklyClearedThisWeek: false,
    weeklyRunsThisWeek: 0,
    weeklyRewardClaimsToday: 0,
  };
}

class DailyDungeonStore {
  private state: DungeonPersist;

  constructor() {
    this.state = this.load();
  }

  private load(nowMs = Date.now()): DungeonPersist {
    const today = getLocalDateKey(nowMs);
    const raw = platform.getStorage<Partial<DungeonPersist> | null>(DUNGEON_STORAGE_KEY, null);
    if (!raw || typeof raw !== 'object') {
      const fresh = createDefaultState(nowMs);
      platform.setStorage(DUNGEON_STORAGE_KEY, fresh);
      return fresh;
    }

    const sameDay = raw.dailyDateKey === today;
    const currentWeekKey = getCurrentWeeklySeed(nowMs).weekKey;
    const sameWeek = raw.weeklyKey === currentWeekKey;
    return {
      dailyDateKey: today,
      mineFreeUsed: sameDay ? nonNegInt(raw.mineFreeUsed, 0) : 0,
      mineAdUsed: sameDay ? nonNegInt(raw.mineAdUsed, 0) : 0,
      mineBestKills: nonNegInt(raw.mineBestKills, 0),
      mineRunsTotal: nonNegInt(raw.mineRunsTotal, 0),
      towerHighestFloor: Math.min(TOWER_MAX_FLOOR, nonNegInt(raw.towerHighestFloor, 0)),
      towerFreeSweepUsed: sameDay ? nonNegInt(raw.towerFreeSweepUsed, 0) : 0,
      towerAdSweepUsed: sameDay ? nonNegInt(raw.towerAdSweepUsed, 0) : 0,
      bossTrialFreeUsed: sameDay ? nonNegInt(raw.bossTrialFreeUsed, 0) : 0,
      bossTrialAdUsed: sameDay ? nonNegInt(raw.bossTrialAdUsed, 0) : 0,
      bossTrialBestDamage: nonNegInt(raw.bossTrialBestDamage, 0),
      bossTrialRunsTotal: nonNegInt(raw.bossTrialRunsTotal, 0),
      weeklyKey: currentWeekKey,
      weeklyBestScore: sameWeek ? nonNegInt(raw.weeklyBestScore, 0) : 0,
      weeklyClearedThisWeek: sameWeek ? Boolean(raw.weeklyClearedThisWeek) : false,
      weeklyRunsThisWeek: sameWeek ? nonNegInt(raw.weeklyRunsThisWeek, 0) : 0,
      weeklyRewardClaimsToday: sameDay ? nonNegInt(raw.weeklyRewardClaimsToday, 0) : 0,
    };
  }

  private ensureToday(nowMs = Date.now()): void {
    const today = getLocalDateKey(nowMs);
    const currentWeekKey = getCurrentWeeklySeed(nowMs).weekKey;
    let dirty = false;
    if (this.state.dailyDateKey !== today) {
      this.state.dailyDateKey = today;
      this.state.mineFreeUsed = 0;
      this.state.mineAdUsed = 0;
      this.state.towerFreeSweepUsed = 0;
      this.state.towerAdSweepUsed = 0;
      this.state.bossTrialFreeUsed = 0;
      this.state.bossTrialAdUsed = 0;
      this.state.weeklyRewardClaimsToday = 0;
      dirty = true;
    }
    if (this.state.weeklyKey !== currentWeekKey) {
      this.state.weeklyKey = currentWeekKey;
      this.state.weeklyBestScore = 0;
      this.state.weeklyClearedThisWeek = false;
      this.state.weeklyRunsThisWeek = 0;
      dirty = true;
    }
    if (dirty) {
      this.save();
    }
  }

  private save(): void {
    platform.setStorage(DUNGEON_STORAGE_KEY, this.state);
  }

  public getSnapshot(nowMs = Date.now()): DungeonStateSnapshot {
    this.ensureToday(nowMs);
    const nextFloor = Math.min(TOWER_MAX_FLOOR, this.state.towerHighestFloor + 1);
    return {
      dailyDateKey: this.state.dailyDateKey,
      mineFreeLeft: Math.max(0, MINE_FREE_DAILY_LIMIT - this.state.mineFreeUsed),
      mineFreeMax: MINE_FREE_DAILY_LIMIT,
      mineAdLeft: Math.max(0, MINE_AD_DAILY_LIMIT - this.state.mineAdUsed),
      mineAdMax: MINE_AD_DAILY_LIMIT,
      mineBestKills: this.state.mineBestKills,
      mineRunsTotal: this.state.mineRunsTotal,
      towerHighestFloor: this.state.towerHighestFloor,
      towerNextFloor: nextFloor,
      towerMaxFloor: TOWER_MAX_FLOOR,
      towerNextSpec: getTowerFloorSpec(nextFloor),
      towerFreeSweepLeft: Math.max(0, TOWER_FREE_SWEEP_DAILY - this.state.towerFreeSweepUsed),
      towerFreeSweepMax: TOWER_FREE_SWEEP_DAILY,
      towerAdSweepLeft: Math.max(0, TOWER_AD_SWEEP_DAILY - this.state.towerAdSweepUsed),
      towerAdSweepMax: TOWER_AD_SWEEP_DAILY,
      towerSweepPreview: computeSweepPreview(this.state.towerHighestFloor),
      bossTrialFreeLeft: Math.max(0, BOSS_TRIAL_FREE_DAILY_LIMIT - this.state.bossTrialFreeUsed),
      bossTrialFreeMax: BOSS_TRIAL_FREE_DAILY_LIMIT,
      bossTrialAdLeft: Math.max(0, BOSS_TRIAL_AD_DAILY_LIMIT - this.state.bossTrialAdUsed),
      bossTrialAdMax: BOSS_TRIAL_AD_DAILY_LIMIT,
      bossTrialBestDamage: this.state.bossTrialBestDamage,
      bossTrialBestRank: getBossTrialRankTier(this.state.bossTrialBestDamage),
      bossTrialRunsTotal: this.state.bossTrialRunsTotal,
      weeklySpec: getWeeklyTrialSpec(nowMs),
      weeklyBestScore: this.state.weeklyBestScore,
      weeklyClearedThisWeek: this.state.weeklyClearedThisWeek,
      weeklyRunsThisWeek: this.state.weeklyRunsThisWeek,
      weeklyRewardClaimsLeft: Math.max(0, WEEKLY_REWARD_DAILY_CAP - this.state.weeklyRewardClaimsToday),
      weeklyRewardClaimsMax: WEEKLY_REWARD_DAILY_CAP,
    };
  }

  // ==================== ⛏️ 灵脉矿洞 ====================

  public consumeMineEntry(channel: 'free' | 'ad', nowMs = Date.now()): MineEntryResult {
    this.ensureToday(nowMs);
    if (channel === 'free') {
      if (this.state.mineFreeUsed >= MINE_FREE_DAILY_LIMIT) {
        return {
          ok: false,
          reason: 'daily_limit',
          channel,
          remainingFree: 0,
          remainingAd: Math.max(0, MINE_AD_DAILY_LIMIT - this.state.mineAdUsed),
        };
      }
      this.state.mineFreeUsed += 1;
    } else {
      if (this.state.mineAdUsed >= MINE_AD_DAILY_LIMIT) {
        return {
          ok: false,
          reason: 'daily_limit',
          channel,
          remainingFree: Math.max(0, MINE_FREE_DAILY_LIMIT - this.state.mineFreeUsed),
          remainingAd: 0,
        };
      }
      this.state.mineAdUsed += 1;
    }

    this.save();
    return {
      ok: true,
      channel,
      remainingFree: Math.max(0, MINE_FREE_DAILY_LIMIT - this.state.mineFreeUsed),
      remainingAd: Math.max(0, MINE_AD_DAILY_LIMIT - this.state.mineAdUsed),
    };
  }

  public recordMineCompletion(kills: number, highestClearedStage?: number): MineCompletionResult {
    const safeKills = Math.max(0, Math.floor(kills));
    const stageC = Math.max(1, highestClearedStage ?? sectMeta.getHighestClearedChapter());
    const isNewBest = safeKills > this.state.mineBestKills;
    if (isNewBest) this.state.mineBestKills = safeKills;
    this.state.mineRunsTotal += 1;

    const stonesGained = Math.max(45, Math.round((36 + safeKills * 0.6) * (1 + stageC * 0.14)));
    const blueprintsGained = Math.max(2, Math.floor(2 + safeKills / 55 + stageC * 0.4));
    const runeShardsGained = Math.max(3, Math.floor(3 + safeKills / 45));

    const totalStones = sectMeta.grantStones(stonesGained);
    artifactStore.grantBlueprints(blueprintsGained);
    runeStore.grantMaterials(runeShardsGained, 0);
    this.save();

    analytics.track('meta_upgrade', {
      system: 'dungeon',
      item_id: `spirit_mine_k${safeKills}`,
      cost_currency: 0,
      power_before: 0,
      power_after: stonesGained,
    });

    return {
      kills: safeKills,
      isNewBest,
      stonesGained,
      blueprintsGained,
      runeShardsGained,
      totalStones,
    };
  }

  // ==================== 🗼 通天剑塔 ====================

  public recordTowerFloorClear(floor: number): TowerClearResult {
    const spec = getTowerFloorSpec(floor);
    const isFirstClear = spec.floor > this.state.towerHighestFloor;
    if (isFirstClear) {
      this.state.towerHighestFloor = spec.floor;
    }

    const mult = isFirstClear ? 1.0 : 0.45;
    const stonesGained = Math.round(spec.clearStones * mult);
    const blueprintsGained = Math.max(1, Math.round(spec.clearBlueprints * mult));
    const runeShardsGained = isFirstClear ? (spec.isMilestoneFloor ? 12 : 4) : 2;
    const reforgeDewGained = isFirstClear && spec.isMilestoneFloor ? 2 : 0;

    sectMeta.grantStones(stonesGained);
    artifactStore.grantBlueprints(blueprintsGained);
    runeStore.grantMaterials(runeShardsGained, reforgeDewGained);

    let milestoneRune: RuneItem | undefined;
    if (isFirstClear && spec.milestoneRuneTier) {
      const slots: readonly RuneSlotId[] = ['sword', 'robe', 'jade', 'array', 'boots', 'crown'];
      const slot = slots[spec.floor % slots.length];
      milestoneRune = runeStore.grantSpecificRune(slot, spec.milestoneRuneTier, undefined, false);
    }

    this.save();
    return {
      floor: spec.floor,
      isFirstClear,
      stonesGained,
      blueprintsGained,
      runeShardsGained,
      reforgeDewGained,
      milestoneRune,
      newHighestFloor: this.state.towerHighestFloor,
    };
  }

  /** Daily one-click sweep of all cleared Sword Tower floors */
  public sweepTower(channel: 'free' | 'ad', nowMs = Date.now()): TowerSweepResult {
    this.ensureToday(nowMs);
    if (this.state.towerHighestFloor <= 0) {
      return {
        ok: false,
        reason: 'no_cleared_floor',
        channel,
        floorsSwept: 0,
        stonesGained: 0,
        blueprintsGained: 0,
        runeShardsGained: 0,
        reforgeDewGained: 0,
      };
    }

    if (channel === 'free') {
      if (this.state.towerFreeSweepUsed >= TOWER_FREE_SWEEP_DAILY) {
        return {
          ok: false,
          reason: 'daily_limit',
          channel,
          floorsSwept: 0,
          stonesGained: 0,
          blueprintsGained: 0,
          runeShardsGained: 0,
          reforgeDewGained: 0,
        };
      }
      this.state.towerFreeSweepUsed += 1;
    } else {
      if (this.state.towerAdSweepUsed >= TOWER_AD_SWEEP_DAILY) {
        return {
          ok: false,
          reason: 'daily_limit',
          channel,
          floorsSwept: 0,
          stonesGained: 0,
          blueprintsGained: 0,
          runeShardsGained: 0,
          reforgeDewGained: 0,
        };
      }
      this.state.towerAdSweepUsed += 1;
    }

    const preview = computeSweepPreview(this.state.towerHighestFloor);
    sectMeta.grantStones(preview.stones);
    artifactStore.grantBlueprints(preview.blueprints);
    runeStore.grantMaterials(preview.runeShards, preview.reforgeDew);
    this.save();

    return {
      ok: true,
      channel,
      floorsSwept: this.state.towerHighestFloor,
      stonesGained: preview.stones,
      blueprintsGained: preview.blueprints,
      runeShardsGained: preview.runeShards,
      reforgeDewGained: preview.reforgeDew,
    };
  }

  // ==================== 👹 妖王试炼（120秒伤害打桩冲榜） ====================

  public consumeBossTrialEntry(channel: 'free' | 'ad', nowMs = Date.now()): BossTrialEntryResult {
    this.ensureToday(nowMs);
    if (channel === 'free') {
      if (this.state.bossTrialFreeUsed >= BOSS_TRIAL_FREE_DAILY_LIMIT) {
        return {
          ok: false,
          reason: 'daily_limit',
          channel,
          remainingFree: 0,
          remainingAd: Math.max(0, BOSS_TRIAL_AD_DAILY_LIMIT - this.state.bossTrialAdUsed),
        };
      }
      this.state.bossTrialFreeUsed += 1;
    } else {
      if (this.state.bossTrialAdUsed >= BOSS_TRIAL_AD_DAILY_LIMIT) {
        return {
          ok: false,
          reason: 'daily_limit',
          channel,
          remainingFree: Math.max(0, BOSS_TRIAL_FREE_DAILY_LIMIT - this.state.bossTrialFreeUsed),
          remainingAd: 0,
        };
      }
      this.state.bossTrialAdUsed += 1;
    }

    this.save();
    return {
      ok: true,
      channel,
      remainingFree: Math.max(0, BOSS_TRIAL_FREE_DAILY_LIMIT - this.state.bossTrialFreeUsed),
      remainingAd: Math.max(0, BOSS_TRIAL_AD_DAILY_LIMIT - this.state.bossTrialAdUsed),
    };
  }

  public recordBossTrialCompletion(totalDamage: number): BossTrialCompletionResult {
    const safeDmg = Math.max(0, Math.round(totalDamage));
    const rankSpec = getBossTrialRankSpec(safeDmg);
    const isNewBest = safeDmg > this.state.bossTrialBestDamage;
    if (isNewBest) {
      this.state.bossTrialBestDamage = safeDmg;
    }
    this.state.bossTrialRunsTotal += 1;

    const stonesGained = rankSpec.stones;
    const blueprintsGained = rankSpec.blueprints;
    const reforgeDewGained = rankSpec.reforgeDew;
    const talismansGained = rankSpec.talismans;

    sectMeta.grantStones(stonesGained);
    artifactStore.grantBlueprints(blueprintsGained);
    runeStore.grantMaterials(0, reforgeDewGained);
    const totalTalismans = beastStore.grantTalismans(talismansGained);
    this.save();

    analytics.track('meta_upgrade', {
      system: 'dungeon',
      item_id: `boss_trial_${rankSpec.tier}`,
      cost_currency: 0,
      power_before: 0,
      power_after: safeDmg,
    });

    return {
      totalDamage: safeDmg,
      rankTier: rankSpec.tier,
      isNewBest,
      stonesGained,
      blueprintsGained,
      reforgeDewGained,
      talismansGained,
      totalTalismans,
    };
  }

  // ==================== ⚡ 天劫周赛（同种子双词缀周榜） ====================

  public recordWeeklyTrialCompletion(
    elapsedSec: number,
    maxCausalCombo: number,
    cleared: boolean,
    nowMs = Date.now()
  ): WeeklyTrialCompletionResult {
    this.ensureToday(nowMs);
    const safeElapsed = Math.max(1, Math.min(900, Math.round(elapsedSec)));
    const safeCombo = Math.max(0, Math.floor(maxCausalCombo));

    const score = cleared
      ? Math.round(5000 + Math.max(0, 300 - safeElapsed) * 18 + safeCombo * 45)
      : Math.round(Math.min(2400, safeElapsed * 12) + safeCombo * 30);

    const isNewBest = score > this.state.weeklyBestScore;
    if (isNewBest) {
      this.state.weeklyBestScore = score;
    }
    const isFirstWeeklyClear = cleared && !this.state.weeklyClearedThisWeek;
    if (cleared) {
      this.state.weeklyClearedThisWeek = true;
    }
    this.state.weeklyRunsThisWeek += 1;

    let stonesGained = 0;
    let talismansGained = 0;

    if (isFirstWeeklyClear) {
      stonesGained += 160;
      talismansGained += 2;
    }

    if (this.state.weeklyRewardClaimsToday < WEEKLY_REWARD_DAILY_CAP) {
      this.state.weeklyRewardClaimsToday += 1;
      stonesGained += cleared ? Math.min(220, 100 + Math.floor(score / 80)) : Math.max(55, Math.floor(score / 25));
      talismansGained += cleared ? (score >= 8500 ? 2 : 1) : 1;
    }

    if (stonesGained > 0) sectMeta.grantStones(stonesGained);
    const totalTalismans =
      talismansGained > 0 ? beastStore.grantTalismans(talismansGained) : beastStore.getSnapshot(nowMs).talismans;
    this.save();

    analytics.track('meta_upgrade', {
      system: 'dungeon',
      item_id: `weekly_${this.state.weeklyKey}_${cleared ? 'clear' : 'try'}`,
      cost_currency: 0,
      power_before: 0,
      power_after: score,
    });

    return {
      weekKey: this.state.weeklyKey,
      score,
      cleared,
      isNewBest,
      isFirstWeeklyClear,
      stonesGained,
      talismansGained,
      totalTalismans,
    };
  }

  public getRedDotCount(nowMs = Date.now()): number {
    this.ensureToday(nowMs);
    let dots = 0;
    if (this.state.mineFreeUsed < MINE_FREE_DAILY_LIMIT) dots += 1;
    if (this.state.towerHighestFloor > 0 && this.state.towerFreeSweepUsed < TOWER_FREE_SWEEP_DAILY) {
      dots += 1;
    }
    if (this.state.bossTrialFreeUsed < BOSS_TRIAL_FREE_DAILY_LIMIT) dots += 1;
    if (!this.state.weeklyClearedThisWeek) dots += 1;
    return dots;
  }

  public reset(nowMs = Date.now()): void {
    this.state = createDefaultState(nowMs);
    this.save();
  }
}

export const dungeonStore = new DailyDungeonStore();
