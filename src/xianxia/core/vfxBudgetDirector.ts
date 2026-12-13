import type { QualityPreset } from './types';

export type VfxBudgetTier = 0 | 1 | 2 | 3;

export interface VfxBudgetState {
  tier: VfxBudgetTier;
  label: string;
  noticeText: string | null;
  particleScale: number;
  childRibbonScale: number;
  allowChildRibbons: boolean;
  allowBloom: boolean;
  causalPerFrameCap: number;
  popPerFrameCap: number;
  orbitTrailScale: number;
  forceEcoRenderer: boolean;
  p99Ms: number;
}

interface TierSpec {
  readonly tier: VfxBudgetTier;
  readonly label: string;
  readonly particleScale: number;
  readonly childRibbonScale: number;
  readonly allowBloom: boolean;
  readonly causalPerFrameCap: number;
  readonly popPerFrameCap: number;
  readonly orbitTrailScale: number;
  readonly forceEcoRenderer: boolean;
}

const TIER_SPECS: readonly TierSpec[] = [
  {
    tier: 0,
    label: '全效流光',
    particleScale: 1.0,
    childRibbonScale: 1.0,
    allowBloom: true,
    causalPerFrameCap: 6,
    popPerFrameCap: 32,
    orbitTrailScale: 1.0,
    forceEcoRenderer: false,
  },
  {
    tier: 1,
    label: '智能减载',
    particleScale: 0.65,
    childRibbonScale: 0.0,
    allowBloom: true,
    causalPerFrameCap: 5,
    popPerFrameCap: 24,
    orbitTrailScale: 0.72,
    forceEcoRenderer: false,
  },
  {
    tier: 2,
    label: '稳帧护航',
    particleScale: 0.4,
    childRibbonScale: 0.0,
    allowBloom: false,
    causalPerFrameCap: 4,
    popPerFrameCap: 18,
    orbitTrailScale: 0.45,
    forceEcoRenderer: false,
  },
  {
    tier: 3,
    label: '极速保帧',
    particleScale: 0.25,
    childRibbonScale: 0.0,
    allowBloom: false,
    causalPerFrameCap: 3,
    popPerFrameCap: 12,
    orbitTrailScale: 0.2,
    forceEcoRenderer: true,
  },
];

/** Upgrade thresholds (ms) to move into L1 / L2 / L3 */
const UPGRADE_THRESHOLDS_MS: readonly [number, number, number] = [14.0, 18.0, 23.0];
/** Sustained pressure duration (s) required before upgrading to L1 / L2 / L3 */
const UPGRADE_HOLD_SEC: readonly [number, number, number] = [1.2, 1.2, 1.5];

/** Downgrade thresholds (ms) to recover from L1->L0 / L2->L1 / L3->L2 */
const DOWNGRADE_THRESHOLDS_MS: readonly [number, number, number] = [11.0, 14.0, 18.0];
/** Sustained cool duration (s) required before recovering down a tier (prevents flicker) */
const DOWNGRADE_HOLD_SEC = 3.0;

const L2_NOTICE_DURATION_SEC = 3.5;
const L2_NOTICE_TEXT = '⚡ 妖潮激战 · 已智能优化特效稳帧';
const L3_NOTICE_TEXT = '🛡️ 流畅护航已开启';

/**
 * Pure-TS, Zero-DOM, 0-GC 4-Tier P99 Frame-Time VFX Budget Director.
 * Keeps high-end devices dazzling at L0 while automatically protecting mid/low-end phones
 * from frame spikes with hysteresis anti-flicker and transparent player-facing hints.
 */
export class VfxBudgetDirector {
  private currentTier: VfxBudgetTier = 0;
  private forcedTier: VfxBudgetTier | null = null;
  private upgradeTimer = 0;
  private downgradeTimer = 0;
  private l2NoticeTimer = 0;
  private lastQualityPreset: QualityPreset = 'high';

  private readonly state: VfxBudgetState = {
    tier: 0,
    label: TIER_SPECS[0].label,
    noticeText: null,
    particleScale: 1.0,
    childRibbonScale: 1.0,
    allowChildRibbons: true,
    allowBloom: true,
    causalPerFrameCap: 6,
    popPerFrameCap: 32,
    orbitTrailScale: 1.0,
    forceEcoRenderer: false,
    p99Ms: 0,
  };

  private syncState(p99Ms: number, qualityPreset: QualityPreset): void {
    const activeTier = this.forcedTier !== null ? this.forcedTier : this.currentTier;
    const spec = TIER_SPECS[activeTier];

    const presetAllowsBloom = qualityPreset !== 'eco';
    const presetParticleCap = qualityPreset === 'eco' ? 0.45 : qualityPreset === 'medium' ? 0.8 : 1.0;
    const presetChildRibbon = qualityPreset === 'high' ? spec.childRibbonScale : 0.0;

    let noticeText: string | null = null;
    if (activeTier === 3) {
      noticeText = L3_NOTICE_TEXT;
    } else if (activeTier === 2 && this.l2NoticeTimer > 0) {
      noticeText = L2_NOTICE_TEXT;
    }

    this.state.tier = activeTier;
    this.state.label = spec.label;
    this.state.noticeText = noticeText;
    this.state.particleScale = Math.min(spec.particleScale, presetParticleCap);
    this.state.childRibbonScale = presetChildRibbon;
    this.state.allowChildRibbons = presetChildRibbon > 0;
    this.state.allowBloom = spec.allowBloom && presetAllowsBloom;
    this.state.causalPerFrameCap = spec.causalPerFrameCap;
    this.state.popPerFrameCap = spec.popPerFrameCap;
    this.state.orbitTrailScale = spec.orbitTrailScale;
    this.state.forceEcoRenderer = spec.forceEcoRenderer || qualityPreset === 'eco';
    this.state.p99Ms = p99Ms;
  }

  /**
   * Samples current P99 frame time (ms) and advances hysteresis state machine in O(1) with 0 GC.
   */
  public sample(p99Ms: number, dt: number, qualityPreset: QualityPreset = 'high'): Readonly<VfxBudgetState> {
    this.lastQualityPreset = qualityPreset;
    const safeDt = dt > 0 && dt < 0.25 ? dt : 0.016;
    const safeP99 = Number.isFinite(p99Ms) && p99Ms >= 0 ? p99Ms : 0;

    if (this.l2NoticeTimer > 0) {
      this.l2NoticeTimer = Math.max(0, this.l2NoticeTimer - safeDt);
    }

    if (this.forcedTier === null) {
      const tier = this.currentTier;
      // Check upward pressure (degrade VFX tier by 1 step at a time)
      if (tier !== 3) {
        const upThreshold = UPGRADE_THRESHOLDS_MS[tier];
        const upHold = UPGRADE_HOLD_SEC[tier];
        if (safeP99 >= upThreshold) {
          this.upgradeTimer += safeDt;
          this.downgradeTimer = 0;
          if (this.upgradeTimer >= upHold) {
            this.currentTier = (tier + 1) as VfxBudgetTier;
            this.upgradeTimer = 0;
            this.downgradeTimer = 0;
            if (this.currentTier === 2) {
              this.l2NoticeTimer = L2_NOTICE_DURATION_SEC;
            }
          }
        } else {
          this.upgradeTimer = Math.max(0, this.upgradeTimer - safeDt * 1.5);
        }
      }

      // Check downward recovery (only after 3s sustained below recovery threshold)
      const activeAfterUp = this.currentTier;
      if (activeAfterUp > 0) {
        const downThreshold = DOWNGRADE_THRESHOLDS_MS[activeAfterUp - 1];
        if (safeP99 > 0 && safeP99 < downThreshold) {
          this.downgradeTimer += safeDt;
          if (this.downgradeTimer >= DOWNGRADE_HOLD_SEC) {
            this.currentTier = (activeAfterUp - 1) as VfxBudgetTier;
            this.downgradeTimer = 0;
            this.upgradeTimer = 0;
          }
        } else {
          this.downgradeTimer = 0;
        }
      }
    }

    this.syncState(safeP99, qualityPreset);
    return this.state;
  }

  public getState(): Readonly<VfxBudgetState> {
    return this.state;
  }

  /** Optional manual override (pass null to return to automatic P99 director) */
  public setForcedTier(tier: VfxBudgetTier | null): Readonly<VfxBudgetState> {
    this.forcedTier = tier;
    if (tier === 2) {
      this.l2NoticeTimer = L2_NOTICE_DURATION_SEC;
    }
    this.syncState(this.state.p99Ms, this.lastQualityPreset);
    return this.state;
  }

  /** Gently allows L3 recovery on wave transition or manual quality switch */
  public relaxEmergencyGuard(): void {
    if (this.currentTier === 3) {
      this.currentTier = 2;
      this.upgradeTimer = 0;
      this.downgradeTimer = 0;
      this.syncState(this.state.p99Ms, this.lastQualityPreset);
    }
  }

  public reset(qualityPreset: QualityPreset = this.lastQualityPreset): void {
    this.currentTier = 0;
    this.forcedTier = null;
    this.upgradeTimer = 0;
    this.downgradeTimer = 0;
    this.l2NoticeTimer = 0;
    this.lastQualityPreset = qualityPreset;
    this.syncState(0, qualityPreset);
  }
}
