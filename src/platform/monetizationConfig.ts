export type MonetizationMode = 'iaa_only' | 'hybrid_iap';

export type AdPlacement =
  | 'ai_forge_spell'
  | 'reroll_upgrades'
  | 'take_all_upgrades'
  | 'counter_boss_loan'
  | 'tribulation_revive'
  | 'speed_boost_2x'
  | 'double_spirit_stones'
  | 'patrol_fast_claim'
  | 'stamina_refill'
  | 'free_gacha_daily'
  | 'ad_milestone_bar';

export type AdPlacementCategory =
  | 'combat_relief'
  | 'combat_boost'
  | 'ai_core'
  | 'meta_idle'
  | 'meta_stamina'
  | 'meta_gacha'
  | 'milestone';

export interface AdPlacementSpec {
  id: AdPlacement;
  label: string;
  shortLabel: string;
  category: AdPlacementCategory;
  /** Maximum rewarded completions per natural day; null means per-run limited only. */
  dailyCap: number | null;
  /** Optional per-run limit for in-combat placements. */
  perRunCap?: number;
  /** Whether completing this placement advances the daily 3/6/10 ad milestone bar. */
  countsTowardMilestone: boolean;
}

export interface AdMilestoneReward {
  id: 'ad_ms_3' | 'ad_ms_6' | 'ad_ms_10';
  requiredAds: number;
  title: string;
  desc: string;
  spiritStones: number;
  washEssence: number;
  runeChestTier?: 'blue' | 'purple' | 'orange';
  runeChestCount?: number;
}

export interface HybridSkuSpec {
  skuId: string;
  name: string;
  tier: 'first_charge' | 'ad_free' | 'monthly_card' | 'battle_pass' | 'growth_fund';
  priceCny: number;
  highlight: string;
  desc: string;
}

export interface MonetizationRuntimeConfig {
  mode: MonetizationMode;
  isAdFreeCard: boolean;
  assumedEcpmCny: number;
}

export const AD_PLACEMENT_SPECS: Record<AdPlacement, AdPlacementSpec> = {
  tribulation_revive: {
    id: 'tribulation_revive',
    label: '天劫护山清屏复活',
    shortLabel: '护山复活',
    category: 'combat_relief',
    dailyCap: null,
    perRunCap: 1,
    countsTowardMilestone: true,
  },
  counter_boss_loan: {
    id: 'counter_boss_loan',
    label: '临阵借克制神通破盾',
    shortLabel: '借克制神通',
    category: 'combat_relief',
    dailyCap: null,
    perRunCap: 1,
    countsTowardMilestone: true,
  },
  reroll_upgrades: {
    id: 'reroll_upgrades',
    label: '境界突破换一批神通',
    shortLabel: '换批神通',
    category: 'combat_relief',
    dailyCap: null,
    perRunCap: 2,
    countsTowardMilestone: true,
  },
  take_all_upgrades: {
    id: 'take_all_upgrades',
    label: '境界突破三选一全拿',
    shortLabel: '三项全拿',
    category: 'combat_boost',
    dailyCap: null,
    perRunCap: 2,
    countsTowardMilestone: true,
  },
  speed_boost_2x: {
    id: 'speed_boost_2x',
    label: '激活整局二倍极速割草',
    shortLabel: '二倍极速',
    category: 'combat_boost',
    dailyCap: null,
    perRunCap: 1,
    countsTowardMilestone: true,
  },
  ai_forge_spell: {
    id: 'ai_forge_spell',
    label: '悟道台开炉推演神通',
    shortLabel: '悟道创法',
    category: 'ai_core',
    dailyCap: 5,
    countsTowardMilestone: true,
  },
  double_spirit_stones: {
    id: 'double_spirit_stones',
    label: '结算灵石翻倍领取',
    shortLabel: '灵石翻倍',
    category: 'meta_idle',
    dailyCap: 5,
    countsTowardMilestone: true,
  },
  patrol_fast_claim: {
    id: 'patrol_fast_claim',
    label: '洞府快速闭关四时辰',
    shortLabel: '快速闭关',
    category: 'meta_idle',
    dailyCap: 4,
    countsTowardMilestone: true,
  },
  stamina_refill: {
    id: 'stamina_refill',
    label: '灵气丹药补满十五点',
    shortLabel: '补充灵气',
    category: 'meta_stamina',
    dailyCap: 3,
    countsTowardMilestone: true,
  },
  free_gacha_daily: {
    id: 'free_gacha_daily',
    label: '坊市每日观礼道纹箱',
    shortLabel: '免费道纹箱',
    category: 'meta_gacha',
    dailyCap: 6,
    countsTowardMilestone: true,
  },
  ad_milestone_bar: {
    id: 'ad_milestone_bar',
    label: '天道赐福每日累计礼',
    shortLabel: '天道赐福',
    category: 'milestone',
    dailyCap: 3,
    countsTowardMilestone: false,
  },
};

export const AD_PLACEMENT_ORDER: readonly AdPlacement[] = [
  'tribulation_revive',
  'counter_boss_loan',
  'reroll_upgrades',
  'take_all_upgrades',
  'speed_boost_2x',
  'ai_forge_spell',
  'double_spirit_stones',
  'patrol_fast_claim',
  'stamina_refill',
  'free_gacha_daily',
  'ad_milestone_bar',
];

export const AD_PLACEMENT_LABELS: Record<AdPlacement, string> = {
  ai_forge_spell: '☯ 悟道台开炉推演神通',
  reroll_upgrades: '🎲 境界突破换一批神通',
  take_all_upgrades: '⚡ 境界突破三项全拿',
  counter_boss_loan: '💧 临阵借克制神通破盾',
  tribulation_revive: '🛡️ 天劫护山清屏复活',
  speed_boost_2x: '🚀 激活整局二倍极速',
  double_spirit_stones: '💎 结算灵石翻倍领取',
  patrol_fast_claim: '⛰️ 洞府快速闭关收益',
  stamina_refill: '🫧 灵气不足广告补给',
  free_gacha_daily: '🔮 坊市免费道纹祈愿',
  ad_milestone_bar: '🎁 天道赐福每日进度礼',
};

/** Daily cumulative rewarded-ad milestones (3 / 6 / 10 ads per natural day). */
export const DAILY_AD_MILESTONES: readonly AdMilestoneReward[] = [
  {
    id: 'ad_ms_3',
    requiredAds: 3,
    title: '三观天机礼',
    desc: '灵石 +80 · 洗髓露 ×2',
    spiritStones: 80,
    washEssence: 2,
  },
  {
    id: 'ad_ms_6',
    requiredAds: 6,
    title: '六合灵脉匣',
    desc: '灵石 +150 · 紫阶道纹箱 ×1 · 洗髓露 ×3',
    spiritStones: 150,
    washEssence: 3,
    runeChestTier: 'purple',
    runeChestCount: 1,
  },
  {
    id: 'ad_ms_10',
    requiredAds: 10,
    title: '十方鸿蒙赐',
    desc: '灵石 +300 · 橙阶道纹箱 ×1 · 洗髓露 ×6',
    spiritStones: 300,
    washEssence: 6,
    runeChestTier: 'orange',
    runeChestCount: 1,
  },
];

declare const __IAA_ONLY__: boolean | undefined;

const COMPILE_IAA_ONLY = typeof __IAA_ONLY__ !== 'undefined' && __IAA_ONLY__ === true;

/**
 * Hybrid IAP SKU catalog (strictly stripped at compile time when __IAA_ONLY__ === true
 * so WeChat/Douyin static package scanners never flag dormant IAP strings).
 */
export const HYBRID_IAP_SKUS: readonly HybridSkuSpec[] = COMPILE_IAA_ONLY
  ? []
  : [
  {
    skuId: 'sku_first_charge_6',
    name: '仙途首充三日礼',
    tier: 'first_charge',
    priceCny: 6,
    highlight: '首日紫剑 · 次日护山道纹 · 三日灵兽',
    desc: '三日连领破冰大礼，轻松迈过前期关卡压力。',
  },
  {
    skuId: 'sku_ad_free_68',
    name: '永久免广尊享玉令',
    tier: 'ad_free',
    priceCny: 68,
    highlight: '跳过全部激励观礼 · 永久二倍速',
    desc: '永久免除激励视频等待，每日额外赠快速闭关与免费悟道。',
  },
  {
    skuId: 'sku_stamina_month_18',
    name: '灵气小月卡',
    tier: 'monthly_card',
    priceCny: 18,
    highlight: '三十日每日领灵石与扫荡券',
    desc: '即时返利灵石，三十日稳健补给。',
  },
  {
    skuId: 'sku_emperor_month_30',
    name: '仙帝大月卡',
    tier: 'monthly_card',
    priceCny: 30,
    highlight: '闭关扩至二十四时 · 灵气上限五十',
    desc: '每日领洗髓露与扫荡特权，离线收益翻倍囤积。',
  },
  {
    skuId: 'sku_season_pass_68',
    name: '仙途赛季战令',
    tier: 'battle_pass',
    priceCny: 68,
    highlight: '千倍返利道纹箱与山门幻化',
    desc: '三十日活跃进阶领海量道纹与限定山门外观。',
  },
  {
    skuId: 'sku_growth_fund_98',
    name: '渡劫成长基金',
    tier: 'growth_fund',
    priceCny: 98,
    highlight: '通关大章十二倍灵石返还',
    desc: '随主线推进分阶领取高额修仙基金。',
  },
];

/** Default compile-time compliance lock: pure IAA only until ISBN is approved. */
export const MONETIZATION_MODE: MonetizationMode = 'iaa_only';

const runtimeConfig: MonetizationRuntimeConfig = {
  mode: MONETIZATION_MODE,
  isAdFreeCard: false,
  assumedEcpmCny: 42,
};

export function getMonetizationConfig(): MonetizationRuntimeConfig {
  return { ...runtimeConfig };
}

export function setMonetizationConfig(patch: Partial<MonetizationRuntimeConfig>): void {
  if (!COMPILE_IAA_ONLY && (patch.mode === 'iaa_only' || patch.mode === 'hybrid_iap')) {
    runtimeConfig.mode = patch.mode;
  }
  if (!COMPILE_IAA_ONLY && typeof patch.isAdFreeCard === 'boolean') {
    runtimeConfig.isAdFreeCard = patch.isAdFreeCard;
  }
  if (typeof patch.assumedEcpmCny === 'number' && Number.isFinite(patch.assumedEcpmCny) && patch.assumedEcpmCny > 0) {
    runtimeConfig.assumedEcpmCny = patch.assumedEcpmCny;
  }
}

export function getMonetizationMode(): MonetizationMode {
  return COMPILE_IAA_ONLY ? 'iaa_only' : runtimeConfig.mode;
}

export function isIapEnabled(): boolean {
  return !COMPILE_IAA_ONLY && runtimeConfig.mode === 'hybrid_iap';
}

export function isAdFreeCardActive(): boolean {
  return !COMPILE_IAA_ONLY && runtimeConfig.isAdFreeCard;
}

export function getVisibleIapSkus(): readonly HybridSkuSpec[] {
  return isIapEnabled() ? HYBRID_IAP_SKUS : [];
}

export function getAdPlacementSpec(placement: AdPlacement): AdPlacementSpec {
  return AD_PLACEMENT_SPECS[placement];
}

export function getDailyCapForPlacement(placement: AdPlacement): number | null {
  return AD_PLACEMENT_SPECS[placement].dailyCap;
}
