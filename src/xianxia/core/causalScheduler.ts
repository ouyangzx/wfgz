import {
  FIELD_CELL_COUNT,
  FIELD_CELL_SIZE,
  FIELD_COLS,
  FIELD_MIN_X,
  FIELD_MIN_Z,
  FIELD_ROWS,
} from './elementalField';
import type { ElementType } from './types';

export const CAUSAL_QUEUE_CAPACITY = 64;
export const CAUSAL_DECAY_GAMMA = 0.68;
export const CAUSAL_MAX_HOPS = 4;
export const CAUSAL_MIN_ENERGY = 0.25;

/** 32-bit rule bitmask to guarantee acyclic multi-hop causality (DOC-05 §3.3). */
export const CAUSAL_RULE_BITS = {
  SUPERCONDUCT: 1 << 0,
  ICE_SHATTER: 1 << 1,
  VAPORIZE: 1 << 2,
  OVERLOAD: 1 << 3,
  MAGMA_QUAKE: 1 << 4,
  PLAGUE_DETONATE: 1 << 5,
  WOOD_WATER_BLOOM: 1 << 6,
  SWORD_FIRE: 1 << 7,
  SWORD_FROST: 1 << 8,
  FROST_CONDUCT: 1 << 9,
  DOMINO_CORPSE: 1 << 10,
  CRIT_LIGHTNING: 1 << 11,
  MYRIAD_THUNDER: 1 << 12,
  WOOD_TO_FIRE: 1 << 13,
  SEED_HYPERBLOOM: 1 << 14,
  SEED_BURGEON: 1 << 15,
} as const;

export type CausalPhase = 1 | 2 | 3;

export interface CausalEventSlot {
  active: boolean;
  phase: CausalPhase;
  ruleBit: number;
  ruleId: string;
  element: ElementType;
  x: number;
  z: number;
  cellIdx: number;
  baseDamage: number;
  radius: number;
  hitCount: number;
  hop: number;
  energy: number;
  visitedRuleMask: number;
  sourceSlotKey: string;
  extraParam: number;
}

export interface CausalEnqueueInput {
  phase: CausalPhase;
  ruleBit: number;
  ruleId: string;
  element: ElementType;
  x: number;
  z: number;
  baseDamage: number;
  radius: number;
  hop?: number;
  energy?: number;
  visitedRuleMask?: number;
  sourceSlotKey?: string;
  extraParam?: number;
}

export interface CausalFrameBudget {
  phase1Cap?: number;
  phase2Cap: number;
  phase3Cap?: number;
}

/**
 * Spatial Bucket Coalescing soft-scaling damage formula (DOC-05 §3.2):
 * D_coalesced = D_base * (1 + 0.35 * ln(1 + N_hits)) * energy
 */
export function computeCoalescedDamage(
  baseDamage: number,
  hitCount: number,
  energy: number
): number {
  const n = hitCount > 1 ? hitCount : 1;
  const scale = n <= 1 ? 1.0 : 1.0 + 0.35 * Math.log(1 + n);
  return Math.max(1, Math.round(baseDamage * scale * Math.max(CAUSAL_MIN_ENERGY, energy)));
}

export function computeCoalescedRadius(
  baseRadius: number,
  hitCount: number,
  energy: number
): number {
  const bonus = hitCount > 1 ? Math.min(2.2, 0.35 * (hitCount - 1)) : 0;
  const energyFactor = Math.max(0.65, Math.min(1.0, 0.4 + 0.6 * energy));
  return (baseRadius + bonus) * energyFactor;
}

function worldToFieldCell(wx: number, wz: number): number {
  let c = Math.floor((wx - FIELD_MIN_X) / FIELD_CELL_SIZE);
  let r = Math.floor((wz - FIELD_MIN_Z) / FIELD_CELL_SIZE);
  if (c < 0) c = 0;
  else if (c >= FIELD_COLS) c = FIELD_COLS - 1;
  if (r < 0) r = 0;
  else if (r >= FIELD_ROWS) r = FIELD_ROWS - 1;
  return r * FIELD_COLS + c;
}

function createEmptySlot(): CausalEventSlot {
  return {
    active: false,
    phase: 2,
    ruleBit: 0,
    ruleId: '',
    element: 'fire',
    x: 0,
    z: 0,
    cellIdx: 0,
    baseDamage: 0,
    radius: 3,
    hitCount: 1,
    hop: 0,
    energy: 1.0,
    visitedRuleMask: 0,
    sourceSlotKey: 'sword',
    extraParam: 0,
  };
}

/**
 * Zero-GC 64-slot 3-Phase Multi-Hop Causal Scheduler (DOC-05 §3.1 - §3.3).
 * - Flattens all nested combat reactions into O(1) enqueues.
 * - Coalesces same-cell same-rule hits within the same frame via 288-cell TypedArray buckets.
 * - Enforces energy decay (gamma=0.68, h_max=4, E_min=0.25) + 32-bit visitedRuleMask cycle guard.
 * - Defers excess events smoothly to the next frame for musical domino pacing without P99 spikes.
 */
export class CausalScheduler {
  private readonly slots: CausalEventSlot[] = Array.from(
    { length: CAUSAL_QUEUE_CAPACITY },
    createEmptySlot
  );
  private readonly bucketStamp = new Uint16Array(FIELD_CELL_COUNT);
  private readonly bucketSlotIdx = new Int16Array(FIELD_CELL_COUNT);
  private readonly bucketRuleBit = new Uint32Array(FIELD_CELL_COUNT);
  private frameGen = 1;
  private pendingCount = 0;
  private cursor = 0;

  public clear(): void {
    for (let i = 0; i < CAUSAL_QUEUE_CAPACITY; i++) {
      this.slots[i].active = false;
    }
    this.bucketStamp.fill(0);
    this.bucketSlotIdx.fill(-1);
    this.bucketRuleBit.fill(0);
    this.frameGen = 1;
    this.pendingCount = 0;
    this.cursor = 0;
  }

  public getPendingCount(): number {
    return this.pendingCount;
  }

  private advanceFrameGen(): void {
    this.frameGen = (this.frameGen + 1) & 0xffff;
    if (this.frameGen === 0) {
      this.bucketStamp.fill(0);
      this.frameGen = 1;
    }
  }

  public enqueue(input: CausalEnqueueInput): boolean {
    const hop = input.hop ?? 0;
    const energy = input.energy ?? 1.0;
    const mask = (input.visitedRuleMask ?? 0) >>> 0;
    const bit = input.ruleBit >>> 0;

    if (hop >= CAUSAL_MAX_HOPS || energy < CAUSAL_MIN_ENERGY) {
      return false;
    }
    if (bit !== 0 && (mask & bit) !== 0) {
      return false;
    }

    const cellIdx = worldToFieldCell(input.x, input.z);

    // 288-Cell Spatial Bucket Coalescing: merge same-cell same-rule triggers in O(1)
    if (
      bit !== 0 &&
      this.bucketStamp[cellIdx] === this.frameGen &&
      this.bucketRuleBit[cellIdx] === bit
    ) {
      const existingIdx = this.bucketSlotIdx[cellIdx];
      if (existingIdx >= 0 && existingIdx < CAUSAL_QUEUE_CAPACITY) {
        const existing = this.slots[existingIdx];
        if (existing.active && existing.phase === input.phase && existing.ruleBit === bit) {
          const prevN = existing.hitCount;
          const nextN = prevN + 1;
          existing.x = (existing.x * prevN + input.x) / nextN;
          existing.z = (existing.z * prevN + input.z) / nextN;
          existing.hitCount = nextN;
          if (input.baseDamage > existing.baseDamage) existing.baseDamage = input.baseDamage;
          if (input.radius > existing.radius) existing.radius = input.radius;
          if (energy > existing.energy) existing.energy = energy;
          if (hop < existing.hop) existing.hop = hop;
          existing.visitedRuleMask = (existing.visitedRuleMask | mask) >>> 0;
          return true;
        }
      }
    }

    // Find a free pre-allocated slot in ring order
    let freeIdx = -1;
    for (let step = 0; step < CAUSAL_QUEUE_CAPACITY; step++) {
      const idx = (this.cursor + step) % CAUSAL_QUEUE_CAPACITY;
      if (!this.slots[idx].active) {
        freeIdx = idx;
        this.cursor = (idx + 1) % CAUSAL_QUEUE_CAPACITY;
        break;
      }
    }
    if (freeIdx === -1) return false;

    const slot = this.slots[freeIdx];
    slot.active = true;
    slot.phase = input.phase;
    slot.ruleBit = bit;
    slot.ruleId = input.ruleId;
    slot.element = input.element;
    slot.x = input.x;
    slot.z = input.z;
    slot.cellIdx = cellIdx;
    slot.baseDamage = input.baseDamage;
    slot.radius = input.radius;
    slot.hitCount = 1;
    slot.hop = hop;
    slot.energy = energy;
    slot.visitedRuleMask = mask;
    slot.sourceSlotKey = input.sourceSlotKey ?? 'sword';
    slot.extraParam = input.extraParam ?? 0;

    if (bit !== 0) {
      this.bucketStamp[cellIdx] = this.frameGen;
      this.bucketSlotIdx[cellIdx] = freeIdx;
      this.bucketRuleBit[cellIdx] = bit;
    }

    this.pendingCount += 1;
    return true;
  }

  /**
   * Schedules a multi-hop follow-up event with automatic energy decay (gamma=0.68)
   * and visitedRuleMask propagation so A -> B -> A oscillation is mathematically impossible.
   */
  public enqueueChildHop(
    parent: Readonly<CausalEventSlot>,
    next: Omit<CausalEnqueueInput, 'hop' | 'energy' | 'visitedRuleMask'>,
    decayGamma = CAUSAL_DECAY_GAMMA
  ): boolean {
    const nextHop = parent.hop + 1;
    const nextEnergy = parent.energy * decayGamma;
    const nextMask = (parent.visitedRuleMask | parent.ruleBit) >>> 0;
    return this.enqueue({
      ...next,
      hop: nextHop,
      energy: nextEnergy,
      visitedRuleMask: nextMask,
    });
  }

  /**
   * Settles queued causal events in strict 3-phase priority order:
   * Phase 1 (五行相生演化) -> Phase 2 (五行相克/超导引爆) -> Phase 3 (派生收尾/尸爆/天雷/追踪折返).
   * Overflow events stay queued for the following frame.
   */
  public settleFrame(
    budgets: CausalFrameBudget,
    handler: (
      ev: Readonly<CausalEventSlot>,
      coalescedDamage: number,
      coalescedRadius: number
    ) => void
  ): number {
    if (this.pendingCount <= 0) {
      this.advanceFrameGen();
      return 0;
    }

    const p1Cap = Math.max(1, budgets.phase1Cap ?? 4);
    const p2Cap = Math.max(1, budgets.phase2Cap);
    const p3Cap = Math.max(1, budgets.phase3Cap ?? 5);

    // Advance spatial bucket generation so newly spawned child hops during settlement
    // coalesce cleanly into next-frame buckets rather than colliding with settling slots!
    this.advanceFrameGen();

    let settled = 0;
    settled += this.settlePhase(1, p1Cap, handler);
    settled += this.settlePhase(2, p2Cap, handler);
    settled += this.settlePhase(3, p3Cap, handler);
    return settled;
  }

  private settlePhase(
    phase: CausalPhase,
    cap: number,
    handler: (
      ev: Readonly<CausalEventSlot>,
      coalescedDamage: number,
      coalescedRadius: number
    ) => void
  ): number {
    let count = 0;
    for (let i = 0; i < CAUSAL_QUEUE_CAPACITY && count < cap; i++) {
      const slot = this.slots[i];
      if (!slot.active || slot.phase !== phase) continue;
      slot.active = false;
      this.pendingCount = Math.max(0, this.pendingCount - 1);

      const dmg = computeCoalescedDamage(slot.baseDamage, slot.hitCount, slot.energy);
      const rad = computeCoalescedRadius(slot.radius, slot.hitCount, slot.energy);
      handler(slot, dmg, rad);
      count += 1;
    }
    return count;
  }
}
