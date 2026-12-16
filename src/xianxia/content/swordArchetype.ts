/**
 * 「万剑归宗 · 凌霄追踪剑阵 (`sword_myriad`)」核心运动学配置与零 GC 防溢伤分摊索敌算法。
 * Pure TS, strictly 0 heap allocations in combat ticks.
 */

export const BOSS_TARGET_IDX = -99;
export const NO_TARGET_IDX = -1;

export const MYRIAD_SWORD_CONFIG = {
  /** Stage 1: Behind-hero lotus-arc hover array */
  hoverArcSpanRad: (160 * Math.PI) / 180,
  hoverBaseRadius: 2.35,
  hoverOuterRadius: 3.15,
  hoverBaseHeight: 1.75,
  hoverPeakHeight: 3.15,
  hoverBaseDelay: 0.1,
  hoverStaggerStep: 0.022,
  /** Upright cyan-gold Bagua Sword Halo behind hero */
  haloRadius: 4.8,
  grandBurstHaloRadius: 5.8,
  /** Stage 2 & 3: High-agility seek_chain kinematics */
  baseSpeed: 31.5,
  maxSpeed: 42.0,
  turnRateRadPerSec: 11.5,
  reseekRange: 14.0,
  initialScanRange: 32.0,
  reseekDamageBonusPerChain: 0.12,
  maxReseekDamageStacks: 3, // +36% cap
  reseekSpeedBonusPerChain: 0.1,
  /** Anti-overkill assignment caps */
  maxSwordsPerBoss: 4,
  maxSwordsPerElite: 3,
  maxSwordsPerMinion: 2,
  /** Solo-Boss 「游剑绕斩」 orbit loop */
  bossOrbitTangentDist: 3.2,
  bossMaxOrbitLoops: 3,
  /** Lv.5 「万剑归宗 · 诛仙剑海」 3rd-volley burst (Plan A: 14-sword twin-ring climax) */
  grandBurstCycle: 3,
  grandBurstCount: 14,
  /** Knockback factor (-40% vs straight swords per DOC-05 §4.1) */
  knockbackScale: 0.6,
  /** Max candidate pool evaluated per volley (0-GC preallocated) */
  maxCandidates: 48,
} as const;

export interface MyriadAssignableMinion {
  readonly alive: boolean;
  readonly dying: boolean;
  readonly x: number;
  readonly z: number;
  readonly isElite?: boolean;
}

export interface MyriadAssignableBoss {
  readonly alive: boolean;
  readonly x: number;
  readonly z: number;
}

// Module-level zero-GC scratch arrays (never reallocated per volley)
const CAND_IDX = new Int16Array(MYRIAD_SWORD_CONFIG.maxCandidates);
const CAND_SCORE = new Float32Array(MYRIAD_SWORD_CONFIG.maxCandidates);
const CAND_CAP = new Uint8Array(MYRIAD_SWORD_CONFIG.maxCandidates);
const CAND_ASSIGNED = new Uint8Array(MYRIAD_SWORD_CONFIG.maxCandidates);
const DEFAULT_OUT_TARGETS = new Int16Array(32);

/**
 * Computes how many tracking swords spawn for a `sword_myriad` volley and whether this volley is
 * a Lv.5「万剑归宗 · 诛仙剑海」every-3rd-cast 18-sword grand burst.
 */
export function computeMyriadVolleyLayout(
  level: number,
  volleyIndex: number,
  extraCount = 0
): { count: number; isGrandBurst: boolean } {
  const isGrandBurst = level >= 5 && volleyIndex > 0 && volleyIndex % MYRIAD_SWORD_CONFIG.grandBurstCycle === 0;
  if (isGrandBurst) {
    return {
      count: Math.min(18, MYRIAD_SWORD_CONFIG.grandBurstCount + extraCount),
      isGrandBurst: true,
    };
  }
  const base = level >= 5 ? 7 : level >= 4 ? 6 : 5;
  return {
    count: Math.min(11, base + extraCount),
    isGrandBurst: false,
  };
}

/**
 * Computes behind-hero lotus-arc hover geometry for sword index `i` of `count`.
 * Outer ring activates on 18-sword Lv.5 grand bursts for crisp dual-layer golden/cyan spectacle!
 */
export function computeHoverSlot(
  index: number,
  count: number,
  isGrandBurst: boolean
): { hoverAngle: number; hoverRadius: number; hoverHeight: number; hoverDelay: number } {
  const safeCount = Math.max(1, count);
  if (isGrandBurst && safeCount > 10) {
    const innerCount = Math.floor(safeCount * 0.45);
    const isOuter = index >= innerCount;
    const localIdx = isOuter ? index - innerCount : index;
    const localCount = isOuter ? safeCount - innerCount : innerCount;
    const frac = localCount <= 1 ? 0 : localIdx / (localCount - 1) - 0.5;
    const hoverAngle = frac * MYRIAD_SWORD_CONFIG.hoverArcSpanRad;
    const hoverRadius = isOuter
      ? MYRIAD_SWORD_CONFIG.hoverOuterRadius
      : MYRIAD_SWORD_CONFIG.hoverBaseRadius;
    const hoverHeight =
      MYRIAD_SWORD_CONFIG.hoverBaseHeight +
      (1 - Math.abs(frac) * 1.45) * (MYRIAD_SWORD_CONFIG.hoverPeakHeight - MYRIAD_SWORD_CONFIG.hoverBaseHeight) +
      (isOuter ? 0.35 : 0);
    // Symmetric wave launch from outer flanks inward -> crisp crescendo!
    const waveOrder = Math.abs(localIdx - (localCount - 1) * 0.5);
    const hoverDelay = MYRIAD_SWORD_CONFIG.hoverBaseDelay + waveOrder * MYRIAD_SWORD_CONFIG.hoverStaggerStep + (isOuter ? 0.05 : 0);
    return { hoverAngle, hoverRadius, hoverHeight, hoverDelay };
  }

  const frac = safeCount <= 1 ? 0 : index / (safeCount - 1) - 0.5;
  const hoverAngle = frac * MYRIAD_SWORD_CONFIG.hoverArcSpanRad;
  const hoverRadius = MYRIAD_SWORD_CONFIG.hoverBaseRadius + Math.abs(frac) * 0.45;
  const hoverHeight =
    MYRIAD_SWORD_CONFIG.hoverBaseHeight +
    (1 - Math.abs(frac) * 1.5) * (MYRIAD_SWORD_CONFIG.hoverPeakHeight - MYRIAD_SWORD_CONFIG.hoverBaseHeight);
  const hoverDelay = MYRIAD_SWORD_CONFIG.hoverBaseDelay + index * MYRIAD_SWORD_CONFIG.hoverStaggerStep;
  return { hoverAngle, hoverRadius, hoverHeight, hoverDelay };
}

/**
 * Zero-GC Anti-Overkill Multi-Target Assignment (`Boss > Elite > nearest-to-gate`).
 * Writes `swordCount` assigned target indices (`BOSS_TARGET_IDX`, `0..minions.length-1`, or `NO_TARGET_IDX`)
 * into `outTargets` without allocating any JS objects or arrays.
 */
export function assignMyriadTargets(
  heroX: number,
  heroZ: number,
  swordCount: number,
  minions: readonly MyriadAssignableMinion[],
  boss: MyriadAssignableBoss | null,
  outTargets: Int16Array = DEFAULT_OUT_TARGETS
): Int16Array {
  const maxScanSq = MYRIAD_SWORD_CONFIG.initialScanRange * MYRIAD_SWORD_CONFIG.initialScanRange;
  const maxCand = MYRIAD_SWORD_CONFIG.maxCandidates;
  let candCount = 0;

  if (boss && boss.alive) {
    CAND_IDX[candCount] = BOSS_TARGET_IDX;
    CAND_SCORE[candCount] = 10000;
    CAND_CAP[candCount] = MYRIAD_SWORD_CONFIG.maxSwordsPerBoss;
    CAND_ASSIGNED[candCount] = 0;
    candCount++;
  }

  for (let i = 0; i < minions.length; i++) {
    const m = minions[i];
    if (!m.alive || m.dying) continue;
    const dx = m.x - heroX;
    const dz = m.z - heroZ;
    const dSq = dx * dx + dz * dz;
    if (dSq > maxScanSq) continue;

    // Threat score: Elites highest, then demons closest to the left Mountain Gate!
    const score = (m.isElite ? 2400 : 400) + (32 - m.x) * 26 - Math.sqrt(dSq) * 4;
    const cap = m.isElite ? MYRIAD_SWORD_CONFIG.maxSwordsPerElite : MYRIAD_SWORD_CONFIG.maxSwordsPerMinion;

    if (candCount < maxCand) {
      let pos = candCount;
      while (pos > 0 && CAND_SCORE[pos - 1] < score) {
        CAND_IDX[pos] = CAND_IDX[pos - 1];
        CAND_SCORE[pos] = CAND_SCORE[pos - 1];
        CAND_CAP[pos] = CAND_CAP[pos - 1];
        CAND_ASSIGNED[pos] = 0;
        pos--;
      }
      CAND_IDX[pos] = i;
      CAND_SCORE[pos] = score;
      CAND_CAP[pos] = cap;
      CAND_ASSIGNED[pos] = 0;
      candCount++;
    } else if (score > CAND_SCORE[maxCand - 1]) {
      let pos = maxCand - 1;
      while (pos > 0 && CAND_SCORE[pos - 1] < score) {
        CAND_IDX[pos] = CAND_IDX[pos - 1];
        CAND_SCORE[pos] = CAND_SCORE[pos - 1];
        CAND_CAP[pos] = CAND_CAP[pos - 1];
        CAND_ASSIGNED[pos] = 0;
        pos--;
      }
      CAND_IDX[pos] = i;
      CAND_SCORE[pos] = score;
      CAND_CAP[pos] = cap;
      CAND_ASSIGNED[pos] = 0;
    }
  }

  const limit = Math.min(swordCount, outTargets.length);
  if (candCount === 0) {
    for (let s = 0; s < limit; s++) outTargets[s] = NO_TARGET_IDX;
    return outTargets;
  }

  // Round-robin distribution respecting per-target anti-overkill caps; if all caps fill, wrap cleanly!
  let cursor = 0;
  for (let s = 0; s < limit; s++) {
    let picked = -1;
    for (let probe = 0; probe < candCount; probe++) {
      const idx = (cursor + probe) % candCount;
      if (CAND_ASSIGNED[idx] < CAND_CAP[idx]) {
        CAND_ASSIGNED[idx]++;
        picked = CAND_IDX[idx];
        cursor = (idx + 1) % candCount;
        break;
      }
    }
    if (picked === -1) {
      // Every candidate hit its cap (e.g. solo Boss or few enemies left): wrap round-robin!
      picked = CAND_IDX[cursor % candCount];
      cursor = (cursor + 1) % candCount;
    }
    outTargets[s] = picked;
  }
  return outTargets;
}
