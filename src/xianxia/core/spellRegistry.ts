import { ELEMENT_META } from '../content/elements';
import { computeTranscensionStats } from '../content/spells';
import {
  MYRIAD_SWORD_CONFIG,
  computeHoverSlot,
  computeMyriadVolleyLayout,
} from '../content/swordArchetype';
import { sfx } from '../audio';
import { computeUnifiedStaticCooldown } from './balanceFormulas';
import {
  AnySkillBranchId,
  CombatContext,
  ElementType,
  FusionRecipeId,
  SpellCarrier,
  SpellModifier,
  SpellSpec,
  SpellTrigger,
} from './types';

export type CarrierExecutor = (spec: SpellSpec, level: number, ctx: CombatContext) => void;

const CARRIER_REGISTRY = new Map<SpellCarrier, CarrierExecutor>();

export function registerSpellCarrier(carrier: SpellCarrier, executor: CarrierExecutor): void {
  CARRIER_REGISTRY.set(carrier, executor);
}

function hasFusion(ctx: CombatContext, id: FusionRecipeId): boolean {
  return Boolean(ctx.activeFusions?.includes(id));
}

function resolveSecondaryElement(
  spec: SpellSpec,
  ctx: CombatContext,
  fusionOverride?: ElementType
): ElementType {
  if (ctx.infusedCore) return ctx.infusedCore.element;
  if (ctx.omniscientElement) return ctx.omniscientElement;
  if (fusionOverride) return fusionOverride;
  return spec.secondary;
}

function resolveTriggers(
  spec: SpellSpec,
  ctx: CombatContext,
  extras?: SpellTrigger[]
): SpellTrigger[] {
  const out = [...spec.triggers];
  if (ctx.infusedCore && !out.includes(ctx.infusedCore.trigger)) {
    out.push(ctx.infusedCore.trigger);
  }
  if (extras) {
    for (const t of extras) {
      if (!out.includes(t)) out.push(t);
    }
  }
  return out;
}

export function executeSpellSpec(spec: SpellSpec, level: number, ctx: CombatContext): void {
  const exec = CARRIER_REGISTRY.get(spec.carrier);
  if (!exec) return;

  // L2/L4 视觉闭环签名：秘传神通起手在脚下投射副元素道家法阵 + 鸿蒙/创世双环光印（0 额外 DC！）
  if (spec.isCustom && ctx.spawnDaoRankSignature) {
    const secEl = resolveSecondaryElement(spec, ctx);
    ctx.spawnDaoRankSignature(
      ctx.heroX,
      ctx.heroZ,
      Math.max(3.6, Math.min(6.4, scaledRadius(spec, level, ctx) * 0.82)),
      ELEMENT_META[spec.primary].colorHex,
      ELEMENT_META[secEl].colorHex,
      spec.rank
    );
  }

  exec(spec, level, ctx);

  // Lv.4 因果铸印 · 自创神通「双脉同涂」: secondary element paints 288-cell Spirit Field!
  if (spec.isCustom && level >= 4 && ctx.paintField) {
    const target = ctx.getBossPosition() ?? ctx.findDensestCluster();
    const secEl = resolveSecondaryElement(spec, ctx);
    ctx.paintField(secEl, target.x, target.z, Math.min(5.2, scaledRadius(spec, level, ctx) * 0.72), 0.9);
  }
}

export function computeScaledCooldown(
  spec: SpellSpec,
  level: number,
  _inDomainBuff = false,
  realmCdMult = 1.0,
  branch?: AnySkillBranchId,
  ascendStacks = 0,
  extraStaticHaste = 0,
  heavyCastMult = 1.0
): number {
  // Note: `_inDomainBuff` is intentionally ignored here and applied ONLY once inside engine.ts's
  // additive dynamic `cdTickRate` (fixes the former 0.68 / 1.45 = 2.13x double-dipping haste bug!).
  const branchCdMult =
    branch === 'sword_giant'
      ? 1.2
      : branch === 'ice_twin'
        ? 1.15
        : branch === 'vortex_furnace'
          ? 1.22
          : branch === 'dao_sword_domain_b' || branch === 'dao_qinglian_rain_b'
            ? 1.12
            : branch === 'dao_pantian_seal_b'
              ? 1.14
              : branch === 'dao_armillary_void_b' || branch === 'dao_flame_dragon_a'
                ? 1.1
                : 1.0;

  return computeUnifiedStaticCooldown({
    baseCooldown: spec.baseCooldown,
    level,
    hasRapid: spec.modifiers.includes('rapid'),
    branchCdMult,
    heavyCastMult,
    metaCooldownMult: realmCdMult,
    extraStaticHaste,
    ascendStacks,
  });
}

function scaledDamage(spec: SpellSpec, level: number, ctx: CombatContext): number {
  const giantBonus = spec.modifiers.includes('giant') ? 1.16 : 1;
  const domainBonus = ctx.inDomainBuff ? 1.25 : 1;
  const lv5Capstone = level >= 5 ? 1.12 : 1;
  const transcend = computeTranscensionStats(level, ctx.ascendStacks ?? 0);
  const coreBonus = 1 + (ctx.infusedCore?.bonusDamagePct ?? 0);
  // Plan A smoothed Lv.1 -> Lv.5 scaling (+22%/lv instead of +34%/lv) => Lv.5 = 2.10x single-hit base
  return Math.round(
    (spec.baseDamage * (1 + (Math.min(5, level) - 1) * 0.22) + ctx.level * 2.5) *
      ctx.globalDamageMult *
      giantBonus *
      domainBonus *
      lv5Capstone *
      transcend.damageMult *
      coreBonus
  );
}

function scaledRadius(spec: SpellSpec, level: number, ctx?: CombatContext): number {
  const giantBonus = spec.modifiers.includes('giant') ? 1.25 : 1;
  const oathMult = ctx?.radiusMult ?? 1.0;
  return (spec.baseRadius + (level - 1) * 0.55) * giantBonus * oathMult;
}

// ==================== PLUGGABLE 3-STAGE SPELL CARRIERS (WEAK->GODLIKE + 8 LV.3 BRANCHES) ====================

registerSpellCarrier('sword_fan', (spec, level, ctx) => {
  const branch = ctx.branch;
  const isGiantBranch = branch === 'sword_giant';
  const isTempestBranch = branch === 'sword_tempest';
  const isMyriadBranch = branch === 'sword_myriad';
  const alreadyBoomerang = spec.trajectory === 'boomerang';
  const transcend = computeTranscensionStats(level, ctx.ascendStacks ?? 0);
  const fusionFire = hasFusion(ctx, 'fusion_sword_fire');
  const fusionIce = hasFusion(ctx, 'fusion_sword_ice');
  const fusionTower = hasFusion(ctx, 'fusion_tower_sword');
  const fusionMyriadThunder = hasFusion(ctx, 'fusion_myriad_thunder');

  // ==================== BRANCH C 「万剑归宗 · 凌霄追踪剑阵」 ====================
  if (isMyriadBranch) {
    const baseDmg = scaledDamage(spec, level, ctx);
    const volleyIdx = ctx.myriadVolleyIndex ?? 1;
    const extraCount = transcend.extraCount + (spec.modifiers.includes('split') ? 2 : 0);
    const { count: myriadCount, isGrandBurst } = computeMyriadVolleyLayout(level, volleyIdx, extraCount);
    const secEl = resolveSecondaryElement(
      spec,
      ctx,
      fusionMyriadThunder ? 'thunder' : fusionFire ? 'fire' : fusionIce ? 'water' : undefined
    );
    const sMeta = ELEMENT_META[secEl];
    const effTriggers = resolveTriggers(spec, ctx);
    const myriadPierce =
      Math.max(3, spec.pierce + Math.floor(level / 2) + 1 + (level >= 4 ? 1 : 0) + (isGrandBurst ? 2 : 0)) +
      (fusionIce ? 2 : 0) +
      (spec.modifiers.includes('pierce') ? 2 : 0);
    const dmgPerSword = Math.round(baseDmg * (isGrandBurst ? 0.88 : 0.78));

    // Upright 4.8m / 5.8m cyan-gold Bagua Sword Halo behind hero (0 extra DrawCall via InstancedCastSealPool!)
    ctx.onMyriadVolleyHalo?.({
      radius: isGrandBurst
        ? MYRIAD_SWORD_CONFIG.grandBurstHaloRadius
        : MYRIAD_SWORD_CONFIG.haloRadius,
      colorHex: isGrandBurst ? 0xfde047 : 0x67e8f9,
      isGrandBurst,
      swordCount: myriadCount,
    });
    ctx.spawnCastSlash?.(ctx.heroX + 0.4, ctx.heroZ, 0, isGrandBurst ? 0xfde047 : 0x67e8f9, isGrandBurst ? 4.4 : 3.4);
    if (isGrandBurst) {
      ctx.triggerShake(0.18, 0.34);
    }

    if (fusionFire && ctx.paintField) {
      ctx.paintField('fire', ctx.heroX + 4.4, ctx.heroZ, 3.0, 0.82);
    }

    for (let i = 0; i < myriadCount; i++) {
      const slot = computeHoverSlot(i, myriadCount, isGrandBurst);
      const useSec = i % 2 === 1;
      const el = useSec ? secEl : spec.primary;
      const swordHex =
        ctx.infusedCore && useSec
          ? sMeta.colorHex
          : isGrandBurst
            ? i < Math.floor(myriadCount * 0.45)
              ? 0xfde047
              : 0x67e8f9
            : useSec
              ? fusionMyriadThunder
                ? 0xc084fc
                : 0x67e8f9
              : 0xfde047;

      if (ctx.spawnMyriadHoverSword) {
        ctx.spawnMyriadHoverSword({
          hoverAngle: slot.hoverAngle,
          hoverRadius: slot.hoverRadius,
          hoverDelay: slot.hoverDelay,
          hoverHeight: slot.hoverHeight,
          damage: dmgPerSword,
          element: el,
          pierce: myriadPierce,
          scale: (isGrandBurst ? 1.18 : 1.04) + Math.min(0.24, level * 0.04),
          colorHex: swordHex,
          triggers: effTriggers,
          isRingBurst: isGrandBurst,
          icdGroup: isGrandBurst ? 'zero_icd' : 'standard_3hit',
          gaugeUnits: isGrandBurst ? 0.6 : 0.35,
        });
      } else {
        const sx = ctx.heroX - Math.cos(slot.hoverAngle) * slot.hoverRadius;
        const sz = ctx.heroZ + Math.sin(slot.hoverAngle) * slot.hoverRadius;
        ctx.spawnProjectile({
          x: sx,
          z: sz,
          vx: Math.cos(slot.hoverAngle * 0.4) * MYRIAD_SWORD_CONFIG.baseSpeed,
          vz: Math.sin(slot.hoverAngle * 0.4) * MYRIAD_SWORD_CONFIG.baseSpeed,
          damage: dmgPerSword,
          element: el,
          pierce: myriadPierce,
          scale: isGrandBurst ? 1.18 : 1.04,
          colorHex: swordHex,
          trajectory: 'seek_chain',
          triggers: effTriggers,
          hoverTimer: slot.hoverDelay,
          hoverAngle: slot.hoverAngle,
          hoverRadius: slot.hoverRadius,
          icdGroup: isGrandBurst ? 'zero_icd' : 'standard_3hit',
          gaugeUnits: isGrandBurst ? 0.6 : 0.35,
        });
      }
    }

    if (fusionTower && ctx.onTowerVolleyCommand) {
      const target = ctx.getBossPosition() ?? ctx.findNearestEnemy(ctx.heroX, ctx.heroZ, 36);
      ctx.onTowerVolleyCommand(target?.x ?? ctx.heroX + 14, target?.z ?? ctx.heroZ, 'metal');
    }
    sfx.playSliceHit(isGrandBurst);
    return;
  }

  // Plan A smoothed sword count progression (fixes the old Lv.1=2 -> Lv.2=5 3.8x DPS cliff!):
  // Lv.1: 2 straight -> Lv.2: 3 homing -> Lv.3 A/B/C Divergence -> Lv.4: +1 -> Lv.5: periodic 3-beat Capstone climax!
  const isLv5Climax = level >= 5 && Boolean(ctx.isLv5CapstoneCast);
  let count =
    spec.baseCount +
    (level >= 2 ? 1 : 0) +
    (level >= 4 ? 1 : 0) +
    (level >= 5 ? 1 : 0) +
    transcend.extraCount +
    (spec.modifiers.includes('split') ? 2 : 0);
  if (isGiantBranch) {
    count = Math.max(2, 2 + (level >= 4 ? 1 : 0) + Math.min(2, transcend.extraCount));
  } else if (isTempestBranch) {
    count = 5 + (level >= 4 ? 1 : 0) + (level >= 5 ? 1 : 0) + (alreadyBoomerang ? 1 : 0) + transcend.extraCount;
  }

  const baseDmg = scaledDamage(spec, level, ctx);
  // Reward Tempest + Boomerang synergy while preserving crisp single-blade tradeoff (-28% base, -20% if already boomerang)
  const tempestDmgMult = alreadyBoomerang ? 0.8 : 0.72;
  const dmg = isTempestBranch ? Math.round(baseDmg * tempestDmgMult) : baseDmg;
  const secEl = resolveSecondaryElement(
    spec,
    ctx,
    fusionFire ? 'fire' : fusionIce ? 'water' : undefined
  );
  const pMeta = ELEMENT_META[spec.primary];
  const sMeta = ELEMENT_META[secEl];

  let baseAngle = 0;
  const target = ctx.findNearestEnemy(ctx.heroX, ctx.heroZ, 36);
  if (target) {
    baseAngle = Math.atan2(target.z - ctx.heroZ, target.x - ctx.heroX);
  }

  // Golden curved sword-qi cast slash & Guochao cast seal at hero's feet on every volley
  ctx.spawnCastSlash?.(ctx.heroX + 0.6, ctx.heroZ, baseAngle, pMeta.colorHex, level >= 3 ? 3.8 : 2.6);

  const spread = Math.min(1.42, 0.24 + count * 0.068);
  const pierceVal =
    spec.pierce +
    Math.floor(level / 2) +
    (level >= 2 ? 1 : 0) +
    (level >= 4 ? 1 : 0) +
    (level >= 5 ? 2 : 0) +
    (isTempestBranch && alreadyBoomerang ? 2 : 0) +
    (fusionIce ? 2 : 0) +
    (spec.modifiers.includes('pierce') ? 2 : 0);

  // Lv1 stays straight; Lv2+ unlocks auto-homing unless upgraded to boomerang or Tempest branch!
  const effTrajectory = isTempestBranch
    ? 'boomerang'
    : spec.trajectory === 'straight' && level >= 2
      ? 'homing'
      : spec.trajectory;
  const effTriggers = resolveTriggers(spec, ctx, isTempestBranch ? ['on_hit_split'] : undefined);

  // V-wing chevron sword-array formation (center blades lead forward, flanks sweep back in an arc!)
  const fx = Math.cos(baseAngle);
  const fz = Math.sin(baseAngle);
  const rx = -fz;
  const rz = fx;
  const wingWidth = Math.min(3.8, 1.1 + count * 0.16);
  const bladeSpeed = 29 + (level >= 2 ? 3 : 0) + (isTempestBranch ? (alreadyBoomerang ? 7 : 3) : 0);

  // Fusion 「焚天诛仙剑阵」: sword volley leaves a compact fire wake ahead of hero!
  if (fusionFire && ctx.paintField) {
    ctx.paintField('fire', ctx.heroX + fx * 4.4, ctx.heroZ + fz * 4.4, 2.9, 0.82);
  }

  for (let i = 0; i < count; i++) {
    const frac = count === 1 ? 0 : i / (count - 1) - 0.5;
    const absFrac = Math.abs(frac);
    const ang = baseAngle + frac * spread;
    const fwdOff = 1.2 - absFrac * 1.35;
    const latOff = frac * wingWidth;
    ctx.spawnProjectile({
      x: ctx.heroX + fx * fwdOff + rx * latOff,
      z: ctx.heroZ + fz * fwdOff + rz * latOff,
      vx: Math.cos(ang) * bladeSpeed,
      vz: Math.sin(ang) * bladeSpeed,
      damage: dmg,
      element: i % 2 === 0 ? spec.primary : secEl,
      pierce: pierceVal,
      scale: 0.94 + Math.min(0.35, level * 0.06),
      colorHex:
        ctx.infusedCore && i % 2 === 1
          ? sMeta.colorHex
          : isTempestBranch
            ? i % 2 === 0
              ? 0x38bdf8
              : 0xfde047
            : i % 2 === 0
              ? pMeta.colorHex
              : sMeta.colorHex,
      trajectory: effTrajectory,
      secondaryElement: secEl,
      modifiers: spec.modifiers,
      triggers: effTriggers,
      icdGroup: spec.icdGroup ?? 'standard_3hit',
      gaugeUnits: spec.gaugeUnits ?? 0.35,
    });
  }

  // Fusion 「万碑御剑天罗」: every sword cast commands all active towers to fire a synchronized sword-qi volley!
  if (fusionTower && ctx.onTowerVolleyCommand) {
    const tx = target?.x ?? ctx.heroX + fx * 14;
    const tz = target?.z ?? ctx.heroZ + fz * 14;
    ctx.onTowerVolleyCommand(tx, tz, 'metal');
  }

  // Lv.5 Branch B Capstone 「天罗剑狱」: periodic every-3rd-cast 360-degree 10-blade ring barrage!
  if (isTempestBranch && isLv5Climax) {
    if (ctx.castRingBarrage) {
      ctx.castRingBarrage({
        x: ctx.heroX,
        z: ctx.heroZ,
        count: 10,
        damage: Math.round(dmg * 0.92),
        element: secEl,
        colorHex: 0x38bdf8,
        triggers: effTriggers,
      });
    } else {
      for (let r = 0; r < 10; r++) {
        const rang = (r / 10) * Math.PI * 2;
        ctx.spawnProjectile({
          x: ctx.heroX + Math.cos(rang) * 1.2,
          z: ctx.heroZ + Math.sin(rang) * 1.2,
          vx: Math.cos(rang) * 30,
          vz: Math.sin(rang) * 30,
          damage: Math.round(dmg * 0.88),
          element: r % 2 === 0 ? spec.primary : secEl,
          pierce: 4,
          scale: 0.95,
          colorHex: r % 2 === 0 ? 0x38bdf8 : 0xfde047,
          trajectory: 'homing',
          triggers: effTriggers,
          isChild: true,
        });
      }
    }
    ctx.addPop(ctx.heroX, 3.8, ctx.heroZ, '🪃 天罗剑狱 · 环刃爆发!', '#38bdf8', 1.28);
  }

  // Branch A 「破空巨剑」 -> Lv.5 Capstone 「天剑斩仙」: 6m monumental 3D Giant Spirit Blade + every-3rd-cast Sky Sword Slam!
  if (isGiantBranch || (level >= 3 && !isTempestBranch)) {
    const giantMult = isGiantBranch ? (isLv5Climax ? 2.55 : level >= 5 ? 2.3 : 2.1) : 1.75;
    if (ctx.spawnGrandSword) {
      ctx.spawnGrandSword({
        x: ctx.heroX + fx * 1.35,
        z: ctx.heroZ + fz * 1.35,
        angle: baseAngle,
        speed: isGiantBranch && level >= 5 ? 37 : 34,
        damage: Math.round(baseDmg * giantMult),
        element: spec.primary,
        primaryHex: 0xfde047,
        triggers: effTriggers,
      });
    } else {
      ctx.spawnProjectile({
        x: ctx.heroX + 0.9,
        z: ctx.heroZ,
        vx: fx * 35,
        vz: fz * 35,
        damage: Math.round(baseDmg * giantMult),
        element: spec.primary,
        pierce: 14,
        scale: level >= 5 ? 2.45 : 2.1,
        colorHex: 0xfde047,
        trajectory: 'straight',
        triggers: effTriggers,
        isMega: true,
        icdGroup: 'zero_icd',
        gaugeUnits: 1.0,
      });
    }
    if (isGiantBranch && isLv5Climax && ctx.spawnSkySwordRain) {
      const slamTarget = ctx.getBossPosition() ?? target ?? ctx.findDensestCluster();
      ctx.spawnSkySwordRain({
        x: slamTarget.x,
        z: slamTarget.z,
        radius: 5.2,
        count: 6,
        damage: Math.round(baseDmg * 1.45),
        element: spec.primary,
        primaryHex: 0xfde047,
        secondaryHex: sMeta.colorHex,
        triggers: effTriggers,
      });
      ctx.addPop(ctx.heroX, 3.8, ctx.heroZ, '🗡️ 天剑斩仙 · 镇地剑雨!', '#fde047', 1.3);
    }
    sfx.playSliceHit(true);
  }
});

registerSpellCarrier('sword_rain', (spec, level, ctx) => {
  const branch = ctx.branch;
  const isFireBoomerang = branch === 'dao_qinglian_rain_a';
  const isGrandBlade = branch === 'dao_qinglian_rain_b';
  const transcend = computeTranscensionStats(level, ctx.ascendStacks ?? 0);
  const count = Math.min(
    20,
    Math.max(
      10,
      spec.baseCount +
        (Math.min(5, level) - 1) * 2 +
        (level >= 5 ? 2 : 0) +
        (isFireBoomerang ? 4 : 0) +
        transcend.extraCount
    )
  );
  const dmg = Math.round(scaledDamage(spec, level, ctx) * (isFireBoomerang ? 0.92 : 1.0));
  const secEl = resolveSecondaryElement(spec, ctx, isFireBoomerang ? 'fire' : undefined);
  const effTriggers = resolveTriggers(spec, ctx);
  const pMeta = ELEMENT_META[spec.primary];
  const sMeta = ELEMENT_META[secEl];
  const target = ctx.getBossPosition() ?? ctx.findDensestCluster();
  const baseAngle = Math.atan2(target.z - ctx.heroZ, target.x - ctx.heroX);
  const effTraj = isFireBoomerang ? 'boomerang' : spec.trajectory;

  ctx.spawnCastSlash?.(ctx.heroX + 0.6, ctx.heroZ, baseAngle, pMeta.colorHex, 3.9);

  if (ctx.spawnSkySwordRain) {
    ctx.spawnSkySwordRain({
      x: target.x,
      z: target.z,
      radius: Math.max(5.5, scaledRadius(spec, level, ctx)),
      count,
      damage: Math.round(dmg * 1.65),
      element: spec.primary,
      secondaryElement: secEl,
      primaryHex: pMeta.colorHex,
      secondaryHex: sMeta.colorHex,
      trajectory: effTraj,
      modifiers: spec.modifiers,
      triggers: effTriggers,
    });
  } else {
    for (let i = 0; i < count; i++) {
      const frac = i / Math.max(1, count - 1) - 0.5;
      const ang = baseAngle + frac * 1.08;
      ctx.spawnProjectile({
        x: ctx.heroX + 0.6,
        z: ctx.heroZ + (Math.random() - 0.5) * 2.6,
        vx: Math.cos(ang) * 33,
        vz: Math.sin(ang) * 33,
        damage: dmg,
        element: i % 2 === 0 ? spec.primary : secEl,
        secondaryElement: secEl,
        pierce: Math.max(3, spec.pierce + (level >= 2 ? 1 : 0) + (spec.modifiers.includes('pierce') ? 3 : 1)),
        scale: 1.2 + Math.min(0.3, (level - 1) * 0.08),
        colorHex: i % 2 === 0 ? pMeta.colorHex : sMeta.colorHex,
        trajectory: effTraj === 'straight' ? 'homing' : effTraj,
        modifiers: spec.modifiers,
        triggers: effTriggers,
      });
    }
  }

  if ((level >= 3 || isGrandBlade) && ctx.spawnGrandSword) {
    ctx.spawnGrandSword({
      x: ctx.heroX + Math.cos(baseAngle) * 1.2,
      z: ctx.heroZ + Math.sin(baseAngle) * 1.2,
      angle: baseAngle,
      speed: isGrandBlade ? 38 : 35,
      damage: Math.round(dmg * (isGrandBlade ? 2.45 : 2.0)),
      element: spec.primary,
      secondaryElement: secEl,
      primaryHex: pMeta.colorHex,
      modifiers: isGrandBlade ? [...spec.modifiers, 'shatter'] : spec.modifiers,
      triggers: effTriggers,
    });
  }
  sfx.playSliceHit(true);
});

registerSpellCarrier('ice_dragon', (spec, level, ctx) => {
  const branch = ctx.branch;
  const isTwin = branch === 'ice_twin' || branch === 'dao_double_ice_dragon_a';
  const isWideTrail = isTwin || branch === 'dao_flame_dragon_a';
  const isMeteor = branch === 'ice_meteor' || branch === 'dao_double_ice_dragon_b';
  const isFlameSplit = branch === 'dao_flame_dragon_b';
  const fusionIceThunder = hasFusion(ctx, 'fusion_ice_thunder');

  const baseDmg = scaledDamage(spec, level, ctx);
  const isLv5Climax = level >= 5 && Boolean(ctx.isLv5CapstoneCast);
  const dmg = isTwin
    ? Math.round(baseDmg * (level >= 5 ? 0.82 : 0.76))
    : isMeteor
      ? Math.round(baseDmg * (isLv5Climax ? 1.48 : 1.3))
      : branch === 'dao_flame_dragon_a'
        ? Math.round(baseDmg * 1.32)
        : baseDmg;
  const radius = Math.max(
    3.4,
    (scaledRadius(spec, level, ctx) + (level >= 2 ? 0.55 : 0)) *
      (isWideTrail ? (level >= 5 ? 1.24 : 1.15) : isMeteor ? 0.92 : 1.0) *
      (fusionIceThunder ? 1.12 : 1.0)
  );
  const secEl = resolveSecondaryElement(spec, ctx, fusionIceThunder ? 'thunder' : undefined);
  const pMeta = ELEMENT_META[spec.primary];
  const sMeta = ELEMENT_META[secEl];

  const count =
    branch === 'ice_meteor' || branch === 'dao_flame_dragon_a'
      ? 1
      : isTwin || isFlameSplit || branch === 'dao_double_ice_dragon_b' || level >= 3 || spec.modifiers.includes('split')
        ? 2
        : 1;
  const frostDuration =
    (isTwin ? (level >= 5 ? 6.0 : 5.2) : isMeteor ? 2.8 : level >= 2 ? 4.8 : 4.2) +
    (fusionIceThunder ? 1.0 : 0);
  const triggers = resolveTriggers(
    spec,
    ctx,
    isLv5Climax || branch === 'dao_double_ice_dragon_a'
      ? ['on_expire_nova']
      : isFlameSplit
        ? ['on_hit_split']
        : undefined
  );

  ctx.spawnShockwave(
    ctx.heroX + 0.9,
    ctx.heroZ,
    isMeteor && level >= 5 ? 5.6 + level * 0.4 : 3.8 + level * 0.35,
    fusionIceThunder ? 0x67e8f9 : pMeta.colorHex
  );

  if (fusionIceThunder && ctx.paintField) {
    ctx.paintField('thunder', ctx.heroX + 2.8, ctx.heroZ, 3.6, 0.8);
  }

  for (let i = 0; i < count; i++) {
    ctx.spawnIceDragon({
      x: ctx.heroX + 1.0,
      z: ctx.heroZ + (count === 2 ? (i === 0 ? -2.4 : 2.4) : 0),
      speed: isMeteor ? (level >= 5 ? 29 : 25.5) : 19 + (level >= 2 ? 1.5 : 0),
      radius,
      damage: dmg,
      element: spec.primary,
      secondaryElement: secEl,
      primaryHex: pMeta.colorHex,
      secondaryHex: sMeta.colorHex,
      modifiers: spec.modifiers,
      triggers,
      level,
      phaseOffset: count === 2 ? i * Math.PI : 0,
      frostDuration,
      branch,
      isCapstoneCast: isLv5Climax,
    });
  }
  if (spec.primary === 'fire') sfx.playFireIgnite();
  else sfx.playIceShatter(true);
});

registerSpellCarrier('sword_domain', (spec, level, ctx) => {
  const branch = ctx.branch;
  const isEchoA = branch === 'dao_sword_domain_a';
  const isThunderB = branch === 'dao_sword_domain_b';
  const dmg = Math.round(scaledDamage(spec, level, ctx) * (isEchoA ? 0.82 : 0.78));
  const radius = Math.max(
    5.4,
    (scaledRadius(spec, level, ctx) + 1.1 + (level >= 2 ? 0.7 : 0)) * (isEchoA ? 0.9 : 1.0)
  );
  const secEl = resolveSecondaryElement(spec, ctx, isThunderB ? 'thunder' : undefined);
  const pMeta = ELEMENT_META[spec.primary];
  const sMeta = ELEMENT_META[secEl];
  const effTriggers = resolveTriggers(
    spec,
    ctx,
    isEchoA ? ['on_hit_split', 'on_expire_nova'] : isThunderB ? ['on_crit_lightning'] : undefined
  );

  ctx.spawnSwordDomain({
    x: ctx.heroX + 2.5,
    z: ctx.heroZ,
    radius,
    damage: dmg,
    duration: 5.5 + level * 0.55 + (isThunderB ? 1.8 : 0),
    element: spec.primary,
    secondaryElement: secEl,
    primaryHex: pMeta.colorHex,
    secondaryHex: sMeta.colorHex,
    modifiers: spec.modifiers,
    triggers: effTriggers,
    level,
    branch,
  });
  sfx.playBreakthrough();
});

registerSpellCarrier('frost_wave', (spec, level, ctx) => {
  const branch = ctx.branch;
  const isReturnA = branch === 'dao_frost_tsunami_a';
  const isShatterB = branch === 'dao_frost_tsunami_b';
  const dmg = Math.round(scaledDamage(spec, level, ctx) * (isShatterB ? 1.18 : 1.0));
  const radius = scaledRadius(spec, level, ctx) * (isShatterB ? 0.88 : 1.0);
  const secEl = resolveSecondaryElement(spec, ctx);
  const pMeta = ELEMENT_META[spec.primary];
  const sMeta = ELEMENT_META[secEl];
  const effTriggers = resolveTriggers(spec, ctx, isShatterB ? ['on_expire_nova'] : undefined);
  const waves = level >= 3 || spec.modifiers.includes('split') ? 2 : 1;
  const effTraj = isReturnA ? 'boomerang' : spec.trajectory;

  for (let w = 0; w < waves; w++) {
    ctx.spawnFrostWave({
      x: ctx.heroX + 1.4 - w * 2.6,
      z: ctx.heroZ + (w === 1 ? (Math.random() - 0.5) * 4 : 0),
      speed: isReturnA ? 18 : 21,
      radius,
      damage: dmg,
      element: spec.primary,
      secondaryElement: secEl,
      colorHex: pMeta.colorHex,
      secondaryHex: sMeta.colorHex,
      trajectory: effTraj,
      modifiers: isShatterB ? [...spec.modifiers, 'shatter'] : spec.modifiers,
      triggers: effTriggers,
    });
  }
  sfx.playIceShatter(spec.isCustom ?? false);
});

registerSpellCarrier('chain_nova', (spec, level, ctx) => {
  const branch = ctx.branch;
  const isPillar = branch === 'thunder_pillar' || branch === 'dao_zixiao_pillar_a';
  const isGrid = branch === 'thunder_grid' || branch === 'dao_zixiao_pillar_b';
  const transcend = computeTranscensionStats(level, ctx.ascendStacks ?? 0);
  const fusionIceThunder = hasFusion(ctx, 'fusion_ice_thunder');

  const isLv5Climax = level >= 5 && Boolean(ctx.isLv5CapstoneCast);
  const lv2Extra = level >= 2 ? 2 : 0;
  let maxTargets =
    spec.baseCount +
    (Math.min(5, level) - 1) * 2 +
    lv2Extra +
    transcend.extraCount * 2 +
    (spec.modifiers.includes('split') ? 3 : 0);
  if (isPillar) maxTargets = Math.max(4, Math.round(maxTargets * 0.55));
  else if (isGrid) maxTargets = Math.round(maxTargets * (isLv5Climax ? 1.6 : 1.4));

  const branchCount =
    (isGrid
      ? isLv5Climax
        ? 10
        : 6
      : isPillar
        ? isLv5Climax
          ? 2
          : 1
        : isLv5Climax
          ? 5
          : level >= 2
            ? 3
            : 2) + (fusionIceThunder ? 2 : 0);

  const baseDmg = scaledDamage(spec, level, ctx);
  const dmg = isGrid
    ? Math.round(baseDmg * (level >= 5 ? 0.86 : 0.8))
    : isPillar
      ? Math.round(baseDmg * (isLv5Climax ? 1.4 : 1.25))
      : baseDmg;
  const secEl = resolveSecondaryElement(spec, ctx);
  const effTriggers = resolveTriggers(spec, ctx, isGrid ? ['on_hit_split'] : undefined);
  const pMeta = ELEMENT_META[spec.primary];
  const sMeta = ELEMENT_META[secEl];

  const baseRange = Math.max(
    isGrid && level >= 5 ? 26 : level >= 5 || isGrid ? 23 : 15,
    scaledRadius(spec, level, ctx) + (level >= 2 ? 3 : 0)
  );
  const hits = ctx.castLightningChain({
    originX: ctx.heroX,
    originZ: ctx.heroZ,
    maxTargets,
    damage: dmg,
    element: spec.primary,
    secondaryElement: secEl,
    colorHex: isGrid || fusionIceThunder ? 0x67e8f9 : pMeta.colorHex,
    range: baseRange + (fusionIceThunder ? 4 : 0),
    modifiers: spec.modifiers,
    triggers: effTriggers,
    level,
    branchCount,
    branch,
    isCapstoneCast: isLv5Climax,
  });

  if (hits > 0 && (spec.isCustom || isLv5Climax || fusionIceThunder)) {
    const cluster = ctx.findDensestCluster();
    ctx.spawnShockwave(cluster.x, cluster.z, fusionIceThunder ? 7.4 : 6.0, sMeta.colorHex);
    ctx.triggerShake(0.2, 0.42);
  }
});

registerSpellCarrier('flame_vortex', (spec, level, ctx) => {
  const branch = ctx.branch;
  const isFurnace =
    branch === 'vortex_furnace' || branch === 'dao_lotus_furnace_a' || branch === 'dao_wood_venom_furnace_a';
  const isTwin = branch === 'vortex_twin' || branch === 'dao_lotus_furnace_b';
  const isVenomFire = branch === 'dao_wood_venom_furnace_b';
  const fusionFire = hasFusion(ctx, 'fusion_sword_fire');

  const isLv5Climax = level >= 5 && Boolean(ctx.isLv5CapstoneCast);
  const dmgMult = isFurnace ? (isLv5Climax ? 1.0 : 0.88) : isTwin && level >= 5 ? 0.84 : 0.78;
  const dmg = Math.round(scaledDamage(spec, level, ctx) * dmgMult);
  const baseRadius = scaledRadius(spec, level, ctx) + (level >= 2 ? 0.95 : 0);
  const radius = isFurnace
    ? baseRadius * (branch === 'dao_wood_venom_furnace_a' ? 1.28 : level >= 5 ? 1.48 : 1.38)
    : isTwin
      ? baseRadius * 0.8
      : baseRadius;
  const secEl = resolveSecondaryElement(spec, ctx, isVenomFire ? 'fire' : undefined);
  const pMeta = ELEMENT_META[spec.primary];
  const sMeta = ELEMENT_META[secEl];

  const count = isFurnace ? 1 : isTwin || level >= 3 || spec.modifiers.includes('split') ? 2 : 1;
  // Plan A breathing rhythm: 4.0s-5.0s active duration inside a 7.8s base cooldown cycle (~2.5-3s breathing window!)
  const clampedLv = Math.min(5, level);
  const duration = isVenomFire
    ? 3.6 + (clampedLv - 1) * 0.25
    : isFurnace
      ? 4.6 + (clampedLv - 1) * 0.25
      : isTwin
        ? 3.5 + (clampedLv - 1) * 0.2
        : 4.0 + (clampedLv - 1) * 0.25;
  const triggers = resolveTriggers(
    spec,
    ctx,
    isTwin || isVenomFire ? ['on_kill_explode', 'on_expire_nova'] : undefined
  );

  for (let i = 0; i < count; i++) {
    const target =
      i === 0
        ? ctx.findDensestCluster()
        : { x: Math.min(21, ctx.heroX + 10.5), z: (Math.random() > 0.5 ? 1 : -1) * (4.2 + Math.random() * 4.0) };
    const vxPos = Math.max(-10, Math.min(20, target.x - (isFurnace ? 0 : 2)));
    const vzPos = Math.max(-10, Math.min(10, target.z));
    ctx.spawnVortex({
      kind: 'vortex',
      x: vxPos,
      z: vzPos,
      vx: isFurnace ? 0 : isTwin ? 4.8 : 3.4,
      vz: isFurnace ? 0 : (Math.random() - 0.5) * 1.4,
      radius,
      damage: dmg,
      duration,
      element: spec.primary,
      secondaryElement: secEl,
      primaryHex: pMeta.colorHex,
      secondaryHex: sMeta.colorHex,
      modifiers: spec.modifiers,
      triggers,
      level,
      branch,
      isCapstoneCast: isLv5Climax,
    });

    if (fusionFire || branch === 'dao_lotus_furnace_b') {
      for (let b = 0; b < 6; b++) {
        const ang = (b / 6) * Math.PI * 2;
        ctx.spawnProjectile({
          x: vxPos,
          z: vzPos,
          vx: Math.cos(ang) * 28,
          vz: Math.sin(ang) * 28,
          damage: Math.round(dmg * 1.1),
          element: 'fire',
          secondaryElement: secEl,
          pierce: 4,
          scale: 1.12,
          colorHex: 0xfb923c,
          trajectory: 'homing',
          modifiers: spec.modifiers,
          triggers,
          isChild: true,
        });
      }
    }
  }
  sfx.playDash();
});

registerSpellCarrier('black_hole', (spec, level, ctx) => {
  const branch = ctx.branch;
  const isNovaA = branch === 'dao_armillary_void_a';
  const isRingB = branch === 'dao_armillary_void_b';
  const dmg = Math.round(scaledDamage(spec, level, ctx) * (isNovaA ? 1.32 : 1.0));
  const radius = Math.max(5.8, (scaledRadius(spec, level, ctx) + (level >= 2 ? 0.9 : 0)) * (isNovaA ? 1.25 : 1.0));
  const secEl = resolveSecondaryElement(spec, ctx, isNovaA ? 'fire' : undefined);
  const effTriggers = resolveTriggers(spec, ctx, isRingB ? ['on_expire_nova', 'on_crit_lightning'] : undefined);
  const pMeta = ELEMENT_META[spec.primary];
  const sMeta = ELEMENT_META[secEl];
  const target = ctx.getBossPosition() ?? ctx.findDensestCluster();

  if (isNovaA && ctx.paintField) {
    ctx.paintField('fire', target.x, target.z, radius * 0.72, 0.9);
  }

  ctx.spawnVortex({
    kind: 'black_hole',
    x: target.x,
    z: target.z,
    vx: 0,
    vz: 0,
    radius,
    damage: dmg,
    duration: (isNovaA ? 2.45 : isRingB ? 4.1 : 2.95) + (level - 1) * 0.25,
    element: spec.primary,
    secondaryElement: secEl,
    primaryHex: pMeta.colorHex,
    secondaryHex: sMeta.colorHex,
    modifiers: spec.modifiers,
    triggers: effTriggers,
    level,
    branch,
  });
  sfx.playThunder();
});

registerSpellCarrier('meteor_slam', (spec, level, ctx) => {
  const branch = ctx.branch;
  const isExecA = branch === 'dao_pantian_seal_a';
  const isFiveB = branch === 'dao_pantian_seal_b';
  const isVoidPullA = branch === 'dao_void_sword_meteor_a';
  const isVoidRainB = branch === 'dao_void_sword_meteor_b';
  const dmg = Math.round(
    scaledDamage(spec, level, ctx) * (isExecA ? 1.55 : isVoidRainB ? 1.25 : 1.4)
  );
  const radius = Math.max(5.0, scaledRadius(spec, level, ctx) * (isVoidPullA ? 1.28 : 1.0));
  const transcend = computeTranscensionStats(level, ctx.ascendStacks ?? 0);
  const lvDrops = (level >= 2 ? 1 : 0) + (level >= 3 ? 1 : 0) + (level >= 5 ? 2 : 0);
  const drops = isExecA
    ? 3
    : Math.max(
        3,
        spec.baseCount +
          lvDrops +
          (isFiveB ? 2 : 0) +
          transcend.extraCount +
          (spec.modifiers.includes('split') ? 2 : 0)
      );
  const secEl = resolveSecondaryElement(spec, ctx);
  const effTriggers = resolveTriggers(
    spec,
    ctx,
    isExecA || isVoidRainB
      ? ['on_expire_nova', 'on_hit_split']
      : isFiveB
        ? ['on_crit_lightning']
        : undefined
  );
  const effMods: SpellModifier[] = isVoidPullA
    ? [...spec.modifiers, 'vortex']
    : isExecA
      ? [...spec.modifiers, 'shatter']
      : spec.modifiers;
  const pMeta = ELEMENT_META[spec.primary];
  const sMeta = ELEMENT_META[secEl];
  const target = ctx.getBossPosition() ?? ctx.findDensestCluster();

  for (let i = 0; i < drops; i++) {
    const tx = Math.max(-12, Math.min(22, target.x + (Math.random() - 0.5) * 11));
    const tz = Math.max(-10, Math.min(10, target.z + (Math.random() - 0.5) * 11));
    ctx.spawnMeteorDrop({
      x: tx,
      z: tz,
      delay: (isVoidPullA ? 0.52 : 0.38) + i * 0.14,
      radius,
      damage: dmg,
      element: spec.primary,
      secondaryElement: secEl,
      primaryHex: pMeta.colorHex,
      secondaryHex: sMeta.colorHex,
      modifiers: effMods,
      triggers: effTriggers,
    });
  }
  sfx.playDash();
});

registerSpellCarrier('deploy_turret', (spec, level, ctx) => {
  const branch = ctx.branch;
  const isDualA = branch === 'dao_thunder_pagoda_a';
  const isSniperB = branch === 'dao_thunder_pagoda_b';
  const kind =
    spec.towerKind ??
    (spec.primary === 'water'
      ? 'frost_altar'
      : spec.primary === 'metal'
        ? 'sword_monolith'
        : 'thunder_pagoda');
  const secEl = resolveSecondaryElement(spec, ctx);
  const customMeta = {
    damage: Math.round(scaledDamage(spec, level, ctx) * (isSniperB ? 1.42 : 1.05)),
    element: spec.primary,
    secondaryElement: secEl,
    triggers: resolveTriggers(spec, ctx, isSniperB ? ['on_crit_lightning', 'on_hit_split'] : undefined),
    modifiers: isSniperB ? ([...spec.modifiers, 'shatter'] as SpellModifier[]) : spec.modifiers,
    rangeMult: isSniperB ? 1.45 : 1.0,
    durationMult: isDualA ? 0.85 : 1.0,
  };
  ctx.deployTower(kind, ctx.heroX + 2.4, ctx.heroZ, customMeta);
  if ((level >= 3 && !isSniperB) || isDualA) {
    ctx.deployTower(kind, ctx.heroX + 5.2, ctx.heroZ + (ctx.heroZ <= 0 ? 5.5 : -5.5), customMeta);
  }
});
