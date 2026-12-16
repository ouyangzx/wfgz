import type { QualityPreset } from './types';

/**
 * Single Source of Truth for 《万法归宗》 Long-Term Numerical Balance Formulas
 * (Level & Numerical Architecture §3, §5, §6, §7).
 * Zero Three.js or DOM dependencies so headless simulations (`scripts/sim-balance.ts`)
 * import and validate the exact same production math.
 */

// ==================== 1. MAINLINE 30-CHAPTER CURVE FORMULAS (§3.1) ====================

/** Exact per-chapter jump multipliers r(2)..r(30) producing the verified 1.00x -> 277.36x corridor. */
export const CHAPTER_STEP_RATIOS: readonly number[] = [
  1.0, // Ch.1 (anchor)
  1.18, // Ch.2 -> 1.18x
  1.18, // Ch.3 -> 1.39x
  1.36, // Ch.4 -> 1.89x (D1 Checkpoint 1: Flame Trial)
  1.16, // Ch.5 -> 2.20x
  1.38, // Ch.6 -> 3.03x (D2 Major Checkpoint: Magma Rift)
  1.15, // Ch.7 -> 3.49x
  1.16, // Ch.8 -> 4.04x
  1.16, // Ch.9 -> 4.69x
  1.4, // Ch.10 -> 6.57x (D3-D5 Dual Boss Milestone)
  1.14, // Ch.11 -> 7.49x
  1.15, // Ch.12 -> 8.61x
  1.16, // Ch.13 -> 9.99x
  1.34, // Ch.14 -> 13.38x (D7 Mid-Game Checkpoint)
  1.16, // Ch.15 -> 15.52x
  1.16, // Ch.16 -> 18.01x
  1.17, // Ch.17 -> 21.07x
  1.35, // Ch.18 -> 28.44x (D10-D12 Synergy Checkpoint)
  1.15, // Ch.19 -> 32.71x
  1.32, // Ch.20 -> 43.18x (D14 Nascent/Spirit Transformation Gate)
  1.14, // Ch.21 -> 49.22x
  1.32, // Ch.22 -> 64.97x (D16 Nine-Tailed Mirage Checkpoint)
  1.14, // Ch.23 -> 74.07x
  1.15, // Ch.24 -> 85.18x
  1.3, // Ch.25 -> 110.73x (D20 Grandmaster Sword Fiend)
  1.15, // Ch.26 -> 127.34x
  1.16, // Ch.27 -> 147.72x
  1.17, // Ch.28 -> 172.83x
  1.18, // Ch.29 -> 203.94x
  1.36, // Ch.30 -> 277.36x (D30 Great Ascension Finale: Zhu Yin)
];

/** Precomputed exact cumulative HP multiplier for Chapter 1..30 (and extensible Ch.31+!). */
export function computeChapterHpMult(chapterNum: number): number {
  const c = Math.max(1, Math.floor(chapterNum));
  let m = 1.0;
  const maxPredefined = Math.min(c, CHAPTER_STEP_RATIOS.length);
  for (let k = 2; k <= maxPredefined; k++) {
    m *= CHAPTER_STEP_RATIOS[k - 1];
  }
  // Smooth future extension for Ch.31+ (Immortal Ascension realms)
  for (let k = CHAPTER_STEP_RATIOS.length + 1; k <= c; k++) {
    m *= k % 5 === 0 ? 1.28 : 1.14;
  }
  return Number(m.toFixed(2));
}

/** M_gateDmg(c) = 1 + 0.52*(c-1) + 0.024*(c-1)^1.85 -> Ch.1=1.00x, Ch.4=2.74x, Ch.6=4.07x (20-26 hit tension corridor!). */
export function computeChapterGateDamageMult(chapterNum: number): number {
  const d = Math.max(0, Math.floor(chapterNum) - 1);
  return Number((1 + 0.52 * d + 0.024 * Math.pow(d, 1.85)).toFixed(2));
}

/** M_speed(c) = min(1.30, 1 + 0.0105*(c-1)) -> Plan A caps at 1.30x so Ch.30 rushers stay readable (>=7.5s crossing). */
export function computeChapterSpeedMult(chapterNum: number): number {
  const d = Math.max(0, Math.floor(chapterNum) - 1);
  return Number(Math.min(1.3, 1 + 0.0105 * d).toFixed(2));
}

/** RecPower(c) = round(100 * M_hp(c)^1.45) -> 100 (Ch.1) to 348,667 (Ch.30). */
export function computeChapterRecPower(hpMult: number): number {
  return Math.round(100 * Math.pow(Math.max(1, hpMult), 1.45));
}

// ==================== 2. WAVE, ELITE & BOSS SCALING (§6.1) ====================

/**
 * Plan A+ Mid-Game Calibrated wave resilience multipliers aligned with the 8x-13x in-run DPS curve:
 * - W1 = 1.00x (crisp mortal opening, 1-2 hits on fodder so Lv.2 breaks through in 14-19s)
 * - W2 = 2.45x (prevents 1-hit stray melts; enables primer->detonator elemental reactions!)
 * - W3 = 4.10x (chunky mid-game frontline alongside Mid-Boss so Lv.3 branch power spike is felt!)
 * - W4 = 3.65x (deliberately < W3 for PEAK musou flood relief, yet +70% tankier than old 2.15x so mobs enter mid-field!)
 * - W5 = 5.60x (serious final-wave vanguard pressure alongside Final Boss!)
 * - Endless W6+ = 5.60 * 1.24^(w-5) for a real late-game survival wall.
 *
 * Optional `waveProgress` in [0, 1] adds a gentle 0% -> +18% intra-wave ramp on W2+ so late-wave
 * spawns keep pace with mid-wave level-ups without jarring wave-boundary cliffs.
 */
export function computeWaveMinionHpScale(wave: number, waveProgress = 0): number {
  const w = Math.max(1, Math.floor(wave));
  const clampedProg = Math.max(0, Math.min(1, Number.isFinite(waveProgress) ? waveProgress : 0));
  const intraWaveRamp = w >= 2 ? 1 + clampedProg * 0.18 : 1.0;
  let base: number;
  switch (w) {
    case 1:
      base = 1.0;
      break;
    case 2:
      base = 2.45;
      break;
    case 3:
      base = 4.1;
      break;
    case 4:
      base = 3.65;
      break;
    case 5:
      base = 5.6;
      break;
    default:
      base = 5.6 * Math.pow(1.24, w - 5);
      break;
  }
  return Number((base * intraWaveRamp).toFixed(3));
}

/** Minimum base HP floor for Elite minions so squishy imp/runner rolls never become paper elites. */
export const ELITE_MIN_BASE_HP = 48;

/** Elite HP multiplier: 7.8x (Ch.1) scaling smoothly to 10.8x (Ch.26-30). */
export function computeEliteHpMultiplier(chapterNum: number): number {
  const d = Math.min(25, Math.max(0, Math.floor(chapterNum) - 1));
  return Number((7.8 + 0.12 * d).toFixed(2));
}

/** Boss wave scaling: Mid-Boss W3 = 1.00x, Final Boss W5 = 1.52x, Endless W6+ scales 1.18^(w-5). */
export function computeBossWaveMultiplier(wave: number): number {
  const w = Math.max(1, Math.floor(wave));
  if (w <= 3) return 1.0;
  if (w === 4) return 1.25;
  if (w === 5) return 1.52;
  return Number((1.52 * Math.pow(1.18, w - 5)).toFixed(3));
}

// ==================== 3. ADAPTIVE BOSS TENACITY CAP (§6.2) ====================

export interface AdaptiveBossCapProfile {
  tier: 'challenge' | 'overpower' | 'stomp';
  powerRatio: number;
  singleHitCapRatio: number;
  dpsWindowCapRatio: number;
  overflowScale: number;
}

/**
 * Power-ratio driven Boss tenacity cap (§6.2):
 * - R < 1.35: Challenge / on-curve fight -> 4% single hit, 8.5%/s window, x0.14 overflow (14-22s fight)
 * - 1.35 <= R < 2.20: Revenge / mild overpower -> 8% single hit, 18%/s window, x0.35 overflow (7-12s fight)
 * - R >= 2.20: Farm / absolute overpower -> uncapped! (2-5s crisp melt)
 */
export function computeAdaptiveBossCap(
  playerCombatPower: number,
  recCombatPower: number
): AdaptiveBossCapProfile {
  const ratio = Math.max(0.1, playerCombatPower / Math.max(1, recCombatPower));
  if (ratio >= 2.2) {
    return {
      tier: 'stomp',
      powerRatio: Number(ratio.toFixed(2)),
      singleHitCapRatio: 1.0,
      dpsWindowCapRatio: 1.0,
      overflowScale: 1.0,
    };
  }
  if (ratio >= 1.35) {
    return {
      tier: 'overpower',
      powerRatio: Number(ratio.toFixed(2)),
      singleHitCapRatio: 0.08,
      dpsWindowCapRatio: 0.18,
      overflowScale: 0.35,
    };
  }
  return {
    tier: 'challenge',
    powerRatio: Number(ratio.toFixed(2)),
    singleHitCapRatio: 0.04,
    dpsWindowCapRatio: 0.085,
    overflowScale: 0.14,
  };
}

// ==================== 4. QUALITY DENSITY CAP & COMPENSATION (§5.1) ====================

export interface QualityDensityProfile {
  activeCap: number;
  spawnRateMult: number;
  /** Applied to single-minion HP & XP weight so total EHP and total XP remain invariant across quality presets! */
  compensationMult: number;
}

export function computeQualityDensityProfile(
  preset: QualityPreset,
  wave: number
): QualityDensityProfile {
  const isPeak = wave === 4;
  if (preset === 'eco') {
    return {
      activeCap: isPeak ? 170 : 145,
      spawnRateMult: 0.7,
      compensationMult: 1.42,
    };
  }
  if (preset === 'medium') {
    return {
      activeCap: isPeak ? 220 : 190,
      spawnRateMult: 0.85,
      compensationMult: 1.18,
    };
  }
  return {
    activeCap: isPeak ? 280 : 240,
    spawnRateMult: 1.0,
    compensationMult: 1.0,
  };
}

// ==================== 5. WAVE XP BUDGET & ANTI-MATTHEW-EFFECT DROPPER (§5.3) ====================

/** 15-level Plan A in-run cultivation curve (14-19s first breakthrough, smooth +2 lv/wave pacing). */
export const XP_TABLE_EXTENDED: readonly number[] = [
  28, 52, 82, 120, 168, 225, 295, 380, 480, 600, 740, 900, 1080, 1280, 1500,
];

/** Exact per-wave XP budgets aligned to WAVE_TARGET_LEVELS = [2, 4, 6, 8, 10] (cumul: 32, 162, 442, 942, 1762). */
export const WAVE_XP_BUDGETS: readonly number[] = [32, 130, 280, 500, 820];

export function getWaveXpBudget(wave: number): number {
  const w = Math.max(1, Math.floor(wave));
  if (w <= WAVE_XP_BUDGETS.length) return WAVE_XP_BUDGETS[w - 1];
  return Math.round(820 + (w - 5) * 180);
}

/**
 * Dynamic XP gem drop rate P_xp(u) eliminating Matthew Effect (§5.3):
 * - u < 0.60 -> 0.55 (low-power catch-up so players never miss Lv.3 branch!)
 * - 0.60 <= u < 1.00 -> 0.36 (standard flow)
 * - u >= 1.00 -> 0.10 (high-power overflow brake, still feels lively)
 */
export function computeWaveXpDropChance(waveXpDropped: number, waveXpBudget: number): number {
  const u = Math.max(0, waveXpDropped) / Math.max(1, waveXpBudget);
  if (u < 0.6) return 0.55;
  if (u < 1.0) return 0.36;
  return 0.1;
}

// ==================== 6. SWORD TOWER 100-FLOOR & MINE SCALING (§3.2) ====================

/**
 * 4-segment piecewise exponential Sword Tower curve (F1..F100) + x1.15 milestone boss bonus every 5 floors:
 * - F1-25:  x1.12/floor  (F1=1.00x, F10=3.19x, F25=17.46x)
 * - F26-50: x1.078/floor (F40=53.9x, F50=114.1x)
 * - F51-75: x1.042/floor (F75=319.2x)
 * - F76-100: x1.038/floor (F100=811.0x)
 */
export function computeTowerFloorHpMult(floor: number): number {
  const f = Math.max(1, Math.min(100, Math.floor(floor)));
  let m = 1.0;
  for (let k = 2; k <= f; k++) {
    if (k <= 25) m *= 1.12;
    else if (k <= 50) m *= 1.078;
    else if (k <= 75) m *= 1.042;
    else m *= 1.038;
  }
  if (f % 5 === 0) {
    m *= 1.15;
  }
  return Number(m.toFixed(2));
}

/** Spirit Mine adaptive minion HP: always ~half as durable as current mainline chapter for crisp mowing! */
export function computeMineDynamicHpMult(highestClearedChapter: number): number {
  const refChapter = Math.max(1, Math.floor(highestClearedChapter) - 1);
  return Number(Math.max(0.42, 0.42 * computeChapterHpMult(refChapter)).toFixed(2));
}

// ==================== 7. EFFECTIVE POWER & GUOCHAO NUMBER FORMATTING ====================

/**
 * Anchors Player Combat Power to the exact same exponent as RecPower(c) = 100 * M_hp(c)^1.45,
 * so R = PlayerPower / RecPower(c) reflects true Effective DPS vs Stage EHP across Ch.1 -> Ch.30!
 */
export function computeUnifiedCombatPower(
  effectiveDpsMult: number,
  totalGateMaxHp: number
): number {
  const dps = Math.max(1, effectiveDpsMult);
  const survFactor = Math.pow(Math.max(1, totalGateMaxHp / 100), 0.05);
  return Math.round(100 * Math.pow(dps, 1.45) * survFactor);
}

/** Guochao compact number formatter (e.g. 1.25万, 3.42亿). */
export function formatChineseNumber(value: number): string {
  const n = Math.round(value);
  const abs = Math.abs(n);
  if (abs >= 100_000_000) {
    return `${(n / 100_000_000).toFixed(2)}亿`;
  }
  if (abs >= 100_000) {
    return `${(n / 10_000).toFixed(1)}万`;
  }
  if (abs >= 10_000) {
    return `${(n / 10_000).toFixed(2)}万`;
  }
  return n.toLocaleString();
}

export interface PowerReadinessBadge {
  label: string;
  cssClass: 'stomp' | 'ready' | 'tight' | 'hard';
  ratio: number;
}

export function getPowerReadinessBadge(
  playerPower: number,
  recPower: number
): PowerReadinessBadge {
  const ratio = playerPower / Math.max(1, recPower);
  if (ratio >= 2.2) return { label: '碾压速通', cssClass: 'stomp', ratio };
  if (ratio >= 1.05) return { label: '稳妥破境', cssClass: 'ready', ratio };
  if (ratio >= 0.72) return { label: '克制可胜', cssClass: 'tight', ratio };
  return { label: '高压越级', cssClass: 'hard', ratio };
}

// ==================== 8. UNIFIED COOLDOWN, HASTE & REFUND BUDGET (Plan A) ====================

/** Hard ceiling on additive static haste pool: maxCooldown >= baseCD / (1 + 0.85) ≈ 0.54x baseCD. */
export const STATIC_HASTE_CAP = 0.85;
/** Hard ceilings on dynamic cooldown tick-rate multiplier (additive burst haste, never multiplicative 5.28x!). */
export const DYNAMIC_TICK_CAP_NORMAL = 1.45;
export const DYNAMIC_TICK_CAP_ULT = 1.85;
/** Maximum fraction of a slot's maxCooldown that all refund sources combined may shave in a single cast cycle. */
export const PER_CYCLE_CD_REFUND_CAP_RATIO = 0.25;

/** Per-slot physical minimum cooldown floor so heavy skills never collapse to 0.25s machine-gun spam. */
export function computeSlotMinCooldownFloor(baseCooldown: number): number {
  const safeBase = Math.max(0.5, baseCooldown);
  return Math.max(0.55, Number((safeBase * 0.42).toFixed(2)));
}

/**
 * Unified Static Cooldown (Gate 1):
 * Replaces unconstrained multiplicative CDR chains with a diminishing-returns additive haste pool:
 *   effectiveCD = max(slotFloor, baseCD * branchCdMult * heavyCastMult / (1 + min(0.85, staticHaste)))
 * Note: `inDomainBuff` is intentionally EXCLUDED here and applied ONLY once inside `computeDynamicCdTickRate`
 * (fixes the former 0.68 / 1.45 = 2.13x Sword Domain double-dipping bug!).
 */
export function computeUnifiedStaticCooldown(opts: {
  baseCooldown: number;
  level: number;
  hasRapid?: boolean;
  branchCdMult?: number;
  heavyCastMult?: number;
  /** Out-of-run + weekly cooldown multiplier (e.g. 1.0 -> 0.62); converted smoothly into additive haste. */
  metaCooldownMult?: number;
  /** Extra additive static haste from Lv.8 breakthrough (+0.08), lone_blade (+0.25), etc. */
  extraStaticHaste?: number;
  /** Transcension ascend stacks (Lv.6+ / endless): +4% haste/stack, capped at +24%. */
  ascendStacks?: number;
}): number {
  const safeBase = Math.max(0.5, opts.baseCooldown);
  const clampedLv = Math.max(1, Math.min(5, Math.floor(opts.level)));
  const levelHaste = (clampedLv - 1) * 0.03; // Lv.1=0%, Lv.5=+12%
  const rapidHaste = opts.hasRapid ? 0.15 : 0;
  const metaMult = Math.max(0.62, Math.min(1.5, opts.metaCooldownMult ?? 1.0));
  // If weekly affix slows cooldown (>1.0), treat it as a penalty multiplier; if <1.0 convert cleanly to haste.
  const metaHaste = metaMult < 1.0 ? 1 / metaMult - 1 : 0;
  const metaSlowPenalty = metaMult > 1.0 ? metaMult : 1.0;
  const extraLevels = Math.max(0, Math.floor(opts.level) - 5) + Math.max(0, Math.floor(opts.ascendStacks ?? 0));
  const transcendHaste = Math.min(0.24, extraLevels * 0.04);

  const staticHaste = Math.min(
    STATIC_HASTE_CAP,
    Math.max(0, levelHaste + rapidHaste + metaHaste + (opts.extraStaticHaste ?? 0) + transcendHaste)
  );

  const penaltyMult = (opts.branchCdMult ?? 1.0) * (opts.heavyCastMult ?? 1.0) * metaSlowPenalty;
  const floor = computeSlotMinCooldownFloor(safeBase);
  const raw = (safeBase * penaltyMult) / (1 + staticHaste);
  return Number(Math.max(floor, raw).toFixed(3));
}

/**
 * Unified Dynamic Cooldown Tick-Rate (Gate 2):
 * Additive burst haste capped at 1.45x (normal) / 1.85x (during Sword Immortal Ultimate).
 */
export function computeDynamicCdTickRate(opts: {
  inDomainBuff: boolean;
  perfectDashActive: boolean;
  thunderPylonActive: boolean;
  ultimateActive: boolean;
}): number {
  let burstHaste = 0;
  if (opts.inDomainBuff) burstHaste += 0.25;
  if (opts.perfectDashActive) burstHaste += 0.2;
  if (opts.thunderPylonActive) burstHaste += 0.2;
  if (opts.ultimateActive) burstHaste += 0.5;
  const cap = opts.ultimateActive ? DYNAMIC_TICK_CAP_ULT : DYNAMIC_TICK_CAP_NORMAL;
  return Number(Math.min(cap, 1 + burstHaste).toFixed(3));
}
