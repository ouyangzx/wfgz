import { getForgePityState } from '../ai/ugcGuard';
import { BOSS_CATALOG, STAGE_CATALOG, getStageSpec } from '../content/enemies';
import { ELEMENT_META, getWeaknessElement } from '../content/elements';
import { compendium } from '../core/compendium';
import { SECT_TALENTS, sectMeta } from '../core/sectMeta';
import { artifactStore } from './artifacts';
import { runeStore } from './runes';
import { staminaPatrol } from './staminaPatrol';

export type RetentionTargetTab = 'artifacts' | 'runes' | 'sect' | 'patrol' | 'compendium' | 'forge';

export interface ZeigarnikGoal {
  id: string;
  category: 'near_miss' | 'fusion_near' | 'pity' | 'rune_merge' | 'compendium' | 'patrol' | 'stage_unlock';
  icon: string;
  title: string;
  detail: string;
  progressRatio: number;
  targetTab: RetentionTargetTab;
  ctaLabel: string;
}

export interface ZeigarnikContext {
  bossHpPctLeft?: number | null;
  bossName?: string | null;
  nearFusionHint?: string | null;
}

export type JackpotBonusKind = 'rarity_up' | 'double_level' | 'ult_surge';

export interface UpgradeJackpotResult {
  triggered: boolean;
  bonusKind: JackpotBonusKind;
  label: string;
  desc: string;
  /** Optional bonus picks for chest八卦转盘 (1 = normal, 3 = 三花聚顶, 5 = 五气朝元). */
  extraPicks: number;
}

export interface DefeatDiagnosisInput {
  stageId: string;
  wave: number;
  bossId?: string | null;
  bossName?: string | null;
  bossHpPctLeft?: number | null;
  spiritStones: number;
  runsPlayed?: number;
}

export interface DefeatDiagnosis {
  headline: string;
  reason: string;
  counterTip: string;
  targetTab: 'artifacts' | 'runes' | 'sect' | 'patrol';
  ctaLabel: string;
  canAffordUpgrade: boolean;
  isNearMiss: boolean;
}

// ==================== 1. ZEIGARNIK NEAR-GOAL ENGINE (DOC-06 §3.1) ====================

/**
 * Computes the top 2 highest-motivation unfinished "只差一步" goals
 * from live read-only meta stores + optional run near-miss context.
 */
export function computeZeigarnikGoals(ctx?: ZeigarnikContext): ZeigarnikGoal[] {
  const scored: { priority: number; goal: ZeigarnikGoal }[] = [];

  // A. Boss Near-Miss (strongest immediate revenge motivator: 2.3x retry lift!)
  if (
    ctx?.bossHpPctLeft !== undefined &&
    ctx.bossHpPctLeft !== null &&
    ctx.bossHpPctLeft > 0 &&
    ctx.bossHpPctLeft <= 0.25
  ) {
    const pct = Math.max(0.5, ctx.bossHpPctLeft * 100).toFixed(1);
    const bName = ctx.bossName || '守关大妖';
    scored.push({
      priority: 100,
      goal: {
        id: 'zeig_boss_near_miss',
        category: 'near_miss',
        icon: '⚔️',
        title: `${bName}仅剩 ${pct}% 气血！`,
        detail: '临门一脚即可雪耻斩妖，点升法宝或道纹立刻复仇！',
        progressRatio: Math.max(0.75, 1 - ctx.bossHpPctLeft),
        targetTab: 'artifacts',
        ctaLabel: '强化法宝复仇',
      },
    });
  }

  // B. Dual-Spell Fusion Near-Miss
  if (ctx?.nearFusionHint) {
    scored.push({
      priority: 92,
      goal: {
        id: 'zeig_fusion_near',
        category: 'fusion_near',
        icon: '🌟',
        title: '双法合体超武仅差临门一步',
        detail: ctx.nearFusionHint,
        progressRatio: 0.85,
        targetTab: 'compendium',
        ctaLabel: '查看合道配方',
      },
    });
  }

  // C. Rune 5-to-1 Merge Ready or 1 away
  const mergeGroups = runeStore.getMergeableGroups();
  if (mergeGroups.length > 0) {
    const totalMergeable = mergeGroups.reduce((sum, g) => sum + g.mergeableCount, 0);
    scored.push({
      priority: 88,
      goal: {
        id: 'zeig_rune_merge',
        category: 'rune_merge',
        icon: '🔮',
        title: `已有 ${totalMergeable} 组道纹可五合一升阶`,
        detail: '立即合成更高品阶灵脉道纹，解锁护山玄盾与斩杀质变词条！',
        progressRatio: 1,
        targetTab: 'runes',
        ctaLabel: '前往合成升阶',
      },
    });
  }

  // D. AI Forge 10/50 Pity Near-Miss
  const pity = getForgePityState();
  if (pity.toNextHongMeng <= 5) {
    scored.push({
      priority: 86,
      goal: {
        id: 'zeig_pity_hongmeng',
        category: 'pity',
        icon: '☯️',
        title: `距鸿蒙仙法大保底仅差 ${pity.toNextHongMeng} 次`,
        detail: `鸿蒙保底进度 ${50 - pity.toNextHongMeng}/50，再开炉必出绝世鸿蒙神通！`,
        progressRatio: (50 - pity.toNextHongMeng) / 50,
        targetTab: 'forge',
        ctaLabel: '开炉冲刺保底',
      },
    });
  } else if (pity.toNextTianJie <= 3) {
    scored.push({
      priority: 80,
      goal: {
        id: 'zeig_pity_tianjie',
        category: 'pity',
        icon: '☯️',
        title: `距天阶创法保底仅差 ${pity.toNextTianJie} 次`,
        detail: `天阶保底进度 ${10 - pity.toNextTianJie}/10，马上炼出天阶神通！`,
        progressRatio: (10 - pity.toNextTianJie) / 10,
        targetTab: 'forge',
        ctaLabel: '前往悟道开炉',
      },
    });
  }

  // E. Unclaimed Compendium Rewards (exact sum via getEntryRewardStones)
  const unclaimed = compendium.getUnclaimedCount();
  if (unclaimed > 0) {
    const cData = compendium.getData();
    const claimedSet = new Set(cData.claimedIds);
    let exactStones = 0;
    const addIfUnclaimed = (id: string) => {
      if (!claimedSet.has(id)) exactStones += compendium.getEntryRewardStones(id);
    };
    for (const k of Object.keys(cData.enemyKills)) if (cData.enemyKills[k] > 0) addIfUnclaimed(`enemy:${k}`);
    for (const k of Object.keys(cData.bossKills)) if (cData.bossKills[k] > 0) addIfUnclaimed(`boss:${k}`);
    for (const k of Object.keys(cData.causalCounts)) if (cData.causalCounts[k] > 0) addIfUnclaimed(`causal:${k}`);
    for (const id of cData.discoveredSpells) addIfUnclaimed(`spell:${id}`);
    for (const id of cData.discoveredBranches) addIfUnclaimed(`branch:${id}`);
    for (const id of cData.discoveredOaths) addIfUnclaimed(`oath:${id}`);
    for (const id of cData.discoveredFusions) addIfUnclaimed(`fusion:${id}`);
    for (const id of cData.discoveredBossSecrets) addIfUnclaimed(`boss_secret:${id}`);
    for (const id of cData.discoveredSecretMantras) addIfUnclaimed(`secret_mantra:${id}`);
    const displayStones = exactStones > 0 ? exactStones : unclaimed * 10;

    scored.push({
      priority: 84,
      goal: {
        id: 'zeig_compendium',
        category: 'compendium',
        icon: '📖',
        title: `图鉴尚有 ${unclaimed} 项灵石待领`,
        detail: `可立即点领 💎${displayStones} 灵石，顺手点亮一次宗门或法宝突破！`,
        progressRatio: 0.9,
        targetTab: 'compendium',
        ctaLabel: '一键领取灵石',
      },
    });
  }

  // F. Patrol Offline Rewards Ready
  const profile = sectMeta.getProfile();
  const patrol = staminaPatrol.getPatrolSnapshot(Math.max(1, sectMeta.getHighestClearedChapter()));
  if (patrol.canClaim && patrol.pendingStones >= 12) {
    scored.push({
      priority: 76,
      goal: {
        id: 'zeig_patrol',
        category: 'patrol',
        icon: '⛰️',
        title: `洞府闭关已囤积 💎${patrol.pendingStones} 灵石`,
        detail: patrol.isCapped ? '闭关灵池已满，立刻收菜免浪费！' : '收菜即得灵石与道纹碎片，战力立涨！',
        progressRatio: patrol.fillRatio,
        targetTab: 'patrol',
        ctaLabel: '立刻洞府收菜',
      },
    });
  }

  // G. Next Stage Unlock Hook
  const nextIdx = Math.min(STAGE_CATALOG.length - 1, profile.unlockedStageIndex);
  const currentTarget = STAGE_CATALOG[nextIdx];
  const nextLocked = STAGE_CATALOG[nextIdx + 1];
  if (currentTarget && nextLocked && !profile.clearedStageIds.includes(currentTarget.id)) {
    scored.push({
      priority: 68,
      goal: {
        id: 'zeig_stage_unlock',
        category: 'stage_unlock',
        icon: '🏔️',
        title: `再通一关解锁【${nextLocked.name}】`,
        detail: `首通【${currentTarget.name}】立得 💎+${currentTarget.firstClearStones} 灵石并开启新秘境！`,
        progressRatio: Math.max(0.2, Math.min(0.95, profile.bestWave / Math.max(1, currentTarget.totalWaves))),
        targetTab: 'sect',
        ctaLabel: '整备冲击新境',
      },
    });
  }

  scored.sort((a, b) => b.priority - a.priority);
  return scored.slice(0, 2).map((s) => s.goal);
}

// ==================== 2. VARIABLE-RATIO「天胡暴击」ROLLER (DOC-06 §3.2) ====================

/**
 * Variable-ratio dopamine jackpot roller (Plan A restrained to protect W2-W3 build curve):
 * - Standard level-up: 10% flat chance from Lv.2+ (W2+); avoids Lv.1 noise
 * - Treasure Chest roulette (`isChest=true`):
 *   - 6% 五气朝元 (2 picks + mega spirit/stone/ult bounty!)
 *   - 22% 三花聚顶 (1 chosen card + +18% in-run spirit bounty + 40% Ult + 25 Stones!)
 */
export function rollUpgradeJackpot(
  level: number,
  wave: number,
  isChest = false
): UpgradeJackpotResult {
  const r = Math.random();

  if (isChest) {
    if (r < 0.06) {
      return {
        triggered: true,
        bonusKind: 'rarity_up',
        label: '🌈 五气朝元 · 彩光天胡！',
        desc: '仙宝灵匣绽放五彩鸿蒙光柱：本轮额外再收 1 门仙法，并获赠灵魄增伤 +18% 与 35 灵石！',
        extraPicks: 2,
      };
    }
    if (r < 0.28) {
      return {
        triggered: true,
        bonusKind: 'double_level',
        label: '✨ 三花聚顶 · 灵魄赐福！',
        desc: '八卦灵匣共振触发三花聚顶：择一仙法外，额外赐福全伤害 +18% 灵魄、40% 剑心与 25 宗门灵石！',
        extraPicks: 1,
      };
    }
    return {
      triggered: false,
      bonusKind: 'rarity_up',
      label: '仙宝灵匣开启',
      desc: '灵匣开启，择一灵诀突破境界。',
      extraPicks: 1,
    };
  }

  // Standard level-up variable-ratio jackpot (avoid Lv.1 / Wave 1 pacing disruption)
  if (level <= 1 || wave < 2) {
    return {
      triggered: false,
      bonusKind: 'rarity_up',
      label: '',
      desc: '',
      extraPicks: 1,
    };
  }

  const chance = 0.1;
  if (r >= chance) {
    return {
      triggered: false,
      bonusKind: 'rarity_up',
      label: '',
      desc: '',
      extraPicks: 1,
    };
  }

  const sub = Math.random();
  if (sub < 0.36) {
    return {
      triggered: true,
      bonusKind: 'rarity_up',
      label: '✨ 天胡祥瑞 · 全金天阶！',
      desc: '灵脉骤亮天胡暴击，本轮突破灵诀品阶跃升，战力飙涨！',
      extraPicks: 1,
    };
  }
  if (sub < 0.72) {
    return {
      triggered: true,
      bonusKind: 'double_level',
      label: '🔥 顿悟双升 · 灵脉贯通！',
      desc: '天胡暴击触发顿悟共鸣：所选槽位若未满 5 阶额外 +1 重（已满则化作 +15% 全伤害灵魄）！',
      extraPicks: 1,
    };
  }
  return {
    triggered: true,
    bonusKind: 'ult_surge',
    label: '☯ 剑心骤满 · 天道灌顶！',
    desc: '天胡暴击直灌 35 点太极剑心并回复护山气血！',
    extraPicks: 1,
  };
}

// ==================== 3. 10-SECOND INSTANT REVENGE DIAGNOSIS (DOC-06 §3.4) ====================

function canAffordAnySectTalent(stones: number): boolean {
  for (const t of SECT_TALENTS) {
    const cost = sectMeta.getTalentCost(t.id);
    if (cost !== null && stones >= cost) return true;
  }
  return false;
}

/**
 * Generates a focused, zero-friction defeat diagnosis + 1-click upgrade destination
 * to compress Defeat -> Upgrade -> Instant Revenge below 15 seconds.
 */
export function computeDefeatDiagnosis(input: DefeatDiagnosisInput): DefeatDiagnosis {
  const stage = getStageSpec(input.stageId);
  const bossSpec = input.bossId
    ? BOSS_CATALOG[input.bossId]
    : input.wave >= 5
      ? BOSS_CATALOG[stage.finalBossId]
      : input.wave >= 3
        ? BOSS_CATALOG[stage.midBossId]
        : null;

  const bossName = input.bossName || bossSpec?.name || null;
  const isNearMiss =
    input.bossHpPctLeft !== undefined &&
    input.bossHpPctLeft !== null &&
    input.bossHpPctLeft > 0 &&
    input.bossHpPctLeft <= 0.22;

  let counterTip = '局内优先凑齐冰火雷双系触发场域反应，红圈落地前御剑闪避可触发极限反斩！';
  if (bossSpec) {
    const weakEl = getWeaknessElement(bossSpec.element);
    const weakMeta = ELEMENT_META[weakEl];
    counterTip = `【${bossSpec.name}】惧怕 ${weakMeta.icon}${weakMeta.label}系（三倍破盾）：${bossSpec.traitHint}`;
  }

  const runeSnap = runeStore.getSnapshot();
  const mergeable = runeStore.getMergeableGroups().length > 0;
  const patrol = staminaPatrol.getPatrolSnapshot(Math.max(1, sectMeta.getHighestClearedChapter()));
  const sectAffordable = canAffordAnySectTalent(input.spiritStones);
  const artifactSnap = artifactStore.getSnapshot();
  const canUpgradeArtifact = artifactSnap.slots.some((s) => s.canReinforce || s.canAscend);

  const headline = isNearMiss && bossName
    ? `仅差一步！${bossName}只剩 ${Math.max(0.5, (input.bossHpPctLeft ?? 0.05) * 100).toFixed(1)}% 气血！`
    : bossName && input.wave >= 3
      ? `第 ${input.wave} 波受阻于【${bossName}】`
      : `【${stage.name}】第 ${input.wave} 波防线承压`;

  if (mergeable || runeSnap.freeChestsLeft > 0) {
    return {
      headline,
      reason: mergeable
        ? '灵脉道纹已有可五合一升阶组合，合成镶嵌后战力立涨！'
        : '坊市尚有免费道纹宝匣待开，镶嵌护山玄盾/斩杀道纹破局极快！',
      counterTip,
      targetTab: 'runes',
      ctaLabel: mergeable ? '🔮 一键合道纹·立刻复仇' : '🔮 开道纹宝匣·立刻复仇',
      canAffordUpgrade: true,
      isNearMiss,
    };
  }

  if (canUpgradeArtifact || sectAffordable) {
    const goSect = sectAffordable && (!canUpgradeArtifact || input.wave <= 3);
    return {
      headline,
      reason: goSect
        ? `当前手握 💎${input.spiritStones} 灵石，点升宗门心法可立增全法术威力与山门气血！`
        : `当前手握 💎${artifactSnap.availableSpiritStones} 灵石与 📐${artifactSnap.blueprints} 张图纸，强化本命法宝槽位稳步拔高底盘战力！`,
      counterTip,
      targetTab: goSect ? 'sect' : 'artifacts',
      ctaLabel: goSect ? '🏯 点升宗门心法·立刻复仇' : '🗡️ 强化本命法宝·立刻复仇',
      canAffordUpgrade: true,
      isNearMiss,
    };
  }

  if (patrol.canClaim || patrol.freeFastClaimsLeft > 0) {
    return {
      headline,
      reason: '洞府闭关已产出灵石与道纹碎片，收菜后即可立刻强化再战！',
      counterTip,
      targetTab: 'patrol',
      ctaLabel: '⛰️ 洞府收菜·立刻复仇',
      canAffordUpgrade: true,
      isNearMiss,
    };
  }

  return {
    headline,
    reason: '调整前两波破封顺序，优先凑出冰雷超导或剑火合道即可轻松反杀！',
    counterTip,
    targetTab: 'sect',
    ctaLabel: '🏯 整备宗门·再战山门',
    canAffordUpgrade: false,
    isNearMiss,
  };
}
