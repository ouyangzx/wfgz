import { analytics } from '../../platform/analytics';
import { getLocalDateKey, platform } from '../../platform/minigame';
import { AdMilestoneReward, DAILY_AD_MILESTONES } from '../../platform/monetizationConfig';
import { CodexSpellEntry, spellCodex } from '../core/codex';
import { sectMeta } from '../core/sectMeta';
import { artifactStore } from './artifacts';
import { BeastId, beastStore } from './beasts';
import { dungeonStore } from './dungeons';
import { RuneAffixId, RuneItem, RuneSlotId, RuneTier, runeStore } from './runes';
import { staminaPatrol } from './staminaPatrol';

const PROGRESSION_STORAGE_KEY = 'wanfa_commercial_progression_v1';

export interface SevenDayRewardSpec {
  day: number;
  title: string;
  subtitle: string;
  highlight?: boolean;
  spiritStones: number;
  runeShards: number;
  reforgeDew: number;
  starFragments: number;
  stamina: number;
  guaranteedRune?: {
    slot: RuneSlotId;
    tier: RuneTier;
    affix: RuneAffixId;
    label: string;
  };
}

export interface SevenDayDayStatus {
  spec: SevenDayRewardSpec;
  unlocked: boolean;
  claimed: boolean;
  claimable: boolean;
}

export interface SevenDaySnapshot {
  loginDayCount: number;
  unlockedDay: number;
  claimedDays: number[];
  unclaimedCount: number;
  days: SevenDayDayStatus[];
}

export interface SevenDayClaimResult {
  ok: boolean;
  reason?: 'invalid_day' | 'locked' | 'already_claimed';
  day: number;
  stonesGained: number;
  runeShardsGained: number;
  reforgeDewGained: number;
  starFragmentsGained: number;
  staminaGained: number;
  grantedRune?: RuneItem;
}

export interface AdMilestoneTierStatus {
  spec: AdMilestoneReward;
  reached: boolean;
  claimed: boolean;
  claimable: boolean;
}

export interface AdMilestoneSnapshot {
  dailyDateKey: string;
  dailyAdCount: number;
  maxRequired: number;
  progressRatio: number;
  unclaimedCount: number;
  tiers: AdMilestoneTierStatus[];
}

export interface AdMilestoneClaimResult {
  ok: boolean;
  reason?: 'not_found' | 'not_reached' | 'already_claimed';
  milestoneId: AdMilestoneReward['id'];
  stonesGained: number;
  reforgeDewGained: number;
  grantedRunes: RuneItem[];
}

/**
 * Unified 0-GC Combat Meta Snapshot consumed by Xianxia3DEngine.
 * Combines sectMeta (6 talents) + runeStore (7 qualitative affixes) + spellCodex (本命神通 & stars).
 */
export interface AllMetaBonuses {
  // Sect + Artifact + Codex composite core multipliers
  damageMult: number;
  bonusMaxHp: number;
  cooldownMult: number;
  reactionDamageMult: number;
  bonusTowerCharges: number;
  towerDurationMult: number;
  bonusFreeForges: number;
  bonusFreeRerolls: number;
  // From 6-Slot Artifacts (本命法宝)
  critChanceBonus: number;
  critDamageBonus: number;
  towerDamageMult: number;
  moveSpeedMult: number;
  artifactPowerScore: number;
  // 7 Rune qualitative combat affixes
  gateShieldBlocks: number;
  causalInstakillChance: number;
  runeCooldownReduction: number;
  startingUltCharge: number;
  xpPickupBonus: number;
  startWithLightning: boolean;
  stoneGainBonus: number;
  // Codex 本命神通 & star bonuses
  pinnedSpell: CodexSpellEntry | null;
  pinnedStarLevel: number;
  pinnedDamageMult: number;
  pinnedEchoChance: number;
  codexCount: number;
  codexTotalStars: number;
  // Guardian Spirit Beast (护法灵兽)
  primaryBeastId: BeastId | null;
  primaryBeastStar: number;
  beastShieldBreakBonus: number;
  beastGateDmgReduction: number;
  beastPowerScore: number;
  // Aggregate combat power score for Lobby & BI telemetry
  combatPower: number;
}

export const SEVEN_DAY_REWARDS: readonly SevenDayRewardSpec[] = [
  {
    day: 1,
    title: '初入青云礼',
    subtitle: '护山玄盾蓝纹 + 灵石启程',
    highlight: true,
    spiritStones: 120,
    runeShards: 10,
    reforgeDew: 1,
    starFragments: 0,
    stamina: 0,
    guaranteedRune: {
      slot: 'robe',
      tier: 'blue',
      affix: 'gate_shield_blocks',
      label: '玄阶·护山玄盾道纹',
    },
  },
  {
    day: 2,
    title: '聚灵筑基礼',
    subtitle: '道纹碎片与洗髓琼露补给',
    spiritStones: 180,
    runeShards: 25,
    reforgeDew: 2,
    starFragments: 2,
    stamina: 10,
  },
  {
    day: 3,
    title: '九霄雷鸣礼',
    subtitle: '紫阶先手天雷 · 开局直出雷链',
    highlight: true,
    spiritStones: 200,
    runeShards: 20,
    reforgeDew: 2,
    starFragments: 4,
    stamina: 0,
    guaranteedRune: {
      slot: 'array',
      tier: 'purple',
      affix: 'start_with_lightning',
      label: '地阶·先手天雷道纹',
    },
  },
  {
    day: 4,
    title: '灵脉奔涌礼',
    subtitle: '充沛灵气与洗髓重铸资粮',
    spiritStones: 260,
    runeShards: 30,
    reforgeDew: 4,
    starFragments: 4,
    stamina: 20,
  },
  {
    day: 5,
    title: '天道斩妖礼',
    subtitle: '紫阶天道斩杀 · 因果瞬灭怪海',
    highlight: true,
    spiritStones: 300,
    runeShards: 35,
    reforgeDew: 3,
    starFragments: 6,
    stamina: 0,
    guaranteedRune: {
      slot: 'sword',
      tier: 'purple',
      affix: 'causal_instakill_chance',
      label: '地阶·天道斩杀道纹',
    },
  },
  {
    day: 6,
    title: '本命淬星礼',
    subtitle: '海量悟道残页助力本命神通升星',
    spiritStones: 380,
    runeShards: 45,
    reforgeDew: 5,
    starFragments: 10,
    stamina: 15,
  },
  {
    day: 7,
    title: '七日飞升大典',
    subtitle: '天阶橙纹缩地成寸 · 极速御剑清屏',
    highlight: true,
    spiritStones: 520,
    runeShards: 60,
    reforgeDew: 6,
    starFragments: 12,
    stamina: 30,
    guaranteedRune: {
      slot: 'crown',
      tier: 'orange',
      affix: 'cooldown_reduction',
      label: '天阶·缩地成寸道纹',
    },
  },
];

interface ProgressionPersist {
  loginDates: string[];
  claimedSevenDays: number[];
  adMilestoneDateKey: string;
  claimedAdMilestones: Array<AdMilestoneReward['id']>;
  extraLocalDailyAds: number;
}

const DEFAULT_META_BONUS_SCRATCH: AllMetaBonuses = {
  damageMult: 1,
  bonusMaxHp: 0,
  cooldownMult: 1,
  reactionDamageMult: 1,
  bonusTowerCharges: 0,
  towerDurationMult: 1,
  bonusFreeForges: 0,
  bonusFreeRerolls: 0,
  critChanceBonus: 0,
  critDamageBonus: 0,
  towerDamageMult: 1,
  moveSpeedMult: 1,
  artifactPowerScore: 0,
  gateShieldBlocks: 0,
  causalInstakillChance: 0,
  runeCooldownReduction: 0,
  startingUltCharge: 0,
  xpPickupBonus: 0,
  startWithLightning: false,
  stoneGainBonus: 0,
  pinnedSpell: null,
  pinnedStarLevel: 0,
  pinnedDamageMult: 1,
  pinnedEchoChance: 0,
  codexCount: 0,
  codexTotalStars: 0,
  primaryBeastId: null,
  primaryBeastStar: 0,
  beastShieldBreakBonus: 0,
  beastGateDmgReduction: 0,
  beastPowerScore: 0,
  combatPower: 100,
};

function pickSlotForMilestoneTier(tier: RuneTier): RuneSlotId {
  if (tier === 'orange') {
    const pool: readonly RuneSlotId[] = ['sword', 'crown', 'robe', 'jade'];
    return pool[Math.floor(Math.random() * pool.length)];
  }
  const pool: readonly RuneSlotId[] = ['sword', 'robe', 'jade', 'array', 'boots', 'crown'];
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Single 0-GC aggregator combining Sect Talents + Equipped Runes + Codex 本命神通.
 * Pass an optional `out` object or reuse the module-level scratch snapshot.
 */
export function computeAllMetaBonuses(out: AllMetaBonuses = DEFAULT_META_BONUS_SCRATCH): AllMetaBonuses {
  const sect = sectMeta.computeBonuses();
  const artifacts = artifactStore.computeBonuses();
  const runes = runeStore.computeBonuses();
  const beasts = beastStore.computeBonuses();
  const codex = spellCodex.getCodexMetaBonuses();
  const profile = sectMeta.getProfile();

  const damageMult = Number(
    (
      sect.damageMult *
      artifacts.damageMult *
      (1 + codex.collectionDamageBonus + beasts.damageMultBonus)
    ).toFixed(4)
  );
  const cooldownMult = Math.max(0.55, Number((sect.cooldownMult * (1 - runes.cooldownReduction)).toFixed(4)));
  const reactionDamageMult = Number((sect.reactionDamageMult * artifacts.reactionDamageMult).toFixed(4));

  // Calculate unified combat power index (purely informational for Lobby & BI tracking)
  let totalTalentLevels = 0;
  const talents = profile.talents;
  totalTalentLevels +=
    talents.sword_body +
    talents.gate_ward +
    talents.qi_flow +
    talents.element_mastery +
    talents.tower_craft +
    talents.dao_insight;

  const combatPower = Math.round(
    100 +
      totalTalentLevels * 48 +
      artifacts.powerScore +
      runes.powerScore +
      beasts.powerScore +
      codex.totalStars * 36 +
      (codex.pinnedSpell ? 65 : 0)
  );

  out.damageMult = damageMult;
  out.bonusMaxHp = sect.bonusMaxHp + artifacts.bonusMaxHp;
  out.cooldownMult = cooldownMult;
  out.reactionDamageMult = reactionDamageMult;
  out.bonusTowerCharges = sect.bonusTowerCharges;
  out.towerDurationMult = sect.towerDurationMult;
  out.bonusFreeForges = sect.bonusFreeForges;
  out.bonusFreeRerolls = sect.bonusFreeRerolls;

  out.critChanceBonus = Number((artifacts.critChanceBonus + beasts.critChanceBonus).toFixed(4));
  out.critDamageBonus = artifacts.critDamageBonus;
  out.towerDamageMult = artifacts.towerDamageMult;
  out.moveSpeedMult = artifacts.moveSpeedMult;
  out.artifactPowerScore = artifacts.powerScore;

  out.gateShieldBlocks = runes.gateShieldBlocks;
  out.causalInstakillChance = runes.causalInstakillChance;
  out.runeCooldownReduction = runes.cooldownReduction;
  out.startingUltCharge = runes.startingUltCharge;
  out.xpPickupBonus = Number((runes.xpPickupBonus + beasts.xpPickupBonus).toFixed(4));
  out.startWithLightning = runes.startWithLightning;
  out.stoneGainBonus = runes.stoneGainBonus;

  out.pinnedSpell = codex.pinnedSpell;
  out.pinnedStarLevel = codex.pinnedStarLevel;
  out.pinnedDamageMult = codex.pinnedDamageMult;
  out.pinnedEchoChance = codex.pinnedEchoChance;
  out.codexCount = codex.codexCount;
  out.codexTotalStars = codex.totalStars;

  out.primaryBeastId = beasts.primaryBeastId;
  out.primaryBeastStar = beasts.primaryBeastStar;
  out.beastShieldBreakBonus = beasts.shieldBreakBonus;
  out.beastGateDmgReduction = beasts.gateDmgReduction;
  out.beastPowerScore = beasts.powerScore;

  out.combatPower = combatPower;
  return out;
}

class CommercialProgressionStore {
  private state: ProgressionPersist;

  constructor() {
    this.state = this.load();
  }

  private load(nowMs = Date.now()): ProgressionPersist {
    const today = getLocalDateKey(nowMs);
    const raw = platform.getStorage<Partial<ProgressionPersist> | null>(PROGRESSION_STORAGE_KEY, null);
    if (!raw || typeof raw !== 'object') {
      const fresh: ProgressionPersist = {
        loginDates: [today],
        claimedSevenDays: [],
        adMilestoneDateKey: today,
        claimedAdMilestones: [],
        extraLocalDailyAds: 0,
      };
      platform.setStorage(PROGRESSION_STORAGE_KEY, fresh);
      return fresh;
    }

    const loginDates = Array.isArray(raw.loginDates)
      ? Array.from(new Set(raw.loginDates.filter((d): d is string => typeof d === 'string' && d.length >= 8)))
      : [];
    if (!loginDates.includes(today)) {
      loginDates.push(today);
    }

    const claimedSevenDays = Array.isArray(raw.claimedSevenDays)
      ? Array.from(
          new Set(
            raw.claimedSevenDays
              .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
              .map((n) => Math.floor(n))
              .filter((n) => n >= 1 && n <= 7)
          )
        )
      : [];

    const sameAdDay = raw.adMilestoneDateKey === today;
    const validMilestoneIds = new Set(DAILY_AD_MILESTONES.map((m) => m.id));
    const claimedAdMilestones =
      sameAdDay && Array.isArray(raw.claimedAdMilestones)
        ? raw.claimedAdMilestones.filter(
            (id): id is AdMilestoneReward['id'] =>
              typeof id === 'string' && validMilestoneIds.has(id as AdMilestoneReward['id'])
          )
        : [];

    const persisted: ProgressionPersist = {
      loginDates,
      claimedSevenDays,
      adMilestoneDateKey: today,
      claimedAdMilestones,
      extraLocalDailyAds:
        sameAdDay && typeof raw.extraLocalDailyAds === 'number' && Number.isFinite(raw.extraLocalDailyAds)
          ? Math.max(0, Math.floor(raw.extraLocalDailyAds))
          : 0,
    };
    platform.setStorage(PROGRESSION_STORAGE_KEY, persisted);
    return persisted;
  }

  private save(): void {
    platform.setStorage(PROGRESSION_STORAGE_KEY, this.state);
  }

  private ensureToday(nowMs = Date.now()): void {
    const today = getLocalDateKey(nowMs);
    let dirty = false;
    if (!this.state.loginDates.includes(today)) {
      this.state.loginDates.push(today);
      dirty = true;
    }
    if (this.state.adMilestoneDateKey !== today) {
      this.state.adMilestoneDateKey = today;
      this.state.claimedAdMilestones = [];
      this.state.extraLocalDailyAds = 0;
      dirty = true;
    }
    if (dirty) this.save();
  }

  // ==================== 七日飞升礼 ====================

  public getSevenDaySnapshot(nowMs = Date.now()): SevenDaySnapshot {
    this.ensureToday(nowMs);
    const loginDayCount = Math.max(1, this.state.loginDates.length);
    const unlockedDay = Math.min(7, loginDayCount);

    let unclaimedCount = 0;
    const days: SevenDayDayStatus[] = SEVEN_DAY_REWARDS.map((spec) => {
      const unlocked = spec.day <= unlockedDay;
      const claimed = this.state.claimedSevenDays.includes(spec.day);
      const claimable = unlocked && !claimed;
      if (claimable) unclaimedCount += 1;
      return { spec, unlocked, claimed, claimable };
    });

    return {
      loginDayCount,
      unlockedDay,
      claimedDays: [...this.state.claimedSevenDays],
      unclaimedCount,
      days,
    };
  }

  public claimSevenDayReward(day: number, nowMs = Date.now()): SevenDayClaimResult {
    this.ensureToday(nowMs);
    const spec = SEVEN_DAY_REWARDS.find((r) => r.day === day);
    if (!spec) {
      return {
        ok: false,
        reason: 'invalid_day',
        day,
        stonesGained: 0,
        runeShardsGained: 0,
        reforgeDewGained: 0,
        starFragmentsGained: 0,
        staminaGained: 0,
      };
    }
    const unlockedDay = Math.min(7, Math.max(1, this.state.loginDates.length));
    if (day > unlockedDay) {
      return {
        ok: false,
        reason: 'locked',
        day,
        stonesGained: 0,
        runeShardsGained: 0,
        reforgeDewGained: 0,
        starFragmentsGained: 0,
        staminaGained: 0,
      };
    }
    if (this.state.claimedSevenDays.includes(day)) {
      return {
        ok: false,
        reason: 'already_claimed',
        day,
        stonesGained: 0,
        runeShardsGained: 0,
        reforgeDewGained: 0,
        starFragmentsGained: 0,
        staminaGained: 0,
      };
    }

    const powerBefore = computeAllMetaBonuses().combatPower;

    this.state.claimedSevenDays.push(day);
    if (spec.spiritStones > 0) sectMeta.grantStones(spec.spiritStones);
    if (spec.runeShards > 0 || spec.reforgeDew > 0) {
      runeStore.grantMaterials(spec.runeShards, spec.reforgeDew);
    }
    if (spec.starFragments > 0) spellCodex.grantStarFragments(spec.starFragments);
    if (spec.stamina > 0) staminaPatrol.grantStamina(spec.stamina, true, nowMs);

    let grantedRune: RuneItem | undefined;
    if (spec.guaranteedRune) {
      grantedRune = runeStore.grantSpecificRune(
        spec.guaranteedRune.slot,
        spec.guaranteedRune.tier,
        spec.guaranteedRune.affix,
        true
      );
    }

    this.save();
    const powerAfter = computeAllMetaBonuses().combatPower;

    analytics.track('meta_upgrade', {
      system: 'seven_day',
      item_id: `day_${day}`,
      cost_currency: 0,
      power_before: powerBefore,
      power_after: powerAfter,
    });

    return {
      ok: true,
      day,
      stonesGained: spec.spiritStones,
      runeShardsGained: spec.runeShards,
      reforgeDewGained: spec.reforgeDew,
      starFragmentsGained: spec.starFragments,
      staminaGained: spec.stamina,
      grantedRune,
    };
  }

  // ==================== 每日天道赐福广告进度条 (3 / 6 / 10) ====================

  public getDailyAdCount(nowMs = Date.now()): number {
    this.ensureToday(nowMs);
    return platform.getTotalDailyAds();
  }

  /**
   * Sync helper kept backward compatible; platform.getTotalDailyAds() is authoritative
   * so resetting telemetry never leaves stale ad counts behind.
   */
  public syncDailyAdProgress(nowMs = Date.now()): number {
    this.ensureToday(nowMs);
    const current = platform.getTotalDailyAds();
    if (this.state.extraLocalDailyAds !== current) {
      this.state.extraLocalDailyAds = current;
      this.save();
    }
    return current;
  }

  public getAdMilestoneSnapshot(nowMs = Date.now()): AdMilestoneSnapshot {
    this.ensureToday(nowMs);
    const dailyAdCount = this.getDailyAdCount(nowMs);
    const maxRequired = DAILY_AD_MILESTONES[DAILY_AD_MILESTONES.length - 1]?.requiredAds ?? 10;

    let unclaimedCount = 0;
    const tiers: AdMilestoneTierStatus[] = DAILY_AD_MILESTONES.map((spec) => {
      const reached = dailyAdCount >= spec.requiredAds;
      const claimed = this.state.claimedAdMilestones.includes(spec.id);
      const claimable = reached && !claimed;
      if (claimable) unclaimedCount += 1;
      return { spec, reached, claimed, claimable };
    });

    return {
      dailyDateKey: this.state.adMilestoneDateKey,
      dailyAdCount,
      maxRequired,
      progressRatio: Math.min(1, dailyAdCount / Math.max(1, maxRequired)),
      unclaimedCount,
      tiers,
    };
  }

  public claimAdMilestone(
    milestoneId: AdMilestoneReward['id'],
    nowMs = Date.now()
  ): AdMilestoneClaimResult {
    this.ensureToday(nowMs);
    const spec = DAILY_AD_MILESTONES.find((m) => m.id === milestoneId);
    if (!spec) {
      return {
        ok: false,
        reason: 'not_found',
        milestoneId,
        stonesGained: 0,
        reforgeDewGained: 0,
        grantedRunes: [],
      };
    }

    const dailyAdCount = this.getDailyAdCount(nowMs);
    if (dailyAdCount < spec.requiredAds) {
      return {
        ok: false,
        reason: 'not_reached',
        milestoneId,
        stonesGained: 0,
        reforgeDewGained: 0,
        grantedRunes: [],
      };
    }
    if (this.state.claimedAdMilestones.includes(milestoneId)) {
      return {
        ok: false,
        reason: 'already_claimed',
        milestoneId,
        stonesGained: 0,
        reforgeDewGained: 0,
        grantedRunes: [],
      };
    }

    const powerBefore = computeAllMetaBonuses().combatPower;

    this.state.claimedAdMilestones.push(milestoneId);
    if (spec.spiritStones > 0) sectMeta.grantStones(spec.spiritStones);
    if (spec.washEssence > 0) runeStore.grantMaterials(0, spec.washEssence);

    const grantedRunes: RuneItem[] = [];
    if (spec.runeChestTier && (spec.runeChestCount ?? 0) > 0) {
      const count = spec.runeChestCount ?? 1;
      for (let i = 0; i < count; i++) {
        const slot = pickSlotForMilestoneTier(spec.runeChestTier);
        grantedRunes.push(runeStore.grantSpecificRune(slot, spec.runeChestTier, undefined, false));
      }
    }

    this.save();
    const powerAfter = computeAllMetaBonuses().combatPower;

    analytics.track('meta_upgrade', {
      system: 'ad_milestone',
      item_id: milestoneId,
      cost_currency: 0,
      power_before: powerBefore,
      power_after: powerAfter,
    });

    return {
      ok: true,
      milestoneId,
      stonesGained: spec.spiritStones,
      reforgeDewGained: spec.washEssence,
      grantedRunes,
    };
  }

  // ==================== 汇总红点与重置 ====================

  public getTotalRedDotCount(nowMs = Date.now()): number {
    return (
      staminaPatrol.getRedDotCount(undefined, nowMs) +
      artifactStore.getRedDotCount() +
      runeStore.getRedDotCount(nowMs) +
      beastStore.getRedDotCount(nowMs) +
      dungeonStore.getRedDotCount(nowMs) +
      this.getSevenDaySnapshot(nowMs).unclaimedCount +
      this.getAdMilestoneSnapshot(nowMs).unclaimedCount
    );
  }

  public reset(nowMs = Date.now()): void {
    const today = getLocalDateKey(nowMs);
    this.state = {
      loginDates: [today],
      claimedSevenDays: [],
      adMilestoneDateKey: today,
      claimedAdMilestones: [],
      extraLocalDailyAds: 0,
    };
    this.save();
  }
}

export const progression = new CommercialProgressionStore();
