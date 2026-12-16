import type { AdPlacement } from './monetizationConfig';

/**
 * Strongly-typed BI funnel event schema (DOC-03 §5.1).
 * Pure TS / zero DOM: bridges wx.reportEvent / tt.reportAnalytics when present
 * and retains a 100-entry ring buffer for in-app QA telemetry inspection.
 */
export interface BiEventMap {
  // 1. 启动漏斗 (4)
  app_launch: {
    duration_ms?: number;
    device_tier: string;
    channel: string;
    share_inviter?: string;
    platform: 'wechat' | 'douyin' | 'web';
  };
  res_load_start: {
    channel?: string;
    device_tier?: string;
  };
  res_load_done: {
    duration_ms: number;
    device_tier?: string;
    channel?: string;
  };
  first_frame_rendered: {
    duration_ms: number;
    device_tier: string;
    channel?: string;
  };
  subpackage_load: {
    name: string;
    ok: boolean;
    duration_ms: number;
  };
  webgl_unsupported: {
    platform: 'wechat' | 'douyin' | 'web';
  };
  session_heartbeat: {
    milestone_sec: number;
    active_sec: number;
    day_offset: number;
    platform: 'wechat' | 'douyin' | 'web';
  };

  // 2. 新手引导 (2)
  tutorial_step: {
    step_id: string | number;
    elapsed_sec: number;
  };
  prologue_complete: {
    step_id?: string | number;
    elapsed_sec: number;
  };

  // 3. 局内战斗 (8)
  stage_start: {
    stage_id: string;
    stamina_cost?: number;
    auto_pilot?: boolean;
  };
  wave_reach: {
    stage_id: string;
    wave: number;
    duration_sec: number;
    avg_fps?: number;
  };
  wave_combat_summary: {
    stage_id: string;
    wave: number;
    duration_sec: number;
    killed: number;
    avg_hp: number;
    avg_lifespan_sec: number;
    avg_ttk_sec: number;
    avg_htk: number;
    one_shot_pct: number;
    overkill_pct: number;
    avg_death_x: number;
    realized_dps: number;
    elite_ttk_sec?: number;
    gate_hits: number;
    player_level: number;
    status: 'squishy' | 'healthy' | 'spongy' | 'idle';
  };
  level_up_pick: {
    stage_id: string;
    wave: number;
    level: number;
    upgrade_id: string;
    is_take_all?: boolean;
  };
  branch_evolve_pick: {
    stage_id: string;
    wave: number;
    slot_key: string;
    branch_id: string;
  };
  ultimate_cast: {
    stage_id: string;
    wave: number;
    enemy_count?: number;
  };
  boss_spawn: {
    stage_id: string;
    wave: number;
    boss_id: string;
  };
  boss_kill: {
    stage_id: string;
    wave: number;
    boss_id: string;
    duration_sec?: number;
  };
  stage_end: {
    stage_id: string;
    wave: number;
    result: 'win' | 'lose' | 'quit';
    duration_sec: number;
    build_snapshot?: string;
    max_causal_combo: number;
    avg_fps?: number;
    p99_ms?: number;
    kills?: number;
  };

  // 4. AI 创法 (4)
  ai_forge_open: {
    source: 'hud' | 'lobby' | 'boss_counter' | 'codex';
    free_left: number;
  };
  ai_forge_submit: {
    input_type: 'preset' | 'free' | 'dice';
    mantra_len: number;
    sec_check_pass: boolean;
  };
  ai_forge_result: {
    input_type: 'preset' | 'free' | 'dice';
    cache_layer: 'L1' | 'L2' | 'L3';
    sec_check_pass: boolean;
    spell_rank: string;
    latency_ms: number;
  };
  ai_forge_equip: {
    spell_id: string;
    spell_rank: string;
    action?: 'equip' | 'replace' | 'devour' | 'soul_core';
  };

  // 5. 局外养成 (5)
  meta_upgrade: {
    system: 'sect_talent' | 'artifact' | 'dungeon' | 'codex_star' | 'seven_day' | 'ad_milestone';
    item_id: string;
    cost_currency: number;
    power_before?: number;
    power_after?: number;
  };
  rune_merge: {
    system?: 'rune';
    item_id: string;
    from_tier: string;
    to_tier: string;
    cost_currency: number;
    power_before?: number;
    power_after?: number;
  };
  rune_reforge: {
    system?: 'rune';
    item_id: string;
    cost_currency: number;
    power_before?: number;
    power_after?: number;
  };
  patrol_claim: {
    system?: 'patrol';
    item_id: 'normal' | 'fast_free' | 'fast_ad';
    cost_currency: number;
    stones_gained: number;
    hours_claimed: number;
  };
  gacha_pull: {
    system: 'rune_chest' | 'spirit_beast';
    item_id: string;
    cost_currency: number;
    result_tier?: string;
  };

  // 6. 变现核心 (5)
  ad_trigger_show: {
    placement: AdPlacement;
    stage_id?: string;
    is_ad_free_card?: boolean;
  };
  ad_click: {
    placement: AdPlacement;
    stage_id?: string;
    is_ad_free_card?: boolean;
  };
  ad_complete: {
    placement: AdPlacement;
    stage_id?: string;
    is_ad_free_card: boolean;
    daily_count?: number;
  };
  ad_error: {
    placement: AdPlacement;
    code?: number;
    stage?: string;
    is_placeholder_id?: boolean;
  };
  iap_click: {
    sku_id: string;
    price_cny: number;
    stage_id?: string;
  };
  iap_success: {
    sku_id: string;
    price_cny: number;
    stage_id?: string;
  };

  // 7. 社交裂变 (4)
  share_scroll_click: {
    share_type: 'spell' | 'coop' | 'score';
    inviter_id?: string;
    is_new_user?: boolean;
  };
  share_scroll_accept: {
    share_type: 'spell' | 'coop' | 'score';
    inviter_id?: string;
    is_new_user?: boolean;
  };
  coop_start: {
    share_type?: 'coop';
    inviter_id?: string;
    is_new_user?: boolean;
    stage_id?: string;
  };
  coop_end: {
    share_type?: 'coop';
    inviter_id?: string;
    result?: 'win' | 'lose';
    duration_sec?: number;
  };
}

export type BiEventName = keyof BiEventMap;

export interface BiEventRecord<K extends BiEventName = BiEventName> {
  seq: number;
  ts: number;
  sessionId: string;
  playerId: string;
  dayOffset: number;
  event: K;
  params: BiEventMap[K];
}

export interface BiSummarySnapshot {
  sessionId: string;
  playerId: string;
  firstSeenDate: string;
  dayOffset: number;
  activeSec: number;
  remoteEndpoint: string | null;
  pendingRemoteCount: number;
  totalTracked: number;
  bufferedCount: number;
  countsByEvent: Partial<Record<BiEventName, number>>;
  recent: BiEventRecord[];
}

export interface FunnelAuditSnapshot {
  playerId: string;
  sessionId: string;
  firstSeenDate: string;
  dayOffset: number;
  activeSec: number;
  launchCount: number;
  firstFrameMs: number | null;
  subpackagesLoaded: Record<string, { ok: boolean; durationMs: number }>;
  reachedMilestonesSec: number[];
  stagesStarted: number;
  stagesEnded: number;
  adClicks: number;
  adCompletes: number;
  adErrors: number;
}

interface MiniGameAnalyticsGlobal {
  wx?: {
    reportEvent?: (eventId: string, data: Record<string, string | number>) => void;
    getStorageSync?: (key: string) => unknown;
    setStorageSync?: (key: string, value: string) => void;
    request?: (opts: { url: string; method?: string; data?: unknown; header?: Record<string, string> }) => void;
  };
  tt?: {
    reportAnalytics?: (eventId: string, data: Record<string, string | number>) => void;
    getStorageSync?: (key: string) => unknown;
    setStorageSync?: (key: string, value: string) => void;
    request?: (opts: { url: string; method?: string; data?: unknown; header?: Record<string, string> }) => void;
  };
  localStorage?: Storage;
  location?: Location;
  navigator?: Navigator;
  document?: Document;
  fetch?: typeof fetch;
  __XIANXIA_BI__?: BiAnalyticsTracker;
  __WANFA_TELEMETRY_URL__?: string;
}

const MAX_RING_BUFFER = 100;
const MAX_REMOTE_QUEUE = 60;
const PLAYER_ID_KEY = 'wanfa_anon_pid_v1';
const FIRST_SEEN_KEY = 'wanfa_first_seen_v1';
const HEARTBEAT_MILESTONES_SEC = [60, 180, 300, 600] as const;

function readAnonStorage(key: string): string | null {
  try {
    const g = globalThis as unknown as MiniGameAnalyticsGlobal;
    const sdk = g.tt ?? g.wx;
    if (sdk && typeof sdk.getStorageSync === 'function') {
      const val = sdk.getStorageSync(key);
      return typeof val === 'string' && val.length > 0 ? val : null;
    }
    if (g.localStorage) {
      return g.localStorage.getItem(key);
    }
  } catch {
    // ignore storage restriction
  }
  return null;
}

function writeAnonStorage(key: string, value: string): void {
  try {
    const g = globalThis as unknown as MiniGameAnalyticsGlobal;
    const sdk = g.tt ?? g.wx;
    if (sdk && typeof sdk.setStorageSync === 'function') {
      sdk.setStorageSync(key, value);
      return;
    }
    if (g.localStorage) {
      g.localStorage.setItem(key, value);
    }
  } catch {
    // ignore storage restriction
  }
}

function getTodayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function computeDayOffset(firstSeenIso: string, todayIso: string): number {
  const t0 = Date.parse(`${firstSeenIso}T00:00:00Z`);
  const t1 = Date.parse(`${todayIso}T00:00:00Z`);
  if (!Number.isFinite(t0) || !Number.isFinite(t1)) return 0;
  return Math.max(0, Math.floor((t1 - t0) / 86_400_000));
}

function resolveDefaultTelemetryEndpoint(): string | null {
  try {
    const g = globalThis as unknown as MiniGameAnalyticsGlobal;
    if (typeof g.__WANFA_TELEMETRY_URL__ === 'string' && g.__WANFA_TELEMETRY_URL__.startsWith('https://')) {
      return g.__WANFA_TELEMETRY_URL__;
    }
    const envUrl = (typeof import.meta !== 'undefined'
      ? (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_TELEMETRY_ENDPOINT
      : undefined);
    if (typeof envUrl === 'string' && envUrl.startsWith('https://')) {
      return envUrl;
    }
    if (g.location?.search) {
      const qs = new URLSearchParams(g.location.search).get('telemetry');
      if (qs && (qs.startsWith('https://') || qs.startsWith('http://localhost'))) {
        return qs;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function flattenForMiniGame(params: Record<string, unknown>): Record<string, string | number> {
  const flat: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'boolean') {
      flat[k] = v ? 1 : 0;
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      flat[k] = v;
    } else if (typeof v === 'string') {
      flat[k] = v.slice(0, 128);
    } else {
      flat[k] = String(v).slice(0, 128);
    }
  }
  return flat;
}

export class BiAnalyticsTracker {
  public readonly sessionId: string;
  public readonly playerId: string;
  public readonly firstSeenDate: string;
  public readonly dayOffset: number;
  private readonly buffer: BiEventRecord[] = [];
  private readonly remoteQueue: BiEventRecord[] = [];
  private readonly counts: Partial<Record<BiEventName, number>> = {};
  private readonly subpackagesLoaded: Record<string, { ok: boolean; durationMs: number }> = {};
  private readonly reachedMilestones = new Set<number>();
  private seq = 0;
  private firstFrameMs: number | null = null;
  private remoteEndpoint: string | null = null;
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private heartbeatPlatform: 'wechat' | 'douyin' | 'web' = 'web';
  private heartbeatPaused = false;
  private activeSec = 0;
  private pageUnloadHooked = false;

  constructor() {
    this.sessionId = `s_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e5).toString(36)}`;
    const existingPid = readAnonStorage(PLAYER_ID_KEY);
    if (existingPid) {
      this.playerId = existingPid;
    } else {
      this.playerId = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      writeAnonStorage(PLAYER_ID_KEY, this.playerId);
    }

    const today = getTodayIsoDate();
    const storedFirst = readAnonStorage(FIRST_SEEN_KEY);
    if (storedFirst && /^\d{4}-\d{2}-\d{2}$/.test(storedFirst)) {
      this.firstSeenDate = storedFirst;
    } else {
      this.firstSeenDate = today;
      writeAnonStorage(FIRST_SEEN_KEY, today);
    }
    this.dayOffset = computeDayOffset(this.firstSeenDate, today);

    const g = globalThis as unknown as MiniGameAnalyticsGlobal;
    g.__XIANXIA_BI__ = this;
    this.remoteEndpoint = resolveDefaultTelemetryEndpoint();
    if (this.remoteEndpoint) {
      this.ensureRemoteFlushLoop();
    }
  }

  /**
   * Optional zero-cost remote funnel endpoint (e.g. Cloudflare Worker URL).
   * Leaving it null ensures 0 outbound network requests in offline/WeChat-sandbox runs.
   */
  public configureRemoteEndpoint(url: string | null): void {
    this.remoteEndpoint = url && url.trim().length > 0 ? url.trim() : null;
    if (this.remoteEndpoint) {
      this.ensureRemoteFlushLoop();
    }
  }

  /** Starts active survival milestone tracking (1m / 3m / 5m / 10m) for stranger playtests. */
  public startHeartbeat(platformKind: 'wechat' | 'douyin' | 'web'): void {
    this.heartbeatPlatform = platformKind;
    this.heartbeatPaused = false;
    if (this.heartbeatTimer !== null) return;
    this.heartbeatTimer = setInterval(() => {
      if (this.heartbeatPaused) return;
      this.activeSec += 5;
      for (const milestone of HEARTBEAT_MILESTONES_SEC) {
        if (this.activeSec >= milestone && !this.reachedMilestones.has(milestone)) {
          this.reachedMilestones.add(milestone);
          this.track('session_heartbeat', {
            milestone_sec: milestone,
            active_sec: this.activeSec,
            day_offset: this.dayOffset,
            platform: this.heartbeatPlatform,
          });
        }
      }
    }, 5_000);
  }

  public pauseHeartbeat(): void {
    this.heartbeatPaused = true;
    this.flushRemote(true);
  }

  public resumeHeartbeat(): void {
    this.heartbeatPaused = false;
  }

  public track<K extends BiEventName>(event: K, params: BiEventMap[K]): BiEventRecord<K> {
    this.seq += 1;
    const record: BiEventRecord<K> = {
      seq: this.seq,
      ts: Date.now(),
      sessionId: this.sessionId,
      playerId: this.playerId,
      dayOffset: this.dayOffset,
      event,
      params: { ...params },
    };

    if (event === 'first_frame_rendered') {
      const ms = (params as BiEventMap['first_frame_rendered']).duration_ms;
      if (Number.isFinite(ms)) this.firstFrameMs = ms;
    } else if (event === 'subpackage_load') {
      const sub = params as BiEventMap['subpackage_load'];
      this.subpackagesLoaded[sub.name] = { ok: sub.ok, durationMs: sub.duration_ms };
    }

    if (this.buffer.length >= MAX_RING_BUFFER) {
      this.buffer.shift();
    }
    this.buffer.push(record);
    this.counts[event] = (this.counts[event] ?? 0) + 1;

    this.forwardToNativeSdk(event, params as unknown as Record<string, unknown>);
    this.enqueueRemote(record);
    return record;
  }

  private ensureRemoteFlushLoop(): void {
    if (this.flushTimer === null) {
      this.flushTimer = setInterval(() => {
        this.flushRemote(false);
      }, 8_000);
    }
    if (!this.pageUnloadHooked) {
      this.pageUnloadHooked = true;
      const g = globalThis as unknown as MiniGameAnalyticsGlobal;
      if (g.document && typeof g.document.addEventListener === 'function') {
        g.document.addEventListener('visibilitychange', () => {
          if (g.document?.visibilityState === 'hidden') {
            this.flushRemote(true);
          }
        });
      }
    }
  }

  private enqueueRemote(record: BiEventRecord): void {
    if (!this.remoteEndpoint) return;
    if (this.remoteQueue.length >= MAX_REMOTE_QUEUE) {
      this.remoteQueue.shift();
    }
    this.remoteQueue.push(record);
    // Immediately flush high-signal milestones so early exits aren't lost
    if (
      record.event === 'app_launch' ||
      record.event === 'first_frame_rendered' ||
      record.event === 'ad_complete' ||
      record.event === 'stage_end' ||
      record.event === 'session_heartbeat' ||
      this.remoteQueue.length >= 10
    ) {
      this.flushRemote(false);
    }
  }

  public flushRemote(useBeacon = false): void {
    if (!this.remoteEndpoint || this.remoteQueue.length === 0) return;
    const batch = this.remoteQueue.splice(0, this.remoteQueue.length);
    const payload = JSON.stringify({
      app: 'wanfa_guizong',
      playerId: this.playerId,
      sessionId: this.sessionId,
      firstSeenDate: this.firstSeenDate,
      dayOffset: this.dayOffset,
      events: batch,
    });
    try {
      const g = globalThis as unknown as MiniGameAnalyticsGlobal;
      const sdk = g.tt ?? g.wx;
      if (sdk && typeof sdk.request === 'function') {
        sdk.request({
          url: this.remoteEndpoint,
          method: 'POST',
          data: payload,
          header: { 'content-type': 'application/json' },
        });
        return;
      }
      if (useBeacon && g.navigator && typeof g.navigator.sendBeacon === 'function') {
        const blob = new Blob([payload], { type: 'text/plain;charset=UTF-8' });
        if (g.navigator.sendBeacon(this.remoteEndpoint, blob)) {
          return;
        }
      }
      if (typeof g.fetch === 'function') {
        void g
          .fetch(this.remoteEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
            body: payload,
            keepalive: true,
            mode: 'cors',
          })
          .catch(() => {});
      }
    } catch {
      // Never allow telemetry network failure to affect gameplay
    }
  }

  private forwardToNativeSdk(event: BiEventName, params: Record<string, unknown>): void {
    try {
      const g = globalThis as unknown as MiniGameAnalyticsGlobal;
      const flat = flattenForMiniGame({ ...params, day_offset: this.dayOffset });
      if (g.wx && typeof g.wx.reportEvent === 'function') {
        g.wx.reportEvent(event, flat);
        return;
      }
      if (g.tt && typeof g.tt.reportAnalytics === 'function') {
        g.tt.reportAnalytics(event, flat);
      }
    } catch {
      // Never allow telemetry failure to disrupt gameplay
    }
  }

  public getRecentEvents(limit = MAX_RING_BUFFER): BiEventRecord[] {
    const n = Math.max(0, Math.min(MAX_RING_BUFFER, Math.floor(limit)));
    return this.buffer.slice(-n).reverse();
  }

  public getEventCounts(): Partial<Record<BiEventName, number>> {
    return { ...this.counts };
  }

  public getSummary(recentLimit = 30): BiSummarySnapshot {
    return {
      sessionId: this.sessionId,
      playerId: this.playerId,
      firstSeenDate: this.firstSeenDate,
      dayOffset: this.dayOffset,
      activeSec: this.activeSec,
      remoteEndpoint: this.remoteEndpoint,
      pendingRemoteCount: this.remoteQueue.length,
      totalTracked: this.seq,
      bufferedCount: this.buffer.length,
      countsByEvent: { ...this.counts },
      recent: this.getRecentEvents(recentLimit),
    };
  }

  public exportFunnelSnapshot(): FunnelAuditSnapshot {
    return {
      playerId: this.playerId,
      sessionId: this.sessionId,
      firstSeenDate: this.firstSeenDate,
      dayOffset: this.dayOffset,
      activeSec: this.activeSec,
      launchCount: this.counts.app_launch ?? 0,
      firstFrameMs: this.firstFrameMs,
      subpackagesLoaded: { ...this.subpackagesLoaded },
      reachedMilestonesSec: Array.from(this.reachedMilestones).sort((a, b) => a - b),
      stagesStarted: this.counts.stage_start ?? 0,
      stagesEnded: this.counts.stage_end ?? 0,
      adClicks: this.counts.ad_click ?? 0,
      adCompletes: this.counts.ad_complete ?? 0,
      adErrors: this.counts.ad_error ?? 0,
    };
  }

  public clear(): void {
    this.buffer.length = 0;
    this.remoteQueue.length = 0;
    for (const key of Object.keys(this.counts) as BiEventName[]) {
      delete this.counts[key];
    }
    this.seq = 0;
  }
}

export const analytics = new BiAnalyticsTracker();
