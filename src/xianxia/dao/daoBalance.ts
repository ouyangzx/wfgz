import { SpellCarrier, SpellModifier, SpellRank, SpellSpec, SpellTrigger } from '../core/types';

/**
 * Current normalized budget version.
 * Spells saved before v2 had run-time `realmLevel` baked into `baseDamage` (causing 15x Lv.1 inflation).
 */
export const SPELL_BUDGET_VERSION = 3;

/**
 * Lv.1 Normalized Target DPS Budget by Spell Rank.
 * Comparable to Lv.1 BUILTIN_SPELLS (sword ~47 DPS, ice ~42 DPS, thunder ~55 DPS, vortex ~44 DPS),
 * giving Dao Secret Spells a crisp 1.25x~1.85x signature edge without breaking progression!
 */
const RANK_TARGET_DPS_LV1: Record<SpellRank, number> = {
  玄阶上品: 62,
  地阶极品: 70,
  天阶神通: 80,
  鸿蒙仙法: 92,
  创世大道: 108,
};

/**
 * Plan A Carrier Cadence Floors & Defaults:
 * Keeps Custom / Secret Dao spells feeling like weighty T3/T4 signature techniques (3.8s–9.0s)
 * instead of 1.5s rapid-fire visual noise; DPS is conserved via higher per-cast damage!
 */
function resolveCarrierCooldownBand(carrier: SpellCarrier, isGenesis: boolean): { min: number; def: number; max: number } {
  const genTrim = isGenesis ? 0.3 : 0;
  switch (carrier) {
    case 'sword_fan':
    case 'sword_rain':
      return { min: 3.8 - genTrim, def: 4.4 - genTrim, max: 7.0 };
    case 'ice_dragon':
    case 'frost_wave':
    case 'chain_nova':
      return { min: 5.0 - genTrim, def: 5.6 - genTrim, max: 8.5 };
    case 'flame_vortex':
    case 'black_hole':
    case 'meteor_slam':
      return { min: 6.5 - genTrim, def: 7.2 - genTrim, max: 10.0 };
    case 'sword_domain':
    case 'deploy_turret':
      return { min: 8.0 - genTrim, def: 8.8 - genTrim, max: 11.5 };
    default:
      return { min: 4.5 - genTrim, def: 5.4 - genTrim, max: 9.0 };
  }
}

/**
 * Estimates expected effective hit multiplier per cast for each 3D carrier so that
 * high-hit-count carriers (sword_rain, chain_nova, vortex) and single-burst carriers
 * (meteor_slam, frost_wave) stay within a balanced DPS envelope!
 */
function estimateEffectiveHitsPerCast(
  carrier: SpellCarrier,
  count: number,
  pierce: number,
  radius: number
): number {
  const safeCount = Math.max(1, count);
  const safePierce = Math.max(1, pierce);
  switch (carrier) {
    case 'sword_rain':
      // Sky Sword Rain deals 1.65x burst + small landing ticks; scale sublinearly with blade count
      return 1.85 + Math.pow(safeCount, 0.58) * 0.34;
    case 'sword_fan':
      return Math.pow(safeCount, 0.68) * (0.9 + Math.min(4, safePierce) * 0.12);
    case 'ice_dragon':
      // Moves across arena hitting ~2.2 ticks per enemy, count = 1..2 dragons
      return (1.95 + Math.min(1.2, radius * 0.14)) * Math.pow(safeCount, 0.72);
    case 'frost_wave':
      return (1.65 + Math.min(1.0, radius * 0.12)) * Math.pow(safeCount, 0.75);
    case 'chain_nova':
      // Hits many targets spread across the field; single-target burst scales gently with count
      return 1.45 + Math.pow(safeCount, 0.45) * 0.32;
    case 'flame_vortex':
      // Ticks every 0.24s over ~4.2s (~17 ticks total, ~3.8 effective ticks per enemy + pull)
      return 3.45 * Math.pow(safeCount, 0.72);
    case 'black_hole':
      // ~3s pull + 2.2x final collapse blast
      return 3.65;
    case 'sword_domain':
      // Ticks every 0.34s over ~5.5s + huge +47% team cast speed buff utility
      return 3.9;
    case 'meteor_slam':
      // Heavy delayed impact (1.4x inside executor) × sublinear multi-drop overlap
      return 1.55 * Math.pow(safeCount, 0.62);
    case 'deploy_turret':
      // Fires over ~16s + laser fence utility
      return 3.2;
    default:
      return 2.2;
  }
}

function estimateModifierTriggerWeight(
  modifiers: readonly SpellModifier[],
  triggers: readonly SpellTrigger[]
): number {
  let w = 1.0;
  // Utility/multiplier modifiers trade slight direct hit damage for mechanism upside
  if (modifiers.includes('vortex')) w *= 1.07;
  if (modifiers.includes('shatter')) w *= 1.08;
  if (modifiers.includes('giant')) w *= 1.06;
  if (modifiers.includes('rapid')) w *= 1.04;
  // Each extra causal trigger adds real chain-damage upside
  const extraTrigs = Math.max(0, triggers.length - 1);
  w *= 1 + Math.min(0.28, extraTrigs * 0.09);
  return w;
}

/**
 * Core Lv.1-normalized DPS Budget Conservation Enforcer.
 * Completely independent of run-time `realmLevel` so saved Codex spells & shared Jade Codes
 * NEVER explode in damage when brought into a fresh Lv.1 run!
 */
export function balanceSpellDpsBudget(raw: SpellSpec): SpellSpec {
  const rank: SpellRank = raw.rank ?? '天阶神通';
  const isGenesis = rank === '创世大道';
  const devourCount = Math.max(0, Math.min(5, raw.devourCount ?? 0));

  const cdBand = resolveCarrierCooldownBand(raw.carrier, isGenesis);
  const maxRadius = isGenesis ? 9.2 : 8.4;
  const maxTriggers = isGenesis || devourCount > 0 ? 4 : 3;

  // Map legacy fast cooldowns smoothly into the new carrier rhythm band
  const rawCd = raw.baseCooldown && raw.baseCooldown > 0 ? raw.baseCooldown * 1.55 : cdBand.def;
  const baseCooldown = Number(Math.max(cdBand.min, Math.min(cdBand.max, rawCd)).toFixed(2));
  const baseRadius = Number(Math.max(2.8, Math.min(maxRadius, raw.baseRadius || 5.0)).toFixed(1));
  const baseCount = Math.max(1, Math.min(isGenesis ? 16 : 14, Math.round(raw.baseCount || 1)));
  const pierce = Math.max(1, Math.min(10, Math.round(raw.pierce || 3)));
  const modifiers = Array.from(new Set(raw.modifiers ?? [])).slice(0, 4);
  const triggers = Array.from(new Set(raw.triggers ?? [])).slice(0, maxTriggers);

  const rankDps = (RANK_TARGET_DPS_LV1[rank] ?? 76) * (1 + devourCount * 0.08);
  const effHits = estimateEffectiveHitsPerCast(raw.carrier, baseCount, pierce, baseRadius);
  const modTrigWeight = estimateModifierTriggerWeight(modifiers, triggers);

  // Solve per-hit baseDamage strictly from the conserved Lv.1 DPS envelope (weighty per-cast payoff!)
  const solvedDamage = (rankDps * baseCooldown) / Math.max(0.8, effHits * modTrigWeight);
  const minDmg = raw.carrier === 'sword_fan' || raw.carrier === 'flame_vortex' ? 30 : 40;
  const maxDmg = raw.carrier === 'meteor_slam' ? 230 : raw.carrier === 'ice_dragon' ? 175 : 185;
  const baseDamage = Math.max(minDmg, Math.min(maxDmg, Math.round(solvedDamage)));

  const profile = computeSpellPreviewProfile({
    ...raw,
    rank,
    baseCooldown,
    baseRadius,
    baseCount,
    pierce,
    baseDamage,
    modifiers,
    triggers,
  });

  return {
    ...raw,
    rank,
    baseDamage,
    baseCooldown,
    baseRadius,
    baseCount,
    pierce,
    modifiers,
    triggers,
    budgetVersion: SPELL_BUDGET_VERSION,
    radar: {
      power: profile.burstScore,
      range: profile.clearScore,
      speed: profile.tempoScore,
      control: profile.controlScore,
      crit: profile.shieldScore,
    },
  };
}

/**
 * Idempotent migration helper for legacy localStorage Codex spells & decoded Jade Codes.
 * Preserves recipe identity, rank, stars, serialCode, triggers & flavor while stripping
 * legacy baked `realmLevel` damage inflation.
 */
export function normalizeSpellToLv1Budget<T extends SpellSpec>(spell: T): T {
  if (spell.budgetVersion === SPELL_BUDGET_VERSION) {
    return spell;
  }
  const balanced = balanceSpellDpsBudget(spell);
  return {
    ...spell,
    baseDamage: balanced.baseDamage,
    baseCooldown: balanced.baseCooldown,
    baseRadius: balanced.baseRadius,
    baseCount: balanced.baseCount,
    pierce: balanced.pierce,
    modifiers: balanced.modifiers,
    triggers: balanced.triggers,
    radar: balanced.radar,
    budgetVersion: SPELL_BUDGET_VERSION,
  };
}

export interface SpellPreviewProfile {
  expectedDpsLv1: number;
  burstScore: number;
  clearScore: number;
  tempoScore: number;
  controlScore: number;
  shieldScore: number;
  roleBadge: string;
}

/**
 * Computes transparent BD tactical ratings displayed on the Dao Pavilion scroll card.
 */
export function computeSpellPreviewProfile(spell: SpellSpec): SpellPreviewProfile {
  const effHits = estimateEffectiveHitsPerCast(
    spell.carrier,
    spell.baseCount,
    spell.pierce,
    spell.baseRadius
  );
  const weight = estimateModifierTriggerWeight(spell.modifiers ?? [], spell.triggers ?? []);
  const expectedDpsLv1 = Math.round((spell.baseDamage * effHits * weight) / Math.max(0.5, spell.baseCooldown));

  const isBurst = spell.carrier === 'meteor_slam' || spell.carrier === 'chain_nova' || spell.modifiers.includes('shatter');
  const isClear =
    spell.carrier === 'sword_rain' ||
    spell.carrier === 'flame_vortex' ||
    spell.carrier === 'black_hole' ||
    spell.triggers.includes('on_kill_explode');
  const isControl =
    spell.primary === 'water' ||
    spell.primary === 'void' ||
    spell.primary === 'wood' ||
    spell.carrier === 'black_hole' ||
    spell.carrier === 'frost_wave' ||
    spell.carrier === 'sword_domain' ||
    spell.modifiers.includes('vortex');

  const clampScore = (v: number) => Math.max(42, Math.min(99, Math.round(v)));
  const burstScore = clampScore(50 + (spell.baseDamage / 170) * 36 + (isBurst ? 12 : 0));
  const clearScore = clampScore(52 + spell.baseRadius * 4.5 + (isClear ? 14 : 0));
  const tempoScore = clampScore(104 - spell.baseCooldown * 5.8 + (spell.modifiers.includes('rapid') ? 10 : 0));
  const controlScore = clampScore(54 + (isControl ? 28 : 8) + (spell.triggers.includes('on_dash_cast') ? 8 : 0));
  const shieldScore = clampScore(
    55 +
      (spell.modifiers.includes('shatter') ? 22 : 0) +
      (spell.icdGroup === 'zero_icd' ? 10 : 0) +
      (spell.triggers.includes('on_crit_lightning') ? 10 : 0)
  );

  let roleBadge = '均衡万法';
  if (spell.carrier === 'sword_domain') roleBadge = '阵眼增幅 · 全队急速';
  else if (spell.carrier === 'deploy_turret') roleBadge = '奇门阵塔 · 脱手协击';
  else if (shieldScore >= 86) roleBadge = '破盾攻坚 · 斩妖核爆';
  else if (controlScore >= 86 && isClear) roleBadge = '聚怪控场 · 连锁清屏';
  else if (isClear) roleBadge = '高频割草 · 因果清屏';
  else if (isControl) roleBadge = '先手挂脉 · 控场起手';

  return {
    expectedDpsLv1,
    burstScore,
    clearScore,
    tempoScore,
    controlScore,
    shieldScore,
    roleBadge,
  };
}
