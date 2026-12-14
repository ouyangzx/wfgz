import { analytics } from '../platform/analytics';
import {
  AD_PLACEMENT_LABELS,
  AD_PLACEMENT_ORDER,
  AdPlacement,
  platform,
} from '../platform/minigame';
import { AD_PLACEMENT_SPECS } from '../platform/monetizationConfig';
import {
  PRESET_MANTRAS,
  SECRET_MANTRA_CATALOG,
  extractSoulCore,
  forgeSpellSafe,
  formatSoulCoreLabel,
  getForgePityState,
  getSecretMantraSpec,
  getSpellAiProvider,
  rollRandomInspirationMantra,
  sanitizeMantraInput,
} from './ai/spellProvider';
import { sfx } from './audio';
import { ELEMENT_META, getWeaknessElement } from './content/elements';
import { BOSS_SECRET_COUNTERS } from './content/encounters';
import { BOSS_CATALOG, BOSS_SEQUENCE, ENEMY_ARCHETYPES, STAGE_CATALOG, getStageSpec } from './content/enemies';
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
import { SECT_TALENTS, SectTalentId, sectMeta } from './core/sectMeta';
import {
  ARCHETYPE_LABELS,
  ActiveBondInfo,
  BossHudInfo,
  CoreSlotKey,
  ElementType,
  GameHudSnapshot,
  QualityPreset,
  RunMode,
  SKILL_ROLE_LABELS,
  SkillBranchId,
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
import { TOWER_MAX_FLOOR, dungeonStore } from './meta/dungeons';
import {
  DANTIAN_CIRCUITS,
  DantianCircuitId,
  GENERATING_CYCLE_CODEX,
  loadSelectedDantianCircuit,
} from './core/dantianCircuit';
import { progression } from './meta/progression';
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
  onApplyBranchEvolution: (slotKey: string, branchId: SkillBranchId) => void;
  onToggleSpeed2x: () => Promise<void>;
  onToggleAutoPilot?: () => boolean;
  isAutoPilotEnabled?: () => boolean;
  onRestart: () => void;
  onPauseChange: (paused: boolean) => void;
  onEquipCustomSpell: (spell: SpellSpec, preserveLevel?: boolean) => void;
  onDevourCustomSpell?: (material: SpellSpec) => SpellSpec | null;
  onInfuseSoulCore?: (slotKey: CoreSlotKey, material: SpellSpec) => SoulCoreInfusion | null;
  onApplyUpgrade: (up: UpgradeSpec) => void;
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
}

type CompendiumTab = 'spells' | 'bestiary' | 'causal' | 'towers_oaths' | 'secrets' | 'codex';

const QUALITY_LABELS: { id: QualityPreset; label: string; tip: string }[] = [
  { id: 'high', label: '高画质', tip: '实时阴影 + 半分辨辉光 + 灵气微尘（DPR≤2）' },
  { id: 'medium', label: '流畅', tip: '实时阴影 + 辉光 + 适中分辨（DPR≤1.35）' },
  { id: 'eco', label: '省电', tip: '关阴影直出 + DPR 1.0（百元机极速省电）' },
];

const SELECTABLE_ELEMENTS: ElementType[] = ['water', 'fire', 'metal', 'thunder', 'earth', 'wood', 'void'];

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
  flame_lord: `${SPRITE_BASE}/boss_flame_lord.png`,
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

const GUIDE_STEPS: { badge: string; text: string }[] = [
  { badge: '①', text: 'WASD / 左拖走位斩妖，快速升级破封新神通' },
  { badge: '②', text: '升级习得冰火雷或按 E 布阵立灵塔拉光栅' },
  { badge: '③', text: '近身妖群 / 红圈按 Space 触发「⚡极限反斩」' },
  { badge: '④', text: '剑心蓄满按 Q 爆「☯剑仙真身」，或点右下 AI 创法' },
];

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
  return val.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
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

function getSpellArtUrl(sp: SpellSpec): string {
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
  private commercialUi: CommercialUiController | null = null;
  private runAdCounts: Partial<Record<AdPlacement, number>> = {};

  constructor(root: HTMLElement, handlers: UiHandlers) {
    this.root = root;
    this.handlers = handlers;

    this.hudWrap = document.createElement('div');
    this.hudWrap.className = 'hud-layer';
    this.hudWrap.innerHTML = this.buildHudSkeleton();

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

    this.bindHudActions();
    this.refreshCodexDot(compendium.getUnclaimedCount());

    platform.registerWebAdSimulator((placement, label) =>
      this.openSimulatedAdModal(placement, label)
    );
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
      <div class="boss-alert-inner">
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
                <div class="bar-label"><span>⛩️ 护山阵</span><strong id="hud-gate-txt">100/100</strong></div>
                <div class="bar-track"><div class="bar-fill gate-fill" id="hud-gate-bar"></div></div>
              </div>
              <div class="bar-group">
                <div class="bar-label"><span>❤️ 气血</span><strong id="hud-hp-txt">100/100</strong></div>
                <div class="bar-track"><div class="bar-fill hp-fill" id="hud-hp-bar"></div></div>
              </div>
              <div class="xp-track" title="修为进度"><div class="xp-fill" id="hud-xp-bar"></div></div>
            </div>
          </div>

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
          <div class="hud-mode-strip hidden" id="hud-mode-strip">
            <span class="hud-terrain-chip hidden" id="hud-terrain-chip"></span>
            <span class="hud-fork-chip hidden" id="hud-fork-chip"></span>
            <span class="hud-weekly-chip hidden" id="hud-weekly-chip"></span>
            <span class="hud-portal-chip hidden" id="hud-portal-chip">🌀 乾坤折跃门已开</span>
          </div>
          <div class="buff-pill-row hidden" id="hud-buff-row">
            <div class="buff-pill ultimate-buff-pill hidden" id="hud-ultimate-buff">✨ 剑仙真身 · 12剑 · 调息减半 · 伤+40%</div>
            <div class="buff-pill hidden" id="hud-domain-buff">☯ 阵眼增幅 · 全法术攻速 +47% · 伤害 +30%</div>
            <div class="buff-pill perfect-dash-pill hidden" id="hud-perfect-dash-buff">⚡ 极限剑意 · 攻速+35% 伤害+30%</div>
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
            <button class="tool-btn autopilot-tool-btn" id="btn-autopilot" title="切换自动走位托管（任意手动操作立即接管）">🖐️手动</button>
            <button class="tool-btn sect-tool-btn" id="btn-sect" title="宗门道场（💎灵石常驻心法养成）">🏯</button>
            <button class="tool-btn codex-tool-btn" id="btn-codex" title="山海万法图鉴（仙法·妖录·因果·超武·誓约·藏经阁）">
              📖<span class="codex-red-dot hidden" id="codex-red-dot">1</span>
            </button>
            <button class="tool-btn" id="btn-mute" title="开关音效">🔊</button>
            <button class="tool-btn" id="btn-speed" title="二倍割草加速">1x</button>
            <button class="tool-btn" id="btn-tel" title="性能画质与运营数据面板">📊</button>
            <button class="tool-btn" id="btn-restart" title="重新开始">↻</button>
          </div>
          <button type="button" class="vfx-guard-pill hidden" id="hud-vfx-guard" title="点击打开画质与稳帧面板">🛡️ 流畅护航已开启</button>
        </div>
      </div>

      <div class="guide-pill hidden" id="hud-guide-pill" role="status">
        <span class="guide-kicker">指引</span>
        <span class="guide-badge" id="guide-step-badge">①</span>
        <span class="guide-text" id="guide-step-text">${GUIDE_STEPS[0].text}</span>
        <span class="guide-dots" id="guide-step-dots" aria-hidden="true"></span>
        <button class="guide-close-btn" id="btn-guide-close" title="关闭指引">✕</button>
      </div>

      <div class="control-hint">WASD/左拖走位 · Space闪避 · E布阵 · Q剑心大招 · R切塔</div>

      <div class="hud-bottom">
        <div class="spell-dock" id="hud-spell-dock"></div>
        <div class="action-dock">
          <div class="tower-action-wrap">
            <button class="tower-cycle-pill hidden" id="btn-cycle-tower" title="按 R 切换已解锁灵塔类型">⇄ [R]</button>
            <button class="tower-btn" id="btn-tower" title="按 E 在当前位置立起防御灵塔">
              <span class="tower-badge" id="tower-badge">×0</span>
              <span class="action-art-ring tower-art-ring" id="tower-icon">
                ${renderBespokeImg(ASSET_ICONS.towerPagoda, '⛩️', 'action-art-img', '八卦引雷塔', 'tower-fallback-emoji')}
              </span>
              <span class="dash-lbl action-lbl-pill" id="tower-lbl">引雷塔</span>
            </button>
          </div>
          <button class="dash-btn" id="btn-dash" title="按 Space 御剑闪避">
            <span class="dash-emblem">
              <span class="dash-icon">💨</span>
              <span class="dash-lbl">闪避</span>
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
          <button class="forge-cta-btn" id="btn-open-forge" title="打开 AI 悟道创法台">
            <span class="forge-badge" id="forge-badge">免费×1</span>
            <span class="forge-art-ring">
              ${renderBespokeImg(ASSET_ICONS.spellAiForge, '☯', 'forge-art-img', 'AI悟道创法')}
            </span>
            <span class="forge-lbl">AI 创法</span>
          </button>
        </div>
      </div>
    `;
  }

  private bindHudActions(): void {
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

    this.hudWrap.querySelector('#btn-sect')?.addEventListener('click', () => {
      this.handlers.onPauseChange(true);
      this.openSectHallModal();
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

    this.hudWrap.querySelector('#btn-speed')?.addEventListener('click', () => {
      this.handlers.onToggleSpeed2x();
    });

    this.hudWrap.querySelector('#btn-tel')?.addEventListener('click', () => {
      this.handlers.onPauseChange(true);
      this.openTelemetryModal();
    });

    this.hudWrap.querySelector('#hud-vfx-guard')?.addEventListener('click', () => {
      this.handlers.onPauseChange(true);
      this.openTelemetryModal();
    });

    this.hudWrap.querySelector('#btn-restart')?.addEventListener('click', () => {
      this.handlers.onRestart();
    });

    this.hudWrap.querySelector('#btn-guide-close')?.addEventListener('click', () => {
      this.guideDismissed = true;
      this.hudWrap.querySelector('#hud-guide-pill')?.classList.add('hidden');
    });

    this.hudWrap.querySelector('#btn-tower')?.addEventListener('click', () => {
      this.handlers.onDeployTower();
    });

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
        ? '✦ 狂暴二阶段 · 护盾重燃 · 闪避红圈反斩 ✦'
        : '✦ 妖劫降世 · 大妖压境 ✦';
    }
    if (nameEl) nameEl.textContent = `${bMeta.icon} ${boss.name}`;
    if (originEl) {
      const origin = BOSS_CATALOG[boss.id]?.shanhaiOrigin?.trim() || '';
      originEl.textContent = origin;
      originEl.classList.toggle('hidden', !origin);
    }
    if (traitEl) traitEl.textContent = boss.traitHint;
    if (weakEl) weakEl.textContent = `弱点：${wMeta.icon}${wMeta.label} ×300%`;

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

  // ==================== START SCREEN: 国潮动态主界面 + 三重秘境选关 ====================

  public openStartScreen(): void {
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

      // Ensure selected stage is unlocked
      const selSpec = getStageSpec(this.selectedStageId);
      if (selSpec.index > maxUnlockedIdx) {
        this.selectedStageId = STAGE_CATALOG[maxUnlockedIdx].id;
      }

      const stageCardsHtml = STAGE_CATALOG.map((st) => {
        const locked = st.index > maxUnlockedIdx;
        const cleared = profile.clearedStageIds.includes(st.id);
        const stars = profile.stageBestStars[st.id] ?? 0;
        const selected = st.id === this.selectedStageId && !locked;
        const midBoss = BOSS_CATALOG[st.midBossId];
        const finalBoss = BOSS_CATALOG[st.finalBossId];
        const finalSprite = getBossPortraitUrl(st.finalBossId);
        const starsHtml = [1, 2, 3]
          .map((n) => `<span class="st-star ${n <= stars ? 'lit' : ''}">★</span>`)
          .join('');
        const bpHint = st.firstClearBlueprints ? ` +📐${st.firstClearBlueprints}` : '';

        return `
          <button class="stage-card ${selected ? 'is-selected mythic-shimmer' : ''} ${locked ? 'is-locked' : ''}" data-stage-id="${st.id}" ${locked ? 'disabled' : ''}>
            <div class="stage-card-top">
              <span class="stage-theme-pill">${st.themeTag}</span>
              <span class="stage-stars">${locked ? '🔒 封锁' : starsHtml}</span>
            </div>
            <div class="stage-card-main">
              <div class="stage-boss-thumb">
                ${renderBespokeImg(finalSprite, '👹', 'stage-boss-img', finalBoss?.name ?? st.name)}
              </div>
              <div class="stage-card-copy">
                <div class="stage-name">${st.name}</div>
                <div class="stage-sub">${st.subtitle} · ${st.totalWaves} 波渡劫</div>
                <div class="stage-boss-line">大妖：${midBoss?.name ?? ''} / <strong>${finalBoss?.name ?? ''}</strong></div>
              </div>
            </div>
            <div class="stage-terrain-pill" title="${escapeAttr(st.terrainDesc)}">${st.terrainTitle}</div>
            <div class="stage-desc">${locked && st.teaserText ? st.teaserText : st.envDesc}</div>
            <div class="stage-foot">
              <span class="stage-reward-tag">${cleared ? '✓ 已首通' : `首通 +💎${st.firstClearStones}${bpHint}`} · 灵石 ×${st.rewardMult.toFixed(1)}</span>
              ${locked ? '<span class="stage-lock-hint">通关上一重解锁</span>' : selected ? '<span class="stage-picked-tag">✦ 当前选定</span>' : ''}
            </div>
          </button>
        `;
      }).join('');

      const renderDot = (n: number) =>
        n > 0 ? `<span class="nav-red-dot">${n > 9 ? '9+' : n}</span>` : '';

      this.modalWrap.classList.add('active', 'is-start-backdrop');
      this.modalWrap.innerHTML = `
        <div class="start-screen" id="start-screen">
          <div class="start-top-bar">
            <div class="start-stamina-host" id="start-stamina-host"></div>
            <span class="start-pill">💎 宗门灵石 <strong>${profile.spiritStones}</strong></span>
            <span class="start-pill">🏔️ 最高波次 <strong>第 ${profile.bestWave} 波</strong></span>
            <span class="start-pill">⚔️ 累计斩妖 <strong>${profile.totalKills}</strong></span>
          </div>

          <div class="start-hero-header">
            <div class="start-emblem">
              ${renderBespokeImg(ASSET_ICONS.spellAiForge, '☯', 'start-emblem-img', '万法归宗')}
            </div>
            <div>
              <div class="start-kicker">✦ 六重仙侠秘境 · 288格灵脉因果 · 悟道自创神通 ✦</div>
              <h1 class="start-title">万 法 归 宗</h1>
            </div>
          </div>

          ${this.renderZeigarnikBannerHtml(topZeigGoal)}

          ${
            pendingTrial
              ? `<div class="start-trial-pill" id="start-trial-pill"><span>📜 待试玩偷学神通：<strong>《${pendingTrial.spell.name}》</strong>${pendingTrial.inviter ? `（道友「${pendingTrial.inviter}」传道）` : ''}</span><small>开战自动免费载入</small></div>`
              : ''
          }

          <div class="stage-cards-grid">${stageCardsHtml}</div>

          <div class="start-actions-bar">
            <button class="btn-gold start-play-btn pulse-btn" id="btn-start-stage">
              ⚔️ 开始守山渡劫（${getStageSpec(this.selectedStageId).name}${profile.runsPlayed === 0 && selSpec.index === 0 ? ' · 首战免灵气' : ' · 耗5灵气'}）
            </button>
            <div class="start-sub-nav">
              <button class="start-nav-btn" id="btn-start-sect">🏯 宗门道场</button>
              <button class="start-nav-btn" id="btn-start-compendium">
                📖 山海万法图鉴${renderDot(unclaimed)}
              </button>
              <button class="start-nav-btn" id="btn-start-codex">📚 宗门藏经阁 (${spellCodex.list().length})</button>
            </div>
            <div class="start-commercial-nav">
              <button class="start-comm-btn" data-comm-tab="beasts">🐾 护法灵兽${renderDot(beastDots)}</button>
              <button class="start-comm-btn" data-comm-tab="artifacts">🗡️ 本命法宝${renderDot(artifactDots)}</button>
              <button class="start-comm-btn" data-comm-tab="dungeons">🏯 秘境试炼${renderDot(dungeonDots)}</button>
              <button class="start-comm-btn" data-comm-tab="patrol">⛰️ 洞府闭关${renderDot(patrolDots)}</button>
              <button class="start-comm-btn" data-comm-tab="runes">🔮 灵脉道纹${renderDot(runeDots)}</button>
              <button class="start-comm-btn" data-comm-tab="seven_day">🎁 七日飞升礼${renderDot(sevenDayDots)}</button>
              <button class="start-comm-btn" data-comm-tab="ad_milestone">🏮 仙阁商道${renderDot(adMilestoneDots)}</button>
            </div>
          </div>
        </div>
      `;

      const staminaHost = this.modalWrap.querySelector('#start-stamina-host') as HTMLElement | null;
      if (staminaHost && this.commercialUi) {
        this.commercialUi.mountStaminaPill(staminaHost, () => renderStart());
      }

      this.modalWrap.querySelectorAll('[data-zeig-go]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tab = btn.getAttribute('data-zeig-go') as RetentionTargetTab;
          this.openRetentionDestination(tab, () => renderStart());
        });
      });

      this.modalWrap.querySelectorAll('[data-stage-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sid = btn.getAttribute('data-stage-id')!;
          this.selectedStageId = sid;
          renderStart();
        });
      });

      this.modalWrap.querySelector('#btn-start-stage')?.addEventListener('click', () => {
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
      });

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
    };

    renderStart();
  }

  // ==================== HUD UPDATE ====================

  public updateHud(hud: GameHudSnapshot): void {
    this.lastHud = hud;
    const q = (sel: string) => this.hudWrap.querySelector(sel) as HTMLElement | null;

    q('#hud-realm')!.textContent = `第 ${hud.level} 重 · ${hud.realmName}`;
    const lvSeal = q('#hud-lv-seal');
    if (lvSeal) lvSeal.textContent = `${hud.level}`;
    q('#hud-kills')!.textContent = `斩妖 ${hud.kills} · 同屏 ${hud.enemyCount}`;
    q('#hud-gate-txt')!.textContent = `${hud.gateHp}/${hud.gateMaxHp}`;
    q('#hud-gate-bar')!.style.width = `${Math.max(0, (hud.gateHp / hud.gateMaxHp) * 100)}%`;
    q('#hud-hp-txt')!.textContent = `${hud.heroHp}/${hud.heroMaxHp}`;
    q('#hud-hp-bar')!.style.width = `${Math.max(0, (hud.heroHp / hud.heroMaxHp) * 100)}%`;
    q('#hud-xp-bar')!.style.width = `${Math.min(100, (hud.xp / Math.max(1, hud.xpNext)) * 100)}%`;

    const linkTxt = hud.triTowerActive
      ? ' · 🔺诛仙大阵'
      : hud.towerLinkCount > 0
      ? ` · 光栅×${hud.towerLinkCount}`
      : '';
    const stageShort = hud.stageName || getStageSpec(hud.stageId || 'stage_qingyun').name;
    const wavePart = hud.endlessMode
      ? `无尽第 ${hud.wave} 波`
      : `第 ${hud.wave}/${hud.totalWaves || 5} 波`;
    const statusPart = hud.boss
      ? '大妖压境!'
      : hud.towerSealed
      ? '⚔️孤峰剑意'
      : `阵塔 ${hud.activeTowerCount}/${hud.maxTowers}${linkTxt}`;
    const waveEl = q('#hud-wave')!;
    if (hud.runMode === 'mine') {
      const secLeft = Math.max(0, Math.ceil(hud.dungeonTimerLeft ?? 0));
      waveEl.textContent = `⛏️ 灵脉矿洞 · 剩余 ${secLeft}秒 · 斩妖爆灵石`;
    } else if (hud.runMode === 'tower') {
      const secLeft = Math.max(0, Math.ceil(hud.dungeonTimerLeft ?? 0));
      waveEl.textContent = `🗼 通天剑塔 · 第 ${hud.towerFloor ?? 1} 层 · 剩余 ${secLeft}秒`;
    } else if (hud.runMode === 'boss_trial') {
      const secLeft = Math.max(0, Math.ceil(hud.dungeonTimerLeft ?? 0));
      const dmgVal = Math.round(hud.bossTrialDamage ?? 0).toLocaleString();
      waveEl.textContent = `👹 妖王试炼 · 累计伤害 ${dmgVal} · 剩余 ${secLeft}秒`;
    } else if (hud.runMode === 'weekly_trial') {
      const secLeft = Math.max(0, Math.ceil(hud.dungeonTimerLeft ?? 0));
      waveEl.textContent = `⚡ 天劫周赛 · 剩余 ${secLeft}秒 · 冲刺周榜`;
    } else {
      waveEl.textContent = `${stageShort} · ${wavePart} · ${statusPart}`;
    }
    waveEl.classList.toggle('wave-boss', Boolean(hud.boss));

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
      terrainChip.classList.toggle('hidden', !terrainTxt);
      if (terrainTxt) terrainChip.textContent = terrainTxt;
      forkChip.classList.toggle('hidden', !forkTxt);
      if (forkTxt) forkChip.textContent = `🧭 ${forkTxt}`;
      if (weeklyChip) {
        weeklyChip.classList.toggle('hidden', !weeklyTxt);
        if (weeklyTxt) weeklyChip.textContent = weeklyTxt;
      }
      if (portalChip) {
        portalChip.classList.toggle('hidden', !portalOn);
      }
      modeStrip.classList.toggle('hidden', !terrainTxt && !forkTxt && !weeklyTxt && !portalOn);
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
        if (dName && dName.textContent !== dc.shortName) dName.textContent = dc.shortName;
        const cycTxt = `${dc.cyclesCompleted}转 · ${dc.charge}%`;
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
        ultBuffEl.textContent = `✨ 剑仙真身 ${ultLeft.toFixed(1)}秒 · 12剑 · 调息减半 · 伤+40%`;
      }
    }
    q('#hud-domain-buff')!.classList.toggle('hidden', !hud.inDomainBuff);
    const pLeft = hud.perfectDashBuffLeft ?? 0;
    const perfectBuffEl = q('#hud-perfect-dash-buff');
    if (perfectBuffEl) {
      perfectBuffEl.classList.toggle('hidden', pLeft <= 0);
      if (pLeft > 0) {
        perfectBuffEl.textContent = `⚡ 极限剑意 ${pLeft.toFixed(1)}秒 · 攻速+35% 伤害+30%`;
      }
    }
    q('#hud-buff-row')?.classList.toggle('hidden', !hud.inDomainBuff && pLeft <= 0 && ultLeft <= 0);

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
          timeEl.textContent = isChest ? '靠近拾取!' : `${Math.ceil(enc.timeLeft)}秒`;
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
          timeEl.textContent = ev.kind === 'chest' ? '靠近拾取!' : `${Math.ceil(ev.timeLeft)}秒`;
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
    speedBtn.textContent = hud.speed2x ? '2x' : '1x';
    speedBtn.classList.toggle('active-tool', hud.speed2x);

    const towerSpec = TOWER_CATALOG[hud.selectedTowerKind];
    const towerBtn = q('#btn-tower')!;
    const towerFallback = q('#tower-fallback-emoji');
    if (towerFallback) towerFallback.textContent = towerSpec.icon;
    const towerLbl = q('#tower-lbl');
    const shortTowerName = hud.towerSealed ? '已封阵' : TOWER_SHORT_NAMES[hud.selectedTowerKind] ?? '布阵';
    if (towerLbl && towerLbl.textContent !== shortTowerName) {
      towerLbl.textContent = shortTowerName;
    }
    towerBtn.style.setProperty('--tower-accent', ELEMENT_META[towerSpec.element].cssColor);
    towerBtn.title = hud.towerSealed
      ? '【孤峰剑意】誓约已永久封印灵塔布阵'
      : `按 E 布阵：${towerSpec.name}（${towerSpec.description}）${(hud.unlockedTowers?.length ?? 1) > 1 ? '\n按 R 切换灵塔类型' : ''}`;
    q('#tower-badge')!.textContent = hud.towerSealed ? '🔒' : `×${hud.towerCharges}`;
    towerBtn.classList.toggle('is-sealed-tower', Boolean(hud.towerSealed));
    towerBtn.classList.toggle('empty-tower', Boolean(hud.towerSealed) || hud.towerCharges <= 0);
    towerBtn.classList.toggle('is-ready', !hud.towerSealed && hud.towerCharges > 0);
    const cycleBtn = q('#btn-cycle-tower');
    if (cycleBtn) {
      cycleBtn.classList.toggle('hidden', Boolean(hud.towerSealed) || (hud.unlockedTowers?.length ?? 1) <= 1);
    }

    const dashBtn = q('#btn-dash')!;
    const dashCdRatio = Math.min(1, Math.max(0, hud.dashCooldownRatio));
    q('#dash-cd')!.style.height = `${dashCdRatio * 100}%`;
    dashBtn.classList.toggle('is-cooling', dashCdRatio > 0.01);
    dashBtn.classList.toggle('is-ready', dashCdRatio <= 0.01);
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
      if (pctEl) pctEl.textContent = isActive ? `${ultLeft.toFixed(1)}秒` : isCharged ? '满!' : `${Math.floor(charge)}%`;
      if (lblEl) lblEl.textContent = isActive ? '真身中' : isCharged ? '按Q爆发!' : '剑心 Q';
    }

    const forgeBadge = q('#forge-badge')!;
    const forgeBtn = q('#btn-open-forge')!;
    forgeBadge.textContent = hud.freeForgesLeft > 0 ? `免费×${hud.freeForgesLeft}` : '📺 广告';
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
      q('#hud-boss-name')!.textContent = `${bMeta.icon} ${hud.boss.name}${hud.boss.stunned ? '（破盾虚弱!）' : ''}${hud.boss.antiHealActive ? ' [🔥禁疗]' : ''}`;
      q('#hud-boss-phase')?.classList.toggle('hidden', hud.boss.phase !== 2);
      q('#hud-boss-weak')!.textContent = `弱点：${wMeta.icon}${wMeta.label} ×300%`;
      q('#hud-boss-trait')!.textContent = hud.boss.traitHint;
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
            <span class="slot-name">${s.name}</span>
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
      if (nameEl) nameEl.textContent = s.name;
      const lvEl = el.querySelector('.slot-lv');
      if (lvEl) {
        const ascend = s.ascendStacks ?? 0;
        lvEl.textContent = isSealed
          ? '封印'
          : ascend > 0
            ? `化境+${ascend}`
            : s.level > 0
              ? `${s.level}重`
              : '创法';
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
      if (sealOverlay) sealOverlay.classList.toggle('hidden', !isSealed);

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
        : '点击打开悟道台自创神通';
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
      const cur = GUIDE_STEPS[Math.min(this.guideStep, GUIDE_STEPS.length - 1)];
      const badgeEl = pill.querySelector('#guide-step-badge');
      const textEl = pill.querySelector('#guide-step-text');
      const dotsEl = pill.querySelector('#guide-step-dots');
      if (badgeEl) badgeEl.textContent = cur.badge;
      if (textEl) textEl.textContent = cur.text;
      if (dotsEl) {
        dotsEl.innerHTML = GUIDE_STEPS.map(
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

      comboEl.textContent = `⛓️ 因果 ×${combo}`;
      bonusEl.textContent = `+${hud.causalBonusPct ?? 0}% 增伤`;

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
        comboEl.classList.remove('pop');
        void comboEl.offsetWidth;
        comboEl.classList.add('pop');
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
          (f) =>
            `<span class="fusion-badge" style="--fc:${escapeAttr(f.accent)}" title="${escapeAttr(f.desc)}">${f.icon}${f.name}</span>`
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
            <div class="bestiary-sprite-box minion-atlas-crop" style="background-image:url('./assets/sprites/minions_atlas.png');background-position:${pos}" title="${escapeAttr(m.name)}"></div>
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
          <span class="codex-sec-title">⛩️ 三大奇门灵塔</span>
          <span class="codex-sec-sub">场上 ≥2 塔拉 3D 激光光栅，≥3 塔成环激活「🔺三塔诛仙大阵」，按 R 自由切换！</span>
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

      const discoveredMantraCards = foundMantras.map((id) => {
        const spec = getSecretMantraSpec(id);
        if (!spec) return '';
        const pm = ELEMENT_META[spec.primary];
        return `
          <div class="secret-egg-card" style="--sc:${pm.cssColor}">
            <div class="synergy-top">
              <span class="synergy-name">${pm.icon} 《${spec.title}》</span>
              ${renderClaimButton(`secret_mantra:${spec.id}`)}
            </div>
            <div class="synergy-formula">品阶：${spec.rank} · 触发真言：${spec.keywords[0]}</div>
            <div class="synergy-effect">${spec.verdict}</div>
          </div>
        `;
      }).join('');

      const teaserMantras = SECRET_MANTRA_CATALOG.filter((m) => !foundMantras.includes(m.id))
        .slice(0, 4)
        .map(
          (m) => `
          <div class="secret-egg-card is-locked-egg" style="--sc:#c084fc">
            <div class="synergy-top">
              <span class="synergy-name">☯ 未知隐世真言</span>
              <span class="comp-status-pill is-unseen">悟道台发掘 +💎${COMPENDIUM_SECRET_REWARD_STONES}</span>
            </div>
            <div class="misty-clue-text">${m.clue}</div>
          </div>
        `
        )
        .join('');

      return `
        <div class="codex-sec-head">
          <span class="codex-sec-title">👹 山海大妖隐藏破局彩蛋 (${data.discoveredBossSecrets.length}/${BOSS_SECRET_COUNTERS.length})</span>
          <span class="codex-sec-sub">按诗意线索在实战中触发大妖隐藏克制机制，首次发现领 💎+${COMPENDIUM_SECRET_REWARD_STONES} 灵石！</span>
        </div>
        <div class="secret-eggs-grid">${bossCards}</div>
        <div class="codex-sec-head" style="margin-top:8px">
          <span class="codex-sec-title">☯ 悟道台隐世真言录 (${foundMantras.length}/${SECRET_MANTRA_CATALOG.length})</span>
          <span class="codex-sec-sub">在悟道台输入隐藏仙侠古诀或奇趣口诀即可觉醒保底天阶/鸿蒙神通并领 💎+${COMPENDIUM_SECRET_REWARD_STONES} 灵石！</span>
        </div>
        <div class="secret-eggs-grid">${discoveredMantraCards}${teaserMantras}</div>
      `;
    };

    const renderSavedCodexTab = () => {
      const savedList = spellCodex.list();
      const inTitle = this.hudWrap.classList.contains('is-title-hidden');
      if (savedList.length === 0) {
        return `<div class="codex-empty">宗门藏经阁暂无收藏。局内点击右下角「AI 创法」炼一招得意神通，点击「装备并存入藏经阁」即可跨局永久保留！</div>`;
      }
      return `
        <div class="codex-sec-head">
          <span class="codex-sec-title">📚 宗门藏经阁 · 跨局 AI 自创神通 (${savedList.length})</span>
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
                    <strong>《${item.name}》</strong>
                  </div>
                  <span class="scroll-rank">${item.rank ?? '天阶'}</span>
                </div>
                <div class="codex-meta">形态: ${CARRIER_SHORT_LABELS[item.carrier] ?? item.carrier} · 冷却 ${item.baseCooldown}秒 · 伤害 ${item.baseDamage}</div>
                <div class="codex-actions">
                  ${inTitle ? '' : `<button class="btn-mini-gold" data-comp-equip="${item.id}">⚔️ 立即装备</button>`}
                  <button class="btn-mini-del" data-comp-del="${item.id}">删</button>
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

  // ==================== MODAL 1: AI 悟道创法台 + 宗门藏经阁 ====================

  public async openAiForgeModal(prefillMantra?: string, onClose?: () => void): Promise<void> {
    const isTitleMode = Boolean(onClose) && this.hudWrap.classList.contains('is-title-hidden');
    const closeForge = () => {
      if (onClose) {
        onClose();
      } else {
        this.closeModal(true);
      }
    };
    if (!isTitleMode) {
      this.handlers.onPauseChange(true);
    }
    let selectedElement: ElementType | undefined;
    let activePresetIdx: number | null = null;
    let activeTab: 'forge' | 'codex' = 'forge';
    let showJson = false;
    let lastInputType: 'preset' | 'free' | 'dice' = 'preset';

    analytics.track('ai_forge_open', {
      source: prefillMantra ? 'boss_counter' : 'hud',
      free_left: this.handlers.getFreeForgesLeft(),
    });

    const weakness = this.handlers.getActiveBossWeakness();
    const initialMantra =
      prefillMantra ??
      (weakness
        ? `召唤九霄${ELEMENT_META[weakness].label}系破盾寒潮轰碎大妖护盾`
        : PRESET_MANTRAS[1].mantra);

    const provider = getSpellAiProvider();
    if (!this.lastForgedPreview) {
      const previewOutcome = await forgeSpellSafe({
        mantra: initialMantra,
        realmLevel: this.handlers.getLevel(),
        forcedPrimary: weakness ?? undefined,
        inputType: 'preset',
        skipPity: true,
      });
      if (previewOutcome.ok) {
        this.lastForgedPreview = previewOutcome.spell;
      } else {
        const fallbackOutcome = await forgeSpellSafe({
          mantra: PRESET_MANTRAS[0].mantra,
          realmLevel: this.handlers.getLevel(),
          inputType: 'preset',
          skipPity: true,
        });
        if (fallbackOutcome.ok) {
          this.lastForgedPreview = fallbackOutcome.spell;
        }
      }
    }
    if (!this.lastForgedPreview) {
      this.showToast('⚠️ 悟道台灵气波动，请稍后再试');
      closeForge();
      return;
    }

    const renderModal = () => {
      const sp = this.lastForgedPreview!;
      const pMeta = ELEMENT_META[sp.primary];
      const sMeta = ELEMENT_META[sp.secondary];
      const canFree = this.handlers.getFreeForgesLeft() > 0;
      const forgeAdAllow = platform.canShowAd('ai_forge_spell');
      const pityState = getForgePityState();
      const equippedCustom = this.handlers.getEquippedCustomSpell?.() ?? null;
      const unlockedCoreSlots = this.handlers.getUnlockedCoreSlotKeys?.() ?? ['sword'];
      const soulCorePreview = extractSoulCore(sp);
      const soulCoreLabel = formatSoulCoreLabel(soulCorePreview);
      const savedList = spellCodex.list();
      const spellArtSrc = getSpellArtUrl(sp);
      const carrierLabel = CARRIER_SHORT_LABELS[sp.carrier] ?? sp.carrier;
      const jadeCode = encodeSpellSeed(sp);

      const elementOrbs = SELECTABLE_ELEMENTS.map((el) => {
        const m = ELEMENT_META[el];
        return `<button class="el-orb ${selectedElement === el ? 'picked' : ''}" data-el="${el}" style="--el-color:${m.cssColor}"><span class="orb-gem"></span>${m.icon} ${m.label}</button>`;
      }).join('');

      const presetsHtml = PRESET_MANTRAS.map(
        (p, i) =>
          `<button class="preset-chip ${activePresetIdx === i ? 'active-preset' : ''}" data-preset="${i}" title="${escapeAttr(p.hint)}">${p.label}</button>`
      ).join('');

      const codexHtml =
        savedList.length === 0
          ? `<div class="codex-empty">藏经阁暂无收藏。去「自由创法」炼一招得意神通，点击「装备并收入藏经阁」即可跨局永久保留！</div>`
          : `<div class="codex-grid">${savedList
              .map((item) => {
                const pm = ELEMENT_META[item.primary];
                const art = getSpellArtUrl(item);
                return `
                  <div class="codex-item" style="--card-glow:${pm.cssColor}">
                    <div class="codex-top">
                      <div class="codex-title-wrap">
                        <span class="codex-thumb">${renderBespokeImg(art, pm.icon, 'codex-thumb-img', item.name)}</span>
                        <strong>《${item.name}》</strong>
                      </div>
                      <span class="scroll-rank">${item.rank ?? '天阶'}</span>
                    </div>
                    <div class="codex-meta">形态: ${CARRIER_SHORT_LABELS[item.carrier] ?? item.carrier} · 冷却 ${item.baseCooldown}秒 · 伤害 ${item.baseDamage}</div>
                    <div class="codex-actions">
                      ${isTitleMode ? '' : `<button class="btn-mini-gold" data-codex-equip="${item.id}">⚔️ 立即装备</button>`}
                      <button class="btn-mini-del" data-codex-del="${item.id}">删</button>
                    </div>
                  </div>
                `;
              })
              .join('')}</div>`;

      const stage3Clean = sp.logicSummary?.partnerHint
        ? sp.logicSummary.stage3.replace(` · ${sp.logicSummary.partnerHint}`, '')
        : sp.logicSummary?.stage3 ?? '';
      const partnerClean = sp.logicSummary?.partnerHint
        ? sp.logicSummary.partnerHint.replace(/^推荐因果搭档：/, '')
        : '';

      this.modalWrap.classList.add('active');
      this.modalWrap.classList.remove('is-start-backdrop');
      this.modalWrap.innerHTML = `
        <div class="forge-modal guochao-modal">
          <div class="modal-header">
            <div class="forge-header-left">
              <div class="forge-title-row">
                <span class="forge-crest-medallion">
                  ${renderBespokeImg(ASSET_ICONS.spellAiForge, '☯', 'forge-crest-img', '悟道台徽记')}
                </span>
                <div>
                  <h2>AI 悟道创法台 <span class="provider-pill">${provider.label}</span></h2>
                  <div class="forge-tabs">
                    <button class="tab-btn ${activeTab === 'forge' ? 'active' : ''}" id="tab-forge">🔥 自由创法</button>
                    <button class="tab-btn ${activeTab === 'codex' ? 'active' : ''}" id="tab-codex">📚 宗门藏经阁 (${savedList.length})</button>
                  </div>
                </div>
              </div>
            </div>
            <button class="close-btn" id="forge-close" title="关闭">✕</button>
          </div>

          ${
            activeTab === 'codex'
              ? codexHtml
              : `
          <div class="forge-body">
            <div class="forge-left">
              <div class="forge-label-bar">
                <label class="field-lbl"><span class="lbl-num">壹</span> 输入创法口诀（支持写“黑洞 / 陨石 / 阵塔 / 冰浪 / 剑雨 / 雷暴”）：</label>
                <button type="button" class="forge-dice-btn" id="btn-dice-mantra" title="一键生成高能修仙口诀">🎲 灵感骰子</button>
              </div>
              <textarea id="mantra-input" rows="2">${sp.mantra ?? initialMantra}</textarea>
              <div class="preset-row">${presetsHtml}</div>

              <label class="field-lbl"><span class="lbl-num">贰</span> 注入主五行灵根（克制大妖时点对应弱点灵根！）：</label>
              <div class="orb-row">${elementOrbs}</div>

              <div class="forge-pity-bar">
                <span>🔮 鸿蒙保底炉（累计 ${pityState.totalForges} 炉）</span>
                <span>距天阶 <strong>${pityState.toNextTianJie}</strong> 次 · 距鸿蒙 <strong>${pityState.toNextHongMeng}</strong> 次</span>
              </div>

              <button class="btn-gold forge-go-btn" id="btn-do-forge" ${!canFree && !forgeAdAllow.allowed ? 'disabled' : ''}>
                ${
                  canFree
                    ? `🔥 开炉推演神通（免费剩余 ${this.handlers.getFreeForgesLeft()} 次）`
                    : forgeAdAllow.allowed
                      ? `📺 看广告立即开炉重炼（今日剩余 ${forgeAdAllow.remaining ?? 0}/${forgeAdAllow.dailyCap ?? 5} 次）`
                      : '今日广告开炉次数已达上限（明日重置）'
                }
              </button>
            </div>

            <div class="forge-right">
              <div class="scroll-card mythic-shimmer" style="--card-glow:${pMeta.cssColor}">
                <div class="scroll-crest-gem" aria-hidden="true"></div>
                <div class="scroll-art-header">
                  <div class="scroll-art-emblem">
                    ${renderBespokeImg(spellArtSrc, pMeta.icon, 'scroll-art-img', sp.name)}
                  </div>
                  <div class="scroll-head-meta">
                    <div class="scroll-top">
                      <span class="scroll-rank">${sp.rank ?? '天阶神通'}</span>
                      <span class="scroll-stars">${'★'.repeat(sp.stars ?? 5)}</span>
                    </div>
                    <div class="scroll-title">《${sp.name}》</div>
                    <div class="scroll-tags">
                      <span class="el-chip" style="--chip-c:${pMeta.cssColor}">主·${pMeta.label}</span>
                      <span class="el-chip" style="--chip-c:${sMeta.cssColor}">副·${sMeta.label}</span>
                      <span class="el-chip carrier-chip">${carrierLabel}</span>
                    </div>
                  </div>
                </div>
                ${
                  sp.secretMantraId
                    ? `<div class="secret-mantra-ribbon">✨ 触发隐世真言彩蛋（已收录 ${compendium.getData().discoveredSecretMantras.length}/${SECRET_MANTRA_CATALOG.length} · 图鉴可领 +💎${COMPENDIUM_SECRET_REWARD_STONES} 灵石）</div>`
                    : ''
                }
                ${
                  sp.logicSummary
                    ? `<div class="logic-chain">
                        <div><strong>① 起手：</strong>${sp.logicSummary.stage1}</div>
                        <div><strong>② 演化：</strong>${sp.logicSummary.stage2}</div>
                        <div><strong>③ 因果：</strong>${stage3Clean}</div>
                        ${partnerClean ? `<div class="partner-line"><strong>⛓️ 搭档：</strong>${partnerClean}</div>` : ''}
                      </div>`
                    : `<p class="scroll-verdict">“${sp.verdict ?? ''}”</p>`
                }
                ${
                  showJson
                    ? `<pre class="json-preview">${JSON.stringify(
                        {
                          name: sp.name,
                          primary: sp.primary,
                          secondary: sp.secondary,
                          carrier: sp.carrier,
                          trajectory: sp.trajectory,
                          triggers: sp.triggers,
                          baseDamage: sp.baseDamage,
                          baseCooldown: sp.baseCooldown,
                        },
                        null,
                        2
                      )}</pre>`
                    : `<div class="radar-wrap">${this.buildRadarSvg(
                        sp.radar ?? { power: 80, range: 75, speed: 75, control: 80, crit: 75 },
                        pMeta.cssColor
                      )}</div>`
                }
                <div class="jade-code-strip">
                  <span class="jade-code-label">📜 玉简真言码 <strong id="forge-jade-code">${jadeCode}</strong></span>
                  <button type="button" class="btn-mini-jade" id="btn-copy-jade-code">📋 复制玉简码</button>
                </div>
                <div class="scroll-actions">
                  ${
                    !isTitleMode && equippedCustom
                      ? `
                        <div class="refine-three-box">
                          <div class="refine-three-title">☯ 悟道三向炼化（当前本命：《${equippedCustom.spec.name}》${equippedCustom.level}重）</div>
                          <div class="refine-three-row">
                            <button class="btn-gold" id="btn-equip-spell">🔄 改换本命（保留${equippedCustom.level}重）</button>
                            <button class="btn-gold" id="btn-devour-spell">🔥 吞噬升阶（创世大道）</button>
                          </div>
                          <div class="soul-core-box">
                            <div class="soul-core-hint">💎 炼化魂核灌注：${soulCoreLabel}</div>
                            <div class="soul-core-slots">
                              ${unlockedCoreSlots
                                .map((sk) => {
                                  const meta = CORE_SLOT_META.find((c) => c.key === sk);
                                  return `<button type="button" class="btn-soul-slot" data-infuse-slot="${sk}">注入·${meta?.name ?? sk}</button>`;
                                })
                                .join('')}
                            </div>
                          </div>
                        </div>
                      `
                      : `<button class="btn-gold" id="btn-equip-spell">${isTitleMode ? '📚 收入藏经阁（进战即可装备）' : '⚔️ 装备上场并存入藏经阁'}</button>`
                  }
                  <div class="dual-mini">
                    <button class="btn-outline" id="btn-share-spell">📜 炫耀海报</button>
                    <button class="btn-outline" id="btn-toggle-json">${showJson ? '📊 看雷达图' : '{ } 看参数详情'}</button>
                  </div>
                </div>
              </div>
            </div>
          </div>`
          }
        </div>
      `;

      this.modalWrap.querySelector('#forge-close')?.addEventListener('click', () => closeForge());
      this.modalWrap.querySelector('#tab-forge')?.addEventListener('click', () => {
        activeTab = 'forge';
        renderModal();
      });
      this.modalWrap.querySelector('#tab-codex')?.addEventListener('click', () => {
        activeTab = 'codex';
        renderModal();
      });

      if (activeTab === 'codex') {
        this.modalWrap.querySelectorAll('[data-codex-equip]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-codex-equip')!;
            const found = spellCodex.list().find((s) => s.id === id);
            if (!found) return;
            this.lastForgedPreview = found;
            closeForge();
            if (!isTitleMode) {
              this.handlers.onEquipCustomSpell(found);
              this.showToast(`📚 已从藏经阁取出《${found.name}》上场！`);
            }
          });
        });
        this.modalWrap.querySelectorAll('[data-codex-del]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-codex-del')!;
            spellCodex.removeSpell(id);
            renderModal();
          });
        });
        return;
      }

      const inputEl = this.modalWrap.querySelector('#mantra-input') as HTMLTextAreaElement;
      inputEl?.addEventListener('input', () => {
        lastInputType = 'free';
      });

      this.modalWrap.querySelector('#btn-dice-mantra')?.addEventListener('click', () => {
        const picked = rollRandomInspirationMantra(inputEl.value.trim());
        inputEl.value = picked.mantra;
        activePresetIdx = null;
        lastInputType = 'dice';
        this.modalWrap.querySelectorAll('[data-preset]').forEach((b) => b.classList.remove('active-preset'));
        this.showToast(`🎲 灵感骰子：【${picked.tag}】已填入仙诀！`);
      });

      this.modalWrap.querySelectorAll('[data-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-preset'));
          activePresetIdx = idx;
          lastInputType = 'preset';
          inputEl.value = PRESET_MANTRAS[idx].mantra;
          this.modalWrap.querySelectorAll('[data-preset]').forEach((b) =>
            b.classList.toggle('active-preset', Number(b.getAttribute('data-preset')) === activePresetIdx)
          );
        });
      });

      this.modalWrap.querySelectorAll('[data-el]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const el = btn.getAttribute('data-el') as ElementType;
          selectedElement = selectedElement === el ? undefined : el;
          this.modalWrap.querySelectorAll('[data-el]').forEach((b) =>
            b.classList.toggle('picked', b.getAttribute('data-el') === selectedElement)
          );
        });
      });

      this.modalWrap.querySelector('#btn-toggle-json')?.addEventListener('click', () => {
        showJson = !showJson;
        renderModal();
      });

      this.modalWrap.querySelector('#btn-do-forge')?.addEventListener('click', async () => {
        const text = inputEl.value.trim() || initialMantra;
        // Pre-validate UGC safety BEFORE consuming free forge or rewarded ad!
        const preCheck = sanitizeMantraInput(text);
        if (!preCheck.ok) {
          this.showToast(`⚠️ ${preCheck.friendlyMessage ?? '天道禁忌，此诀不可言说，请换一句仙诀'}`);
          return;
        }
        if (this.handlers.getFreeForgesLeft() > 0) {
          this.handlers.onConsumeFreeForge();
        } else {
          const allow = platform.canShowAd('ai_forge_spell');
          if (!allow.allowed) {
            this.showToast('今日广告开炉次数已达上限，请明日再来！');
            return;
          }
          const ok = await platform.showRewardedAd('ai_forge_spell', '悟道台免费开炉推演一次绝世神通');
          if (!ok) return;
          progression.syncDailyAdProgress();
        }
        const outcome = await forgeSpellSafe({
          mantra: preCheck.cleaned,
          realmLevel: this.handlers.getLevel(),
          forcedPrimary: selectedElement,
          inputType: lastInputType,
        });
        if (!outcome.ok) {
          this.showToast(`⚠️ ${outcome.friendlyMessage}`);
          return;
        }
        this.lastForgedPreview = outcome.spell;
        const secretId = outcome.secretMantraId ?? outcome.spell.secretMantraId;
        feelTelemetry.recordAiForge(lastInputType === 'free', Boolean(secretId));
        let secretMsg = '';
        if (secretId) {
          const isNewSecret = compendium.recordSecretMantra(secretId);
          feelTelemetry.recordSecretMantraFound(secretId);
          secretMsg = isNewSecret ? ` · ✨ 发现隐世真言彩蛋（图鉴可领+💎${COMPENDIUM_SECRET_REWARD_STONES}）！` : ' · ✨ 隐世真言共鸣！';
        }
        sfx.playBreakthrough();
        platform.vibrate('medium');
        renderModal();
        const pityMsg =
          outcome.pityTriggered === 'hongmeng'
            ? ' · 🎉 触发50次鸿蒙大保底！'
            : outcome.pityTriggered === 'tianjie'
              ? ' · ✨ 触发10次天阶保底！'
              : '';
        this.showToast(`✨ 推演成功！炼出【${outcome.spell.rank}】《${outcome.spell.name}》${secretMsg}${pityMsg}`);
      });

      this.modalWrap.querySelector('#btn-equip-spell')?.addEventListener('click', () => {
        const current = this.lastForgedPreview!;
        spellCodex.saveSpell(current);
        analytics.track('ai_forge_equip', {
          spell_id: current.id,
          spell_rank: current.rank ?? '天阶神通',
          action: !isTitleMode && equippedCustom ? 'replace' : 'equip',
        });
        closeForge();
        if (isTitleMode) {
          this.showToast(`📚 已将《${current.name}》收入藏经阁，进战即可挥剑施展！`);
          return;
        }
        this.handlers.onEquipCustomSpell(current, true);
        this.showToast(
          equippedCustom
            ? `🔄 已改换本命《${current.name}》并完整保留 ${equippedCustom.level} 重修为！`
            : `⚔️ 已装备《${current.name}》并收入藏经阁！`
        );
      });

      this.modalWrap.querySelector('#btn-devour-spell')?.addEventListener('click', () => {
        const current = this.lastForgedPreview!;
        const upgraded = this.handlers.onDevourCustomSpell?.(current) ?? null;
        if (!upgraded) return;
        spellCodex.saveSpell(upgraded);
        this.lastForgedPreview = upgraded;
        analytics.track('ai_forge_equip', {
          spell_id: upgraded.id,
          spell_rank: upgraded.rank ?? '创世大道',
          action: 'devour',
        });
        sfx.playBreakthrough();
        platform.vibrate('heavy');
        closeForge();
        this.showToast(`🔥 吞噬升阶成功！《${upgraded.name}》晋升【${upgraded.rank}】！`);
      });

      this.modalWrap.querySelectorAll('[data-infuse-slot]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const slotKey = btn.getAttribute('data-infuse-slot') as CoreSlotKey;
          const current = this.lastForgedPreview!;
          const infused = this.handlers.onInfuseSoulCore?.(slotKey, current) ?? null;
          if (!infused) return;
          analytics.track('ai_forge_equip', {
            spell_id: current.id,
            spell_rank: current.rank ?? '天阶神通',
            action: 'soul_core',
          });
          sfx.playBreakthrough();
          platform.vibrate('medium');
          closeForge();
          const meta = CORE_SLOT_META.find((c) => c.key === slotKey);
          this.showToast(`💎 已将《${current.name}》炼化为魂核灌注至【${meta?.name ?? slotKey}】！`);
        });
      });

      this.modalWrap.querySelector('#btn-copy-jade-code')?.addEventListener('click', async () => {
        const current = this.lastForgedPreview!;
        const code = encodeSpellSeed(current);
        const shareText = `《万法归宗》传道玉简【${current.rank ?? '天阶神通'}】《${current.name}》真言码：${code}（打开宗门藏经阁粘贴即可免费偷学试玩！）`;
        try {
          if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(shareText);
          } else {
            await platform.shareSpellScroll({
              spellName: current.name,
              rank: current.rank ?? '天阶神通',
              verdict: shareText,
              realm: this.lastHud?.realmName ?? '炼气一层',
              kills: this.lastHud?.kills ?? 0,
              shareSpellCode: code,
            });
          }
        } catch {
          // ignore clipboard denial in headless contexts
        }
        this.showToast(`📋 已复制 12 位玉简码 ${code}！发给道友即可免费偷学！`);
      });

      this.modalWrap.querySelector('#btn-share-spell')?.addEventListener('click', () => {
        const current = this.lastForgedPreview!;
        this.openSharePosterModal({
          spell: current,
          kills: this.lastHud?.kills ?? 0,
          wave: this.lastHud?.wave ?? 1,
          realmName: this.lastHud?.realmName ?? '炼气一层',
          maxCausalCombo: Math.max(this.lastHud?.causalCombo ?? 0, sectMeta.getProfile().bestCausalCombo),
          bossKills: this.lastHud?.bossKillsThisRun ?? sectMeta.getProfile().totalBossKills,
          onBack: () => renderModal(),
        });
      });
    };

    renderModal();
  }

  private buildRadarSvg(radar: NonNullable<SpellSpec['radar']>, accent: string): string {
    const cx = 80;
    const cy = 62;
    const rMax = 40;
    const labels = [
      { text: '威力', val: radar.power },
      { text: '范围', val: radar.range },
      { text: '攻速', val: radar.speed },
      { text: '控场', val: radar.control },
      { text: '暴击', val: radar.crit },
    ];
    const ptAt = (idx: number, ratio: number) => {
      const ang = -Math.PI / 2 + (idx / 5) * Math.PI * 2;
      return [cx + Math.cos(ang) * rMax * ratio, cy + Math.sin(ang) * rMax * ratio];
    };
    const gridPoly = (ratio: number) =>
      labels.map((_, i) => ptAt(i, ratio).map((n) => n.toFixed(1)).join(',')).join(' ');
    const dataCoords = labels.map((l, i) => ptAt(i, Math.max(0.18, Math.min(1, l.val / 100))));
    const dataPoly = dataCoords.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ');

    const spokes = labels
      .map((_, i) => {
        const [x2, y2] = ptAt(i, 1);
        return `<line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="rgba(232,194,107,0.22)" stroke-width="0.9"/>`;
      })
      .join('');

    const dots = dataCoords
      .map(
        ([dx, dy]) =>
          `<circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="2.6" fill="#fff4c4" stroke="${accent}" stroke-width="1.2"/>`
      )
      .join('');

    const labelTags = labels
      .map((l, i) => {
        const [lx, ly] = ptAt(i, 1.32);
        return `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" fill="#e9dcb8" font-size="10" font-weight="700" text-anchor="middle" dominant-baseline="middle">${l.text}</text>`;
      })
      .join('');

    return `
      <svg viewBox="0 0 160 124" class="radar-svg">
        <defs>
          <radialGradient id="radarFillGrad" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stop-color="#fff4c4" stop-opacity="0.52"/>
            <stop offset="100%" stop-color="${accent}" stop-opacity="0.34"/>
          </radialGradient>
        </defs>
        <polygon points="${gridPoly(1)}" fill="rgba(232,194,107,0.06)" stroke="rgba(232,194,107,0.38)" stroke-width="1.1"/>
        <polygon points="${gridPoly(0.66)}" fill="none" stroke="rgba(232,194,107,0.2)" stroke-width="0.9"/>
        <polygon points="${gridPoly(0.33)}" fill="none" stroke="rgba(232,194,107,0.12)" stroke-width="0.8"/>
        ${spokes}
        <polygon points="${dataPoly}" fill="url(#radarFillGrad)" stroke="${accent}" stroke-width="2" stroke-linejoin="round"/>
        ${dots}
        ${labelTags}
      </svg>
    `;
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
      const takeAllRem = this.getRunAdRemaining('take_all_upgrades') ?? 2;
      const canTakeAllAd = this.canUseRunAd('take_all_upgrades');

      const cardsHtml = currentChoices
        .map((c, i) => {
          const art = getUpgradeArtUrl(c);
          const elMeta = ELEMENT_META[c.element];
          const arch = ARCHETYPE_LABELS[c.archetype] ?? ARCHETYPE_LABELS.universal;
          const isUnseal = Boolean(c.unlocksSlot);
          const isCursed = Boolean(c.isCursed);
          const rarityLabel = isCursed
            ? '⚠️ 禁忌誓约'
            : isUnseal
            ? '🔓 习得新神通'
            : c.rarity === 'mythic'
            ? '鸿蒙秘传'
            : c.rarity === 'epic'
            ? '天阶灵诀'
            : '玄阶妙法';
          const deltaText = c.previewDelta?.(buildState) ?? '';
          const isBreakthrough = deltaText.includes('★质变') || isUnseal;
          const extraCardCls = isCursed
            ? 'is-cursed-card'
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
            <div class="up-top-row">
              <span class="up-arch-pill">${arch.icon} ${arch.label}</span>
              <span class="up-rarity-pill ${isCursed ? 'is-cursed-pill' : isUnseal ? 'is-unseal-pill' : ''}">${rarityLabel}</span>
            </div>
            <div class="up-icon-medallion">
              ${renderBespokeImg(art, c.icon, 'up-art-img', c.title)}
            </div>
            <div class="up-title">${c.title}</div>
            <div class="up-tag-row">
              <span class="up-tag-inline">${c.tag}</span>
              ${roleChip ? `<span class="role-tag-chip" style="--rc:${roleChip.color}">${roleChip.icon}${roleChip.label}</span>` : ''}
            </div>
            ${
              deltaText
                ? `<div class="up-delta ${isBreakthrough ? 'is-breakthrough' : ''}">${deltaText}</div>`
                : ''
            }
            <div class="up-desc">${c.description}</div>
            ${
              isCursed && c.tradeoffText
                ? `<div class="up-tradeoff"><strong>⚠️ 禁忌代价：</strong>${c.tradeoffText}</div>`
                : ''
            }
            ${
              c.synergyHint
                ? `<div class="up-synergy"><strong>⛓️ 联动：</strong>${c.synergyHint}</div>`
                : ''
            }
          </button>`;
        })
        .join('');

      this.modalWrap.classList.add('active');
      this.modalWrap.classList.remove('is-start-backdrop');
      this.modalWrap.innerHTML = `
        <div class="levelup-modal guochao-modal ${jackpot?.triggered ? 'mythic-shimmer' : ''}">
          <div class="levelup-kicker">✦ 灵脉贯通 · 构筑取舍 ✦</div>
          <h2>⚡ 境界突破：【${realmName}】</h2>
          ${
            jackpot?.triggered
              ? `<div class="jackpot-ribbon"><strong>🌟 ${jackpot.label}</strong><span>${jackpot.desc}</span></div>`
              : ''
          }
          <p class="modal-sub">${
            hasCursedOffer
              ? '本轮现身【禁忌誓约】双刃剑！须亲手权衡取舍，不可「我全都要」！'
              : '择一仙法破封解禁或点亮流派质变，或「换一批 / 我全都要」！'
          }</p>
          <div class="upgrade-grid">${cardsHtml}</div>
          <div class="levelup-actions ${hasCursedOffer ? 'is-cursed-footer' : ''}">
            <button class="btn-outline reroll-btn" id="btn-reroll-upgrades" ${freeRerolls <= 0 && !canTakeAllAd ? 'disabled' : ''}>
              ${
                freeRerolls > 0
                  ? `🎲 换一批（免费×${freeRerolls}）`
                  : canTakeAllAd
                    ? `📺 看广告换一批（本局剩 ${takeAllRem} 次）`
                    : '本局观礼换批次数已达上限'
              }
            </button>
            ${
              hasCursedOffer
                ? `<div class="cursed-lock-note">⚖️ 含禁忌誓约：须亲自做出流派取舍（已禁用我全都要）</div>`
                : `<button class="btn-gold ${canTakeAllAd ? 'pulse-btn' : ''} take-all-btn" id="btn-take-all" ${!canTakeAllAd ? 'disabled' : ''}>${
                    canTakeAllAd
                      ? `📺 看广告【我全都要！】（3 项全收 · 本局剩 ${takeAllRem} 次）`
                      : '本局「我全都要」次数已用完（请择一突破）'
                  }</button>`
            }
          </div>
        </div>
      `;

      this.modalWrap.querySelectorAll('[data-choice]').forEach((el) => {
        el.addEventListener('click', () => {
          const idx = Number(el.getAttribute('data-choice'));
          const chosen = currentChoices[idx];
          this.closeModal(true);
          this.handlers.onApplyUpgrade(chosen);
          this.showToast(`✨ 已领悟「${chosen.title}」！`);
        });
      });

      this.modalWrap.querySelector('#btn-reroll-upgrades')?.addEventListener('click', async () => {
        const hasFree = this.handlers.getFreeRerollsLeft() > 0;
        if (!hasFree) {
          if (!this.canUseRunAd('take_all_upgrades')) {
            this.showToast('本局观礼换批次数已达上限，请直接择一突破！');
            return;
          }
          const ok = await platform.showRewardedAd('take_all_upgrades', '换一批境界突破神通');
          if (!ok) return;
          this.recordRunAdUse('take_all_upgrades');
          progression.syncDailyAdProgress();
        }
        const excludeIds = currentChoices.map((c) => c.id);
        const fresh = this.handlers.onRerollUpgrades(excludeIds, hasFree);
        if (fresh.length > 0) {
          currentChoices = fresh;
          buildState = this.handlers.getUpgradeBuildState();
          platform.vibrate('light');
          renderLevelUp();
          this.showToast('🎲 已推演一批全新境界神通！');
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
        currentChoices.forEach((c) => this.handlers.onApplyUpgrade(c));
        this.showToast('🔥 全部 3 项神通收入囊中！战力暴涨！');
      });
    };

    renderLevelUp();
  }

  // ==================== MODAL 2B: ☯ 大道分歧 · 三重互斥二选一 / 三选一 ====================

  public openBranchEvolutionModal(
    slotKey: CoreSlotKey,
    branches: SkillBranchSpec[]
  ): void {
    const slotMeta = CORE_SLOT_META.find((m) => m.key === slotKey) ?? CORE_SLOT_META[0];
    const isTriple = branches.length >= 3;
    const choiceLabel = isTriple ? '互斥进化三选一' : '互斥进化二选一';
    const sideLabel = (side: 'A' | 'B' | 'C') =>
      side === 'C' ? '大道分歧 · 丙' : side === 'B' ? '大道分歧 · 乙' : '大道分歧 · 甲';

    this.modalWrap.classList.add('active');
    this.modalWrap.classList.remove('is-start-backdrop');
    this.modalWrap.innerHTML = `
      <div class="branch-modal guochao-modal ${isTriple ? 'is-wide-3' : ''}" id="branch-evolution-modal">
        <div class="branch-header">
          <span class="branch-spell-medallion">
            ${renderBespokeImg(slotMeta.icon, slotMeta.fallback, 'branch-spell-img', slotMeta.name)}
          </span>
          <div>
            <div class="levelup-kicker">✦ 神通三重突破 · 大道分歧 ✦</div>
            <h2>☯ 【${slotMeta.name}】${choiceLabel}</h2>
          </div>
        </div>
        <div class="branch-lock-warning">
          ⚠️ 不可逆互斥抉择：一旦择定本局永久锁定流派形态，绝无「我全都要」！
        </div>
        <div class="branch-grid ${isTriple ? 'cols-3' : ''}">
          ${branches
            .map(
              (b) => `
              <button class="branch-card mythic-shimmer ${b.side === 'C' ? 'is-side-c' : ''}" data-branch-id="${b.id}" style="--bc:${b.accent}">
                <div class="branch-card-top">
                  <span class="branch-side-pill ${b.side === 'C' ? 'is-side-c' : ''}">${sideLabel(b.side)}</span>
                  <span class="branch-sub-pill">${b.subtitle}</span>
                </div>
                <div class="branch-icon-big">${b.icon}</div>
                <div class="branch-title">${b.name}</div>
                <div class="branch-summary">${b.summary}</div>
                <div class="branch-pros"><strong>✦ 强化收益：</strong>${b.pros}</div>
                <div class="branch-cons"><strong>⚠ 路线代价：</strong>${b.cons}</div>
                <span class="branch-pick-cta">⚔️ 择定【${b.name}】</span>
              </button>
            `
            )
            .join('')}
        </div>
      </div>
    `;

    this.modalWrap.querySelectorAll('[data-branch-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const branchId = btn.getAttribute('data-branch-id') as SkillBranchId;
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
              (opt) => `
              <button class="branch-card mythic-shimmer ${opt.isMystery ? 'is-side-c' : ''}" data-fork-id="${opt.id}" style="--bc:${opt.accent}">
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

    const spell = await getSpellAiProvider().forgeSpell({
      mantra: `九霄${wMeta.label}龙破盾寒潮分裂暴击`,
      realmLevel: this.handlers.getLevel() + 2,
      forcedPrimary: weakness,
      forcedCarrier: 'frost_wave',
      inputType: 'preset',
      skipPity: true,
    });
    this.lastForgedPreview = spell;
    spellCodex.saveSpell(spell);
    this.handlers.onEquipCustomSpell(spell, true);
    this.showToast(`${wMeta.icon} 临阵顿悟《${spell.name}》，直破大妖护盾！`);
  }

  // ==================== MODAL 3: 🏯 宗门道场（局外常驻灵石养成） ====================

  public openSectHallModal(onClose?: () => void): void {
    const renderSect = () => {
      const profile = sectMeta.getProfile();
      const cardsHtml = SECT_TALENTS.map((t) => {
        const lv = profile.talents[t.id] ?? 0;
        const isMax = lv >= t.maxLevel;
        const cost = sectMeta.getTalentCost(t.id);
        const canAfford = cost !== null && profile.spiritStones >= cost;
        const pips = Array.from({ length: t.maxLevel }, (_, idx) =>
          `<i class="sect-pip ${idx < lv ? 'lit' : ''}"></i>`
        ).join('');
        return `
          <div class="sect-card ${isMax ? 'is-max' : ''}" style="--st-accent:${t.accent}">
            <div class="sect-card-top">
              <span class="sect-card-name">${t.icon} ${t.name}</span>
              <span class="sect-lv-pill">${lv}/${t.maxLevel} 重</span>
            </div>
            <div class="sect-pips">${pips}</div>
            <div class="sect-cur-bonus">当前：<strong>${lv > 0 ? t.formatBonus(lv) : '未激活'}</strong></div>
            <div class="sect-next-bonus">${isMax ? '✨ 心法已臻大圆满' : `下级：${t.formatNextBonus(lv)}`}</div>
            <button class="sect-upgrade-btn ${canAfford ? 'can-buy' : ''}" data-sect-upgrade="${t.id}" ${isMax || !canAfford ? 'disabled' : ''}>
              ${isMax ? '✨ 已满级' : `💎 ${cost} 灵石突破`}
            </button>
          </div>
        `;
      }).join('');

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
                <h2>🏯 宗门道场 <span class="sect-stones-pill" id="sect-stones-val">💎 灵石 ${profile.spiritStones}</span></h2>
                <div class="sect-summary-bar">
                  <span>🏔️ 最高波次 <strong>第 ${profile.bestWave} 波</strong></span>
                  <span>⚔️ 最高斩妖 <strong>${profile.bestKills}</strong></span>
                  <span>👹 斩杀大妖 <strong>${profile.totalBossKills}</strong></span>
                  <span>⛓️ 最高因果 <strong>×${profile.bestCausalCombo}</strong></span>
                </div>
              </div>
            </div>
            <button class="close-btn" id="sect-close" title="关闭">✕</button>
          </div>
          <div class="sect-grid">${cardsHtml}</div>
          <div class="sect-foot-note">所有宗门心法跨局永久生效；局内突破同样立即增幅！</div>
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
          <button class="btn-gold" id="btn-download-poster">💾 保存海报 PNG</button>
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
        this.showToast('💾 战绩海报 PNG 已导出保存！');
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
      ctx.fillText('《万法归宗》· 3D修仙割草创法玉简', 34, 52);

      ctx.fillStyle = '#8bf7ea';
      ctx.font = '700 12px "Microsoft YaHei", sans-serif';
      ctx.fillText('288格五行灵脉场 · AI自由悟道创法', W - 242, 50);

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
            { k: '⛓️ 搭档：', v: '点右下 AI 悟道台，输入任意口诀 3 秒锻造绝世神通！' },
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
      ctx.fillText('🔥 敢来破我的记录吗？输入口诀 3 秒自创专属神通，横扫千妖！', 50, H - 35);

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
            <div><small>本局斩妖</small><strong>${info.kills}</strong></div>
            <div><small>斩杀大妖</small><strong>${info.bossKills} 尊</strong></div>
            <div><small>最高因果</small><strong>×${info.maxCausalCombo}</strong></div>
            <div><small>斩获灵石</small><strong class="stone-val">+💎 ${shownStones}</strong></div>
          `;

      this.modalWrap.classList.add('active');
      this.modalWrap.classList.remove('is-start-backdrop');
      this.modalWrap.innerHTML = `
        <div class="victory-modal guochao-modal mythic-shimmer" id="victory-modal">
          <div class="victory-stars-row">${starsHtml}</div>
          <div class="levelup-kicker">✦ 镇山圆满 · 大道功成 ✦</div>
          <h2>${titleLine}</h2>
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
                  : `<div class="tower-max-cleared-badge">🏆 通天剑塔五十层大圆满</div>`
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
            <button class="btn-outline" id="btn-victory-poster">📜 炫耀海报</button>
            <button class="btn-outline" id="btn-victory-sect">🏯 宗门养成</button>
            <button class="btn-outline" id="btn-victory-home">🏠 返回主界面</button>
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

      this.modalWrap.classList.add('active');
      this.modalWrap.classList.remove('is-start-backdrop');
      this.modalWrap.innerHTML = `
        <div class="compact-modal gameover-modal guochao-modal">
          <div class="gameover-emblem">
            ${renderBespokeImg(ASSET_ICONS.towerPagoda, '⛩️', 'gameover-emblem-img', '护山灵塔')}
          </div>
          <h2>护山大阵险些失守！</h2>
          <p class="modal-sub">境界 <strong>${realmName}</strong> · 宗门余额 <strong>💎 ${totalStones}</strong></p>
          <div class="settlement-kpis">
            <div><small>闯至波次</small><strong>第 ${wave} 波</strong></div>
            <div><small>本局斩妖</small><strong>${kills}</strong></div>
            <div><small>最高因果</small><strong>×${safeCombo}</strong></div>
            <div><small>获得灵石</small><strong class="stone-val">+💎 ${doubled ? safeEarned * 2 : safeEarned}</strong></div>
          </div>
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
          <button class="btn-gold ${canReviveAd ? 'pulse-btn' : ''}" id="btn-revive" style="margin-top:6px" ${!canReviveAd ? 'disabled' : ''}>${
            canReviveAd
              ? '📺 天劫护山复活（全屏雷清场 + 满血 · 本局限1次）'
              : '本局天劫复活次数已用完（请强力复仇再战）'
          }</button>
          ${milestoneHtml ? `<div class="settlement-ms-wrap">${milestoneHtml}</div>` : ''}
          <div class="gameover-dual-row">
            <button class="btn-outline" id="btn-gameover-sect">🏯 宗门心法养成</button>
            <button class="btn-outline" id="btn-gameover-poster">📜 炫耀战绩海报</button>
          </div>
          <div class="gameover-dual-row">
            <button class="btn-outline" id="btn-reopen">⚔️ 立刻复仇再战</button>
            <button class="btn-outline" id="btn-gameover-home">🏠 返回主界面</button>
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
      n === undefined ? '--' : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`;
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

    this.modalWrap.classList.add('active');
    this.modalWrap.classList.remove('is-start-backdrop');
    this.modalWrap.innerHTML = `
      <div class="compact-modal guochao-modal">
        <div class="modal-header">
          <h3>📊 性能画质与运营面板</h3>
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
        <div class="tel-kpis">
          <div><small>今日 / 累计</small><strong>${t.dailyTotalAds} / ${t.totalAdsWatched} 次</strong></div>
          <div><small>修仙千展价</small><strong>¥${t.assumedEcpmCny}</strong></div>
          <div><small>单人价值</small><strong>¥${t.estimatedRevenueCny.toFixed(2)}</strong></div>
        </div>
        <div class="tel-list">${rows}</div>
        <div class="tel-tip">按人均日观礼 ${t.totalAdsWatched || 8} 次、千展价 ¥${t.assumedEcpmCny} 估算：一万日活预计日流水 ≈ <strong>¥${est10k.toLocaleString()}/天</strong></div>
        <div class="gameover-dual-row">
          <button class="btn-gold" id="btn-open-feel-diag">🩺 十八项爽点诊断</button>
          <button class="btn-gold" id="btn-open-bi-viewer">📈 查看天机录埋点流</button>
        </div>
        <button class="btn-outline" id="tel-reset" style="margin-top:6px">清空统计</button>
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
            <h3>${AD_PLACEMENT_LABELS[placement]}</h3>
            <div class="ad-reward-pill">看完即得：<strong>${rewardLabel}</strong></div>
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
