/**
 * 《万法归宗》 Multi-Policy Discrete-Time Monte Carlo Combat Simulator (v1.0)
 *
 * Unlike `scripts/sim-balance.ts` (which evaluates closed-form analytical equations),
 * this simulator runs a true 0.1s fixed-timestep battlefield simulation directly driven by
 * production tables (`spells.ts`, `upgrades.ts`, `fusions.ts`, `enemies.ts`, `towers.ts`,
 * `balanceFormulas.ts`, `elementalGauge.ts`, `elements.ts`) across deterministic seeds.
 *
 * Evaluates 5 distinct player policies:
 *   1. AFK        : Zero active input (no parry, no ult, no towers), random upgrade picks.
 *   2. NAIVE      : Occasional parry (25%), delayed ult, casual tower drop, rarity-biased picks.
 *   3. GREEDY_DPS : Chases raw damage / cursed oaths / sword upgrades, ignores elemental counters.
 *   4. SYNERGY    : Counter-element focus, elemental chains, fusion hunting, active parry/ult/towers.
 *   5. WORST_RNG  : Deliberately picks lowest-synergy card every level-up (dead-run floor check).
 *
 * Also supports `--fix-exploits` A/B flag to compare current live bugs
 * (`oath_blood_sword` 0-cost bug + 0.7s parry spam) vs fixed mechanics!
 */

import { doesCounter, getElementCounterMultiplier, getTieredElementMultiplier, getWeaknessElement } from '../src/xianxia/content/elements';
import {
  BOSS_CATALOG,
  ENEMY_ARCHETYPES,
  STAGE_CATALOG,
  XP_TABLE,
  getStageSpec,
  getStageWaveSpec,
  pickWeightedArchetype,
} from '../src/xianxia/content/enemies';
import { FUSION_RECIPES, computeCausalDamageMult, isFusionEligible } from '../src/xianxia/content/fusions';
import { BUILTIN_SPELLS, SKILL_BRANCHES } from '../src/xianxia/content/spells';
import { TOWER_CATALOG } from '../src/xianxia/content/towers';
import { rollUpgrades } from '../src/xianxia/content/upgrades';
import {
  computeAdaptiveBossCap,
  computeBossWaveMultiplier,
  computeChapterGateDamageMult,
  computeEliteHpMultiplier,
  computeUnifiedStaticCooldown,
  computeWaveMinionHpScale,
  computeWaveXpDropChance,
  getWaveXpBudget,
} from '../src/xianxia/core/balanceFormulas';
import { computeBossShieldDamage, computeTrackReactionDamage } from '../src/xianxia/core/elementalGauge';
import {
  AnySkillBranchId,
  CoreSlotKey,
  CursedOathId,
  ElementType,
  FusionRecipeId,
  TowerKind,
  UpgradeBuildState,
  UpgradeSpec,
} from '../src/xianxia/core/types';

type PolicyId = 'AFK' | 'NAIVE' | 'GREEDY_DPS' | 'SYNERGY' | 'WORST_RNG';

interface SimFlags {
  fixBloodSwordBug: boolean;
  strictParryWindow: boolean;
  focusDamageBonus: number;
  towerAutoRechargeSec: number; // 0 = current live (no auto recharge, charges only from upgrades/boss)
}

interface SimMinion {
  x: number;
  hp: number;
  maxHp: number;
  speed: number;
  gateDmg: number;
  element: ElementType;
  xpValue: number;
  isElite: boolean;
  rockShell: boolean;
  frozenLeft: number;
  burnLeft: number;
  vulnLeft: number;
  aura: ElementType | null;
}

interface SimBoss {
  id: string;
  x: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  speed: number;
  element: ElementType;
  weakness: ElementType;
  phase: 1 | 2;
  stunLeft: number;
  telegraphTimer: number;
  telegraphInterval: number;
  activeTelegraphLeft: number;
  aliveTime: number;
  regenRoots: boolean;
  ironArmor: boolean;
  burnLeft: number;
  vulnLeft: number;
  aura: ElementType | null;
}

interface SimTower {
  kind: TowerKind;
  lifeLeft: number;
  fireTimer: number;
}

interface RunResult {
  policy: PolicyId;
  stageId: string;
  seed: number;
  won: boolean;
  stalemate: boolean;
  endWave: number;
  durationSec: number;
  gateHpPct: number;
  kills: number;
  levelEnd: number;
  bossAvgKillSec: number;
  fusionsUnlocked: number;
  dominantBuild: string;
  pickedCardIds: string[];
  towerDryRatio: number;
  parryCount: number;
  ultCount: number;
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getChapterMetaBaseline(chapter: number): { dmgMult: number; bonusHp: number; cdr: number } {
  // First-arrival un-grinded MiniGame progression baseline (Ch.1 fresh = 1.0x, Ch.4 D1 arrival = 1.15x, Ch.6 D2 arrival = 1.52x)
  if (chapter <= 1) return { dmgMult: 1.0, bonusHp: 0, cdr: 0 };
  if (chapter <= 4) return { dmgMult: 1.15, bonusHp: 18, cdr: 0.03 };
  return { dmgMult: 1.52, bonusHp: 38, cdr: 0.06 };
}

function scoreUpgradeForPolicy(
  u: UpgradeSpec,
  policy: PolicyId,
  state: UpgradeBuildState,
  bossWeakness: ElementType | undefined,
  rng: () => number
): number {
  if (policy === 'AFK') return rng();
  if (policy === 'NAIVE') {
    const r = u.rarity === 'mythic' ? 3 : u.rarity === 'epic' ? 2 : 1;
    return r + rng() * 2.2 - (u.isCursed ? 1.5 : 0);
  }
  if (policy === 'WORST_RNG') {
    let bad = 10;
    if (u.id.startsWith('fusion_card_')) bad -= 9;
    if (u.unlocksSlot) bad -= 5;
    if (u.targetSlot === 'sword') bad -= 4;
    if (u.id === 'oath_blood_sword' || u.id === 'causal_cd_refund') bad -= 6;
    if (u.id === 'dash_flame_step' || u.id === 'dash_thunder_step') bad += 3;
    return bad + rng() * 0.5;
  }
  if (policy === 'GREEDY_DPS') {
    let s = 1;
    if (u.id === 'oath_blood_sword') s += 9.5;
    if (u.id === 'oath_lone_blade') s += 6.5;
    if (u.id === 'sword_qi_sharpen' || u.id === 'sword_boomerang_evo' || u.id === 'sword_myriad_echo') s += 7;
    if (u.id === 'dao_insight_boost' || u.id === 'orbit_fire_mastery') s += 5.5;
    if (u.unlocksSlot === 'vortex') s += 5;
    if (u.unlocksSlot) s += 3.5;
    if (u.archetype === 'tower_array') s -= 3;
    return s + rng() * 0.4;
  }
  // SYNERGY policy: adapts build archetype per seed (3-way build exploration: ice-thunder / sword-fire / tower-sword)
  const preferredStyle = Math.floor(rng() * 3);
  let s = 1;
  if (u.id.startsWith('fusion_card_')) s += 16;
  if (u.unlocksSlot === 'ice') s += preferredStyle === 0 ? 10.5 : 7.5;
  if (u.unlocksSlot === 'lightning') s += preferredStyle === 0 ? 10.5 : 7.5;
  if (u.unlocksSlot === 'vortex') s += preferredStyle === 1 ? 11.0 : 8.0;
  if (u.id === 'unlock_thunder_tower' && !state.towerSealed) s += preferredStyle === 2 ? 10.5 : 6.5;
  if (bossWeakness && u.element === bossWeakness) s += 6.5;
  if (u.archetype === 'sword_fire' && preferredStyle === 1) s += 3.5;
  if (u.archetype === 'tower_array' && preferredStyle === 2) s += 3.8;
  if (u.id === 'causal_cd_refund' || u.id === 'superconduct_amp' || u.id === 'sword_frost_resonance') s += 6.8;
  if (u.id === 'corpse_domino_chain' || u.id === 'crit_heavenly_thunder' || u.id === 'flame_vortex_expand' || u.id === 'orbit_fire_mastery') s += 6.8;
  if (u.id === 'oath_blood_sword') s += 4.0;
  if (u.id === 'oath_heavy_cast') s -= 2.5;
  if (u.targetSlot && (state.slotLevels[u.targetSlot] ?? 0) === 1) s += 4.2; // push Lv2 fusion threshold!
  if (u.id === 'tri_tower_zhuxian' && state.activeTowerCount >= 1) s += 6.5;
  return s + rng() * 0.4;
}

function chooseBranch(slotKey: CoreSlotKey, policy: PolicyId, rng: () => number): AnySkillBranchId {
  const list = SKILL_BRANCHES[slotKey];
  if (policy === 'AFK' || policy === 'NAIVE') return list[Math.floor(rng() * list.length)].id;
  if (policy === 'WORST_RNG') return list[0].id;
  if (policy === 'GREEDY_DPS') {
    if (slotKey === 'sword') return 'sword_giant';
    if (slotKey === 'ice') return 'ice_meteor';
    if (slotKey === 'lightning') return 'thunder_pillar';
    return 'vortex_furnace';
  }
  // SYNERGY chooses varied high-synergy paths deterministically per seed to evaluate build diversity
  if (slotKey === 'sword') return rng() < 0.55 ? 'sword_myriad' : 'sword_tempest';
  if (slotKey === 'ice') return rng() < 0.6 ? 'ice_twin' : 'ice_meteor';
  if (slotKey === 'lightning') return rng() < 0.6 ? 'thunder_grid' : 'thunder_pillar';
  return rng() < 0.5 ? 'vortex_twin' : 'vortex_furnace';
}

function simulateRun(stageId: string, policy: PolicyId, seed: number, flags: SimFlags): RunResult {
  const origRandom = Math.random;
  const rng = createMulberry32(seed);
  Math.random = rng;

  try {
    const stage = getStageSpec(stageId);
    const chapter = stage.chapter ?? stage.index + 1;
    const meta = getChapterMetaBaseline(chapter);
    const gateDmgMult = computeChapterGateDamageMult(chapter);

    let gateMaxHp = 100 + meta.bonusHp;
    let gateHp = gateMaxHp;
    let heroMaxHpShadow = gateMaxHp; // mirrors engine.ts L3643 bug!
    let level = 1;
    let xp = 0;
    let kills = 0;

    const unlockedSlots: CoreSlotKey[] = ['sword'];
    const slotLevels: Record<string, number> = { sword: 1, ice: 0, lightning: 0, vortex: 0 };
    const slotCds: Record<string, number> = { sword: 0.4, ice: 0, lightning: 0, vortex: 0 };
    const branches: Partial<Record<string, AnySkillBranchId>> = {};
    const activeOaths: CursedOathId[] = [];
    const activeFusions: FusionRecipeId[] = [];
    const pickedUpgradeIds: string[] = [];
    const synergyCounts: Record<string, number> = {
      sword_fire: 0,
      frost_conduct: 0,
      sword_frost: 0,
      tri_tower_array: 0,
    };

    let towerSealed = false;
    let towerCharges = 0;
    let towerRechargeTimer = flags.towerAutoRechargeSec;
    const unlockedTowers: TowerKind[] = [];
    const towers: SimTower[] = [];
    let triTowerActivated = false;

    let inRunDamageAddPct = 0;
    let globalDamageMult = meta.dmgMult;
    let reactionDamageMult = 1.0;
    let extraStaticHaste = meta.cdr;
    let heavyCastCdMult = 1.0;
    let orbitSwords = 2;
    let orbitFire = false;
    let dashElement: ElementType | null = null;
    let causalCdRefund = 0;
    let causalRefundIcd = 0;
    let causalCombo = 0;
    let causalDecayTimer = 0;
    let totalCausal = 0;
    let ultCharge = 0;
    let ultLeft = 0;
    let dashCd = 0;
    let heroInvuln = 0;
    let gateHitIFrame = 0;
    let perfectDashBuffLeft = 0;
    let parryCount = 0;
    let ultCount = 0;
    let shieldBreakMult = 1.0;
    let oathLastStand = false;
    let frostFieldTimer = 0;
    let fireFieldTimer = 0;
    let stalemate = false;

    const minions: SimMinion[] = [];
    let boss: SimBoss | null = null;
    const bossKillTimes: number[] = [];

    let totalTime = 0;
    let endWave = 1;
    let towerActiveSamples = 0;
    let towerDrySamples = 0;
    const dt = 0.1;

    const effDmgMult = () => {
      const causalMult = computeCausalDamageMult(causalCombo);
      const dashPct = perfectDashBuffLeft > 0 ? 0.25 : 0;
      const ultPct = ultLeft > 0 ? 0.4 : 0;
      const lastStandPct = oathLastStand ? Math.min(0.6, (1 - gateHp / Math.max(1, gateMaxHp)) * 0.75) : 0;
      return globalDamageMult * (1 + inRunDamageAddPct + dashPct + ultPct + lastStandPct) * causalMult;
    };

    const getBuildState = (): UpgradeBuildState => ({
      level,
      unlockedSlots: [...unlockedSlots],
      slotLevels: { ...slotLevels },
      slotTrajectories: { sword: branches.sword === 'sword_tempest' ? 'boomerang' : 'straight' },
      slotTriggers: {},
      dashElement,
      hasCustomSpell: false,
      activeTowerCount: towers.length,
      unlockedTowers: [...unlockedTowers],
      towerSealed,
      pickedUpgradeIds: [...pickedUpgradeIds],
      activeOaths: [...activeOaths],
      branches: { ...branches },
      activeFusions: [...activeFusions],
      triTowerActivated,
      synergyCounts: { ...synergyCounts },
      causalCount: totalCausal,
      bossWeakness: boss?.weakness,
    });

    const applyPickedUpgrade = (u: UpgradeSpec) => {
      pickedUpgradeIds.push(u.id);
      if (u.id.startsWith('fusion_card_')) {
        const rec = FUSION_RECIPES.find((r) => r.upgradeId === u.id);
        if (rec && !activeFusions.includes(rec.id)) {
          activeFusions.push(rec.id);
          reactionDamageMult *= 1.18;
          ultCharge = Math.min(100, ultCharge + 25);
        }
        return;
      }
      if (u.unlocksSlot && !unlockedSlots.includes(u.unlocksSlot as CoreSlotKey)) {
        unlockedSlots.push(u.unlocksSlot as CoreSlotKey);
        slotLevels[u.unlocksSlot] = 1;
        slotCds[u.unlocksSlot] = 0.3;
        ultCharge = Math.min(100, ultCharge + 15);
        return;
      }
      if (u.isCursed) {
        const oid = u.id.replace('oath_', '') as CursedOathId;
        if (!activeOaths.includes(oid)) {
          activeOaths.push(oid);
          if (oid === 'blood_sword') {
            inRunDamageAddPct += 0.4;
            if (flags.fixBloodSwordBug) {
              // Real cost: reduces actual gateMaxHp by 30%!
              gateMaxHp = Math.max(40, Math.round(gateMaxHp * 0.7));
              gateHp = Math.min(gateHp, gateMaxHp);
            } else {
              // Reproduce live engine.ts L3643 + L8727 bug: mutates heroMaxHp which gets overwritten next frame!
              heroMaxHpShadow = Math.round(heroMaxHpShadow * 0.7);
            }
          } else if (oid === 'lone_blade') {
            towerSealed = true;
            towerCharges = 0;
            towers.length = 0;
            extraStaticHaste += 0.25;
            orbitSwords = Math.min(6, orbitSwords + 2);
          } else if (oid === 'heavy_cast') {
            heavyCastCdMult *= 1.3;
            reactionDamageMult *= 1.45;
          } else if (oid === 'last_stand') {
            gateHp = Math.max(15, gateHp - Math.round(gateMaxHp * 0.2));
            oathLastStand = true;
            ultCharge = Math.min(100, ultCharge + 30);
          }
        }
        return;
      }
      // Standard & tower upgrades
      if (u.id === 'unlock_thunder_tower') {
        if (!unlockedTowers.includes('thunder_pagoda')) unlockedTowers.push('thunder_pagoda');
        towerCharges += 2;
      } else if (u.id === 'tower_laser_grid') {
        towerCharges += 2;
        reactionDamageMult *= 1.12;
      } else if (u.id === 'deploy_frost_altar') {
        if (!unlockedTowers.includes('frost_altar')) unlockedTowers.push('frost_altar');
        towerCharges += 2;
        if (unlockedSlots.includes('ice')) slotLevels.ice += 1;
      } else if (u.id === 'unlock_sword_monolith') {
        if (!unlockedTowers.includes('sword_monolith')) unlockedTowers.push('sword_monolith');
        towerCharges += 2;
        slotLevels.sword += 1;
      } else if (u.id === 'tri_tower_zhuxian') {
        triTowerActivated = true;
        towerCharges += 2;
        globalDamageMult *= 1.1;
      } else if (u.id === 'deploy_prism_mirror') {
        if (!unlockedTowers.includes('prism_mirror')) unlockedTowers.push('prism_mirror');
        towerCharges += 2;
        reactionDamageMult *= 1.15;
      } else if (u.id === 'orbit_fire_mastery') {
        orbitFire = true;
        orbitSwords = Math.min(6, orbitSwords + 2);
        slotLevels.sword += 1;
      } else if (u.id === 'dash_flame_step') {
        dashElement = 'fire';
        slotLevels.vortex += 1;
      } else if (u.id === 'dash_thunder_step') {
        dashElement = 'thunder';
        slotLevels.lightning += 1;
      } else if (u.id === 'causal_cd_refund') {
        causalCdRefund = 0.045;
        reactionDamageMult *= 1.14;
      } else if (u.id === 'dao_insight_boost') {
        globalDamageMult *= 1.15;
        gateHp = Math.min(gateMaxHp, gateHp + Math.round(gateMaxHp * 0.25));
        ultCharge = Math.min(100, ultCharge + 15);
      } else if (u.id === 'sword_qi_sharpen') {
        slotLevels.sword += 1;
        orbitSwords = Math.min(6, orbitSwords + 1);
        ultCharge = Math.min(100, ultCharge + 15);
      } else if (u.id === 'superconduct_amp') {
        slotLevels.lightning += 1;
        reactionDamageMult *= 1.2;
      } else if (u.id === 'flame_vortex_expand') {
        slotLevels.vortex += 1;
        reactionDamageMult *= 1.15;
      } else if (u.id === 'sword_frost_resonance') {
        slotLevels.ice += 1;
        reactionDamageMult *= 1.12;
      } else if (u.id === 'transcend_cd_haste') {
        extraStaticHaste += 0.04;
        globalDamageMult *= 1.1;
      } else if (u.id === 'transcend_causal_amp') {
        reactionDamageMult *= 1.24;
      } else if (u.id === 'transcend_shield_break') {
        globalDamageMult *= 1.14;
        shieldBreakMult *= 1.15;
      } else if (u.targetSlot && unlockedSlots.includes(u.targetSlot as CoreSlotKey)) {
        slotLevels[u.targetSlot] = (slotLevels[u.targetSlot] ?? 1) + 1;
      }

      // Trigger Lv.3 irreversible branch selection
      for (const sk of unlockedSlots) {
        if ((slotLevels[sk] ?? 0) >= 3 && !branches[sk]) {
          branches[sk] = chooseBranch(sk, policy, rng);
        }
      }
    };

    const checkLevelUp = () => {
      while (level < XP_TABLE.length && xp >= XP_TABLE[level]) {
        xp -= XP_TABLE[level];
        level += 1;
        const st = getBuildState();
        const choices = rollUpgrades(st, 3);
        if (choices.length > 0) {
          let best = choices[0];
          let bestScore = -1e9;
          for (const c of choices) {
            const sc = scoreUpgradeForPolicy(c, policy, st, boss?.weakness, rng);
            if (sc > bestScore) {
              bestScore = sc;
              best = c;
            }
          }
          applyPickedUpgrade(best);
        }
      }
    };

    const registerCausal = (synId?: string) => {
      totalCausal += 1;
      causalCombo = Math.min(50, causalCombo + 1);
      causalDecayTimer = 4.2;
      ultCharge = Math.min(100, ultCharge + 1.8);
      if (synId) synergyCounts[synId] = (synergyCounts[synId] ?? 0) + 1;
      if (causalCdRefund > 0 && causalRefundIcd <= 0) {
        causalRefundIcd = 0.55;
        for (const sk of unlockedSlots) {
          slotCds[sk] = Math.max(0, slotCds[sk] - BUILTIN_SPELLS[sk].baseCooldown * causalCdRefund);
        }
      }
    };

    const dealDamageToBoss = (rawDmg: number, el: ElementType, isReaction = false) => {
      if (!boss || boss.hp <= 0) return;
      const counter = getTieredElementMultiplier(el, boss.element, 'boss', chapter, isReaction, boss.stunLeft > 0, 0).mult;
      const isCounter = doesCounter(el, boss.element);
      const vulnMult = boss.vulnLeft > 0 ? 1.35 : 1.0;
      const armorMult = boss.ironArmor && !isReaction ? 0.65 : 1.0;
      const focusMult = policy === 'SYNERGY' || policy === 'GREEDY_DPS' ? 1 + flags.focusDamageBonus : 1.0;
      let dmg = rawDmg * counter * vulnMult * armorMult * focusMult;
      const capProfile = computeAdaptiveBossCap(stage.recCombatPower * meta.dmgMult, stage.recCombatPower);
      const singleCap = boss.maxHp * capProfile.singleHitCapRatio;
      if (dmg > singleCap) {
        dmg = singleCap + (dmg - singleCap) * capProfile.overflowScale;
      }

      if (boss.shield > 0) {
        const shieldDmg = computeBossShieldDamage(
          dmg,
          isReaction ? 1.4 : 1.0,
          isCounter,
          isReaction,
          boss.maxShield,
          shieldBreakMult
        );
        boss.shield = Math.max(0, boss.shield - shieldDmg);
        boss.hp = Math.max(1, boss.hp - dmg * 0.35);
        if (boss.shield <= 0) {
          boss.stunLeft = 3.0;
          boss.vulnLeft = Math.max(boss.vulnLeft, 4.0);
        }
      } else {
        boss.hp -= dmg * (boss.stunLeft > 0 ? 1.35 : 1.0);
      }

      if ((el === 'fire' || isReaction) && boss.regenRoots) {
        boss.burnLeft = Math.max(boss.burnLeft, el === 'fire' ? 4.8 : 4.0);
      }
      // Reaction trigger on Boss
      if (!isReaction && boss.aura && boss.aura !== el) {
        const pair = [boss.aura, el].sort().join('+');
        if (pair === 'fire+water' || pair === 'thunder+water' || pair === 'fire+thunder') {
          const rxDmg = computeTrackReactionDamage({
            track: pair === 'fire+water' ? 'amplifying' : 'transformative',
            rawHitDamage: rawDmg,
            reactionMult: pair === 'fire+water' ? 1.65 : 1.35,
            realmLevel: level,
            causalCombo,
            sectReactionMult: reactionDamageMult,
            metaAtkBase: meta.dmgMult,
            inRunGlobalMult: Math.max(1, effDmgMult() / meta.dmgMult),
          });
          boss.aura = null;
          if (pair === 'thunder+water') boss.vulnLeft = Math.max(boss.vulnLeft, 4.5);
          registerCausal(pair === 'thunder+water' ? 'frost_conduct' : undefined);
          dealDamageToBoss(rxDmg * 0.75, el, true);
        }
      } else if (!isReaction && (el === 'water' || el === 'fire' || el === 'thunder')) {
        boss.aura = el;
      }

      // Phase 2 transition at 50% HP
      if (boss.phase === 1 && boss.hp > 0 && boss.hp <= boss.maxHp * 0.5) {
        boss.phase = 2;
        boss.shield = Math.round(boss.maxShield * 0.45);
      }
    };

    const dealDamageToMinion = (m: SimMinion, rawDmg: number, el: ElementType, isReaction = false) => {
      if (m.hp <= 0) return;
      const counter = getTieredElementMultiplier(el, m.element, 'minion', chapter, isReaction, false, 0).mult;
      const vulnMult = m.vulnLeft > 0 ? 1.35 : 1.0;
      const shellMult = m.rockShell && !isReaction ? 0.55 : 1.0;
      const dmg = rawDmg * counter * vulnMult * shellMult;
      m.hp -= dmg;
      if (el === 'water') m.frozenLeft = Math.max(m.frozenLeft, 2.2);
      if (el === 'fire') m.burnLeft = Math.max(m.burnLeft, 3.0);

      if (!isReaction && m.aura && m.aura !== el) {
        const pair = [m.aura, el].sort().join('+');
        if (pair === 'fire+water' || pair === 'thunder+water' || pair === 'fire+thunder') {
          const rxDmg = computeTrackReactionDamage({
            track: pair === 'fire+water' ? 'amplifying' : 'transformative',
            rawHitDamage: rawDmg,
            reactionMult: pair === 'fire+water' ? 1.65 : 1.35,
            realmLevel: level,
            causalCombo,
            sectReactionMult: reactionDamageMult,
            metaAtkBase: meta.dmgMult,
            inRunGlobalMult: Math.max(1, effDmgMult() / meta.dmgMult),
          });
          m.aura = null;
          if (pair === 'thunder+water') m.vulnLeft = Math.max(m.vulnLeft, 4.0);
          registerCausal(pair === 'thunder+water' ? 'frost_conduct' : undefined);
          m.hp -= rxDmg * 0.85;
        }
      } else if (!isReaction && (el === 'water' || el === 'fire' || el === 'thunder')) {
        m.aura = el;
      }
    };

    // ==================== WAVE LOOP (Waves 1..5) ====================
    for (let wave = 1; wave <= stage.totalWaves; wave++) {
      endWave = wave;
      const wSpec = getStageWaveSpec(stageId, wave);
      const waveHpScale = computeWaveMinionHpScale(wave) * stage.enemyHpMult;
      const waveXpBudget = getWaveXpBudget(wave);
      let waveXpEarned = 0;

      let waveElapsed = 0;
      let spawnAccum = 0;
      let burstTimer = wSpec.burstInterval;
      let eliteSpawned = false;
      let bossSpawned = false;

      while (true) {
        totalTime += dt;
        waveElapsed += dt;

        // Re-mirror heroMaxHpShadow every frame just like engine.ts L8727
        if (!flags.fixBloodSwordBug) heroMaxHpShadow = gateMaxHp;

        if (causalDecayTimer > 0) {
          causalDecayTimer -= dt;
          if (causalDecayTimer <= 0) causalCombo = 0;
        }
        if (causalRefundIcd > 0) causalRefundIcd = Math.max(0, causalRefundIcd - dt);
        if (dashCd > 0) dashCd = Math.max(0, dashCd - dt);
        if (heroInvuln > 0) heroInvuln = Math.max(0, heroInvuln - dt);
        if (gateHitIFrame > 0) gateHitIFrame = Math.max(0, gateHitIFrame - dt);
        if (perfectDashBuffLeft > 0) perfectDashBuffLeft = Math.max(0, perfectDashBuffLeft - dt);
        if (ultLeft > 0) ultLeft = Math.max(0, ultLeft - dt);
        if (frostFieldTimer > 0) frostFieldTimer = Math.max(0, frostFieldTimer - dt);
        if (fireFieldTimer > 0) fireFieldTimer = Math.max(0, fireFieldTimer - dt);

        // Optional tower auto recharge experiment
        if (flags.towerAutoRechargeSec > 0 && !towerSealed && unlockedTowers.length > 0 && towerCharges < 3) {
          towerRechargeTimer -= dt;
          if (towerRechargeTimer <= 0) {
            towerRechargeTimer = flags.towerAutoRechargeSec;
            towerCharges += 1;
          }
        }

        // Track tower dry ratio from Wave 2+ once tower is unlocked
        if (wave >= 2 && unlockedTowers.length > 0 && !towerSealed) {
          towerActiveSamples += 1;
          if (towers.length === 0 && towerCharges === 0) towerDrySamples += 1;
        }

        // 1. Spawn Minions during active wave window
        if (waveElapsed < wSpec.durationSec) {
          spawnAccum += wSpec.spawnRate * dt;
          while (spawnAccum >= 1 && minions.length < wSpec.targetDensity) {
            spawnAccum -= 1;
            const arch = pickWeightedArchetype(wave, stage.index, stage);
            minions.push({
              x: 24 + rng() * 4,
              hp: arch.baseHp * waveHpScale,
              maxHp: arch.baseHp * waveHpScale,
              speed: arch.speed,
              gateDmg: arch.gateDamage,
              element: arch.element,
              xpValue: arch.xpValue,
              isElite: false,
              rockShell: arch.behaviorTag === 'rock_shell',
              frozenLeft: 0,
              burnLeft: 0,
              vulnLeft: 0,
              aura: null,
            });
          }
          burstTimer -= dt;
          if (burstTimer <= 0 && minions.length < wSpec.targetDensity + 12) {
            burstTimer = wSpec.burstInterval;
            const n = Math.min(wSpec.burstSize, Math.max(0, wSpec.targetDensity + 12 - minions.length));
            for (let k = 0; k < n; k++) {
              const arch = pickWeightedArchetype(wave, stage.index, stage);
              minions.push({
                x: 25 + rng() * 3,
                hp: arch.baseHp * waveHpScale,
                maxHp: arch.baseHp * waveHpScale,
                speed: arch.speed,
                gateDmg: arch.gateDamage,
                element: arch.element,
                xpValue: arch.xpValue,
                isElite: false,
                rockShell: arch.behaviorTag === 'rock_shell',
                frozenLeft: 0,
                burnLeft: 0,
                vulnLeft: 0,
                aura: null,
              });
            }
          }
          // Elite spawn at 26s on W2 & W4
          if (!eliteSpawned && (wave === 2 || wave === 4) && waveElapsed >= 26) {
            eliteSpawned = true;
            const eHp = 78 * waveHpScale * computeEliteHpMultiplier(chapter);
            minions.push({
              x: 25,
              hp: eHp,
              maxHp: eHp,
              speed: 1.7,
              gateDmg: 12,
              element: 'fire',
              xpValue: 16,
              isElite: true,
              rockShell: false,
              frozenLeft: 0,
              burnLeft: 0,
              vulnLeft: 0,
              aura: null,
            });
          }
        }

        // 2. Boss spawn on W3 / W5
        if (wSpec.bossId && !bossSpawned && waveElapsed >= (wave === 3 ? 10 : 6)) {
          bossSpawned = true;
          const bSpec = BOSS_CATALOG[wSpec.bossId] ?? BOSS_CATALOG.flame_lord;
          const bMult = computeBossWaveMultiplier(wave) * stage.enemyHpMult;
          boss = {
            id: bSpec.id,
            x: 24,
            hp: Math.round(bSpec.baseHp * bMult),
            maxHp: Math.round(bSpec.baseHp * bMult),
            shield: Math.round(bSpec.baseShield * bMult),
            maxShield: Math.round(bSpec.baseShield * bMult),
            speed: bSpec.speed,
            element: bSpec.element,
            weakness: getWeaknessElement(bSpec.element),
            phase: 1,
            stunLeft: 0,
            telegraphTimer: bSpec.telegraphInterval,
            telegraphInterval: bSpec.telegraphInterval,
            activeTelegraphLeft: 0,
            aliveTime: 0,
            regenRoots: bSpec.trait === 'regen_roots',
            ironArmor: bSpec.trait === 'iron_armor',
            burnLeft: 0,
            vulnLeft: 0,
            aura: null,
          };
        }

        // 3. Policy Active Inputs: Tower Deployment, Parry, Ultimate
        if (policy !== 'AFK' && !towerSealed && towerCharges > 0 && towers.length < 3) {
          const shouldDrop =
            policy === 'SYNERGY'
              ? boss !== null || minions.length >= 10 || wave >= 2
              : policy === 'NAIVE'
                ? rng() < 0.08
                : rng() < 0.2;
          if (shouldDrop && unlockedTowers.length > 0) {
            const kind =
              policy === 'SYNERGY' && boss
                ? unlockedTowers.find((k) => TOWER_CATALOG[k].element === boss!.weakness) ??
                  unlockedTowers[towers.length % unlockedTowers.length]
                : unlockedTowers[0]; // Models current MiniGame bug where Naive/Greedy can't cycle towers!
            towers.push({ kind, lifeLeft: TOWER_CATALOG[kind].duration, fireTimer: 0.3 });
            towerCharges -= 1;
            if (towers.length >= 3) {
              triTowerActivated = true;
              synergyCounts.tri_tower_array += 1;
            }
          }
        }

        // Active Ultimate (Q)
        if (ultCharge >= 100 && policy !== 'AFK') {
          const triggerUlt =
            policy === 'SYNERGY'
              ? boss !== null || gateHp < gateMaxHp * 0.7 || minions.length >= 20
              : policy === 'NAIVE'
                ? rng() < 0.06
                : true;
          if (triggerUlt) {
            ultCharge = 0;
            ultLeft = 6.0;
            ultCount += 1;
            const ultDmg = (180 + level * 42) * effDmgMult();
            for (const m of minions) dealDamageToMinion(m, ultDmg, 'metal', false);
            if (boss) dealDamageToBoss(ultDmg * 1.4, 'metal', false);
          }
        }

        // Active Parry (Sword-Intent Wave)
        if (dashCd <= 0 && policy !== 'AFK') {
          const nearbyCount = minions.filter((m) => m.x <= -6.8).length;
          const bossTelegraphThreat =
            boss !== null &&
            boss.activeTelegraphLeft > 0 &&
            (flags.strictParryWindow ? boss.activeTelegraphLeft <= 0.45 : boss.activeTelegraphLeft <= 1.2);
          const canPerfect = bossTelegraphThreat || nearbyCount >= 2;
          const wantsParry =
            policy === 'SYNERGY'
              ? canPerfect
              : policy === 'GREEDY_DPS'
                ? canPerfect && rng() < 0.75
                : policy === 'NAIVE'
                  ? canPerfect && rng() < 0.12
                  : false;
          if (wantsParry) {
            parryCount += 1;
            dashCd = flags.strictParryWindow ? 2.2 : 0.7; // Live engine L3144 refunds to 0.7s!
            heroInvuln = Math.max(heroInvuln, flags.strictParryWindow ? 0.45 : 1.2); // Live engine L3143 grants 1.2s invuln (> 0.7s CD = perm invuln!)
            perfectDashBuffLeft = flags.strictParryWindow ? 2.2 : 3.0;
            ultCharge = Math.min(100, ultCharge + (flags.strictParryWindow ? 10 : 15));
            const counterEl: ElementType = dashElement ?? 'metal';
            const cleaveDmg = (34 + level * 9) * effDmgMult();
            for (const m of minions) {
              if (m.x <= -6.5) {
                dealDamageToMinion(m, cleaveDmg, counterEl, false);
                m.x = Math.min(26, m.x + 3.6);
              }
            }
            const counterBladeDmg = (58 + level * 14) * effDmgMult();
            for (let k = 0; k < 8; k++) {
              const target = boss ?? minions[k % Math.max(1, minions.length)];
              if (target) {
                if (target === boss) dealDamageToBoss(counterBladeDmg * 0.65, counterEl, false);
                else dealDamageToMinion(target as SimMinion, counterBladeDmg, counterEl, false);
              }
            }
          }
        }

        // 4. Auto-Cast Core Spell Slots (using EXACT production computeUnifiedStaticCooldown & scaledDamage!)
        const dm = effDmgMult();
        const dynTick = (ultLeft > 0 ? 1.8 : 1.0) * (perfectDashBuffLeft > 0 ? 1.35 : 1.0);
        for (const sk of unlockedSlots) {
          slotCds[sk] -= dt * dynTick;
          if (slotCds[sk] > 0) continue;
          const spec = BUILTIN_SPELLS[sk];
          const lv = slotLevels[sk] ?? 1;
          const branchCdMult =
            branches[sk] === 'sword_giant'
              ? 1.2
              : branches[sk] === 'ice_twin'
                ? 1.15
                : branches[sk] === 'vortex_furnace'
                  ? 1.22
                  : 1.0;
          slotCds[sk] = computeUnifiedStaticCooldown({
            baseCooldown: spec.baseCooldown,
            level: lv,
            hasRapid: false,
            branchCdMult,
            heavyCastMult: heavyCastCdMult,
            metaCooldownMult: 1.0,
            extraStaticHaste,
            ascendStacks: Math.max(0, lv - 5),
          });
          // Exact spellRegistry.ts L135 scaledDamage formula
          const lv5Cap = lv >= 5 ? 1.12 : 1.0;
          const baseCastDmg = (spec.baseDamage * (1 + (Math.min(5, lv) - 1) * 0.22) + level * 2.5) * dm * lv5Cap;

          if (sk === 'sword') {
            const count =
              branches.sword === 'sword_myriad'
                ? 5 + Math.min(2, lv - 2)
                : branches.sword === 'sword_tempest'
                  ? 4 + Math.min(2, lv - 2)
                  : branches.sword === 'sword_giant'
                    ? 3
                    : Math.min(5, 1 + lv);
            const perBlade =
              branches.sword === 'sword_giant'
                ? baseCastDmg * 2.15
                : branches.sword === 'sword_tempest'
                  ? baseCastDmg * 0.85
                  : branches.sword === 'sword_myriad'
                    ? baseCastDmg * 0.92
                    : baseCastDmg;
            const pierceHits = Math.min(4, 1 + Math.floor(lv / 2) + (branches.sword ? 1 : 0));
            let bladeEl: ElementType = 'metal';
            if (fireFieldTimer > 0) {
              bladeEl = 'fire';
              registerCausal('sword_fire');
            } else if (frostFieldTimer > 0) {
              bladeEl = 'water';
              registerCausal('sword_frost');
            }
            const sorted = minions.slice().sort((a, b) => a.x - b.x);
            for (let b = 0; b < count; b++) {
              if (boss && (b < 2 || sorted.length === 0)) {
                dealDamageToBoss(perBlade * (activeFusions.includes('fusion_sword_fire') ? 1.28 : 1), bladeEl);
              }
              for (let p = 0; p < pierceHits && sorted.length > 0; p++) {
                const target = sorted[(b + p) % sorted.length];
                if (target) {
                  dealDamageToMinion(target, perBlade * (p === 0 ? 1 : 0.72), bladeEl);
                  target.x = Math.min(26, target.x + (branches.sword === 'sword_giant' ? 1.1 : 0.45));
                }
              }
            }
          } else if (sk === 'ice') {
            frostFieldTimer = Math.max(frostFieldTimer, branches.ice === 'ice_twin' ? 7.5 : 5.0);
            const hits = branches.ice === 'ice_twin' ? 24 : 15;
            const d = baseCastDmg * (branches.ice === 'ice_meteor' ? 1.85 : 1.35);
            for (let i = 0; i < Math.min(hits, minions.length); i++) {
              dealDamageToMinion(minions[i], d, 'water');
              minions[i].x = Math.min(26, minions[i].x + 0.8);
            }
            // Ice dragon sweeps Boss multiple ticks across its 16.8m body
            if (boss) {
              const sweeps = branches.ice === 'ice_twin' ? 4 : 3;
              for (let sw = 0; sw < sweeps; sw++) dealDamageToBoss(d * 0.85, 'water');
            }
          } else if (sk === 'lightning') {
            const jumps = branches.lightning === 'thunder_grid' ? 22 : branches.lightning === 'thunder_pillar' ? 8 : 12;
            const d = baseCastDmg * (branches.lightning === 'thunder_pillar' ? 1.85 : 1.2);
            if (frostFieldTimer > 0) registerCausal('frost_conduct');
            for (let i = 0; i < Math.min(jumps, minions.length); i++) {
              dealDamageToMinion(minions[i], d, 'thunder');
            }
            if (boss) {
              const strikes = branches.lightning === 'thunder_pillar' ? 3 : 2;
              for (let st = 0; st < strikes; st++) dealDamageToBoss(d * 0.95, 'thunder');
            }
          } else if (sk === 'vortex') {
            fireFieldTimer = Math.max(fireFieldTimer, branches.vortex === 'vortex_twin' ? 7.5 : 5.8);
            const hits = branches.vortex === 'vortex_twin' ? 22 : 16;
            const d = baseCastDmg * 1.95; // Multi-tick flame vortex DoT aggregate
            for (let i = 0; i < Math.min(hits, minions.length); i++) {
              dealDamageToMinion(minions[i], d, 'fire');
              minions[i].x = Math.min(26, minions[i].x + 1.05);
            }
            if (boss) {
              for (let tk = 0; tk < 4; tk++) dealDamageToBoss(d * 0.55, 'fire');
            }
          }
        }

        // 5. Orbit Swords (melee pushback + damage around Sanctuary x <= -10.5)
        const orbitDps = orbitSwords * (24 + level * 5) * dm * dt * (orbitFire ? 1.4 : 1.0);
        for (const m of minions) {
          if (m.x <= -10.5) {
            dealDamageToMinion(m, orbitDps, orbitFire ? 'fire' : 'metal');
            m.x += (orbitFire ? 0.32 : 0.18); // bodyguard sword knockback!
          }
        }

        // 6. Towers tick & expiry
        for (let i = towers.length - 1; i >= 0; i--) {
          const tw = towers[i];
          tw.lifeLeft -= dt;
          if (tw.lifeLeft <= 0) {
            towers.splice(i, 1);
            continue;
          }
          tw.fireTimer -= dt;
          if (tw.fireTimer <= 0) {
            const tSpec = TOWER_CATALOG[tw.kind];
            tw.fireTimer = tSpec.fireInterval;
            const td = tSpec.baseDamage * (1 + level * 0.14) * dm * (towers.length >= 3 ? 1.32 : 1.0);
            if (boss) dealDamageToBoss(td, tSpec.element);
            for (let k = 0; k < Math.min(4, minions.length); k++) {
              dealDamageToMinion(minions[k], td, tSpec.element);
            }
          }
        }

        // 7. Advance Minions & Sanctuary Gate Hits
        for (let i = minions.length - 1; i >= 0; i--) {
          const m = minions[i];
          if (m.hp <= 0) {
            kills += 1;
            ultCharge = Math.min(100, ultCharge + 1.2);
            const xpChance = computeWaveXpDropChance(waveXpEarned, waveXpBudget);
            if (m.isElite || rng() < xpChance) {
              xp += m.xpValue;
              waveXpEarned += m.xpValue;
              checkLevelUp();
            }
            minions.splice(i, 1);
            continue;
          }
          if (m.frozenLeft > 0) m.frozenLeft -= dt;
          if (m.burnLeft > 0) {
            m.burnLeft -= dt;
            m.hp -= (8 + level * 2) * dm * dt;
          }
          if (m.vulnLeft > 0) m.vulnLeft -= dt;
          const spd = m.speed * (m.frozenLeft > 0 ? 0.55 : 1.0);
          m.x -= spd * dt;
          if (m.x <= -14.8) {
            if (gateHitIFrame <= 0) {
              gateHitIFrame = 0.08;
              gateHp -= Math.max(1, Math.round(m.gateDmg * gateDmgMult));
            }
            minions.splice(i, 1);
          }
        }

        // 8. Advance Boss & Telegraphs (EXACT engine.ts L10820 2.2%/s regen & L11000 heroInvuln check!)
        if (boss) {
          boss.aliveTime += dt;
          if (boss.stunLeft > 0) boss.stunLeft -= dt;
          if (boss.vulnLeft > 0) boss.vulnLeft -= dt;
          if (boss.burnLeft > 0) boss.burnLeft -= dt;
          if (boss.regenRoots && boss.burnLeft <= 0 && boss.stunLeft <= 0 && boss.hp > 0) {
            boss.hp = Math.min(boss.maxHp, boss.hp + boss.maxHp * (flags.strictParryWindow ? 0.011 : 0.022) * dt);
          }
          if (boss.stunLeft <= 0) {
            boss.x = Math.max(-9.5, boss.x - boss.speed * dt);
            boss.telegraphTimer -= dt;
            if (boss.telegraphTimer <= 0) {
              boss.telegraphTimer = boss.telegraphInterval;
              boss.activeTelegraphLeft = 1.6;
            }
          }
          if (boss.activeTelegraphLeft > 0) {
            boss.activeTelegraphLeft -= dt;
            if (boss.activeTelegraphLeft <= 0) {
              // Exact engine.ts L11000: 18% (Phase 2: 22%) slam unless parried!
              const slamPct = boss.phase === 2 ? 0.22 : 0.18;
              const slamDmg = Math.max(16, Math.round(gateMaxHp * slamPct));
              if (heroInvuln <= 0) {
                gateHp -= slamDmg;
                heroInvuln = 0.75;
              }
            }
          }
          if (boss.hp <= 0) {
            bossKillTimes.push(boss.aliveTime);
            kills += 1;
            towerCharges += 1;
            xp += 45;
            checkLevelUp();
            boss = null;
          } else if (boss.aliveTime >= 110) {
            // Detect infinite regen/invuln stalemate!
            stalemate = true;
            gateHp = 0;
          }
        }

        if (gateHp <= 0) {
          const domBuild = inferDominantBuild(unlockedSlots, slotLevels, branches, activeFusions);
          return {
            policy,
            stageId,
            seed,
            won: false,
            stalemate,
            endWave,
            durationSec: Number(totalTime.toFixed(1)),
            gateHpPct: 0,
            kills,
            levelEnd: level,
            bossAvgKillSec:
              bossKillTimes.length > 0
                ? Number((bossKillTimes.reduce((a, b) => a + b, 0) / bossKillTimes.length).toFixed(1))
                : 0,
            fusionsUnlocked: activeFusions.length,
            dominantBuild: domBuild,
            pickedCardIds: pickedUpgradeIds,
            towerDryRatio: towerActiveSamples > 0 ? towerDrySamples / towerActiveSamples : 0,
            parryCount,
            ultCount,
          };
        }

        // Wave complete when duration elapsed, boss dead, and remaining minions <= 4 (or timeout +20s)
        if (waveElapsed >= wSpec.durationSec && boss === null && (minions.length <= 4 || waveElapsed >= wSpec.durationSec + 20)) {
          minions.length = 0;
          break;
        }
      }
    }

    return {
      policy,
      stageId,
      seed,
      won: true,
      stalemate: false,
      endWave: stage.totalWaves,
      durationSec: Number(totalTime.toFixed(1)),
      gateHpPct: Number(((gateHp / Math.max(1, gateMaxHp)) * 100).toFixed(1)),
      kills,
      levelEnd: level,
      bossAvgKillSec:
        bossKillTimes.length > 0
          ? Number((bossKillTimes.reduce((a, b) => a + b, 0) / bossKillTimes.length).toFixed(1))
          : 0,
      fusionsUnlocked: activeFusions.length,
      dominantBuild: inferDominantBuild(unlockedSlots, slotLevels, branches, activeFusions),
      pickedCardIds: pickedUpgradeIds,
      towerDryRatio: towerActiveSamples > 0 ? towerDrySamples / towerActiveSamples : 0,
      parryCount,
      ultCount,
    };
  } finally {
    Math.random = origRandom;
  }
}

function inferDominantBuild(
  unlockedSlots: CoreSlotKey[],
  slotLevels: Record<string, number>,
  branches: Partial<Record<string, AnySkillBranchId>>,
  fusions: FusionRecipeId[]
): string {
  if (fusions.includes('fusion_ice_thunder') || fusions.includes('fusion_myriad_thunder')) return '冰雷超导';
  if (fusions.includes('fusion_sword_fire')) return '剑火焚天';
  if (fusions.includes('fusion_sword_ice')) return '太阴冰剑';
  if (fusions.includes('fusion_tower_sword')) return '阵塔剑罗';
  const ice雷 = (slotLevels.ice ?? 0) + (slotLevels.lightning ?? 0);
  const 剑火 = (slotLevels.sword ?? 0) + (slotLevels.vortex ?? 0);
  if (branches.sword === 'sword_myriad') return '万剑追踪';
  if (ice雷 > 剑火) return '冰雷超导';
  if (unlockedSlots.includes('vortex')) return '剑火焚天';
  return '纯剑强攻';
}

function shannonEntropyNormalized(counts: Record<string, number>): number {
  const vals = Object.values(counts).filter((v) => v > 0);
  if (vals.length <= 1) return 0;
  const total = vals.reduce((a, b) => a + b, 0);
  let h = 0;
  for (const v of vals) {
    const p = v / total;
    h -= p * Math.log2(p);
  }
  return h / Math.log2(vals.length);
}

// ==================== CLI RUNNER ====================
const SEEDS_PER_CELL = Number(process.argv.find((a) => a.startsWith('--runs='))?.split('=')[1] ?? 120);
const STAGES = [STAGE_CATALOG[0].id, STAGE_CATALOG[3].id, STAGE_CATALOG[5].id]; // Ch.1 Onboarding, Ch.4 D1 Checkpoint, Ch.6 D2 Major Checkpoint
const POLICIES: PolicyId[] = ['AFK', 'NAIVE', 'GREEDY_DPS', 'SYNERGY', 'WORST_RNG'];

function runExperiment(label: string, flags: SimFlags) {
  console.log('\n========================================================================================');
  console.log(`MONTE CARLO EXPERIMENT: ${label}  (${SEEDS_PER_CELL} fixed seeds/policy × ${STAGES.length} stages)`);
  console.log('========================================================================================');

  for (const stageId of STAGES) {
    const st = getStageSpec(stageId);
    console.log(`\n--- [${st.name}] (Ch.${st.chapter}, ${st.totalWaves} waves, Final: ${BOSS_CATALOG[st.finalBossId]?.name}) ---`);
    console.log(
      'Policy'.padEnd(12) +
        'WinRate'.padEnd(9) +
        'Fusion%'.padEnd(9) +
        'NearMiss'.padEnd(10) +
        'GateHP'.padEnd(9) +
        'Dur(s)'.padEnd(8) +
        'BossTTK'.padEnd(9) +
        'Parry'.padEnd(8) +
        'TowDry%'.padEnd(9) +
        'Entropy'
    );

    const winByPolicy: Record<string, number> = {};
    const cardPickCounts: Record<string, number> = {};
    let totalSynergyRuns = 0;

    for (const pol of POLICIES) {
      const results: RunResult[] = [];
      for (let i = 0; i < SEEDS_PER_CELL; i++) {
        results.push(simulateRun(stageId, pol, 202600 + i * 17, flags));
      }
      const wins = results.filter((r) => r.won);
      const winRate = (wins.length / results.length) * 100;
      const fusionRate = (results.filter((r) => r.fusionsUnlocked > 0).length / results.length) * 100;
      winByPolicy[pol] = winRate;
      const nearMiss = wins.filter((r) => r.gateHpPct >= 15 && r.gateHpPct <= 45).length;
      const nearMissPct = wins.length > 0 ? (nearMiss / wins.length) * 100 : 0;
      const avgHp = results.reduce((a, r) => a + r.gateHpPct, 0) / results.length;
      const avgDur = results.reduce((a, r) => a + r.durationSec, 0) / results.length;
      const validBoss = results.filter((r) => r.bossAvgKillSec > 0);
      const avgBoss = validBoss.length > 0 ? validBoss.reduce((a, r) => a + r.bossAvgKillSec, 0) / validBoss.length : 0;
      const avgParry = results.reduce((a, r) => a + r.parryCount, 0) / results.length;
      const avgDry = (results.reduce((a, r) => a + r.towerDryRatio, 0) / results.length) * 100;

      const buildCounts: Record<string, number> = {};
      for (const r of wins) buildCounts[r.dominantBuild] = (buildCounts[r.dominantBuild] || 0) + 1;
      const ent = shannonEntropyNormalized(buildCounts);

      if (pol === 'SYNERGY') {
        totalSynergyRuns = results.length;
        for (const r of results) {
          for (const cid of r.pickedCardIds) cardPickCounts[cid] = (cardPickCounts[cid] || 0) + 1;
        }
      }

      console.log(
        pol.padEnd(12) +
          `${winRate.toFixed(1)}%`.padEnd(9) +
          `${fusionRate.toFixed(1)}%`.padEnd(9) +
          `${nearMissPct.toFixed(1)}%`.padEnd(10) +
          `${avgHp.toFixed(1)}%`.padEnd(9) +
          `${avgDur.toFixed(0)}s`.padEnd(8) +
          `${avgBoss.toFixed(1)}s`.padEnd(9) +
          `${avgParry.toFixed(1)}`.padEnd(8) +
          `${avgDry.toFixed(1)}%`.padEnd(9) +
          `${ent.toFixed(2)}`
      );
    }

    const agencyGap = (winByPolicy.SYNERGY ?? 0) - (winByPolicy.AFK ?? 0);
    const buildGap = (winByPolicy.SYNERGY ?? 0) - (winByPolicy.GREEDY_DPS ?? 0);
    console.log(
      `  => Agency Leverage (SYNERGY - AFK): ${agencyGap >= 0 ? '+' : ''}${agencyGap.toFixed(1)}pp  |  Build Leverage (SYNERGY - GREEDY): ${buildGap >= 0 ? '+' : ''}${buildGap.toFixed(1)}pp`
    );

    if (stageId === STAGES[0]) {
      const topCards = Object.entries(cardPickCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([id, cnt]) => `${id}(${((cnt / totalSynergyRuns) * 100).toFixed(0)}%)`);
      const zeroOrLow = Object.entries(cardPickCounts)
        .sort((a, b) => a[1] - b[1])
        .slice(0, 5)
        .map(([id, cnt]) => `${id}(${((cnt / totalSynergyRuns) * 100).toFixed(0)}%)`);
      console.log(`  => SYNERGY Top Picked Cards : ${topCards.join(', ')}`);
      console.log(`  => SYNERGY Least Picked     : ${zeroOrLow.join(', ')}`);
    }
  }
}

// Run live v0.20 production verification
runExperiment('v0.20 DEEP ITERATION LIVE VERIFICATION (P0+P1 Applied)', {
  fixBloodSwordBug: true,
  strictParryWindow: true,
  focusDamageBonus: 0.18,
  towerAutoRechargeSec: 18,
});
