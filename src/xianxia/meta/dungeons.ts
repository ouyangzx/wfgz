import { analytics } from '../../platform/analytics';
import { getLocalDateKey, platform } from '../../platform/minigame';
import { sectMeta } from '../core/sectMeta';
import { artifactStore } from './artifacts';
import { RuneItem, RuneSlotId, RuneTier, runeStore } from './runes';

const DUNGEON_STORAGE_KEY = 'wanfa_daily_dungeons_v1';

export const MINE_DURATION_SEC = 90;
export const MINE_FREE_DAILY_LIMIT = 2;
export const MINE_AD_DAILY_LIMIT = 1;

export const TOWER_MAX_FLOOR = 50;
export const TOWER_FLOOR_DURATION_SEC = 60;
export const TOWER_FREE_SWEEP_DAILY = 1;
export const TOWER_AD_SWEEP_DAILY = 1;

const TOWER_MILESTONE_BOSSES: readonly string[] = [
  'flame_lord',
  'ancient_treant',
  'iron_golem',
  'abyss_dragon',
  'sword_fiend',
];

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
}

function nonNegInt(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

export function getTowerFloorSpec(floor: number): TowerFloorSpec {
  const f = Math.max(1, Math.min(TOWER_MAX_FLOOR, Math.floor(floor)));
  const isMilestoneFloor = f % 5 === 0;
  const bossId = isMilestoneFloor
    ? TOWER_MILESTONE_BOSSES[Math.floor((f / 5 - 1) % TOWER_MILESTONE_BOSSES.length)]
    : null;
  const milestoneRuneTier: RuneTier | null = isMilestoneFloor ? (f >= 25 ? 'orange' : 'purple') : null;

  return {
    floor: f,
    title: isMilestoneFloor ? `通天剑塔 · 第 ${f} 层（镇塔大妖）` : `通天剑塔 · 第 ${f} 层`,
    durationSec: TOWER_FLOOR_DURATION_SEC,
    enemyHpMult: Number((1 + (f - 1) * 0.16 + Math.pow(f - 1, 1.22) * 0.04).toFixed(2)),
    enemySpeedMult: Number(Math.min(1.55, 1 + (f - 1) * 0.015).toFixed(2)),
    eliteCount: Math.min(8, 2 + Math.floor(f / 3)),
    bossId,
    isMilestoneFloor,
    clearStones: Math.round(55 + f * 18 + (isMilestoneFloor ? 80 : 0)),
    clearBlueprints: Math.max(2, Math.floor(2 + f * 0.45 + (isMilestoneFloor ? 4 : 0))),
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
    return {
      dailyDateKey: today,
      mineFreeUsed: sameDay ? nonNegInt(raw.mineFreeUsed, 0) : 0,
      mineAdUsed: sameDay ? nonNegInt(raw.mineAdUsed, 0) : 0,
      mineBestKills: nonNegInt(raw.mineBestKills, 0),
      mineRunsTotal: nonNegInt(raw.mineRunsTotal, 0),
      towerHighestFloor: Math.min(TOWER_MAX_FLOOR, nonNegInt(raw.towerHighestFloor, 0)),
      towerFreeSweepUsed: sameDay ? nonNegInt(raw.towerFreeSweepUsed, 0) : 0,
      towerAdSweepUsed: sameDay ? nonNegInt(raw.towerAdSweepUsed, 0) : 0,
    };
  }

  private ensureToday(nowMs = Date.now()): void {
    const today = getLocalDateKey(nowMs);
    if (this.state.dailyDateKey !== today) {
      this.state.dailyDateKey = today;
      this.state.mineFreeUsed = 0;
      this.state.mineAdUsed = 0;
      this.state.towerFreeSweepUsed = 0;
      this.state.towerAdSweepUsed = 0;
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
    const stageC = Math.max(1, highestClearedStage ?? sectMeta.getProfile().clearedStageIds.length);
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

  public getRedDotCount(nowMs = Date.now()): number {
    this.ensureToday(nowMs);
    let dots = 0;
    if (this.state.mineFreeUsed < MINE_FREE_DAILY_LIMIT) dots += 1;
    if (this.state.towerHighestFloor > 0 && this.state.towerFreeSweepUsed < TOWER_FREE_SWEEP_DAILY) {
      dots += 1;
    }
    return dots;
  }

  public reset(nowMs = Date.now()): void {
    this.state = createDefaultState(nowMs);
    this.save();
  }
}

export const dungeonStore = new DailyDungeonStore();
