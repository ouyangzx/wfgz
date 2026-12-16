import { analytics } from './analytics';
import {
  AD_PLACEMENT_LABELS,
  AD_PLACEMENT_ORDER,
  AD_PLACEMENT_SPECS,
  AdPlacement,
  getDailyCapForPlacement,
  getMonetizationConfig,
  isAdFreeCardActive,
} from './monetizationConfig';

export { AD_PLACEMENT_LABELS, AD_PLACEMENT_ORDER, AD_PLACEMENT_SPECS };
export type { AdPlacement };

export type PlatformKind = 'wechat' | 'douyin' | 'web';

export interface AdTelemetry {
  totalAdsWatched: number;
  byPlacement: Record<AdPlacement, number>;
  dailyDateKey: string;
  dailyTotalAds: number;
  dailyByPlacement: Record<AdPlacement, number>;
  assumedEcpmCny: number;
  estimatedRevenueCny: number;
}

export interface AdAllowanceResult {
  allowed: boolean;
  reason?: 'daily_cap_reached';
  watchedToday: number;
  dailyCap: number | null;
  remaining: number | null;
}

export interface ShareSpellPayload {
  spellName: string;
  rank: string;
  verdict: string;
  realm: string;
  kills: number;
  imageUrl?: string;
  shareSpellCode?: string;
  inviterOpenId?: string;
}

export interface LaunchQuery {
  shareSpellCode?: string;
  inviterOpenId?: string;
  roomId?: string;
  channel?: string;
  gdtVid?: string;
  raw: Record<string, string>;
}

export interface LifecycleCallbacks {
  onShow?: (query: LaunchQuery) => void;
  onHide?: () => void;
}

export interface OffscreenCanvasLike {
  width: number;
  height: number;
  getContext(contextId: '2d'): CanvasRenderingContext2D | null;
}

export interface InnerAudioContextLike {
  src: string;
  volume: number;
  loop?: boolean;
  play: () => void;
  stop: () => void;
  destroy?: () => void;
  onEnded?: (cb: () => void) => void;
  onError?: (cb: () => void) => void;
}

export interface ViewportMetrics {
  width: number;
  height: number;
  pixelRatio: number;
  safeTop: number;
  safeBottom: number;
  menuButtonRight: number;
  menuButtonBottom: number;
}

interface MiniGameSdkLike {
  createRewardedVideoAd?: (opts: { adUnitId: string }) => {
    onClose: (cb: (res?: { isEnded?: boolean }) => void) => void;
    offClose?: (cb: (res?: { isEnded?: boolean }) => void) => void;
    onError: (cb: (err?: { errCode?: number; errMsg?: string }) => void) => void;
    offError?: (cb: (err?: { errCode?: number; errMsg?: string }) => void) => void;
    show: () => Promise<void>;
    load: () => Promise<void>;
  };
  vibrateShort?: (opts: { type: 'light' | 'medium' | 'heavy' }) => void;
  getStorageSync?: (key: string) => unknown;
  setStorageSync?: (key: string, value: string) => void;
  shareAppMessage?: (opts: { title: string; imageUrl?: string; query?: string }) => void;
  onShow?: (cb: (res?: { query?: Record<string, unknown> }) => void) => void;
  offShow?: (cb: (res?: { query?: Record<string, unknown> }) => void) => void;
  onHide?: (cb: () => void) => void;
  offHide?: (cb: () => void) => void;
  getLaunchOptionsSync?: () => { query?: Record<string, unknown>; scene?: number };
  onMemoryWarning?: (cb: (res?: { level?: number }) => void) => void;
  offMemoryWarning?: (cb: (res?: { level?: number }) => void) => void;
  triggerGC?: () => void;
  setKeepScreenOn?: (opts: { keepScreenOn: boolean }) => void;
  createCanvas?: () => OffscreenCanvasLike;
  createImage?: () => HTMLImageElement;
  createWebAudioContext?: () => AudioContext;
  createInnerAudioContext?: () => InnerAudioContextLike;
  onAudioInterruptionEnd?: (cb: () => void) => void;
  getWindowInfo?: () => {
    windowWidth: number;
    windowHeight: number;
    pixelRatio: number;
    safeArea?: { top?: number; bottom?: number; left?: number; right?: number; width?: number; height?: number };
  };
  getSystemInfoSync?: () => {
    windowWidth: number;
    windowHeight: number;
    pixelRatio: number;
    safeArea?: { top?: number; bottom?: number };
  };
  getMenuButtonBoundingClientRect?: () => { top: number; bottom: number; left: number; right: number; width: number; height: number };
  getFileSystemManager?: () => {
    readFile: (opts: {
      filePath: string;
      encoding?: string;
      success?: (res: { data: ArrayBuffer | string }) => void;
      fail?: (err: unknown) => void;
    }) => void;
    accessSync?: (path: string) => void;
  };
  navigateToScene?: (opts: { scene: string; success?: () => void; fail?: (err: unknown) => void }) => void;
  checkScene?: (opts: { scene: string; success?: (res: { isExist?: boolean }) => void; fail?: () => void }) => void;
  onTouchStart?: (cb: (e: { changedTouches?: Array<{ identifier?: number; clientX?: number; clientY?: number; pageX?: number; pageY?: number }> }) => void) => void;
  onTouchMove?: (cb: (e: { changedTouches?: Array<{ identifier?: number; clientX?: number; clientY?: number; pageX?: number; pageY?: number }> }) => void) => void;
  onTouchEnd?: (cb: (e: { changedTouches?: Array<{ identifier?: number; clientX?: number; clientY?: number; pageX?: number; pageY?: number }> }) => void) => void;
  onTouchCancel?: (cb: (e: { changedTouches?: Array<{ identifier?: number; clientX?: number; clientY?: number; pageX?: number; pageY?: number }> }) => void) => void;
  offTouchStart?: (cb: (...args: any[]) => void) => void;
  offTouchMove?: (cb: (...args: any[]) => void) => void;
  offTouchEnd?: (cb: (...args: any[]) => void) => void;
  offTouchCancel?: (cb: (...args: any[]) => void) => void;
  onWindowResize?: (cb: (res?: { windowWidth?: number; windowHeight?: number }) => void) => void;
  offWindowResize?: (cb: (...args: any[]) => void) => void;
  loadSubpackage?: (opts: {
    name: string;
    success?: () => void;
    fail?: (err: unknown) => void;
  }) => void;
  openPrivacyContract?: (opts?: {
    success?: () => void;
    fail?: (err: unknown) => void;
  }) => void;
}

interface GlobalHostEnv {
  wx?: MiniGameSdkLike;
  tt?: MiniGameSdkLike;
  localStorage?: Storage;
  navigator?: Navigator;
  location?: Location;
  document?: Document;
  OffscreenCanvas?: new (width: number, height: number) => OffscreenCanvasLike;
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

declare global {
  interface Window {
    wx?: any;
    tt?: any;
  }
}

type AdSimulatorHook = (placement: AdPlacement, rewardLabel: string) => Promise<boolean>;

const TELEMETRY_KEY = 'xianxia_td_iaa_telemetry_v1';

const AD_UNIT_IDS: Record<'wechat' | 'douyin', Record<AdPlacement, string>> = {
  wechat: {
    ai_forge_spell: 'adunit-wx-ai-forge',
    reroll_upgrades: 'adunit-wx-reroll',
    take_all_upgrades: 'adunit-wx-take-all',
    counter_boss_loan: 'adunit-wx-counter-loan',
    tribulation_revive: 'adunit-wx-revive',
    speed_boost_2x: 'adunit-wx-speed2x',
    double_spirit_stones: 'adunit-wx-double-stones',
    patrol_fast_claim: 'adunit-wx-patrol-fast',
    stamina_refill: 'adunit-wx-stamina-refill',
    free_gacha_daily: 'adunit-wx-free-gacha',
    ad_milestone_bar: 'adunit-wx-ad-milestone',
  },
  douyin: {
    ai_forge_spell: 'adunit-tt-ai-forge',
    reroll_upgrades: 'adunit-tt-reroll',
    take_all_upgrades: 'adunit-tt-take-all',
    counter_boss_loan: 'adunit-tt-counter-loan',
    tribulation_revive: 'adunit-tt-revive',
    speed_boost_2x: 'adunit-tt-speed2x',
    double_spirit_stones: 'adunit-tt-double-stones',
    patrol_fast_claim: 'adunit-tt-patrol-fast',
    stamina_refill: 'adunit-tt-stamina-refill',
    free_gacha_daily: 'adunit-tt-free-gacha',
    ad_milestone_bar: 'adunit-tt-ad-milestone',
  },
};

function zeroPlacementMap(): Record<AdPlacement, number> {
  return {
    ai_forge_spell: 0,
    reroll_upgrades: 0,
    take_all_upgrades: 0,
    counter_boss_loan: 0,
    tribulation_revive: 0,
    speed_boost_2x: 0,
    double_spirit_stones: 0,
    patrol_fast_claim: 0,
    stamina_refill: 0,
    free_gacha_daily: 0,
    ad_milestone_bar: 0,
  };
}

export function getLocalDateKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseLaunchQuery(rawObj?: Record<string, unknown> | null): LaunchQuery {
  const raw: Record<string, string> = {};
  if (rawObj && typeof rawObj === 'object') {
    for (const [k, v] of Object.entries(rawObj)) {
      if (v !== undefined && v !== null) raw[k] = String(v);
    }
  }
  return {
    shareSpellCode: raw.shareSpellCode || raw.spellCode,
    inviterOpenId: raw.inviterOpenId || raw.inviter,
    roomId: raw.roomId,
    channel: raw.channel || raw.utm_source || (raw.gdt_vid ? 'tencent_ads' : undefined),
    gdtVid: raw.gdt_vid || raw.weixinadinfo,
    raw,
  };
}

function defaultTelemetry(): AdTelemetry {
  return {
    totalAdsWatched: 0,
    byPlacement: zeroPlacementMap(),
    dailyDateKey: getLocalDateKey(),
    dailyTotalAds: 0,
    dailyByPlacement: zeroPlacementMap(),
    assumedEcpmCny: getMonetizationConfig().assumedEcpmCny,
    estimatedRevenueCny: 0,
  };
}

class MiniGamePlatform {
  public readonly kind: PlatformKind;
  private adSimulator: AdSimulatorHook | null = null;
  private telemetry: AdTelemetry;
  private mainCanvasRef: unknown = null;
  private customAdUnits: Partial<Record<AdPlacement, string>> = {};
  private adInFlight = false;
  private readonly rewardedAdCache = new Map<
    string,
    ReturnType<NonNullable<MiniGameSdkLike['createRewardedVideoAd']>>
  >();
  private readonly adPlaybackListeners = new Set<(playing: boolean) => void>();

  constructor() {
    const env = globalThis as unknown as GlobalHostEnv;
    if (env.tt && (typeof env.tt.createRewardedVideoAd === 'function' || typeof env.tt.createCanvas === 'function')) {
      this.kind = 'douyin';
    } else if (env.wx && (typeof env.wx.createRewardedVideoAd === 'function' || typeof env.wx.createCanvas === 'function')) {
      this.kind = 'wechat';
    } else {
      this.kind = 'web';
    }
    this.telemetry = this.loadTelemetry();
  }

  /**
   * Registers the sole onscreen WeChat/Douyin canvas claimed at line 1 of wxAdapter.ts.
   * Prevents any earlier procedural texture call from accidentally hijacking the onscreen canvas.
   */
  public registerMainCanvas(canvas: unknown): void {
    this.mainCanvasRef = canvas;
  }

  public getMainCanvas<T = HTMLCanvasElement>(): T | null {
    return (this.mainCanvasRef as T | null) ?? null;
  }

  public configureAdUnitIds(overrides: Partial<Record<AdPlacement, string>>): void {
    this.customAdUnits = { ...this.customAdUnits, ...overrides };
  }

  private resolveAdUnitId(kind: 'wechat' | 'douyin', placement: AdPlacement): string {
    const globalOverrides = (
      globalThis as unknown as {
        __WANFA_AD_UNITS__?: Partial<Record<'wechat' | 'douyin', Partial<Record<AdPlacement, string>>>>;
      }
    ).__WANFA_AD_UNITS__;
    return (
      this.customAdUnits[placement] ||
      globalOverrides?.[kind]?.[placement] ||
      AD_UNIT_IDS[kind][placement]
    );
  }

  private getNativeSdk(): MiniGameSdkLike | null {
    const env = globalThis as unknown as GlobalHostEnv;
    if (this.kind === 'douyin') return env.tt ?? null;
    if (this.kind === 'wechat') return env.wx ?? null;
    return null;
  }

  public registerWebAdSimulator(hook: AdSimulatorHook): void {
    this.adSimulator = hook;
  }

  /** Subscribe to Rewarded Video Ad playback state so audio suspends cleanly during native ads (WeChat QA rule). */
  public onAdPlaybackStateChange(cb: (playing: boolean) => void): () => void {
    this.adPlaybackListeners.add(cb);
    return () => {
      this.adPlaybackListeners.delete(cb);
    };
  }

  private emitAdPlaybackState(playing: boolean): void {
    for (const cb of this.adPlaybackListeners) {
      try {
        cb(playing);
      } catch {
        // isolate listener error
      }
    }
  }

  private ensureDailyFresh(): void {
    const today = getLocalDateKey();
    if (this.telemetry.dailyDateKey !== today) {
      this.telemetry.dailyDateKey = today;
      this.telemetry.dailyTotalAds = 0;
      this.telemetry.dailyByPlacement = zeroPlacementMap();
      this.saveTelemetry();
    }
  }

  public getTelemetry(): AdTelemetry {
    this.ensureDailyFresh();
    return {
      ...this.telemetry,
      byPlacement: { ...this.telemetry.byPlacement },
      dailyByPlacement: { ...this.telemetry.dailyByPlacement },
    };
  }

  public getDailyAdCount(placement: AdPlacement): number {
    this.ensureDailyFresh();
    return this.telemetry.dailyByPlacement[placement] ?? 0;
  }

  public getTotalDailyAds(): number {
    this.ensureDailyFresh();
    return this.telemetry.dailyTotalAds;
  }

  public canShowAd(placement: AdPlacement): AdAllowanceResult {
    this.ensureDailyFresh();
    const watchedToday = this.telemetry.dailyByPlacement[placement] ?? 0;
    const dailyCap = getDailyCapForPlacement(placement);
    if (dailyCap !== null && watchedToday >= dailyCap) {
      return {
        allowed: false,
        reason: 'daily_cap_reached',
        watchedToday,
        dailyCap,
        remaining: 0,
      };
    }
    return {
      allowed: true,
      watchedToday,
      dailyCap,
      remaining: dailyCap === null ? null : Math.max(0, dailyCap - watchedToday),
    };
  }

  public resetTelemetry(): void {
    const isQaAllowed = Boolean(
      (typeof import.meta !== 'undefined' && (import.meta as { env?: { DEV?: boolean } }).env?.DEV) ||
      (globalThis as unknown as { __WANFA_QA_DEBUG__?: boolean }).__WANFA_QA_DEBUG__
    );
    if (!isQaAllowed) return;
    this.telemetry = defaultTelemetry();
    this.saveTelemetry();
  }

  private loadTelemetry(): AdTelemetry {
    const rawAny = this.getStorage<unknown>(TELEMETRY_KEY, {});
    const raw: Partial<AdTelemetry> =
      rawAny && typeof rawAny === 'object' && !Array.isArray(rawAny) ? (rawAny as Partial<AdTelemetry>) : {};
    const base = defaultTelemetry();
    const today = getLocalDateKey();
    const sameDay = raw.dailyDateKey === today;
    const nonNeg = (v: unknown, fb = 0): number =>
      typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fb;

    const byPlacement = zeroPlacementMap();
    const dailyByPlacement = zeroPlacementMap();
    const rawBy =
      raw.byPlacement && typeof raw.byPlacement === 'object' && !Array.isArray(raw.byPlacement)
        ? (raw.byPlacement as Record<string, unknown>)
        : null;
    const rawDailyBy =
      sameDay &&
      raw.dailyByPlacement &&
      typeof raw.dailyByPlacement === 'object' &&
      !Array.isArray(raw.dailyByPlacement)
        ? (raw.dailyByPlacement as Record<string, unknown>)
        : null;
    for (const p of AD_PLACEMENT_ORDER) {
      if (rawBy && Object.prototype.hasOwnProperty.call(rawBy, p)) {
        byPlacement[p] = nonNeg(rawBy[p], 0);
      }
      if (rawDailyBy && Object.prototype.hasOwnProperty.call(rawDailyBy, p)) {
        dailyByPlacement[p] = nonNeg(rawDailyBy[p], 0);
      }
    }

    const totalAdsWatched = nonNeg(raw.totalAdsWatched, 0);
    const assumedEcpmCny =
      typeof raw.assumedEcpmCny === 'number' && Number.isFinite(raw.assumedEcpmCny) && raw.assumedEcpmCny > 0
        ? raw.assumedEcpmCny
        : base.assumedEcpmCny;
    const merged: AdTelemetry = {
      totalAdsWatched,
      byPlacement,
      dailyDateKey: today,
      dailyTotalAds: sameDay ? nonNeg(raw.dailyTotalAds, 0) : 0,
      dailyByPlacement,
      assumedEcpmCny,
      estimatedRevenueCny: Number(((totalAdsWatched * assumedEcpmCny) / 1000).toFixed(4)),
    };
    return merged;
  }

  private saveTelemetry(): void {
    this.setStorage(TELEMETRY_KEY, this.telemetry);
  }

  private recordAdCompletion(placement: AdPlacement, bypassedByAdFree = false): void {
    this.ensureDailyFresh();
    this.telemetry.totalAdsWatched += 1;
    this.telemetry.byPlacement[placement] = (this.telemetry.byPlacement[placement] ?? 0) + 1;
    this.telemetry.dailyByPlacement[placement] = (this.telemetry.dailyByPlacement[placement] ?? 0) + 1;
    if (AD_PLACEMENT_SPECS[placement].countsTowardMilestone) {
      this.telemetry.dailyTotalAds += 1;
    }
    this.telemetry.estimatedRevenueCny = Number(
      ((this.telemetry.totalAdsWatched * this.telemetry.assumedEcpmCny) / 1000).toFixed(4)
    );
    this.saveTelemetry();

    analytics.track('ad_complete', {
      placement,
      is_ad_free_card: bypassedByAdFree,
      daily_count: this.telemetry.dailyTotalAds,
    });
  }

  public vibrate(strength: 'light' | 'medium' | 'heavy' = 'light'): void {
    try {
      const sdk = this.getNativeSdk();
      if (sdk && typeof sdk.vibrateShort === 'function') {
        sdk.vibrateShort({ type: strength });
        return;
      }
      const env = globalThis as unknown as GlobalHostEnv;
      if (env.navigator && typeof env.navigator.vibrate === 'function') {
        const ms = strength === 'heavy' ? 28 : strength === 'medium' ? 14 : 6;
        env.navigator.vibrate(ms);
      }
    } catch {
      // ignore unsupported devices
    }
  }

  public getStorage<T>(key: string, fallback: T): T {
    try {
      const sdk = this.getNativeSdk();
      if (sdk && typeof sdk.getStorageSync === 'function') {
        const val = sdk.getStorageSync(key);
        if (val !== undefined && val !== null && val !== '') {
          return typeof val === 'string' ? (JSON.parse(val) as T) : (val as T);
        }
        return fallback;
      }
      const env = globalThis as unknown as GlobalHostEnv;
      if (env.localStorage) {
        const raw = env.localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : fallback;
      }
    } catch {
      // fallback
    }
    return fallback;
  }

  public setStorage<T>(key: string, value: T): void {
    try {
      const serialized = JSON.stringify(value);
      const sdk = this.getNativeSdk();
      if (sdk && typeof sdk.setStorageSync === 'function') {
        sdk.setStorageSync(key, serialized);
        return;
      }
      const env = globalThis as unknown as GlobalHostEnv;
      if (env.localStorage) {
        env.localStorage.setItem(key, serialized);
      }
    } catch {
      // ignore
    }
  }

  public async showRewardedAd(placement: AdPlacement, rewardLabel: string): Promise<boolean> {
    if (this.adInFlight) {
      return false;
    }
    const allowance = this.canShowAd(placement);
    if (!allowance.allowed) {
      return false;
    }

    this.adInFlight = true;
    try {
      const adFree = isAdFreeCardActive();
      analytics.track('ad_click', { placement, is_ad_free_card: adFree });

      if (adFree) {
        this.recordAdCompletion(placement, true);
        return true;
      }

      if (this.kind === 'wechat' || this.kind === 'douyin') {
        const sdk = this.getNativeSdk();
        const adUnitId = this.resolveAdUnitId(this.kind, placement);
        const isPlaceholder = adUnitId.startsWith('adunit-wx-') || adUnitId.startsWith('adunit-tt-');
        if (isPlaceholder) {
          console.warn(
            `[WanfaAds] Placement "${placement}" still uses placeholder adUnitId "${adUnitId}". ` +
              `Call platform.configureAdUnitIds(...) or set globalThis.__WANFA_AD_UNITS__ before launch.`
          );
        }
        if (!sdk || typeof sdk.createRewardedVideoAd !== 'function') return false;
        this.emitAdPlaybackState(true);
        return await new Promise<boolean>((resolve) => {
          let settled = false;
          let timeoutId: ReturnType<typeof setTimeout> | null = null;
          let ad: ReturnType<NonNullable<MiniGameSdkLike['createRewardedVideoAd']>> | null = null;

          const finish = (completed: boolean) => {
            if (settled) return;
            settled = true;
            if (timeoutId !== null) {
              clearTimeout(timeoutId);
              timeoutId = null;
            }
            if (ad) {
              ad.offClose?.(onClose);
              ad.offError?.(onError);
            }
            this.emitAdPlaybackState(false);
            if (completed) this.recordAdCompletion(placement, false);
            resolve(completed);
          };

          let inInitialShow = true;
          const onClose = (res?: { isEnded?: boolean }) => {
            const completed = !res || Boolean(res.isEnded);
            finish(completed);
          };
          const onError = (err?: { errCode?: number; errMsg?: string }) => {
            analytics.track('ad_error', {
              placement,
              code: typeof err?.errCode === 'number' ? err.errCode : -1,
              stage: inInitialShow ? 'initial_show' : 'reload_show',
              is_placeholder_id: isPlaceholder,
            });
            // Do not preempt the cold-cache ad.load().then(() => ad.show()) fallback on initial show failure!
            if (inInitialShow) return;
            finish(false);
          };
          const armPostShowSafetyNet = () => {
            if (settled) return;
            if (timeoutId !== null) clearTimeout(timeoutId);
            // Video playback + interactive end-cards routinely exceed 45s on WeChat/Douyin -> 180s post-show guard
            timeoutId = setTimeout(() => finish(false), 180_000);
          };

          try {
            // Official WeChat/Douyin guideline: cache & reuse singleton RewardedVideoAd per adUnitId
            ad = this.rewardedAdCache.get(adUnitId) ?? null;
            if (!ad) {
              ad = sdk.createRewardedVideoAd!({ adUnitId });
              this.rewardedAdCache.set(adUnitId, ad);
            }
            ad.onClose(onClose);
            ad.onError(onError);
            timeoutId = setTimeout(() => finish(false), 15_000);
            ad.show()
              .then(() => {
                inInitialShow = false;
                armPostShowSafetyNet();
              })
              .catch(() => {
                if (!ad || settled) return;
                ad.load()
                  .then(() => {
                    if (!ad || settled) return;
                    return ad.show().then(() => {
                      inInitialShow = false;
                      armPostShowSafetyNet();
                    });
                  })
                  .catch((err?: { errCode?: number }) => {
                    inInitialShow = false;
                    analytics.track('ad_error', {
                      placement,
                      code: typeof err?.errCode === 'number' ? err.errCode : -2,
                      stage: 'load_fallback',
                      is_placeholder_id: isPlaceholder,
                    });
                    finish(false);
                  });
              });
          } catch {
            inInitialShow = false;
            finish(false);
          }
        });
      }

      if (this.adSimulator) {
        const completed = await this.adSimulator(placement, rewardLabel);
        if (completed) this.recordAdCompletion(placement, false);
        return completed;
      }

      this.recordAdCompletion(placement, false);
      return true;
    } finally {
      this.adInFlight = false;
    }
  }

  public openPrivacyContract(): Promise<boolean> {
    const sdk = this.getNativeSdk();
    if (!sdk || typeof sdk.openPrivacyContract !== 'function') {
      return Promise.resolve(false);
    }
    return new Promise<boolean>((resolve) => {
      try {
        sdk.openPrivacyContract!({
          success: () => resolve(true),
          fail: () => resolve(false),
        });
      } catch {
        resolve(false);
      }
    });
  }

  public async shareSpellScroll(payload: ShareSpellPayload): Promise<{ shared: boolean; text: string }> {
    const text = `⚔️ 我在《万法归宗》用悟道台自创了一招【${payload.rank}】神通《${payload.spellName}》！\n“${payload.verdict}”\n已修至【${payload.realm}】，狂斩 ${payload.kills} 只妖魔！点开玉简直接偷学我的自创神功！`;
    analytics.track('share_scroll_click', {
      share_type: 'spell',
      inviter_id: payload.inviterOpenId,
    });
    try {
      const sdk = this.getNativeSdk();
      if (sdk && typeof sdk.shareAppMessage === 'function') {
        const queryParts: string[] = [];
        if (payload.shareSpellCode) {
          queryParts.push(`shareSpellCode=${encodeURIComponent(payload.shareSpellCode)}`);
        }
        if (payload.inviterOpenId) {
          queryParts.push(`inviterOpenId=${encodeURIComponent(payload.inviterOpenId)}`);
        }
        const shareImg = payload.imageUrl || this.resolveMetaArtAssetUrl('share_scroll_bg_5x4.jpg');
        sdk.shareAppMessage({
          title: text,
          imageUrl: shareImg,
          ...(queryParts.length > 0 ? { query: queryParts.join('&') } : {}),
        });
        return { shared: true, text };
      }
      const env = globalThis as unknown as GlobalHostEnv;
      if (env.navigator && env.navigator.clipboard?.writeText) {
        await env.navigator.clipboard.writeText(text);
        return { shared: true, text };
      }
    } catch {
      // ignore
    }
    return { shared: false, text };
  }

  // ==================== MINI-GAME NATIVE RUNTIME HELPERS (DOC-03 §1.3) ====================

  public getLaunchQuery(): LaunchQuery {
    try {
      const sdk = this.getNativeSdk();
      if (sdk && typeof sdk.getLaunchOptionsSync === 'function') {
        const opts = sdk.getLaunchOptionsSync();
        return parseLaunchQuery(opts?.query ?? null);
      }
      const env = globalThis as unknown as GlobalHostEnv;
      if (env.location && env.location.search) {
        const params = new URLSearchParams(env.location.search);
        const raw: Record<string, string> = {};
        params.forEach((v, k) => {
          raw[k] = v;
        });
        return parseLaunchQuery(raw);
      }
    } catch {
      // fallback empty query
    }
    return parseLaunchQuery(null);
  }

  public onLifecycle(cbs: LifecycleCallbacks): () => void {
    const sdk = this.getNativeSdk();
    if (sdk && (typeof sdk.onShow === 'function' || typeof sdk.onHide === 'function')) {
      const handleShow = (res?: { query?: Record<string, unknown> }) => {
        cbs.onShow?.(parseLaunchQuery(res?.query ?? null));
      };
      const handleHide = () => {
        cbs.onHide?.();
      };
      sdk.onShow?.(handleShow);
      sdk.onHide?.(handleHide);
      return () => {
        sdk.offShow?.(handleShow);
        sdk.offHide?.(handleHide);
      };
    }

    const env = globalThis as unknown as GlobalHostEnv;
    if (env.document && typeof env.document.addEventListener === 'function') {
      const onVis = () => {
        if (env.document?.visibilityState === 'hidden') {
          cbs.onHide?.();
        } else {
          cbs.onShow?.(this.getLaunchQuery());
        }
      };
      env.document.addEventListener('visibilitychange', onVis);
      return () => {
        env.document?.removeEventListener('visibilitychange', onVis);
      };
    }

    return () => {};
  }

  public onMemoryWarning(cb: (level: number) => void): () => void {
    const sdk = this.getNativeSdk();
    if (sdk && typeof sdk.onMemoryWarning === 'function') {
      const handler = (res?: { level?: number }) => {
        const level = typeof res?.level === 'number' ? res.level : 10;
        try {
          sdk.triggerGC?.();
        } catch {
          // ignore
        }
        cb(level);
      };
      sdk.onMemoryWarning(handler);
      return () => {
        sdk.offMemoryWarning?.(handler);
      };
    }
    return () => {};
  }

  public setKeepScreenOn(keepScreenOn: boolean): void {
    try {
      const sdk = this.getNativeSdk();
      if (sdk && typeof sdk.setKeepScreenOn === 'function') {
        sdk.setKeepScreenOn({ keepScreenOn });
      }
    } catch {
      // ignore on web
    }
  }

  public createOffscreenCanvas(width: number, height: number): OffscreenCanvasLike | null {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    try {
      const sdk = this.getNativeSdk();
      if (sdk && typeof sdk.createCanvas === 'function') {
        // Guard against stealing the sole onscreen canvas on WeChat/Douyin if called before wxAdapter boots
        if (!this.mainCanvasRef) {
          this.mainCanvasRef = sdk.createCanvas();
        }
        const c = sdk.createCanvas();
        c.width = w;
        c.height = h;
        return c;
      }
      const env = globalThis as unknown as GlobalHostEnv;
      if (env.document && typeof env.document.createElement === 'function') {
        const c = env.document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
      }
      if (typeof env.OffscreenCanvas === 'function') {
        return new env.OffscreenCanvas(w, h);
      }
    } catch {
      // ignore
    }
    return null;
  }

  public getViewportMetrics(): ViewportMetrics {
    try {
      const sdk = this.getNativeSdk();
      if (sdk) {
        const info = sdk.getWindowInfo?.() ?? sdk.getSystemInfoSync?.();
        const width = info?.windowWidth || 390;
        const height = info?.windowHeight || 844;
        const pixelRatio = info?.pixelRatio || 2;
        const safeTop = info?.safeArea?.top ?? 44;
        const safeBottom = info?.safeArea?.bottom ? Math.max(0, height - info.safeArea.bottom) : 24;
        let menuButtonRight = width - 12;
        let menuButtonBottom = safeTop + 36;
        try {
          const rect = sdk.getMenuButtonBoundingClientRect?.();
          // Guard against Android WeChat cold-start zeroed rect ({left:0, top:0, width:0, bottom:0})
          if (rect && rect.width > 0 && rect.left > 100 && rect.bottom > 0) {
            menuButtonRight = rect.left - 8;
            menuButtonBottom = rect.bottom + 6;
          }
        } catch {
          // ignore
        }
        return { width, height, pixelRatio, safeTop, safeBottom, menuButtonRight, menuButtonBottom };
      }
      const win = globalThis as unknown as { innerWidth?: number; innerHeight?: number; devicePixelRatio?: number };
      const width = win.innerWidth || 1280;
      const height = win.innerHeight || 720;
      return {
        width,
        height,
        pixelRatio: win.devicePixelRatio || 1,
        safeTop: height > width ? 20 : 8,
        safeBottom: height > width ? 18 : 8,
        menuButtonRight: width - 12,
        menuButtonBottom: height > width ? 54 : 36,
      };
    } catch {
      return {
        width: 390,
        height: 844,
        pixelRatio: 1,
        safeTop: 24,
        safeBottom: 20,
        menuButtonRight: 300,
        menuButtonBottom: 60,
      };
    }
  }

  public createInnerAudioContext(): InnerAudioContextLike | null {
    try {
      const sdk = this.getNativeSdk();
      if (sdk && typeof sdk.createInnerAudioContext === 'function') {
        return sdk.createInnerAudioContext();
      }
    } catch {
      // ignore
    }
    return null;
  }

  public readLocalBinaryFile(filePath: string): Promise<ArrayBuffer | null> {
    const sdk = this.getNativeSdk();
    const fsm = sdk?.getFileSystemManager?.();
    if (!fsm) return Promise.resolve(null);
    const normalized = filePath.replace(/^\.\//, '');
    return new Promise<ArrayBuffer | null>((resolve) => {
      try {
        fsm.readFile({
          filePath: normalized,
          success: (res) => {
            if (res.data instanceof ArrayBuffer) {
              resolve(res.data);
            } else {
              resolve(null);
            }
          },
          fail: () => resolve(null),
        });
      } catch {
        resolve(null);
      }
    });
  }

  public navigateToDouyinSidebar(): Promise<boolean> {
    const sdk = this.getNativeSdk();
    if (this.kind !== 'douyin' || !sdk || typeof sdk.navigateToScene !== 'function') {
      return Promise.resolve(false);
    }
    return new Promise<boolean>((resolve) => {
      try {
        sdk.navigateToScene!({
          scene: 'sidebar',
          success: () => resolve(true),
          fail: () => resolve(false),
        });
      } catch {
        resolve(false);
      }
    });
  }

  private readonly subpackagePromises = new Map<string, Promise<boolean>>();

  /**
   * Loads a WeChat/Douyin subpackage on demand (immediately resolves true on Web).
   */
  public loadSubpackage(name: string): Promise<boolean> {
    const existing = this.subpackagePromises.get(name);
    if (existing) return existing;
    const sdk = this.getNativeSdk();
    if (!sdk || typeof sdk.loadSubpackage !== 'function') {
      const resolved = Promise.resolve(true);
      this.subpackagePromises.set(name, resolved);
      return resolved;
    }
    const p = new Promise<boolean>((resolve) => {
      try {
        sdk.loadSubpackage!({
          name,
          success: () => resolve(true),
          fail: () => {
            this.subpackagePromises.delete(name);
            resolve(false);
          },
        });
      } catch {
        this.subpackagePromises.delete(name);
        resolve(false);
      }
    });
    this.subpackagePromises.set(name, p);
    return p;
  }

  public onWindowResize(cb: () => void): () => void {
    const sdk = this.getNativeSdk();
    if (sdk && typeof sdk.onWindowResize === 'function') {
      const listener = () => cb();
      sdk.onWindowResize(listener);
      return () => {
        sdk.offWindowResize?.(listener);
      };
    }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', cb);
      return () => window.removeEventListener('resize', cb);
    }
    return () => {};
  }

  /**
   * Resolves VFX PBR texture URL across Web (`./assets/vfx/...`) and Mini-Game (`subpackages/vfx_pbr/...`).
   */
  public resolveVfxAssetUrl(fileName: string): string {
    if (this.kind !== 'web') {
      return `subpackages/vfx_pbr/${fileName}`;
    }
    return `./assets/vfx/${fileName}`;
  }

  /**
   * Resolves Meta Art & Ch.6-30 Boss sprite URL across Web (`./assets/sprites/...`) and Mini-Game (`subpackages/meta_art/...`).
   */
  public resolveMetaArtAssetUrl(fileName: string): string {
    if (this.kind !== 'web') {
      return `subpackages/meta_art/${fileName}`;
    }
    return `./assets/sprites/${fileName}`;
  }

  public createAudioContext(): AudioContext | null {
    try {
      const sdk = this.getNativeSdk();
      if (sdk && typeof sdk.createWebAudioContext === 'function') {
        const ctx = sdk.createWebAudioContext();
        sdk.onAudioInterruptionEnd?.(() => {
          if (ctx.state === 'suspended') {
            void Promise.resolve(ctx.resume()).catch(() => {});
          }
        });
        return ctx;
      }
      const env = globalThis as unknown as GlobalHostEnv;
      const Ctx = env.AudioContext || env.webkitAudioContext;
      if (!Ctx) return null;
      return new Ctx();
    } catch {
      return null;
    }
  }
}

export const platform = new MiniGamePlatform();
