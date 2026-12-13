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
  event: K;
  params: BiEventMap[K];
}

export interface BiSummarySnapshot {
  sessionId: string;
  totalTracked: number;
  bufferedCount: number;
  countsByEvent: Partial<Record<BiEventName, number>>;
  recent: BiEventRecord[];
}

interface MiniGameAnalyticsGlobal {
  wx?: { reportEvent?: (eventId: string, data: Record<string, string | number>) => void };
  tt?: { reportAnalytics?: (eventId: string, data: Record<string, string | number>) => void };
  __XIANXIA_BI__?: BiAnalyticsTracker;
}

const MAX_RING_BUFFER = 100;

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
  private readonly buffer: BiEventRecord[] = [];
  private readonly counts: Partial<Record<BiEventName, number>> = {};
  private seq = 0;

  constructor() {
    this.sessionId = `s_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e5).toString(36)}`;
    const g = globalThis as unknown as MiniGameAnalyticsGlobal;
    g.__XIANXIA_BI__ = this;
  }

  public track<K extends BiEventName>(event: K, params: BiEventMap[K]): BiEventRecord<K> {
    this.seq += 1;
    const record: BiEventRecord<K> = {
      seq: this.seq,
      ts: Date.now(),
      sessionId: this.sessionId,
      event,
      params: { ...params },
    };

    if (this.buffer.length >= MAX_RING_BUFFER) {
      this.buffer.shift();
    }
    this.buffer.push(record);
    this.counts[event] = (this.counts[event] ?? 0) + 1;

    this.forwardToNativeSdk(event, params as unknown as Record<string, unknown>);
    return record;
  }

  private forwardToNativeSdk(event: BiEventName, params: Record<string, unknown>): void {
    try {
      const g = globalThis as unknown as MiniGameAnalyticsGlobal;
      const flat = flattenForMiniGame(params);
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
      totalTracked: this.seq,
      bufferedCount: this.buffer.length,
      countsByEvent: { ...this.counts },
      recent: this.getRecentEvents(recentLimit),
    };
  }

  public clear(): void {
    this.buffer.length = 0;
    for (const key of Object.keys(this.counts) as BiEventName[]) {
      delete this.counts[key];
    }
    this.seq = 0;
  }
}

export const analytics = new BiAnalyticsTracker();
