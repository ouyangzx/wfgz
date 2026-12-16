import type { DualResonanceInfo, ElementType, IcdGroup, ReactionTrack } from './types';

export type GaugeIcdGroup = IcdGroup;
export type GaugeReactionTrack = ReactionTrack;
export type DualResonanceId = 'res_metal' | 'res_fire' | 'res_water' | 'res_thunder';

export interface DualResonanceEntry extends DualResonanceInfo {
  id: DualResonanceId;
}

export interface DualResonanceBonuses {
  critBonus: number;
  armorPenBonus: number;
  damageMult: number;
  burnDurationBonus: number;
  frozenCritDmgBonus: number;
  iceSlowBonus: number;
  reactionExtraOrbs: number;
  reactionCdRefundSec: number;
  ultChargeMult: number;
}

export interface EnchantFieldSample {
  fire: number;
  ice: number;
  thunder: number;
  poison: number;
}

export type EnchantDecision = 'vaporize_pair' | 'fire' | 'water' | 'thunder' | 'wood' | null;

// ==================== GAUGE & ICD CONSTANTS (DOC-05 §6) ====================

export const STRONG_GAUGE_UNITS = 1.0;
export const WEAK_GAUGE_UNITS = 0.35;
export const REVERSE_CONSUME_UNITS = 0.4;
export const FORWARD_CONSUME_UNITS = 0.85;

export const ICD_RESET_SEC = 2.0;
export const ICD_HIT_INTERVAL = 3;

export const MAX_ICD_ENTITIES = 608; // 0..599 minions, 600 = Boss
export const BOSS_ICD_ENTITY_IDX = 600;
export const MAX_ICD_SLOTS = 8;

export const SEED_BLOOM_CONFIG = {
  maxActiveSeeds: 6,
  seedDurationSec: 9.0,
  hyperbloomBoltCount: 3,
  hyperbloomDamageRatio: 1.15,
  burgeonRadius: 6.2,
  burgeonDamageRatio: 2.35,
  reactionOrbCount: 2,
} as const;

export function slotKeyToIcdIndex(slotKey: string): number {
  switch (slotKey) {
    case 'sword':
      return 0;
    case 'ice':
      return 1;
    case 'lightning':
      return 2;
    case 'vortex':
      return 3;
    case 'custom':
      return 4;
    case 'tower':
      return 5;
    case 'orbit':
      return 6;
    default:
      return 7;
  }
}

/**
 * Zero-GC 2-Tier Internal Cooldown (ICD) Tracker.
 * - `zero_icd`: heavy finishers (破空巨剑 / 天雷柱 / 五指山 / 大招) ALWAYS trigger reactions.
 * - `standard_3hit`: high-frequency multi-hits trigger every 3 hits OR every 2.0 seconds per entity+slot.
 */
export class ElementalIcdTracker {
  private readonly lastTriggerTime = new Float32Array(MAX_ICD_ENTITIES * MAX_ICD_SLOTS);
  private readonly hitCounter = new Uint8Array(MAX_ICD_ENTITIES * MAX_ICD_SLOTS);

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.lastTriggerTime.fill(-99);
    this.hitCounter.fill(0);
  }

  /** Resets ICD state when a minion pool slot respawns (O(8), 0 GC). */
  public clearEntity(entityIdx: number): void {
    if (entityIdx < 0 || entityIdx >= MAX_ICD_ENTITIES) return;
    const base = entityIdx * MAX_ICD_SLOTS;
    for (let s = 0; s < MAX_ICD_SLOTS; s++) {
      this.lastTriggerTime[base + s] = -99;
      this.hitCounter[base + s] = 0;
    }
  }

  public canApplyAura(
    entityIdx: number,
    icdSlot: number,
    icdGroup: GaugeIcdGroup,
    nowSec: number
  ): boolean {
    if (icdGroup === 'zero_icd') return true;
    const safeEntity =
      entityIdx === -99
        ? BOSS_ICD_ENTITY_IDX
        : entityIdx >= 0 && entityIdx < MAX_ICD_ENTITIES
          ? entityIdx
          : MAX_ICD_ENTITIES - 1;
    const flat = safeEntity * MAX_ICD_SLOTS + (icdSlot & 7);

    if (nowSec - this.lastTriggerTime[flat] >= ICD_RESET_SEC) {
      this.lastTriggerTime[flat] = nowSec;
      this.hitCounter[flat] = 1;
      return true;
    }

    const nextCount = this.hitCounter[flat] + 1;
    if (nextCount >= ICD_HIT_INTERVAL) {
      this.lastTriggerTime[flat] = nowSec;
      this.hitCounter[flat] = 0;
      return true;
    }
    this.hitCounter[flat] = nextCount;
    return false;
  }
}

/**
 * Deterministic field enchant priority (DOC-05 §6.6):
 * Strictly `fire > water(ice) > thunder > wood(poison)`.
 * When both fire & ice exceed threshold simultaneously, returns `'vaporize_pair'`
 * so projectiles trigger 极温蒸爆 rather than random overwrite.
 */
export function resolveEnchantPriority(
  sample: EnchantFieldSample,
  threshold = 0.14
): EnchantDecision {
  const hasFire = sample.fire > threshold;
  const hasIce = sample.ice > threshold;
  if (hasFire && hasIce) return 'vaporize_pair';
  if (hasFire) return 'fire';
  if (hasIce) return 'water';
  if (sample.thunder > threshold) return 'thunder';
  if (sample.poison > threshold) return 'wood';
  return null;
}

export function resolveDominantFieldElement(
  sample: EnchantFieldSample,
  threshold = 0.14
): ElementType | null {
  if (sample.fire > threshold) return 'fire';
  if (sample.ice > threshold) return 'water';
  if (sample.thunder > threshold) return 'thunder';
  if (sample.poison > threshold) return 'wood';
  return null;
}

/**
 * 3-Track reaction damage calculator (Level & Numerical Architecture §4.3):
 * - `amplifying`: multiplies triggering hit's raw damage, converging meta reaction weight to 0.65 (prevents 112x quadratic explosion).
 * - `transformative`: anchored to `metaAtkBase × sqrt(inRunGlobalMult)` × realm base × causal mastery (keeps Superconduct/Overload 1:1 competitive Ch.1 -> Ch.30!).
 * - `seed_bloom`: 青木灵丹 hyperbloom / burgeon detonation anchored to `metaAtkBase × sqrt(inRunGlobalMult)`.
 */
export function computeTrackReactionDamage(opts: {
  track: GaugeReactionTrack;
  rawHitDamage: number;
  reactionMult: number;
  realmLevel: number;
  causalCombo: number;
  sectReactionMult: number;
  /** Out-of-run player attack chassis multiplier (sect × artifact × beast/codex × cultivation realm). */
  metaAtkBase?: number;
  /** In-run global damage multiplier (roguelike buffs/oaths/ult), square-root coupled for transformative & bloom. */
  inRunGlobalMult?: number;
}): number {
  const lv = Math.max(1, opts.realmLevel);
  const sectMult = Math.max(1, opts.sectReactionMult);
  const metaAtk = Math.max(1, opts.metaAtkBase ?? 1);
  const inRunRoot = Math.sqrt(Math.max(1, opts.inRunGlobalMult ?? 1));

  if (opts.track === 'amplifying') {
    const convergedReactMult = 1 + 0.65 * (sectMult - 1);
    return Math.round(Math.max(12, opts.rawHitDamage) * opts.reactionMult * convergedReactMult);
  }
  if (opts.track === 'seed_bloom') {
    const base = 48 + lv * 22;
    const mastery = 1 + Math.min(50, Math.max(0, opts.causalCombo)) * 0.02;
    return Math.round(base * metaAtk * inRunRoot * opts.reactionMult * mastery * sectMult);
  }
  // transformative (极寒超导 / 雷火天劫 / 业火毒爆)
  const base = 38 + lv * 18;
  const mastery = 1 + Math.min(50, Math.max(0, opts.causalCombo)) * 0.025;
  return Math.round(base * metaAtk * inRunRoot * opts.reactionMult * mastery * sectMult);
}

/**
 * Dual-Weight Boss Shield Shred (DOC-05 §6.4):
 * - 70% fixed mechanism weight driven by counter element gauge units & reaction count (anti-inflation).
 * - 30% raw damage weight so attack power upgrades still feel rewarding.
 */
export function computeBossShieldDamage(
  rawDmg: number,
  gaugeUnits: number,
  isCounterElement: boolean,
  isReaction: boolean,
  shieldMax: number,
  shieldBreakMult = 1.0
): number {
  const safeMax = Math.max(100, shieldMax);
  const safeGauge = Math.max(0.2, Math.min(2.0, gaugeUnits));
  const counterGaugeMult = isCounterElement ? 2.2 : 0.7;
  const reactionMult = isReaction ? 1.55 : 1.0;

  const mechanismShred = safeMax * 0.042 * safeGauge * counterGaugeMult * reactionMult;
  const rawContrib = Math.max(0, rawDmg) * (isCounterElement ? 1.45 : 0.65);

  const combined = (0.7 * mechanismShred + 0.3 * rawContrib) * Math.max(0.5, shieldBreakMult);
  // Soft single-hit cap (24% of max shield) so late-game builds preserve 10-18s Boss shield pacing
  return Math.max(1, Math.min(safeMax * 0.24, Math.round(combined)));
}

// ==================== DUAL-ELEMENTAL RESONANCE AURAS (DOC-05 §6.6) ====================

const RESONANCE_SPECS: Record<DualResonanceId, DualResonanceEntry> = {
  res_metal: {
    id: 'res_metal',
    element: 'metal',
    icon: '⚔️⚔️',
    name: '双金共鸣',
    desc: '全法术暴击率 +18% · 破甲 +15%',
  },
  res_fire: {
    id: 'res_fire',
    element: 'fire',
    icon: '🔥🔥',
    name: '双火共鸣',
    desc: '全法术增伤 +18% · 灼烧延长 +1.5秒',
  },
  res_water: {
    id: 'res_water',
    element: 'water',
    icon: '❄️❄️',
    name: '双冰共鸣',
    desc: '暴击率 +15% · 冻结目标暴伤 +30%',
  },
  res_thunder: {
    id: 'res_thunder',
    element: 'thunder',
    icon: '⚡⚡',
    name: '双雷共鸣',
    desc: '剑心充能 +25% · 反应额外产灵珠并返还 4% 调息',
  },
};

export function detectDualElementResonances(
  unlockedElements: readonly ElementType[],
  customElements: readonly ElementType[] = []
): DualResonanceInfo[] {
  let metal = 0;
  let fire = 0;
  let water = 0;
  let thunder = 0;

  const tally = (el: ElementType) => {
    if (el === 'metal') metal++;
    else if (el === 'fire') fire++;
    else if (el === 'water') water++;
    else if (el === 'thunder') thunder++;
  };

  for (let i = 0; i < unlockedElements.length; i++) tally(unlockedElements[i]);
  for (let i = 0; i < customElements.length; i++) tally(customElements[i]);

  const active: DualResonanceEntry[] = [];
  if (metal >= 2) active.push(RESONANCE_SPECS.res_metal);
  if (fire >= 2) active.push(RESONANCE_SPECS.res_fire);
  if (water >= 2) active.push(RESONANCE_SPECS.res_water);
  if (thunder >= 2) active.push(RESONANCE_SPECS.res_thunder);
  return active;
}

export function computeDualResonanceBonuses(
  resonances: readonly DualResonanceInfo[],
  out?: DualResonanceBonuses
): DualResonanceBonuses {
  const target: DualResonanceBonuses = out ?? {
    critBonus: 0,
    armorPenBonus: 0,
    damageMult: 1,
    burnDurationBonus: 0,
    frozenCritDmgBonus: 0,
    iceSlowBonus: 0,
    reactionExtraOrbs: 0,
    reactionCdRefundSec: 0,
    ultChargeMult: 1,
  };

  target.critBonus = 0;
  target.armorPenBonus = 0;
  target.damageMult = 1;
  target.burnDurationBonus = 0;
  target.frozenCritDmgBonus = 0;
  target.iceSlowBonus = 0;
  target.reactionExtraOrbs = 0;
  target.reactionCdRefundSec = 0;
  target.ultChargeMult = 1;

  for (let i = 0; i < resonances.length; i++) {
    const id = resonances[i].id;
    if (id === 'res_metal') {
      target.critBonus += 0.18;
      target.armorPenBonus += 0.15;
    } else if (id === 'res_fire') {
      target.damageMult *= 1.18;
      target.burnDurationBonus += 1.5;
    } else if (id === 'res_water') {
      target.critBonus += 0.15;
      target.frozenCritDmgBonus += 0.3;
      target.iceSlowBonus += 0.15;
    } else if (id === 'res_thunder') {
      target.ultChargeMult *= 1.25;
      target.reactionExtraOrbs += 1;
      target.reactionCdRefundSec += 0.04;
    }
  }

  return target;
}
