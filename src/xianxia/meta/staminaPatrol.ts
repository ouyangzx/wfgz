import { analytics } from '../../platform/analytics';
import { platform } from '../../platform/minigame';
import { sectMeta } from '../core/sectMeta';
import { runeStore } from './runes';

const STAMINA_PATROL_STORAGE_KEY = 'wanfa_stamina_patrol_v1';

export const MAX_STAMINA = 30;
export const STAMINA_REGEN_SECONDS = 360; // 1 point per 6 minutes
export const RUN_STAMINA_COST = 5;
export const DAILY_STAMINA_AD_REFILLS = 3;
export const STAMINA_AD_REFILL_AMOUNT = 15;

export const PATROL_CAP_HOURS = 12;
export const PATROL_CAP_SECONDS = PATROL_CAP_HOURS * 3600;
export const PATROL_SHARD_INTERVAL_HOURS = 2;
export const FAST_CLAIM_HOURS = 4;
export const FAST_CLAIM_FREE_DAILY = 1;
export const FAST_CLAIM_AD_DAILY = 2;

export interface StaminaSnapshot {
  current: number;
  max: number;
  runCost: number;
  nextRegenSec: number;
  fullRegenSec: number;
  adRefillsUsed: number;
  adRefillsMax: number;
  adRefillsLeft: number;
  adRefillAmount: number;
}

export interface StaminaCheckResult {
  allowed: boolean;
  freeFirstRun: boolean;
  cost: number;
  current: number;
  max: number;
  shortfall: number;
}

export interface StaminaConsumeResult extends StaminaCheckResult {
  consumed: number;
  remaining: number;
}

export interface AdRefillResult {
  ok: boolean;
  reason?: 'daily_limit';
  granted: number;
  current: number;
  adRefillsLeft: number;
}

export interface PatrolSnapshot {
  highestClearedStage: number;
  hourlyStones: number;
  elapsedSeconds: number;
  cappedSeconds: number;
  capSeconds: number;
  fillRatio: number;
  isCapped: boolean;
  pendingStones: number;
  pendingRuneShards: number;
  pendingReforgeDew: number;
  freeFastClaimsLeft: number;
  freeFastClaimsMax: number;
  adFastClaimsLeft: number;
  adFastClaimsMax: number;
  fastClaimStones: number;
  fastClaimRuneShards: number;
  canClaim: boolean;
}

export interface PatrolClaimResult {
  ok: boolean;
  reason?: 'too_soon' | 'daily_limit';
  mode: 'normal' | 'fast_free' | 'fast_ad';
  hoursClaimed: number;
  stonesGained: number;
  runeShardsGained: number;
  reforgeDewGained: number;
  totalStones: number;
}

interface StaminaPatrolPersist {
  stamina: number;
  lastRegenAt: number;
  patrolStartAt: number;
  dailyDate: string;
  staminaAdRefillsUsed: number;
  fastClaimFreeUsed: number;
  fastClaimAdUsed: number;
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

/**
 * DOC-02 §2.5 Offline Patrol Spirit Stone Formula:
 * hourly spiritStones = 18 + 6*C + 0.35*C^2, where C = highest cleared stage (min 1)
 */
export function computeHourlyPatrolStones(highestClearedStage: number): number {
  const c = Math.max(1, Math.floor(highestClearedStage));
  return Number((18 + 6 * c + 0.35 * c * c).toFixed(2));
}

function computeShardsPerTwoHours(highestClearedStage: number): number {
  const c = Math.max(1, Math.floor(highestClearedStage));
  return Math.max(1, Math.floor(1 + (c - 1) * 0.35));
}

function resolveHighestClearedStage(override?: number): number {
  if (typeof override === 'number' && Number.isFinite(override)) {
    return Math.max(1, Math.floor(override));
  }
  const profile = sectMeta.getProfile();
  return Math.max(1, profile.clearedStageIds.length);
}

function createDefaultState(nowMs = Date.now()): StaminaPatrolPersist {
  return {
    stamina: MAX_STAMINA,
    lastRegenAt: nowMs,
    // Seed 15 minutes of starter cave aura so opening the cave immediately yields positive feedback
    patrolStartAt: nowMs - 15 * 60 * 1000,
    dailyDate: getLocalDateKey(nowMs),
    staminaAdRefillsUsed: 0,
    fastClaimFreeUsed: 0,
    fastClaimAdUsed: 0,
  };
}

class StaminaPatrolStore {
  private state: StaminaPatrolPersist;

  constructor() {
    this.state = this.load();
  }

  private load(nowMs = Date.now()): StaminaPatrolPersist {
    const raw = platform.getStorage<Partial<StaminaPatrolPersist> | null>(STAMINA_PATROL_STORAGE_KEY, null);
    if (!raw || typeof raw !== 'object') {
      const fresh = createDefaultState(nowMs);
      platform.setStorage(STAMINA_PATROL_STORAGE_KEY, fresh);
      return fresh;
    }

    const today = getLocalDateKey(nowMs);
    const sameDay = raw.dailyDate === today;
    const lastRegenAt =
      typeof raw.lastRegenAt === 'number' && Number.isFinite(raw.lastRegenAt) && raw.lastRegenAt <= nowMs
        ? raw.lastRegenAt
        : nowMs;
    const hasSavedPatrol = typeof raw.patrolStartAt === 'number' && Number.isFinite(raw.patrolStartAt);
    // Guard against device clock rollback granting free patrol stones: clamp future timestamps to nowMs
    const patrolStartAt = hasSavedPatrol
      ? raw.patrolStartAt! <= nowMs
        ? raw.patrolStartAt!
        : nowMs
      : nowMs - 15 * 60 * 1000;

    return {
      stamina: nonNegInt(raw.stamina, MAX_STAMINA),
      lastRegenAt,
      patrolStartAt,
      dailyDate: today,
      staminaAdRefillsUsed: sameDay ? nonNegInt(raw.staminaAdRefillsUsed, 0) : 0,
      fastClaimFreeUsed: sameDay ? nonNegInt(raw.fastClaimFreeUsed, 0) : 0,
      fastClaimAdUsed: sameDay ? nonNegInt(raw.fastClaimAdUsed, 0) : 0,
    };
  }

  private save(): void {
    platform.setStorage(STAMINA_PATROL_STORAGE_KEY, this.state);
  }

  private sync(nowMs = Date.now()): void {
    let dirty = false;

    const today = getLocalDateKey(nowMs);
    if (this.state.dailyDate !== today) {
      this.state.dailyDate = today;
      this.state.staminaAdRefillsUsed = 0;
      this.state.fastClaimFreeUsed = 0;
      this.state.fastClaimAdUsed = 0;
      dirty = true;
    }

    if (this.state.stamina >= MAX_STAMINA) {
      if (this.state.lastRegenAt !== nowMs) {
        this.state.lastRegenAt = nowMs;
      }
    } else if (nowMs > this.state.lastRegenAt) {
      const elapsedSec = Math.floor((nowMs - this.state.lastRegenAt) / 1000);
      const regenPoints = Math.floor(elapsedSec / STAMINA_REGEN_SECONDS);
      if (regenPoints > 0) {
        const nextVal = Math.min(MAX_STAMINA, this.state.stamina + regenPoints);
        this.state.stamina = nextVal;
        if (nextVal >= MAX_STAMINA) {
          this.state.lastRegenAt = nowMs;
        } else {
          this.state.lastRegenAt += regenPoints * STAMINA_REGEN_SECONDS * 1000;
        }
        dirty = true;
      }
    }

    if (dirty) {
      this.save();
    }
  }

  // ==================== 灵气（体力） ====================

  public getStaminaSnapshot(nowMs = Date.now()): StaminaSnapshot {
    this.sync(nowMs);
    let nextRegenSec = 0;
    let fullRegenSec = 0;
    if (this.state.stamina < MAX_STAMINA) {
      const elapsedSinceTick = Math.max(0, Math.floor((nowMs - this.state.lastRegenAt) / 1000));
      nextRegenSec = Math.max(1, STAMINA_REGEN_SECONDS - (elapsedSinceTick % STAMINA_REGEN_SECONDS));
      const missingAfterNext = Math.max(0, MAX_STAMINA - this.state.stamina - 1);
      fullRegenSec = nextRegenSec + missingAfterNext * STAMINA_REGEN_SECONDS;
    }

    return {
      current: this.state.stamina,
      max: MAX_STAMINA,
      runCost: RUN_STAMINA_COST,
      nextRegenSec,
      fullRegenSec,
      adRefillsUsed: this.state.staminaAdRefillsUsed,
      adRefillsMax: DAILY_STAMINA_AD_REFILLS,
      adRefillsLeft: Math.max(0, DAILY_STAMINA_AD_REFILLS - this.state.staminaAdRefillsUsed),
      adRefillAmount: STAMINA_AD_REFILL_AMOUNT,
    };
  }

  /**
   * Checks whether the player can launch a battle run.
   * Guardrail: Ch.1 first run (runsPlayed === 0) is NEVER blocked by stamina!
   */
  public canStartRun(runsPlayed: number, isChapterOne = true, nowMs = Date.now()): StaminaCheckResult {
    this.sync(nowMs);
    const freeFirstRun = runsPlayed <= 0 && isChapterOne;
    if (freeFirstRun) {
      return {
        allowed: true,
        freeFirstRun: true,
        cost: 0,
        current: this.state.stamina,
        max: MAX_STAMINA,
        shortfall: 0,
      };
    }

    const allowed = this.state.stamina >= RUN_STAMINA_COST;
    return {
      allowed,
      freeFirstRun: false,
      cost: RUN_STAMINA_COST,
      current: this.state.stamina,
      max: MAX_STAMINA,
      shortfall: Math.max(0, RUN_STAMINA_COST - this.state.stamina),
    };
  }

  /**
   * Consumes 5 stamina for starting a run.
   * Guardrail: Ch.1 first run (runsPlayed === 0) consumes 0 and NEVER fails.
   */
  public consumeForRun(runsPlayed: number, isChapterOne = true, nowMs = Date.now()): StaminaConsumeResult {
    const check = this.canStartRun(runsPlayed, isChapterOne, nowMs);
    if (check.freeFirstRun) {
      return {
        ...check,
        consumed: 0,
        remaining: this.state.stamina,
      };
    }
    if (!check.allowed) {
      return {
        ...check,
        consumed: 0,
        remaining: this.state.stamina,
      };
    }

    const wasAtOrAboveMax = this.state.stamina >= MAX_STAMINA;
    this.state.stamina -= RUN_STAMINA_COST;
    if (wasAtOrAboveMax && this.state.stamina < MAX_STAMINA) {
      this.state.lastRegenAt = nowMs;
    }
    this.save();

    return {
      ...check,
      consumed: RUN_STAMINA_COST,
      remaining: this.state.stamina,
    };
  }

  public grantStamina(amount: number, allowOvercap = true, nowMs = Date.now()): number {
    this.sync(nowMs);
    const delta = Math.max(0, Math.floor(amount));
    if (delta > 0) {
      this.state.stamina = allowOvercap
        ? this.state.stamina + delta
        : Math.min(MAX_STAMINA, this.state.stamina + delta);
      if (this.state.stamina >= MAX_STAMINA) {
        this.state.lastRegenAt = nowMs;
      }
      this.save();
    }
    return this.state.stamina;
  }

  public claimAdRefill(nowMs = Date.now()): AdRefillResult {
    this.sync(nowMs);
    if (this.state.staminaAdRefillsUsed >= DAILY_STAMINA_AD_REFILLS) {
      return {
        ok: false,
        reason: 'daily_limit',
        granted: 0,
        current: this.state.stamina,
        adRefillsLeft: 0,
      };
    }
    this.state.staminaAdRefillsUsed += 1;
    this.state.stamina += STAMINA_AD_REFILL_AMOUNT;
    if (this.state.stamina >= MAX_STAMINA) {
      this.state.lastRegenAt = nowMs;
    }
    this.save();
    return {
      ok: true,
      granted: STAMINA_AD_REFILL_AMOUNT,
      current: this.state.stamina,
      adRefillsLeft: Math.max(0, DAILY_STAMINA_AD_REFILLS - this.state.staminaAdRefillsUsed),
    };
  }

  // ==================== 洞府闭关离线挂机 ====================

  public getPatrolSnapshot(highestClearedStage?: number, nowMs = Date.now()): PatrolSnapshot {
    this.sync(nowMs);
    const stageC = resolveHighestClearedStage(highestClearedStage);
    const hourlyStones = computeHourlyPatrolStones(stageC);
    const elapsedSeconds = Math.max(0, Math.floor((nowMs - this.state.patrolStartAt) / 1000));
    const cappedSeconds = Math.min(PATROL_CAP_SECONDS, elapsedSeconds);
    const cappedHours = cappedSeconds / 3600;

    const pendingStones = Math.floor(hourlyStones * cappedHours);
    const shardTicks = Math.floor(cappedHours / PATROL_SHARD_INTERVAL_HOURS);
    const shardsPerTick = computeShardsPerTwoHours(stageC);
    const pendingRuneShards = shardTicks * shardsPerTick;
    const pendingReforgeDew = cappedHours >= 6 ? 1 : 0;

    const fastClaimStones = Math.round(hourlyStones * FAST_CLAIM_HOURS);
    const fastClaimRuneShards = Math.floor(FAST_CLAIM_HOURS / PATROL_SHARD_INTERVAL_HOURS) * shardsPerTick;

    return {
      highestClearedStage: stageC,
      hourlyStones,
      elapsedSeconds,
      cappedSeconds,
      capSeconds: PATROL_CAP_SECONDS,
      fillRatio: Math.min(1, cappedSeconds / PATROL_CAP_SECONDS),
      isCapped: elapsedSeconds >= PATROL_CAP_SECONDS,
      pendingStones,
      pendingRuneShards,
      pendingReforgeDew,
      freeFastClaimsLeft: Math.max(0, FAST_CLAIM_FREE_DAILY - this.state.fastClaimFreeUsed),
      freeFastClaimsMax: FAST_CLAIM_FREE_DAILY,
      adFastClaimsLeft: Math.max(0, FAST_CLAIM_AD_DAILY - this.state.fastClaimAdUsed),
      adFastClaimsMax: FAST_CLAIM_AD_DAILY,
      fastClaimStones,
      fastClaimRuneShards,
      canClaim: pendingStones > 0 || pendingRuneShards > 0,
    };
  }

  public claimPatrol(highestClearedStage?: number, nowMs = Date.now()): PatrolClaimResult {
    const snap = this.getPatrolSnapshot(highestClearedStage, nowMs);
    if (!snap.canClaim) {
      return {
        ok: false,
        reason: 'too_soon',
        mode: 'normal',
        hoursClaimed: 0,
        stonesGained: 0,
        runeShardsGained: 0,
        reforgeDewGained: 0,
        totalStones: sectMeta.getProfile().spiritStones,
      };
    }

    const totalStones = sectMeta.grantStones(snap.pendingStones);
    if (snap.pendingRuneShards > 0 || snap.pendingReforgeDew > 0) {
      runeStore.grantMaterials(snap.pendingRuneShards, snap.pendingReforgeDew);
    }

    this.state.patrolStartAt = nowMs;
    this.save();

    const hoursClaimed = Number((snap.cappedSeconds / 3600).toFixed(2));
    analytics.track('patrol_claim', {
      system: 'patrol',
      item_id: 'normal',
      cost_currency: 0,
      stones_gained: snap.pendingStones,
      hours_claimed: hoursClaimed,
    });

    return {
      ok: true,
      mode: 'normal',
      hoursClaimed,
      stonesGained: snap.pendingStones,
      runeShardsGained: snap.pendingRuneShards,
      reforgeDewGained: snap.pendingReforgeDew,
      totalStones,
    };
  }

  /** Instant 4-hour cave fast-claim (daily 1 free + 2 ad) */
  public fastClaimPatrol(
    channel: 'free' | 'ad',
    highestClearedStage?: number,
    nowMs = Date.now()
  ): PatrolClaimResult {
    const snap = this.getPatrolSnapshot(highestClearedStage, nowMs);
    const mode = channel === 'free' ? 'fast_free' : 'fast_ad';

    if (channel === 'free') {
      if (snap.freeFastClaimsLeft <= 0) {
        return {
          ok: false,
          reason: 'daily_limit',
          mode,
          hoursClaimed: 0,
          stonesGained: 0,
          runeShardsGained: 0,
          reforgeDewGained: 0,
          totalStones: sectMeta.getProfile().spiritStones,
        };
      }
      this.state.fastClaimFreeUsed += 1;
    } else {
      if (snap.adFastClaimsLeft <= 0) {
        return {
          ok: false,
          reason: 'daily_limit',
          mode,
          hoursClaimed: 0,
          stonesGained: 0,
          runeShardsGained: 0,
          reforgeDewGained: 0,
          totalStones: sectMeta.getProfile().spiritStones,
        };
      }
      this.state.fastClaimAdUsed += 1;
    }

    const bonusDew = channel === 'ad' ? 1 : 0;
    const totalStones = sectMeta.grantStones(snap.fastClaimStones);
    runeStore.grantMaterials(snap.fastClaimRuneShards, bonusDew);
    this.save();

    analytics.track('patrol_claim', {
      system: 'patrol',
      item_id: mode,
      cost_currency: 0,
      stones_gained: snap.fastClaimStones,
      hours_claimed: FAST_CLAIM_HOURS,
    });

    return {
      ok: true,
      mode,
      hoursClaimed: FAST_CLAIM_HOURS,
      stonesGained: snap.fastClaimStones,
      runeShardsGained: snap.fastClaimRuneShards,
      reforgeDewGained: bonusDew,
      totalStones,
    };
  }

  public getRedDotCount(highestClearedStage?: number, nowMs = Date.now()): number {
    const snap = this.getPatrolSnapshot(highestClearedStage, nowMs);
    let dots = 0;
    if (snap.isCapped || snap.pendingStones >= 10 || snap.pendingRuneShards > 0) dots += 1;
    if (snap.freeFastClaimsLeft > 0) dots += 1;
    return dots;
  }

  public reset(nowMs = Date.now()): void {
    this.state = createDefaultState(nowMs);
    this.save();
  }
}

export const staminaPatrol = new StaminaPatrolStore();
