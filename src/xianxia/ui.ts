import {
  AD_PLACEMENT_LABELS,
  AD_PLACEMENT_ORDER,
  AdPlacement,
  platform,
} from '../platform/minigame';
import { AD_PLACEMENT_SPECS } from '../platform/monetizationConfig';
import { sfx } from './audio';
import { getBossCounterDaoSpell, daoClueStore } from './dao/daoEngine';
import { DAO_RECIPES, getDaoFormSeal, getDaoIntentSeal } from './dao/daoRecipes';
import { DaoPavilionUI } from './uiDaoPavilion';
import { ELEMENT_META, getWeaknessElement } from './content/elements';
import { BOSS_SECRET_COUNTERS } from './content/encounters';
import {
  BOSS_CATALOG,
  BOSS_SEQUENCE,
  ENEMY_ARCHETYPES,
  REALM_CATALOG,
  STAGE_CATALOG,
  getStageSpec,
  getStagesInRealm,
} from './content/enemies';
import { FUSION_RECIPES, getCausalTierForCombo } from './content/fusions';
import { CAUSAL_SYNERGY_CODEX, ELEMENTAL_REACTIONS } from './content/reactions';
import { BUILTIN_SPELLS, SKILL_BRANCHES, SPELL_MILESTONES } from './content/spells';
import { TOWER_CATALOG, TOWER_ORDER } from './content/towers';
import { CURSED_OATH_CODEX } from './content/upgrades';
import { spellCodex } from './core/codex';
import {
  COMPENDIUM_REWARD_STONES,
  COMPENDIUM_SECRET_REWARD_STONES,
  compendium,
  getMistyClue,
} from './core/compendium';
import { feelTelemetry } from './core/feelTelemetry';
import { encodeSpellSeed } from './core/seedCodec';
import { formatChineseNumber, getPowerReadinessBadge } from './core/balanceFormulas';
import { SECT_TALENTS, SectTalentId, getSectTalentTierLabel, sectMeta } from './core/sectMeta';
import {
  ARCHETYPE_LABELS,
  ActiveBondInfo,
  AnySkillBranchId,
  BossHudInfo,
  BranchSlotKey,
  CoreSlotKey,
  DamageBreakdownEntry,
  ElementType,
  GameHudSnapshot,
  QualityPreset,
  RunMode,
  SKILL_ROLE_LABELS,
  SkillBranchSpec,
  SoulCoreInfusion,
  SpellSpec,
  StageForkId,
  StageForkOption,
  TRAJECTORY_LABELS,
  TowerKind,
  UpgradeBuildState,
  UpgradeSpec,
  VictorySummaryInfo,
} from './core/types';
import { artifactStore } from './meta/artifacts';
import { beastStore } from './meta/beasts';
import { resolveCultivationRealm } from './meta/cultivationRealm';
import { TOWER_MAX_FLOOR, dungeonStore } from './meta/dungeons';
import {
  DANTIAN_CIRCUITS,
  DantianCircuitId,
  GENERATING_CYCLE_CODEX,
  loadSelectedDantianCircuit,
} from './core/dantianCircuit';
import { computeAllMetaBonuses, progression } from './meta/progression';
import {
  RetentionTargetTab,
  UpgradeJackpotResult,
  ZeigarnikGoal,
  computeDefeatDiagnosis,
  computeZeigarnikGoals,
} from './meta/retentionHooks';
import { runeStore } from './meta/runes';
import { staminaPatrol } from './meta/staminaPatrol';
import { CommercialHubTab, CommercialUiController } from './uiCommercial';
import {
  bi,
  isEn,
  locArchetype,
  locBossName,
  locBossTrait,
  locBranch,
  locCultivation,
  locDantianName,
  locElement,
  locFocusName,
  locFusion,
  locRealmTab,
  locSpellName,
  locStageTitle,
  locTowerName,
  locTowerShort,
  locUpgrade,
  onUiLangChange,
  toggleUiLang,
} from './i18n';

export type VictoryModalInfo = VictorySummaryInfo;

export interface UiHandlers {
  onStartStage: (stageId: string) => void;
  onStartDungeon?: (mode: 'mine' | 'tower' | 'boss_trial' | 'weekly_trial', floor?: number) => void;
  onApplyStageFork?: (forkId: StageForkId) => void;
  getLastBossContext?: () => { bossId?: string; bossName?: string; bossHpPctLeft?: number };
  onCastSlot: (slotKey: string) => void;
  onDash: () => void;
  onDeployTower: () => void;
  onCycleTower: () => void;
  onSelectDantianCircuit?: (id: DantianCircuitId) => void;
  getDantianCircuitId?: () => DantianCircuitId;
  onTriggerUltimate: () => void;
  onContinueEndless: () => void;
  onApplyBranchEvolution: (slotKey: string, branchId: AnySkillBranchId) => void;
  onToggleSpeed2x: () => Promise<void>;
  onBeginTowerDrag?: (x: number, y: number) => boolean;
  onUpdateTowerDrag?: (x: number, y: number) => void;
  onCommitTowerDrag?: (x: number, y: number, wasDragged: boolean) => boolean;
  onCancelTowerDrag?: () => void;
  onClearFocusTarget?: () => void;
  onToggleAutoPilot?: () => boolean;
  isAutoPilotEnabled?: () => boolean;
  onRestart: () => void;
  onPauseChange: (paused: boolean) => void;
  onEquipCustomSpell: (spell: SpellSpec, preserveLevel?: boolean) => void;
  onDevourCustomSpell?: (material: SpellSpec) => SpellSpec | null;
  onInfuseSoulCore?: (slotKey: CoreSlotKey, material: SpellSpec) => SoulCoreInfusion | null;
  onApplyUpgrade: (up: UpgradeSpec) => void;
  onApplyAllUpgrades?: (choices: UpgradeSpec[]) => void;
  onRerollUpgrades: (excludeIds: string[], consumeFree: boolean) => UpgradeSpec[];
  onConsumeFreeForge: () => void;
  onRevive: () => void;
  onSectBonusChanged: () => void;
  onSetQualityPreset: (preset: QualityPreset) => void;
  getQualityPreset: () => QualityPreset;
  getCurrentStageId: () => string;
  getRunMode?: () => RunMode;
  getTowerFloor?: () => number;
  getLevel: () => number;
  getFreeForgesLeft: () => number;
  getFreeRerollsLeft: () => number;
  getUpgradeBuildState: () => UpgradeBuildState;
  getActiveBossWeakness: () => ElementType | null;
  getEquippedCustomSpell?: () => { spec: SpellSpec; level: number } | null;
  getUnlockedCoreSlotKeys?: () => CoreSlotKey[];
  getDamageBreakdown?: () => DamageBreakdownEntry[];
}

type CompendiumTab = 'spells' | 'bestiary' | 'causal' | 'towers_oaths' | 'secrets' | 'codex';

const QUALITY_LABELS: { id: QualityPreset; label: string; tip: string }[] = [
  { id: 'high', label: '高画质', tip: '实时阴影 + 半分辨辉光 + 灵气微尘（超清分辨率）' },
  { id: 'medium', label: '流畅', tip: '实时阴影 + 辉光 + 均衡分辨率（流畅省电）' },
  { id: 'eco', label: '省电', tip: '关阴影直出 + 省电分辨率（低配机型极速稳帧）' },
];

const ICON_BASE = './assets/icons';
const SPRITE_BASE = './assets/sprites';

const ASSET_ICONS = {
  heroAvatar: `${ICON_BASE}/hero_avatar.jpg`,
  bossFlame: `${ICON_BASE}/boss_flame.jpg`,
  towerPagoda: `${ICON_BASE}/tower_pagoda.jpg`,
  spellSword: `${ICON_BASE}/spell_sword.jpg`,
  spellIceDragon: `${ICON_BASE}/spell_ice_dragon.jpg`,
  spellThunder: `${ICON_BASE}/spell_thunder.jpg`,
  spellFireVortex: `${ICON_BASE}/spell_fire_vortex.jpg`,
  spellAiForge: `${ICON_BASE}/spell_ai_forge.jpg`,
} as const;

const BOSS_PORTRAIT_MAP: Record<string, string> = {
  flame_lord: `${SPRITE_BASE}/boss_flame_lord.webp`,
  ancient_treant: `${SPRITE_BASE}/boss_ancient_treant.png`,
  iron_golem: `${SPRITE_BASE}/boss_iron_golem.png`,
  abyss_dragon: `${SPRITE_BASE}/boss_abyss_dragon.png`,
  sword_fiend: `${SPRITE_BASE}/boss_sword_fiend.png`,
  xiang_liu: `${SPRITE_BASE}/boss_xiang_liu.png`,
  zhu_yin: `${SPRITE_BASE}/boss_zhu_yin.png`,
  tao_tie: `${SPRITE_BASE}/boss_tao_tie.png`,
  jiu_wei_hu: `${SPRITE_BASE}/boss_jiu_wei_hu.png`,
};

function getBossPortraitUrl(bossId: string): string {
  if (BOSS_PORTRAIT_MAP[bossId]) return BOSS_PORTRAIT_MAP[bossId];
  const spec = BOSS_CATALOG[bossId];
  if (spec?.spriteFile) return `${SPRITE_BASE}/${spec.spriteFile}`;
  return `${SPRITE_BASE}/boss_${bossId}.png`;
}

function getMinionAtlasPosition(col: number, row: number): string {
  const safeCol = Math.max(0, Math.min(3, col));
  const safeRow = row >= 1 ? 1 : 0;
  const xPct = ((safeCol / 3) * 100).toFixed(4);
  const yPct = safeRow === 0 ? '0%' : '100%';
  return `${xPct}% ${yPct}`;
}

function isQaDebugEnabled(): boolean {
  return Boolean(
    (import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV ||
    (globalThis as unknown as { __WANFA_QA_DEBUG__?: boolean }).__WANFA_QA_DEBUG__
  );
}

function getGuideSteps(): { badge: string; text: string }[] {
  if (isEn()) {
    return [
      { badge: '1', text: 'Click any demon or Boss to Focus Lock (+18% Vuln / +25% Shield Shred)' },
      { badge: '2', text: 'Press E or drag Spirit Tower onto the lane — auto-recharges every 18s (cap 3)' },
      { badge: '3', text: 'When Parry flashes gold (red rings / rushers), press Space for Perfect Counter!' },
      { badge: '4', text: 'Press Q at 100% Sword Heart for Avatar burst, or F for Dao Comprehension' },
    ];
  }
  return [
    { badge: '①', text: '点选妖魔或大妖锁定集火（易伤+18% · 破盾+25%），点戳灵匣直接引渡' },
    { badge: '②', text: '按 E 或拖放部署灵塔，每 18 秒自动蓄能（上限 3 座），两塔连成光栅' },
    { badge: '③', text: '红圈亮起或破招按钮闪金时，按 Space 触发「⚡ 完美反斩」破招反击' },
    { badge: '④', text: '剑心蓄满按 Q 显化「☯ 剑仙法相」，或按 F 打开「万法参悟」配装流派' },
  ];
}

const SLOT_ICON_MAP: Record<string, string> = {
  sword: ASSET_ICONS.spellSword,
  ice: ASSET_ICONS.spellIceDragon,
  lightning: ASSET_ICONS.spellThunder,
  vortex: ASSET_ICONS.spellFireVortex,
  custom: ASSET_ICONS.spellAiForge,
};

const CORE_SLOT_META: { key: CoreSlotKey; name: string; icon: string; fallback: string; color: string }[] = [
  { key: 'sword', name: BUILTIN_SPELLS.sword.name, icon: ASSET_ICONS.spellSword, fallback: '⚔️', color: '#ffcf56' },
  { key: 'ice', name: BUILTIN_SPELLS.ice.name, icon: ASSET_ICONS.spellIceDragon, fallback: '🐉', color: '#38bdf8' },
  { key: 'lightning', name: BUILTIN_SPELLS.lightning.name, icon: ASSET_ICONS.spellThunder, fallback: '⚡', color: '#c084fc' },
  { key: 'vortex', name: BUILTIN_SPELLS.vortex.name, icon: ASSET_ICONS.spellFireVortex, fallback: '🔥', color: '#ff5a26' },
];

const TOWER_SHORT_NAMES: Record<TowerKind, string> = {
  thunder_pagoda: '引雷塔',
  frost_altar: '寒冰坛',
  sword_monolith: '剑残碑',
  prism_mirror: '太极分光镜',
};

const CARRIER_SHORT_LABELS: Record<SpellSpec['carrier'], string> = {
  sword_fan: '御剑扇阵',
  sword_rain: '万剑天雨',
  ice_dragon: '游龙冰道',
  sword_domain: '八卦剑域',
  black_hole: '虚空黑洞',
  meteor_slam: '镇岳陨落',
  frost_wave: '极寒冰潮',
  chain_nova: '九霄雷链',
  flame_vortex: '焚天火旋',
  deploy_turret: '灵塔布阵',
};

const ZH_NUMS: Record<number, string> = {
  1: '一',
  2: '二',
  3: '三',
  4: '四',
  5: '五',
  6: '六',
  7: '七',
  8: '八',
  9: '九',
  10: '十',
};

function toZhNum(n: number): string {
  return ZH_NUMS[n] ?? String(n);
}

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderBespokeImg(
  src: string,
  fallbackEmoji: string,
  imgClass: string,
  alt: string,
  fallbackId?: string
): string {
  const idAttr = fallbackId ? ` id="${fallbackId}"` : '';
  return `<img class="${imgClass}" src="${escapeAttr(src)}" alt="${escapeAttr(alt)}" decoding="async" onerror="this.style.display='none';if(this.nextElementSibling){this.nextElementSibling.style.display='flex';}" /><span class="icon-fallback"${idAttr} aria-hidden="true">${fallbackEmoji}</span>`;
}

function getSpellArtUrl(sp: Pick<SpellSpec, 'carrier' | 'primary'>): string {
  switch (sp.carrier) {
    case 'sword_domain':
    case 'black_hole':
      return ASSET_ICONS.spellAiForge;
    case 'ice_dragon':
    case 'frost_wave':
      return ASSET_ICONS.spellIceDragon;
    case 'chain_nova':
      return ASSET_ICONS.spellThunder;
    case 'flame_vortex':
    case 'meteor_slam':
      return ASSET_ICONS.spellFireVortex;
    case 'deploy_turret':
      return ASSET_ICONS.towerPagoda;
    case 'sword_fan':
    case 'sword_rain':
      return ASSET_ICONS.spellSword;
    default:
      return ASSET_ICONS.spellAiForge;
  }
}

function getUpgradeArtUrl(up: UpgradeSpec): string {
  if (up.unlocksSlot && SLOT_ICON_MAP[up.unlocksSlot]) {
    return SLOT_ICON_MAP[up.unlocksSlot];
  }
  if (
    up.id.includes('tower') ||
    up.id.includes('altar') ||
    up.id.includes('monolith') ||
    up.archetype === 'tower_array'
  ) {
    return ASSET_ICONS.towerPagoda;
  }
  if (up.id.includes('domain') || up.id.includes('custom') || up.id.includes('dao') || up.id.includes('causal')) {
    return ASSET_ICONS.spellAiForge;
  }
  switch (up.element) {
    case 'metal':
      return ASSET_ICONS.spellSword;
    case 'water':
      return ASSET_ICONS.spellIceDragon;
    case 'thunder':
      return ASSET_ICONS.spellThunder;
    case 'fire':
      return ASSET_ICONS.spellFireVortex;
    case 'void':
    default:
      return ASSET_ICONS.spellAiForge;
  }
}

export class XianxiaUiController {
  private root: HTMLElement;
  private handlers: UiHandlers;
  private hudWrap: HTMLElement;
  private modalWrap: HTMLElement;
  private toastEl: HTMLElement;
  private bossBannerEl: HTMLElement;
  private toastTimer: number | null = null;
  private bossBannerTimer: number | null = null;
  private lastBossKey: string | null = null;
  private lastBossPhase: 1 | 2 = 1;
  private lastCausalCombo = 0;
  private lastCausalFeedSig = '';
  private lastBondsSig = '';
  private lastResonanceSig = '';
  private lastOathSig = '';
  private guideStep = 0;
  private guideDismissed = false;
  private guideStartedAt = performance.now();
  private guideLastRenderedStep = -1;
  private selectedStageId: string = STAGE_CATALOG[0].id;
  private lastHud: GameHudSnapshot | null = null;
  private lastForgedPreview: SpellSpec | null = null;
  private daoPavilion: DaoPavilionUI;
  private commercialUi: CommercialUiController | null = null;
  private runAdCounts: Partial<Record<AdPlacement, number>> = {};
  private mandatoryModalOpenedAt = 0;
  private tooltipEl: HTMLElement | null = null;
  private keyPulseTimers = new WeakMap<HTMLElement, number>();
  private keydownBound = false;
  private showBalanceOverlay = false;
  private lastBalanceOverlayPaintAt = 0;

  constructor(root: HTMLElement, handlers: UiHandlers) {
    this.root = root;
    this.handlers = handlers;

    this.hudWrap = document.createElement('div');
    this.hudWrap.className = 'hud-layer';
    this.hudWrap.innerHTML = this.buildHudSkeleton();
    this.tooltipEl = this.hudWrap.querySelector('#hud-skill-tooltip') as HTMLElement | null;

    this.bossBannerEl = document.createElement('div');
    this.bossBannerEl.className = 'boss-alert-banner';
    this.bossBannerEl.id = 'boss-alert-banner';
    this.bossBannerEl.setAttribute('aria-live', 'polite');
    this.bossBannerEl.innerHTML = this.buildBossBannerSkeleton();

    this.modalWrap = document.createElement('div');
    this.modalWrap.className = 'modal-layer';

    this.toastEl = document.createElement('div');
    this.toastEl.className = 'toast-banner';

    this.root.appendChild(this.hudWrap);
    this.root.appendChild(this.bossBannerEl);
    this.root.appendChild(this.toastEl);
    this.root.appendChild(this.modalWrap);

    this.daoPavilion = new DaoPavilionUI({
      modalWrap: this.modalWrap,
      getFreeForgesLeft: () => this.handlers.getFreeForgesLeft(),
      getLevel: () => this.handlers.getLevel(),
      getActiveBossWeakness: () => this.handlers.getActiveBossWeakness(),
      getEquippedCustomSpell: () => this.handlers.getEquippedCustomSpell?.() ?? null,
      getUnlockedCoreSlotKeys: () => this.handlers.getUnlockedCoreSlotKeys?.() ?? ['sword'],
      isTitleScreenOpen: () => this.hudWrap.classList.contains('is-title-hidden'),
      onPauseChange: (p) => this.handlers.onPauseChange(p),
      onConsumeFreeForge: () => this.handlers.onConsumeFreeForge(),
      onEquipCustomSpell: (sp, keepLv = true) => {
        this.lastForgedPreview = sp;
        this.handlers.onEquipCustomSpell(sp, keepLv);
      },
      onDevourCustomSpell: (mat) => {
        const evolved = this.handlers.onDevourCustomSpell?.(mat) ?? null;
        if (evolved) this.lastForgedPreview = evolved;
        return evolved;
      },
      onInfuseSoulCore: (sk, mat) => this.handlers.onInfuseSoulCore?.(sk, mat) ?? null,
      onSyncDailyAd: () => progression.syncDailyAdProgress(),
      onShowToast: (msg) => this.showToast(msg),
      onCloseCleanup: () => this.refreshCodexDot(compendium.getUnclaimedCount()),
      getSpellArtUrl,
      renderBespokeImg,
      crestIconUrl: ASSET_ICONS.spellAiForge,
    });

    this.bindHudActions();
    this.bindBackdropDismiss();
    this.bindGlobalKeyboardShortcuts();
    this.refreshCodexDot(compendium.getUnclaimedCount());
    this.syncHudStaticLang();
    onUiLangChange(() => {
      this.syncHudStaticLang();
      if (this.lastHud) this.updateHud(this.lastHud);
      if (this.modalWrap.classList.contains('active') && this.modalWrap.querySelector('#start-screen')) {
        this.openStartScreen();
      }
    });

    platform.registerWebAdSimulator((placement, label) =>
      this.openSimulatedAdModal(placement, label)
    );
    feelTelemetry.registerOverlayToggle(() => this.toggleBalanceOverlay());
  }

  public toggleBalanceOverlay(): boolean {
    this.showBalanceOverlay = !this.showBalanceOverlay;
    const strip = this.hudWrap.querySelector('#hud-balance-observer') as HTMLElement | null;
    if (strip) {
      strip.classList.toggle('hidden', !this.showBalanceOverlay);
    }
    this.lastBalanceOverlayPaintAt = 0;
    this.updateBalanceObserverStrip(true);
    return this.showBalanceOverlay;
  }

  private updateBalanceObserverStrip(force = false): void {
    if (!this.showBalanceOverlay) return;
    const now = performance.now();
    if (!force && now - this.lastBalanceOverlayPaintAt < 450) return;
    this.lastBalanceOverlayPaintAt = now;
    const strip = this.hudWrap.querySelector('#hud-balance-observer') as HTMLElement | null;
    if (!strip) return;
    const snap = feelTelemetry.getLiveBalanceSnapshot();
    const lamp =
      snap.status === 'squishy'
        ? '🔴偏脆'
        : snap.status === 'spongy'
          ? '🟠偏硬'
          : snap.status === 'healthy'
            ? '🟢健康'
            : '⚪采样中';
    strip.classList.remove('is-squishy', 'is-healthy', 'is-spongy', 'is-idle');
    strip.classList.add(`is-${snap.status}`);
    strip.textContent = `🔬 第${snap.wave}波 · 均血 ${snap.avgHp} · 均刀 ${snap.avgHitsToKill} · 一刀秒 ${snap.oneShotKillPct}% · 溢出 ${snap.avgOverkillPct}% · 存活 ${snap.avgLifespanSec}秒 · 均死X ${snap.avgDeathX} · 秒伤 ${snap.realizedDps} · ${lamp}`;
  }

  public getModalWrap(): HTMLElement {
    return this.modalWrap;
  }

  public setCommercialUi(ctrl: CommercialUiController): void {
    this.commercialUi = ctrl;
  }

  public hideStartScreen(): void {
    this.resetRunUiCaches();
    this.hudWrap.classList.remove('is-title-hidden');
  }

  private openRetentionDestination(tab: RetentionTargetTab, onBack: () => void): void {
    feelTelemetry.recordMetaUpgradeBetweenRuns();
    if (tab === 'sect') {
      this.openSectHallModal(onBack);
      return;
    }
    if (tab === 'compendium') {
      this.openCompendiumModal('causal', onBack);
      return;
    }
    if (tab === 'forge') {
      this.openAiForgeModal(undefined, onBack);
      return;
    }
    if (tab === 'artifacts') {
      this.commercialUi?.openArtifactsModal(onBack);
      return;
    }
    if (tab === 'runes') {
      this.commercialUi?.openRuneWorkshopModal(onBack);
      return;
    }
    this.commercialUi?.openPatrolModal(onBack);
  }

  private renderZeigarnikBannerHtml(goal: ZeigarnikGoal | undefined): string {
    if (!goal) return '';
    return `
      <div class="zeigarnik-banner" data-zeig-tab="${goal.targetTab}">
        <div class="zeigarnik-copy">
          <div class="zeigarnik-title">${goal.icon} ${goal.title}</div>
          <div class="zeigarnik-detail">${goal.detail}</div>
        </div>
        <button type="button" class="zeigarnik-cta" data-zeig-go="${goal.targetTab}">${goal.ctaLabel}</button>
      </div>
    `;
  }

  private bindAdMilestoneBar(container: HTMLElement, onRefresh: () => void): void {
    container.querySelectorAll('[data-comm-claim-ms]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-comm-claim-ms') as 'ad_ms_3' | 'ad_ms_6' | 'ad_ms_10' | null;
        if (!id) return;
        if (btn.hasAttribute('data-readonly')) {
          this.commercialUi?.openAdMilestoneModal(() => onRefresh());
          return;
        }
        const res = progression.claimAdMilestone(id);
        if (res.ok) {
          sfx.playBreakthrough();
          platform.vibrate('medium');
          this.handlers.onSectBonusChanged();
          const runeNote = res.grantedRunes.length > 0 ? ` · 道纹 ×${res.grantedRunes.length}` : '';
          this.showToast(`🎁 领取天道赐福成功！灵石 +${res.stonesGained} · 洗髓露 ×${res.reforgeDewGained}${runeNote}`);
          onRefresh();
        } else {
          this.commercialUi?.openAdMilestoneModal(() => onRefresh());
        }
      });
    });
  }

  private buildBossBannerSkeleton(): string {
    return `
      <div class="boss-alert-inner has-art-ribbon" style="background-image:url('./assets/sprites/boss_warning_banner.webp'),radial-gradient(90% 100% at 15% 50%,rgba(239,68,68,0.32) 0%,transparent 65%),linear-gradient(90deg,rgba(22,6,9,0.92) 0%,rgba(46,11,15,0.94) 50%,rgba(22,6,9,0.92) 100%)">
        <div class="boss-alert-portrait">
          <img class="boss-alert-img" id="boss-alert-avatar-img" src="${ASSET_ICONS.bossFlame}" alt="大妖头像" decoding="async" onerror="this.style.display='none';if(this.nextElementSibling){this.nextElementSibling.style.display='flex';}" /><span class="icon-fallback" aria-hidden="true">🔥</span>
        </div>
        <div class="boss-alert-copy">
          <div class="boss-alert-kicker" id="boss-alert-kicker">✦ 妖劫降世 · 大妖压境 ✦</div>
          <div class="boss-alert-name-row">
            <div class="boss-alert-name" id="boss-alert-name">焚天炎魔</div>
            <span class="shanhai-origin-seal hidden" id="boss-alert-origin"></span>
          </div>
          <div class="boss-alert-sub">
            <span id="boss-alert-trait">烈焰厚盾 · 冰龙极速破盾</span>
            <span class="boss-alert-weak" id="boss-alert-weak">弱点：💧水 ×300%</span>
          </div>
        </div>
      </div>
    `;
  }

  private buildHudSkeleton(): string {
    return `
      <div class="hud-top">
        <div class="hud-left-col">
          <div class="hud-left-panel jade-panel">
            <div class="hero-portrait-frame" title="青云剑修">
              <div class="hero-portrait-ring">
                ${renderBespokeImg(ASSET_ICONS.heroAvatar, '⚔️', 'hero-avatar-img', '剑修头像')}
              </div>
              <span class="hero-lv-seal" id="hud-lv-seal">1</span>
            </div>
            <div class="hero-vitals">
              <div class="realm-row">
                <span class="realm-badge" id="hud-realm">第 1 重 · 炼气一层</span>
                <span class="kill-stat" id="hud-kills">斩妖 0 · 同屏 0</span>
              </div>
              <div class="bar-group">
                <div class="bar-label"><span id="hud-gate-label">⛩️ 护山气血</span><strong id="hud-gate-txt">100/100</strong></div>
                <div class="bar-track"><div class="bar-fill gate-fill" id="hud-gate-bar"></div></div>
              </div>
              <div class="bar-group hidden" aria-hidden="true">
                <div class="bar-label"><span>❤️ 气血</span><strong id="hud-hp-txt">100/100</strong></div>
                <div class="bar-track"><div class="bar-fill hp-fill" id="hud-hp-bar"></div></div>
              </div>
              <div class="xp-track" title="修为进度"><div class="xp-fill" id="hud-xp-bar"></div></div>
            </div>
          </div>

          <div class="hud-sub-pills-row" id="hud-sub-pills-row">
            <div class="hud-beast-pill jade-panel hidden" id="hud-beast-pill">
              <span class="beast-pill-icon" id="hud-beast-icon">❄️</span>
              <div class="beast-pill-meta">
                <div class="beast-pill-top">
                  <strong id="hud-beast-name">玄冰白虎</strong>
                  <span class="beast-pill-star" id="hud-beast-star">★</span>
                </div>
                <div class="beast-pill-cd-track"><div class="beast-pill-cd-fill" id="hud-beast-cd-fill"></div></div>
              </div>
            </div>

            <button class="hud-dantian-pill jade-panel hidden" id="hud-dantian-pill" title="点击切换丹田周天因果回路">
              <span class="dantian-pill-icon" id="hud-dantian-icon">⚔️🔥</span>
              <div class="dantian-pill-meta">
                <div class="dantian-pill-top">
                  <strong id="hud-dantian-name">剑火周天</strong>
                  <span class="dantian-pill-cycles" id="hud-dantian-cycles">0转</span>
                </div>
                <div class="dantian-pill-track"><div class="dantian-pill-fill" id="hud-dantian-fill"></div></div>
              </div>
            </button>
          </div>

          <div class="causal-hud-bar jade-panel hidden" id="hud-causal-bar">
            <div class="causal-combo-row hidden" id="hud-causal-combo-row">
              <span class="causal-combo-pill" id="hud-causal-combo">⛓️ 因果 ×0</span>
              <span class="causal-tier-pill hidden" id="hud-causal-tier">🌊 灵气涌潮</span>
              <span class="causal-bonus-txt" id="hud-causal-bonus">+0% 增伤</span>
              <span class="omniscient-pill hidden" id="hud-omniscient-pill">✨ 万法通明</span>
              <span class="causal-pips" id="hud-causal-pips" title="每累计 5/15/30/50 次因果连锁激发四档天道异象"></span>
            </div>
            <div class="causal-feed-row hidden" id="hud-causal-feed"></div>
            <div class="causal-resonance-row hidden" id="hud-dual-resonances"></div>
            <div class="causal-bonds-row hidden" id="hud-causal-bonds"></div>
            <div class="causal-oaths-row hidden" id="hud-oath-tags"></div>
          </div>
        </div>

        <div class="hud-center-panel">
          <div class="wave-pill" id="hud-wave">第一重·青云山门 · 第 1/5 波</div>
          <button type="button" class="focus-target-pill hidden" id="hud-focus-pill" title="点击取消当前集火锁定">
            <span class="focus-pill-head">
              <span class="focus-pill-name" id="hud-focus-name">🎯 集火锁定</span>
              <span class="focus-pill-bonus" id="hud-focus-bonus">易伤+18%</span>
            </span>
            <span class="focus-pill-track"><i class="focus-pill-fill" id="hud-focus-fill"></i></span>
          </button>
          <div class="balance-observer-strip hidden" id="hud-balance-observer" title="实时怪物韧性与伤害观测（可在性能面板关闭）"></div>
          <div class="hud-mode-strip hidden" id="hud-mode-strip">
            <span class="hud-terrain-chip hidden" id="hud-terrain-chip"></span>
            <span class="hud-fork-chip hidden" id="hud-fork-chip"></span>
            <span class="hud-weekly-chip hidden" id="hud-weekly-chip"></span>
            <span class="hud-portal-chip hidden" id="hud-portal-chip">🌀 乾坤折跃门已开</span>
          </div>
          <div class="buff-pill-row hidden" id="hud-buff-row">
            <div class="buff-pill ultimate-buff-pill hidden" id="hud-ultimate-buff">✨ 剑仙真身 · 10剑 · 急速+50% · 伤+35%</div>
            <div class="buff-pill hidden" id="hud-domain-buff">☯ 阵眼增幅 · 全法术急速 +25% · 伤害 +25%</div>
            <div class="buff-pill perfect-dash-pill hidden" id="hud-perfect-dash-buff">⚡ 极限剑意 · 急速+20% 伤害+25%</div>
          </div>
          <div class="field-event-pill hidden" id="hud-field-event">
            <span class="field-ev-label" id="hud-field-event-lbl">⛩️ 聚灵阵眼</span>
            <span class="field-ev-track" id="hud-field-event-track"><i class="field-ev-fill" id="hud-field-event-fill"></i></span>
            <span class="field-ev-time" id="hud-field-event-time">12秒</span>
          </div>
          <div class="boss-hud hidden" id="hud-boss-box">
            <div class="boss-hud-main">
              <div class="boss-portrait-frame">
                <img class="boss-avatar-img" id="boss-hud-avatar-img" src="${ASSET_ICONS.bossFlame}" alt="大妖头像" decoding="async" onerror="this.style.display='none';if(this.nextElementSibling){this.nextElementSibling.style.display='flex';}" /><span class="icon-fallback" aria-hidden="true">👹</span>
              </div>
              <div class="boss-hud-info">
                <div class="boss-title-row">
                  <div class="boss-title-left">
                    <span class="boss-name-txt" id="hud-boss-name">🔥 焚天炎魔</span>
                    <span class="boss-phase-badge hidden" id="hud-boss-phase">🔥 二阶段狂暴</span>
                  </div>
                  <span class="weakness-pill" id="hud-boss-weak">弱点：💧水 ×300%</span>
                </div>
                <div class="boss-trait-line" id="hud-boss-trait">烈焰厚盾 · 💧冰龙极速破盾×300%</div>
                <div class="boss-bar-track"><div class="boss-hp-fill" id="hud-boss-hp"></div></div>
                <div class="boss-shield-track" id="hud-boss-shield-wrap">
                  <div class="boss-shield-fill" id="hud-boss-shield"></div>
                </div>
              </div>
            </div>
            <button class="boss-counter-cta" id="btn-boss-counter">📺 临阵创克制神通破盾！</button>
          </div>
        </div>

        <div class="hud-right-col">
          <div class="hud-right-tools">
            <button class="tool-btn pause-tool-btn" id="btn-pause" title="暂停与战局菜单（Esc / P）">⏸</button>
            <button class="tool-btn autopilot-tool-btn hidden" id="btn-autopilot" aria-hidden="true">🖐️手动</button>
            <button class="tool-btn" id="btn-speed" title="二倍割草加速">一倍</button>
            <button class="tool-btn codex-tool-btn" id="btn-codex" title="山海万法图鉴（快捷键 B）">
              📖<span class="codex-red-dot hidden" id="codex-red-dot">1</span>
            </button>
            <button class="tool-btn lang-tool-btn" id="btn-lang" title="切换中/英界面语言">🌐 英文</button>
            <button class="tool-btn" id="btn-mute" title="开关音效（快捷键 M）">🔊</button>
          </div>
          <button type="button" class="vfx-guard-pill hidden" id="hud-vfx-guard" title="点击打开画质与稳帧面板">🛡️ 流畅护航已开启</button>
        </div>
      </div>

      <div class="hud-skill-tooltip hidden" id="hud-skill-tooltip" role="tooltip"></div>

      <div class="guide-pill hidden" id="hud-guide-pill" role="status">
        <span class="guide-kicker" id="guide-kicker">指引</span>
        <span class="guide-badge" id="guide-step-badge">①</span>
        <span class="guide-text" id="guide-step-text">${getGuideSteps()[0].text}</span>
        <span class="guide-dots" id="guide-step-dots" aria-hidden="true"></span>
        <button class="guide-close-btn" id="btn-guide-close" title="关闭指引">✕</button>
      </div>

      <div class="control-hint" id="hud-control-hint">点击妖魔集火(+18%易伤) · 拖放落塔/E布阵(18秒自动蓄塔) · 闪金按Space完美破招 · Q剑仙法相 · F参悟</div>

      <div class="hud-bottom">
        <div class="spell-dock" id="hud-spell-dock"></div>
        <div class="action-dock">
          <div class="tower-action-wrap hidden" id="tower-action-wrap">
            <button class="tower-cycle-pill hidden" id="btn-cycle-tower" title="按 R 切换已解锁灵塔类型">⇄ [R]</button>
            <button class="tower-btn" id="btn-tower" title="点击自动落阵，或按住拖放至战场任意处落塔 (E)">
              <span class="tower-rech-ring" aria-hidden="true"></span>
              <span class="tower-badge" id="tower-badge">×0</span>
              <span class="action-art-ring tower-art-ring" id="tower-icon">
                ${renderBespokeImg(ASSET_ICONS.towerPagoda, '⛩️', 'action-art-img', '八卦引雷塔', 'tower-fallback-emoji')}
              </span>
              <span class="dash-lbl action-lbl-pill" id="tower-lbl">拖放落塔</span>
            </button>
          </div>
          <button class="dash-btn" id="btn-dash" title="按 Space 释放剑意破招波">
            <span class="dash-emblem">
              <span class="dash-icon">⚡</span>
              <span class="dash-lbl" id="dash-lbl-txt">破招</span>
            </span>
            <span class="action-key-tag">Space</span>
            <div class="cd-mask" id="dash-cd"></div>
          </button>
          <button class="ult-btn" id="btn-ultimate" title="按 Q 释放「☯ 太极剑心 · 剑仙真身」全屏大招">
            <span class="ult-charge-ring" id="ult-charge-ring"></span>
            <span class="ult-core">
              <span class="ult-icon">☯</span>
              <span class="ult-pct" id="ult-pct">0%</span>
            </span>
            <span class="ult-lbl" id="ult-lbl">剑心 Q</span>
          </button>
          <button class="forge-cta-btn" id="btn-open-forge" title="打开万法参悟台 · 线索探索与流派配装 (F)">
            <span class="forge-badge" id="forge-badge">免费×1</span>
            <span class="forge-art-ring">
              ${renderBespokeImg(ASSET_ICONS.spellAiForge, '☯', 'forge-art-img', '万法参悟')}
            </span>
            <span class="forge-lbl" id="forge-lbl-txt">万法参悟</span>
          </button>
        </div>
      </div>
    `;
  }

  private bindHudActions(): void {
    this.hudWrap.querySelector('#btn-pause')?.addEventListener('click', () => {
      this.openPauseModal();
    });

    this.hudWrap.querySelector('#btn-autopilot')?.addEventListener('click', () => {
      if (!this.handlers.onToggleAutoPilot) return;
      const enabled = this.handlers.onToggleAutoPilot();
      this.syncAutoPilotButton(enabled);
      this.showToast(
        enabled
          ? '🤖 已开启智能托管走位（自动躲红圈/踩阵眼/拾灵匣，随时手动接管）'
          : '🖐️ 已切换回手动操控走位'
      );
    });

    this.hudWrap.querySelector('#btn-codex')?.addEventListener('click', () => {
      this.handlers.onPauseChange(true);
      this.openCompendiumModal('spells');
    });

    this.hudWrap.querySelector('#btn-mute')?.addEventListener('click', () => {
      sfx.setMuted(!sfx.isMuted());
      const btn = this.hudWrap.querySelector('#btn-mute');
      if (btn) btn.textContent = sfx.isMuted() ? '🔇' : '🔊';
    });

    this.hudWrap.querySelector('#btn-lang')?.addEventListener('click', () => {
      const next = toggleUiLang();
      this.showToast(next === 'en' ? '🌐 Switched to English UI' : '🌐 已切换为纯中文界面');
    });

    this.hudWrap.querySelector('#hud-focus-pill')?.addEventListener('click', () => {
      this.handlers.onClearFocusTarget?.();
      this.hudWrap.querySelector('#hud-focus-pill')?.classList.add('hidden');
    });

    this.hudWrap.querySelector('#btn-speed')?.addEventListener('click', () => {
      this.handlers.onToggleSpeed2x();
    });

    this.hudWrap.querySelector('#hud-vfx-guard')?.addEventListener('click', () => {
      this.handlers.onPauseChange(true);
      this.openTelemetryModal();
    });

    this.hudWrap.querySelector('#btn-guide-close')?.addEventListener('click', () => {
      this.guideDismissed = true;
      this.hudWrap.querySelector('#hud-guide-pill')?.classList.add('hidden');
    });

    const towerBtnEl = this.hudWrap.querySelector<HTMLButtonElement>('#btn-tower');
    if (towerBtnEl) {
      let dragPid: number | null = null;
      let startX = 0;
      let startY = 0;
      let dragged = false;
      let handledByPointer = false;

      towerBtnEl.addEventListener('pointerdown', (ev) => {
        if (!this.handlers.onBeginTowerDrag) return;
        if (!this.handlers.onBeginTowerDrag(ev.clientX, ev.clientY)) return;
        dragPid = ev.pointerId;
        startX = ev.clientX;
        startY = ev.clientY;
        dragged = false;
        handledByPointer = true;
        towerBtnEl.setPointerCapture?.(ev.pointerId);
      });
      towerBtnEl.addEventListener('pointermove', (ev) => {
        if (dragPid !== ev.pointerId) return;
        if (!dragged && Math.hypot(ev.clientX - startX, ev.clientY - startY) > 16) {
          dragged = true;
        }
        this.handlers.onUpdateTowerDrag?.(ev.clientX, ev.clientY);
      });
      const finishTowerPointer = (ev: PointerEvent, cancel: boolean) => {
        if (dragPid !== ev.pointerId) return;
        dragPid = null;
        if (cancel) {
          this.handlers.onCancelTowerDrag?.();
        } else {
          this.handlers.onCommitTowerDrag?.(ev.clientX, ev.clientY, dragged);
        }
      };
      towerBtnEl.addEventListener('pointerup', (ev) => finishTowerPointer(ev, false));
      towerBtnEl.addEventListener('pointercancel', (ev) => finishTowerPointer(ev, true));
      towerBtnEl.addEventListener('click', () => {
        if (handledByPointer) {
          handledByPointer = false;
          return;
        }
        this.handlers.onDeployTower();
      });
    }

    this.hudWrap.querySelector('#btn-cycle-tower')?.addEventListener('click', () => {
      this.handlers.onCycleTower();
    });

    this.hudWrap.querySelector('#hud-dantian-pill')?.addEventListener('click', () => {
      const curId = this.handlers.getDantianCircuitId?.() ?? loadSelectedDantianCircuit();
      const idx = DANTIAN_CIRCUITS.findIndex((c) => c.id === curId);
      const next = DANTIAN_CIRCUITS[(idx + 1) % DANTIAN_CIRCUITS.length];
      this.handlers.onSelectDantianCircuit?.(next.id);
    });

    this.hudWrap.querySelector('#btn-dash')?.addEventListener('click', () => {
      this.handlers.onDash();
    });

    this.hudWrap.querySelector('#btn-ultimate')?.addEventListener('click', () => {
      this.handlers.onTriggerUltimate();
    });

    this.hudWrap.querySelector('#btn-open-forge')?.addEventListener('click', () => {
      this.openAiForgeModal();
    });

    this.hudWrap.querySelector('#btn-boss-counter')?.addEventListener('click', () => {
      this.handleBossCounterLoan();
    });

    this.bindFloatingTooltips();
  }

  private bindBackdropDismiss(): void {
    this.modalWrap.addEventListener('click', (e) => {
      if (e.target !== this.modalWrap) return;
      if (this.modalWrap.querySelector('#start-screen')) return;
      const closeBtn = this.modalWrap.querySelector<HTMLButtonElement>('.close-btn, [data-dismiss-modal]');
      if (closeBtn) closeBtn.click();
    });
  }

  private pulseHudButton(selector: string): void {
    const el = this.hudWrap.querySelector<HTMLElement>(selector);
    if (!el) return;
    el.classList.remove('key-pressed');
    void el.offsetWidth;
    el.classList.add('key-pressed');
    const prev = this.keyPulseTimers.get(el);
    if (prev) window.clearTimeout(prev);
    const tid = window.setTimeout(() => el.classList.remove('key-pressed'), 180);
    this.keyPulseTimers.set(el, tid);
  }

  private bindGlobalKeyboardShortcuts(): void {
    if (this.keydownBound) return;
    this.keydownBound = true;

    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.key === 'Escape') target?.blur();
        return;
      }
      if (document.querySelector('.ad-sim-backdrop')) return;

      const k = e.key.toLowerCase();
      const modalActive = this.modalWrap.classList.contains('active');

      // 1. Start Screen / Lobby Keyboard Navigation (Left/Right select realm, Enter launches!)
      if (modalActive && this.modalWrap.querySelector('#start-screen')) {
        if (k === 'arrowleft' || k === 'a' || k === 'arrowright' || k === 'd') {
          e.preventDefault();
          const unlockedBtns = Array.from(
            this.modalWrap.querySelectorAll<HTMLButtonElement>('[data-stage-id]:not(:disabled)')
          );
          if (unlockedBtns.length > 1) {
            const curIdx = Math.max(
              0,
              unlockedBtns.findIndex((b) => b.getAttribute('data-stage-id') === this.selectedStageId)
            );
            const delta = k === 'arrowleft' || k === 'a' ? -1 : 1;
            const nextBtn = unlockedBtns[(curIdx + delta + unlockedBtns.length) % unlockedBtns.length];
            nextBtn?.click();
          }
          return;
        }
        if (k === 'enter') {
          e.preventDefault();
          this.modalWrap.querySelector<HTMLButtonElement>('#btn-start-stage')?.click();
        }
        return;
      }

      // 2. Active Modal Keyboard Interactions (1/2/3 quick-pick on Roguelike modals + Esc dismiss!)
      if (modalActive) {
        const isPickModal = Boolean(
          this.modalWrap.querySelector('#levelup-modal, #branch-evolution-modal, #stage-fork-modal')
        );
        if (isPickModal) {
          // 280ms anti-misclick grace guard so mid-combat frantic presses never accidentally pick a card
          if (performance.now() - this.mandatoryModalOpenedAt < 280) return;
          if (k === '1' || k === '2' || k === '3') {
            const idx = Number(k) - 1;
            const cards = this.modalWrap.querySelectorAll<HTMLButtonElement>(
              '[data-choice], [data-branch-id], [data-fork-id]'
            );
            if (cards[idx]) {
              e.preventDefault();
              cards[idx].click();
            }
            return;
          }
          if (k === 'r' && this.handlers.getFreeRerollsLeft() > 0) {
            const rerollBtn = this.modalWrap.querySelector<HTMLButtonElement>('#btn-reroll-upgrades:not(:disabled)');
            if (rerollBtn) {
              e.preventDefault();
              rerollBtn.click();
            }
          }
          return;
        }

        if (k === 'escape' || (k === 'p' && this.modalWrap.querySelector('#pause-modal'))) {
          const closeBtn = this.modalWrap.querySelector<HTMLButtonElement>('.close-btn, [data-dismiss-modal]');
          if (closeBtn) {
            e.preventDefault();
            closeBtn.click();
          }
        }
        return;
      }

      // 3. Active Combat Shortcuts & Visual Tactile Keypress Feedback
      if (this.hudWrap.classList.contains('is-title-hidden')) return;

      if (k === 'escape' || k === 'p') {
        e.preventDefault();
        this.openPauseModal();
        return;
      }
      if (k === 'f') {
        e.preventDefault();
        this.pulseHudButton('#btn-open-forge');
        this.openAiForgeModal();
        return;
      }
      if (k === 'b') {
        e.preventDefault();
        this.handlers.onPauseChange(true);
        this.openCompendiumModal('spells');
        return;
      }
      if (k === 'm') {
        e.preventDefault();
        this.hudWrap.querySelector<HTMLButtonElement>('#btn-mute')?.click();
        return;
      }

      // Tactile visual recoil on combat skill & action dock
      if (k === ' ') this.pulseHudButton('#btn-dash');
      else if (k === 'e') this.pulseHudButton('#btn-tower');
      else if (k === 'r') this.pulseHudButton('#btn-cycle-tower');
      else if (k === 'q') this.pulseHudButton('#btn-ultimate');
      else if (k === '1') this.pulseHudButton('[data-slot="sword"]');
      else if (k === '2') this.pulseHudButton('[data-slot="ice"]');
      else if (k === '3') this.pulseHudButton('[data-slot="lightning"]');
      else if (k === '4') this.pulseHudButton('[data-slot="vortex"]');
      else if (k === '5') this.pulseHudButton('[data-slot="custom"]');
    });
  }

  private hideSkillTooltip(): void {
    this.tooltipEl?.classList.add('hidden');
  }

  private showSkillTooltip(anchor: HTMLElement, html: string): void {
    if (!this.tooltipEl) return;
    this.tooltipEl.innerHTML = html;
    this.tooltipEl.classList.remove('hidden');

    const rect = anchor.getBoundingClientRect();
    const tipW = Math.min(300, this.tooltipEl.offsetWidth || 260);
    const tipH = this.tooltipEl.offsetHeight || 110;
    const left = Math.max(12, Math.min(window.innerWidth - tipW - 12, rect.left + rect.width * 0.5 - tipW * 0.5));
    const preferTop = rect.top - tipH - 12;
    const top = preferTop >= 12 ? preferTop : Math.min(window.innerHeight - tipH - 12, rect.bottom + 10);
    this.tooltipEl.style.left = `${Math.round(left)}px`;
    this.tooltipEl.style.top = `${Math.round(top)}px`;
  }

  private bindFloatingTooltips(): void {
    const dock = this.hudWrap.querySelector('#hud-spell-dock');
    dock?.addEventListener('pointerover', (e) => {
      const btn = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-slot]');
      if (!btn || !this.lastHud) return;
      const slotKey = btn.getAttribute('data-slot');
      const s = this.lastHud.slots.find((sl) => sl.slotKey === slotKey);
      if (!s) return;
      const isSealed = !s.unlocked && !s.isCustom;
      const elMeta = ELEMENT_META[s.element];
      const trajLabel = TRAJECTORY_LABELS[s.trajectory] ?? s.trajectory;
      const roleKey = BUILTIN_SPELLS[s.slotKey]?.roleTag;
      const roleSpec = roleKey ? SKILL_ROLE_LABELS[roleKey] : null;
      const html = `
        <div class="tip-head">
          <strong style="color:${elMeta.cssColor}">${elMeta.icon} ${escapeAttr(s.name)}</strong>
          <span class="tip-lv">${isSealed ? '未习得' : s.level > 0 ? `${s.level}重` : '待创法'}</span>
        </div>
        <div class="tip-tags">
          <span>${elMeta.label}系</span>
          ${roleSpec ? `<span>${roleSpec.icon}${roleSpec.label}</span>` : ''}
          ${!isSealed ? `<span>${escapeAttr(trajLabel)}</span>` : ''}
          ${s.branchName ? `<span class="tip-branch">☯ ${escapeAttr(s.branchName)}</span>` : ''}
        </div>
        ${s.lv4ImprintTitle ? `<div class="tip-line">✦ 四重铸印：${escapeAttr(s.lv4ImprintTitle)}</div>` : ''}
        ${s.infusedCoreName ? `<div class="tip-line">💎 魂核灌注：${escapeAttr(s.infusedCoreName)}</div>` : ''}
        <div class="tip-next">${
          isSealed
            ? '🔒 升级时选择破封卡解锁此神通'
            : s.nextMilestone
              ? `▲ 下阶质变：${s.nextMilestone}`
              : s.active
                ? '★ 已臻圆满化境'
                : '点击打开万法参悟台 · 拼印破封专属秘传神通'
        }</div>
      `;
      this.showSkillTooltip(btn, html);
    });
    dock?.addEventListener('pointerout', (e) => {
      const related = (e as PointerEvent).relatedTarget as HTMLElement | null;
      if (!related || !dock.contains(related)) this.hideSkillTooltip();
    });

    const dantianBtn = this.hudWrap.querySelector<HTMLElement>('#hud-dantian-pill');
    dantianBtn?.addEventListener('pointerenter', () => {
      const dc = this.lastHud?.dantianCircuit;
      if (!dc) return;
      this.showSkillTooltip(
        dantianBtn,
        `
          <div class="tip-head">
            <strong style="color:${dc.accentCss}">${dc.icon} ${dc.name}</strong>
            <span class="tip-lv">${dc.cyclesCompleted}转 · ${dc.charge}%</span>
          </div>
          <div class="tip-line">循环蓄能满 100% 触发一次周天爆发</div>
          <div class="tip-next">🖱️ 点击可随时切换丹田周天因果回路</div>
        `
      );
    });
    dantianBtn?.addEventListener('pointerleave', () => this.hideSkillTooltip());

    const towerBtn = this.hudWrap.querySelector<HTMLElement>('#btn-tower');
    towerBtn?.addEventListener('pointerenter', () => {
      const hud = this.lastHud;
      if (!hud) return;
      const spec = TOWER_CATALOG[hud.selectedTowerKind];
      this.showSkillTooltip(
        towerBtn,
        `
          <div class="tip-head">
            <strong style="color:${ELEMENT_META[spec.element].cssColor}">${spec.icon} ${spec.name}</strong>
            <span class="tip-lv">${hud.towerSealed ? '已封阵' : `充能 ×${hud.towerCharges}`}</span>
          </div>
          <div class="tip-line">${hud.towerSealed ? '【孤峰剑意】誓约已永久封印灵塔布阵' : spec.description}</div>
          <div class="tip-next">⌨️ 按 [E] 布阵 · 同场两塔连成光栅，三塔聚成诛仙大阵</div>
        `
      );
    });
    towerBtn?.addEventListener('pointerleave', () => this.hideSkillTooltip());
  }

  private syncHudStaticLang(): void {
    const q = (sel: string) => this.hudWrap.querySelector(sel) as HTMLElement | null;
    const langBtn = q('#btn-lang');
    if (langBtn) langBtn.textContent = bi('🌐 英文', '🌐 中文');
    const gateLbl = q('#hud-gate-label');
    if (gateLbl) gateLbl.textContent = bi('⛩️ 护山气血', '⛩️ Gate HP');
    const ctrlHint = q('#hud-control-hint');
    if (ctrlHint) {
      ctrlHint.textContent = bi(
        '点击妖魔集火(+18%易伤) · 拖放落塔/E布阵(18秒自动蓄塔) · 闪金按Space完美破招 · Q剑仙法相 · F参悟',
        'Click foe to Focus (+18% Vuln) · Drag/E Tower (18s recharge) · Space on Gold Flash to Parry · Q Avatar · F Dao'
      );
    }
    const forgeLbl = q('#forge-lbl-txt');
    if (forgeLbl) forgeLbl.textContent = bi('万法参悟', 'Dao Forge');
    const guideKicker = q('#guide-kicker');
    if (guideKicker) guideKicker.textContent = bi('指引', 'Tip');
    const bossCounter = q('#btn-boss-counter');
    if (bossCounter) bossCounter.textContent = bi('📺 临阵借克制神通破盾！', '📺 Loan Counter Spell to Break Shield!');
    const domainBuff = q('#hud-domain-buff');
    if (domainBuff) {
      domainBuff.textContent = bi('☯ 阵眼增幅 · 全法术急速 +25% · 伤害 +25%', '☯ Terrace Resonance · Haste +25% · DMG +25%');
    }
    this.guideLastRenderedStep = -1;
  }

  public openPauseModal(): void {
    if (this.modalWrap.classList.contains('active')) return;
    this.hideSkillTooltip();
    this.handlers.onPauseChange(true);
    let restartArmed = false;

    const hud = this.lastHud;
    const rawStage = getStageSpec(this.handlers.getCurrentStageId());
    const stageShort = hud?.chapter
      ? locStageTitle(hud.chapter, hud.stageName || rawStage.name)
      : locStageTitle(rawStage.chapter, hud?.stageName || rawStage.name);
    const waveTxt = hud
      ? hud.runMode === 'tower'
        ? bi(`通天剑塔 · 第 ${hud.towerFloor ?? 1} 层`, `Sword Tower · Floor ${hud.towerFloor ?? 1}`)
        : hud.runMode === 'mine'
          ? bi('灵脉矿洞', 'Spirit Mine')
          : hud.runMode === 'boss_trial'
            ? bi('妖王试炼', 'Boss Trial')
            : hud.runMode === 'weekly_trial'
              ? bi('天劫周赛', 'Weekly Trial')
              : bi(`${stageShort} · 第 ${hud.wave}/${hud.totalWaves || 5} 波`, `${stageShort} · Wave ${hud.wave}/${hud.totalWaves || 5}`)
      : stageShort;

    const unlockedSkillsHtml = (hud?.slots ?? [])
      .filter((s) => s.unlocked || (s.isCustom && s.active))
      .map((s) => {
        const em = ELEMENT_META[s.element];
        const bTxt = s.branchName ? `·${escapeAttr(s.branchName)}` : '';
        const dispName = locSpellName(s.slotKey, s.name);
        return `<span class="pause-skill-chip" style="--pc:${em.cssColor}">${em.icon} ${escapeAttr(dispName)} <b>${bi(`${s.level}重`, `T${s.level}`)}${bTxt}</b></span>`;
      })
      .join('');

    this.modalWrap.classList.add('active');
    this.modalWrap.classList.remove('is-start-backdrop');
    this.modalWrap.innerHTML = `
      <div class="pause-modal guochao-modal" id="pause-modal">
        <div class="modal-header">
          <div>
            <h2>${bi('⏸ 战局暂歇 · 道心观照', '⏸ Paused · Build Overview')}</h2>
            <p class="modal-sub">${waveTxt}${
              hud
                ? bi(
                    ` · 第 ${hud.level} 重 ${hud.realmName} · 斩妖 ${hud.kills}`,
                    ` · Tier ${hud.level} · Kills ${hud.kills}`
                  )
                : ''
            }</p>
          </div>
          <button class="close-btn" id="btn-pause-x" data-dismiss-modal title="${bi('继续战斗 (Esc)', 'Resume (Esc)')}">✕</button>
        </div>

        <div class="pause-build-box">
          <div class="pause-build-label">${bi('当前已修神通与构筑', 'Active Spells & Build')}</div>
          <div class="pause-skills-wrap">
            ${unlockedSkillsHtml || `<span class="pause-empty">${bi('初入山门 · 仅修青云剑诀', 'Starter Build · Azure Flying Swords')}</span>`}
          </div>
        </div>

        ${this.renderDamageBreakdownHtml(bi('本局实时输出占比', 'Live Damage Breakdown'))}

        <div class="pause-actions-grid">
          <button class="btn-gold pause-resume-btn" id="btn-pause-resume" data-dismiss-modal>${bi('▶ 继续守山', '▶ Resume')} <kbd>Esc</kbd></button>
          <button class="pause-menu-btn" id="btn-pause-sect">${bi('🏯 宗门道场', '🏯 Sect Talents')}</button>
          <button class="pause-menu-btn" id="btn-pause-codex">${bi('📖 山海万法图鉴', '📖 Compendium')}</button>
          <button class="pause-menu-btn" id="btn-pause-tel">${
            isQaDebugEnabled()
              ? bi('📊 画质与爽点数据', '📊 Quality & Telemetry')
              : bi('⚙️ 画质与稳帧设置', '⚙️ Graphics Settings')
          }</button>
          <button class="pause-menu-btn is-warn" id="btn-pause-restart">${bi('↻ 重开本关', '↻ Restart Stage')}</button>
          <button class="pause-menu-btn is-lobby" id="btn-pause-lobby">${bi('🏠 返回山门主界面', '🏠 Back to Lobby')}</button>
        </div>
      </div>
    `;

    const resumeRun = () => this.closeModal(true);
    this.modalWrap.querySelector('#btn-pause-x')?.addEventListener('click', resumeRun);
    this.modalWrap.querySelector('#btn-pause-resume')?.addEventListener('click', resumeRun);

    this.modalWrap.querySelector('#btn-pause-sect')?.addEventListener('click', () => {
      this.openSectHallModal(() => this.closeModal(true));
    });

    this.modalWrap.querySelector('#btn-pause-codex')?.addEventListener('click', () => {
      this.openCompendiumModal('spells', () => this.closeModal(true));
    });

    this.modalWrap.querySelector('#btn-pause-tel')?.addEventListener('click', () => {
      this.openTelemetryModal();
    });

    const restartBtn = this.modalWrap.querySelector<HTMLButtonElement>('#btn-pause-restart');
    restartBtn?.addEventListener('click', () => {
      if (!restartArmed) {
        restartArmed = true;
        restartBtn.classList.add('is-armed');
        restartBtn.textContent = '⚠️ 再次点击确认重开';
        return;
      }
      this.closeModal(false);
      this.handlers.onRestart();
    });

    this.modalWrap.querySelector('#btn-pause-lobby')?.addEventListener('click', () => {
      if (this.lastHud) {
        feelTelemetry.recordMidRunQuit(this.lastHud.wave, this.lastHud.perfStats?.p99FrameMs ?? 16);
      }
      this.handlers.onPauseChange(true);
      this.openStartScreen();
      this.showToast('🏠 已返回青云山门主界面');
    });
  }

  private resetRunUiCaches(): void {
    this.lastBossKey = null;
    this.lastBossPhase = 1;
    this.lastCausalCombo = 0;
    this.lastCausalFeedSig = '';
    this.lastBondsSig = '';
    this.lastResonanceSig = '';
    this.lastOathSig = '';
    this.guideStep = 0;
    this.guideStartedAt = performance.now();
    this.guideLastRenderedStep = -1;
    this.runAdCounts = {};
    this.bossBannerEl.classList.remove('show');
  }

  private getRunAdRemaining(placement: AdPlacement): number | null {
    const cap = AD_PLACEMENT_SPECS[placement]?.perRunCap;
    if (!cap || cap <= 0) return null;
    const used = this.runAdCounts[placement] ?? 0;
    return Math.max(0, cap - used);
  }

  private canUseRunAd(placement: AdPlacement): boolean {
    const rem = this.getRunAdRemaining(placement);
    if (rem !== null && rem <= 0) return false;
    return platform.canShowAd(placement).allowed;
  }

  private recordRunAdUse(placement: AdPlacement): void {
    this.runAdCounts[placement] = (this.runAdCounts[placement] ?? 0) + 1;
  }

  private syncAutoPilotButton(enabled: boolean): void {
    const btn = this.hudWrap.querySelector('#btn-autopilot') as HTMLElement | null;
    if (!btn) return;
    btn.classList.toggle('active-tool', enabled);
    btn.textContent = enabled ? '🤖托管' : '🖐️手动';
  }

  private refreshCodexDot(count: number): void {
    const dot = this.hudWrap.querySelector('#codex-red-dot') as HTMLElement | null;
    if (!dot) return;
    dot.classList.toggle('hidden', count <= 0);
    if (count > 0) dot.textContent = count > 9 ? '9+' : String(count);
  }

  public showToast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.toggle('boss-active', Boolean(this.lastHud?.boss));
    this.toastEl.classList.add('show');
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('show');
    }, 2800);
  }

  private syncBossAvatarImg(img: HTMLImageElement | null, bossId: string): void {
    if (!img || img.dataset.bossId === bossId) return;
    img.dataset.bossId = bossId;
    const spriteUrl = getBossPortraitUrl(bossId);
    img.style.display = 'block';
    const fallbackEl = img.nextElementSibling as HTMLElement | null;
    if (fallbackEl) fallbackEl.style.display = 'none';
    img.classList.add('is-sprite-portrait');
    img.onerror = () => {
      if (img.dataset.fallbackTried !== '1') {
        img.dataset.fallbackTried = '1';
        img.classList.remove('is-sprite-portrait');
        img.src = ASSET_ICONS.bossFlame;
      } else {
        img.style.display = 'none';
        if (fallbackEl) fallbackEl.style.display = 'flex';
      }
    };
    img.dataset.fallbackTried = '0';
    img.src = spriteUrl;
  }

  public showBossArrivalBanner(boss: BossHudInfo, isPhase2 = false): void {
    const bMeta = ELEMENT_META[boss.element];
    const wMeta = ELEMENT_META[boss.weakness];
    const kickerEl = this.bossBannerEl.querySelector('#boss-alert-kicker');
    const nameEl = this.bossBannerEl.querySelector('#boss-alert-name');
    const originEl = this.bossBannerEl.querySelector('#boss-alert-origin');
    const traitEl = this.bossBannerEl.querySelector('#boss-alert-trait');
    const weakEl = this.bossBannerEl.querySelector('#boss-alert-weak');
    const avatarEl = this.bossBannerEl.querySelector('#boss-alert-avatar-img') as HTMLImageElement | null;
    this.syncBossAvatarImg(avatarEl, boss.id);

    if (kickerEl) {
      kickerEl.textContent = isPhase2
        ? bi('✦ 狂暴二阶段 · 护盾重燃 · 闪金破招反斩 ✦', '✦ ENRAGED PHASE 2 · SHIELD REIGNITED · PARRY RED RINGS ✦')
        : bi('✦ 妖劫降世 · 大妖压境 ✦', '✦ DEMON TRIBULATION · BOSS APPROACHING ✦');
    }
    if (nameEl) nameEl.textContent = `${bMeta.icon} ${locBossName(boss.id, boss.name)}`;
    if (originEl) {
      const origin = BOSS_CATALOG[boss.id]?.shanhaiOrigin?.trim() || '';
      originEl.textContent = origin;
      originEl.classList.toggle('hidden', !origin || isEn());
    }
    if (traitEl) traitEl.textContent = locBossTrait(boss.id, boss.traitHint);
    if (weakEl) {
      weakEl.textContent = bi(
        `弱点：${wMeta.icon}${wMeta.label} ×300%`,
        `Weakness: ${wMeta.icon}${locElement(boss.weakness, wMeta.label)} ×300%`
      );
    }

    this.bossBannerEl.style.setProperty('--boss-accent', bMeta.cssColor);
    this.bossBannerEl.classList.toggle('phase-2', isPhase2);
    this.bossBannerEl.classList.remove('show');
    void this.bossBannerEl.offsetWidth;
    this.bossBannerEl.classList.add('show');

    if (this.bossBannerTimer) window.clearTimeout(this.bossBannerTimer);
    this.bossBannerTimer = window.setTimeout(() => {
      this.bossBannerEl.classList.remove('show');
    }, isPhase2 ? 2600 : 3400);
  }

  public closeModal(resume = true): void {
    this.modalWrap.innerHTML = '';
    this.modalWrap.classList.remove('active', 'is-start-backdrop');
    if (resume) {
      this.handlers.onPauseChange(false);
    }
  }

  private formatCompactDamage(val: number): string {
    if (val >= 100000000) return `${(val / 100000000).toFixed(2)}亿`;
    if (val >= 10000) return `${(val / 10000).toFixed(1)}万`;
    return Math.round(val).toLocaleString();
  }

  private renderDamageBreakdownHtml(title = '本局输出构成 · 伤害占比'): string {
    const entries = this.handlers.getDamageBreakdown?.() ?? [];
    if (!entries.length) return '';
    const top5 = entries.slice(0, 5);
    const total = entries.reduce((sum, e) => sum + e.damage, 0);
    const rowsHtml = top5
      .map((e, idx) => {
        const isMvp = idx === 0;
        return `
          <div class="dps-row ${isMvp ? 'is-mvp' : ''}">
            <div class="dps-row-head">
              <span class="dps-name">${isMvp ? '<em class="dps-mvp-tag">👑首功</em>' : ''}${e.icon} ${e.label}</span>
              <span class="dps-vals"><strong>${this.formatCompactDamage(e.damage)}</strong> <small>${e.pct}%</small></span>
            </div>
            <div class="dps-track">
              <div class="dps-fill" style="width:${Math.max(4, Math.min(100, e.pct))}%;background:${e.color}"></div>
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="dps-breakdown-box">
        <div class="dps-box-head">
          <span>⚔️ ${title}</span>
          <span class="dps-total">总伤 ${this.formatCompactDamage(total)}</span>
        </div>
        <div class="dps-rows">${rowsHtml}</div>
      </div>
    `;
  }

  // ==================== START SCREEN: 国潮动态主界面 + 六重秘境通透布局 ====================

  public openStartScreen(): void {
    this.hideSkillTooltip();
    this.hudWrap.classList.add('is-title-hidden');
    this.bossBannerEl.classList.remove('show');

    const renderStart = () => {
      const profile = sectMeta.getProfile();
      const unclaimed = compendium.getUnclaimedCount();
      const adMilestoneDots = progression.getAdMilestoneSnapshot().unclaimedCount;
      const patrolDots = staminaPatrol.getRedDotCount();
      const runeDots = runeStore.getRedDotCount();
      const artifactDots = artifactStore.getRedDotCount();
      const beastDots = beastStore.getRedDotCount();
      const dungeonDots = dungeonStore.getRedDotCount();
      const sevenDayDots = progression.getSevenDaySnapshot().unclaimedCount;
      const topZeigGoal = computeZeigarnikGoals()[0];
      const pendingTrial = spellCodex.getPendingTrialSpell();
      const maxUnlockedIdx = Math.min(STAGE_CATALOG.length - 1, profile.unlockedStageIndex ?? 0);
      const metaBonuses = computeAllMetaBonuses();
      const playerPower = metaBonuses.combatPower;
      const realmCult = resolveCultivationRealm(sectMeta.getHighestClearedChapter());

      // Ensure selected stage is unlocked
      let selSpec = getStageSpec(this.selectedStageId);
      if (selSpec.index > maxUnlockedIdx) {
        this.selectedStageId = STAGE_CATALOG[maxUnlockedIdx].id;
        selSpec = getStageSpec(this.selectedStageId);
      }

      const activeRealmId = selSpec.realmId;
      const realmTabsHtml = REALM_CATALOG.map((rm) => {
        const firstChIdx = (rm.chapterRange[0] - 1);
        const realmLocked = firstChIdx > maxUnlockedIdx;
        const isActive = rm.id === activeRealmId;
        return `
          <button
            class="realm-tab-btn ${isActive ? 'is-active' : ''} ${realmLocked ? 'is-locked' : ''}"
            data-realm-id="${rm.id}"
            style="--realm-accent:${rm.accent}"
            ${realmLocked ? 'disabled' : ''}
            title="${rm.name}（第${rm.chapterRange[0]}-${rm.chapterRange[1]}章）"
          >
            <span>${rm.icon}</span>
            <span>${locRealmTab(rm.id, rm.shortName)}</span>
          </button>
        `;
      }).join('');

      const stagesInRealm = getStagesInRealm(activeRealmId);
      const stageRailHtml = stagesInRealm.map((st) => {
        const locked = st.index > maxUnlockedIdx;
        const cleared = profile.clearedStageIds.includes(st.id);
        const stars = profile.stageBestStars[st.id] ?? 0;
        const selected = st.id === this.selectedStageId && !locked;
        const finalBoss = BOSS_CATALOG[st.finalBossId];
        const finalSprite = getBossPortraitUrl(st.finalBossId);
        const starsHtml = [1, 2, 3]
          .map((n) => `<span class="st-star ${n <= stars ? 'lit' : ''}">★</span>`)
          .join('');
        const shortName = isEn()
          ? locStageTitle(st.chapter, st.name).replace(/^Ch\.\d+\s*·\s*/, '')
          : st.name.split('·').pop()?.trim() ?? st.name;

        return `
          <button class="stage-rail-tile ${selected ? 'is-selected mythic-shimmer' : ''} ${locked ? 'is-locked' : ''} ${st.isMilestone ? 'is-milestone' : ''}" data-stage-id="${st.id}" ${locked ? 'disabled' : ''}>
            <div class="rail-tile-top">
              <span class="rail-idx">${bi(`第${st.chapter}章`, `Ch.${st.chapter}`)}</span>
              <span class="rail-stars">${locked ? '🔒' : starsHtml}</span>
            </div>
            <div class="rail-boss-thumb">
              ${renderBespokeImg(finalSprite, '👹', 'stage-boss-img', finalBoss?.name ?? st.name)}
              ${cleared ? `<span class="rail-cleared-mark" title="${bi('已首通', 'Cleared')}">✓</span>` : ''}
            </div>
            <div class="rail-name">${shortName}</div>
            <div class="rail-power-badge">⚔️${formatChineseNumber(st.recCombatPower)}</div>
            <div class="rail-tag">${st.themeTag}</div>
          </button>
        `;
      }).join('');

      const selCleared = profile.clearedStageIds.includes(selSpec.id);
      const selStars = profile.stageBestStars[selSpec.id] ?? 0;
      const selMidBoss = BOSS_CATALOG[selSpec.midBossId];
      const selFinalBoss = BOSS_CATALOG[selSpec.finalBossId];
      const selFinalSprite = getBossPortraitUrl(selSpec.finalBossId);
      const selBpHint = selSpec.firstClearBlueprints ? ` +📐${selSpec.firstClearBlueprints}` : '';
      const selStarsHtml = [1, 2, 3]
        .map((n) => `<span class="st-star ${n <= selStars ? 'lit' : ''}">★</span>`)
        .join('');
      const freeFirstRun = profile.runsPlayed === 0 && selSpec.index === 0;
      const readiness = getPowerReadinessBadge(playerPower, selSpec.recCombatPower);

      const renderDot = (n: number) =>
        n > 0 ? `<span class="nav-red-dot">${n > 9 ? '9+' : n}</span>` : '';

      this.modalWrap.classList.add('active', 'is-start-backdrop');
      this.modalWrap.innerHTML = `
        <div class="start-screen is-breathing-lobby" id="start-screen">
          <div class="lobby-top-zone">
            <div class="lobby-header-row">
              <div class="lobby-brand">
                <div class="start-emblem">
                  ${renderBespokeImg(ASSET_ICONS.spellAiForge, '☯', 'start-emblem-img', '万法归宗')}
                </div>
                <div class="lobby-brand-copy">
                  <div class="start-kicker">${bi('六大秘境三十章 · 288格灵脉因果 · 残卷参悟流派', '3D Xianxia Action-Roguelike Tower Defense · Elemental Combos & Fusions')}</div>
                  <h1 class="start-title start-title-logo-wrap">
                    <img class="start-title-logo" src="./assets/ui/title_logo_wanfa.webp" alt="万法归宗" decoding="async" onerror="this.style.display='none';if(this.nextElementSibling){this.nextElementSibling.style.display='inline';}" /><span class="start-title-fallback" style="display:none">${bi('万 法 归 宗', 'MYRIAD DAO')}</span>
                  </h1>
                </div>
              </div>

              <div class="start-top-bar">
                <div class="start-stamina-host" id="start-stamina-host"></div>
                <span class="start-pill lobby-realm-pill" title="${bi(`主线通关突破大境界，当前全属性倍率 ×${realmCult.current.damageMult.toFixed(2)}`, `Realm Multiplier ×${realmCult.current.damageMult.toFixed(2)}`)}">${realmCult.current.icon} <strong>${locCultivation(realmCult.current.name)}</strong></span>
                <span class="start-pill">⚡ <strong>${formatChineseNumber(playerPower)}</strong></span>
                <span class="start-pill">💎 <strong>${formatChineseNumber(profile.spiritStones)}</strong></span>
                <button class="lobby-lang-btn" id="btn-lobby-lang" title="${bi('切换中/英界面语言', 'Switch Language (ZH/EN)')}">${bi('🌐 英文', '🌐 中文')}</button>
                <button class="lobby-mute-btn" id="btn-lobby-mute" title="${bi('开关音效', 'Toggle Audio')}">${sfx.isMuted() ? '🔇' : '🔊'}</button>
              </div>
            </div>

            <div class="lobby-notices-row">
              ${this.renderZeigarnikBannerHtml(topZeigGoal)}
              ${
                pendingTrial
                  ? `<div class="start-trial-pill" id="start-trial-pill"><span>📜 偷学玉简：<strong>《${escapeAttr(pendingTrial.spell.name)}》</strong>${pendingTrial.inviter ? `（${escapeAttr(pendingTrial.inviter)} 传道）` : ''}</span><small>开战自动载入</small></div>`
                  : ''
              }
            </div>
          </div>

          <div class="lobby-viewport-spacer" aria-hidden="true"></div>

          <div class="lobby-bottom-zone">
            <div class="lobby-stage-deck">
              <div class="stage-rail-wrap">
                <div class="stage-rail-label">
                  <span>${bi('🏔️ 六大秘境择关（← / → 切换 · 双击速开）', '🏔️ Select Chapter (← / → · Double-click to Start)')}</span>
                  <span class="stage-rail-progress">${bi(`已解锁 ${maxUnlockedIdx + 1} / ${STAGE_CATALOG.length} 章`, `Unlocked ${maxUnlockedIdx + 1} / ${STAGE_CATALOG.length}`)}</span>
                </div>
                <div class="realm-tab-strip">${realmTabsHtml}</div>
                <div class="stage-rail-strip is-5col">${stageRailHtml}</div>
              </div>

              <div class="stage-spotlight-card jade-panel">
                <div class="spotlight-top">
                  <div class="spotlight-boss-thumb">
                    ${renderBespokeImg(selFinalSprite, '👹', 'stage-boss-img', selFinalBoss?.name ?? selSpec.name)}
                  </div>
                  <div class="spotlight-meta">
                    <div class="spotlight-title-row">
                      <span class="stage-name">${locStageTitle(selSpec.chapter, selSpec.name)}</span>
                      <span class="stage-stars">${selStarsHtml}</span>
                    </div>
                    <div class="stage-sub">${
                      isEn()
                        ? `${selSpec.totalWaves} Waves · Boss: ${locBossName(selSpec.midBossId, selMidBoss?.name ?? '')} / <strong>${locBossName(selSpec.finalBossId, selFinalBoss?.name ?? '')}</strong>${selSpec.dualBossWave5 ? ' · 👑 Dual Boss' : ''}`
                        : `${selSpec.subtitle} · ${selSpec.totalWaves} 波渡劫 · 大妖：${selMidBoss?.name ?? ''} / <strong>${selFinalBoss?.name ?? ''}</strong>${selSpec.dualBossWave5 ? ' · 👑双王压境' : ''}`
                    }</div>
                    <div class="spotlight-pills">
                      <span class="power-readiness-pill is-${readiness.cssClass}">${bi(`⚔️ 推荐 ${formatChineseNumber(selSpec.recCombatPower)} · ${readiness.label}`, `⚔️ Rec. Power ${formatChineseNumber(selSpec.recCombatPower)}`)}</span>
                      <span class="stage-terrain-pill" title="${escapeAttr(selSpec.terrainDesc)}">${selSpec.terrainTitle}</span>
                      <span class="stage-reward-tag">${selCleared ? bi('✓ 已首通', '✓ Cleared') : bi(`首通 +💎${selSpec.firstClearStones}${selBpHint}`, `1st Clear +💎${selSpec.firstClearStones}${selBpHint}`)} · ${bi(`灵石 ×${selSpec.rewardMult.toFixed(1)}`, `Stones ×${selSpec.rewardMult.toFixed(1)}`)}</span>
                    </div>
                  </div>
                </div>
                <div class="spotlight-desc">${
                  isEn()
                    ? 'Click enemies to Focus (+18% Vuln), deploy Spirit Towers (18s auto-recharge), and Parry gold-flashing Boss telegraphs!'
                    : `${selSpec.biomeAffix ? `【${selSpec.biomeAffix}】` : ''}${selSpec.terrainDesc}`
                }</div>
                <button class="btn-gold start-play-btn pulse-btn" id="btn-start-stage">
                  ${bi(
                    `⚔️ 开始守山渡劫 · ${freeFirstRun ? '首战免灵气' : '耗5灵气'}`,
                    `⚔️ Defend the Mountain · ${freeFirstRun ? 'Free 1st Run' : '5 Qi'}`
                  )} <kbd class="cta-kbd">Enter</kbd>
                </button>
              </div>
            </div>

            <div class="lobby-dock-bar jade-panel">
              <div class="dock-cluster">
                <span class="dock-cluster-lbl">${bi('仙途养成', 'Upgrades')}</span>
                <button class="dock-icon-btn" id="btn-start-sect"><span class="di">🏯</span><span class="dl">${bi('宗门', 'Sect')}</span></button>
                <button class="dock-icon-btn" data-comm-tab="artifacts"><span class="di">🗡️</span><span class="dl">${bi('法宝', 'Relics')}</span>${renderDot(artifactDots)}</button>
                <button class="dock-icon-btn" data-comm-tab="runes"><span class="di">🔮</span><span class="dl">${bi('道纹', 'Runes')}</span>${renderDot(runeDots)}</button>
                <button class="dock-icon-btn" data-comm-tab="beasts"><span class="di">🐾</span><span class="dl">${bi('灵兽', 'Beasts')}</span>${renderDot(beastDots)}</button>
              </div>
              <span class="dock-divider" aria-hidden="true"></span>
              <div class="dock-cluster">
                <span class="dock-cluster-lbl">${bi('秘境奇遇', 'Modes')}</span>
                <button class="dock-icon-btn" data-comm-tab="dungeons"><span class="di">⚔️</span><span class="dl">${bi('试炼', 'Trials')}</span>${renderDot(dungeonDots)}</button>
                <button class="dock-icon-btn" data-comm-tab="patrol"><span class="di">⛰️</span><span class="dl">${bi('闭关', 'Idle')}</span>${renderDot(patrolDots)}</button>
                <button class="dock-icon-btn" id="btn-start-compendium"><span class="di">📖</span><span class="dl">${bi('图鉴', 'Index')}</span>${renderDot(unclaimed)}</button>
                <button class="dock-icon-btn" id="btn-start-codex"><span class="di">📚</span><span class="dl">${bi('藏经', 'Codex')}</span><span class="dock-count">${spellCodex.list().length}</span></button>
                <button class="dock-icon-btn" data-comm-tab="seven_day"><span class="di">🎁</span><span class="dl">${bi('七日', '7-Day')}</span>${renderDot(sevenDayDots)}</button>
                <button class="dock-icon-btn" data-comm-tab="ad_milestone"><span class="di">🏮</span><span class="dl">${bi('商道', 'Hall')}</span>${renderDot(adMilestoneDots)}</button>
              </div>
            </div>

            <div class="lobby-compliance-strip" role="contentinfo">
              ${
                isEn()
                  ? `<span class="cadpa-badge">12+</span><span class="health-notice-txt">Myriad Dao · 3D WebGL2 Action-Roguelike Tower Defense · Play free in browser (EN / 中文)</span>`
                  : `<span class="cadpa-badge" title="适龄提示：本游戏适用于年满12周岁及以上的用户">12+ 适龄提示</span>
              <button type="button" class="privacy-link-btn" id="btn-lobby-privacy">📜 隐私保护指引</button>
              <span class="health-notice-txt">抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。</span>`
              }
            </div>
          </div>
        </div>
      `;

      const staminaHost = this.modalWrap.querySelector('#start-stamina-host') as HTMLElement | null;
      if (staminaHost && this.commercialUi) {
        this.commercialUi.mountStaminaPill(staminaHost, () => renderStart());
      }

      const startSelectedStage = () => {
        sfx.unlock();
        const curProfile = sectMeta.getProfile();
        const curSpec = getStageSpec(this.selectedStageId);
        const launchBattle = () => {
          this.resetRunUiCaches();
          this.hudWrap.classList.remove('is-title-hidden');
          this.closeModal(false);
          this.handlers.onStartStage(this.selectedStageId);
        };
        if (this.commercialUi) {
          this.commercialUi.tryConsumeStaminaForRun(
            curProfile.runsPlayed,
            curSpec.index === 0,
            launchBattle,
            () => renderStart()
          );
        } else {
          launchBattle();
        }
      };

      this.modalWrap.querySelector('#btn-lobby-lang')?.addEventListener('click', () => {
        const next = toggleUiLang();
        this.showToast(next === 'en' ? '🌐 Switched to English UI' : '🌐 已切换为纯中文界面');
      });

      this.modalWrap.querySelector('#btn-lobby-mute')?.addEventListener('click', () => {
        sfx.setMuted(!sfx.isMuted());
        const muteHudBtn = this.hudWrap.querySelector('#btn-mute');
        if (muteHudBtn) muteHudBtn.textContent = sfx.isMuted() ? '🔇' : '🔊';
        renderStart();
      });

      this.modalWrap.querySelectorAll('[data-zeig-go]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tab = btn.getAttribute('data-zeig-go') as RetentionTargetTab;
          this.openRetentionDestination(tab, () => renderStart());
        });
      });

      this.modalWrap.querySelectorAll('[data-realm-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const rid = btn.getAttribute('data-realm-id') as typeof activeRealmId;
          const inRealm = getStagesInRealm(rid).filter((s) => s.index <= maxUnlockedIdx);
          if (inRealm.length > 0) {
            // Select the latest unlocked chapter in that realm for instant playability!
            const target = inRealm[inRealm.length - 1];
            this.selectedStageId = target.id;
            renderStart();
          }
        });
      });

      this.modalWrap.querySelectorAll('[data-stage-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sid = btn.getAttribute('data-stage-id')!;
          if (sid !== this.selectedStageId) {
            this.selectedStageId = sid;
            renderStart();
          }
        });
        btn.addEventListener('dblclick', () => {
          const sid = btn.getAttribute('data-stage-id')!;
          this.selectedStageId = sid;
          startSelectedStage();
        });
      });

      this.modalWrap.querySelector('#btn-start-stage')?.addEventListener('click', startSelectedStage);

      this.modalWrap.querySelector('#btn-start-sect')?.addEventListener('click', () => {
        this.openSectHallModal(() => renderStart());
      });

      this.modalWrap.querySelector('#btn-start-compendium')?.addEventListener('click', () => {
        this.openCompendiumModal('spells', () => renderStart());
      });

      this.modalWrap.querySelector('#btn-start-codex')?.addEventListener('click', () => {
        this.openCompendiumModal('codex', () => renderStart());
      });

      this.modalWrap.querySelectorAll('[data-comm-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tab = btn.getAttribute('data-comm-tab') as CommercialHubTab;
          this.commercialUi?.openCommercialHubModal(tab, () => renderStart());
        });
      });

      this.modalWrap.querySelector('#btn-lobby-privacy')?.addEventListener('click', async () => {
        const openedNative = await platform.openPrivacyContract();
        if (!openedNative) {
          this.openPrivacyGuideModal(() => renderStart());
        }
      });
    };

    renderStart();
  }

  private openPrivacyGuideModal(onClose: () => void): void {
    this.modalWrap.classList.add('active');
    this.modalWrap.classList.remove('is-start-backdrop');
    this.modalWrap.innerHTML = `
      <div class="compact-modal guochao-modal">
        <div class="modal-header">
          <h3>📜 隐私保护与适龄提示</h3>
          <button class="close-btn" id="privacy-close">✕</button>
        </div>
        <div style="text-align:left;font-size:12.5px;line-height:1.65;color:#d6f1ef;display:flex;flex-direction:column;gap:8px;padding:6px 2px 10px">
          <div><strong style="color:#7dd3fc">一、适龄提示（12+）</strong>：本游戏为国风修仙题材休闲策略割草游戏，适用于年满 12 周岁及以上的用户。请合理安排游戏时间，注意劳逸结合。</div>
          <div><strong style="color:#fde68a">二、本地存储说明</strong>：本游戏仅在您的设备本地保存通关进度、宗门养成与画质偏好，不主动收集手机号、通讯录、精准定位或生物特征等敏感个人信息。</div>
          <div><strong style="color:#fde68a">三、激励观礼说明</strong>：游戏内激励视频完全由您主动点击触发，无任何强制弹窗广告与消费诱导，您可随时自由选择是否观看。</div>
        </div>
        <button class="btn-gold" id="privacy-ack">已知晓并返回</button>
      </div>
    `;
    this.modalWrap.querySelector('#privacy-close')?.addEventListener('click', onClose);
    this.modalWrap.querySelector('#privacy-ack')?.addEventListener('click', onClose);
  }

  // ==================== HUD UPDATE ====================

  public updateHud(hud: GameHudSnapshot): void {
    this.lastHud = hud;
    const q = (sel: string) => this.hudWrap.querySelector(sel) as HTMLElement | null;

    q('#hud-realm')!.textContent = bi(`第 ${hud.level} 重 · ${hud.realmName}`, `Tier ${hud.level} · Cultivator`);
    const lvSeal = q('#hud-lv-seal');
    if (lvSeal) lvSeal.textContent = `${hud.level}`;
    q('#hud-kills')!.textContent = bi(`斩妖 ${hud.kills} · 同屏 ${hud.enemyCount}`, `Kills ${hud.kills} · Foes ${hud.enemyCount}`);
    const gateRatio = Math.max(0, hud.gateHp / Math.max(1, hud.gateMaxHp));
    const hpRatio = Math.max(0, hud.heroHp / Math.max(1, hud.heroMaxHp));
    q('#hud-gate-txt')!.textContent = `${hud.gateHp}/${hud.gateMaxHp}`;
    const gateBar = q('#hud-gate-bar')!;
    gateBar.style.width = `${gateRatio * 100}%`;
    gateBar.classList.toggle('is-danger', gateRatio < 0.35);
    q('#hud-hp-txt')!.textContent = `${hud.heroHp}/${hud.heroMaxHp}`;
    const hpBar = q('#hud-hp-bar')!;
    hpBar.style.width = `${hpRatio * 100}%`;
    hpBar.classList.toggle('is-danger', hpRatio < 0.3);
    q('#hud-xp-bar')!.style.width = `${Math.min(100, (hud.xp / Math.max(1, hud.xpNext)) * 100)}%`;

    const ctrlHint = q('#hud-control-hint');
    if (ctrlHint) {
      const elapsedSec = (performance.now() - this.guideStartedAt) / 1000;
      ctrlHint.classList.toggle('is-faded', elapsedSec > 14);
    }

    const linkTxt = hud.triTowerActive
      ? bi(' · 🔺诛仙大阵', ' · 🔺Tri-Array')
      : hud.towerLinkCount > 0
      ? bi(` · 光栅×${hud.towerLinkCount}`, ` · Grid×${hud.towerLinkCount}`)
      : '';
    const stageSpec = getStageSpec(hud.stageId || 'stage_qingyun');
    const stageShort = locStageTitle(hud.chapter ?? stageSpec.chapter, hud.stageName || stageSpec.name);
    const wavePart = hud.endlessMode
      ? bi(`无尽第 ${hud.wave} 波`, `Endless Wave ${hud.wave}`)
      : bi(`第 ${hud.wave}/${hud.totalWaves || 5} 波`, `Wave ${hud.wave}/${hud.totalWaves || 5}`);
    const statusPart = hud.boss
      ? bi('大妖压境!', 'BOSS ALERT!')
      : hud.towerSealed
      ? bi('⚔️孤峰剑意', '⚔️Lone Blade')
      : bi(`阵塔 ${hud.activeTowerCount}/${hud.maxTowers}${linkTxt}`, `Towers ${hud.activeTowerCount}/${hud.maxTowers}${linkTxt}`);
    const waveEl = q('#hud-wave')!;
    if (hud.runMode === 'mine') {
      const secLeft = Math.max(0, Math.ceil(hud.dungeonTimerLeft ?? 0));
      waveEl.textContent = bi(`⛏️ 灵脉矿洞 · 剩余 ${secLeft}秒 · 斩妖爆灵石`, `⛏️ Spirit Mine · ${secLeft}s left`);
    } else if (hud.runMode === 'tower') {
      const secLeft = Math.max(0, Math.ceil(hud.dungeonTimerLeft ?? 0));
      waveEl.textContent = bi(`🗼 通天剑塔 · 第 ${hud.towerFloor ?? 1} 层 · 剩余 ${secLeft}秒`, `🗼 Sword Tower · F${hud.towerFloor ?? 1} · ${secLeft}s`);
    } else if (hud.runMode === 'boss_trial') {
      const secLeft = Math.max(0, Math.ceil(hud.dungeonTimerLeft ?? 0));
      const dmgVal = Math.round(hud.bossTrialDamage ?? 0).toLocaleString();
      waveEl.textContent = bi(`👹 妖王试炼 · 累计伤害 ${dmgVal} · 剩余 ${secLeft}秒`, `👹 Boss Trial · DMG ${dmgVal} · ${secLeft}s`);
    } else if (hud.runMode === 'weekly_trial') {
      const secLeft = Math.max(0, Math.ceil(hud.dungeonTimerLeft ?? 0));
      waveEl.textContent = bi(`⚡ 天劫周赛 · 剩余 ${secLeft}秒 · 冲刺周榜`, `⚡ Weekly Trial · ${secLeft}s`);
    } else {
      waveEl.textContent = `${stageShort} · ${wavePart} · ${statusPart}`;
    }
    waveEl.classList.toggle('wave-boss', Boolean(hud.boss));

    // Route A Focus Target Lock Pill (+18% Vulnerability / +25% Boss Shield Shred)
    const focusPill = q('#hud-focus-pill');
    if (focusPill) {
      const ft = hud.focusTarget ?? null;
      focusPill.classList.toggle('hidden', !ft);
      if (ft) {
        const fNameEl = q('#hud-focus-name');
        const fBonusEl = q('#hud-focus-bonus');
        const fFillEl = q('#hud-focus-fill');
        const dispTarget = locFocusName(ft.mode, ft.name);
        if (fNameEl) fNameEl.textContent = bi(`🎯 集火 · ${dispTarget}`, `🎯 Focus · ${dispTarget}`);
        if (fBonusEl) {
          fBonusEl.textContent = ft.isBoss
            ? bi('易伤+18% · 破盾+25%', '+18% DMG · +25% Shield')
            : bi(`易伤+18% · ${Math.ceil(ft.timeLeft)}秒`, `+18% Vuln · ${Math.ceil(ft.timeLeft)}s`);
        }
        if (fFillEl) {
          const pct = ft.mode === 'point' ? Math.min(100, (ft.timeLeft / 5.0) * 100) : Math.max(0, Math.min(100, ft.hpRatio * 100));
          fFillEl.style.width = `${pct.toFixed(1)}%`;
        }
        focusPill.classList.toggle('is-boss-focus', ft.isBoss);
      }
    }

    const modeStrip = q('#hud-mode-strip');
    const terrainChip = q('#hud-terrain-chip');
    const forkChip = q('#hud-fork-chip');
    const weeklyChip = q('#hud-weekly-chip');
    const portalChip = q('#hud-portal-chip');
    const terrainTxt = hud.terrainTitle?.trim() || '';
    const forkTxt = hud.activeForkLabel?.trim() || '';
    const weeklyTxt = hud.weeklyAffixLabels?.length ? `⚡ ${hud.weeklyAffixLabels.join(' · ')}` : '';
    const portalOn = Boolean(hud.portalActive);
    if (modeStrip && terrainChip && forkChip) {
      const showTerrain = Boolean(terrainTxt) && !isEn();
      terrainChip.classList.toggle('hidden', !showTerrain);
      if (showTerrain) terrainChip.textContent = terrainTxt;
      forkChip.classList.toggle('hidden', !forkTxt);
      if (forkTxt) forkChip.textContent = `🧭 ${forkTxt}`;
      if (weeklyChip) {
        weeklyChip.classList.toggle('hidden', !weeklyTxt);
        if (weeklyTxt) weeklyChip.textContent = weeklyTxt;
      }
      if (portalChip) {
        portalChip.classList.toggle('hidden', !portalOn);
      }
      modeStrip.classList.toggle('hidden', !showTerrain && !forkTxt && !weeklyTxt && !portalOn);
    }

    const beastPill = q('#hud-beast-pill');
    if (beastPill) {
      const b = hud.activeBeast;
      beastPill.classList.toggle('hidden', !b);
      if (b) {
        const bIcon = q('#hud-beast-icon');
        const bName = q('#hud-beast-name');
        const bStar = q('#hud-beast-star');
        const bFill = q('#hud-beast-cd-fill');
        if (bIcon && bIcon.textContent !== b.icon) bIcon.textContent = b.icon;
        if (bName && bName.textContent !== b.name) bName.textContent = b.name;
        const starStr = '★'.repeat(Math.max(1, Math.min(5, b.star)));
        if (bStar && bStar.textContent !== starStr) bStar.textContent = starStr;
        if (bFill) {
          const readyPct = Math.round((1 - Math.max(0, Math.min(1, b.cooldownRatio))) * 100);
          bFill.style.width = `${readyPct}%`;
        }
        beastPill.classList.toggle('is-casting', Boolean(b.readyFlash));
      }
    }

    const dantianPill = q('#hud-dantian-pill');
    if (dantianPill) {
      const dc = hud.dantianCircuit;
      dantianPill.classList.toggle('hidden', !dc);
      if (dc) {
        const dIcon = q('#hud-dantian-icon');
        const dName = q('#hud-dantian-name');
        const dCycles = q('#hud-dantian-cycles');
        const dFill = q('#hud-dantian-fill');
        if (dIcon && dIcon.textContent !== dc.icon) dIcon.textContent = dc.icon;
        const dNameDisp = locDantianName(dc.activeId, dc.shortName);
        if (dName && dName.textContent !== dNameDisp) dName.textContent = dNameDisp;
        const cycTxt = bi(`${dc.cyclesCompleted}转 · ${dc.charge}%`, `${dc.cyclesCompleted}× · ${dc.charge}%`);
        if (dCycles && dCycles.textContent !== cycTxt) dCycles.textContent = cycTxt;
        if (dFill) {
          dFill.style.width = `${Math.max(0, Math.min(100, dc.charge))}%`;
          dFill.style.background = dc.accentCss;
        }
        dantianPill.classList.toggle('is-surging', dc.surgeReadyFlash > 0.05);
      }
    }

    const ultLeft = hud.ultimateActiveLeft ?? 0;
    const ultBuffEl = q('#hud-ultimate-buff');
    if (ultBuffEl) {
      ultBuffEl.classList.toggle('hidden', ultLeft <= 0);
      if (ultLeft > 0) {
        ultBuffEl.textContent = bi(
          `✨ 剑仙真身 ${ultLeft.toFixed(1)}秒 · 10剑 · 急速+50% · 伤+35%`,
          `✨ Sword Avatar ${ultLeft.toFixed(1)}s · Haste +50% · DMG +35%`
        );
      }
    }
    q('#hud-domain-buff')!.classList.toggle('hidden', !hud.inDomainBuff);
    const pLeft = hud.perfectDashBuffLeft ?? 0;
    const perfectBuffEl = q('#hud-perfect-dash-buff');
    if (perfectBuffEl) {
      perfectBuffEl.classList.toggle('hidden', pLeft <= 0);
      if (pLeft > 0) {
        perfectBuffEl.textContent = bi(
          `⚡ 极限剑意 ${pLeft.toFixed(1)}秒 · 急速+20% 伤害+25%`,
          `⚡ Perfect Parry ${pLeft.toFixed(1)}s · Haste +20% · DMG +25%`
        );
      }
    }
    q('#hud-buff-row')?.classList.toggle('hidden', !hud.inDomainBuff && pLeft <= 0 && ultLeft <= 0);
    this.updateBalanceObserverStrip();

    // Active Dynamic Encounter (8-Encounter Pool) or legacy Field Event
    const evEl = q('#hud-field-event');
    if (evEl) {
      const enc = hud.activeEncounter;
      const ev = hud.activeFieldEvent;
      evEl.classList.toggle('hidden', !enc && !ev);
      if (enc) {
        const isChest = enc.id === 'elite_chest';
        evEl.classList.toggle('is-chest', isChest);
        const lbl = q('#hud-field-event-lbl');
        const track = q('#hud-field-event-track');
        const fill = q('#hud-field-event-fill');
        const timeEl = q('#hud-field-event-time');
        if (lbl) lbl.textContent = `${enc.icon} ${enc.label || enc.name}`;
        if (track) track.classList.toggle('hidden', isChest);
        if (fill) fill.style.width = `${Math.min(100, Math.max(0, enc.progress * 100))}%`;
        if (timeEl) {
          timeEl.textContent = isChest ? bi('点击引渡!', 'Tap to Claim!') : `${Math.ceil(enc.timeLeft)}${bi('秒', 's')}`;
        }
      } else if (ev) {
        evEl.classList.toggle('is-chest', ev.kind === 'chest');
        const lbl = q('#hud-field-event-lbl');
        const track = q('#hud-field-event-track');
        const fill = q('#hud-field-event-fill');
        const timeEl = q('#hud-field-event-time');
        if (lbl) lbl.textContent = ev.kind === 'chest' ? `🎁 ${ev.label}` : `⛩️ ${ev.label}`;
        if (track) track.classList.toggle('hidden', ev.kind === 'chest');
        if (fill) fill.style.width = `${Math.min(100, Math.max(0, ev.progress * 100))}%`;
        if (timeEl) {
          timeEl.textContent = ev.kind === 'chest' ? bi('点击引渡!', 'Tap to Claim!') : `${Math.ceil(ev.timeLeft)}${bi('秒', 's')}`;
        }
      }
    }

    this.refreshCodexDot(hud.unclaimedCodexCount ?? compendium.getUnclaimedCount());
    this.updateCausalHud(hud);
    if (this.handlers.isAutoPilotEnabled) {
      this.syncAutoPilotButton(this.handlers.isAutoPilotEnabled());
    }

    const vfxGuardEl = q('#hud-vfx-guard');
    if (vfxGuardEl) {
      const notice = hud.vfxBudgetNotice?.trim() || '';
      const tier = hud.vfxBudgetTier ?? 0;
      vfxGuardEl.classList.toggle('hidden', !notice);
      if (notice) {
        vfxGuardEl.textContent = notice;
        vfxGuardEl.classList.toggle('is-tier-3', tier >= 3);
      }
    }

    const speedBtn = q('#btn-speed')!;
    speedBtn.textContent = hud.speed2x ? bi('二倍', '2×') : bi('一倍', '1×');
    speedBtn.classList.toggle('active-tool', hud.speed2x);

    const towerSpec = TOWER_CATALOG[hud.selectedTowerKind];
    const towerWrap = q('#tower-action-wrap');
    const towerUnlocked = !hud.towerSealed && (hud.towerCharges > 0 || (hud.unlockedTowers?.length ?? 0) > 0);
    if (towerWrap) {
      towerWrap.classList.toggle('hidden', !towerUnlocked && !hud.towerSealed);
    }
    const towerBtn = q('#btn-tower')!;
    const towerFallback = q('#tower-fallback-emoji');
    if (towerFallback) towerFallback.textContent = towerSpec.icon;
    const towerLbl = q('#tower-lbl');
    const towerMaxCap = hud.towerMaxCharges ?? 3;
    const towerRechRatio = hud.towerRechargeRatio ?? 1;
    const towerRechSec = hud.towerRechargeSecLeft ?? 0;
    const isTowerRecharging = !hud.towerSealed && hud.towerCharges < towerMaxCap && towerRechSec > 0;
    const shortTowerName = hud.towerSealed
      ? bi('已封阵', 'Sealed')
      : hud.towerCharges <= 0 && isTowerRecharging
        ? bi(`${towerRechSec}秒蓄塔`, `${towerRechSec}s`)
        : locTowerShort(hud.selectedTowerKind, TOWER_SHORT_NAMES[hud.selectedTowerKind] ?? '布阵');
    if (towerLbl && towerLbl.textContent !== shortTowerName) {
      towerLbl.textContent = shortTowerName;
    }
    towerBtn.style.setProperty('--tower-accent', ELEMENT_META[towerSpec.element].cssColor);
    towerBtn.style.setProperty('--tower-rech-deg', `${((isTowerRecharging ? towerRechRatio : 1) * 360).toFixed(1)}deg`);
    towerBtn.title = hud.towerSealed
      ? bi('【孤峰剑意】誓约已永久封印灵塔布阵', 'Spirit Towers sealed by Lone Blade Oath')
      : bi(
          `按 E 布阵：${towerSpec.name}（每18秒自动蓄能，上限${towerMaxCap}）${(hud.unlockedTowers?.length ?? 1) > 1 ? '\n按 R 切换灵塔类型' : ''}`,
          `Press E / Drag: ${locTowerName(hud.selectedTowerKind, towerSpec.name)} (auto-recharges every 18s, cap ${towerMaxCap})`
        );
    q('#tower-badge')!.textContent = hud.towerSealed ? '🔒' : `${hud.towerCharges}/${towerMaxCap}`;
    towerBtn.classList.toggle('is-sealed-tower', Boolean(hud.towerSealed));
    towerBtn.classList.toggle('empty-tower', Boolean(hud.towerSealed) || hud.towerCharges <= 0);
    towerBtn.classList.toggle('is-recharging', isTowerRecharging);
    towerBtn.classList.toggle('is-ready', !hud.towerSealed && hud.towerCharges > 0);
    const cycleBtn = q('#btn-cycle-tower');
    if (cycleBtn) {
      cycleBtn.classList.toggle('hidden', Boolean(hud.towerSealed) || (hud.unlockedTowers?.length ?? 1) <= 1);
    }

    const dashBtn = q('#btn-dash')!;
    const dashCdRatio = Math.min(1, Math.max(0, hud.dashCooldownRatio));
    const parryDanger = Boolean(hud.parryDangerActive) && dashCdRatio <= 0.01;
    q('#dash-cd')!.style.height = `${dashCdRatio * 100}%`;
    dashBtn.classList.toggle('is-cooling', dashCdRatio > 0.01);
    dashBtn.classList.toggle('is-ready', dashCdRatio <= 0.01);
    dashBtn.classList.toggle('is-parry-window', parryDanger);
    const dashLblEl = q('#dash-lbl-txt');
    if (dashLblEl) {
      dashLblEl.textContent = parryDanger ? bi('反斩!', 'PARRY!') : bi('破招', 'Parry');
    }
    if (hud.dashElement) {
      dashBtn.style.setProperty('--dash-accent', ELEMENT_META[hud.dashElement].cssColor);
    } else {
      dashBtn.style.removeProperty('--dash-accent');
    }

    // Ultimate Charge Button (#btn-ultimate)
    const ultBtn = q('#btn-ultimate');
    if (ultBtn) {
      const charge = Math.max(0, Math.min(100, hud.ultimateCharge ?? 0));
      const isActive = ultLeft > 0;
      const isCharged = charge >= 100 && !isActive;
      ultBtn.style.setProperty('--ult-deg', `${((isActive ? 100 : charge) / 100 * 360).toFixed(1)}deg`);
      ultBtn.classList.toggle('is-charged', isCharged);
      ultBtn.classList.toggle('is-active-ult', isActive);
      const pctEl = q('#ult-pct');
      const lblEl = q('#ult-lbl');
      if (pctEl) pctEl.textContent = isActive ? `${ultLeft.toFixed(1)}${bi('秒', 's')}` : isCharged ? bi('满!', 'MAX!') : `${Math.floor(charge)}%`;
      if (lblEl) lblEl.textContent = isActive ? bi('真身中', 'ACTIVE') : isCharged ? bi('按Q爆发!', 'PRESS Q!') : bi('剑心 Q', 'Avatar Q');
    }

    const forgeBadge = q('#forge-badge')!;
    const forgeBtn = q('#btn-open-forge')!;
    forgeBadge.textContent = hud.freeForgesLeft > 0 ? bi(`免费×${hud.freeForgesLeft}`, `Free×${hud.freeForgesLeft}`) : bi('📺 广告', '📺 Bonus');
    forgeBadge.classList.toggle('is-ad', hud.freeForgesLeft <= 0);
    forgeBtn.classList.toggle('has-free', hud.freeForgesLeft > 0);

    const bossBox = q('#hud-boss-box')!;
    this.toastEl.classList.toggle('boss-active', Boolean(hud.boss));
    if (hud.boss) {
      const bossKey = `${hud.wave}:${hud.boss.id}:${hud.boss.name}`;
      if (this.lastBossKey !== bossKey) {
        this.lastBossKey = bossKey;
        this.lastBossPhase = hud.boss.phase;
        this.showBossArrivalBanner(hud.boss, hud.boss.phase === 2);
      } else if (hud.boss.phase === 2 && this.lastBossPhase !== 2) {
        this.lastBossPhase = 2;
        this.showBossArrivalBanner(hud.boss, true);
      }

      bossBox.classList.remove('hidden');
      bossBox.classList.toggle('phase-2', hud.boss.phase === 2);
      const bossAvatar = q('#boss-hud-avatar-img') as HTMLImageElement | null;
      this.syncBossAvatarImg(bossAvatar, hud.boss.id);

      const bMeta = ELEMENT_META[hud.boss.element];
      const wMeta = ELEMENT_META[hud.boss.weakness];
      bossBox.style.setProperty('--boss-accent', bMeta.cssColor);
      const bossDisp = locBossName(hud.boss.id, hud.boss.name);
      q('#hud-boss-name')!.textContent = `${bMeta.icon} ${bossDisp}${hud.boss.stunned ? bi('（破盾虚弱!）', ' (STUNNED!)') : ''}${hud.boss.antiHealActive ? bi(' [🔥禁疗]', ' [🔥No-Heal]') : ''}`;
      const phaseBadge = q('#hud-boss-phase');
      if (phaseBadge) {
        phaseBadge.classList.toggle('hidden', hud.boss.phase !== 2);
        phaseBadge.textContent = bi('🔥 二阶段狂暴', '🔥 PHASE 2 ENRAGED');
      }
      q('#hud-boss-weak')!.textContent = bi(
        `弱点：${wMeta.icon}${wMeta.label} ×300%`,
        `Weak: ${wMeta.icon}${locElement(hud.boss.weakness, wMeta.label)} ×300%`
      );
      q('#hud-boss-trait')!.textContent = locBossTrait(hud.boss.id, hud.boss.traitHint);
      q('#hud-boss-hp')!.style.width = `${Math.max(0, (hud.boss.hp / hud.boss.maxHp) * 100)}%`;

      const shieldWrap = q('#hud-boss-shield-wrap')!;
      const counterBtn = q('#btn-boss-counter')!;
      if (hud.boss.shield > 0) {
        shieldWrap.classList.remove('hidden');
        counterBtn.classList.toggle('hidden', !this.canUseRunAd('counter_boss_loan'));
        q('#hud-boss-shield')!.style.width = `${(hud.boss.shield / hud.boss.maxShield) * 100}%`;
      } else {
        shieldWrap.classList.add('hidden');
        counterBtn.classList.add('hidden');
      }
    } else {
      this.lastBossKey = null;
      this.lastBossPhase = 1;
      bossBox.classList.remove('phase-2');
      bossBox.classList.add('hidden');
    }

    this.updateGuidePill(hud);

    const dock = q('#hud-spell-dock')!;
    if (dock.children.length !== hud.slots.length) {
      dock.innerHTML = hud.slots
        .map((s, idx) => {
          const iconSrc = SLOT_ICON_MAP[s.slotKey] ?? ASSET_ICONS.spellAiForge;
          const accent = ELEMENT_META[s.element]?.cssColor ?? '#e8c26b';
          const isSealed = !s.unlocked && !s.isCustom;
          const lvLabel = isSealed ? '封印' : s.level > 0 ? `${s.level}重` : '创法';
          return `
          <button class="spell-slot ${s.isCustom ? 'custom-slot' : ''} ${isSealed ? 'is-sealed' : s.active ? '' : 'is-locked'}" data-slot="${s.slotKey}" data-tier="${s.evolvedTier}" style="--slot-accent:${accent}">
            <span class="slot-art-wrap">
              ${renderBespokeImg(iconSrc, s.icon, 'slot-art-img', s.name)}
            </span>
            <span class="slot-vignette" aria-hidden="true"></span>
            <span class="slot-seal-overlay ${isSealed ? '' : 'hidden'}" aria-hidden="true">🔒<small>待习得</small></span>
            <span class="slot-key">${idx + 1}</span>
            <span class="slot-lv">${lvLabel}</span>
            <span class="slot-core-pip hidden" aria-hidden="true"></span>
            <span class="slot-branch-tag hidden" aria-hidden="true"></span>
            <span class="slot-meta-row" aria-hidden="true">
              <span class="slot-tier-stars"></span>
              <span class="slot-traj-badge"></span>
              <span class="slot-triggers"></span>
            </span>
            <span class="slot-name">${escapeAttr(s.name)}</span>
            <div class="cd-sweep" aria-hidden="true"></div>
            <div class="cd-mask"></div>
          </button>`;
        })
        .join('');
      dock.querySelectorAll('[data-slot]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-slot')!;
          const matched = this.lastHud?.slots.find((sl) => sl.slotKey === id);
          if (id === 'custom' && !this.lastHud?.customSpell) {
            this.openAiForgeModal();
          } else if (matched && !matched.unlocked && !matched.isCustom) {
            this.showToast(`🔒 【${matched.name}】尚未习得，升级破封即可解锁！`);
          } else {
            this.handlers.onCastSlot(id);
          }
        });
      });
    }

    hud.slots.forEach((s, i) => {
      const el = dock.children[i] as HTMLElement | undefined;
      if (!el) return;
      const isSealed = !s.unlocked && !s.isCustom;
      const accent = ELEMENT_META[s.element]?.cssColor ?? '#e8c26b';
      el.style.setProperty('--slot-accent', accent);
      el.dataset.tier = String(isSealed ? 0 : s.evolvedTier ?? 0);

      const fallback = el.querySelector('.icon-fallback');
      if (fallback) fallback.textContent = s.icon;
      const nameEl = el.querySelector('.slot-name');
      if (nameEl) nameEl.textContent = locSpellName(s.slotKey, s.name);
      const lvEl = el.querySelector('.slot-lv');
      if (lvEl) {
        const ascend = s.ascendStacks ?? 0;
        lvEl.textContent = isSealed
          ? bi('封印', 'Sealed')
          : ascend > 0
            ? bi(`化境+${ascend}`, `Asc+${ascend}`)
            : s.level > 0
              ? bi(`${s.level}重`, `T${s.level}`)
              : bi('创法', 'Forge');
      }

      const corePip = el.querySelector('.slot-core-pip') as HTMLElement | null;
      if (corePip) {
        if (!isSealed && s.infusedCoreElement) {
          const cm = ELEMENT_META[s.infusedCoreElement];
          corePip.classList.remove('hidden');
          corePip.style.setProperty('--core-c', cm.cssColor);
          corePip.textContent = `${cm.icon}核`;
        } else {
          corePip.classList.add('hidden');
        }
      }

      const sealOverlay = el.querySelector('.slot-seal-overlay') as HTMLElement | null;
      if (sealOverlay) {
        sealOverlay.classList.toggle('hidden', !isSealed);
        const sm = sealOverlay.querySelector('small');
        if (sm) sm.textContent = bi('待习得', 'Locked');
      }

      const branchTag = el.querySelector('.slot-branch-tag') as HTMLElement | null;
      if (branchTag) {
        const bTxt = !isSealed && s.branchName ? s.branchName.slice(0, 4) : '';
        branchTag.classList.toggle('hidden', !bTxt);
        if (bTxt && branchTag.textContent !== bTxt) branchTag.textContent = bTxt;
      }

      const tierEl = el.querySelector('.slot-tier-stars') as HTMLElement | null;
      if (tierEl) {
        const tier = isSealed ? 0 : Math.min(3, Math.max(0, s.evolvedTier ?? 0));
        const tierTxt = tier > 0 ? '✦'.repeat(tier) : '';
        if (tierEl.textContent !== tierTxt) tierEl.textContent = tierTxt;
      }

      const trajEl = el.querySelector('.slot-traj-badge') as HTMLElement | null;
      if (trajEl) {
        const trajGlyph = isSealed
          ? ''
          : s.trajectory === 'seek_chain'
          ? '🎯'
          : s.trajectory === 'boomerang'
          ? '🪃'
          : s.trajectory === 'slither'
          ? '〰'
          : '';
        if (trajEl.textContent !== trajGlyph) trajEl.textContent = trajGlyph;
      }

      const trigEl = el.querySelector('.slot-triggers') as HTMLElement | null;
      if (trigEl) {
        const count = isSealed ? 0 : Math.min(4, Math.max(0, s.triggerCount));
        if (trigEl.dataset.count !== String(count)) {
          trigEl.dataset.count = String(count);
          trigEl.innerHTML = count > 0 ? '<i class="trig-dot"></i>'.repeat(count) : '';
        }
      }

      const trajLabel = TRAJECTORY_LABELS[s.trajectory] ?? s.trajectory;
      const builtinRole = BUILTIN_SPELLS[s.slotKey]?.roleTag;
      const roleSpec = builtinRole ? SKILL_ROLE_LABELS[builtinRole] : null;
      const roleLine = roleSpec ? ` · ${roleSpec.icon}${roleSpec.label}` : '';
      const branchLine = s.branchName ? ` · 分支【${s.branchName}】` : '';
      const coreLine = s.infusedCoreName ? `\n💎 魂核灌注：${s.infusedCoreName}` : '';
      const imprintLine = s.lv4ImprintTitle ? `\n✦ 四重铸印：${s.lv4ImprintTitle}` : '';
      const nextTip = isSealed
        ? '🔒 升级时选择破封卡即可习得此神通'
        : s.nextMilestone
        ? `下阶质变：${s.nextMilestone}`
        : s.active
        ? '★ 已达圆满化境'
        : '点击打开万法参悟台 · 拼印破封神通';
      const fullTitle = `${s.name}${isSealed ? '（未习得）' : `（${s.level}重${roleLine}${branchLine} · ${trajLabel}）`}${imprintLine}${coreLine}\n${nextTip}`;
      if (el.title !== fullTitle) el.title = fullTitle;

      const cdRatio = isSealed ? 0 : Math.min(1, Math.max(0, s.cooldownRatio));
      const cdMask = el.querySelector('.cd-mask') as HTMLElement | null;
      if (cdMask) cdMask.style.height = `${cdRatio * 100}%`;
      el.style.setProperty('--cd-deg', `${(cdRatio * 360).toFixed(1)}deg`);
      el.classList.toggle('is-sealed', isSealed);
      el.classList.toggle('is-cooling', !isSealed && cdRatio > 0.01);
      el.classList.toggle('is-ready', !isSealed && s.active && cdRatio <= 0.01);
      el.classList.toggle('is-locked', !isSealed && !s.active);
    });
  }

  private updateGuidePill(hud: GameHudSnapshot): void {
    const pill = this.hudWrap.querySelector('#hud-guide-pill') as HTMLElement | null;
    if (!pill) return;

    if (this.guideDismissed || this.hudWrap.classList.contains('is-title-hidden')) {
      pill.classList.add('hidden');
      return;
    }

    const elapsedSec = (performance.now() - this.guideStartedAt) / 1000;
    if (elapsedSec >= 22) {
      this.guideDismissed = true;
      pill.classList.add('hidden');
      return;
    }

    const unlockedCoreCount = hud.slots.filter((s) => !s.isCustom && s.unlocked).length;
    if (this.guideStep === 0 && (elapsedSec >= 4.0 || unlockedCoreCount >= 2 || hud.kills >= 6)) {
      this.guideStep = 1;
    }
    if (this.guideStep === 1 && (unlockedCoreCount >= 2 || hud.activeTowerCount > 0)) {
      this.guideStep = 2;
    }
    if (this.guideStep === 2 && (hud.dashCooldownRatio > 0 || (hud.perfectDashBuffLeft ?? 0) > 0)) {
      this.guideStep = 3;
    }
    if (this.guideStep === 3 && (hud.customSpell !== null || (hud.ultimateActiveLeft ?? 0) > 0)) {
      this.guideStep = 4;
      this.guideDismissed = true;
      pill.classList.add('hidden');
      return;
    }

    if (hud.boss) {
      pill.classList.add('hidden');
      return;
    }

    pill.classList.remove('hidden');
    if (this.guideLastRenderedStep !== this.guideStep) {
      this.guideLastRenderedStep = this.guideStep;
      const guideSteps = getGuideSteps();
      const cur = guideSteps[Math.min(this.guideStep, guideSteps.length - 1)];
      const badgeEl = pill.querySelector('#guide-step-badge');
      const textEl = pill.querySelector('#guide-step-text');
      const dotsEl = pill.querySelector('#guide-step-dots');
      if (badgeEl) badgeEl.textContent = cur.badge;
      if (textEl) textEl.textContent = cur.text;
      if (dotsEl) {
        dotsEl.innerHTML = guideSteps.map(
          (_, idx) => `<i class="guide-dot ${idx < this.guideStep ? 'done' : idx === this.guideStep ? 'active' : ''}"></i>`
        ).join('');
      }
    }
  }

  private updateCausalHud(hud: GameHudSnapshot): void {
    const q = (sel: string) => this.hudWrap.querySelector(sel) as HTMLElement | null;
    const bar = q('#hud-causal-bar');
    if (!bar) return;

    const combo = hud.causalCombo ?? 0;
    const feed = (hud.causalFeed ?? []).slice(-2);
    const oaths = hud.oathTags ?? [];
    const fusions = hud.activeFusions ?? [];
    const resonances = hud.dualResonances ?? [];
    const omniLeft = hud.omniscientElementLeft ?? 0;

    const bonds: ActiveBondInfo[] = [...(hud.activeBonds ?? [])];
    if (hud.triTowerActive && !bonds.some((b) => b.id === 'tri_tower_array')) {
      bonds.unshift({
        id: 'tri_tower_array',
        icon: '🔺',
        name: '三塔诛仙大阵',
        tier: 2,
        desc: '三塔闭环连线激活紫金诛仙阵面，高频灼烧妖潮并削弱大妖护盾',
      });
    }
    if (hud.orbitFireActive && !bonds.some((b) => b.id === 'orbit_fire')) {
      bonds.unshift({
        id: 'orbit_fire',
        icon: '🔥',
        name: '护体炎剑',
        tier: 1,
        desc: '身周护体飞剑已点燃为烈焰剑轮，近身切割附带灼烧与击退',
      });
    }

    const hasAnything =
      combo > 0 ||
      feed.length > 0 ||
      bonds.length > 0 ||
      oaths.length > 0 ||
      fusions.length > 0 ||
      resonances.length > 0 ||
      omniLeft > 0;
    bar.classList.toggle('hidden', !hasAnything);
    if (!hasAnything) return;

    const comboRow = q('#hud-causal-combo-row')!;
    comboRow.classList.toggle('hidden', combo <= 0 && omniLeft <= 0);
    if (combo > 0 || omniLeft > 0) {
      const comboEl = q('#hud-causal-combo')!;
      const bonusEl = q('#hud-causal-bonus')!;
      const pipsEl = q('#hud-causal-pips')!;
      const tierEl = q('#hud-causal-tier');
      const omniEl = q('#hud-omniscient-pill');

      comboEl.textContent = bi(`⛓️ 因果 ×${combo}`, `⛓️ Combo ×${combo}`);
      bonusEl.textContent = bi(`+${hud.causalBonusPct ?? 0}% 增伤`, `+${hud.causalBonusPct ?? 0}% DMG`);

      const tierSpec = getCausalTierForCombo(combo);
      if (tierEl) {
        const tierActive = (hud.causalTier ?? 0) > 0 || tierSpec !== null;
        tierEl.classList.toggle('hidden', !tierActive);
        if (tierActive) {
          const icon = tierSpec?.icon ?? '🌊';
          const name = hud.causalTierName || tierSpec?.name || '灵气涌潮';
          tierEl.textContent = `${icon} ${name}`;
          tierEl.style.setProperty('--ct-color', tierSpec?.color ?? '#38bdf8');
        }
      }

      if (omniEl) {
        omniEl.classList.toggle('hidden', omniLeft <= 0);
        if (omniLeft > 0) {
          omniEl.textContent = `✨ 万法通明 ${omniLeft.toFixed(1)}秒`;
        }
      }

      const stepInFive = combo > 0 ? (combo % 5 === 0 ? 5 : combo % 5) : 0;
      if (pipsEl.dataset.step !== String(stepInFive)) {
        pipsEl.dataset.step = String(stepInFive);
        pipsEl.innerHTML = Array.from({ length: 5 }, (_, idx) =>
          `<i class="causal-pip ${idx < stepInFive ? 'lit' : ''}"></i>`
        ).join('');
      }

      if (combo > this.lastCausalCombo) {
        if (typeof comboEl.animate === 'function') {
          comboEl.animate(
            [{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }],
            { duration: 180, easing: 'ease-out' }
          );
        }
      }
    }
    this.lastCausalCombo = combo;

    const feedRow = q('#hud-causal-feed')!;
    feedRow.classList.toggle('hidden', feed.length === 0);
    const feedSig = feed.map((f) => `${f.id}:${f.label}`).join('|');
    if (feedSig !== this.lastCausalFeedSig) {
      this.lastCausalFeedSig = feedSig;
      feedRow.innerHTML = feed
        .map(
          (f) =>
            `<span class="causal-chip" style="--cc:${escapeAttr(f.color)}">${f.icon}${f.label}</span>`
        )
        .join('<span class="causal-arrow">→</span>');
    }

    const resRow = q('#hud-dual-resonances');
    if (resRow) {
      resRow.classList.toggle('hidden', resonances.length === 0);
      const resSig = resonances.map((r) => r.id).join('|');
      if (resSig !== this.lastResonanceSig) {
        this.lastResonanceSig = resSig;
        resRow.innerHTML = resonances
          .map((r) => {
            const c = ELEMENT_META[r.element]?.cssColor ?? '#fde047';
            return `<span class="resonance-badge" style="--res-c:${c}" title="${escapeAttr(r.desc)}">${r.icon}${r.name}</span>`;
          })
          .join('');
      }
    }

    const bondsRow = q('#hud-causal-bonds')!;
    bondsRow.classList.toggle('hidden', bonds.length === 0 && fusions.length === 0);
    const bondsSig =
      fusions.map((f) => `F:${f.id}`).join('|') + '||' + bonds.map((b) => `${b.id}:${b.tier}`).join('|');
    if (bondsSig !== this.lastBondsSig) {
      this.lastBondsSig = bondsSig;
      const fusionBadges = fusions
        .map(
          (f) => {
            const lf = locFusion(f.id, f.name, f.desc);
            return `<span class="fusion-badge" style="--fc:${escapeAttr(f.accent)}" title="${escapeAttr(lf.desc)}">${f.icon}${lf.name}</span>`;
          }
        )
        .join('');
      const bondBadges = bonds
        .slice(0, 4)
        .map(
          (b) =>
            `<span class="bond-badge tier-${Math.min(3, b.tier)}" title="${escapeAttr(b.desc)}">${b.icon}${b.name}</span>`
        )
        .join('');
      bondsRow.innerHTML = `${fusionBadges}${bondBadges}`;
    }

    const oathsRow = q('#hud-oath-tags');
    if (oathsRow) {
      oathsRow.classList.toggle('hidden', oaths.length === 0);
      const oathSig = oaths.join('|');
      if (oathSig !== this.lastOathSig) {
        this.lastOathSig = oathSig;
        oathsRow.innerHTML = oaths
          .map((tag) => `<span class="oath-micro-badge">${tag}</span>`)
          .join('');
      }
    }
  }

  // ==================== MODAL 0: 📖 5标签「山海万法图鉴」 ====================

  public openCausalCodexModal(): void {
    this.openCompendiumModal('causal');
  }

  public openCompendiumModal(initialTab: CompendiumTab = 'spells', onClose?: () => void): void {
    let activeTab: CompendiumTab = initialTab;

    const renderClaimButton = (entryId: string) => {
      const discovered = compendium.isDiscovered(entryId);
      const claimed = compendium.isClaimed(entryId);
      const reward = compendium.getEntryRewardStones(entryId);
      if (discovered && !claimed) {
        return `<button class="comp-claim-btn" data-claim-entry="${escapeAttr(entryId)}">💎 领+${reward}灵石</button>`;
      }
      if (claimed) {
        return `<span class="comp-status-pill is-claimed">✓ 已收录</span>`;
      }
      return `<span class="comp-status-pill is-unseen">迷雾未探</span>`;
    };

    const renderSpellsTab = () => {
      const slotLevelMap: Record<string, number> = {};
      this.lastHud?.slots.forEach((s) => {
        slotLevelMap[s.slotKey] = s.level;
      });
      return `
        <div class="codex-sec-head">
          <span class="codex-sec-title">⚔️ 四大核心仙法 · 一至五重质变与三重互斥分支</span>
          <span class="codex-sec-sub">首次习得仙法或解锁三重互斥分支，均可点领 💎+${COMPENDIUM_REWARD_STONES} 灵石！</span>
        </div>
        <div class="comp-spells-list">
          ${CORE_SLOT_META.map((slot) => {
            const curLv = slotLevelMap[slot.key] ?? 0;
            const milestones = SPELL_MILESTONES[slot.key] ?? [];
            const pair = SKILL_BRANCHES[slot.key] ?? [];
            const roleKey = BUILTIN_SPELLS[slot.key]?.roleTag;
            const roleMeta = roleKey ? SKILL_ROLE_LABELS[roleKey] : null;
            const sideZh = (s: 'A' | 'B' | 'C') => (s === 'C' ? '丙' : s === 'B' ? '乙' : '甲');
            return `
              <div class="comp-spell-block" style="--mc:${slot.color}">
                <div class="comp-spell-header">
                  <div class="milestone-skill-head">
                    <span class="milestone-thumb">
                      ${renderBespokeImg(slot.icon, slot.fallback, 'milestone-thumb-img', slot.name)}
                    </span>
                    <div class="milestone-skill-meta">
                      <strong>${slot.name}${roleMeta ? ` <span class="role-tag-chip" style="--rc:${roleMeta.color}">${roleMeta.icon}${roleMeta.label}</span>` : ''}</strong>
                      <span class="milestone-cur-lv">${curLv > 0 ? `本局第 ${curLv} 重` : '局内破封习得'}</span>
                    </div>
                  </div>
                  <div class="comp-spell-head-right">
                    ${renderClaimButton(`spell:${slot.key}`)}
                  </div>
                </div>
                <div class="milestone-steps">
                  ${milestones
                    .map(
                      (m) => `
                        <div class="milestone-chip ${curLv >= m.level ? 'reached' : ''}">
                          <div class="milestone-chip-top">
                            <span>${curLv >= m.level ? '✓ ' : ''}第${toZhNum(m.level)}重</span>
                            <strong>${m.title}</strong>
                          </div>
                          <p>${m.desc}</p>
                        </div>
                      `
                    )
                    .join('')}
                </div>
                <div class="comp-branch-pair ${pair.length >= 3 ? 'cols-3' : ''}">
                  ${pair
                    .map((b) => {
                      const bId = `branch:${b.id}`;
                      const bDisc = compendium.isDiscovered(bId);
                      return `
                        <div class="comp-branch-mini ${bDisc ? 'is-discovered' : ''} ${b.side === 'C' ? 'is-side-c' : ''}" style="--bc:${b.accent}">
                          <div class="comp-branch-top">
                            <span><strong>分支${sideZh(b.side)} · ${b.icon}${bDisc ? b.name : '未知分支'}</strong> <small>${bDisc ? b.subtitle : '迷雾待探'}</small></span>
                            ${renderClaimButton(bId)}
                          </div>
                          ${
                            bDisc
                              ? `<div class="comp-branch-pros">✦ ${b.pros}</div><div class="comp-branch-cons">⚠ ${b.cons}</div>`
                              : `<div class="misty-clue-text">${getMistyClue('branch', b.id)}</div>`
                          }
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    };

    const renderBestiaryTab = () => {
      const data = compendium.getData();
      const minionsHtml = ENEMY_ARCHETYPES.map((m, idx) => {
        const kills = data.enemyKills[m.id] ?? 0;
        const discovered = kills > 0;
        const el = ELEMENT_META[m.element];
        const col = m.atlasCol ?? (idx % 4);
        const row = m.atlasRow ?? Math.floor(idx / 4);
        const pos = getMinionAtlasPosition(col, row);
        return `
          <div class="bestiary-card ${discovered ? 'is-discovered' : 'is-silhouette'}" style="--bc:${el.cssColor}">
            <div class="bestiary-sprite-box minion-atlas-crop" style="background-image:url('./assets/sprites/minions_atlas.webp');background-position:${pos}" title="${escapeAttr(m.name)}"></div>
            <div class="bestiary-info">
              <div class="bestiary-top">
                <div class="bestiary-name-wrap">
                  <strong>${m.name}</strong>
                  ${m.shanhaiOrigin ? `<span class="shanhai-origin-seal">${m.shanhaiOrigin}</span>` : ''}
                </div>
                <span class="el-chip" style="--chip-c:${el.cssColor}">${el.icon}${el.label}</span>
              </div>
              ${m.traitNote ? `<div class="bestiary-trait">${m.traitNote}</div>` : ''}
              <div class="bestiary-stats">血量 ${m.baseHp} · 移速 ${m.speed} · 斩杀 <strong>${kills}</strong></div>
              <div class="bestiary-foot">${renderClaimButton(`enemy:${m.id}`)}</div>
            </div>
          </div>
        `;
      }).join('');

      const bossesHtml = BOSS_SEQUENCE.map((id) => {
        const b = BOSS_CATALOG[id];
        if (!b) return '';
        const kills = data.bossKills[b.id] ?? 0;
        const discovered = kills > 0;
        const el = ELEMENT_META[b.element];
        const weak = ELEMENT_META[getWeaknessElement(b.element)];
        const spriteUrl = getBossPortraitUrl(b.id);
        return `
          <div class="bestiary-boss-card ${discovered ? 'is-discovered' : 'is-silhouette'}" style="--bc:${el.cssColor}">
            <div class="bestiary-boss-art">
              <img class="bestiary-boss-img" src="${escapeAttr(spriteUrl)}" alt="${escapeAttr(b.name)}" decoding="async" onerror="this.src='${ASSET_ICONS.bossFlame}'" />
            </div>
            <div class="bestiary-info">
              <div class="bestiary-top">
                <div class="bestiary-name-wrap">
                  <strong>${el.icon} ${b.name}</strong>
                  ${b.shanhaiOrigin ? `<span class="shanhai-origin-seal">${b.shanhaiOrigin}</span>` : ''}
                </div>
                <span class="weakness-pill">弱：${weak.icon}${weak.label}×300%</span>
              </div>
              <div class="bestiary-trait">${b.traitHint}</div>
              <div class="bestiary-stats">基础血盾 ${b.baseHp}/${b.baseShield} · 累计斩杀 <strong>${kills}</strong></div>
              <div class="bestiary-foot">${renderClaimButton(`boss:${b.id}`)}</div>
            </div>
          </div>
        `;
      }).join('');

      return `
        <div class="codex-sec-head">
          <span class="codex-sec-title">👹 山海妖众图鉴 (${ENEMY_ARCHETYPES.length})</span>
          <span class="codex-sec-sub">首次击杀即点亮图鉴立绘并领取 💎+${COMPENDIUM_REWARD_STONES} 灵石！</span>
        </div>
        <div class="bestiary-minion-grid">${minionsHtml}</div>
        <div class="codex-sec-head" style="margin-top:4px">
          <span class="codex-sec-title">🔥 山海大妖尊录 (${BOSS_SEQUENCE.length})</span>
          <span class="codex-sec-sub">所有大妖血量跌破 50% 均触发狂暴二阶段重燃护盾与 4 红圈预警！</span>
        </div>
        <div class="bestiary-boss-grid">${bossesHtml}</div>
      `;
    };

    const renderCausalTab = () => {
      const counts = compendium.getData().causalCounts;
      const reactionCount = ELEMENTAL_REACTIONS.length;
      const synergyCount = CAUSAL_SYNERGY_CODEX.length;
      return `
        <div class="codex-sec-head">
          <span class="codex-sec-title">⚡ ${toZhNum(reactionCount)}大元素化学反应</span>
          <span class="codex-sec-sub">288 格五行灵脉场域聚合结算，触发即记录图鉴并可领 💎+${COMPENDIUM_REWARD_STONES} 灵石！</span>
        </div>
        <div class="reaction-grid is-compact">
          ${ELEMENTAL_REACTIONS.map((r) => {
            const cnt = counts[r.id] ?? 0;
            const discovered = cnt > 0;
            const extraBadge = r.chainTargets
              ? `⚡${r.chainTargets}分叉 + 易伤35%`
              : r.applyStatus === 'fragile'
              ? '脆弱易伤 +35%'
              : `×${r.damageMultiplier.toFixed(1)} 爆伤`;
            return `
              <div class="reaction-card" style="--rc:${r.cssColor}">
                <div class="reaction-top">
                  <span class="reaction-name">${r.icon} ${discovered ? r.name : '未知反应'}</span>
                  <span class="reaction-mult">${discovered ? extraBadge : '迷雾线索'}</span>
                </div>
                ${
                  discovered
                    ? `<div class="reaction-formula">${r.formula}</div><div class="reaction-desc">${r.desc}</div>`
                    : `<div class="misty-clue-text">${getMistyClue('reaction', r.id)}</div>`
                }
                <div class="comp-card-foot">
                  <span class="comp-cnt">累计触发 ${cnt} 次</span>
                  ${renderClaimButton(`causal:${r.id}`)}
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="codex-sec-head" style="margin-top:4px">
          <span class="codex-sec-title">⛓️ ${toZhNum(synergyCount)}大跨法术组合因果</span>
          <span class="codex-sec-sub">288 格灵脉场域物理联动 + 零分配能量连线，打通流派闭环丝滑不掉帧！</span>
        </div>
        <div class="synergy-grid">
          ${CAUSAL_SYNERGY_CODEX.map((c) => {
            const cnt = counts[c.id] ?? 0;
            const arch = ARCHETYPE_LABELS[c.archetype];
            return `
              <div class="synergy-card" style="--sc:${c.color}">
                <div class="synergy-top">
                  <span class="synergy-name">${c.icon} ${c.name}</span>
                  <span class="arch-mini-pill" style="--ac:${arch.color}">${arch.icon}${arch.label}</span>
                </div>
                <div class="synergy-formula">${c.formula}</div>
                <div class="synergy-effect">${c.effect}</div>
                <div class="comp-card-foot">
                  <span class="comp-cnt">累计触发 ${cnt} 次</span>
                  ${renderClaimButton(`causal:${c.id}`)}
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="codex-sec-head" style="margin-top:6px">
          <span class="codex-sec-title">🌟 ${toZhNum(FUSION_RECIPES.length)}大双法合体 · 超武飞升</span>
          <span class="codex-sec-sub">双核心仙法达三重并触发指定实战因果即可在突破中觉醒超武，首次解锁领 💎+${COMPENDIUM_REWARD_STONES} 灵石！</span>
        </div>
        <div class="fusion-codex-grid">
          ${FUSION_RECIPES.map((f) => {
            const fKey = `fusion:${f.id}`;
            const unlocked = compendium.isDiscovered(fKey);
            return `
              <div class="fusion-codex-card" style="--fc:${f.accent}">
                <div class="synergy-top">
                  <span class="synergy-name">${f.icon} ${unlocked ? f.name : '神秘合道超武'}</span>
                  <span class="arch-mini-pill" style="--ac:${f.accent}">${unlocked ? f.subtitle : '迷雾未探'}</span>
                </div>
                ${
                  unlocked
                    ? `<div class="synergy-formula">${f.formula}</div><div class="synergy-effect">${f.description}</div>`
                    : `<div class="misty-clue-text">${getMistyClue('fusion', f.id)}</div>`
                }
                <div class="comp-card-foot">
                  <span class="comp-cnt">${unlocked ? '✦ 已觉醒' : '未觉醒'}</span>
                  ${renderClaimButton(fKey)}
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="codex-sec-head" style="margin-top:8px">
          <span class="codex-sec-title">🌿 五行相生 · 七行灵脉循环</span>
          <span class="codex-sec-sub">288 格七行场域支持木火土金水相生增益，首次触发均可领 💎+${COMPENDIUM_REWARD_STONES} 灵石！</span>
        </div>
        <div class="reaction-grid is-compact">
          ${GENERATING_CYCLE_CODEX.map((g) => {
            const cnt = counts[g.id] ?? 0;
            const discovered = cnt > 0;
            return `
              <div class="reaction-card" style="--rc:${g.colorCss}">
                <div class="reaction-top">
                  <span class="reaction-name">${g.icon} ${discovered ? g.name : '未探相生灵脉'}</span>
                  <span class="reaction-mult">${discovered ? g.elementsLabel : '五行线索'}</span>
                </div>
                ${
                  discovered
                    ? `<div class="reaction-desc">${g.effectDesc}</div>`
                    : `<div class="misty-clue-text">${g.clue}</div>`
                }
                <div class="comp-card-foot">
                  <span class="comp-cnt">累计触发 ${cnt} 次</span>
                  ${renderClaimButton(`causal:${g.id}`)}
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="codex-sec-head" style="margin-top:8px">
          <span class="codex-sec-title">☯ 丹田周天 · 轻量因果回路</span>
          <span class="codex-sec-sub">点击任一周天即可随时切换运转，实战因果蓄满百分百触发大周天圆满爆发！</span>
        </div>
        <div class="dantian-circuit-grid">
          ${(() => {
            const activeDantian = this.handlers.getDantianCircuitId?.() ?? loadSelectedDantianCircuit();
            return DANTIAN_CIRCUITS.map((c) => {
              const isActive = c.id === activeDantian;
              return `
                <button class="dantian-circuit-card ${isActive ? 'is-active' : ''}" data-select-dantian="${c.id}" style="--dc:${c.accentCss}">
                  <div class="synergy-top">
                    <span class="synergy-name">${c.icon} ${c.name}</span>
                    <span class="arch-mini-pill" style="--ac:${c.accentCss}">${isActive ? '✦ 运转中' : '点击装配'}</span>
                  </div>
                  <div class="synergy-formula">${c.chainLabel}</div>
                  <div class="synergy-effect">${c.passiveSummary}</div>
                  <div class="dantian-surge-note">${c.surgeSummary}</div>
                </button>
              `;
            }).join('');
          })()}
        </div>
      `;
    };

    const renderTowersAndOathsTab = () => {
      const towersHtml = TOWER_ORDER.map((kind) => {
        const t = TOWER_CATALOG[kind];
        const el = ELEMENT_META[t.element];
        return `
          <div class="tower-codex-card" style="--tc:${el.cssColor}">
            <div class="tower-codex-head">
              <span class="milestone-thumb">
                ${renderBespokeImg(ASSET_ICONS.towerPagoda, t.icon, 'milestone-thumb-img', t.name)}
              </span>
              <div>
                <strong>${t.icon} ${t.name}</strong>
                <div class="tower-codex-meta">${el.icon}${el.label}系 · 射程 ${t.range} · 间隔 ${t.fireInterval}秒 · 存续 ${t.duration}秒</div>
              </div>
            </div>
            <div class="synergy-effect">${t.description}</div>
          </div>
        `;
      }).join('');

      const oathsHtml = CURSED_OATH_CODEX.map((o) => {
        const disc = compendium.isDiscovered(`oath:${o.id}`);
        return `
        <div class="oath-codex-card" style="--oc:${o.accent}">
          <div class="synergy-top">
            <span class="synergy-name">${o.icon} ${disc ? o.name : '禁忌迷雾誓约'}</span>
            ${renderClaimButton(`oath:${o.id}`)}
          </div>
          ${
            disc
              ? `<div class="comp-branch-pros">✦ 收益：${o.benefit}</div><div class="comp-branch-cons">⚠️ 代价：${o.cost}</div><div class="synergy-effect" style="margin-top:2px">${o.summary}</div>`
              : `<div class="misty-clue-text">${getMistyClue('oath', o.id)}</div>`
          }
        </div>
      `;
      }).join('');

      return `
        <div class="codex-sec-head">
          <span class="codex-sec-title">⛩️ ${TOWER_ORDER.length === 4 ? '四' : String(TOWER_ORDER.length)}大奇门灵塔</span>
          <span class="codex-sec-sub">场上 ≥2 塔拉立体激光光栅，≥3 塔成环激活「🔺三塔诛仙大阵」，按 R 自由切换！</span>
        </div>
        <div class="tower-codex-grid">${towersHtml}</div>
        <div class="codex-sec-head" style="margin-top:4px">
          <span class="codex-sec-title">⚠️ 四大禁忌誓约（高风险高回报双刃剑）</span>
          <span class="codex-sec-sub">三重起可在升级三选一中立下禁忌誓约，含誓约时不可「我全都要」须亲手抉择！</span>
        </div>
        <div class="synergy-grid">${oathsHtml}</div>
      `;
    };

    const renderSecretsTab = () => {
      const data = compendium.getData();
      const foundMantras = data.discoveredSecretMantras ?? [];
      const bossCards = BOSS_SECRET_COUNTERS.map((b) => {
        const key = `boss_secret:${b.id}`;
        const disc = compendium.isDiscovered(key);
        const bossSpec = BOSS_CATALOG[b.bossId];
        return `
          <div class="secret-egg-card ${disc ? '' : 'is-locked-egg'}" style="--sc:${b.accent}">
            <div class="synergy-top">
              <span class="synergy-name">${b.icon} ${disc ? b.title : `神秘破局 · ${bossSpec?.name ?? '大妖'}`}</span>
              ${renderClaimButton(key)}
            </div>
            ${
              disc
                ? `<div class="synergy-effect">${b.triggerDesc}</div>`
                : `<div class="misty-clue-text">${getMistyClue('boss_secret', b.id) || b.clue}</div>`
            }
          </div>
        `;
      }).join('');

      const unlockedRecipes = daoClueStore.getUnlockedRecipeIds();
      const ownedClues = daoClueStore.getOwnedClueIds();
      const discoveredMantraCards = DAO_RECIPES.filter(
        (r) => unlockedRecipes.includes(r.id) || foundMantras.includes(r.id)
      )
        .map((rec) => {
          const pm = ELEMENT_META[rec.element];
          const formSpec = getDaoFormSeal(rec.form);
          const intentSpec = getDaoIntentSeal(rec.intent);
          return `
            <div class="secret-egg-card" style="--sc:${pm.cssColor}">
              <div class="synergy-top">
                <span class="synergy-name">${pm.icon} 《${rec.title}》</span>
                ${renderClaimButton(`secret_mantra:${rec.id}`)}
              </div>
              <div class="synergy-formula">品阶：${rec.rank} · 配方：${formSpec.icon}${formSpec.name} × ${pm.icon}${pm.label} × ${intentSpec.icon}${intentSpec.name}</div>
              <div class="synergy-effect">${rec.verdict}</div>
            </div>
          `;
        })
        .join('');

      const teaserMantras = DAO_RECIPES.filter(
        (r) => !unlockedRecipes.includes(r.id) && !foundMantras.includes(r.id)
      )
        .slice(0, 6)
        .map((r) => {
          const hasClue = ownedClues.includes(r.id);
          return `
            <div class="secret-egg-card is-locked-egg" style="--sc:${hasClue ? '#fde047' : '#c084fc'}">
              <div class="synergy-top">
                <span class="synergy-name">${hasClue ? `📜 残卷 · ${r.title.slice(0, 2)}□□□□` : '☯ 未知上古秘卷'}</span>
                <span class="comp-status-pill is-unseen">${hasClue ? '参悟台拼印破封' : r.sourceHint} +💎${COMPENDIUM_SECRET_REWARD_STONES}</span>
              </div>
              <div class="misty-clue-text">${hasClue ? r.clue : '「大道隐于秘境奇遇与妖王宝藏之中，拓印残卷后前往万法参悟台三槽拼印即可破封…」'}</div>
            </div>
          `;
        })
        .join('');

      const unlockedTotal = DAO_RECIPES.filter(
        (r) => unlockedRecipes.includes(r.id) || foundMantras.includes(r.id)
      ).length;

      return `
        <div class="codex-sec-head">
          <span class="codex-sec-title">👹 山海大妖隐藏破局彩蛋 (${data.discoveredBossSecrets.length}/${BOSS_SECRET_COUNTERS.length})</span>
          <span class="codex-sec-sub">按诗意线索在实战中触发大妖隐藏克制机制，首次发现领 💎+${COMPENDIUM_SECRET_REWARD_STONES} 灵石！</span>
        </div>
        <div class="secret-eggs-grid">${bossCards}</div>
        <div class="codex-sec-head" style="margin-top:8px">
          <span class="codex-sec-title">📜 万法参悟 · 上古秘卷录 (${unlockedTotal}/${DAO_RECIPES.length})</span>
          <span class="codex-sec-sub">探索秘境奇遇与大妖掉落拓印残卷，在「万法参悟台」拼出三槽道韵印记破封绝学并领 💎+${COMPENDIUM_SECRET_REWARD_STONES} 灵石！</span>
        </div>
        <div class="secret-eggs-grid">${discoveredMantraCards}${teaserMantras}</div>
      `;
    };

    const renderSavedCodexTab = () => {
      const savedList = spellCodex.list();
      const inTitle = this.hudWrap.classList.contains('is-title-hidden');
      if (savedList.length === 0) {
        return `<div class="codex-empty">宗门藏经阁暂无收藏。点击「万法参悟」拼印破封秘传神通，或粘贴道友玉简码即可跨局永久收藏！</div>`;
      }
      return `
        <div class="codex-sec-head">
          <span class="codex-sec-title">📚 宗门藏经阁 · 跨局秘传神通 (${savedList.length})</span>
          <span class="codex-sec-sub">${inTitle ? '进入秘境战斗后可随时取出神通上场！' : '点击「立即装备」直接装入 5 号神通槽！'}</span>
        </div>
        <div class="codex-grid">${savedList
          .map((item) => {
            const pm = ELEMENT_META[item.primary];
            const art = getSpellArtUrl(item);
            return `
              <div class="codex-item" style="--card-glow:${pm.cssColor}">
                <div class="codex-top">
                  <div class="codex-title-wrap">
                    <span class="codex-thumb">${renderBespokeImg(art, pm.icon, 'codex-thumb-img', item.name)}</span>
                    <strong>《${escapeAttr(item.name)}》</strong>
                  </div>
                  <span class="scroll-rank">${escapeAttr(item.rank ?? '天阶')}</span>
                </div>
                <div class="codex-meta">形态: ${escapeAttr(CARRIER_SHORT_LABELS[item.carrier] ?? item.carrier)} · 冷却 ${item.baseCooldown}秒 · 伤害 ${item.baseDamage}</div>
                <div class="codex-actions">
                  ${inTitle ? '' : `<button class="btn-mini-gold" data-comp-equip="${escapeAttr(item.id)}">⚔️ 立即装备</button>`}
                  <button class="btn-mini-del" data-comp-del="${escapeAttr(item.id)}">删</button>
                </div>
              </div>
            `;
          })
          .join('')}</div>
      `;
    };

    const renderModal = () => {
      const profile = sectMeta.getProfile();
      const unclaimed = compendium.getUnclaimedCount();
      this.refreshCodexDot(unclaimed);

      let bodyHtml = '';
      if (activeTab === 'spells') bodyHtml = renderSpellsTab();
      else if (activeTab === 'bestiary') bodyHtml = renderBestiaryTab();
      else if (activeTab === 'causal') bodyHtml = renderCausalTab();
      else if (activeTab === 'towers_oaths') bodyHtml = renderTowersAndOathsTab();
      else if (activeTab === 'secrets') bodyHtml = renderSecretsTab();
      else bodyHtml = renderSavedCodexTab();

      this.hideSkillTooltip();
      this.modalWrap.classList.add('active');
      this.modalWrap.classList.remove('is-start-backdrop');
      this.modalWrap.innerHTML = `
        <div class="codex-modal guochao-modal" id="causal-codex-modal">
          <div class="modal-header">
            <div class="forge-title-row">
              <span class="forge-crest-medallion">
                ${renderBespokeImg(ASSET_ICONS.spellAiForge, '📖', 'forge-crest-img', '山海万法图鉴')}
              </span>
              <div>
                <h2>
                  📖 山海万法图鉴
                  <span class="sect-stones-pill" id="comp-stones-pill">💎 灵石 ${profile.spiritStones}</span>
                  ${unclaimed > 0 ? `<span class="provider-pill">可领 ${unclaimed} 项</span>` : ''}
                </h2>
                <div class="forge-tabs">
                  <button class="tab-btn ${activeTab === 'spells' ? 'active' : ''}" data-comp-tab="spells">⚔️ 仙法演化</button>
                  <button class="tab-btn ${activeTab === 'bestiary' ? 'active' : ''}" data-comp-tab="bestiary">👹 山海妖录</button>
                  <button class="tab-btn ${activeTab === 'causal' ? 'active' : ''}" data-comp-tab="causal">⛓️ 灵脉因果</button>
                  <button class="tab-btn ${activeTab === 'towers_oaths' ? 'active' : ''}" data-comp-tab="towers_oaths">⛩️ 灵塔誓约</button>
                  <button class="tab-btn ${activeTab === 'secrets' ? 'active' : ''}" data-comp-tab="secrets">✨ 奇遇彩蛋</button>
                  <button class="tab-btn ${activeTab === 'codex' ? 'active' : ''}" data-comp-tab="codex">📚 藏经阁 (${spellCodex.list().length})</button>
                </div>
              </div>
            </div>
            <button class="close-btn" id="codex-close" title="关闭">✕</button>
          </div>
          <div class="codex-scroll-body">
            ${bodyHtml}
          </div>
        </div>
      `;

      this.modalWrap.querySelector('#codex-close')?.addEventListener('click', () => {
        if (onClose) onClose();
        else this.closeModal(true);
      });

      this.modalWrap.querySelectorAll('[data-comp-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeTab = btn.getAttribute('data-comp-tab') as CompendiumTab;
          renderModal();
        });
      });

      this.modalWrap.querySelectorAll('[data-claim-entry]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const entryId = btn.getAttribute('data-claim-entry')!;
          const res = compendium.claimEntryReward(entryId);
          if (res.ok) {
            sfx.playBreakthrough();
            platform.vibrate('light');
            this.handlers.onSectBonusChanged();
            this.showToast(`💎 图鉴首次收录奖励 +${res.stones} 灵石！`);
            renderModal();
          }
        });
      });

      this.modalWrap.querySelectorAll('[data-comp-equip]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-comp-equip')!;
          const found = spellCodex.list().find((s) => s.id === id);
          if (!found) return;
          this.lastForgedPreview = found;
          this.handlers.onEquipCustomSpell(found, true);
          if (onClose) {
            onClose();
          } else {
            this.closeModal(true);
          }
          this.showToast(`📚 已从藏经阁取出《${found.name}》上场！`);
        });
      });

      this.modalWrap.querySelectorAll('[data-comp-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-comp-del')!;
          spellCodex.removeSpell(id);
          renderModal();
        });
      });

      this.modalWrap.querySelectorAll('[data-select-dantian]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-select-dantian') as DantianCircuitId;
          this.handlers.onSelectDantianCircuit?.(id);
          renderModal();
        });
      });
    };

    renderModal();
  }

  // ==================== MODAL 1: ☯ 万法参悟台（模块化抽离至 uiDaoPavilion.ts） ====================

  public openAiForgeModal(initialTab?: 'assembly' | 'clues' | 'codex', onClose?: () => void): void {
    this.hideSkillTooltip();
    this.daoPavilion.open(initialTab, onClose);
  }

  // ==================== MODAL 2: 境界突破 · 构筑向肉鸽三选一（含破封 & 禁忌誓约） ====================

  public openLevelUpModal(
    initialChoices: UpgradeSpec[],
    realmName: string,
    initialBuildState?: UpgradeBuildState,
    jackpot?: UpgradeJackpotResult
  ): void {
    let currentChoices = initialChoices;
    let buildState = initialBuildState ?? this.handlers.getUpgradeBuildState();

    const renderLevelUp = () => {
      const freeRerolls = this.handlers.getFreeRerollsLeft();
      const hasCursedOffer = currentChoices.some((c) => Boolean(c.isCursed));
      const rerollRem = this.getRunAdRemaining('reroll_upgrades') ?? 2;
      const canRerollAd = this.canUseRunAd('reroll_upgrades');
      const takeAllRem = this.getRunAdRemaining('take_all_upgrades') ?? 2;
      const canTakeAllAd = this.canUseRunAd('take_all_upgrades');

      const cardsHtml = currentChoices
        .map((c, i) => {
          const art = getUpgradeArtUrl(c);
          const elMeta = ELEMENT_META[c.element];
          const arch = ARCHETYPE_LABELS[c.archetype] ?? ARCHETYPE_LABELS.universal;
          const lu = locUpgrade(c);
          const isUnseal = Boolean(c.unlocksSlot);
          const isCursed = Boolean(c.isCursed);
          const isFusion = c.id.startsWith('fusion_card_');
          const rarityLabel = isCursed
            ? bi('⚠️ 禁忌誓约', '⚠️ Cursed Oath')
            : isFusion
            ? bi('✨ 合道超武', '✨ FUSION')
            : isUnseal
            ? bi('🔓 习得新神通', '🔓 New Spell')
            : c.rarity === 'mythic'
            ? bi('鸿蒙秘传', 'Mythic')
            : c.rarity === 'epic'
            ? bi('天阶灵诀', 'Epic')
            : bi('玄阶妙法', 'Rare');
          const deltaText = c.previewDelta?.(buildState) ?? '';
          const isBreakthrough = deltaText.includes('★质变') || isUnseal || isFusion;
          const extraCardCls = isCursed
            ? 'is-cursed-card'
            : isFusion
            ? 'is-fusion-card mythic-shimmer'
            : isUnseal
            ? 'is-unseal-card mythic-shimmer'
            : c.rarity === 'mythic'
            ? 'mythic-shimmer'
            : '';

          const slotRef = c.unlocksSlot ?? c.targetSlot;
          const roleKey = slotRef ? BUILTIN_SPELLS[slotRef]?.roleTag : undefined;
          const roleChip = roleKey ? SKILL_ROLE_LABELS[roleKey] : null;
          return `
          <button class="upgrade-card rarity-${c.rarity} ${extraCardCls}" data-choice="${i}" style="--up-accent:${elMeta.cssColor};--arch-c:${arch.color}">
            <span class="modal-keycap">${i + 1}</span>
            <div class="up-top-row">
              <span class="up-arch-pill">${arch.icon} ${locArchetype(c.archetype, arch.label)}</span>
              <span class="up-rarity-pill ${isCursed ? 'is-cursed-pill' : isFusion ? 'is-fusion-pill' : isUnseal ? 'is-unseal-pill' : ''}">${rarityLabel}</span>
            </div>
            <div class="up-icon-medallion">
              ${renderBespokeImg(art, c.icon, 'up-art-img', lu.title)}
            </div>
            <div class="up-title">${lu.title}</div>
            <div class="up-tag-row">
              <span class="up-tag-inline">${lu.tag}</span>
              ${roleChip && !isEn() ? `<span class="role-tag-chip" style="--rc:${roleChip.color}">${roleChip.icon}${roleChip.label}</span>` : ''}
            </div>
            ${
              deltaText && !isEn()
                ? `<div class="up-delta ${isBreakthrough ? 'is-breakthrough' : ''}">${deltaText}</div>`
                : ''
            }
            <div class="up-desc">${lu.desc}</div>
            ${
              isCursed && lu.tradeoff
                ? `<div class="up-tradeoff"><strong>${bi('⚠️ 禁忌代价：', '⚠️ Tradeoff: ')}</strong>${lu.tradeoff}</div>`
                : ''
            }
            ${
              lu.synergy
                ? `<div class="up-synergy"><strong>${bi('⛓️ 联动：', '⛓️ Synergy: ')}</strong>${lu.synergy}</div>`
                : ''
            }
          </button>`;
        })
        .join('');

      this.hideSkillTooltip();
      this.mandatoryModalOpenedAt = performance.now();
      this.hideSkillTooltip();
      this.modalWrap.classList.add('active');
      this.modalWrap.classList.remove('is-start-backdrop');
      this.modalWrap.innerHTML = `
        <div class="levelup-modal guochao-modal ${jackpot?.triggered ? 'mythic-shimmer' : ''}" id="levelup-modal">
          <div class="levelup-kicker">${bi('✦ 灵脉贯通 · 构筑取舍 ✦', '✦ CULTIVATION BREAKTHROUGH · CHOOSE 1 ✦')}</div>
          <h2>${bi(`⚡ 境界突破：【${realmName}】`, '⚡ Breakthrough · Choose Your Upgrade')}</h2>
          ${
            jackpot?.triggered
              ? `<div class="jackpot-ribbon"><strong>🌟 ${jackpot.label}</strong><span>${jackpot.desc}</span></div>`
              : ''
          }
          <p class="modal-sub">${
            hasCursedOffer
              ? bi(
                  '本轮现身【禁忌誓约】双刃剑！须亲手权衡取舍，不可「我全都要」！',
                  'A Cursed Oath appeared! Choose carefully — Take All is disabled.'
                )
              : bi(
                  '择一仙法破封解禁或点亮流派质变，或「换一批 / 我全都要」！',
                  'Pick 1 spell or synergy upgrade (keys 1 / 2 / 3), or Reroll / Take All!'
                )
          }</p>
          <div class="upgrade-grid">${cardsHtml}</div>
          <div class="levelup-actions ${hasCursedOffer ? 'is-cursed-footer' : ''}">
            <button class="btn-outline reroll-btn" id="btn-reroll-upgrades" ${freeRerolls <= 0 && !canRerollAd ? 'disabled' : ''}>
              ${
                freeRerolls > 0
                  ? bi(`🎲 换一批（免费×${freeRerolls}）`, `🎲 Reroll (Free×${freeRerolls})`)
                  : canRerollAd
                    ? bi(`📺 看广告换一批（本局剩 ${rerollRem} 次）`, `📺 Reroll (${rerollRem} left)`)
                    : bi('本局观礼换批次数已达上限', 'Reroll Limit Reached')
              }
            </button>
            ${
              hasCursedOffer
                ? `<div class="cursed-lock-note">${bi('⚖️ 含禁忌誓约：须亲自做出流派取舍（已禁用我全都要）', '⚖️ Cursed Oath present: Take All disabled')}</div>`
                : `<button class="btn-gold ${canTakeAllAd ? 'pulse-btn' : ''} take-all-btn" id="btn-take-all" ${!canTakeAllAd ? 'disabled' : ''}>${
                    canTakeAllAd
                      ? bi(`📺 看广告【我全都要！】（3 项全收 · 本局剩 ${takeAllRem} 次）`, `📺 Take All 3 Upgrades (${takeAllRem} left)`)
                      : bi('本局「我全都要」次数已用完（请择一突破）', 'Take All Limit Reached — Pick 1')
                  }</button>`
            }
          </div>
        </div>
      `;

      this.modalWrap.querySelectorAll('[data-choice]').forEach((el) => {
        el.addEventListener('click', () => {
          if (performance.now() - this.mandatoryModalOpenedAt < 280) return;
          const idx = Number(el.getAttribute('data-choice'));
          const chosen = currentChoices[idx];
          this.closeModal(true);
          this.handlers.onApplyUpgrade(chosen);
          const lu = locUpgrade(chosen);
          this.showToast(bi(`✨ 已领悟「${chosen.title}」！`, `✨ Learned "${lu.title}"!`));
        });
      });

      this.modalWrap.querySelector('#btn-reroll-upgrades')?.addEventListener('click', async () => {
        const hasFree = this.handlers.getFreeRerollsLeft() > 0;
        if (!hasFree) {
          if (!this.canUseRunAd('reroll_upgrades')) {
            this.showToast(bi('本局观礼换批次数已达上限，请直接择一突破！', 'Reroll cap reached for this run!'));
            return;
          }
          const ok = await platform.showRewardedAd('reroll_upgrades', bi('换一批境界突破神通', 'Reroll Breakthrough Upgrades'));
          if (!ok) return;
          this.recordRunAdUse('reroll_upgrades');
          progression.syncDailyAdProgress();
        }
        const excludeIds = currentChoices.map((c) => c.id);
        const fresh = this.handlers.onRerollUpgrades(excludeIds, hasFree);
        if (fresh.length > 0) {
          currentChoices = fresh;
          buildState = this.handlers.getUpgradeBuildState();
          platform.vibrate('light');
          renderLevelUp();
          this.showToast(bi('🎲 已推演一批全新境界神通！', '🎲 Rolled 3 fresh upgrades!'));
        }
      });

      this.modalWrap.querySelector('#btn-take-all')?.addEventListener('click', async () => {
        if (!this.canUseRunAd('take_all_upgrades')) {
          this.showToast('本局「我全都要」观礼次数已达上限，请直接择一突破！');
          return;
        }
        const ok = await platform.showRewardedAd('take_all_upgrades', '一次性拿走全部 3 项境界突破神通');
        if (!ok) return;
        this.recordRunAdUse('take_all_upgrades');
        progression.syncDailyAdProgress();
        sfx.playBreakthrough();
        this.closeModal(true);
        if (this.handlers.onApplyAllUpgrades) {
          this.handlers.onApplyAllUpgrades(currentChoices);
        } else {
          currentChoices.forEach((c) => this.handlers.onApplyUpgrade(c));
        }
        this.showToast('🔥 全部 3 项神通收入囊中！战力暴涨！');
      });
    };

    renderLevelUp();
  }

  // ==================== MODAL 2B: ☯ 大道分歧 · 三重互斥二选一 / 三选一 ====================

  public openBranchEvolutionModal(
    slotKey: BranchSlotKey,
    branches: SkillBranchSpec[],
    customTitle?: string
  ): void {
    const slotMeta =
      slotKey === 'custom'
        ? {
            key: 'custom' as const,
            name: customTitle ? `《${customTitle}》` : '本命秘传神通',
            icon: ASSET_ICONS.spellAiForge,
            fallback: '☯',
            color: '#f472b6',
          }
        : CORE_SLOT_META.find((m) => m.key === slotKey) ?? CORE_SLOT_META[0];
    const isTriple = branches.length >= 3;
    const choiceLabel = isTriple ? bi('互斥进化三选一', '3-Way Evolution') : bi('互斥进化二选一', '2-Way Evolution');
    const sideLabel = (side: 'A' | 'B' | 'C') =>
      side === 'C' ? bi('大道分歧 · 丙', 'Path C') : side === 'B' ? bi('大道分歧 · 乙', 'Path B') : bi('大道分歧 · 甲', 'Path A');
    const dispSlotName = locSpellName(slotKey, slotMeta.name);

    this.hideSkillTooltip();
    this.mandatoryModalOpenedAt = performance.now();
    this.modalWrap.classList.add('active');
    this.modalWrap.classList.remove('is-start-backdrop');
    this.modalWrap.innerHTML = `
      <div class="branch-modal guochao-modal ${isTriple ? 'is-wide-3' : ''}" id="branch-evolution-modal">
        <div class="branch-header">
          <span class="branch-spell-medallion">
            ${renderBespokeImg(slotMeta.icon, slotMeta.fallback, 'branch-spell-img', dispSlotName)}
          </span>
          <div>
            <div class="levelup-kicker">${bi('✦ 神通三重突破 · 大道分歧 ✦', '✦ SPELL TIER-3 EVOLUTION · EXCLUSIVE PATH ✦')}</div>
            <h2>☯ ${bi(`【${dispSlotName}】${choiceLabel}`, `${escapeAttr(dispSlotName)} · ${choiceLabel}`)}</h2>
          </div>
        </div>
        <div class="branch-lock-warning">
          ${bi('⚠️ 不可逆互斥抉择：一旦择定本局永久锁定流派形态，绝无「我全都要」！', '⚠️ Permanent choice for this run — locks your spell evolution form!')}
        </div>
        <div class="branch-grid ${isTriple ? 'cols-3' : ''}">
          ${branches
            .map(
              (b, idx) => {
                const lb = locBranch(b);
                return `
              <button class="branch-card mythic-shimmer ${b.side === 'C' ? 'is-side-c' : ''}" data-branch-id="${b.id}" style="--bc:${b.accent}">
                <span class="modal-keycap">${idx + 1}</span>
                <div class="branch-card-top">
                  <span class="branch-side-pill ${b.side === 'C' ? 'is-side-c' : ''}">${sideLabel(b.side)}</span>
                  <span class="branch-sub-pill">${lb.subtitle}</span>
                </div>
                <div class="branch-icon-big">${b.icon}</div>
                <div class="branch-title">${lb.name}</div>
                <div class="branch-summary">${isEn() ? lb.subtitle : b.summary}</div>
                <div class="branch-pros"><strong>${bi('✦ 强化收益：', '✦ Strength: ')}</strong>${lb.pros}</div>
                <div class="branch-cons"><strong>${bi('⚠ 路线代价：', '⚠ Tradeoff: ')}</strong>${lb.cons}</div>
                <span class="branch-pick-cta">${bi(`⚔️ 择定【${lb.name}】`, `⚔️ Choose ${lb.name}`)}</span>
              </button>
            `;
              }
            )
            .join('')}
        </div>
      </div>
    `;

    this.modalWrap.querySelectorAll('[data-branch-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (performance.now() - this.mandatoryModalOpenedAt < 280) return;
        const branchId = btn.getAttribute('data-branch-id') as AnySkillBranchId;
        const picked = branches.find((b) => b.id === branchId);
        sfx.playBreakthrough();
        platform.vibrate('heavy');
        this.closeModal(true);
        this.handlers.onApplyBranchEvolution(slotKey, branchId);
        this.showToast(`☯ 大道已定！【${slotMeta.name}】进化为「${picked?.name ?? branchId}」！`);
      });
    });
  }

  // ==================== MODAL 2C: 🧭 战中秘境分岔口（二选一 / 稀有神秘三选一） ====================

  public openStageForkModal(choices: StageForkOption[]): void {
    if (!choices.length) return;
    const isTriple = choices.length >= 3;
    this.hideSkillTooltip();
    this.mandatoryModalOpenedAt = performance.now();
    this.modalWrap.classList.add('active');
    this.modalWrap.classList.remove('is-start-backdrop');
    this.modalWrap.innerHTML = `
      <div class="branch-modal guochao-modal ${isTriple ? 'is-wide-3' : ''}" id="stage-fork-modal">
        <div class="branch-header">
          <span class="branch-spell-medallion">🧭</span>
          <div>
            <div class="levelup-kicker">✦ 秘境岔路路标 · 战术抉择 ✦</div>
            <h2>🧭 选择后续两波秘境路线${isTriple ? '（现身稀有归墟迷雾！）' : ''}</h2>
          </div>
        </div>
        <div class="branch-grid ${isTriple ? 'cols-3' : ''}" style="margin-top:12px">
          ${choices
            .map(
              (opt, idx) => `
              <button class="branch-card mythic-shimmer ${opt.isMystery ? 'is-side-c' : ''}" data-fork-id="${opt.id}" style="--bc:${opt.accent}">
                <span class="modal-keycap">${idx + 1}</span>
                <div class="branch-card-top">
                  <span class="fork-card-tag">${opt.tag}</span>
                  <span class="branch-sub-pill">${opt.side === 'mystery' ? '未知奇遇' : opt.side === 'risk' ? '高危高酬' : '稳健发育'}</span>
                </div>
                <div class="branch-icon-big">${opt.icon}</div>
                <div class="branch-title">${opt.name}</div>
                <div class="branch-pros"><strong>✦ 秘境奇缘：</strong>${opt.benefit}</div>
                <div class="branch-cons"><strong>⚠ 路途风险：</strong>${opt.risk}</div>
                <span class="branch-pick-cta">🧭 踏入【${opt.name}】</span>
              </button>
            `
            )
            .join('')}
        </div>
      </div>
    `;

    this.modalWrap.querySelectorAll('[data-fork-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (performance.now() - this.mandatoryModalOpenedAt < 280) return;
        const forkId = btn.getAttribute('data-fork-id') as StageForkId;
        const picked = choices.find((c) => c.id === forkId);
        sfx.playBreakthrough();
        platform.vibrate('medium');
        this.closeModal(true);
        this.handlers.onApplyStageFork?.(forkId);
        this.showToast(`🧭 已择定路线【${picked?.name ?? forkId}】！`);
      });
    });
  }

  private async handleBossCounterLoan(): Promise<void> {
    const weakness = this.handlers.getActiveBossWeakness();
    if (!weakness) return;
    if (!this.canUseRunAd('counter_boss_loan')) {
      this.showToast('本局临阵借克制神通次数已用完（每局限 1 次）！');
      return;
    }
    this.handlers.onPauseChange(true);
    const wMeta = ELEMENT_META[weakness];
    const ok = await platform.showRewardedAd(
      'counter_boss_loan',
      `临阵推演天阶【${wMeta.label}系】克制神通，300% 伤害碎盾！`
    );
    this.handlers.onPauseChange(false);
    if (!ok) return;
    this.recordRunAdUse('counter_boss_loan');
    progression.syncDailyAdProgress();

    const spell = getBossCounterDaoSpell(weakness);
    // Temporary battle-only counter loan: do NOT persist to permanent SpellCodex (prevents cross-run leak!)
    this.handlers.onEquipCustomSpell(spell, true);
    this.showToast(`${wMeta.icon} 本局临阵借法《${spell.name}》，直破大妖护盾！`);
  }

  // ==================== MODAL 3: 🏯 宗门道场（局外常驻灵石养成） ====================

  public openSectHallModal(onClose?: () => void): void {
    const renderSect = () => {
      const profile = sectMeta.getProfile();
      const cultState = resolveCultivationRealm(sectMeta.getHighestClearedChapter());
      const cardsHtml = SECT_TALENTS.map((t) => {
        const lv = profile.talents[t.id] ?? 0;
        const isMax = lv >= t.maxLevel;
        const cost = sectMeta.getTalentCost(t.id);
        const canAfford = cost !== null && profile.spiritStones >= cost;
        const pct = Math.min(100, Math.round((lv / Math.max(1, t.maxLevel)) * 100));
        const tierLbl = getSectTalentTierLabel(lv);
        return `
          <div class="sect-card ${isMax ? 'is-max' : ''}" style="--st-accent:${t.accent}">
            <div class="sect-card-top">
              <span class="sect-card-name">${t.icon} ${t.name}<span class="sect-tier-tag">${tierLbl}</span></span>
              <span class="sect-lv-pill">${lv}/${t.maxLevel} 重</span>
            </div>
            <div class="sect-lv30-track"><div class="sect-lv30-fill" style="width:${pct}%"></div></div>
            <div class="sect-cur-bonus">当前：<strong>${lv > 0 ? t.formatBonus(lv) : '未激活'}</strong></div>
            <div class="sect-next-bonus">${isMax ? '✨ 心法已臻大圆满' : `下级：${t.formatNextBonus(lv)}`}</div>
            <button class="sect-upgrade-btn ${canAfford ? 'can-buy' : ''}" data-sect-upgrade="${t.id}" ${isMax || !canAfford ? 'disabled' : ''}>
              ${isMax ? '✨ 已满级' : `💎 ${formatChineseNumber(cost ?? 0)} 灵石突破`}
            </button>
          </div>
        `;
      }).join('');

      this.hideSkillTooltip();
      this.modalWrap.classList.add('active');
      this.modalWrap.classList.remove('is-start-backdrop');
      this.modalWrap.innerHTML = `
        <div class="sect-modal guochao-modal" id="sect-hall-modal">
          <div class="modal-header">
            <div class="forge-title-row">
              <span class="forge-crest-medallion">
                ${renderBespokeImg(ASSET_ICONS.towerPagoda, '🏯', 'forge-crest-img', '宗门道场')}
              </span>
              <div>
                <h2>🏯 宗门道场 <span class="sect-stones-pill" id="sect-stones-val">💎 灵石 ${formatChineseNumber(profile.spiritStones)}</span></h2>
                <div class="sect-summary-bar">
                  <span>🏔️ 已通主线 <strong>${cultState.clearedChapters}/30 章</strong></span>
                  <span>⚔️ 最高斩妖 <strong>${profile.bestKills}</strong></span>
                  <span>👹 斩杀大妖 <strong>${profile.totalBossKills}</strong></span>
                  <span>⛓️ 最高因果 <strong>×${profile.bestCausalCombo}</strong></span>
                </div>
              </div>
            </div>
            <button class="close-btn" id="sect-close" title="关闭">✕</button>
          </div>
          <div class="sect-cultivation-banner">
            <div class="sect-cult-left">
              <span class="sect-cult-icon">${cultState.current.icon}</span>
              <div>
                <div class="sect-cult-title">当前渡劫境界：${cultState.current.name}（${cultState.current.title}）</div>
                <div class="sect-cult-sub">独立底盘全法术倍率 <strong>×${cultState.current.damageMult.toFixed(2)}</strong> · 护山大阵气血 <strong>+${cultState.current.bonusGateHp}</strong></div>
              </div>
            </div>
            <div class="sect-cult-next">
              ${
                cultState.next
                  ? `下阶【${cultState.next.icon}${cultState.next.name}】×${cultState.next.damageMult.toFixed(2)}<br/><small>主线通关至第 ${cultState.next.requiredClearedChapters} 章突破（还差 ${cultState.chaptersToNext} 章）</small>`
                  : '✨ 已臻渡劫飞升大圆满！'
              }
            </div>
          </div>
          <div class="sect-grid">${cardsHtml}</div>
          <div class="sect-foot-note">宗门心法最高 30 重（炼气→大乘 6 阶），跨局永久生效；局内突破同样立即增幅！</div>
        </div>
      `;

      this.modalWrap.querySelector('#sect-close')?.addEventListener('click', () => {
        if (onClose) {
          onClose();
        } else {
          this.closeModal(true);
        }
      });

      this.modalWrap.querySelectorAll('[data-sect-upgrade]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-sect-upgrade') as SectTalentId;
          const res = sectMeta.upgradeTalent(id);
          if (!res.ok) {
            this.showToast(res.reason === 'max_level' ? '✨ 该心法已达圆满！' : '💎 灵石不足，多斩妖通关即可获取！');
            return;
          }
          const spec = SECT_TALENTS.find((item) => item.id === id);
          sfx.playBreakthrough();
          platform.vibrate('medium');
          this.handlers.onSectBonusChanged();
          this.showToast(`🏯 【${spec?.name ?? id}】突破至第 ${res.newLevel} 重！`);
          renderSect();
        });
      });
    };

    renderSect();
  }

  // ==================== MODAL 4: 📜 720×420 国潮 Canvas 病毒分享玉简海报 ====================

  public openSharePosterModal(opts: {
    spell?: SpellSpec | null;
    kills: number;
    wave: number;
    realmName: string;
    maxCausalCombo?: number;
    bossKills?: number;
    onBack?: () => void;
  }): void {
    const profile = sectMeta.getProfile();
    const activeSpell = opts.spell ?? this.lastHud?.customSpell ?? this.lastForgedPreview ?? spellCodex.list()[0] ?? null;
    const posterJadeCode = activeSpell ? encodeSpellSeed(activeSpell) : '';
    const posterKills = Math.max(opts.kills, 0);
    const posterWave = Math.max(opts.wave, 1);
    const posterCombo = Math.max(opts.maxCausalCombo ?? this.lastHud?.causalCombo ?? 0, profile.bestCausalCombo);
    const posterBosses = Math.max(opts.bossKills ?? this.lastHud?.bossKillsThisRun ?? 0, profile.totalBossKills);

    this.modalWrap.classList.add('active');
    this.modalWrap.classList.remove('is-start-backdrop');
    this.modalWrap.innerHTML = `
      <div class="poster-modal guochao-modal" id="share-poster-modal">
        <div class="modal-header">
          <div>
            <h2>📜 宗门玉简 · 炫耀战绩海报</h2>
            <p class="modal-sub">720×420 国潮高清战绩神通卡，长按保存或一键发群让好友偷学！</p>
          </div>
          <button class="close-btn" id="poster-close" title="关闭">✕</button>
        </div>
        <div class="poster-canvas-wrap">
          <canvas id="share-poster-canvas" width="720" height="420" class="poster-canvas"></canvas>
        </div>
        ${
          posterJadeCode
            ? `<div class="jade-code-strip poster-jade-strip"><span class="jade-code-label">📜 12位传道玉简码 <strong>${posterJadeCode}</strong></span><button type="button" class="btn-mini-jade" id="btn-copy-poster-jade">📋 复制玉简码</button></div>`
            : ''
        }
        <div class="poster-actions">
          ${opts.onBack ? `<button class="btn-outline" id="btn-poster-back">← 返回</button>` : ''}
          <button class="btn-outline" id="btn-copy-poster-text">📋 复制炫耀文案</button>
          <button class="btn-gold" id="btn-download-poster">💾 保存高清海报</button>
        </div>
      </div>
    `;

    const canvas = this.modalWrap.querySelector('#share-poster-canvas') as HTMLCanvasElement | null;
    if (canvas) {
      this.renderSharePosterCanvas(canvas, {
        spell: activeSpell,
        kills: posterKills,
        wave: posterWave,
        realmName: opts.realmName,
        maxCausalCombo: posterCombo,
        bossKills: posterBosses,
      });
    }

    this.modalWrap.querySelector('#poster-close')?.addEventListener('click', () => {
      if (opts.onBack) opts.onBack();
      else this.closeModal(true);
    });

    this.modalWrap.querySelector('#btn-poster-back')?.addEventListener('click', () => {
      opts.onBack?.();
    });

    this.modalWrap.querySelector('#btn-download-poster')?.addEventListener('click', () => {
      if (!canvas) return;
      try {
        const dataUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = `wanfa-guizong-w${posterWave}-k${posterKills}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        this.showToast('💾 战绩高清海报已导出保存！');
      } catch {
        this.showToast('💾 请右键或长按海报图片保存！');
      }
    });

    this.modalWrap.querySelector('#btn-copy-poster-jade')?.addEventListener('click', async () => {
      if (!posterJadeCode) return;
      const shareText = `《万法归宗》传道玉简《${activeSpell?.name ?? '万法归宗'}》真言码：${posterJadeCode}（打开藏经阁输入即可偷学试玩！）`;
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(shareText);
        }
      } catch {
        // ignore clipboard denial
      }
      this.showToast(`📋 已复制玉简真言码 ${posterJadeCode}！`);
    });

    this.modalWrap.querySelector('#btn-copy-poster-text')?.addEventListener('click', async () => {
      const res = await platform.shareSpellScroll({
        spellName: activeSpell?.name ?? '万剑归宗',
        rank: activeSpell?.rank ?? '天阶神通',
        verdict:
          activeSpell?.verdict ??
          `闯至第 ${posterWave} 波，最高因果连锁 ×${posterCombo}，狂斩 ${posterKills} 只妖魔！`,
        realm: opts.realmName,
        kills: posterKills,
        ...(posterJadeCode ? { shareSpellCode: posterJadeCode } : {}),
      });
      this.showToast(res.shared ? '📋 炫耀战绩文案已复制，快发去群里挑战好友！' : '📋 已生成玉简分享文案');
    });
  }

  private renderSharePosterCanvas(
    canvas: HTMLCanvasElement,
    data: {
      spell: SpellSpec | null;
      kills: number;
      wave: number;
      realmName: string;
      maxCausalCombo: number;
      bossKills: number;
    }
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let heroImg: HTMLImageElement | null = null;
    let spellImg: HTMLImageElement | null = null;
    const spellSrc = data.spell ? getSpellArtUrl(data.spell) : ASSET_ICONS.spellAiForge;

    const roundRect = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    };

    const drawTrimmedText = (text: string, x: number, y: number, maxW: number) => {
      let s = text;
      while (s.length > 2 && ctx.measureText(s).width > maxW) {
        s = `${s.slice(0, -2)}…`;
      }
      ctx.fillText(s, x, y);
    };

    const paint = () => {
      const W = canvas.width;
      const H = canvas.height;
      ctx.clearRect(0, 0, W, H);

      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      bgGrad.addColorStop(0, '#0d2e35');
      bgGrad.addColorStop(0.52, '#071b21');
      bgGrad.addColorStop(1, '#041015');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      const glow = ctx.createRadialGradient(W * 0.68, H * 0.34, 10, W * 0.68, H * 0.34, 290);
      glow.addColorStop(0, 'rgba(246, 213, 122, 0.24)');
      glow.addColorStop(0.55, 'rgba(66, 227, 206, 0.10)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      ctx.strokeStyle = 'rgba(232, 194, 107, 0.12)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(W * 0.5, H * 0.48, 165, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.arc(W * 0.5, H * 0.48, 192, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const goldGrad = ctx.createLinearGradient(0, 0, W, H);
      goldGrad.addColorStop(0, '#f7dc84');
      goldGrad.addColorStop(0.5, '#c98a22');
      goldGrad.addColorStop(1, '#fff1ba');
      roundRect(10, 10, W - 20, H - 20, 16);
      ctx.strokeStyle = goldGrad;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      roundRect(17, 17, W - 34, H - 34, 12);
      ctx.strokeStyle = 'rgba(232, 194, 107, 0.36)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const corners = [
        [24, 24],
        [W - 24, 24],
        [24, H - 24],
        [W - 24, H - 24],
      ];
      corners.forEach(([cx, cy]) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#42e3ce';
        ctx.strokeStyle = '#fff2be';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-5, -5, 10, 10);
        ctx.strokeRect(-5, -5, 10, 10);
        ctx.restore();
      });

      ctx.fillStyle = '#fff2be';
      ctx.font = '900 22px "STKaiti", "KaiTi", "Microsoft YaHei", serif';
      ctx.fillText('《万法归宗》· 仙道割草参悟玉简', 34, 52);

      ctx.fillStyle = '#8bf7ea';
      ctx.font = '700 12px "Microsoft YaHei", sans-serif';
      ctx.fillText('288格五行灵脉场 · 残卷寻道万法流派', W - 242, 50);

      ctx.strokeStyle = 'rgba(232, 194, 107, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(34, 65);
      ctx.lineTo(W - 34, 65);
      ctx.stroke();

      const lx = 34;
      const ly = 82;
      roundRect(lx, ly, 276, 266, 14);
      ctx.fillStyle = 'rgba(9, 29, 36, 0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(232, 194, 107, 0.45)';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      const avX = lx + 56;
      const avY = ly + 56;
      ctx.save();
      ctx.beginPath();
      ctx.arc(avX, avY, 38, 0, Math.PI * 2);
      ctx.fillStyle = '#0d262b';
      ctx.fill();
      ctx.clip();
      if (heroImg && heroImg.complete && heroImg.naturalWidth > 0) {
        ctx.drawImage(heroImg, avX - 40, avY - 40, 80, 80);
      } else {
        ctx.fillStyle = '#fde68a';
        ctx.font = '700 30px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⚔', avX, avY + 11);
        ctx.textAlign = 'left';
      }
      ctx.restore();
      ctx.beginPath();
      ctx.arc(avX, avY, 38, 0, Math.PI * 2);
      ctx.strokeStyle = '#f6d57a';
      ctx.lineWidth = 3;
      ctx.stroke();

      roundRect(lx + 108, ly + 24, 148, 26, 13);
      const realmGrad = ctx.createLinearGradient(lx + 108, ly + 24, lx + 256, ly + 50);
      realmGrad.addColorStop(0, '#c98a22');
      realmGrad.addColorStop(1, '#fae08b');
      ctx.fillStyle = realmGrad;
      ctx.fill();
      ctx.fillStyle = '#1d1002';
      ctx.font = '900 13px "Microsoft YaHei", sans-serif';
      drawTrimmedText(`境界 · ${data.realmName}`, lx + 120, ly + 42, 128);

      ctx.fillStyle = '#cbeae9';
      ctx.font = '700 12px "Microsoft YaHei", sans-serif';
      ctx.fillText('青云剑修 · 万法独尊', lx + 110, ly + 72);
      ctx.fillStyle = '#7ef9ff';
      ctx.font = '700 11px "Microsoft YaHei", sans-serif';
      ctx.fillText(`宗门灵石 💎 ${sectMeta.getProfile().spiritStones}`, lx + 110, ly + 91);

      const stats = [
        { k: '闯关波次', v: `第 ${data.wave} 波`, c: '#fde047' },
        { k: '斩妖总数', v: `${data.kills} 只`, c: '#7ef9ff' },
        { k: '最高因果', v: `×${data.maxCausalCombo}`, c: '#f472b6' },
        { k: '斩杀大妖', v: `${data.bossKills} 尊`, c: '#fb923c' },
      ];
      stats.forEach((st, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const sx = lx + 14 + col * 127;
        const sy = ly + 116 + row * 68;
        roundRect(sx, sy, 120, 58, 10);
        ctx.fillStyle = 'rgba(4, 15, 20, 0.82)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(232, 194, 107, 0.25)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#9dd5d3';
        ctx.font = '700 11px "Microsoft YaHei", sans-serif';
        ctx.fillText(st.k, sx + 12, sy + 21);

        ctx.fillStyle = st.c;
        ctx.font = '900 19px "Microsoft YaHei", sans-serif';
        ctx.fillText(st.v, sx + 12, sy + 46);
      });

      const rx = 326;
      const ry = 82;
      const rw = 360;
      const rh = 266;
      roundRect(rx, ry, rw, rh, 14);
      const cardGrad = ctx.createLinearGradient(rx, ry, rx, ry + rh);
      cardGrad.addColorStop(0, '#143842');
      cardGrad.addColorStop(1, '#081920');
      ctx.fillStyle = cardGrad;
      ctx.fill();
      ctx.strokeStyle = '#f6d57a';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      const sp = data.spell;
      const pMeta = sp ? ELEMENT_META[sp.primary] : ELEMENT_META.metal;
      const sMeta = sp ? ELEMENT_META[sp.secondary] : ELEMENT_META.thunder;

      const ax = rx + 16;
      const ay = ry + 18;
      ctx.save();
      roundRect(ax, ay, 72, 72, 12);
      ctx.fillStyle = '#0a1e24';
      ctx.fill();
      ctx.clip();
      if (spellImg && spellImg.complete && spellImg.naturalWidth > 0) {
        ctx.drawImage(spellImg, ax - 3, ay - 3, 78, 78);
      } else {
        ctx.fillStyle = '#fde047';
        ctx.font = '700 32px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('☯', ax + 36, ay + 46);
        ctx.textAlign = 'left';
      }
      ctx.restore();
      roundRect(ax, ay, 72, 72, 12);
      ctx.strokeStyle = pMeta.cssColor;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      const rankTxt = sp?.rank ?? '天阶神通';
      roundRect(rx + 100, ry + 18, 76, 20, 10);
      ctx.fillStyle = 'rgba(212, 155, 56, 0.28)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(246, 213, 122, 0.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.font = '800 11px "Microsoft YaHei", sans-serif';
      ctx.fillText(rankTxt, rx + 112, ry + 32);

      ctx.fillStyle = '#facc15';
      ctx.font = '800 14px sans-serif';
      ctx.fillText('★'.repeat(sp?.stars ?? 5), rx + 186, ry + 33);

      ctx.fillStyle = '#fff9e6';
      ctx.font = '900 22px "STKaiti", "KaiTi", "Microsoft YaHei", serif';
      drawTrimmedText(`《${sp?.name ?? '万剑归宗·天劫引'}》`, rx + 98, ry + 64, 246);

      ctx.fillStyle = pMeta.cssColor;
      ctx.font = '800 12px "Microsoft YaHei", sans-serif';
      ctx.fillText(
        `主·${pMeta.label}   副·${sMeta.label}   形态·${sp ? CARRIER_SHORT_LABELS[sp.carrier] ?? sp.carrier : '八卦剑域'}`,
        rx + 100,
        ry + 86
      );

      roundRect(rx + 16, ry + 104, rw - 32, 146, 10);
      ctx.fillStyle = 'rgba(4, 14, 18, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(232, 194, 107, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const lines = sp?.logicSummary
        ? [
            { k: '① 起手：', v: sp.logicSummary.stage1 },
            { k: '② 演化：', v: sp.logicSummary.stage2 },
            {
              k: '③ 因果：',
              v: sp.logicSummary.partnerHint
                ? sp.logicSummary.stage3.replace(` · ${sp.logicSummary.partnerHint}`, '')
                : sp.logicSummary.stage3,
            },
            {
              k: '⛓️ 搭档：',
              v: sp.logicSummary.partnerHint?.replace(/^推荐因果搭档：/, '') ?? '配合冰霜道与八卦火域连锁清屏',
            },
          ]
        : [
            { k: '① 起手：', v: '青云剑诀穿火域燃刃 + 沧溟冰龙铺288格冰霜长河' },
            { k: '② 演化：', v: '三重互斥大道分歧 + ☯剑仙真身大招清场' },
            { k: '③ 因果：', v: '极寒超导 × 雷火天劫 × 玄冰剑气多米诺清屏' },
            { k: '⛓️ 搭档：', v: '点右下「万法参悟台」，按残卷线索拼印破封 12 门上古秘传绝学！' },
          ];

      lines.forEach((ln, idx) => {
        const lyRow = ry + 130 + idx * 31;
        ctx.fillStyle = '#f9dc84';
        ctx.font = '800 12px "Microsoft YaHei", sans-serif';
        ctx.fillText(ln.k, rx + 26, lyRow);
        ctx.fillStyle = idx === 3 ? '#9efcf0' : '#d8f3f4';
        ctx.font = '600 12px "Microsoft YaHei", sans-serif';
        drawTrimmedText(ln.v, rx + 88, lyRow, rw - 114);
      });

      roundRect(34, H - 56, W - 68, 32, 10);
      ctx.fillStyle = 'rgba(212, 155, 56, 0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(246, 213, 122, 0.48)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#fff2be';
      ctx.font = '800 13px "Microsoft YaHei", sans-serif';
      ctx.fillText('🔥 敢来破我的记录吗？三槽拼印参悟专属神通，横扫千妖！', 50, H - 35);

      ctx.fillStyle = '#7ef9ff';
      ctx.font = '800 12px "Microsoft YaHei", sans-serif';
      ctx.fillText('微信/抖音搜《万法归宗》', W - 196, H - 35);
    };

    paint();

    heroImg = new Image();
    heroImg.onload = paint;
    heroImg.src = ASSET_ICONS.heroAvatar;

    spellImg = new Image();
    spellImg.onload = paint;
    spellImg.src = spellSrc;
  }

  // ==================== MODAL 5: 🏆 渡劫通关 · 镇山圆满（胜利结算弹窗） ====================

  public openVictoryModal(info: VictoryModalInfo): void {
    let doubled = false;
    const baseTotal = info.earnedStones + info.firstClearBonus;

    const renderVictory = () => {
      const starsHtml = [1, 2, 3]
        .map((n) => `<span class="vic-star ${n <= info.stars ? 'lit' : ''}">★</span>`)
        .join('');
      const shownStones = doubled ? baseTotal + info.earnedStones : baseTotal;
      const nextStage = info.nextStageId ? getStageSpec(info.nextStageId) : null;
      const doubleAllow = platform.canShowAd('double_spirit_stones');
      const milestoneHtml = this.commercialUi?.renderAdMilestoneBarHtml() ?? '';
      const teaser = info.nextStageTeaser ?? null;
      const topZeig = computeZeigarnikGoals()[0];
      const bpEarned = info.blueprintsEarned ?? 0;
      const talismansEarned = info.talismansEarned ?? 0;
      const isDungeon =
        info.runMode === 'mine' ||
        info.runMode === 'tower' ||
        info.runMode === 'boss_trial' ||
        info.runMode === 'weekly_trial';
      const titleLine =
        info.runMode === 'mine'
          ? '⛏️ 灵脉矿洞满载而归'
          : info.runMode === 'tower'
            ? `🗼 通天剑塔 · 第 ${info.towerFloorCleared ?? 1} 层通关`
            : info.runMode === 'boss_trial'
              ? '👹 妖王试炼 · 伤害评定圆满'
              : info.runMode === 'weekly_trial'
                ? '⚡ 天劫周赛 · 周榜成绩结算'
                : `🏆 渡劫通关 · ${info.stageName}`;
      this.commercialUi?.refreshMountedStaminaPill();

      const kpiHtml =
        info.runMode === 'boss_trial'
          ? `
            <div><small>累计总伤</small><strong>${Math.round(info.bossTrialDamage ?? 0).toLocaleString()}</strong></div>
            <div><small>评定段位</small><strong>${info.bossTrialRank ?? '凡阶'}</strong></div>
            <div><small>最高因果</small><strong>×${info.maxCausalCombo}</strong></div>
            <div><small>斩获灵石</small><strong class="stone-val">+💎 ${shownStones}</strong></div>
          `
          : info.runMode === 'weekly_trial'
            ? `
            <div><small>周赛积分</small><strong>${Math.round(info.weeklyScore ?? 0).toLocaleString()}</strong></div>
            <div><small>本局斩妖</small><strong>${info.kills}</strong></div>
            <div><small>最高因果</small><strong>×${info.maxCausalCombo}</strong></div>
            <div><small>斩获灵石</small><strong class="stone-val">+💎 ${shownStones}</strong></div>
          `
            : `
            <div><small>${bi('本局斩妖', 'Kills')}</small><strong>${info.kills}</strong></div>
            <div><small>${bi('斩杀大妖', 'Bosses')}</small><strong>${bi(`${info.bossKills} 尊`, `${info.bossKills}`)}</strong></div>
            <div><small>${bi('最高因果', 'Max Combo')}</small><strong>×${info.maxCausalCombo}</strong></div>
            <div><small>${bi('斩获灵石', 'Stones')}</small><strong class="stone-val">+💎 ${shownStones}</strong></div>
          `;

      this.hideSkillTooltip();
      this.modalWrap.classList.add('active');
      this.modalWrap.classList.remove('is-start-backdrop');
      this.modalWrap.innerHTML = `
        <div class="victory-modal guochao-modal mythic-shimmer" id="victory-modal">
          <div class="victory-stars-row">${starsHtml}</div>
          <div class="levelup-kicker">${bi('✦ 镇山圆满 · 大道功成 ✦', '✦ VICTORY · MOUNTAIN DEFENDED ✦')}</div>
          <h2>${isEn() && !isDungeon ? `🏆 Stage Cleared · ${locStageTitle(getStageSpec(this.handlers.getCurrentStageId()).chapter, info.stageName)}` : titleLine}</h2>
          <p class="modal-sub">
            成就境界 <strong>${info.realmName}</strong>
            ${info.bossTrialRank ? ` · <span class="first-clear-badge">🏅 ${info.bossTrialRank}</span>` : ''}
            ${info.firstClearBonus > 0 ? ` · <span class="first-clear-badge">🎉 首通礼包 +💎${info.firstClearBonus}</span>` : ''}
            ${bpEarned > 0 ? ` · <span class="first-clear-badge">📐 图纸 +${bpEarned}</span>` : ''}
            ${talismansEarned > 0 ? ` · <span class="first-clear-badge">🧧 祈愿符 +${talismansEarned}</span>` : ''}
          </p>
          <div class="settlement-kpis">
            ${kpiHtml}
          </div>

          ${this.renderDamageBreakdownHtml('本局输出构成 · 首功伤害占比')}

          ${
            teaser
              ? `
                <div class="teaser-card">
                  <div class="teaser-card-head">
                    <span>🔮 下一重秘境预告 · ${teaser.name}</span>
                    <span>${teaser.terrainTitle}</span>
                  </div>
                  <div class="teaser-card-body">${teaser.teaserText}（守关大妖：<strong>${teaser.finalBossName}</strong> · 首通 +💎${teaser.firstClearStones} / 📐${teaser.firstClearBlueprints}）</div>
                </div>
              `
              : ''
          }

          ${this.renderZeigarnikBannerHtml(topZeig)}

          <button class="btn-gold double-stones-btn" id="btn-victory-double" ${doubled || info.earnedStones <= 0 || !doubleAllow.allowed ? 'disabled' : ''}>
            ${
              doubled
                ? `✅ 已翻倍领取 +💎 ${shownStones} 灵石！`
                : !doubleAllow.allowed
                  ? '今日灵石翻倍次数已用完（明日重置）'
                  : `📺 看广告灵石翻倍！（额外 +💎 ${info.earnedStones} · 剩余 ${doubleAllow.remaining ?? 0}/${doubleAllow.dailyCap ?? 5}）`
            }
          </button>

          ${milestoneHtml ? `<div class="settlement-ms-wrap">${milestoneHtml}</div>` : ''}

          <div class="victory-primary-row">
            ${
              !isDungeon && nextStage
                ? `<button class="btn-gold pulse-btn" id="btn-victory-next">⚔️ 征战【${nextStage.name}】</button>`
                : ''
            }
            ${
              info.runMode === 'tower' && info.towerFloorCleared
                ? info.towerFloorCleared < TOWER_MAX_FLOOR
                  ? `<button class="btn-gold pulse-btn" id="btn-victory-next-floor">🗼 挑战第 ${info.towerFloorCleared + 1} 层</button>`
                  : `<div class="tower-max-cleared-badge">🏆 通天剑塔${TOWER_MAX_FLOOR}层大圆满</div>`
                : ''
            }
            ${
              info.runMode === 'weekly_trial'
                ? `<button class="btn-gold pulse-btn" id="btn-victory-weekly-retry">⚡ 再冲本周天劫周赛</button>`
                : ''
            }
            ${
              !isDungeon
                ? `<button class="btn-gold victory-endless-btn" id="btn-victory-endless">🔥 继续无尽试炼（第六波起）</button>`
                : ''
            }
          </div>

          <div class="victory-util-row">
            <button class="btn-outline" id="btn-victory-poster">${bi('📜 炫耀海报', '📜 Share Card')}</button>
            <button class="btn-outline" id="btn-victory-sect">${bi('🏯 宗门养成', '🏯 Sect Talents')}</button>
            <button class="btn-outline" id="btn-victory-home">${bi('🏠 返回主界面', '🏠 Lobby')}</button>
          </div>
        </div>
      `;

      this.bindAdMilestoneBar(this.modalWrap, () => renderVictory());
      this.modalWrap.querySelectorAll('[data-zeig-go]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tab = btn.getAttribute('data-zeig-go') as RetentionTargetTab;
          this.openRetentionDestination(tab, () => renderVictory());
        });
      });
      this.modalWrap.querySelector('#btn-victory-next-floor')?.addEventListener('click', () => {
        const nextFloor = (info.towerFloorCleared ?? 1) + 1;
        if (nextFloor <= TOWER_MAX_FLOOR) {
          this.handlers.onStartDungeon?.('tower', nextFloor);
        }
      });

      this.modalWrap.querySelector('#btn-victory-weekly-retry')?.addEventListener('click', () => {
        this.handlers.onStartDungeon?.('weekly_trial');
      });

      this.modalWrap.querySelector('#btn-victory-double')?.addEventListener('click', async () => {
        if (doubled || info.earnedStones <= 0 || !platform.canShowAd('double_spirit_stones').allowed) return;
        const ok = await platform.showRewardedAd(
          'double_spirit_stones',
          `通关灵石翻倍奖励 +💎 ${info.earnedStones}`
        );
        if (!ok) return;
        progression.syncDailyAdProgress();
        doubled = true;
        sectMeta.grantStones(info.earnedStones);
        sfx.playBreakthrough();
        this.showToast(`💎 灵石翻倍成功！额外获得 +${info.earnedStones} 灵石！`);
        renderVictory();
      });

      this.modalWrap.querySelector('#btn-victory-next')?.addEventListener('click', () => {
        if (!info.nextStageId) return;
        const targetId = info.nextStageId;
        const launchNext = () => {
          this.selectedStageId = targetId;
          this.resetRunUiCaches();
          this.hudWrap.classList.remove('is-title-hidden');
          this.closeModal(false);
          this.handlers.onStartStage(targetId);
        };
        if (this.commercialUi) {
          const prof = sectMeta.getProfile();
          this.commercialUi.tryConsumeStaminaForRun(
            prof.runsPlayed,
            getStageSpec(targetId).index === 0,
            launchNext,
            () => renderVictory()
          );
        } else {
          launchNext();
        }
      });

      this.modalWrap.querySelector('#btn-victory-endless')?.addEventListener('click', () => {
        this.closeModal(false);
        this.handlers.onContinueEndless();
        this.showToast('🔥 已开启无尽渡劫试炼！妖潮汹涌，冲击更高极限！');
      });

      this.modalWrap.querySelector('#btn-victory-poster')?.addEventListener('click', () => {
        this.openSharePosterModal({
          kills: info.kills,
          wave: info.wave,
          realmName: info.realmName,
          maxCausalCombo: info.maxCausalCombo,
          bossKills: info.bossKills,
          onBack: () => renderVictory(),
        });
      });

      this.modalWrap.querySelector('#btn-victory-sect')?.addEventListener('click', () => {
        this.openSectHallModal(() => renderVictory());
      });

      this.modalWrap.querySelector('#btn-victory-home')?.addEventListener('click', () => {
        this.openStartScreen();
      });
    };

    renderVictory();
  }

  // ==================== MODAL 6: 败北结算弹窗 ====================

  public openGameOverModal(
    kills: number,
    wave: number,
    realmName: string,
    bossKills?: number,
    maxCausalCombo?: number,
    earnedStones?: number
  ): void {
    const safeBossKills = bossKills ?? this.lastHud?.bossKillsThisRun ?? 0;
    const safeCombo = maxCausalCombo ?? this.lastHud?.causalCombo ?? 0;
    const safeEarned = earnedStones ?? sectMeta.calculateRunStones(kills, wave, safeBossKills);
    let doubled = false;

    const renderGameOver = () => {
      const totalStones = sectMeta.getProfile().spiritStones;
      const doubleAllow = platform.canShowAd('double_spirit_stones');
      const canReviveAd = this.canUseRunAd('tribulation_revive');
      const runMode = this.handlers.getRunMode?.() ?? this.lastHud?.runMode ?? 'stage';
      const towerFloor = this.handlers.getTowerFloor?.() ?? this.lastHud?.towerFloor ?? 1;
      const milestoneHtml = this.commercialUi?.renderAdMilestoneBarHtml() ?? '';
      const bossCtx = this.handlers.getLastBossContext?.() ?? {};
      const diag = computeDefeatDiagnosis({
        stageId: this.handlers.getCurrentStageId(),
        wave,
        bossId: bossCtx.bossId,
        bossName: bossCtx.bossName,
        bossHpPctLeft: bossCtx.bossHpPctLeft,
        spiritStones: totalStones,
        runsPlayed: sectMeta.getProfile().runsPlayed,
      });
      const topZeig = computeZeigarnikGoals({
        bossHpPctLeft: bossCtx.bossHpPctLeft,
        bossName: bossCtx.bossName,
      })[0];
      this.commercialUi?.refreshMountedStaminaPill();

      this.hideSkillTooltip();
      this.modalWrap.classList.add('active');
      this.modalWrap.classList.remove('is-start-backdrop');
      this.modalWrap.innerHTML = `
        <div class="compact-modal gameover-modal guochao-modal">
          <div class="gameover-emblem">
            ${renderBespokeImg(ASSET_ICONS.towerPagoda, '⛩️', 'gameover-emblem-img', '护山灵塔')}
          </div>
          <h2>${bi('护山大阵险些失守！', 'The Mountain Gate Nearly Fell!')}</h2>
          <p class="modal-sub">${bi(`境界 <strong>${realmName}</strong> · 宗门余额 <strong>💎 ${totalStones}</strong>`, `Stones <strong>💎 ${totalStones}</strong>`)}</p>
          <div class="settlement-kpis">
            <div><small>${bi('闯至波次', 'Wave')}</small><strong>${bi(`第 ${wave} 波`, `Wave ${wave}`)}</strong></div>
            <div><small>${bi('本局斩妖', 'Kills')}</small><strong>${kills}</strong></div>
            <div><small>${bi('最高因果', 'Max Combo')}</small><strong>×${safeCombo}</strong></div>
            <div><small>${bi('获得灵石', 'Earned')}</small><strong class="stone-val">+💎 ${doubled ? safeEarned * 2 : safeEarned}</strong></div>
          </div>
          ${this.renderDamageBreakdownHtml('本局输出构成 · 构筑诊断')}
          <div class="revenge-diag-card ${diag.isNearMiss ? 'is-near-miss' : ''}">
            <div class="revenge-diag-head">🔥 ${diag.headline}</div>
            <div class="revenge-diag-reason">${diag.reason}</div>
            <div class="revenge-diag-tip">💡 ${diag.counterTip}</div>
            <button type="button" class="btn-gold revenge-diag-btn" id="btn-revenge-upgrade">⚡ ${diag.ctaLabel}</button>
          </div>
          ${!diag.isNearMiss ? this.renderZeigarnikBannerHtml(topZeig) : ''}
          <button class="btn-gold double-stones-btn" id="btn-double-stones" ${doubled || safeEarned <= 0 || !doubleAllow.allowed ? 'disabled' : ''}>
            ${
              doubled
                ? `✅ 已翻倍领取 +💎 ${safeEarned * 2} 灵石！`
                : !doubleAllow.allowed
                  ? '今日灵石翻倍次数已用完（明日重置）'
                  : `📺 看广告灵石翻倍！（再领 +💎 ${safeEarned} · 剩余 ${doubleAllow.remaining ?? 0}/${doubleAllow.dailyCap ?? 5}）`
            }
          </button>
          <button class="btn-gold ${canReviveAd && !doubled ? 'pulse-btn' : ''}" id="btn-revive" style="margin-top:6px" ${!canReviveAd || doubled ? 'disabled' : ''}>${
            doubled
              ? '已领取双倍结算，请复仇再战'
              : canReviveAd
                ? '📺 天劫护山复活（全屏雷清场 + 满血 · 本局限1次）'
                : '本局天劫复活次数已用完（请强力复仇再战）'
          }</button>
          ${milestoneHtml ? `<div class="settlement-ms-wrap">${milestoneHtml}</div>` : ''}
          <div class="gameover-dual-row">
            <button class="btn-outline" id="btn-gameover-sect">${bi('🏯 宗门心法养成', '🏯 Sect Talents')}</button>
            <button class="btn-outline" id="btn-gameover-poster">${bi('📜 炫耀战绩海报', '📜 Share Card')}</button>
          </div>
          <div class="gameover-dual-row">
            <button class="btn-outline" id="btn-reopen">${bi('⚔️ 立刻复仇再战', '⚔️ Retry Stage')}</button>
            <button class="btn-outline" id="btn-gameover-home">${bi('🏠 返回主界面', '🏠 Lobby')}</button>
          </div>
        </div>
      `;

      this.bindAdMilestoneBar(this.modalWrap, () => renderGameOver());
      this.modalWrap.querySelector('#btn-revenge-upgrade')?.addEventListener('click', () => {
        this.openRetentionDestination(diag.targetTab, () => renderGameOver());
      });
      this.modalWrap.querySelectorAll('[data-zeig-go]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tab = btn.getAttribute('data-zeig-go') as RetentionTargetTab;
          this.openRetentionDestination(tab, () => renderGameOver());
        });
      });

      this.modalWrap.querySelector('#btn-double-stones')?.addEventListener('click', async () => {
        if (doubled || safeEarned <= 0 || !platform.canShowAd('double_spirit_stones').allowed) return;
        const ok = await platform.showRewardedAd(
          'double_spirit_stones',
          `额外领取本局双倍灵石 +💎 ${safeEarned}`
        );
        if (!ok) return;
        progression.syncDailyAdProgress();
        doubled = true;
        sectMeta.grantStones(safeEarned);
        sfx.playBreakthrough();
        this.showToast(`💎 灵石翻倍成功！额外获得 +${safeEarned} 灵石！`);
        renderGameOver();
      });

      this.modalWrap.querySelector('#btn-revive')?.addEventListener('click', async () => {
        if (doubled) {
          this.showToast('已领取双倍结算，请重新挑战本关！');
          return;
        }
        if (!this.canUseRunAd('tribulation_revive')) {
          this.showToast('本局天劫复活次数已用完！');
          return;
        }
        const ok = await platform.showRewardedAd('tribulation_revive', '天劫清屏 + 山门与修士回满血继续割草');
        if (!ok) return;
        this.recordRunAdUse('tribulation_revive');
        progression.syncDailyAdProgress();
        this.closeModal(false);
        this.handlers.onRevive();
      });

      this.modalWrap.querySelector('#btn-gameover-sect')?.addEventListener('click', () => {
        this.openSectHallModal(() => renderGameOver());
      });

      this.modalWrap.querySelector('#btn-gameover-poster')?.addEventListener('click', () => {
        this.openSharePosterModal({
          kills,
          wave,
          realmName,
          maxCausalCombo: safeCombo,
          bossKills: safeBossKills,
          onBack: () => renderGameOver(),
        });
      });

      this.modalWrap.querySelector('#btn-reopen')?.addEventListener('click', () => {
        if (runMode === 'tower') {
          this.resetRunUiCaches();
          this.closeModal(false);
          this.handlers.onStartDungeon?.('tower', towerFloor);
          this.showToast(`🗼 再次挑战通天剑塔 第 ${towerFloor} 层！`);
          return;
        }
        if (runMode === 'weekly_trial') {
          this.resetRunUiCaches();
          this.closeModal(false);
          this.handlers.onStartDungeon?.('weekly_trial');
          this.showToast('⚡ 再战本周天劫周赛冲榜！');
          return;
        }
        if (runMode === 'mine' || runMode === 'boss_trial') {
          this.openStartScreen();
          return;
        }
        const stageId = this.handlers.getCurrentStageId();
        const curProfile = sectMeta.getProfile();
        const curSpec = getStageSpec(stageId);
        const launchRetry = () => {
          this.resetRunUiCaches();
          this.hudWrap.classList.remove('is-title-hidden');
          this.closeModal(false);
          this.handlers.onStartStage(stageId);
          this.showToast('⚔️ 携强力底牌复仇再战！');
        };
        if (this.commercialUi) {
          this.commercialUi.tryConsumeStaminaForRun(
            curProfile.runsPlayed,
            curSpec.index === 0,
            launchRetry,
            () => renderGameOver()
          );
        } else {
          launchRetry();
        }
      });

      this.modalWrap.querySelector('#btn-gameover-home')?.addEventListener('click', () => {
        this.openStartScreen();
      });
    };

    renderGameOver();
  }

  // ==================== MODAL 7: 📊 性能画质与 IAA 面板 ====================

  public openTelemetryModal(): void {
    const t = platform.getTelemetry();
    const rows = AD_PLACEMENT_ORDER.map(
      (k) =>
        `<div class="tel-row"><span>${AD_PLACEMENT_LABELS[k]}</span><strong>今日 ${t.dailyByPlacement[k] ?? 0} / 累计 ${t.byPlacement[k] ?? 0} 次</strong></div>`
    ).join('');
    const est10k = Math.round(((t.totalAdsWatched || 8) * t.assumedEcpmCny * 10000) / 1000);
    const perf =
      this.lastHud?.perfStats ??
      (window as unknown as { __XIANXIA_PERF__?: GameHudSnapshot['perfStats'] }).__XIANXIA_PERF__;
    const fmtTris = (n?: number) =>
      n === undefined ? '--' : n >= 1000 ? `${(n / 1000).toFixed(1)}千` : `${n}`;
    const frameStr = perf
      ? `${perf.frameMs.toFixed(1)} / ${(perf.p99FrameMs ?? perf.frameMs).toFixed(1)} 毫秒`
      : '--';
    const fieldCellsTxt =
      perf?.activeFieldCells !== undefined ? ` · 活跃 ${perf.activeFieldCells}/288` : '';
    const vfxTier = this.lastHud?.vfxBudgetTier ?? 0;
    const vfxLabel =
      this.lastHud?.vfxBudgetLabel ||
      (vfxTier === 0 ? '充裕全开' : vfxTier === 1 ? '轻压减载' : vfxTier === 2 ? '高压稳帧' : '流畅护航');
    const activeQuality = this.handlers.getQualityPreset();

    const qualityBtnsHtml = QUALITY_LABELS.map(
      (q) =>
        `<button class="quality-btn ${activeQuality === q.id ? 'active' : ''}" data-quality="${q.id}" title="${escapeAttr(q.tip)}">${q.label}</button>`
    ).join('');

    const qaDebug = isQaDebugEnabled();
    const qaTelemetryHtml = qaDebug
      ? `
        <div class="tel-kpis">
          <div><small>今日 / 累计</small><strong>${t.dailyTotalAds} / ${t.totalAdsWatched} 次</strong></div>
          <div><small>修仙千展价</small><strong>¥${t.assumedEcpmCny}</strong></div>
          <div><small>单人价值</small><strong>¥${t.estimatedRevenueCny.toFixed(2)}</strong></div>
        </div>
        <div class="tel-list">${rows}</div>
        <div class="tel-tip">按人均日观礼 ${t.totalAdsWatched || 8} 次、千展价 ¥${t.assumedEcpmCny} 估算：一万日活预计日流水 ≈ <strong>¥${est10k.toLocaleString()}/天</strong></div>
        <div class="gameover-dual-row">
          <button class="btn-gold" id="btn-open-feel-diag">🩺 爽点与怪物韧性观测</button>
          <button class="btn-gold" id="btn-open-bi-viewer">📈 查看天机录埋点流</button>
        </div>
        <div class="gameover-dual-row" style="margin-top:6px">
          <button class="btn-outline" id="btn-toggle-balance-strip">${this.showBalanceOverlay ? '🔬 关闭战场实时数值条' : '🔬 开启战场实时数值条'}</button>
          <button class="btn-outline" id="tel-reset">清空统计</button>
        </div>
      `
      : '';

    this.modalWrap.classList.add('active');
    this.modalWrap.classList.remove('is-start-backdrop');
    this.modalWrap.innerHTML = `
      <div class="compact-modal guochao-modal">
        <div class="modal-header">
          <h3>${qaDebug ? '📊 性能画质与运营面板' : '⚙️ 性能与画质设置'}</h3>
          <button class="close-btn" id="tel-close">✕</button>
        </div>
        <div class="perf-strip" id="hud-perf-strip">
          <div class="perf-strip-title" style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap">
            <span>⚙️ 实时渲染稳帧</span>
            <span class="vfx-tier-chip is-tier-${vfxTier}">🛡️ 特效稳帧 · ${vfxLabel}（${toZhNum(vfxTier + 1)}档）</span>
            <span style="font-size:9.5px;padding:1px 7px;border-radius:999px;background:rgba(66,227,206,0.16);border:1px solid rgba(66,227,206,0.45);color:#9efcf0;font-weight:800">灵脉场域: 零分配池化${fieldCellsTxt}</span>
          </div>
          <div class="perf-grid">
            <div><small>帧率</small><strong>${perf ? Math.round(perf.fps) : '--'}</strong></div>
            <div><small>均 / 尾帧</small><strong style="font-size:11px">${frameStr}</strong></div>
            <div><small>绘制批次</small><strong>${perf ? perf.drawCalls : '--'}</strong></div>
            <div><small>三角面</small><strong>${fmtTris(perf?.triangles)}</strong></div>
          </div>
        </div>
        <div class="quality-bar" id="quality-switcher">
          <span class="quality-lbl">🎨 画质档位</span>
          <div class="quality-seg">${qualityBtnsHtml}</div>
        </div>
        ${qaTelemetryHtml}
      </div>
    `;

    this.modalWrap.querySelector('#tel-close')?.addEventListener('click', () => this.closeModal(true));
    this.modalWrap.querySelector('#btn-open-feel-diag')?.addEventListener('click', () => {
      this.commercialUi?.openFeelDiagnosisModal(() => this.openTelemetryModal());
    });
    this.modalWrap.querySelector('#btn-open-bi-viewer')?.addEventListener('click', () => {
      this.commercialUi?.openTelemetryViewerModal(() => this.openTelemetryModal());
    });
    this.modalWrap.querySelectorAll('[data-quality]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.getAttribute('data-quality') as QualityPreset;
        this.handlers.onSetQualityPreset(preset);
        const found = QUALITY_LABELS.find((q) => q.id === preset);
        this.showToast(`🎨 已切换至【${found?.label ?? preset}】画质档位！`);
        this.openTelemetryModal();
      });
    });
    this.modalWrap.querySelector('#btn-toggle-balance-strip')?.addEventListener('click', () => {
      const on = this.toggleBalanceOverlay();
      this.showToast(on ? '🔬 已开启战场顶部实时怪物韧性观测条' : '🔬 已关闭战场实时数值观测条');
      this.openTelemetryModal();
    });
    this.modalWrap.querySelector('#tel-reset')?.addEventListener('click', () => {
      platform.resetTelemetry();
      this.openTelemetryModal();
    });
  }

  private openSimulatedAdModal(placement: AdPlacement, rewardLabel: string): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      let sec = 3;
      const overlay = document.createElement('div');
      overlay.className = 'ad-sim-backdrop';
      overlay.innerHTML = `
        <div class="ad-sim-box guochao-modal">
          <div class="ad-top-row">
            <span class="ad-pill">微信 / 抖音原生激励视频模拟</span>
            <span class="ad-timer" id="ad-sec">${sec} 秒后发放仙法奖励</span>
          </div>
          <div class="ad-center">
            <div class="ad-icon">📺</div>
            <h3>${escapeAttr(rewardLabel || AD_PLACEMENT_LABELS[placement])}</h3>
            <div class="ad-reward-pill">配额归属：<strong>${AD_PLACEMENT_LABELS[placement]}</strong></div>
            <p class="ad-note">发布到微信/抖音小游戏时，此处自动拉起原生激励视频结算广告分成。</p>
          </div>
          <div class="ad-actions">
            <button class="btn-outline" id="ad-abort">放弃退出</button>
            <button class="btn-gold" id="ad-claim" disabled>请稍候 ${sec} 秒...</button>
          </div>
        </div>
      `;
      this.root.appendChild(overlay);

      const secEl = overlay.querySelector('#ad-sec') as HTMLElement;
      const claimBtn = overlay.querySelector('#ad-claim') as HTMLButtonElement;
      const abortBtn = overlay.querySelector('#ad-abort') as HTMLButtonElement;

      const done = (ok: boolean) => {
        window.clearInterval(timer);
        overlay.remove();
        resolve(ok);
      };

      const timer = window.setInterval(() => {
        sec -= 1;
        if (sec <= 0) {
          window.clearInterval(timer);
          secEl.textContent = '✅ 奖励已达成';
          claimBtn.disabled = false;
          claimBtn.textContent = '领取奖励并继续割草';
        } else {
          secEl.textContent = `${sec} 秒后发放仙法奖励`;
          claimBtn.textContent = `请稍候 ${sec} 秒...`;
        }
      }, 1000);

      abortBtn.addEventListener('click', () => done(false));
      claimBtn.addEventListener('click', () => {
        if (!claimBtn.disabled) done(true);
      });
    });
  }
}
