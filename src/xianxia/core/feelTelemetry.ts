import { analytics } from '../../platform/analytics';
import { platform } from '../../platform/minigame';
import { GameEventBus } from './eventBus';
import type { RunMode } from './types';

const FEEL_HISTORY_STORAGE_KEY = 'wanfa_feel_history_v1';
const MAX_FEEL_HISTORY = 20;
const KILL_WINDOW_SLOTS = 30; // 30 × 0.1s = 3.0s sliding window

export type FeelMetricStatus = 'green' | 'warn' | 'red' | 'idle';

export interface RunFeelDigest {
  runId: string;
  stageId: string;
  runMode: RunMode;
  startedAt: number;
  durationSec: number;
  result: 'in_progress' | 'win' | 'lose' | 'quit';
  waveReached: number;
  // TTFD (Time to First Dopamine)
  timeToFirstLvlUpSec: number | null;
  ttfdReactionSec: number | null;
  firstReactionId: string | null;
  ttfdPerfectDashSec: number | null;
  perfectDashCount: number;
  ttfdBranchSec: number | null;
  branchPickId: string | null;
  ttfdFusionSec: number | null;
  fusionIds: string[];
  // Peak Dopamine & Combat Pacing
  peakKills3s: number;
  peakKillsWave: number;
  peakFpsDuringBurst: number;
  ultCastCount: number;
  ultPayoffKills: number;
  maxCausalCombo: number;
  highestCausalTier: number;
  maxCausalHops: number;
  coalescedMaxStack: number;
  bossSpawnedCount: number;
  bossKilledCount: number;
  bossShieldBreakSec: number | null;
  bossKillSec: number | null;
  bossCounterDmgPct: number;
  phase2TensionSec: number;
  // Exploration & Curiosity
  encountersSpawned: number;
  encountersEngaged: number;
  encountersCompleted: number;
  forkChoicesMade: number;
  forkMysteryPicked: number;
  newDiscoveries: number;
  bossSecretCounters: number;
  secretMantrasFound: number;
  aiForgeCount: number;
  aiManualForgeCount: number;
  jackpotUpgrades: number;
  // Addiction & Emotional Funnel
  nearDeathComebacks: number;
  bossHpPctOnDefeat: number | null;
  nearMissTriggered: boolean;
  revivedInRun: boolean;
  retryLatencySec: number | null;
  upgradedMetaInBetween: boolean;
  midRunQuit: boolean;
}

export interface FeelSessionStats {
  runsInSession: number;
  sessionStartAt: number;
  sessionMinutes: number;
  uniqueStagesTried: number;
  totalDiscoveries: number;
  totalNearDeathComebacks: number;
  totalSecretMantras: number;
  totalBossSecrets: number;
  lastRetryLatencySec: number | null;
}

export interface FeelMetricCard {
  id: string;
  group: '触达节奏' | '割草峰值' | '好奇探索' | '成瘾闭环';
  name: string;
  valueText: string;
  targetText: string;
  status: FeelMetricStatus;
}

export interface FeelDiagnosticItem {
  severity: 'good' | 'warn' | 'alert';
  title: string;
  suggestion: string;
}

export interface FeelHealthReport {
  score: number;
  grade: '甲上' | '甲等' | '乙等' | '待调';
  metrics: FeelMetricCard[];
  diagnostics: FeelDiagnosticItem[];
  digest: RunFeelDigest;
  session: FeelSessionStats;
  historyCount: number;
}

interface FeelGlobalHost {
  __XIANXIA_FEEL__?: FeelTelemetryTracker;
}

function createEmptyDigest(
  runId: string,
  stageId: string,
  runMode: RunMode,
  retryLatencySec: number | null,
  upgradedMetaInBetween: boolean,
  nowMs: number
): RunFeelDigest {
  return {
    runId,
    stageId,
    runMode,
    startedAt: nowMs,
    durationSec: 0,
    result: 'in_progress',
    waveReached: 1,
    timeToFirstLvlUpSec: null,
    ttfdReactionSec: null,
    firstReactionId: null,
    ttfdPerfectDashSec: null,
    perfectDashCount: 0,
    ttfdBranchSec: null,
    branchPickId: null,
    ttfdFusionSec: null,
    fusionIds: [],
    peakKills3s: 0,
    peakKillsWave: 1,
    peakFpsDuringBurst: 60,
    ultCastCount: 0,
    ultPayoffKills: 0,
    maxCausalCombo: 0,
    highestCausalTier: 0,
    maxCausalHops: 1,
    coalescedMaxStack: 1,
    bossSpawnedCount: 0,
    bossKilledCount: 0,
    bossShieldBreakSec: null,
    bossKillSec: null,
    bossCounterDmgPct: 0,
    phase2TensionSec: 0,
    encountersSpawned: 0,
    encountersEngaged: 0,
    encountersCompleted: 0,
    forkChoicesMade: 0,
    forkMysteryPicked: 0,
    newDiscoveries: 0,
    bossSecretCounters: 0,
    secretMantrasFound: 0,
    aiForgeCount: 0,
    aiManualForgeCount: 0,
    jackpotUpgrades: 0,
    nearDeathComebacks: 0,
    bossHpPctOnDefeat: null,
    nearMissTriggered: false,
    revivedInRun: false,
    retryLatencySec,
    upgradedMetaInBetween,
    midRunQuit: false,
  };
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/**
 * DOC-06 §6 Zero-GC Peak-Feel, Exploration & Addiction Telemetry Tracker.
 * Subscribes to GameEventBus + accepts direct milestone hooks from engine/ui,
 * maintaining a 30-slot Uint16Array 3s kill-burst window with 0 allocations per frame.
 */
export class FeelTelemetryTracker {
  private readonly killBuckets = new Uint16Array(KILL_WINDOW_SLOTS);
  private bucketCursor = 0;
  private bucketAccum = 0;
  private rollingKills3s = 0;

  private elapsedSec = 0;
  private currentWave = 1;
  private lastSampledFps = 60;
  private bossSpawnElapsed: number | null = null;
  private bossCounterDmg = 0;
  private bossTotalDmg = 0;
  private inNearDeathState = false;

  private readonly sessionStartAt = Date.now();
  private runsInSession = 0;
  private readonly stagesTried = new Set<string>();
  private readonly foundSecretMantrasThisRun = new Set<string>();
  private lastRunEndedAt: number | null = null;
  private lastRetryLatencySec: number | null = null;
  private upgradedMetaSinceLastRun = false;

  private runSeq = 0;
  private emittedStageEndRunId: string | null = null;
  private current: RunFeelDigest;
  private history: RunFeelDigest[] = [];

  constructor() {
    this.history = this.loadHistory();
    this.current = createEmptyDigest('run_idle', 'stage_1', 'stage', null, false, this.sessionStartAt);
    const g = globalThis as unknown as FeelGlobalHost;
    g.__XIANXIA_FEEL__ = this;
  }

  private loadHistory(): RunFeelDigest[] {
    const saved = platform.getStorage<unknown>(FEEL_HISTORY_STORAGE_KEY, []);
    if (!Array.isArray(saved)) return [];
    const validModes = new Set<RunMode>(['stage', 'mine', 'tower', 'boss_trial', 'weekly_trial']);
    const clean: RunFeelDigest[] = [];
    for (const raw of saved.slice(0, MAX_FEEL_HISTORY)) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
      const r = raw as Partial<RunFeelDigest>;
      if (typeof r.runId !== 'string' || typeof r.stageId !== 'string') continue;
      const mode: RunMode = typeof r.runMode === 'string' && validModes.has(r.runMode as RunMode) ? (r.runMode as RunMode) : 'stage';
      const base = createEmptyDigest(r.runId, r.stageId, mode, null, false, typeof r.startedAt === 'number' && Number.isFinite(r.startedAt) ? r.startedAt : Date.now());
      clean.push({
        ...base,
        ...r,
        runMode: mode,
        durationSec: typeof r.durationSec === 'number' && Number.isFinite(r.durationSec) ? r.durationSec : 0,
        waveReached: typeof r.waveReached === 'number' && Number.isFinite(r.waveReached) ? r.waveReached : 1,
        fusionIds: Array.isArray(r.fusionIds) ? r.fusionIds.filter((f): f is string => typeof f === 'string') : [],
      });
    }
    return clean;
  }

  private saveHistory(): void {
    platform.setStorage(FEEL_HISTORY_STORAGE_KEY, this.history.slice(0, MAX_FEEL_HISTORY));
  }

  /** Attach cleanly to Xianxia3DEngine.bus (returns unsubscribe callback) */
  public attachToBus(bus: GameEventBus): () => void {
    const unsubs: Array<() => void> = [
      bus.on('enemy:killed', () => {
        this.onKill();
      }),
      bus.on('reaction:triggered', (ev) => {
        this.recordReaction(ev.reactionId);
      }),
      bus.on('causal:triggered', (ev) => {
        this.recordCausalBurst(ev.combo, this.inferTierFromCombo(ev.combo));
      }),
      bus.on('boss:spawned', () => {
        this.bossSpawnElapsed = this.elapsedSec;
        this.bossCounterDmg = 0;
        this.bossTotalDmg = 0;
        this.current.bossSpawnedCount += 1;
      }),
      bus.on('boss:shield_broken', () => {
        if (this.bossSpawnElapsed !== null && this.current.bossShieldBreakSec === null) {
          this.current.bossShieldBreakSec = round1(Math.max(0.1, this.elapsedSec - this.bossSpawnElapsed));
        }
      }),
      bus.on('boss:killed', () => {
        this.current.bossKilledCount += 1;
        if (this.bossSpawnElapsed !== null) {
          const dtBoss = round1(Math.max(0.1, this.elapsedSec - this.bossSpawnElapsed));
          this.current.bossKillSec =
            this.current.bossKillSec === null ? dtBoss : round1((this.current.bossKillSec + dtBoss) * 0.5);
          this.bossSpawnElapsed = null;
        }
      }),
      bus.on('realm:breakthrough', (ev) => {
        if (ev.level >= 2 && this.current.timeToFirstLvlUpSec === null) {
          this.current.timeToFirstLvlUpSec = round1(this.elapsedSec);
        }
      }),
    ];

    return () => {
      for (let i = 0; i < unsubs.length; i++) {
        unsubs[i]();
      }
    };
  }

  private inferTierFromCombo(combo: number): number {
    if (combo >= 50) return 4;
    if (combo >= 30) return 3;
    if (combo >= 15) return 2;
    if (combo >= 5) return 1;
    return 0;
  }

  /** Start tracking a new battle run; computes retry_latency_sec automatically */
  public startRun(stageId: string, runMode: RunMode = 'stage', nowMs = Date.now()): void {
    this.killBuckets.fill(0);
    this.bucketCursor = 0;
    this.bucketAccum = 0;
    this.rollingKills3s = 0;
    this.elapsedSec = 0;
    this.currentWave = 1;
    this.bossSpawnElapsed = null;
    this.bossCounterDmg = 0;
    this.bossTotalDmg = 0;
    this.inNearDeathState = false;
    this.foundSecretMantrasThisRun.clear();

    const retryLatencySec =
      this.lastRunEndedAt !== null ? round1(Math.max(0, (nowMs - this.lastRunEndedAt) / 1000)) : null;
    if (retryLatencySec !== null) {
      this.lastRetryLatencySec = retryLatencySec;
    }

    this.runsInSession += 1;
    this.stagesTried.add(stageId);
    this.runSeq += 1;

    this.current = createEmptyDigest(
      `run_${nowMs.toString(36)}_${this.runSeq}`,
      stageId,
      runMode,
      retryLatencySec,
      this.upgradedMetaSinceLastRun,
      nowMs
    );
    this.upgradedMetaSinceLastRun = false;
  }

  /** Re-opens active telemetry sampling when player continues into Endless waves after Victory */
  public resumeEndless(): void {
    if (this.current.result === 'win') {
      this.current.result = 'in_progress';
    }
  }
  public step(dt: number, currentWave = this.currentWave, currentFps = 60): void {
    if (this.current.result !== 'in_progress') return;
    const safeDt = dt > 0 && dt < 0.5 ? dt : 0;
    this.elapsedSec += safeDt;
    this.current.durationSec = round1(this.elapsedSec);
    this.currentWave = currentWave;
    if (currentWave > this.current.waveReached) {
      this.current.waveReached = currentWave;
    }
    if (currentFps > 0 && Number.isFinite(currentFps)) {
      this.lastSampledFps = currentFps;
    }

    this.bucketAccum += safeDt;
    while (this.bucketAccum >= 0.1) {
      this.bucketAccum -= 0.1;
      this.bucketCursor = (this.bucketCursor + 1) % KILL_WINDOW_SLOTS;
      this.rollingKills3s -= this.killBuckets[this.bucketCursor];
      if (this.rollingKills3s < 0) this.rollingKills3s = 0;
      this.killBuckets[this.bucketCursor] = 0;
    }
  }

  /** Zero-GC hot-path kill counter */
  public onKill(): void {
    this.killBuckets[this.bucketCursor] += 1;
    this.rollingKills3s += 1;
    if (this.rollingKills3s > this.current.peakKills3s) {
      this.current.peakKills3s = this.rollingKills3s;
      this.current.peakKillsWave = this.currentWave;
      this.current.peakFpsDuringBurst = Math.round(this.lastSampledFps);
    }
  }

  /** Zero-GC Boss Phase 2 tension accumulator */
  public recordPhase2Tension(dt: number): void {
    if (dt > 0 && dt < 0.5) {
      this.current.phase2TensionSec = round1(this.current.phase2TensionSec + dt);
    }
  }

  /** Zero-GC counter-damage share tracker for Boss shield pacing */
  public recordBossDamageSource(isCounterOrReaction: boolean, dmg: number): void {
    if (dmg <= 0) return;
    this.bossTotalDmg += dmg;
    if (isCounterOrReaction) this.bossCounterDmg += dmg;
    if (this.bossTotalDmg > 0) {
      this.current.bossCounterDmgPct = Math.round((this.bossCounterDmg / this.bossTotalDmg) * 100);
    }
  }

  /** Zero-GC near-death comeback detector (Gate drops < 25% then stabilizes/recovers >= 40%) */
  public sampleGateHealth(gateHpRatio: number): void {
    if (gateHpRatio > 0 && gateHpRatio <= 0.25) {
      this.inNearDeathState = true;
    } else if (this.inNearDeathState && gateHpRatio >= 0.4) {
      this.inNearDeathState = false;
      this.current.nearDeathComebacks += 1;
    }
  }

  public recordNearDeathComeback(): void {
    this.inNearDeathState = false;
    this.current.nearDeathComebacks += 1;
  }

  public recordReaction(reactionId: string): void {
    if (this.current.ttfdReactionSec === null) {
      this.current.ttfdReactionSec = round1(this.elapsedSec);
      this.current.firstReactionId = reactionId;
    }
  }

  public recordPerfectDash(_source: 'boss' | 'minion' = 'boss'): void {
    this.current.perfectDashCount += 1;
    if (this.current.ttfdPerfectDashSec === null) {
      this.current.ttfdPerfectDashSec = round1(this.elapsedSec);
    }
  }

  public recordBranchPick(_slotKey: string, branchId: string): void {
    if (this.current.ttfdBranchSec === null) {
      this.current.ttfdBranchSec = round1(this.elapsedSec);
      this.current.branchPickId = branchId;
    }
  }

  public recordFusionAwake(fusionId: string): void {
    if (!this.current.fusionIds.includes(fusionId)) {
      this.current.fusionIds.push(fusionId);
    }
    if (this.current.ttfdFusionSec === null) {
      this.current.ttfdFusionSec = round1(this.elapsedSec);
    }
  }

  public recordCausalBurst(combo: number, tier: number, hops = 1, coalescedStack = 1): void {
    if (combo > this.current.maxCausalCombo) this.current.maxCausalCombo = combo;
    if (tier > this.current.highestCausalTier) this.current.highestCausalTier = tier;
    if (hops > this.current.maxCausalHops) this.current.maxCausalHops = hops;
    if (coalescedStack > this.current.coalescedMaxStack) this.current.coalescedMaxStack = coalescedStack;
  }

  public recordUltPayoff(killsDuringUlt: number): void {
    this.current.ultCastCount += 1;
    this.current.ultPayoffKills += Math.max(0, Math.floor(killsDuringUlt));
  }

  public recordEncounter(_kind: string, phase: 'spawn' | 'engage' | 'complete'): void {
    if (phase === 'spawn') this.current.encountersSpawned += 1;
    else if (phase === 'engage') this.current.encountersEngaged += 1;
    else if (phase === 'complete') this.current.encountersCompleted += 1;
  }

  public recordForkChoice(isMystery = false): void {
    this.current.forkChoicesMade += 1;
    if (isMystery) this.current.forkMysteryPicked += 1;
  }

  public recordCodexDiscovery(
    category: 'causal' | 'fusion' | 'secret_mantra' | 'boss_secret' | 'branch' | 'spell',
    itemId: string
  ): void {
    if (category === 'secret_mantra') {
      if (this.foundSecretMantrasThisRun.has(itemId)) return;
      this.foundSecretMantrasThisRun.add(itemId);
      this.current.secretMantrasFound += 1;
      this.current.newDiscoveries += 1;
      return;
    }
    this.current.newDiscoveries += 1;
    if (category === 'boss_secret') this.current.bossSecretCounters += 1;
  }

  public recordBossSecretCounter(_bossId: string, secretId: string): void {
    this.recordCodexDiscovery('boss_secret', secretId);
  }

  public recordSecretMantraFound(secretId: string): void {
    this.recordCodexDiscovery('secret_mantra', secretId);
  }

  public recordAiForge(isManualInput: boolean, _hitSecretMantra = false): void {
    this.current.aiForgeCount += 1;
    if (isManualInput) this.current.aiManualForgeCount += 1;
  }

  public recordJackpotUpgrade(): void {
    this.current.jackpotUpgrades += 1;
  }

  public recordRevive(): void {
    this.current.revivedInRun = true;
    this.current.nearDeathComebacks += 1;
    // Resume active feel sampling after tribulation revive!
    this.current.result = 'in_progress';
  }

  public recordMetaUpgradeBetweenRuns(): void {
    this.upgradedMetaSinceLastRun = true;
  }

  public recordMidRunQuit(wave: number, p99Ms: number): void {
    this.current.midRunQuit = true;
    this.finishRun('quit', { wave, p99Ms });
  }

  /** Settles current run, persists to history ring buffer, and bridges key summary to analytics */
  public finishRun(
    result: 'win' | 'lose' | 'quit',
    opts?: {
      wave?: number;
      bossHpPctLeft?: number | null;
      avgFps?: number;
      p99Ms?: number;
      kills?: number;
      maxCausalCombo?: number;
      stageIdOverride?: string;
    }
  ): RunFeelDigest {
    const nowMs = Date.now();
    this.current.result = result;
    this.current.durationSec = round1(this.elapsedSec);
    if (opts?.stageIdOverride) {
      this.current.stageId = opts.stageIdOverride;
    }
    if (opts?.wave && opts.wave > this.current.waveReached) {
      this.current.waveReached = opts.wave;
    }
    if (opts?.maxCausalCombo && opts.maxCausalCombo > this.current.maxCausalCombo) {
      this.current.maxCausalCombo = opts.maxCausalCombo;
    }
    if (opts?.bossHpPctLeft !== undefined && opts.bossHpPctLeft !== null) {
      this.current.bossHpPctOnDefeat = round1(Math.max(0, Math.min(100, opts.bossHpPctLeft)));
      if (result === 'lose' && this.current.bossHpPctOnDefeat <= 20) {
        this.current.nearMissTriggered = true;
      }
    }
    if (result === 'win' && this.inNearDeathState) {
      this.current.nearDeathComebacks += 1;
      this.inNearDeathState = false;
    }
    if (result === 'quit') {
      this.current.midRunQuit = true;
    }

    this.lastRunEndedAt = nowMs;

    const snapshot: RunFeelDigest = {
      ...this.current,
      fusionIds: [...this.current.fusionIds],
    };

    // Upsert into history (avoid duplicate finish calls for same runId)
    const idx = this.history.findIndex((h) => h.runId === snapshot.runId);
    if (idx >= 0) this.history[idx] = snapshot;
    else this.history.unshift(snapshot);
    if (this.history.length > MAX_FEEL_HISTORY) {
      this.history.length = MAX_FEEL_HISTORY;
    }
    this.saveHistory();

    // Single-source BI stage_end emission (never emit twice for the same runId even after revive)
    if (this.emittedStageEndRunId !== snapshot.runId) {
      this.emittedStageEndRunId = snapshot.runId;
      analytics.track('stage_end', {
        stage_id: snapshot.stageId,
        wave: snapshot.waveReached,
        result,
        duration_sec: Math.max(1, Math.round(snapshot.durationSec)),
        max_causal_combo: snapshot.maxCausalCombo,
        avg_fps: opts?.avgFps !== undefined ? Math.round(opts.avgFps) : snapshot.peakFpsDuringBurst,
        p99_ms: opts?.p99Ms ? round1(opts.p99Ms) : undefined,
        kills: opts?.kills,
        build_snapshot: `peak3s:${snapshot.peakKills3s}|tier:${snapshot.highestCausalTier}|fusions:${snapshot.fusionIds.length}`,
      });
    }

    return snapshot;
  }

  public getCurrentDigest(): RunFeelDigest {
    return {
      ...this.current,
      fusionIds: [...this.current.fusionIds],
    };
  }

  public getHistory(): RunFeelDigest[] {
    return this.history.map((h) => ({ ...h, fusionIds: [...h.fusionIds] }));
  }

  public getSessionStats(nowMs = Date.now()): FeelSessionStats {
    let totalDiscoveries = this.current.newDiscoveries;
    let totalNearDeathComebacks = this.current.nearDeathComebacks;
    let totalSecretMantras = this.current.secretMantrasFound;
    let totalBossSecrets = this.current.bossSecretCounters;
    for (let i = 0; i < this.history.length; i++) {
      const h = this.history[i];
      if (h.runId === this.current.runId) continue;
      totalDiscoveries += h.newDiscoveries;
      totalNearDeathComebacks += h.nearDeathComebacks;
      totalSecretMantras += h.secretMantrasFound;
      totalBossSecrets += h.bossSecretCounters;
    }

    return {
      runsInSession: Math.max(this.runsInSession, this.history.length > 0 ? 1 : 0),
      sessionStartAt: this.sessionStartAt,
      sessionMinutes: round1(Math.max(0.1, (nowMs - this.sessionStartAt) / 60000)),
      uniqueStagesTried: this.stagesTried.size,
      totalDiscoveries,
      totalNearDeathComebacks,
      totalSecretMantras,
      totalBossSecrets,
      lastRetryLatencySec: this.lastRetryLatencySec,
    };
  }

  /**
   * Computes a 0–100 Feel & Addiction Health Score across all 18 DOC-06 metrics
   * with concrete Chinese diagnostic suggestions.
   */
  public computeFeelHealthScore(): FeelHealthReport {
    const d = this.current.durationSec > 0 || this.history.length === 0 ? this.current : this.history[0];
    const session = this.getSessionStats();

    const evalLowerBetter = (val: number | null, greenMax: number, warnMax: number): FeelMetricStatus => {
      if (val === null) return 'idle';
      if (val <= greenMax) return 'green';
      if (val <= warnMax) return 'warn';
      return 'red';
    };

    const evalHigherBetter = (val: number, greenMin: number, warnMin: number, active: boolean): FeelMetricStatus => {
      if (!active && val === 0) return 'idle';
      if (val >= greenMin) return 'green';
      if (val >= warnMin) return 'warn';
      return 'red';
    };

    const encounterRate =
      d.encountersSpawned > 0 ? Math.round((d.encountersCompleted / d.encountersSpawned) * 100) : null;
    const bossPacingStatus: FeelMetricStatus =
      d.bossKillSec === null ? 'idle' : d.bossKillSec >= 10 && d.bossKillSec <= 20 ? 'green' : d.bossKillSec < 6 || d.bossKillSec > 30 ? 'red' : 'warn';

    const hasRunData = d.durationSec > 3;

    const metrics: FeelMetricCard[] = [
      // 1. 触达节奏 (5)
      {
        id: 'time_to_first_lvlup',
        group: '触达节奏',
        name: '首升破封时长',
        valueText: d.timeToFirstLvlUpSec !== null ? `${d.timeToFirstLvlUpSec} 秒` : '待采集',
        targetText: '绿线 ≤ 18 秒',
        status: evalLowerBetter(d.timeToFirstLvlUpSec, 18, 28),
      },
      {
        id: 'feel_first_reaction',
        group: '触达节奏',
        name: '首次元素反应',
        valueText: d.ttfdReactionSec !== null ? `${d.ttfdReactionSec} 秒` : '待采集',
        targetText: '绿线 ≤ 40 秒',
        status: evalLowerBetter(d.ttfdReactionSec, 40, 70),
      },
      {
        id: 'feel_first_perfect_dash',
        group: '触达节奏',
        name: '极限身法反斩',
        valueText: d.perfectDashCount > 0 ? `${d.perfectDashCount} 次（${d.ttfdPerfectDashSec ?? 0} 秒）` : '暂未触发',
        targetText: '首局 ≥ 1 次',
        status: evalHigherBetter(d.perfectDashCount, 1, 1, hasRunData),
      },
      {
        id: 'feel_branch_pick',
        group: '触达节奏',
        name: '三阶分道择脉',
        valueText: d.ttfdBranchSec !== null ? `${d.ttfdBranchSec} 秒` : '待达三阶',
        targetText: '绿线 ≤ 135 秒',
        status: evalLowerBetter(d.ttfdBranchSec, 135, 180),
      },
      {
        id: 'feel_fusion_awake',
        group: '触达节奏',
        name: '合道超武觉醒',
        valueText: d.fusionIds.length > 0 ? `${d.fusionIds.length} 门（${d.ttfdFusionSec ?? 0} 秒）` : '待觉醒',
        targetText: '绿线 120–210 秒',
        status: d.ttfdFusionSec === null ? 'idle' : d.ttfdFusionSec <= 210 ? 'green' : 'warn',
      },
      // 2. 割草峰值 (5)
      {
        id: 'feel_kill_burst_peak',
        group: '割草峰值',
        name: '三秒斩妖峰值',
        valueText: `${d.peakKills3s} 只（第 ${d.peakKillsWave} 波）`,
        targetText: '绿线 ≥ 35 只',
        status: evalHigherBetter(d.peakKills3s, 35, 18, hasRunData),
      },
      {
        id: 'feel_causal_peak',
        group: '割草峰值',
        name: '因果连击巅峰',
        valueText: `×${d.maxCausalCombo}（${d.highestCausalTier} 档 / ${d.maxCausalHops} 跳）`,
        targetText: '绿线 ≥ ×15',
        status: evalHigherBetter(d.maxCausalCombo, 15, 8, hasRunData),
      },
      {
        id: 'ult_payoff_kills',
        group: '割草峰值',
        name: '太极剑心收割',
        valueText: `${d.ultPayoffKills} 斩 / ${d.ultCastCount} 施放`,
        targetText: '单次 ≥ 12 斩',
        status: d.ultCastCount === 0 ? 'idle' : d.ultPayoffKills / d.ultCastCount >= 12 ? 'green' : 'warn',
      },
      {
        id: 'feel_boss_pacing',
        group: '割草峰值',
        name: '大妖破盾博弈',
        valueText: d.bossKillSec !== null ? `${d.bossKillSec} 秒（克制 ${d.bossCounterDmgPct}%）` : '待战大妖',
        targetText: '绿线 10–20 秒',
        status: bossPacingStatus,
      },
      {
        id: 'phase2_tension_sec',
        group: '割草峰值',
        name: '二阶段高压张力',
        valueText: d.phase2TensionSec > 0 ? `${d.phase2TensionSec} 秒` : '待入二阶',
        targetText: '绿线 6–18 秒',
        status: d.phase2TensionSec === 0 ? 'idle' : d.phase2TensionSec >= 6 && d.phase2TensionSec <= 18 ? 'green' : 'warn',
      },
      // 3. 好奇探索 (4)
      {
        id: 'explore_encounter_funnel',
        group: '好奇探索',
        name: '奇遇交互完成率',
        valueText: encounterRate !== null ? `${encounterRate}%（${d.encountersCompleted}/${d.encountersSpawned}）` : '待刷新',
        targetText: '绿线 ≥ 65%',
        status: encounterRate === null ? 'idle' : encounterRate >= 65 ? 'green' : encounterRate >= 40 ? 'warn' : 'red',
      },
      {
        id: 'explore_route_fork',
        group: '好奇探索',
        name: '秘境岔路抉择',
        valueText: d.forkChoicesMade > 0 ? `${d.forkChoicesMade} 次（险奇 ${d.forkMysteryPicked}）` : '待至岔路',
        targetText: '单局 ≥ 1 次',
        status: evalHigherBetter(d.forkChoicesMade, 1, 1, d.waveReached >= 3),
      },
      {
        id: 'explore_codex_first',
        group: '好奇探索',
        name: '新奇图鉴发现',
        valueText: `本局 ${d.newDiscoveries} · 累计 ${session.totalDiscoveries}`,
        targetText: '前三局 ≥ 3 项',
        status: evalHigherBetter(session.totalDiscoveries, 3, 1, hasRunData),
      },
      {
        id: 'secret_mantra_and_boss',
        group: '好奇探索',
        name: '彩蛋真言与破局',
        valueText: `真言 ${session.totalSecretMantras} · 破局 ${session.totalBossSecrets}`,
        targetText: '探索彩蛋惊喜',
        status: session.totalSecretMantras + session.totalBossSecrets > 0 ? 'green' : 'idle',
      },
      // 4. 成瘾闭环 (4)
      {
        id: 'jackpot_upgrade',
        group: '成瘾闭环',
        name: '天胡暴击惊喜',
        valueText: `${d.jackpotUpgrades} 次`,
        targetText: '可变比率正反馈',
        status: d.jackpotUpgrades > 0 ? 'green' : 'idle',
      },
      {
        id: 'near_death_comeback',
        group: '成瘾闭环',
        name: '绝境翻盘时刻',
        valueText: `${session.totalNearDeathComebacks} 次`,
        targetText: '高压后反杀爽感',
        status: session.totalNearDeathComebacks > 0 ? 'green' : 'idle',
      },
      {
        id: 'addict_retry_latency',
        group: '成瘾闭环',
        name: '再来一局重开延迟',
        valueText: session.lastRetryLatencySec !== null ? `${session.lastRetryLatencySec} 秒` : '首局进行中',
        targetText: '绿线 ≤ 12 秒',
        status: evalLowerBetter(session.lastRetryLatencySec, 12, 45),
      },
      {
        id: 'addict_session_depth',
        group: '成瘾闭环',
        name: '单次会话局深',
        valueText: `${session.runsInSession} 局 · ${session.sessionMinutes} 分钟`,
        targetText: '目标 ≥ 2.5 局',
        status: evalHigherBetter(session.runsInSession, 3, 2, session.runsInSession > 0),
      },
    ];

    // Compute composite 0–100 score across active + baseline metrics
    let weightedSum = 0;
    let activeWeight = 0;
    for (let i = 0; i < metrics.length; i++) {
      const m = metrics[i];
      if (m.status === 'idle') continue;
      activeWeight += 1;
      weightedSum += m.status === 'green' ? 100 : m.status === 'warn' ? 72 : 40;
    }

    const score = activeWeight > 0 ? Math.round(weightedSum / activeWeight) : 85;
    const grade: FeelHealthReport['grade'] =
      score >= 88 ? '甲上' : score >= 75 ? '甲等' : score >= 60 ? '乙等' : '待调';

    const diagnostics: FeelDiagnosticItem[] = [];
    if (d.ttfdReactionSec !== null && d.ttfdReactionSec > 60) {
      diagnostics.push({
        severity: 'alert',
        title: '首次元素反应偏晚',
        suggestion: '建议提前解封第二系灵根技能或扩大初始冰火灵脉场半径，使玩家在四十秒内撞出首次元素爆破。',
      });
    }
    if (hasRunData && d.peakKills3s < 18 && d.waveReached >= 3) {
      diagnostics.push({
        severity: 'warn',
        title: '中段割草泄洪峰值偏平',
        suggestion: '可适度提高第四波低韧性妖潮密度，配合太极剑心与合道超武拉高三秒清屏峰值。',
      });
    }
    if (encounterRate !== null && encounterRate < 45) {
      diagnostics.push({
        severity: 'warn',
        title: '战场奇遇主动交互率偏低',
        suggestion: '建议强化奇遇地面光柱指引与自动走位寻宝权重，让玩家更快感受到走位收益。',
      });
    }
    if (session.lastRetryLatencySec !== null && session.lastRetryLatencySec > 35) {
      diagnostics.push({
        severity: 'warn',
        title: '跨局重开间隔偏长',
        suggestion: '建议在战败结算强化本命法宝一键强化与「立刻复仇」直达按钮，把重开链路压至十二秒内。',
      });
    }
    if (d.midRunQuit) {
      diagnostics.push({
        severity: 'alert',
        title: '检测到局中主动退出',
        suggestion: '请对照当时尾帧耗时与特效稳帧档位，排查是否存在高压掉帧或前期刮痧挫败。',
      });
    }
    if (diagnostics.length === 0) {
      diagnostics.push({
        severity: 'good',
        title: activeWeight > 0 ? '心流与多巴胺节拍运行健康' : '爽点探针已就绪，静候实机采样',
        suggestion:
          activeWeight > 0
            ? '当前破封速度、因果连击与割草峰值均处于健康区间，可继续推进高阶秘境探索与彩蛋收集。'
            : '进入任意主线秘境或试炼副本后，系统将实时自动采集十八项爽点指标并给出调优诊断。',
      });
    }

    return {
      score,
      grade,
      metrics,
      diagnostics,
      digest: this.getCurrentDigest(),
      session,
      historyCount: this.history.length,
    };
  }

  public clearHistory(): void {
    this.history = [];
    this.saveHistory();
  }
}

export const feelTelemetry = new FeelTelemetryTracker();
