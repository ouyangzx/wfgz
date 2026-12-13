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

interface MiniGameSdkLike {
  createRewardedVideoAd?: (opts: { adUnitId: string }) => {
    onClose: (cb: (res?: { isEnded?: boolean }) => void) => void;
    offClose?: (cb: (res?: { isEnded?: boolean }) => void) => void;
    onError: (cb: () => void) => void;
    offError?: (cb: () => void) => void;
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
  createWebAudioContext?: () => AudioContext;
  onAudioInterruptionEnd?: (cb: () => void) => void;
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

  constructor() {
    const env = globalThis as unknown as GlobalHostEnv;
    if (env.tt && typeof env.tt.createRewardedVideoAd === 'function') {
      this.kind = 'douyin';
    } else if (env.wx && typeof env.wx.createRewardedVideoAd === 'function') {
      this.kind = 'wechat';
    } else {
      this.kind = 'web';
    }
    this.telemetry = this.loadTelemetry();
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
    this.telemetry = defaultTelemetry();
    this.saveTelemetry();
  }

  private loadTelemetry(): AdTelemetry {
    const raw = this.getStorage<Partial<AdTelemetry>>(TELEMETRY_KEY, {});
    const base = defaultTelemetry();
    const today = getLocalDateKey();
    const sameDay = raw.dailyDateKey === today;

    const merged: AdTelemetry = {
      ...base,
      ...raw,
      byPlacement: {
        ...base.byPlacement,
        ...(raw.byPlacement ?? {}),
      },
      dailyDateKey: today,
      dailyTotalAds: sameDay && typeof raw.dailyTotalAds === 'number' ? Math.max(0, Math.floor(raw.dailyTotalAds)) : 0,
      dailyByPlacement: sameDay
        ? { ...zeroPlacementMap(), ...(raw.dailyByPlacement ?? {}) }
        : zeroPlacementMap(),
    };
    merged.estimatedRevenueCny = Number(
      ((merged.totalAdsWatched * merged.assumedEcpmCny) / 1000).toFixed(4)
    );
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
    const allowance = this.canShowAd(placement);
    if (!allowance.allowed) {
      return false;
    }

    const adFree = isAdFreeCardActive();
    analytics.track('ad_click', { placement, is_ad_free_card: adFree });

    if (adFree) {
      this.recordAdCompletion(placement, true);
      return true;
    }

    if (this.kind === 'wechat' || this.kind === 'douyin') {
      const sdk = this.getNativeSdk();
      const adUnitId = AD_UNIT_IDS[this.kind][placement];
      if (!sdk || typeof sdk.createRewardedVideoAd !== 'function') return false;
      return new Promise<boolean>((resolve) => {
        try {
          const ad = sdk.createRewardedVideoAd!({ adUnitId });
          const onClose = (res?: { isEnded?: boolean }) => {
            ad.offClose?.(onClose);
            ad.offError?.(onError);
            const completed = !res || Boolean(res.isEnded);
            if (completed) this.recordAdCompletion(placement, false);
            resolve(completed);
          };
          const onError = () => {
            ad.offClose?.(onClose);
            ad.offError?.(onError);
            resolve(false);
          };
          ad.onClose(onClose);
          ad.onError(onError);
          ad.show().catch(() => {
            ad.load()
              .then(() => ad.show())
              .catch(() => resolve(false));
          });
        } catch {
          resolve(false);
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
        sdk.shareAppMessage({
          title: text,
          ...(payload.imageUrl ? { imageUrl: payload.imageUrl } : {}),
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

  public createAudioContext(): AudioContext | null {
    try {
      const sdk = this.getNativeSdk();
      if (sdk && typeof sdk.createWebAudioContext === 'function') {
        const ctx = sdk.createWebAudioContext();
        sdk.onAudioInterruptionEnd?.(() => {
          if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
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
