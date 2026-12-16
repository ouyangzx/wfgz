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
import { formatChineseNumber } from './core/balanceFormulas';
import {
  CODEX_HYBRIDIZE_STONE_COST,
  CODEX_MAX_STAR_LEVEL,
  getCodexStarDamageMult,
  getCodexStarEchoChance,
  getCodexStarUpCost,
  getSpellSalvageFragments,
  spellCodex,
} from './core/codex';
import { feelTelemetry } from './core/feelTelemetry';
import { sectMeta } from './core/sectMeta';
import { buildShareUrl, decodeSpellSeed, encodeSpellSeed } from './core/seedCodec';
import {
  ARTIFACT_MAX_LEVEL,
  ArtifactSlotId,
  artifactStore,
} from './meta/artifacts';
import {
  BEAST_ASSIST_AURA_RATIO,
  BEAST_BOND_TIERS,
  BEAST_GACHA_ODDS,
  BEAST_MAX_ASSISTS,
  BEAST_MAX_STAR,
  BEAST_PITY_HEAVEN,
  BEAST_PITY_HONGMENG,
  BEAST_SPECS,
  BEAST_UNLOCK_SHARDS,
  BeastId,
  beastStore,
} from './meta/beasts';
import {
  BOSS_TRIAL_DURATION_SEC,
  MINE_DURATION_SEC,
  TOWER_FLOOR_DURATION_SEC,
  WEEKLY_TRIAL_DURATION_SEC,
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
  | 'beasts'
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
  onStartDungeon?: (mode: 'mine' | 'tower' | 'boss_trial' | 'weekly_trial', floor?: number) => void;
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
  wave_combat_summary: '分波数值观测',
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
  private showBeastOddsPanel = false;
  private lastBeastPullSummary = '';
  private hybridSpellIdA = '';
  private hybridSpellIdB = '';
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

  private isQaDebugEnabled(): boolean {
    return Boolean(
      (import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV ||
      (globalThis as unknown as { __WANFA_QA_DEBUG__?: boolean }).__WANFA_QA_DEBUG__
    );
  }

  private resolveHighestStage(): number {
    if (this.callbacks.getHighestClearedStage) {
      return Math.max(1, Math.floor(this.callbacks.getHighestClearedStage()));
    }
    return Math.max(1, sectMeta.getHighestClearedChapter());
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

  private dismissForLaunch(): void {
    this.stopLiveTimer();
    this.modalOpen = false;
    this.closeCallbackOverride = null;
    this.modalWrap.classList.remove('active');
    this.modalWrap.innerHTML = '';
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

    const buildRefillShell = () => {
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
            <div class="comm-stamina-big" id="comm-stamina-big-val">${st.current}<span> / ${st.max}</span></div>
            <div class="comm-stamina-meta" id="comm-stamina-regen-txt">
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
        const curSt = staminaPatrol.getStaminaSnapshot();
        if (!(curSt.adRefillsLeft > 0 && platform.canShowAd('stamina_refill').allowed)) return;
        const ok = await this.watchCommercialAd('stamina_refill', `灵气丹房补给 +${STAMINA_AD_REFILL_AMOUNT} 灵气`);
        if (!ok) {
          this.callbacks.onShowToast('未完成观礼，暂未获得灵气补给');
          return;
        }
        const res = staminaPatrol.claimAdRefill();
        if (!res.ok) {
          this.callbacks.onShowToast('今日灵气观礼次数已用尽');
          patchRefillDynamic();
          return;
        }
        sfx.playBreakthrough();
        platform.vibrate('medium');
        this.notifyBonusChanged();
        this.callbacks.onShowToast(`🫧 灵气充盈！获得 +${res.granted} 灵气（当前 ${res.current}）`);
        if (opts?.onRefilled) {
          opts.onRefilled();
        } else {
          patchRefillDynamic();
        }
      });
    };

    const patchRefillDynamic = () => {
      if (!this.modalOpen || !this.modalWrap.querySelector('#comm-stamina-modal')) return;
      const st = staminaPatrol.getStaminaSnapshot();
      const canAd = st.adRefillsLeft > 0 && platform.canShowAd('stamina_refill').allowed;
      const bigEl = this.modalWrap.querySelector('#comm-stamina-big-val');
      if (bigEl) bigEl.innerHTML = `${st.current}<span> / ${st.max}</span>`;
      const regenEl = this.modalWrap.querySelector('#comm-stamina-regen-txt');
      if (regenEl) {
        regenEl.innerHTML =
          st.nextRegenSec > 0
            ? `每六分钟自动恢复一点灵气 · 下次恢复 <strong>${formatDurationClock(st.nextRegenSec)}</strong>`
            : '当前灵气已满，可直接镇守山门！';
      }
      const adBtn = this.modalWrap.querySelector('#btn-comm-stamina-ad') as HTMLButtonElement | null;
      if (adBtn) {
        adBtn.disabled = !canAd;
        adBtn.textContent = canAd
          ? `📺 观礼天道赐福 · 立得 +${STAMINA_AD_REFILL_AMOUNT} 灵气（今日剩余 ${st.adRefillsLeft}/${st.adRefillsMax} 次）`
          : '今日灵气观礼补给已达上限，请明日再来或静候自然恢复';
      }
    };

    buildRefillShell();
    this.liveTimer = window.setInterval(patchRefillDynamic, 1000);
  }

  // ==================== 2. 独立快捷入口（委托统一商道仙阁弹窗） ====================

  public openPatrolModal(onClose?: () => void): void {
    this.openCommercialHubModal('patrol', onClose);
  }

  public openArtifactsModal(onClose?: () => void): void {
    this.openCommercialHubModal('artifacts', onClose);
  }

  public openBeastsModal(onClose?: () => void): void {
    this.openCommercialHubModal('beasts', onClose);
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
    const qaDebug = this.isQaDebugEnabled();
    this.activeTab =
      !qaDebug && (initialTab === 'feel' || initialTab === 'telemetry') ? 'patrol' : initialTab;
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
    const beastSnap = beastStore.getSnapshot();
    const blueprints = artifactStore.getBlueprints();
    const patrolDots = staminaPatrol.getRedDotCount(this.resolveHighestStage());
    const artifactDots = artifactStore.getRedDotCount();
    const beastDots = beastStore.getRedDotCount();
    const runeDots = runeStore.getRedDotCount();
    const dungeonDots = dungeonStore.getRedDotCount();
    const sevenDots = progression.getSevenDaySnapshot().unclaimedCount;
    const msDots = progression.getAdMilestoneSnapshot().unclaimedCount;
    const metaBonuses = computeAllMetaBonuses();

    const qaDebug = this.isQaDebugEnabled();
    if (!qaDebug && (this.activeTab === 'feel' || this.activeTab === 'telemetry')) {
      this.activeTab = 'patrol';
    }

    const tabs: Array<{ id: CommercialHubTab; icon: string; label: string; dot: number }> = [
      { id: 'patrol', icon: '⛰️', label: '洞府闭关', dot: patrolDots },
      { id: 'artifacts', icon: '🗡️', label: '本命法宝', dot: artifactDots },
      { id: 'beasts', icon: '🐾', label: '护法灵兽', dot: beastDots },
      { id: 'runes', icon: '🔮', label: '灵脉道纹', dot: runeDots },
      { id: 'dungeons', icon: '🏯', label: '秘境试炼', dot: dungeonDots },
      { id: 'seven_day', icon: '🎁', label: '七日飞升', dot: sevenDots },
      { id: 'ad_milestone', icon: '✨', label: '天道赐福', dot: msDots },
      { id: 'codex', icon: '📜', label: '本命藏经', dot: 0 },
      ...(qaDebug
        ? [
            { id: 'feel' as CommercialHubTab, icon: '🩺', label: '爽点诊断', dot: 0 },
            { id: 'telemetry' as CommercialHubTab, icon: '📊', label: '天机数据', dot: 0 },
          ]
        : []),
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
      case 'beasts':
        bodyHtml = this.buildBeastsTabHtml();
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
            <h2>🏯 宗门仙阁 <span class="comm-power-pill">⚔️ 综合战力 ${formatChineseNumber(metaBonuses.combatPower)}</span></h2>
          </div>
          <div class="comm-resource-strip">
            <span class="comm-res-chip">💎 灵石 <strong>${availStones}</strong></span>
            <span class="comm-res-chip">📐 图纸 <strong>${blueprints}</strong></span>
            <span class="comm-res-chip">🧧 祈愿符 <strong>${beastSnap.talismans}</strong></span>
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
        <span class="comm-affix-chip ${bonuses.critPercentHp > 0 ? 'lit' : ''}">💥 暴击百伤 ${(bonuses.critPercentHp * 100).toFixed(1)}%</span>
        <span class="comm-affix-chip ${bonuses.frostPercentHp > 0 ? 'lit' : ''}">❄️ 玄冰蚀骨 ${(bonuses.frostPercentHp * 100).toFixed(1)}%/秒</span>
        <span class="comm-affix-chip ${bonuses.bossShieldShred > 0 ? 'lit' : ''}">🔨 破罡削盾 +${Math.round(bonuses.bossShieldShred * 100)}%</span>
        <span class="comm-affix-chip ${bonuses.counterAmp > 0 ? 'lit' : ''}">☯️ 五行克制 +${Math.round(bonuses.counterAmp * 100)}%</span>
        <span class="comm-affix-chip ${bonuses.reactionCdrSec > 0 ? 'lit' : ''}">🌊 因果回流 -${bonuses.reactionCdrSec.toFixed(2)}秒</span>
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
          <button type="button" class="${r.equipped ? 'btn-outline' : 'btn-gold'} comm-tiny-btn" data-comm-rune-toggle="${escapeHtml(r.id)}">
            ${r.equipped ? '卸下' : '镶嵌'}
          </button>
          <button type="button" class="btn-outline comm-tiny-btn" data-comm-rune-reforge="${escapeHtml(r.id)}" ${canReforge ? '' : 'disabled'} title="消耗洗髓露重铸词条">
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
        if (s.guaranteedBeastId) {
          const bSpec = BEAST_SPECS[s.guaranteedBeastId];
          const alreadyOwned = Boolean(beastStore.getSnapshot().beasts.find((b) => b.spec.id === s.guaranteedBeastId)?.state.owned);
          rewardsList.push(`${bSpec.icon} ${bSpec.tierLabel}·${bSpec.name}${alreadyOwned ? '（已拥有转精魄×20）' : ''}`);
        }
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
            <p class="comm-sub">已累计登录 <strong>${snap.loginDayCount}</strong> 日 · 次日赠天阶玄冰白虎，第三日赠紫阶先手天雷，第七日赠天阶缩地成寸！</p>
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

  // -------------------- Tab 5: 本命神通藏经阁（含双神通杂交炼丹 & 玉简偷学） --------------------

  private buildCodexTabHtml(): string {
    const entries = spellCodex.list();
    const pinnedId = spellCodex.getPinnedId();
    const fragments = spellCodex.getStarFragments();
    const bonuses = spellCodex.getCodexMetaBonuses();
    const availStones = artifactStore.getAvailableSpiritStones();
    const pendingTrial = spellCodex.getPendingTrialSpell();
    const preachMerits = spellCodex.getPreachMeritCount();
    const canAdHybrid = platform.canShowAd('ai_forge_spell').allowed;

    // Ensure hybrid dropdown selections point to two distinct valid entries when available
    if (entries.length >= 2) {
      if (!entries.some((e) => e.id === this.hybridSpellIdA)) {
        this.hybridSpellIdA = entries[0].id;
      }
      if (!entries.some((e) => e.id === this.hybridSpellIdB) || this.hybridSpellIdB === this.hybridSpellIdA) {
        const other = entries.find((e) => e.id !== this.hybridSpellIdA);
        this.hybridSpellIdB = other ? other.id : '';
      }
    } else {
      this.hybridSpellIdA = entries[0]?.id ?? '';
      this.hybridSpellIdB = '';
    }

    const canHybridBase = entries.length >= 2 && this.hybridSpellIdA !== '' && this.hybridSpellIdB !== '' && this.hybridSpellIdA !== this.hybridSpellIdB;
    const canHybridStones = canHybridBase && availStones >= CODEX_HYBRIDIZE_STONE_COST;

    const optionsA = entries
      .map(
        (e) =>
          `<option value="${escapeHtml(e.id)}" ${e.id === this.hybridSpellIdA ? 'selected' : ''}>${ELEMENT_META[e.primary].icon} 《${escapeHtml(e.name)}》(${renderStars(e.starLevel, 5)})</option>`
      )
      .join('');
    const optionsB = entries
      .map(
        (e) =>
          `<option value="${escapeHtml(e.id)}" ${e.id === this.hybridSpellIdB ? 'selected' : ''}>${ELEMENT_META[e.primary].icon} 《${escapeHtml(e.name)}》(${renderStars(e.starLevel, 5)})</option>`
      )
      .join('');

    const alchemyHtml = `
      <div class="comm-card comm-alchemy-card">
        <div class="comm-card-head">
          <div>
            <h3>🔥 双神通杂交炼丹炉</h3>
            <p class="comm-sub">取主脉神通之载体与轨迹，融副脉神通之属性与因果触发，开炉异变高阶「天阶神通」乃至「鸿蒙仙法」（原双神通均保留）！</p>
          </div>
          <span class="comm-rate-badge">鸿蒙异变率 28%+</span>
        </div>
        ${
          entries.length < 2
            ? `<div class="comm-merge-empty">藏经阁收录至少两门自创神通后，即可开启双神通杂交炼丹！</div>`
            : `
              <div class="comm-alchemy-row">
                <label class="comm-alchemy-field">
                  <span>主脉载体（承形与轨）</span>
                  <select id="comm-hybrid-a" class="comm-select">${optionsA}</select>
                </label>
                <span class="comm-alchemy-plus">☯️ 融合</span>
                <label class="comm-alchemy-field">
                  <span>副脉融灵（承属与因）</span>
                  <select id="comm-hybrid-b" class="comm-select">${optionsB}</select>
                </label>
              </div>
              <div class="comm-alchemy-actions">
                <button type="button" class="btn-gold comm-mini-btn" id="btn-comm-hybrid-stones" ${canHybridStones ? '' : 'disabled'}>
                  🔥 消耗 ${CODEX_HYBRIDIZE_STONE_COST} 灵石开炉炼丹
                </button>
                <button type="button" class="btn-outline comm-mini-btn" id="btn-comm-hybrid-ad" ${canHybridBase && canAdHybrid ? '' : 'disabled'}>
                  📺 观礼免费开炉杂交
                </button>
              </div>
            `
        }
      </div>
    `;

    const pendingBannerHtml = pendingTrial
      ? `
        <div class="comm-trial-ready">
          <div>
            <strong>✨ 玉简偷学已就绪：《${escapeHtml(pendingTrial.spell.name)}》</strong>
            <span class="comm-tower-sub">下次出战自动携入试用${pendingTrial.inviter ? ` · 传道者：${escapeHtml(pendingTrial.inviter)}` : ''}</span>
          </div>
          <button type="button" class="btn-gold comm-tiny-btn" id="btn-comm-trial-save">📜 永久拓印入阁</button>
        </div>
      `
      : '';

    const seedImportHtml = `
      <div class="comm-card comm-seed-card">
        <div class="comm-card-head">
          <div>
            <h3>📥 十二位玉简真言码 · 偷学试玩与传道</h3>
            <p class="comm-sub">输入道友分享的十二位玉简真言码，免耗试玩对方绝世神通，彼此切磋流派思路！</p>
          </div>
          <span class="comm-rate-badge">🏅 传道功德 ${preachMerits} 次</span>
        </div>
        <div class="comm-seed-row">
          <input type="text" id="comm-seed-input" class="comm-input" maxlength="24" placeholder="请输入十二位玉简真言码，例如 WF-XXXX-XXXX-XXXX" />
          <button type="button" class="btn-gold comm-mini-btn" id="btn-comm-seed-import">📥 参悟玉简试玩</button>
        </div>
        ${pendingBannerHtml}
      </div>
    `;

    const listHtml =
      entries.length === 0
        ? `<div class="comm-empty-box">藏经阁尚未收录自创神通。请在局内开启「悟道创法台」推演专属神通，或在上方输入道友玉简真言码偷学入阁！</div>`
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
                const jadeCode = encodeSpellSeed(entry);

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
                    <div class="comm-codex-seed-line">
                      <span>玉简码：<code>${escapeHtml(jadeCode)}</code></span>
                      <button type="button" class="btn-outline comm-seed-copy-btn" data-comm-codex-copy="${escapeHtml(entry.id)}">📋 传道复制</button>
                    </div>
                    <div class="comm-codex-actions">
                      <button type="button" class="${isPinned ? 'btn-gold' : 'btn-outline'} comm-tiny-btn" data-comm-codex-pin="${escapeHtml(entry.id)}">
                        ${isPinned ? '⭐ 当前本命神通' : '设为本命神通'}
                      </button>
                      <button type="button" class="btn-gold comm-tiny-btn" data-comm-codex-star="${escapeHtml(entry.id)}" ${canStarUp ? '' : 'disabled'}>
                        ${nextCost === null ? '已臻五星圆满' : `✨ 升星 (${nextCost}残页)`}
                      </button>
                      <button type="button" class="btn-outline comm-tiny-btn comm-danger-btn" data-comm-codex-salvage="${escapeHtml(entry.id)}">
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
        <div class="comm-codex-tools-grid">
          ${alchemyHtml}
          ${seedImportHtml}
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

    const PARAM_ZH_KEYS: Record<string, string> = {
      stage_id: '秘境',
      wave: '波次',
      result: '结局',
      duration_sec: '耗时秒',
      max_causal_combo: '最高因果',
      avg_fps: '均帧',
      p99_ms: '尾帧毫秒',
      kills: '斩妖',
      avg_hp: '均血',
      avg_htk: '均刀',
      one_shot_pct: '一刀秒%',
      overkill_pct: '溢出%',
      realized_dps: '秒伤',
      status: '判定',
      placement: '观礼点位',
      input_type: '推演方式',
      mantra_len: '口诀字数',
      rank: '品阶',
      element: '五行',
      carrier: '形态',
      share_type: '传道类型',
      inviter_id: '传道道友',
      day: '签到天数',
      milestone: '赐福档位',
      slot: '槽位',
      level: '重数',
      tier: '品级',
      rarity: '稀有度',
      source: '来源',
      amount: '数量',
      mode: '模式',
      platform: '平台',
    };
    const recentRows =
      bi.recent.length === 0
        ? `<div class="comm-empty-box">本会话暂未采集到事件记录，操作洞府、道纹或出战后将实时呈现。</div>`
        : `<div class="comm-event-stream">
            ${bi.recent
              .map((rec) => {
                const label = EVENT_ZH_LABELS[rec.event] ?? '仙途记录';
                const paramSummary = Object.entries(rec.params as Record<string, unknown>)
                  .filter(([k, v]) => v !== undefined && v !== null && k in PARAM_ZH_KEYS)
                  .slice(0, 4)
                  .map(([k, v]) => {
                    const rawVal = String(v);
                    const zhValueMap: Record<string, string> = {
                      win: '通关',
                      lose: '败北',
                      quit: '中途退阵',
                      free: '自撰',
                      preset: '典籍',
                      spell: '玉简神通',
                      web: '网页端',
                      wechat: '微信小游戏',
                      douyin: '抖音小游戏',
                      story: '主线闯关',
                      mine: '灵脉矿洞',
                      tower: '通天剑塔',
                      boss_trial: '大妖试炼',
                      weekly_trial: '天劫周赛',
                      patrol: '洞府闭关',
                      dungeon: '秘境试炼',
                      gacha: '灵兽祈愿',
                      rune: '道纹祭坛',
                      squishy: '偏脆',
                      healthy: '健康',
                      spongy: '偏硬',
                      idle: '待采',
                    };
                    let zhVal = zhValueMap[rawVal];
                    if (!zhVal && k === 'placement' && rawVal in AD_PLACEMENT_LABELS) {
                      zhVal = AD_PLACEMENT_LABELS[rawVal as AdPlacement];
                    }
                    if (!zhVal && k === 'stage_id' && /^stage_(\d+)$/.test(rawVal)) {
                      zhVal = `第${rawVal.slice(6)}章`;
                    }
                    return `${PARAM_ZH_KEYS[k]}：${zhVal ?? rawVal}`;
                  })
                  .join(' · ');
                return `
                  <div class="comm-event-row">
                    <span class="comm-event-time">${formatTimestampClock(rec.ts)}</span>
                    <span class="comm-event-name">${escapeHtml(label)}</span>
                    <span class="comm-event-params">${escapeHtml(paramSummary || '常规记录')}</span>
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
                ${this.isQaDebugEnabled() ? '<button type="button" class="btn-outline comm-tiny-btn" id="btn-comm-reset-telemetry">重置观礼计数</button>' : ''}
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
          : `✨ 已臻${ARTIFACT_MAX_LEVEL}重圆满`;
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
            <p class="comm-sub">强化重数永久绑定装备槽位，突破至六/十二/二十/三十/四十二/五十四重可升品跃阶（凡→灵→玄→地→天→鸿蒙→混沌），跨局稳固战力底盘！</p>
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

  // -------------------- Tab 7B: 🐾 护法灵兽（1主战 + 2助阵 + 40/80保底祈愿） --------------------

  private buildBeastsTabHtml(): string {
    const snap = beastStore.getSnapshot();
    const b = snap.bonuses;
    const canAdPull = snap.adPullsLeft > 0 && platform.canShowAd('free_gacha_daily').allowed;
    const assistPct = Math.round(BEAST_ASSIST_AURA_RATIO * 100);

    const primarySpec = snap.primaryBeastId ? BEAST_SPECS[snap.primaryBeastId] : null;
    const primaryState = snap.primaryBeastId
      ? snap.beasts.find((x) => x.spec.id === snap.primaryBeastId)?.state
      : null;

    const assistSlotsHtml = Array.from({ length: BEAST_MAX_ASSISTS }, (_, idx) => {
      const aid = snap.assistBeastIds[idx];
      if (!aid) {
        return `
          <div class="comm-beast-slot is-empty">
            <span class="comm-beast-slot-tag">助阵位 ${idx === 0 ? '甲' : '乙'}</span>
            <strong>虚位以待</strong>
            <small>继承 ${assistPct}% 被动光环</small>
          </div>
        `;
      }
      const sp = BEAST_SPECS[aid];
      const st = snap.beasts.find((x) => x.spec.id === aid)?.state;
      return `
        <div class="comm-beast-slot is-filled" style="--rune-color:${sp.accent}">
          <span class="comm-beast-slot-tag">助阵位 ${idx === 0 ? '甲' : '乙'}（${assistPct}%光环）</span>
          <strong>${sp.icon} ${sp.name} ${renderStars(st?.starLevel ?? 1, BEAST_MAX_STAR)}</strong>
          <small>${sp.auraName}</small>
        </div>
      `;
    }).join('');

    const oddsHtml = this.showBeastOddsPanel
      ? `
        <div class="comm-odds-box">
          <div class="comm-odds-title">📜 灵兽祈愿祭坛公示概率（含四十/八十双保底）</div>
          <div class="comm-odds-row">
            ${BEAST_GACHA_ODDS.map((o) => `<span style="color:${o.color}">${o.label} ${o.pctLabel}</span>`).join('')}
          </div>
          <div class="comm-odds-pity">
            保底法则：首次祈愿必得玄冰白虎护道；每 ${BEAST_PITY_HEAVEN} 次祈愿必出天阶整兽及以上（还差 ${snap.pityToHeaven} 抽）；每 ${BEAST_PITY_HONGMENG} 次必出鸿蒙圣兽（还差 ${snap.pityToHongmeng} 抽）；重复整兽自动转为升星精魄，集齐 ${BEAST_UNLOCK_SHARDS} 精魄亦可直接唤醒。
          </div>
        </div>
      `
      : '';

    const lastPullHtml = this.lastBeastPullSummary
      ? `<div class="comm-beast-pull-banner">${escapeHtml(this.lastBeastPullSummary)}</div>`
      : '';

    const bondChipsHtml = BEAST_BOND_TIERS.map((tier) => {
      const lit = b.ownedCount >= tier.requiredOwned;
      return `<span class="comm-affix-chip ${lit ? 'lit' : ''}" title="${escapeHtml(tier.desc)}">${lit ? '✨' : '🔒'} ${tier.name}（${Math.min(b.ownedCount, tier.requiredOwned)}/${tier.requiredOwned}）</span>`;
    }).join('');

    const cardsHtml = snap.beasts
      .map((entry) => {
        const sp = entry.spec;
        const st = entry.state;
        const tierColor = sp.tier === 'hongmeng' ? '#fb923c' : '#c084fc';
        const statusBadge = entry.isPrimary
          ? '⭐ 主战出战中'
          : entry.isAssist
            ? '🛡️ 助阵共鸣中'
            : st.owned
              ? '已契约待命'
              : '未契约';
        const starUpLabel = !st.owned
          ? st.shards >= BEAST_UNLOCK_SHARDS
            ? `✨ 精魄唤醒 (${st.shards}/${BEAST_UNLOCK_SHARDS})`
            : `精魄进度 ${st.shards}/${BEAST_UNLOCK_SHARDS}`
          : entry.nextStarCost === null
            ? '🌟 五星圆满'
            : `✨ 升星 (${st.shards}/${entry.nextStarCost}精魄)`;

        return `
          <div class="comm-beast-card ${entry.isPrimary ? 'is-primary' : entry.isAssist ? 'is-assist' : ''} ${st.owned ? '' : 'is-locked'}" style="--rune-color:${sp.accent};--rune-bg:${sp.bgTint}">
            <div class="comm-artifact-top">
              <div class="comm-artifact-name">
                <span class="comm-beast-icon">${sp.icon}</span>
                <div>
                  <strong>${sp.name} <span class="comm-beast-sub-title">· ${sp.title}</span></strong>
                  <small class="comm-star-row">${st.owned ? renderStars(st.starLevel, BEAST_MAX_STAR) : '尚未结契'}</small>
                </div>
              </div>
              <span class="comm-quality-badge" style="color:${tierColor};border-color:${tierColor}">${sp.tierLabel}</span>
            </div>

            <div class="comm-beast-status-row">
              <span>状态：<strong>${statusBadge}</strong></span>
              <span>精魄：<strong>${st.shards}</strong></span>
            </div>

            <div class="comm-artifact-bonus">✦ 光环·${sp.auraName}：${entry.auraText}</div>
            <p class="comm-rune-desc">⚡ 主动神通·${sp.activeName}：${sp.activeDesc}</p>

            <div class="comm-beast-actions">
              <button type="button" class="${entry.isPrimary ? 'btn-gold' : 'btn-outline'} comm-tiny-btn" data-comm-beast-primary="${sp.id}" ${st.owned ? '' : 'disabled'}>
                ${entry.isPrimary ? '⭐ 主战中' : '设为主战'}
              </button>
              <button type="button" class="${entry.isAssist ? 'btn-gold' : 'btn-outline'} comm-tiny-btn" data-comm-beast-assist="${sp.id}" ${st.owned && !entry.isPrimary ? '' : 'disabled'}>
                ${entry.isAssist ? '卸下助阵' : '设为助阵'}
              </button>
              <button type="button" class="${entry.canStarUp ? 'btn-gold' : 'btn-outline'} comm-tiny-btn" data-comm-beast-star="${sp.id}" ${entry.canStarUp ? '' : 'disabled'}>
                ${starUpLabel}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="comm-beasts-wrap">
        <div class="comm-seven-banner">
          <div>
            <h3>🐾 八荒护法灵兽 · 一主战双助阵</h3>
            <p class="comm-sub">主战灵兽随行出战并周期施放本命神通（100% 光环）；双助阵灵兽后台共鸣（${assistPct}% 光环），全员计入八荒图鉴羁绊！</p>
          </div>
          <div class="comm-codex-kpis">
            <span class="comm-res-chip">🧧 灵兽祈愿符 <strong>${snap.talismans}</strong></span>
            <span class="comm-res-chip">🐾 灵兽战力 <strong>+${b.powerScore}</strong></span>
          </div>
        </div>

        <div class="comm-beast-lineup">
          <div class="comm-beast-slot comm-beast-slot-primary ${primarySpec ? 'is-filled' : 'is-empty'}" style="${primarySpec ? `--rune-color:${primarySpec.accent}` : ''}">
            <span class="comm-beast-slot-tag">主战灵兽位（100%光环 + 主动神通）</span>
            <strong>${primarySpec ? `${primarySpec.icon} ${primarySpec.name} ${renderStars(primaryState?.starLevel ?? 1, BEAST_MAX_STAR)}` : '尚未派遣主战灵兽'}</strong>
            <small>${primarySpec ? `${primarySpec.activeName} · 每 ${primarySpec.activeIntervalSec} 秒释放` : '消耗下方祈愿符立得护法圣兽'}</small>
          </div>
          ${assistSlotsHtml}
        </div>

        <div class="comm-card comm-chest-bar">
          <div class="comm-card-head">
            <div>
              <h3>🎋 灵兽祈愿祭坛</h3>
              <p class="comm-sub">距天阶小保底还差 <strong>${snap.pityToHeaven}</strong> 抽 · 距鸿蒙大保底还差 <strong>${snap.pityToHongmeng}</strong> 抽（累计已祈愿 ${snap.totalPulls} 次）</p>
            </div>
            <button type="button" class="btn-outline comm-tiny-btn" id="btn-comm-beast-odds">
              ${this.showBeastOddsPanel ? '收起概率公示' : '📜 概率与保底公示'}
            </button>
          </div>
          <div class="comm-chest-actions">
            <button type="button" class="btn-gold comm-mini-btn" id="btn-comm-beast-pull-free" ${snap.freePullsLeft > 0 ? '' : 'disabled'}>
              🎁 每日免费祈愿 (${snap.freePullsLeft}/${snap.freePullsMax})
            </button>
            <button type="button" class="btn-outline comm-mini-btn" id="btn-comm-beast-pull-ad" ${canAdPull ? '' : 'disabled'}>
              📺 观礼祈愿 (${snap.adPullsLeft}/${snap.adPullsMax})
            </button>
            <button type="button" class="btn-gold comm-mini-btn" id="btn-comm-beast-pull-1" ${snap.talismans >= 1 ? '' : 'disabled'}>
              🧧 祈愿单抽 (消耗1符)
            </button>
            <button type="button" class="btn-gold comm-mini-btn" id="btn-comm-beast-pull-10" ${snap.talismans >= 10 ? '' : 'disabled'}>
              ✨ 祈愿十连 (消耗10符)
            </button>
          </div>
          ${oddsHtml}
          ${lastPullHtml}
        </div>

        <div class="comm-affix-summary">
          ${bondChipsHtml}
          <span class="comm-affix-chip ${b.damageMultBonus > 0 ? 'lit' : ''}">🔥 灵兽全伤 +${Math.round(b.damageMultBonus * 100)}%</span>
          <span class="comm-affix-chip ${b.critChanceBonus > 0 ? 'lit' : ''}">⚡ 灵兽暴击 +${(b.critChanceBonus * 100).toFixed(1)}%</span>
          <span class="comm-affix-chip ${b.shieldBreakBonus > 0 ? 'lit' : ''}">❄️ 大妖破盾 +${Math.round(b.shieldBreakBonus * 100)}%</span>
          <span class="comm-affix-chip ${b.gateDmgReduction > 0 ? 'lit' : ''}">🌿 护山减伤 +${Math.round(b.gateDmgReduction * 100)}%</span>
        </div>

        <div class="comm-beast-grid">${cardsHtml}</div>
      </div>
    `;
  }

  // -------------------- Tab 8: 🏯 秘境试炼（矿洞 + 剑塔 + 妖王试炼 + 天劫周赛） --------------------

  private buildDungeonsTabHtml(): string {
    const snap = dungeonStore.getSnapshot();
    const canAdMine = snap.mineAdLeft > 0 && platform.canShowAd('free_gacha_daily').allowed;
    const canAdSweep = snap.towerHighestFloor > 0 && snap.towerAdSweepLeft > 0 && platform.canShowAd('patrol_fast_claim').allowed;
    const canAdBossTrial = snap.bossTrialAdLeft > 0 && platform.canShowAd('patrol_fast_claim').allowed;
    const nextFloor = snap.towerNextSpec;
    const weekly = snap.weeklySpec;
    const hasLauncher = Boolean(this.callbacks.onStartDungeon);

    const weeklyAffixesHtml = weekly.affixes
      .map(
        (af) => `
          <div class="comm-weekly-affix">
            <strong>${af.icon} ${af.name}</strong>
            <span>${af.desc}</span>
          </div>
        `
      )
      .join('');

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
              <h3>🗼 通天剑塔 · 百层战力天梯</h3>
              <p class="comm-sub">每层 ${TOWER_FLOOR_DURATION_SEC} 秒精锐试炼，逢五层镇塔大妖首通必掉地阶/天阶/鸿蒙/至尊高品道纹与洗髓露！已通层数每日可一键扫荡。</p>
            </div>
            <span class="comm-rate-badge">已通第 ${snap.towerHighestFloor}/${snap.towerMaxFloor} 层</span>
          </div>

          <div class="comm-tower-preview">
            <div class="comm-tower-floor-title">
              <strong>${nextFloor.title}</strong>
              ${
                nextFloor.isMilestoneFloor
                  ? `<span class="comm-milestone-tag">🎁 首通必得${nextFloor.milestoneRuneTier === 'supreme' ? '至尊仙纹' : nextFloor.milestoneRuneTier === 'red' ? '鸿蒙红纹' : nextFloor.milestoneRuneTier === 'orange' ? '天阶橙纹' : '地阶紫纹'} + 洗髓露 ×2</span>`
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

        <div class="comm-card comm-dungeon-card">
          <div class="comm-card-head">
            <div>
              <h3>👹 妖王试炼 · 两分钟极速输出榜</h3>
              <p class="comm-sub">限时 ${BOSS_TRIAL_DURATION_SEC} 秒全力轰击不灭太古妖王！按总伤评定「凡/玄/地/天/化神/仙尊/鸿蒙/混沌榜」八大段位，狂掉洗髓露与灵兽祈愿符。</p>
            </div>
            <span class="comm-rate-badge">段位 · ${snap.bossTrialBestRank}</span>
          </div>

          <div class="comm-dungeon-meta">
            <span>⚔️ 历史最高总伤：<strong>${formatChineseNumber(snap.bossTrialBestDamage)}</strong></span>
            <span>🎁 段位产出：<strong>💧 洗髓露 + 🧧 灵兽祈愿符 + 📐 法宝图纸</strong></span>
            <span>📅 今日免费剩余：<strong>${snap.bossTrialFreeLeft}/${snap.bossTrialFreeMax} 次</strong></span>
          </div>

          <div class="comm-fast-btns">
            <button type="button" class="btn-gold comm-action-full" id="btn-comm-boss-trial-free" ${snap.bossTrialFreeLeft > 0 ? '' : 'disabled'}>
              ${
                snap.bossTrialFreeLeft > 0
                  ? `👹 免费入场 · 挑战妖王试炼（剩余 ${snap.bossTrialFreeLeft}/${snap.bossTrialFreeMax} 次）`
                  : '今日免费妖王试炼次数已用完'
              }
            </button>
            <button type="button" class="btn-outline comm-action-full" id="btn-comm-boss-trial-ad" ${canAdBossTrial ? '' : 'disabled'}>
              ${
                canAdBossTrial
                  ? `📺 观礼加试妖王试炼（今日剩余 ${snap.bossTrialAdLeft}/${snap.bossTrialAdMax} 次）`
                  : '今日观礼加试妖王试炼已用尽'
              }
            </button>
          </div>
        </div>

        <div class="comm-card comm-dungeon-card">
          <div class="comm-card-head">
            <div>
              <h3>⚡ 天劫周赛 · 同源双词缀公平冲榜</h3>
              <p class="comm-sub">${weekly.label}（限时 ${WEEKLY_TRIAL_DURATION_SEC} 秒）！全服共享本周天道推演种子与双词缀，冲刺极速通关与高因果连携！</p>
            </div>
            <span class="comm-rate-badge">${snap.weeklyClearedThisWeek ? '✅ 本周已首通' : '🎁 首通双倍符'}</span>
          </div>

          <div class="comm-weekly-affix-list">
            ${weeklyAffixesHtml}
          </div>

          <div class="comm-dungeon-meta">
            <span>🏆 本周最高积分：<strong>${snap.weeklyBestScore.toLocaleString()}</strong></span>
            <span>🧧 产出：<strong>灵兽祈愿符 + 灵石（今日带奖剩余 ${snap.weeklyRewardClaimsLeft}/${snap.weeklyRewardClaimsMax} 次）</strong></span>
          </div>

          <div class="comm-fast-btns">
            <button type="button" class="btn-gold comm-action-full" id="btn-comm-weekly-trial-start">
              ⚡ 开启本周天劫周赛（免费不限次冲榜）
            </button>
          </div>
        </div>
      </div>
    `;
  }

  // -------------------- Tab 9: 🩺 爽点诊断（18项多巴胺与成瘾健康度） --------------------

  private buildFeelDiagnosisTabHtml(): string {
    const report = feelTelemetry.computeFeelHealthScore();
    const balanceRep = feelTelemetry.getWaveCombatReport(0);
    const mid = balanceRep.midGameSummary;
    const statusLabel = (st: 'squishy' | 'healthy' | 'spongy' | 'idle') =>
      st === 'squishy' ? '🔴 纸糊偏脆' : st === 'spongy' ? '🟠 刮痧偏硬' : st === 'healthy' ? '🟢 韧性健康' : '⚪ 待采样';
    const waveRowsHtml =
      balanceRep.waves.length === 0
        ? `<tr><td colspan="13" style="text-align:center;color:rgba(185,228,226,0.68);padding:12px">进入任意主线关卡出战后，将实时采集各波怪物均血、存活时长、击杀刀数、一刀秒率与溢出伤害。</td></tr>`
        : balanceRep.waves
            .map(
              (w) => `
                <tr class="is-wave-${w.status}">
                  <td><strong>第${w.wave}波</strong><small class="comm-bal-sub">${w.durationSec}秒</small></td>
                  <td>${w.killed}/${w.spawned}</td>
                  <td><strong>${w.avgMinionMaxHp}</strong></td>
                  <td>${w.avgLifespanSec}秒 / ${w.avgCombatTtkSec}秒</td>
                  <td><strong>${w.avgHitsToKill}</strong></td>
                  <td class="${w.wave >= 2 && w.oneShotKillPct >= 62 ? 'comm-bal-alert' : ''}">${w.oneShotKillPct}%</td>
                  <td class="${w.wave >= 2 && w.avgOverkillPct >= 140 ? 'comm-bal-alert' : ''}">${w.avgOverkillPct}%</td>
                  <td>${w.reactionKillCoveragePct}%</td>
                  <td>${w.avgDeathX} / ${w.minReachedX}</td>
                  <td>${w.eliteKilled > 0 ? `${w.avgEliteTtkSec}秒(${w.avgEliteHits}刀)` : '--'}</td>
                  <td>${w.realizedDps}/秒</td>
                  <td>Lv.${w.playerLevelEnd} · ×${w.effDmgMultEnd}</td>
                  <td><span class="comm-bal-badge is-${w.status}">${statusLabel(w.status)}</span></td>
                </tr>
              `
            )
            .join('');

    const balanceObserverHtml = `
      <div class="comm-balance-card">
        <div class="comm-card-head">
          <div>
            <h3>⚔️ 分波怪物韧性与数值观测（W1–W5+）</h3>
            <p class="comm-sub" style="margin:3px 0 0">
              中期（第2–4波）综合判定：
              <span class="comm-bal-badge is-${mid.status}">${statusLabel(mid.status)}</span>
              · ${escapeHtml(mid.recommendation)}
            </p>
          </div>
          <div class="comm-head-actions">
            <button type="button" class="btn-outline comm-tiny-btn" id="btn-comm-bal-copy-md">📋 复制战报文本</button>
            <button type="button" class="btn-outline comm-tiny-btn" id="btn-comm-bal-copy-json">🧾 复制原始数据</button>
            <button type="button" class="btn-outline comm-tiny-btn" id="btn-comm-bal-console">🖥️ 控制台打印表</button>
          </div>
        </div>
        <div class="comm-bal-kpis">
          <div class="comm-bal-kpi">
            <small>中期均血量</small>
            <strong>${mid.totalKilled > 0 ? mid.avgMinionMaxHp : '--'}</strong>
          </div>
          <div class="comm-bal-kpi">
            <small>中期均刀数（目标 1.8–4.5）</small>
            <strong>${mid.totalKilled > 0 ? `${mid.avgHitsToKill} 刀` : '--'}</strong>
          </div>
          <div class="comm-bal-kpi">
            <small>中期一刀秒率（目标 &lt;55%）</small>
            <strong>${mid.totalKilled > 0 ? `${mid.oneShotKillPct}%` : '--'}</strong>
          </div>
          <div class="comm-bal-kpi">
            <small>中期溢出伤（目标 25%–85%）</small>
            <strong>${mid.totalKilled > 0 ? `${mid.avgOverkillPct}%` : '--'}</strong>
          </div>
          <div class="comm-bal-kpi">
            <small>存活 / 交战耗时</small>
            <strong>${mid.totalKilled > 0 ? `${mid.avgLifespanSec}秒 / ${mid.avgCombatTtkSec}秒` : '--'}</strong>
          </div>
          <div class="comm-bal-kpi">
            <small>均死位置（出生25→门-11）</small>
            <strong>${mid.totalKilled > 0 ? `横轴 ${mid.avgDeathX}` : '--'}</strong>
          </div>
        </div>
        <div class="comm-bal-table-scroll">
          <table class="comm-bal-table">
            <thead>
              <tr>
                <th>波次</th>
                <th>斩/刷</th>
                <th>均血量</th>
                <th>存活/交战</th>
                <th>均刀数</th>
                <th>一刀秒</th>
                <th>溢出伤</th>
                <th>反应覆</th>
                <th>均死/最近</th>
                <th>精英耗时</th>
                <th>实测秒伤</th>
                <th>境界/倍率</th>
                <th>韧性判定</th>
              </tr>
            </thead>
            <tbody>${waveRowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;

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
        ${balanceObserverHtml}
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
        const beastTxt = res.grantedBeastId
          ? res.beastNewlyUnlocked
            ? ` · 新结契【${BEAST_SPECS[res.grantedBeastId].name}】`
            : ` · 【${BEAST_SPECS[res.grantedBeastId].name}】已拥有，化为精魄 +${res.beastShardsGained ?? 20}`
          : '';
        this.callbacks.onShowToast(`🎁 第 ${day} 日飞升礼领取成功！灵石 +${res.stonesGained}${beastTxt}${runeTxt}`);
        this.renderHub();
      });
    });

    // Codex tab actions (Hybrid alchemy + Jade seed import + Pin/Star/Salvage/Copy)
    this.modalWrap.querySelector('#comm-hybrid-a')?.addEventListener('change', (e) => {
      const sel = e.target as HTMLSelectElement;
      this.hybridSpellIdA = sel.value;
      if (this.hybridSpellIdA === this.hybridSpellIdB) {
        const other = spellCodex.list().find((s) => s.id !== this.hybridSpellIdA);
        this.hybridSpellIdB = other ? other.id : '';
      }
      this.renderHub();
    });

    this.modalWrap.querySelector('#comm-hybrid-b')?.addEventListener('change', (e) => {
      const sel = e.target as HTMLSelectElement;
      this.hybridSpellIdB = sel.value;
      this.renderHub();
    });

    const executeHybridize = (freeViaAd: boolean) => {
      const res = spellCodex.hybridizeSpells(this.hybridSpellIdA, this.hybridSpellIdB, freeViaAd);
      if (!res.ok || !res.spell) {
        const msg =
          res.reason === 'same_spell'
            ? '请选择两门不同的自创神通进行杂交炼丹'
            : res.reason === 'insufficient_stones'
              ? `宗门灵石不足 ${CODEX_HYBRIDIZE_STONE_COST}，可选择观礼免费开炉`
              : '未找到所选神通，请刷新后重试';
        this.callbacks.onShowToast(msg);
        return;
      }
      sfx.playBreakthrough();
      platform.vibrate('heavy');
      this.notifyBonusChanged();
      this.callbacks.onShowToast(
        res.isHongmeng
          ? `🌟 丹成鸿蒙！异变出【鸿蒙仙法】《${res.spell.name}》（${res.spell.serialCode}）！`
          : `🔥 开炉大成！炼成【${res.spell.rank ?? '天阶神通'}】《${res.spell.name}》（${res.spell.serialCode}）！`
      );
      this.renderHub();
    };

    this.modalWrap.querySelector('#btn-comm-hybrid-stones')?.addEventListener('click', () => {
      executeHybridize(false);
    });

    this.modalWrap.querySelector('#btn-comm-hybrid-ad')?.addEventListener('click', async () => {
      const ok = await this.watchCommercialAd('ai_forge_spell', '观礼免费开启双神通杂交炼丹炉');
      if (!ok) {
        this.callbacks.onShowToast('未完成观礼，暂未开启杂交炼丹炉');
        return;
      }
      executeHybridize(true);
    });

    this.modalWrap.querySelector('#btn-comm-seed-import')?.addEventListener('click', () => {
      const input = this.modalWrap.querySelector('#comm-seed-input') as HTMLInputElement | null;
      const raw = input?.value?.trim() ?? '';
      const decoded = decodeSpellSeed(raw, 3);
      if (!decoded.ok) {
        this.callbacks.onShowToast(`⚠️ ${decoded.error}`);
        return;
      }
      spellCodex.setPendingTrialSpell(decoded.spell, '道友玉简传道', decoded.code);
      const merit = spellCodex.recordPreachSuccess('jade_scroll_manual', decoded.code);
      sfx.playBreakthrough();
      platform.vibrate('medium');
      this.notifyBonusChanged();
      if (merit.stonesGained > 0) {
        this.callbacks.onShowToast(
          `📥 参悟成功！《${decoded.spell.name}》已装入下局试玩，传道功德 +1（💎+${merit.stonesGained} · 🧧+${merit.talismansGained}）`
        );
      } else {
        const reasonTip =
          merit.rewardReason === 'self_code'
            ? '本阁自有玉简不重复领奖'
            : merit.rewardReason === 'already_claimed'
              ? '此玉简已领过传道功德'
              : '今日传道功德领奖已达上限';
        this.callbacks.onShowToast(`📥 已装入下局试玩《${decoded.spell.name}》（${reasonTip}）`);
      }
      this.renderHub();
    });

    this.modalWrap.querySelector('#btn-comm-trial-save')?.addEventListener('click', () => {
      const pending = spellCodex.getPendingTrialSpell();
      if (!pending) return;
      const saved = spellCodex.saveSpell({ ...pending.spell, isTrialCopy: true } as typeof pending.spell);
      sfx.playBreakthrough();
      this.notifyBonusChanged();
      this.callbacks.onShowToast(`📜 已将偷学神通《${saved.name}》永久拓印入藏经阁！`);
      this.renderHub();
    });

    this.modalWrap.querySelectorAll('[data-comm-codex-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-comm-codex-copy');
        if (!id) return;
        const entry = spellCodex.getEntry(id);
        if (!entry) return;
        const share = buildShareUrl(entry);
        const profile = sectMeta.getProfile();
        await platform.shareSpellScroll({
          spellName: entry.name,
          rank: entry.rank ?? '天阶神通',
          verdict: `${entry.verdict ?? '自创绝世神通'}（玉简码 ${share.code}）`,
          realm: `藏经 ${entry.starLevel} 星`,
          kills: profile.bestKills,
          shareSpellCode: share.code,
        });
        let copiedCode = false;
        try {
          if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(share.code);
            copiedCode = true;
          }
        } catch {
          copiedCode = false;
        }
        this.callbacks.onShowToast(
          copiedCode
            ? `📋 玉简真言码 ${share.code} 已复制，分享给好友一起切磋神通`
            : `📜 《${entry.name}》玉简码：${share.code}`
        );
      });
    });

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
              ? `✨ 该法宝槽位已达${ARTIFACT_MAX_LEVEL}重圆满！`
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

    // Beasts tab actions
    this.modalWrap.querySelector('#btn-comm-beast-odds')?.addEventListener('click', () => {
      this.showBeastOddsPanel = !this.showBeastOddsPanel;
      this.renderHub();
    });

    const handleBeastPull = (count: 1 | 10, source: 'talisman' | 'free' | 'ad') => {
      const res = beastStore.pullBeast(count, source);
      if (!res.ok) {
        const msg =
          res.reason === 'insufficient_talismans'
            ? `🧧 灵兽祈愿符不足（需 ${count} 张），可通过妖王试炼、天劫周赛或玉简传道获取！`
            : '今日该祈愿渠道次数已用尽';
        this.callbacks.onShowToast(msg);
        this.renderHub();
        return;
      }
      sfx.playBreakthrough();
      const gotWhole = res.results.some((r) => r.kind === 'new_beast' || r.kind === 'duplicate_beast' || r.autoUnlocked);
      platform.vibrate(gotWhole ? 'heavy' : 'medium');
      this.notifyBonusChanged();
      const summary =
        res.results.length === 1
          ? res.results[0].label
          : `十连祈愿收获：${res.results
              .slice(0, 3)
              .map((r) => r.label)
              .join(' · ')}${res.results.length > 3 ? ` 等共 ${res.results.length} 项` : ''}`;
      this.lastBeastPullSummary = summary;
      this.callbacks.onShowToast(summary);
      this.renderHub();
    };

    this.modalWrap.querySelector('#btn-comm-beast-pull-free')?.addEventListener('click', () => {
      handleBeastPull(1, 'free');
    });

    this.modalWrap.querySelector('#btn-comm-beast-pull-ad')?.addEventListener('click', async () => {
      const ok = await this.watchCommercialAd('free_gacha_daily', '观礼灵兽祈愿祭坛单抽');
      if (!ok) {
        this.callbacks.onShowToast('未完成观礼，暂未祈愿');
        return;
      }
      handleBeastPull(1, 'ad');
    });

    this.modalWrap.querySelector('#btn-comm-beast-pull-1')?.addEventListener('click', () => {
      handleBeastPull(1, 'talisman');
    });

    this.modalWrap.querySelector('#btn-comm-beast-pull-10')?.addEventListener('click', () => {
      handleBeastPull(10, 'talisman');
    });

    this.modalWrap.querySelectorAll('[data-comm-beast-primary]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-comm-beast-primary') as BeastId | null;
        if (!id) return;
        const res = beastStore.setPrimaryBeast(id);
        if (!res.ok) {
          this.callbacks.onShowToast('请先契约该护法灵兽后再派遣主战');
          return;
        }
        platform.vibrate('light');
        this.notifyBonusChanged();
        this.callbacks.onShowToast(`⭐ 已派遣【${BEAST_SPECS[id].name}】为主战护法灵兽！`);
        this.renderHub();
      });
    });

    this.modalWrap.querySelectorAll('[data-comm-beast-assist]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-comm-beast-assist') as BeastId | null;
        if (!id) return;
        const res = beastStore.toggleAssistBeast(id);
        if (!res.ok) {
          const msg =
            res.reason === 'assist_full'
              ? `助阵位已满（最多 ${BEAST_MAX_ASSISTS} 只），请先卸下一只助阵灵兽`
              : res.reason === 'is_primary'
                ? '当前主战灵兽无需重复设为助阵'
                : '请先契约该灵兽';
          this.callbacks.onShowToast(msg);
          return;
        }
        platform.vibrate('light');
        this.notifyBonusChanged();
        this.callbacks.onShowToast(
          res.assisted
            ? `🛡️ 【${BEAST_SPECS[id].name}】已入助阵位，被动光环即时生效！`
            : `已将【${BEAST_SPECS[id].name}】移出助阵位`
        );
        this.renderHub();
      });
    });

    this.modalWrap.querySelectorAll('[data-comm-beast-star]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-comm-beast-star') as BeastId | null;
        if (!id) return;
        const res = beastStore.starUpBeast(id);
        if (!res.ok) {
          this.callbacks.onShowToast(
            res.reason === 'max_star' ? '🌟 该护法灵兽已臻五星圆满！' : '灵兽精魄不足，可通过祈愿祭坛继续收集'
          );
          return;
        }
        sfx.playBreakthrough();
        platform.vibrate('heavy');
        this.notifyBonusChanged();
        this.callbacks.onShowToast(
          res.newStarLevel === 1
            ? `✨ 精魄圆满！成功唤醒护法灵兽【${BEAST_SPECS[id].name}】！`
            : `🌟 【${BEAST_SPECS[id].name}】突破至 ${res.newStarLevel} 星！光环威能大涨！`
        );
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
        this.dismissForLaunch();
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
        this.dismissForLaunch();
        this.callbacks.onStartDungeon('mine');
      } else {
        this.callbacks.onShowToast('⛏️ 观礼入矿已就绪！');
        this.renderHub();
      }
    });

    this.modalWrap.querySelector('#btn-comm-tower-challenge')?.addEventListener('click', () => {
      const floor = dungeonStore.getSnapshot().towerNextFloor;
      if (this.callbacks.onStartDungeon) {
        this.dismissForLaunch();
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

    this.modalWrap.querySelector('#btn-comm-boss-trial-free')?.addEventListener('click', () => {
      const entry = dungeonStore.consumeBossTrialEntry('free');
      if (!entry.ok) {
        this.callbacks.onShowToast('今日免费妖王试炼次数已用完');
        return;
      }
      this.notifyBonusChanged();
      if (this.callbacks.onStartDungeon) {
        this.dismissForLaunch();
        this.callbacks.onStartDungeon('boss_trial');
      } else {
        this.callbacks.onShowToast('👹 妖王试炼已就绪，主战场接入后即可开战！');
        this.renderHub();
      }
    });

    this.modalWrap.querySelector('#btn-comm-boss-trial-ad')?.addEventListener('click', async () => {
      const ok = await this.watchCommercialAd('patrol_fast_claim', '观礼额外挑战妖王试炼');
      if (!ok) {
        this.callbacks.onShowToast('未完成观礼，暂未开启额外妖王试炼');
        return;
      }
      const entry = dungeonStore.consumeBossTrialEntry('ad');
      if (!entry.ok) {
        this.callbacks.onShowToast('今日观礼妖王试炼次数已达上限');
        this.renderHub();
        return;
      }
      this.notifyBonusChanged();
      if (this.callbacks.onStartDungeon) {
        this.dismissForLaunch();
        this.callbacks.onStartDungeon('boss_trial');
      } else {
        this.callbacks.onShowToast('👹 观礼妖王试炼已就绪！');
        this.renderHub();
      }
    });

    this.modalWrap.querySelector('#btn-comm-weekly-trial-start')?.addEventListener('click', () => {
      if (this.callbacks.onStartDungeon) {
        this.dismissForLaunch();
        this.callbacks.onStartDungeon('weekly_trial');
      } else {
        this.callbacks.onShowToast('⚡ 本周天劫周赛已就绪，主战场接入后即可公平冲榜！');
      }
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

    this.modalWrap.querySelector('#btn-comm-bal-copy-md')?.addEventListener('click', () => {
      const md = feelTelemetry.exportBalanceReportMarkdown(0);
      if (navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(md)
          .then(() => this.callbacks.onShowToast('📋 已复制分波数值战报到剪贴板！'))
          .catch(() => {
            // eslint-disable-next-line no-console
            console.log(md);
            this.callbacks.onShowToast('📋 剪贴板受限，战报已输出至开发者控制台');
          });
      } else {
        // eslint-disable-next-line no-console
        console.log(md);
        this.callbacks.onShowToast('📋 战报已输出至开发者控制台');
      }
    });

    this.modalWrap.querySelector('#btn-comm-bal-copy-json')?.addEventListener('click', () => {
      const raw = feelTelemetry.exportBalanceReportJson(true);
      if (navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(raw)
          .then(() => this.callbacks.onShowToast('🧾 已复制全量数值采样数据到剪贴板！'))
          .catch(() => {
            // eslint-disable-next-line no-console
            console.log(raw);
            this.callbacks.onShowToast('🧾 剪贴板受限，数据已输出至开发者控制台');
          });
      } else {
        // eslint-disable-next-line no-console
        console.log(raw);
        this.callbacks.onShowToast('🧾 数据已输出至开发者控制台');
      }
    });

    this.modalWrap.querySelector('#btn-comm-bal-console')?.addEventListener('click', () => {
      feelTelemetry.printWaveTable(0);
      this.callbacks.onShowToast('🖥️ 已在开发者控制台打印分波数值表！');
    });

    // Telemetry tab actions
    this.modalWrap.querySelector('#btn-comm-reset-telemetry')?.addEventListener('click', () => {
      if (!this.isQaDebugEnabled()) return;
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
