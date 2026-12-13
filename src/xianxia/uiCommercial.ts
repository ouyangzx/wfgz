import { analytics, BiEventName } from '../platform/analytics';
import {
  AD_PLACEMENT_LABELS,
  AD_PLACEMENT_ORDER,
  AD_PLACEMENT_SPECS,
  AdPlacement,
  platform,
} from '../platform/minigame';
import { getMonetizationConfig, getMonetizationMode, isAdFreeCardActive, isIapEnabled } from '../platform/monetizationConfig';
import { sfx } from './audio';
import { ELEMENT_META } from './content/elements';
import {
  CODEX_MAX_STAR_LEVEL,
  getCodexStarDamageMult,
  getCodexStarEchoChance,
  getCodexStarUpCost,
  getSpellSalvageFragments,
  spellCodex,
} from './core/codex';
import { feelTelemetry } from './core/feelTelemetry';
import { sectMeta } from './core/sectMeta';
import {
  ARTIFACT_MAX_LEVEL,
  ArtifactSlotId,
  artifactStore,
} from './meta/artifacts';
import {
  MINE_DURATION_SEC,
  TOWER_FLOOR_DURATION_SEC,
  dungeonStore,
} from './meta/dungeons';
import { computeAllMetaBonuses, progression } from './meta/progression';
import {
  MAX_SOCKETS_PER_SLOT,
  RUNE_AFFIX_SPECS,
  RUNE_CHEST_ODDS,
  RUNE_SLOTS,
  RUNE_SLOT_MAP,
  RUNE_TIERS,
  RuneItem,
  RuneSlotId,
  RuneTier,
  SHARDS_PER_CRAFT,
  formatRuneAffixText,
  runeStore,
} from './meta/runes';
import {
  FAST_CLAIM_HOURS,
  PATROL_CAP_HOURS,
  RUN_STAMINA_COST,
  STAMINA_AD_REFILL_AMOUNT,
  staminaPatrol,
} from './meta/staminaPatrol';

export type CommercialHubTab =
  | 'patrol'
  | 'artifacts'
  | 'runes'
  | 'dungeons'
  | 'seven_day'
  | 'ad_milestone'
  | 'codex'
  | 'feel'
  | 'telemetry';

export interface CommercialUiCallbacks {
  modalWrap: HTMLElement;
  onShowToast: (msg: string) => void;
  onBonusChanged?: () => void;
  onCloseModal?: () => void;
  onPauseChange?: (paused: boolean) => void;
  onEquipCodexSpell?: (spellId: string) => void;
  onStartDungeon?: (mode: 'mine' | 'tower', floor?: number) => void;
  getHighestClearedStage?: () => number;
}

const EVENT_ZH_LABELS: Partial<Record<BiEventName, string>> = {
  app_launch: '应用启动',
  res_load_start: '资源加载开始',
  res_load_done: '资源加载完成',
  first_frame_rendered: '首帧渲染',
  tutorial_step: '新手引导步进',
  prologue_complete: '序章演示完成',
  stage_start: '关卡出战',
  wave_reach: '波次推进',
  level_up_pick: '突破三选一',
  branch_evolve_pick: '三阶分道择脉',
  ultimate_cast: '施放太极剑心',
  boss_spawn: '大妖现身',
  boss_kill: '斩杀大妖',
  stage_end: '战局结算',
  ai_forge_open: '开启悟道台',
  ai_forge_submit: '提交创法口诀',
  ai_forge_result: '推演神通出炉',
  ai_forge_equip: '装备自创神通',
  meta_upgrade: '局外养成突破',
  rune_merge: '道纹五合一升阶',
  rune_reforge: '洗髓重铸道纹',
  patrol_claim: '洞府闭关收菜',
  gacha_pull: '开启道纹宝匣',
  ad_trigger_show: '激励入口曝光',
  ad_click: '点击观看激励',
  ad_complete: '激励观礼完成',
  share_scroll_click: '点击玉简分享',
  share_scroll_accept: '好友受邀落地',
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDurationClock(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatTimestampClock(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

function renderStars(count: number, max = 5): string {
  const filled = Math.max(0, Math.min(max, Math.floor(count)));
  return `${'★'.repeat(filled)}${'☆'.repeat(max - filled)}`;
}

/**
 * Pure Chinese Commercial Hub & Widget Controller for 《万法归宗》.
 * Owns:
 * - 灵气胶囊 (Stamina Pill + Refill Modal + First-Run Exemption)
 * - 洞府闭关弹窗 (12h Offline Patrol + 4h Fast-Claim)
 * - 灵脉道纹工坊 (6 Slots + 5-to-1 Merge + 洗髓露 Reforge + Daily Chests + Disclosed Odds)
 * - 七日飞升礼 (7-Day Login Track)
 * - 每日天道赐福广告进度条 (3 / 6 / 10 Daily Milestones)
 * - 本命神通藏经阁 (Pin + Serial Code + Salvage + 1-5★ Star-Up)
 * - 天机录 · 运营数据 (Telemetry & Event Stream Viewer)
 */
export class CommercialUiController {
  private readonly modalWrap: HTMLElement;
  private readonly callbacks: CommercialUiCallbacks;
  private activeTab: CommercialHubTab = 'patrol';
  private selectedRuneSlot: RuneSlotId | 'all' = 'all';
  private showOddsPanel = false;
  private modalOpen = false;
  private closeCallbackOverride: (() => void) | null = null;
  private liveTimer: number | null = null;
  private mountedStaminaHost: HTMLElement | null = null;
  private mountedStaminaOnClose: (() => void) | null = null;
  private staminaTimer: number | null = null;

  constructor(callbacks: CommercialUiCallbacks) {
    this.modalWrap = callbacks.modalWrap;
    this.callbacks = callbacks;
  }

  public dispose(): void {
    this.stopLiveTimer();
    if (this.staminaTimer !== null) {
      window.clearInterval(this.staminaTimer);
      this.staminaTimer = null;
    }
    this.mountedStaminaHost = null;
    this.mountedStaminaOnClose = null;
  }

  public isOpen(): boolean {
    return this.modalOpen;
  }

  public getTotalRedDotCount(): number {
    return progression.getTotalRedDotCount();
  }

  private resolveHighestStage(): number {
    if (this.callbacks.getHighestClearedStage) {
      return Math.max(1, Math.floor(this.callbacks.getHighestClearedStage()));
    }
    return Math.max(1, sectMeta.getProfile().clearedStageIds.length);
  }

  private stopLiveTimer(): void {
    if (this.liveTimer !== null) {
      window.clearInterval(this.liveTimer);
      this.liveTimer = null;
    }
  }

  private notifyBonusChanged(): void {
    computeAllMetaBonuses();
    this.refreshMountedStaminaPill();
    this.callbacks.onBonusChanged?.();
  }

  private closeCurrentModal(): void {
    this.stopLiveTimer();
    this.modalOpen = false;
    const override = this.closeCallbackOverride;
    this.closeCallbackOverride = null;
    if (override) {
      override();
      return;
    }
    if (this.callbacks.onCloseModal) {
      this.callbacks.onCloseModal();
      return;
    }
    this.modalWrap.classList.remove('active');
    this.modalWrap.innerHTML = '';
    this.callbacks.onPauseChange?.(false);
  }

  private async watchCommercialAd(placement: AdPlacement, rewardLabel: string): Promise<boolean> {
    analytics.track('ad_trigger_show', {
      placement,
      is_ad_free_card: isAdFreeCardActive(),
    });
    const ok = await platform.showRewardedAd(placement, rewardLabel);
    if (ok) {
      progression.syncDailyAdProgress();
    }
    return ok;
  }

  // ==================== 1. 灵气胶囊 Widget & 出战校验 ====================

  public renderStaminaPillHtml(): string {
    const st = staminaPatrol.getStaminaSnapshot();
    const regenHint = st.nextRegenSec > 0 ? `恢复 ${formatDurationClock(st.nextRegenSec)}` : '灵气充盈';
    const lowClass = st.current < st.runCost ? 'is-low' : '';
    return `
      <div class="comm-stamina-pill ${lowClass}" data-comm-stamina-pill>
        <span class="comm-stamina-icon">🫧</span>
        <div class="comm-stamina-text">
          <span class="comm-stamina-val">灵气 <strong>${st.current}</strong><small>/${st.max}</small></span>
          <span class="comm-stamina-sub">${regenHint}</span>
        </div>
        <button type="button" class="comm-stamina-add" data-comm-open-stamina title="补充灵气">＋</button>
      </div>
    `;
  }

  public mountStaminaPill(container: HTMLElement, onClose?: () => void): void {
    this.mountedStaminaHost = container;
    this.mountedStaminaOnClose = onClose ?? null;
    this.refreshMountedStaminaPill();
    if (this.staminaTimer === null && typeof window !== 'undefined') {
      this.staminaTimer = window.setInterval(() => {
        this.refreshMountedStaminaPill();
      }, 1000);
    }
  }

  public refreshMountedStaminaPill(): void {
    if (!this.mountedStaminaHost || !this.mountedStaminaHost.isConnected) return;
    this.mountedStaminaHost.innerHTML = this.renderStaminaPillHtml();
    const onClose = this.mountedStaminaOnClose ?? undefined;
    this.mountedStaminaHost.querySelector('[data-comm-open-stamina]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openStaminaRefillModal(onClose ? { onClose } : undefined);
    });
    this.mountedStaminaHost.querySelector('[data-comm-stamina-pill]')?.addEventListener('click', () => {
      this.openStaminaRefillModal(onClose ? { onClose } : undefined);
    });
  }

  /**
   * Standard entry guard before launching a battle.
   * Ch.1 first run (runsPlayed === 0) NEVER fails and costs 0 stamina.
   */
  public tryConsumeStaminaForRun(
    runsPlayed: number,
    isChapterOne: boolean,
    onProceed: () => void,
    onBack?: () => void
  ): boolean {
    const res = staminaPatrol.consumeForRun(runsPlayed, isChapterOne);
    this.refreshMountedStaminaPill();
    if (res.allowed) {
      if (res.freeFirstRun) {
        this.callbacks.onShowToast('✨ 初次镇守山门免耗灵气，即刻御剑迎敌！');
      }
      onProceed();
      return true;
    }
    this.openStaminaRefillModal({
      onClose: onBack,
      onRefilled: () => {
        const retry = staminaPatrol.consumeForRun(runsPlayed, isChapterOne);
        this.refreshMountedStaminaPill();
        if (retry.allowed) {
          this.closeCurrentModal();
          onProceed();
        }
      },
    });
    return false;
  }

  public openStaminaRefillModal(
    optsOrOnClose?: { onClose?: () => void; onRefilled?: () => void } | (() => void)
  ): void {
    const opts = typeof optsOrOnClose === 'function' ? { onClose: optsOrOnClose } : optsOrOnClose;
    this.stopLiveTimer();
    this.modalOpen = true;
    this.closeCallbackOverride = opts?.onClose ?? null;
    this.callbacks.onPauseChange?.(true);

    const renderRefill = () => {
      const st = staminaPatrol.getStaminaSnapshot();
      const canAd = st.adRefillsLeft > 0 && platform.canShowAd('stamina_refill').allowed;
      this.modalWrap.classList.add('active');
      this.modalWrap.classList.remove('is-start-backdrop');
      this.modalWrap.innerHTML = `
        <div class="comm-modal comm-modal-narrow guochao-modal" id="comm-stamina-modal">
          <div class="comm-header">
            <div>
              <div class="comm-kicker">✦ 吐纳聚灵 · 仙途续航 ✦</div>
              <h2>🫧 灵气丹房补给</h2>
            </div>
            <button type="button" class="close-btn" id="comm-stamina-close" title="关闭">✕</button>
          </div>
          <div class="comm-stamina-hero-card">
            <div class="comm-stamina-big">${st.current}<span> / ${st.max}</span></div>
            <div class="comm-stamina-meta">
              ${
                st.nextRegenSec > 0
                  ? `每六分钟自动恢复一点灵气 · 下次恢复 <strong>${formatDurationClock(st.nextRegenSec)}</strong>`
                  : '当前灵气已满，可直接镇守山门！'
              }
            </div>
            <div class="comm-rule-note">每次出战消耗 ${RUN_STAMINA_COST} 点灵气 · 第一章首次出战永久免费免耗灵气</div>
          </div>
          <div class="comm-refill-actions">
            <button type="button" class="btn-gold comm-action-full" id="btn-comm-stamina-ad" ${canAd ? '' : 'disabled'}>
              ${
                canAd
                  ? `📺 观礼天道赐福 · 立得 +${STAMINA_AD_REFILL_AMOUNT} 灵气（今日剩余 ${st.adRefillsLeft}/${st.adRefillsMax} 次）`
                  : '今日灵气观礼补给已达上限，请明日再来或静候自然恢复'
              }
            </button>
            <button type="button" class="btn-outline comm-action-full" id="btn-comm-stamina-hub">
              ⛰️ 前往洞府闭关与七日飞升礼
            </button>
          </div>
        </div>
      `;

      this.modalWrap.querySelector('#comm-stamina-close')?.addEventListener('click', () => {
        this.closeCurrentModal();
      });
      this.modalWrap.querySelector('#btn-comm-stamina-hub')?.addEventListener('click', () => {
        this.openCommercialHubModal('seven_day', opts?.onClose);
      });
      this.modalWrap.querySelector('#btn-comm-stamina-ad')?.addEventListener('click', async () => {
        if (!canAd) return;
        const ok = await this.watchCommercialAd('stamina_refill', `灵气丹房补给 +${STAMINA_AD_REFILL_AMOUNT} 灵气`);
        if (!ok) {
          this.callbacks.onShowToast('未完成观礼，暂未获得灵气补给');
          return;
        }
        const res = staminaPatrol.claimAdRefill();
        if (!res.ok) {
          this.callbacks.onShowToast('今日灵气观礼次数已用尽');
          renderRefill();
          return;
        }
        sfx.playBreakthrough();
        platform.vibrate('medium');
        this.notifyBonusChanged();
        this.callbacks.onShowToast(`🫧 灵气充盈！获得 +${res.granted} 灵气（当前 ${res.current}）`);
        if (opts?.onRefilled) {
          opts.onRefilled();
        } else {
          renderRefill();
        }
      });
    };

    renderRefill();
    this.liveTimer = window.setInterval(renderRefill, 1000);
  }

  // ==================== 2. 独立快捷入口（委托统一商道仙阁弹窗） ====================

  public openPatrolModal(onClose?: () => void): void {
    this.openCommercialHubModal('patrol', onClose);
  }

  public openArtifactsModal(onClose?: () => void): void {
    this.openCommercialHubModal('artifacts', onClose);
  }

  public openRuneWorkshopModal(onClose?: () => void): void {
    this.openCommercialHubModal('runes', onClose);
  }

  public openDungeonsModal(onClose?: () => void): void {
    this.openCommercialHubModal('dungeons', onClose);
  }

  public openSevenDayModal(onClose?: () => void): void {
    this.openCommercialHubModal('seven_day', onClose);
  }

  public openAdMilestoneModal(onClose?: () => void): void {
    this.openCommercialHubModal('ad_milestone', onClose);
  }

  public openCodexArchiveModal(onClose?: () => void): void {
    this.openCommercialHubModal('codex', onClose);
  }

  public openFeelDiagnosisModal(onClose?: () => void): void {
    this.openCommercialHubModal('feel', onClose);
  }

  public openTelemetryViewerModal(onClose?: () => void): void {
    this.openCommercialHubModal('telemetry', onClose);
  }

  // ==================== 3. 每日天道赐福嵌入式进度条 HTML ====================

  public renderAdMilestoneBarHtml(): string {
    const ms = progression.getAdMilestoneSnapshot();
    const pct = Math.round(ms.progressRatio * 100);
    const nodesHtml = ms.tiers
      .map((tier) => {
        const stateCls = tier.claimed ? 'is-claimed' : tier.claimable ? 'is-claimable' : '';
        const badge = tier.claimed ? '已领' : tier.claimable ? '可领' : `${tier.spec.requiredAds}次`;
        return `
          <button type="button" class="comm-ms-node ${stateCls}" data-comm-claim-ms="${tier.spec.id}" ${tier.claimable ? '' : 'data-readonly="1"'}>
            <span class="comm-ms-chest">${tier.claimed ? '✅' : tier.claimable ? '🎁' : '🔒'}</span>
            <span class="comm-ms-name">${tier.spec.title}</span>
            <span class="comm-ms-req">${badge}</span>
          </button>
        `;
      })
      .join('');

    return `
      <div class="comm-ms-widget">
        <div class="comm-ms-head">
          <span class="comm-ms-title">✨ 每日天道赐福进度</span>
          <span class="comm-ms-count">今日已观礼 <strong>${ms.dailyAdCount}</strong> / ${ms.maxRequired} 次</span>
        </div>
        <div class="comm-progress-track">
          <div class="comm-progress-fill" style="width:${pct}%"></div>
        </div>
        <div class="comm-ms-nodes">${nodesHtml}</div>
      </div>
    `;
  }

  // ==================== 4. 统一商道仙阁主弹窗 ====================

  public openCommercialHubModal(initialTab: CommercialHubTab = 'patrol', onClose?: () => void): void {
    this.activeTab = initialTab;
    this.modalOpen = true;
    this.closeCallbackOverride = onClose ?? null;
    this.callbacks.onPauseChange?.(true);
    this.renderHub();
    this.restartHubLiveTimer();
  }

  private restartHubLiveTimer(): void {
    this.stopLiveTimer();
    if (!this.modalOpen) return;
    if (this.activeTab === 'patrol') {
      this.liveTimer = window.setInterval(() => {
        if (!this.modalOpen || this.activeTab !== 'patrol') return;
        this.patchPatrolDynamicFields();
      }, 1000);
    }
  }

  private patchPatrolDynamicFields(): void {
    const snap = staminaPatrol.getPatrolSnapshot(this.resolveHighestStage());
    const clockEl = this.modalWrap.querySelector('#comm-patrol-clock');
    const stonesEl = this.modalWrap.querySelector('#comm-patrol-stones');
    const shardsEl = this.modalWrap.querySelector('#comm-patrol-shards');
    const barEl = this.modalWrap.querySelector('#comm-patrol-bar-fill') as HTMLElement | null;
    if (clockEl) {
      clockEl.textContent = `${formatDurationClock(snap.cappedSeconds)} / ${PATROL_CAP_HOURS}:00:00`;
    }
    if (stonesEl) stonesEl.textContent = String(snap.pendingStones);
    if (shardsEl) shardsEl.textContent = String(snap.pendingRuneShards);
    if (barEl) barEl.style.width = `${Math.round(snap.fillRatio * 100)}%`;
  }

  private renderHub(): void {
    const availStones = artifactStore.getAvailableSpiritStones();
    const runeSnap = runeStore.getSnapshot();
    const blueprints = artifactStore.getBlueprints();
    const patrolDots = staminaPatrol.getRedDotCount(this.resolveHighestStage());
    const artifactDots = artifactStore.getRedDotCount();
    const runeDots = runeStore.getRedDotCount();
    const dungeonDots = dungeonStore.getRedDotCount();
    const sevenDots = progression.getSevenDaySnapshot().unclaimedCount;
    const msDots = progression.getAdMilestoneSnapshot().unclaimedCount;
    const metaBonuses = computeAllMetaBonuses();

    const tabs: Array<{ id: CommercialHubTab; icon: string; label: string; dot: number }> = [
      { id: 'patrol', icon: '⛰️', label: '洞府闭关', dot: patrolDots },
      { id: 'artifacts', icon: '🗡️', label: '本命法宝', dot: artifactDots },
      { id: 'runes', icon: '🔮', label: '灵脉道纹', dot: runeDots },
      { id: 'dungeons', icon: '🏯', label: '秘境试炼', dot: dungeonDots },
      { id: 'seven_day', icon: '🎁', label: '七日飞升', dot: sevenDots },
      { id: 'ad_milestone', icon: '✨', label: '天道赐福', dot: msDots },
      { id: 'codex', icon: '📜', label: '本命藏经', dot: 0 },
      { id: 'feel', icon: '🩺', label: '爽点诊断', dot: 0 },
      { id: 'telemetry', icon: '📊', label: '天机数据', dot: 0 },
    ];

    const tabsHtml = tabs
      .map(
        (t) => `
          <button type="button" class="comm-tab-btn ${this.activeTab === t.id ? 'active' : ''}" data-comm-tab="${t.id}">
            <span>${t.icon} ${t.label}</span>
            ${t.dot > 0 ? `<span class="comm-dot">${t.dot}</span>` : ''}
          </button>
        `
      )
      .join('');

    let bodyHtml = '';
    switch (this.activeTab) {
      case 'patrol':
        bodyHtml = this.buildPatrolTabHtml();
        break;
      case 'artifacts':
        bodyHtml = this.buildArtifactsTabHtml();
        break;
      case 'runes':
        bodyHtml = this.buildRunesTabHtml();
        break;
      case 'dungeons':
        bodyHtml = this.buildDungeonsTabHtml();
        break;
      case 'seven_day':
        bodyHtml = this.buildSevenDayTabHtml();
        break;
      case 'ad_milestone':
        bodyHtml = this.buildAdMilestoneTabHtml();
        break;
      case 'codex':
        bodyHtml = this.buildCodexTabHtml();
        break;
      case 'feel':
        bodyHtml = this.buildFeelDiagnosisTabHtml();
        break;
      case 'telemetry':
        bodyHtml = this.buildTelemetryTabHtml();
        break;
    }

    this.modalWrap.classList.add('active');
    this.modalWrap.classList.remove('is-start-backdrop');
    this.modalWrap.innerHTML = `
      <div class="comm-modal guochao-modal" id="comm-hub-modal">
        <div class="comm-header">
          <div class="comm-title-block">
            <div class="comm-kicker">✦ 青云仙阁 · 长线修行 ✦</div>
            <h2>🏯 宗门仙阁 <span class="comm-power-pill">⚔️ 综合战力 ${metaBonuses.combatPower}</span></h2>
          </div>
          <div class="comm-resource-strip">
            <span class="comm-res-chip">💎 灵石 <strong>${availStones}</strong></span>
            <span class="comm-res-chip">📐 图纸 <strong>${blueprints}</strong></span>
            <span class="comm-res-chip">🧩 碎片 <strong>${runeSnap.runeShards}</strong></span>
            <span class="comm-res-chip">💧 洗髓露 <strong>${runeSnap.reforgeDew}</strong></span>
            ${this.renderStaminaPillHtml()}
          </div>
          <button type="button" class="close-btn" id="comm-hub-close" title="关闭">✕</button>
        </div>

        <div class="comm-tab-bar">${tabsHtml}</div>
        <div class="comm-body">${bodyHtml}</div>
      </div>
    `;

    this.bindHubEvents();
  }

  // -------------------- Tab 1: 洞府闭关 --------------------

  private buildPatrolTabHtml(): string {
    const snap = staminaPatrol.getPatrolSnapshot(this.resolveHighestStage());
    const pct = Math.round(snap.fillRatio * 100);
    const adFastAllowed = snap.adFastClaimsLeft > 0 && platform.canShowAd('patrol_fast_claim').allowed;

    return `
      <div class="comm-patrol-layout">
        <div class="comm-card comm-patrol-main">
          <div class="comm-card-head">
            <div>
              <h3>⛰️ 青云洞府 · 离线吐纳挂机</h3>
              <p class="comm-sub">通关秘境越深，闭关每小时灵气聚财越丰厚（当前按第 <strong>${snap.highestClearedStage}</strong> 境计算）</p>
            </div>
            <span class="comm-rate-badge">每小时 💎 ${snap.hourlyStones.toFixed(1)}</span>
          </div>

          <div class="comm-patrol-meter">
            <div class="comm-meter-row">
              <span>已闭关时长</span>
              <strong id="comm-patrol-clock">${formatDurationClock(snap.cappedSeconds)} / ${PATROL_CAP_HOURS}:00:00</strong>
            </div>
            <div class="comm-progress-track comm-progress-lg">
              <div class="comm-progress-fill" id="comm-patrol-bar-fill" style="width:${pct}%"></div>
            </div>
            <div class="comm-meter-hint">
              ${snap.isCapped ? '✨ 洞府灵池已满十二时辰上限，请及时收取以免溢出！' : '每满两小时必凝结道纹碎片 · 满六小时额外赠洗髓露'}
            </div>
          </div>

          <div class="comm-reward-trio">
            <div class="comm-reward-box">
              <span class="comm-reward-icon">💎</span>
              <strong id="comm-patrol-stones">${snap.pendingStones}</strong>
              <small>待领宗门灵石</small>
            </div>
            <div class="comm-reward-box">
              <span class="comm-reward-icon">🧩</span>
              <strong id="comm-patrol-shards">${snap.pendingRuneShards}</strong>
              <small>待领道纹碎片</small>
            </div>
            <div class="comm-reward-box">
              <span class="comm-reward-icon">💧</span>
              <strong>${snap.pendingReforgeDew}</strong>
              <small>待领洗髓露</small>
            </div>
          </div>

          <button type="button" class="btn-gold comm-action-full" id="btn-comm-patrol-claim" ${snap.canClaim ? '' : 'disabled'}>
            ${snap.canClaim ? `💎 立即收取洞府闭关收获` : '闭关聚灵中（满一分钟即可收取）'}
          </button>
        </div>

        <div class="comm-card comm-patrol-fast">
          <h3>⚡ 快速闭关（立得 ${FAST_CLAIM_HOURS} 小时收益）</h3>
          <p class="comm-sub">无需等待，瞬间抽取四小时洞府全额产出，冲击战力瓶颈必备！</p>
          <div class="comm-fast-preview">
            <span>💎 灵石 +<strong>${snap.fastClaimStones}</strong></span>
            <span>🧩 道纹碎片 +<strong>${snap.fastClaimRuneShards}</strong></span>
          </div>

          <div class="comm-fast-btns">
            <button type="button" class="btn-gold comm-action-full" id="btn-comm-fast-free" ${snap.freeFastClaimsLeft > 0 ? '' : 'disabled'}>
              ${
                snap.freeFastClaimsLeft > 0
                  ? `✨ 每日免费快速闭关（剩余 ${snap.freeFastClaimsLeft}/${snap.freeFastClaimsMax} 次）`
                  : '今日免费快速闭关已领取'
              }
            </button>
            <button type="button" class="btn-outline comm-action-full" id="btn-comm-fast-ad" ${adFastAllowed ? '' : 'disabled'}>
              ${
                adFastAllowed
                  ? `📺 观礼快速闭关 · 额外赠洗髓露 ×1（剩余 ${snap.adFastClaimsLeft}/${snap.adFastClaimsMax} 次）`
                  : '今日观礼快速闭关次数已用尽'
              }
            </button>
          </div>
          ${this.renderAdMilestoneBarHtml()}
        </div>
      </div>
    `;
  }

  // -------------------- Tab 2: 灵脉道纹工坊 --------------------

  private buildRunesTabHtml(): string {
    const snap = runeStore.getSnapshot();
    const bonuses = snap.bonuses;
    const mergeGroups = runeStore.getMergeableGroups();
    const canAdChest = snap.adChestsLeft > 0 && platform.canShowAd('free_gacha_daily').allowed;

    const slotsHtml = RUNE_SLOTS.map((slot) => {
      const equipped = snap.runes.filter((r) => r.slot === slot.id && r.equipped);
      const selectedCls = this.selectedRuneSlot === slot.id ? 'is-selected' : '';
      const pips = Array.from({ length: MAX_SOCKETS_PER_SLOT }, (_, idx) => {
        const item = equipped[idx];
        if (!item) return `<span class="comm-socket-pip is-empty"></span>`;
        const tColor = RUNE_TIERS[item.tier].color;
        return `<span class="comm-socket-pip is-filled" style="background:${tColor};box-shadow:0 0 6px ${tColor}"></span>`;
      }).join('');

      return `
        <button type="button" class="comm-slot-card ${selectedCls}" data-comm-slot="${slot.id}">
          <div class="comm-slot-top">
            <span class="comm-slot-icon">${slot.icon}</span>
            <span class="comm-slot-name">${slot.name}</span>
          </div>
          <div class="comm-socket-row">${pips}</div>
          <div class="comm-slot-count">已镶嵌 ${equipped.length}/${MAX_SOCKETS_PER_SLOT}</div>
        </button>
      `;
    }).join('');

    const bonusChipsHtml = `
      <div class="comm-affix-summary">
        <span class="comm-affix-chip ${bonuses.gateShieldBlocks > 0 ? 'lit' : ''}">🛡️ 护山免疫 ${bonuses.gateShieldBlocks} 次</span>
        <span class="comm-affix-chip ${bonuses.causalInstakillChance > 0 ? 'lit' : ''}">☠️ 因果秒杀 ${(bonuses.causalInstakillChance * 100).toFixed(1)}%</span>
        <span class="comm-affix-chip ${bonuses.cooldownReduction > 0 ? 'lit' : ''}">⏳ 全调息 -${(bonuses.cooldownReduction * 100).toFixed(1)}%</span>
        <span class="comm-affix-chip ${bonuses.startingUltCharge > 0 ? 'lit' : ''}">☯️ 开局真元 ${bonuses.startingUltCharge}%</span>
        <span class="comm-affix-chip ${bonuses.xpPickupBonus > 0 ? 'lit' : ''}">🌀 吸灵范围 +${Math.round(bonuses.xpPickupBonus * 100)}%</span>
        <span class="comm-affix-chip ${bonuses.startWithLightning ? 'lit' : ''}">⚡ 先手天雷 ${bonuses.startWithLightning ? '已激活' : '未镶嵌'}</span>
        <span class="comm-affix-chip ${bonuses.stoneGainBonus > 0 ? 'lit' : ''}">💎 灵石收益 +${Math.round(bonuses.stoneGainBonus * 100)}%</span>
      </div>
    `;

    const mergeHtml =
      mergeGroups.length > 0
        ? `
          <div class="comm-merge-banner">
            <div class="comm-merge-info">
              <strong>🌟 检测到 ${mergeGroups.length} 组同部位同阶道纹可五合一升阶！</strong>
              <div class="comm-merge-tags">
                ${mergeGroups
                  .map((g) => {
                    const slotName = RUNE_SLOT_MAP[g.slot].shortName;
                    const curT = RUNE_TIERS[g.tier].shortLabel;
                    const nextT = RUNE_TIERS[g.nextTier].shortLabel;
                    return `<button type="button" class="comm-merge-chip" data-comm-merge-slot="${g.slot}" data-comm-merge-tier="${g.tier}">${slotName}·${curT}×${g.count} → ${nextT}</button>`;
                  })
                  .join('')}
              </div>
            </div>
            <button type="button" class="btn-gold comm-mini-btn" id="btn-comm-merge-all">⚡ 一键全部五合一</button>
          </div>
        `
        : `<div class="comm-merge-empty">同部位同阶未镶嵌道纹集满五枚，即可五合一随机跃升更高品阶。</div>`;

    const filteredRunes =
      this.selectedRuneSlot === 'all'
        ? snap.runes
        : snap.runes.filter((r) => r.slot === this.selectedRuneSlot);

    const runesListHtml =
      filteredRunes.length === 0
        ? `<div class="comm-empty-box">该法宝部位暂无道纹，请开启下方道纹宝匣或碎片凝炼获取！</div>`
        : `<div class="comm-rune-grid">${filteredRunes.map((r) => this.buildRuneCardHtml(r, snap.reforgeDew)).join('')}</div>`;

    const oddsHtml = this.showOddsPanel
      ? `
        <div class="comm-odds-box">
          <div class="comm-odds-title">📜 道纹宝匣公示概率（含硬保底机制）</div>
          <div class="comm-odds-row">
            ${RUNE_CHEST_ODDS.map((o) => `<span style="color:${RUNE_TIERS[o.tier].color}">${o.label} ${o.pctLabel}</span>`).join('')}
          </div>
          <div class="comm-odds-pity">保底规则：每十次必出地阶紫纹及以上（距本次保底还差 ${snap.pityToPurple} 次）；每三十次必出天阶橙纹及以上（还差 ${snap.pityToOrange} 次）。</div>
        </div>
      `
      : '';

    return `
      <div class="comm-runes-wrap">
        <div class="comm-card comm-chest-bar">
          <div class="comm-chest-actions">
            <button type="button" class="btn-gold comm-mini-btn" id="btn-comm-chest-free" ${snap.freeChestsLeft > 0 ? '' : 'disabled'}>
              🎁 每日免费道纹匣 (${snap.freeChestsLeft}/${snap.freeChestsMax})
            </button>
            <button type="button" class="btn-outline comm-mini-btn" id="btn-comm-chest-ad" ${canAdChest ? '' : 'disabled'}>
              📺 观礼寻宝道纹匣 (${snap.adChestsLeft}/${snap.adChestsMax})
            </button>
            <button type="button" class="btn-outline comm-mini-btn" id="btn-comm-chest-craft" ${snap.runeShards >= SHARDS_PER_CRAFT ? '' : 'disabled'}>
              🧩 碎片凝炼道纹 (${snap.runeShards}/${SHARDS_PER_CRAFT})
            </button>
            <button type="button" class="btn-outline comm-mini-btn" id="btn-comm-auto-equip">✨ 一键最优镶嵌</button>
            <button type="button" class="btn-outline comm-mini-btn" id="btn-comm-toggle-odds">
              ${this.showOddsPanel ? '收起概率公示' : '📜 概率公示'}
            </button>
          </div>
          ${oddsHtml}
        </div>

        ${bonusChipsHtml}

        <div class="comm-slots-row">
          <button type="button" class="comm-slot-card comm-slot-all ${this.selectedRuneSlot === 'all' ? 'is-selected' : ''}" data-comm-slot="all">
            <div class="comm-slot-top"><span class="comm-slot-icon">☯️</span><span class="comm-slot-name">全部法宝</span></div>
            <div class="comm-slot-count">共藏 ${snap.runes.length} 枚道纹</div>
          </button>
          ${slotsHtml}
        </div>

        ${mergeHtml}
        ${runesListHtml}
      </div>
    `;
  }

  private buildRuneCardHtml(r: RuneItem, currentDew: number): string {
    const tierSpec = RUNE_TIERS[r.tier];
    const slotSpec = RUNE_SLOT_MAP[r.slot];
    const affixSpec = RUNE_AFFIX_SPECS[r.affix];
    const canReforge = currentDew >= tierSpec.reforgeDewCost;

    return `
      <div class="comm-rune-card ${r.equipped ? 'is-equipped' : ''}" style="--rune-color:${tierSpec.color};--rune-bg:${tierSpec.bgTint}">
        <div class="comm-rune-head">
          <span class="comm-rune-tier">${tierSpec.label}</span>
          <span class="comm-rune-slot">${slotSpec.icon} ${slotSpec.shortName}</span>
        </div>
        <div class="comm-rune-affix">
          <span>${affixSpec.icon} <strong>${affixSpec.name}</strong></span>
          <span class="comm-rune-val">${affixSpec.formatValue(r.value)}</span>
        </div>
        <p class="comm-rune-desc">${formatRuneAffixText(r.affix, r.value)}</p>
        <div class="comm-rune-btns">
          <button type="button" class="${r.equipped ? 'btn-outline' : 'btn-gold'} comm-tiny-btn" data-comm-rune-toggle="${r.id}">
            ${r.equipped ? '卸下' : '镶嵌'}
          </button>
          <button type="button" class="btn-outline comm-tiny-btn" data-comm-rune-reforge="${r.id}" ${canReforge ? '' : 'disabled'} title="消耗洗髓露重铸词条">
            💧 洗炼 (${tierSpec.reforgeDewCost})
          </button>
        </div>
      </div>
    `;
  }

  // -------------------- Tab 3: 七日飞升礼 --------------------

  private buildSevenDayTabHtml(): string {
    const snap = progression.getSevenDaySnapshot();
    const cardsHtml = snap.days
      .map((entry) => {
        const s = entry.spec;
        const statusCls = entry.claimed ? 'is-claimed' : entry.claimable ? 'is-claimable' : 'is-locked';
        const rewardsList: string[] = [];
        if (s.guaranteedRune) rewardsList.push(`🔮 ${s.guaranteedRune.label}`);
        if (s.spiritStones > 0) rewardsList.push(`💎 灵石 ×${s.spiritStones}`);
        if (s.runeShards > 0) rewardsList.push(`🧩 碎片 ×${s.runeShards}`);
        if (s.reforgeDew > 0) rewardsList.push(`💧 洗髓露 ×${s.reforgeDew}`);
        if (s.starFragments > 0) rewardsList.push(`📜 悟道残页 ×${s.starFragments}`);
        if (s.stamina > 0) rewardsList.push(`🫧 灵气 ×${s.stamina}`);

        return `
          <div class="comm-day-card ${statusCls} ${s.highlight ? 'is-highlight' : ''}">
            <div class="comm-day-top">
              <span class="comm-day-num">第 ${s.day} 日</span>
              <span class="comm-day-status">${entry.claimed ? '已领取' : entry.claimable ? '可领取' : '未解锁'}</span>
            </div>
            <h4>${s.title}</h4>
            <p class="comm-day-sub">${s.subtitle}</p>
            <div class="comm-day-rewards">
              ${rewardsList.map((line) => `<span>${line}</span>`).join('')}
            </div>
            <button type="button" class="${entry.claimable ? 'btn-gold' : 'btn-outline'} comm-tiny-btn comm-day-btn" data-comm-claim-day="${s.day}" ${entry.claimable ? '' : 'disabled'}>
              ${entry.claimed ? '✅ 已收入囊中' : entry.claimable ? '🎁 立即领取' : `累计登录第 ${s.day} 日解锁`}
            </button>
          </div>
        `;
      })
      .join('');

    return `
      <div class="comm-seven-wrap">
        <div class="comm-seven-banner">
          <div>
            <h3>🎁 七日飞升礼 · 仙途步步登高</h3>
            <p class="comm-sub">已累计登录 <strong>${snap.loginDayCount}</strong> 日 · 第三日赠紫阶先手天雷，第七日赠天阶缩地成寸！</p>
          </div>
          <span class="comm-rate-badge">已解锁至第 ${snap.unlockedDay} 日</span>
        </div>
        <div class="comm-seven-grid">${cardsHtml}</div>
      </div>
    `;
  }

  // -------------------- Tab 4: 每日天道赐福广告进度条 --------------------

  private buildAdMilestoneTabHtml(): string {
    const ms = progression.getAdMilestoneSnapshot();
    const tierCards = ms.tiers
      .map((t) => {
        const cls = t.claimed ? 'is-claimed' : t.claimable ? 'is-claimable' : '';
        return `
          <div class="comm-ms-card ${cls}">
            <div class="comm-ms-card-top">
              <span class="comm-ms-badge">今日累计观礼 ${t.spec.requiredAds} 次</span>
              <strong>${t.spec.title}</strong>
            </div>
            <p class="comm-ms-desc">${t.spec.desc}</p>
            <button type="button" class="${t.claimable ? 'btn-gold' : 'btn-outline'} comm-tiny-btn" data-comm-claim-ms="${t.spec.id}" ${t.claimable ? '' : 'disabled'}>
              ${t.claimed ? '✅ 今日已领取' : t.claimable ? '🎁 领取天道赐福' : `还差 ${Math.max(0, t.spec.requiredAds - ms.dailyAdCount)} 次观礼`}
            </button>
          </div>
        `;
      })
      .join('');

    return `
      <div class="comm-adms-wrap">
        <div class="comm-card">
          <h3>✨ 每日天道赐福 · 累计观礼礼盒</h3>
          <p class="comm-sub">局内外每次完整观看激励影像（复活、翻倍、创法、闭关、寻宝、补灵气）均自动计入今日进度，每日零点刷新。</p>
          ${this.renderAdMilestoneBarHtml()}
          <div class="comm-ms-detail-grid">${tierCards}</div>
        </div>
      </div>
    `;
  }

  // -------------------- Tab 5: 本命神通藏经阁 --------------------

  private buildCodexTabHtml(): string {
    const entries = spellCodex.list();
    const pinnedId = spellCodex.getPinnedId();
    const fragments = spellCodex.getStarFragments();
    const bonuses = spellCodex.getCodexMetaBonuses();

    const listHtml =
      entries.length === 0
        ? `<div class="comm-empty-box">藏经阁尚未收录自创神通。请在局内开启「悟道创法台」推演专属神通并收入藏经阁，即可在此设为本命神通与淬炼升星！</div>`
        : `<div class="comm-codex-grid">
            ${entries
              .map((entry) => {
                const isPinned = entry.id === pinnedId;
                const elMeta = ELEMENT_META[entry.primary];
                const nextCost = getCodexStarUpCost(entry.starLevel);
                const salvageGain = getSpellSalvageFragments(entry);
                const dmgMult = Math.round((getCodexStarDamageMult(entry.starLevel) - 1) * 100);
                const echoPct = Math.round(getCodexStarEchoChance(entry.starLevel) * 100);
                const canStarUp = nextCost !== null && fragments >= nextCost;

                return `
                  <div class="comm-codex-card ${isPinned ? 'is-pinned' : ''}" style="--rune-color:${elMeta.cssColor}">
                    <div class="comm-codex-top">
                      <span class="comm-serial-tag">${escapeHtml(entry.serialCode)}</span>
                      <span class="comm-rank-tag">${escapeHtml(entry.rank ?? '天阶神通')}</span>
                    </div>
                    <div class="comm-codex-title">
                      <strong>${elMeta.icon} 《${escapeHtml(entry.name)}》</strong>
                      <span class="comm-star-row">${renderStars(entry.starLevel, CODEX_MAX_STAR_LEVEL)}</span>
                    </div>
                    <div class="comm-codex-stats">
                      <span>伤害增幅 +${dmgMult}%</span>
                      <span>${echoPct > 0 ? `双倍回响 ${echoPct}%` : '三星解锁双倍回响'}</span>
                    </div>
                    <div class="comm-codex-actions">
                      <button type="button" class="${isPinned ? 'btn-gold' : 'btn-outline'} comm-tiny-btn" data-comm-codex-pin="${entry.id}">
                        ${isPinned ? '⭐ 当前本命神通' : '设为本命神通'}
                      </button>
                      <button type="button" class="btn-gold comm-tiny-btn" data-comm-codex-star="${entry.id}" ${canStarUp ? '' : 'disabled'}>
                        ${nextCost === null ? '已臻五星圆满' : `✨ 升星 (${nextCost}残页)`}
                      </button>
                      <button type="button" class="btn-outline comm-tiny-btn comm-danger-btn" data-comm-codex-salvage="${entry.id}">
                        🔨 化灵 (+${salvageGain}页)
                      </button>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>`;

    return `
      <div class="comm-codex-wrap">
        <div class="comm-seven-banner">
          <div>
            <h3>📜 宗门藏经阁 · 本命神通淬炼</h3>
            <p class="comm-sub">设为「本命神通」后开局优先携带入场；多余神通可化灵为悟道残页，淬炼升至五星解锁双倍回响！</p>
          </div>
          <div class="comm-codex-kpis">
            <span class="comm-res-chip">📜 悟道残页 <strong>${fragments}</strong></span>
            <span class="comm-res-chip">⭐ 藏经总星级 <strong>${bonuses.totalStars}</strong>（全局增伤 +${(bonuses.collectionDamageBonus * 100).toFixed(1)}%）</span>
          </div>
        </div>
        ${listHtml}
      </div>
    `;
  }

  // -------------------- Tab 6: 天机录 · BI 运营数据查看 --------------------

  private buildTelemetryTabHtml(): string {
    const tel = platform.getTelemetry();
    const cfg = getMonetizationConfig();
    const bi = analytics.getSummary(25);
    const meta = computeAllMetaBonuses();
    const modeLabel = getMonetizationMode() === 'iaa_only' ? '纯激励模式（零内购合规锁定）' : '混合变现模式';

    const placementRows = AD_PLACEMENT_ORDER.map((pl) => {
      const spec = AD_PLACEMENT_SPECS[pl];
      const todayCount = tel.dailyByPlacement[pl] ?? 0;
      const totalCount = tel.byPlacement[pl] ?? 0;
      const capTxt = spec.dailyCap === null ? '按局上限' : `日上限 ${spec.dailyCap}`;
      return `
        <tr>
          <td>${AD_PLACEMENT_LABELS[pl]}</td>
          <td>${todayCount}</td>
          <td>${totalCount}</td>
          <td>${capTxt}</td>
        </tr>
      `;
    }).join('');

    const recentRows =
      bi.recent.length === 0
        ? `<div class="comm-empty-box">本会话暂未采集到事件记录，操作洞府、道纹或出战后将实时呈现。</div>`
        : `<div class="comm-event-stream">
            ${bi.recent
              .map((rec) => {
                const label = EVENT_ZH_LABELS[rec.event] ?? rec.event;
                const paramSummary = Object.entries(rec.params as Record<string, unknown>)
                  .filter(([, v]) => v !== undefined && v !== null)
                  .slice(0, 4)
                  .map(([k, v]) => `${k}=${String(v)}`)
                  .join(' · ');
                return `
                  <div class="comm-event-row">
                    <span class="comm-event-time">${formatTimestampClock(rec.ts)}</span>
                    <span class="comm-event-name">${escapeHtml(label)}</span>
                    <span class="comm-event-params">${escapeHtml(paramSummary || '无附加参数')}</span>
                  </div>
                `;
              })
              .join('')}
          </div>`;

    return `
      <div class="comm-telemetry-wrap">
        <div class="comm-tel-kpis">
          <div class="comm-tel-box">
            <small>当前商业合规轨道</small>
            <strong>${modeLabel}</strong>
            <span>内购入口：${isIapEnabled() ? '已开启' : '已严格关闭'}</span>
          </div>
          <div class="comm-tel-box">
            <small>今日激励观礼 / 累计观礼</small>
            <strong>${tel.dailyTotalAds} / ${tel.totalAdsWatched} 次</strong>
            <span>统计日期：${tel.dailyDateKey}</span>
          </div>
          <div class="comm-tel-box">
            <small>预估累计广告营收</small>
            <strong>¥ ${tel.estimatedRevenueCny.toFixed(4)} 元</strong>
            <span>千次展示估值 ¥${cfg.assumedEcpmCny} 元</span>
          </div>
          <div class="comm-tel-box">
            <small>已采集天机事件 / 综合战力</small>
            <strong>${bi.totalTracked} 条 / ${meta.combatPower}</strong>
            <span>道纹镶嵌 ${runeStore.computeBonuses().equippedCount} 枚</span>
          </div>
        </div>

        <div class="comm-tel-grid">
          <div class="comm-card">
            <div class="comm-card-head">
              <h3>📺 十大激励点位日频控表</h3>
              <div class="comm-head-actions">
                <button type="button" class="btn-outline comm-tiny-btn" id="btn-comm-jump-feel">🩺 打开爽点诊断</button>
                <button type="button" class="btn-outline comm-tiny-btn" id="btn-comm-reset-telemetry">重置观礼计数</button>
              </div>
            </div>
            <table class="comm-tel-table">
              <thead>
                <tr><th>激励点位</th><th>今日</th><th>累计</th><th>频控规则</th></tr>
              </thead>
              <tbody>${placementRows}</tbody>
            </table>
          </div>

          <div class="comm-card">
            <div class="comm-card-head">
              <h3>📜 实时运营事件流（最近二十五条）</h3>
              <button type="button" class="btn-outline comm-tiny-btn" id="btn-comm-clear-bi">清空缓存</button>
            </div>
            ${recentRows}
          </div>
        </div>
      </div>
    `;
  }

  // -------------------- Tab 7: 🗡️ 本命法宝（6槽无损强化 + 7阶升品） --------------------

  private buildArtifactsTabHtml(): string {
    const snap = artifactStore.getSnapshot();
    const b = snap.bonuses;

    const summaryHtml = `
      <div class="comm-affix-summary">
        <span class="comm-affix-chip lit">⚔️ 攻伐 +${Math.round((b.damageMult - 1) * 100)}%</span>
        <span class="comm-affix-chip lit">🛡️ 护山气血 +${b.bonusMaxHp}</span>
        <span class="comm-affix-chip lit">🎯 会心 +${(b.critChanceBonus * 100).toFixed(1)}% · 暴伤 +${Math.round(b.critDamageBonus * 100)}%</span>
        <span class="comm-affix-chip lit">🏯 灵塔威能 +${Math.round((b.towerDamageMult - 1) * 100)}%</span>
        <span class="comm-affix-chip lit">💨 御风移速 +${Math.round((b.moveSpeedMult - 1) * 100)}%</span>
        <span class="comm-affix-chip lit">☯️ 因果倍率 +${Math.round((b.reactionDamageMult - 1) * 100)}%</span>
      </div>
    `;

    const cardsHtml = snap.slots
      .map((slot) => {
        const q = slot.qualitySpec;
        const nextQ = slot.nextQualitySpec;
        const reinforceTxt = slot.reinforceCost
          ? `🔨 强化（💎${slot.reinforceCost.spiritStones} · 📐${slot.reinforceCost.blueprints}）`
          : '✨ 已臻三十重圆满';
        let ascendTxt = '🌟 已登混沌至宝';
        if (nextQ && slot.ascendCost) {
          ascendTxt =
            slot.state.level >= nextQ.requiredLevel
              ? `✨ 升品【${nextQ.shortLabel}】（💎${slot.ascendCost.spiritStones} · 📐${slot.ascendCost.blueprints}）`
              : `🔒 第 ${nextQ.requiredLevel} 重解锁【${nextQ.shortLabel}】`;
        }

        return `
          <div class="comm-artifact-card" style="--rune-color:${q.color};--rune-bg:${q.bgTint}">
            <div class="comm-artifact-top">
              <div class="comm-artifact-name">
                <span class="comm-artifact-icon">${slot.spec.icon}</span>
                <div>
                  <strong>${slot.spec.name}</strong>
                  <small>${slot.spec.statName}</small>
                </div>
              </div>
              <span class="comm-quality-badge" style="color:${q.color};border-color:${q.color}">${q.label}</span>
            </div>
            <div class="comm-artifact-lv-row">
              <span>槽位境界 <strong>第 ${slot.state.level} 重</strong> / ${ARTIFACT_MAX_LEVEL}</span>
              <span class="comm-artifact-mult">品阶倍率 ×${q.multiplier.toFixed(2)}</span>
            </div>
            <div class="comm-artifact-bonus">${slot.bonusText}</div>
            <p class="comm-rune-desc">${slot.spec.desc}</p>
            <div class="comm-artifact-actions">
              <button type="button" class="btn-gold comm-tiny-btn" data-comm-art-reinforce="${slot.spec.id}" ${slot.canReinforce ? '' : 'disabled'}>
                ${reinforceTxt}
              </button>
              <button type="button" class="${slot.canAscend ? 'btn-gold' : 'btn-outline'} comm-tiny-btn" data-comm-art-ascend="${slot.spec.id}" ${slot.canAscend ? '' : 'disabled'}>
                ${ascendTxt}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="comm-artifacts-wrap">
        <div class="comm-seven-banner">
          <div>
            <h3>🗡️ 六大本命法宝 · 槽位无损继承</h3>
            <p class="comm-sub">强化重数永久绑定装备槽位，突破至五/十/十五/二十/二十五/三十重可升品跃阶（凡→灵→玄→地→天→鸿蒙→混沌），跨局稳固战力底盘！</p>
          </div>
          <div class="comm-codex-kpis">
            <span class="comm-res-chip">📐 法宝图纸 <strong>${snap.blueprints}</strong></span>
            <span class="comm-res-chip">⚔️ 法宝战力 <strong>+${b.powerScore}</strong></span>
          </div>
        </div>
        ${summaryHtml}
        <div class="comm-artifact-grid">${cardsHtml}</div>
      </div>
    `;
  }

  // -------------------- Tab 8: 🏯 秘境试炼（灵脉矿洞 + 通天剑塔） --------------------

  private buildDungeonsTabHtml(): string {
    const snap = dungeonStore.getSnapshot();
    const canAdMine = snap.mineAdLeft > 0 && platform.canShowAd('free_gacha_daily').allowed;
    const canAdSweep = snap.towerHighestFloor > 0 && snap.towerAdSweepLeft > 0 && platform.canShowAd('patrol_fast_claim').allowed;
    const nextFloor = snap.towerNextSpec;
    const hasLauncher = Boolean(this.callbacks.onStartDungeon);

    return `
      <div class="comm-dungeons-layout">
        <div class="comm-card comm-dungeon-card">
          <div class="comm-card-head">
            <div>
              <h3>⛏️ 灵脉矿洞 · 限时狂潮挖矿</h3>
              <p class="comm-sub">${MINE_DURATION_SEC} 秒极速割草解压秘境！矿妖不伤护山大阵，全力清怪狂爆灵石、法宝图纸与道纹碎片。</p>
            </div>
            <span class="comm-rate-badge">最高斩妖 ${snap.mineBestKills}</span>
          </div>

          <div class="comm-dungeon-meta">
            <span>🕒 限时：<strong>${MINE_DURATION_SEC} 秒</strong></span>
            <span>💎 产出：<strong>高额灵石 + 法宝图纸 + 碎片</strong></span>
            <span>📅 今日免费剩余：<strong>${snap.mineFreeLeft}/${snap.mineFreeMax} 次</strong></span>
          </div>

          <div class="comm-fast-btns">
            <button type="button" class="btn-gold comm-action-full" id="btn-comm-mine-free" ${snap.mineFreeLeft > 0 ? '' : 'disabled'}>
              ${
                snap.mineFreeLeft > 0
                  ? `⛏️ 免费入矿狂刷灵石（剩余 ${snap.mineFreeLeft}/${snap.mineFreeMax} 次）`
                  : '今日免费灵脉矿洞次数已用完'
              }
            </button>
            <button type="button" class="btn-outline comm-action-full" id="btn-comm-mine-ad" ${canAdMine ? '' : 'disabled'}>
              ${
                canAdMine
                  ? `📺 观礼额外入矿一次（今日剩余 ${snap.mineAdLeft}/${snap.mineAdMax} 次）`
                  : '今日观礼加试矿洞已用尽'
              }
            </button>
          </div>
          ${!hasLauncher ? `<div class="comm-rule-note">提示：主战入口接入后点击即可直飞矿洞战场。</div>` : ''}
        </div>

        <div class="comm-card comm-dungeon-card">
          <div class="comm-card-head">
            <div>
              <h3>🗼 通天剑塔 · 五十层战力天梯</h3>
              <p class="comm-sub">每层 ${TOWER_FLOOR_DURATION_SEC} 秒精锐试炼，逢五层镇塔大妖首通必掉地阶/天阶高品道纹与洗髓露！已通层数每日可一键扫荡。</p>
            </div>
            <span class="comm-rate-badge">已通第 ${snap.towerHighestFloor}/${snap.towerMaxFloor} 层</span>
          </div>

          <div class="comm-tower-preview">
            <div class="comm-tower-floor-title">
              <strong>${nextFloor.title}</strong>
              ${
                nextFloor.isMilestoneFloor
                  ? `<span class="comm-milestone-tag">🎁 首通必得${nextFloor.milestoneRuneTier === 'orange' ? '天阶橙纹' : '地阶紫纹'} + 洗髓露 ×2</span>`
                  : `<span class="comm-tower-sub">精锐妖将 ×${nextFloor.eliteCount} · 气血倍率 ×${nextFloor.enemyHpMult}</span>`
              }
            </div>
            <div class="comm-fast-preview">
              <span>💎 首通灵石 +<strong>${nextFloor.clearStones}</strong></span>
              <span>📐 法宝图纸 +<strong>${nextFloor.clearBlueprints}</strong></span>
            </div>
          </div>

          <div class="comm-fast-btns">
            <button type="button" class="btn-gold comm-action-full" id="btn-comm-tower-challenge">
              ⚔️ 登塔挑战 · 第 ${snap.towerNextFloor} 层
            </button>
            <div class="comm-sweep-row">
              <button type="button" class="btn-outline comm-tiny-btn" id="btn-comm-tower-sweep-free" ${snap.towerHighestFloor > 0 && snap.towerFreeSweepLeft > 0 ? '' : 'disabled'}>
                ${
                  snap.towerHighestFloor <= 0
                    ? '通关首层后解锁免费扫荡'
                    : snap.towerFreeSweepLeft > 0
                      ? `✨ 免费一键扫荡（💎+${snap.towerSweepPreview.stones} · 📐+${snap.towerSweepPreview.blueprints}）`
                      : '今日免费扫荡已领取'
                }
              </button>
              <button type="button" class="btn-outline comm-tiny-btn" id="btn-comm-tower-sweep-ad" ${canAdSweep ? '' : 'disabled'}>
                ${
                  canAdSweep
                    ? `📺 观礼再扫一次（剩余 ${snap.towerAdSweepLeft}/${snap.towerAdSweepMax}）`
                    : '观礼扫荡暂不可用'
                }
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // -------------------- Tab 9: 🩺 爽点诊断（18项多巴胺与成瘾健康度） --------------------

  private buildFeelDiagnosisTabHtml(): string {
    const report = feelTelemetry.computeFeelHealthScore();
    const groups: Array<'触达节奏' | '割草峰值' | '好奇探索' | '成瘾闭环'> = [
      '触达节奏',
      '割草峰值',
      '好奇探索',
      '成瘾闭环',
    ];

    const diagHtml = report.diagnostics
      .map(
        (item) => `
          <div class="comm-diag-item is-${item.severity}">
            <strong>${item.severity === 'good' ? '✅' : item.severity === 'warn' ? '⚠️' : '🚨'} ${escapeHtml(item.title)}</strong>
            <p>${escapeHtml(item.suggestion)}</p>
          </div>
        `
      )
      .join('');

    const groupsHtml = groups
      .map((grp) => {
        const items = report.metrics.filter((m) => m.group === grp);
        const cards = items
          .map((m) => {
            const lamp =
              m.status === 'green'
                ? '绿线达标'
                : m.status === 'warn'
                  ? '关注观察'
                  : m.status === 'red'
                    ? '偏离预警'
                    : '待采样';
            return `
              <div class="comm-feel-metric is-${m.status}">
                <div class="comm-feel-mhead">
                  <span>${escapeHtml(m.name)}</span>
                  <span class="comm-feel-lamp">${lamp}</span>
                </div>
                <strong class="comm-feel-mval">${escapeHtml(m.valueText)}</strong>
                <small class="comm-feel-mtarget">${escapeHtml(m.targetText)}</small>
              </div>
            `;
          })
          .join('');
        return `
          <div class="comm-feel-section">
            <h4 class="comm-feel-group-title">✦ ${grp}</h4>
            <div class="comm-feel-grid">${cards}</div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="comm-feel-wrap">
        <div class="comm-feel-hero">
          <div class="comm-feel-score-ring">
            <div class="comm-feel-score-num">${report.score}</div>
            <div class="comm-feel-score-grade">综合评级 · ${report.grade}</div>
          </div>
          <div class="comm-feel-hero-info">
            <h3>🩺 心流与爽点量化诊断（十八项核心指标）</h3>
            <p class="comm-sub">
              实时监测破封节奏、三秒斩妖峰值、因果多跳、奇遇探索与跨局复仇延迟。
              当前会话已战 <strong>${report.session.runsInSession}</strong> 局 · 历史存档 <strong>${report.historyCount}</strong> 局。
            </p>
            <div class="comm-feel-diag-list">${diagHtml}</div>
          </div>
          <button type="button" class="btn-outline comm-tiny-btn" id="btn-comm-feel-clear">清空采样历史</button>
        </div>
        ${groupsHtml}
      </div>
    `;
  }

  // ==================== 5. 事件绑定 ====================

  private bindHubEvents(): void {
    this.modalWrap.querySelector('#comm-hub-close')?.addEventListener('click', () => {
      this.closeCurrentModal();
    });

    const openRefillFromHub = (e: Event) => {
      e.stopPropagation();
      const prevClose = this.closeCallbackOverride ?? undefined;
      const returnTab = this.activeTab;
      this.openStaminaRefillModal({
        onClose: () => this.openCommercialHubModal(returnTab, prevClose),
      });
    };
    this.modalWrap.querySelector('[data-comm-open-stamina]')?.addEventListener('click', openRefillFromHub);
    this.modalWrap.querySelector('[data-comm-stamina-pill]')?.addEventListener('click', openRefillFromHub);

    this.modalWrap.querySelectorAll('[data-comm-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.getAttribute('data-comm-tab') as CommercialHubTab | null;
        if (!nextTab || nextTab === this.activeTab) return;
        this.activeTab = nextTab;
        this.renderHub();
        this.restartHubLiveTimer();
      });
    });

    // Shared Ad Milestone claim buttons (work both in patrol tab and ad_milestone tab)
    this.modalWrap.querySelectorAll('[data-comm-claim-ms]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.getAttribute('data-readonly') === '1') return;
        const id = btn.getAttribute('data-comm-claim-ms') as 'ad_ms_3' | 'ad_ms_6' | 'ad_ms_10' | null;
        if (!id) return;
        const res = progression.claimAdMilestone(id);
        if (!res.ok) {
          this.callbacks.onShowToast('尚未达到该档天道赐福观礼次数');
          return;
        }
        sfx.playBreakthrough();
        platform.vibrate('medium');
        this.notifyBonusChanged();
        const runeText = res.grantedRunes.length > 0 ? ` · 道纹 ×${res.grantedRunes.length}` : '';
        this.callbacks.onShowToast(
          `✨ 领取天道赐福！灵石 +${res.stonesGained} · 洗髓露 +${res.reforgeDewGained}${runeText}`
        );
        this.renderHub();
      });
    });

    // Patrol tab actions
    this.modalWrap.querySelector('#btn-comm-patrol-claim')?.addEventListener('click', () => {
      const res = staminaPatrol.claimPatrol(this.resolveHighestStage());
      if (!res.ok) {
        this.callbacks.onShowToast('洞府聚灵尚浅，稍候片刻即可收取');
        return;
      }
      sfx.playBreakthrough();
      platform.vibrate('medium');
      this.notifyBonusChanged();
      const extras = [
        res.runeShardsGained > 0 ? `道纹碎片 +${res.runeShardsGained}` : '',
        res.reforgeDewGained > 0 ? `洗髓露 +${res.reforgeDewGained}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      this.callbacks.onShowToast(`⛰️ 洞府收菜成功！灵石 +${res.stonesGained}${extras ? ` · ${extras}` : ''}`);
      this.renderHub();
    });

    this.modalWrap.querySelector('#btn-comm-fast-free')?.addEventListener('click', () => {
      const res = staminaPatrol.fastClaimPatrol('free', this.resolveHighestStage());
      if (!res.ok) {
        this.callbacks.onShowToast('今日免费快速闭关已领取');
        return;
      }
      sfx.playBreakthrough();
      platform.vibrate('medium');
      this.notifyBonusChanged();
      this.callbacks.onShowToast(
        `⚡ 快速闭关圆满！立得灵石 +${res.stonesGained} · 道纹碎片 +${res.runeShardsGained}`
      );
      this.renderHub();
    });

    this.modalWrap.querySelector('#btn-comm-fast-ad')?.addEventListener('click', async () => {
      const ok = await this.watchCommercialAd('patrol_fast_claim', '洞府快速闭关四小时收益');
      if (!ok) {
        this.callbacks.onShowToast('未完成观礼，暂未领取快速闭关收益');
        return;
      }
      const res = staminaPatrol.fastClaimPatrol('ad', this.resolveHighestStage());
      if (!res.ok) {
        this.callbacks.onShowToast('今日观礼快速闭关次数已达上限');
        this.renderHub();
        return;
      }
      sfx.playBreakthrough();
      platform.vibrate('medium');
      this.notifyBonusChanged();
      this.callbacks.onShowToast(
        `⚡ 观礼闭关圆满！灵石 +${res.stonesGained} · 碎片 +${res.runeShardsGained} · 洗髓露 +${res.reforgeDewGained}`
      );
      this.renderHub();
    });

    // Runes tab actions
    this.modalWrap.querySelectorAll('[data-comm-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = btn.getAttribute('data-comm-slot') as RuneSlotId | 'all' | null;
        if (!slot) return;
        this.selectedRuneSlot = slot;
        this.renderHub();
      });
    });

    this.modalWrap.querySelector('#btn-comm-toggle-odds')?.addEventListener('click', () => {
      this.showOddsPanel = !this.showOddsPanel;
      this.renderHub();
    });

    this.modalWrap.querySelector('#btn-comm-auto-equip')?.addEventListener('click', () => {
      const changed = runeStore.autoEquipBest();
      this.notifyBonusChanged();
      this.callbacks.onShowToast(changed > 0 ? `✨ 已自动为您镶嵌最优高阶道纹！` : '当前已为最优道纹方案');
      this.renderHub();
    });

    this.modalWrap.querySelector('#btn-comm-chest-free')?.addEventListener('click', () => {
      const res = runeStore.openRuneChest('free');
      if (!res.ok || !res.rune) {
        this.callbacks.onShowToast('今日免费道纹宝匣已领取');
        return;
      }
      this.announceChestResult(res.rune, res.bonusDew);
      this.renderHub();
    });

    this.modalWrap.querySelector('#btn-comm-chest-ad')?.addEventListener('click', async () => {
      const ok = await this.watchCommercialAd('free_gacha_daily', '开启观礼寻宝道纹匣');
      if (!ok) {
        this.callbacks.onShowToast('未完成观礼，暂未开启道纹宝匣');
        return;
      }
      const res = runeStore.openRuneChest('ad');
      if (!res.ok || !res.rune) {
        this.callbacks.onShowToast('今日观礼道纹宝匣已达上限');
        this.renderHub();
        return;
      }
      this.announceChestResult(res.rune, res.bonusDew);
      this.renderHub();
    });

    this.modalWrap.querySelector('#btn-comm-chest-craft')?.addEventListener('click', () => {
      const res = runeStore.openRuneChest('shard_craft');
      if (!res.ok || !res.rune) {
        this.callbacks.onShowToast(`道纹碎片不足，需 ${SHARDS_PER_CRAFT} 枚碎片方可凝炼`);
        return;
      }
      this.announceChestResult(res.rune, res.bonusDew);
      this.renderHub();
    });

    this.modalWrap.querySelector('#btn-comm-merge-all')?.addEventListener('click', () => {
      const created = runeStore.mergeAllPossible();
      if (created.length === 0) {
        this.callbacks.onShowToast('暂无可五合一升阶的道纹组合');
        return;
      }
      sfx.playBreakthrough();
      platform.vibrate('heavy');
      this.notifyBonusChanged();
      const top = created[0];
      this.callbacks.onShowToast(
        `🌟 五合一合成成功！共晋升 ${created.length} 枚高阶道纹（含 ${RUNE_TIERS[top.tier].label}·${RUNE_AFFIX_SPECS[top.affix].name}）`
      );
      this.renderHub();
    });

    this.modalWrap.querySelectorAll('[data-comm-merge-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = btn.getAttribute('data-comm-merge-slot') as RuneSlotId | null;
        const tier = btn.getAttribute('data-comm-merge-tier') as RuneTier | null;
        if (!slot || !tier) return;
        const res = runeStore.mergeFiveToOne(slot, tier);
        if (!res.ok || !res.createdRune) {
          this.callbacks.onShowToast('同部位同阶未镶嵌道纹不足五枚');
          return;
        }
        sfx.playBreakthrough();
        platform.vibrate('heavy');
        this.notifyBonusChanged();
        const r = res.createdRune;
        this.callbacks.onShowToast(
          `🌟 跃升成功！炼成【${RUNE_TIERS[r.tier].label}】${RUNE_SLOT_MAP[r.slot].shortName}·${RUNE_AFFIX_SPECS[r.affix].name}`
        );
        this.renderHub();
      });
    });

    this.modalWrap.querySelectorAll('[data-comm-rune-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-comm-rune-toggle');
        if (!id) return;
        const target = runeStore.getSnapshot().runes.find((r) => r.id === id);
        if (!target) return;
        const res = target.equipped ? runeStore.unequipRune(id) : runeStore.equipRune(id);
        if (!res.ok) {
          this.callbacks.onShowToast(
            res.reason === 'slot_full' ? `该法宝部位已镶满 ${MAX_SOCKETS_PER_SLOT} 枚道纹，请先卸下一枚` : '道纹操作失败'
          );
          return;
        }
        platform.vibrate('light');
        this.notifyBonusChanged();
        this.callbacks.onShowToast(target.equipped ? '已卸下道纹' : '✨ 道纹镶嵌成功，战力已即时生效！');
        this.renderHub();
      });
    });

    this.modalWrap.querySelectorAll('[data-comm-rune-reforge]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-comm-rune-reforge');
        if (!id) return;
        const res = runeStore.reforgeRune(id);
        if (!res.ok || !res.rune) {
          this.callbacks.onShowToast('洗髓露不足，可通过闭关、道纹匣或天道赐福获取');
          return;
        }
        sfx.playBreakthrough();
        platform.vibrate('medium');
        this.notifyBonusChanged();
        const affixSpec = RUNE_AFFIX_SPECS[res.rune.affix];
        this.callbacks.onShowToast(
          `💧 洗髓重铸完成！新词条：【${affixSpec.name} ${affixSpec.formatValue(res.rune.value)}】`
        );
        this.renderHub();
      });
    });

    // Seven-Day tab actions
    this.modalWrap.querySelectorAll('[data-comm-claim-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const day = Number(btn.getAttribute('data-comm-claim-day'));
        if (!Number.isFinite(day)) return;
        const res = progression.claimSevenDayReward(day);
        if (!res.ok) {
          this.callbacks.onShowToast(res.reason === 'locked' ? '累计登录天数尚未达标' : '该日飞升礼已领取');
          return;
        }
        sfx.playBreakthrough();
        platform.vibrate('heavy');
        this.notifyBonusChanged();
        const runeTxt = res.grantedRune
          ? ` · 获赠【${RUNE_TIERS[res.grantedRune.tier].shortLabel}·${RUNE_AFFIX_SPECS[res.grantedRune.affix].name}】`
          : '';
        this.callbacks.onShowToast(`🎁 第 ${day} 日飞升礼领取成功！灵石 +${res.stonesGained}${runeTxt}`);
        this.renderHub();
      });
    });

    // Codex tab actions
    this.modalWrap.querySelectorAll('[data-comm-codex-pin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-comm-codex-pin');
        if (!id) return;
        const already = spellCodex.getPinnedId() === id;
        spellCodex.setPinnedSpell(already ? null : id);
        this.notifyBonusChanged();
        if (!already) {
          this.callbacks.onEquipCodexSpell?.(id);
          this.callbacks.onShowToast('⭐ 已设为本命神通！下次出战将自动携带护道');
        } else {
          this.callbacks.onShowToast('已取消本命神通绑定');
        }
        this.renderHub();
      });
    });

    this.modalWrap.querySelectorAll('[data-comm-codex-star]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-comm-codex-star');
        if (!id) return;
        const res = spellCodex.upgradeSpellStar(id);
        if (!res.ok) {
          this.callbacks.onShowToast(
            res.reason === 'max_star' ? '✨ 该神通已臻五星圆满！' : '悟道残页不足，可分解多余神通或领取飞升礼获取'
          );
          return;
        }
        sfx.playBreakthrough();
        platform.vibrate('heavy');
        this.notifyBonusChanged();
        const echoNote = res.echoChance > 0 ? ` · 双倍回响 ${Math.round(res.echoChance * 100)}%` : '';
        this.callbacks.onShowToast(`✨ 本命神通淬炼至 ${res.newStarLevel} 星！${echoNote}`);
        this.renderHub();
      });
    });

    this.modalWrap.querySelectorAll('[data-comm-codex-salvage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-comm-codex-salvage');
        if (!id) return;
        const res = spellCodex.salvageSpell(id);
        if (!res.ok) return;
        platform.vibrate('light');
        this.notifyBonusChanged();
        this.callbacks.onShowToast(`🔨 《${res.removedName ?? '神通'}》已化灵，获得悟道残页 +${res.fragmentsGained}`);
        this.renderHub();
      });
    });

    // Artifacts tab actions
    this.modalWrap.querySelectorAll('[data-comm-art-reinforce]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = btn.getAttribute('data-comm-art-reinforce') as ArtifactSlotId | null;
        if (!slot) return;
        const res = artifactStore.reinforceSlot(slot);
        if (!res.ok) {
          const msg =
            res.reason === 'max_level'
              ? '✨ 该法宝槽位已达三十重圆满！'
              : res.reason === 'insufficient_blueprints'
                ? '📐 法宝图纸不足，可前往灵脉矿洞或通天剑塔获取！'
                : '💎 宗门灵石不足，可通过闭关或关卡斩妖获取！';
          this.callbacks.onShowToast(msg);
          return;
        }
        sfx.playBreakthrough();
        platform.vibrate('medium');
        feelTelemetry.recordMetaUpgradeBetweenRuns();
        this.notifyBonusChanged();
        this.callbacks.onShowToast(`🗡️ 法宝槽位强化至第 ${res.newLevel} 重！战力即时生效`);
        this.renderHub();
      });
    });

    this.modalWrap.querySelectorAll('[data-comm-art-ascend]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = btn.getAttribute('data-comm-art-ascend') as ArtifactSlotId | null;
        if (!slot) return;
        const res = artifactStore.ascendSlot(slot);
        if (!res.ok) {
          const msg =
            res.reason === 'level_too_low'
              ? '请先提升该槽位强化重数以解锁下一品阶'
              : res.reason === 'insufficient_blueprints'
                ? '📐 法宝图纸不足，无法完成升品突破'
                : res.reason === 'insufficient_stones'
                  ? '💎 宗门灵石不足，无法完成升品突破'
                  : '✨ 该法宝已登混沌至宝之巅！';
          this.callbacks.onShowToast(msg);
          return;
        }
        sfx.playBreakthrough();
        platform.vibrate('heavy');
        feelTelemetry.recordMetaUpgradeBetweenRuns();
        this.notifyBonusChanged();
        this.callbacks.onShowToast('🌟 法宝升品大成！基础倍率大幅跃升！');
        this.renderHub();
      });
    });

    // Dungeons tab actions
    this.modalWrap.querySelector('#btn-comm-mine-free')?.addEventListener('click', () => {
      const entry = dungeonStore.consumeMineEntry('free');
      if (!entry.ok) {
        this.callbacks.onShowToast('今日免费灵脉矿洞次数已用完');
        return;
      }
      this.notifyBonusChanged();
      if (this.callbacks.onStartDungeon) {
        this.closeCurrentModal();
        this.callbacks.onStartDungeon('mine');
      } else {
        this.callbacks.onShowToast('⛏️ 已扣除一次矿洞次数，主战场接入后即可直飞开挖！');
        this.renderHub();
      }
    });

    this.modalWrap.querySelector('#btn-comm-mine-ad')?.addEventListener('click', async () => {
      const ok = await this.watchCommercialAd('free_gacha_daily', '观礼额外开启灵脉矿洞试炼');
      if (!ok) {
        this.callbacks.onShowToast('未完成观礼，暂未开启额外矿洞入场');
        return;
      }
      const entry = dungeonStore.consumeMineEntry('ad');
      if (!entry.ok) {
        this.callbacks.onShowToast('今日观礼矿洞入场次数已达上限');
        this.renderHub();
        return;
      }
      this.notifyBonusChanged();
      if (this.callbacks.onStartDungeon) {
        this.closeCurrentModal();
        this.callbacks.onStartDungeon('mine');
      } else {
        this.callbacks.onShowToast('⛏️ 观礼入矿已就绪！');
        this.renderHub();
      }
    });

    this.modalWrap.querySelector('#btn-comm-tower-challenge')?.addEventListener('click', () => {
      const floor = dungeonStore.getSnapshot().towerNextFloor;
      if (this.callbacks.onStartDungeon) {
        this.closeCurrentModal();
        this.callbacks.onStartDungeon('tower', floor);
      } else {
        this.callbacks.onShowToast(`🗼 通天剑塔第 ${floor} 层挑战就绪，主战场接入后即可登塔！`);
      }
    });

    this.modalWrap.querySelector('#btn-comm-tower-sweep-free')?.addEventListener('click', () => {
      const res = dungeonStore.sweepTower('free');
      if (!res.ok) {
        this.callbacks.onShowToast(
          res.reason === 'no_cleared_floor' ? '请先通关通天剑塔第一层后再使用扫荡' : '今日免费扫荡已领取'
        );
        return;
      }
      sfx.playBreakthrough();
      platform.vibrate('medium');
      this.notifyBonusChanged();
      this.callbacks.onShowToast(
        `🗼 扫荡第 1–${res.floorsSwept} 层圆满！灵石 +${res.stonesGained} · 图纸 +${res.blueprintsGained} · 碎片 +${res.runeShardsGained}`
      );
      this.renderHub();
    });

    this.modalWrap.querySelector('#btn-comm-tower-sweep-ad')?.addEventListener('click', async () => {
      const ok = await this.watchCommercialAd('patrol_fast_claim', '观礼扫荡通天剑塔已通层数');
      if (!ok) {
        this.callbacks.onShowToast('未完成观礼，暂未扫荡通天剑塔');
        return;
      }
      const res = dungeonStore.sweepTower('ad');
      if (!res.ok) {
        this.callbacks.onShowToast('今日观礼扫荡次数已用完');
        this.renderHub();
        return;
      }
      sfx.playBreakthrough();
      platform.vibrate('medium');
      this.notifyBonusChanged();
      this.callbacks.onShowToast(
        `🗼 观礼扫荡圆满！灵石 +${res.stonesGained} · 图纸 +${res.blueprintsGained} · 碎片 +${res.runeShardsGained}`
      );
      this.renderHub();
    });

    // Feel diagnosis tab actions
    this.modalWrap.querySelector('#btn-comm-jump-feel')?.addEventListener('click', () => {
      this.activeTab = 'feel';
      this.renderHub();
      this.restartHubLiveTimer();
    });

    this.modalWrap.querySelector('#btn-comm-feel-clear')?.addEventListener('click', () => {
      feelTelemetry.clearHistory();
      this.callbacks.onShowToast('🩺 爽点采样历史记录已清空');
      this.renderHub();
    });

    // Telemetry tab actions
    this.modalWrap.querySelector('#btn-comm-reset-telemetry')?.addEventListener('click', () => {
      platform.resetTelemetry();
      this.callbacks.onShowToast('📊 观礼统计计数已重置');
      this.renderHub();
    });

    this.modalWrap.querySelector('#btn-comm-clear-bi')?.addEventListener('click', () => {
      analytics.clear();
      this.callbacks.onShowToast('📜 天机事件缓存已清空');
      this.renderHub();
    });
  }

  private announceChestResult(rune: RuneItem, bonusDew: number): void {
    sfx.playBreakthrough();
    platform.vibrate(RUNE_TIERS[rune.tier].rankIndex >= 2 ? 'heavy' : 'medium');
    this.notifyBonusChanged();
    const tierSpec = RUNE_TIERS[rune.tier];
    const slotSpec = RUNE_SLOT_MAP[rune.slot];
    const affixSpec = RUNE_AFFIX_SPECS[rune.affix];
    const dewNote = bonusDew > 0 ? ` · 附赠洗髓露 ×${bonusDew}` : '';
    this.callbacks.onShowToast(
      `🔮 获得【${tierSpec.label}】${slotSpec.shortName}·${affixSpec.name} (${affixSpec.formatValue(rune.value)})${dewNote}`
    );
  }
}
