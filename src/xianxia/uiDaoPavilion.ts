import { analytics } from '../platform/analytics';
import { platform } from '../platform/minigame';
import { sfx } from './audio';
import { ELEMENT_META } from './content/elements';
import { extractSoulCore, formatSoulCoreLabel } from './ai/spellProvider';
import { getForgePityState } from './ai/ugcGuard';
import { spellCodex } from './core/codex';
import { COMPENDIUM_SECRET_REWARD_STONES, compendium } from './core/compendium';
import { feelTelemetry } from './core/feelTelemetry';
import { decodeSpellSeed, encodeSpellSeed } from './core/seedCodec';
import { CoreSlotKey, ElementType, SoulCoreInfusion, SpellCarrier, SpellSpec } from './core/types';
import { computeSpellPreviewProfile } from './dao/daoBalance';
import { buildDaoSpellByRecipeId, compileDaoAssembly, daoClueStore } from './dao/daoEngine';
import {
  DAO_ELEMENT_SEALS,
  DAO_FORM_SEALS,
  DAO_INTENT_SEALS,
  DAO_RECIPES,
  DaoFormSealId,
  DaoIntentSealId,
  evaluateDaoResonance,
  getDaoFormSeal,
  getDaoIntentSeal,
} from './dao/daoRecipes';

export interface DaoPavilionDeps {
  modalWrap: HTMLElement;
  getFreeForgesLeft: () => number;
  getLevel: () => number;
  getActiveBossWeakness: () => ElementType | null;
  getEquippedCustomSpell: () => { spec: SpellSpec; level: number } | null;
  getUnlockedCoreSlotKeys: () => CoreSlotKey[];
  isTitleScreenOpen: () => boolean;
  onPauseChange: (paused: boolean) => void;
  onConsumeFreeForge: () => void;
  onEquipCustomSpell: (spell: SpellSpec, preserveLevel?: boolean) => void;
  onDevourCustomSpell: (material: SpellSpec) => SpellSpec | null;
  onInfuseSoulCore: (slotKey: CoreSlotKey, material: SpellSpec) => SoulCoreInfusion | null;
  onSyncDailyAd: () => void;
  onShowToast: (msg: string) => void;
  onCloseCleanup: () => void;
  getSpellArtUrl: (spell: Pick<SpellSpec, 'carrier' | 'primary'>) => string;
  renderBespokeImg: (src: string, fallback: string, cls: string, alt: string) => string;
  crestIconUrl: string;
}

const CORE_SLOT_LABELS: Record<CoreSlotKey, string> = {
  sword: '青云剑诀',
  ice: '沧溟冰龙',
  lightning: '九霄雷链',
  vortex: '八卦火域',
};

const CARRIER_SHORT: Record<SpellCarrier, string> = {
  sword_fan: '飞剑扇阵',
  sword_rain: '天剑雨',
  ice_dragon: '游龙相',
  sword_domain: '剑域阵',
  black_hole: '浑天归墟',
  meteor_slam: '翻天镇印',
  frost_wave: '寒潮浪',
  chain_nova: '紫霄雷柱',
  flame_vortex: '青铜丹炉',
  deploy_turret: '奇门灵塔',
};

function escHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtCompactDmg(n: number): string {
  if (n >= 100000000) return `${(n / 100000000).toFixed(1)}亿`;
  if (n >= 10000) return `${(n / 10000).toFixed(1)}万`;
  return String(Math.round(n));
}

function copyJadeToClipboard(code: string, spell: SpellSpec): void {
  const shareText = `《万法归宗》传道玉简【${spell.rank ?? '天阶神通'}】《${spell.name}》传道码：${code}（打开「万法参悟台 → 藏经阁」粘贴即可一键参悟！）`;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(code);
    } else {
      void platform.shareSpellScroll({
        spellName: spell.name,
        rank: spell.rank ?? '天阶神通',
        verdict: shareText,
        realm: '炼气一层',
        kills: 0,
        shareSpellCode: code,
      });
    }
  } catch {
    // ignore clipboard denial in sandboxed contexts
  }
}

/**
 * Modular 3-Tab 「☯ 万法参悟台」 UI Controller (extracted from ui.ts to keep architecture clean!).
 * Tab 1: 参悟盘 (3-Slot Seal Assembly + Live Hot/Cold Resonance Compass + BD Scroll Preview)
 * Tab 2: 秘卷残页 (Scroll Clue Notebook — starter clues, battle drops, undiscovered source hints)
 * Tab 3: 宗门藏经阁 (Saved Spells + Jade Code BD Import/Export)
 */
export class DaoPavilionUI {
  private readonly deps: DaoPavilionDeps;
  private selectedForm: DaoFormSealId = 'sword_domain';
  private selectedElement: ElementType = 'metal';
  private selectedIntent: DaoIntentSealId = 'domain_echo';
  private activeTab: 'assembly' | 'clues' | 'codex' = 'assembly';
  private forgedSpell: SpellSpec | null = null;
  private forgedIsCommitted = false;

  constructor(deps: DaoPavilionDeps) {
    this.deps = deps;
  }

  public open(initialTab?: 'assembly' | 'clues' | 'codex', onClose?: () => void): void {
    const isTitleMode = this.deps.isTitleScreenOpen();
    if (!isTitleMode) {
      this.deps.onPauseChange(true);
    }
    this.activeTab = initialTab ?? 'assembly';
    this.forgedIsCommitted = false;

    const weakness = this.deps.getActiveBossWeakness();
    if (weakness) {
      this.selectedElement = weakness;
    }

    analytics.track('ai_forge_open', {
      source: isTitleMode ? 'lobby' : weakness ? 'boss_counter' : 'hud',
      free_left: this.deps.getFreeForgesLeft(),
    });

    const closePavilion = () => {
      this.deps.modalWrap.classList.remove('active');
      this.deps.modalWrap.innerHTML = '';
      this.deps.onCloseCleanup();
      // UI-08: When returning to a parent settlement modal (onClose provided), keep engine paused!
      if (!isTitleMode && !onClose) {
        this.deps.onPauseChange(false);
      }
      onClose?.();
    };

    const refreshPreview = () => {
      const res = compileDaoAssembly({
        form: this.selectedForm,
        element: this.selectedElement,
        intent: this.selectedIntent,
        previewOnly: true,
      });
      this.forgedSpell = res.spell;
      this.forgedIsCommitted = false;
    };

    refreshPreview();

    const render = () => {
      const sp = this.forgedSpell!;
      const pMeta = ELEMENT_META[sp.primary];
      const sMeta = ELEMENT_META[sp.secondary];
      const profile = computeSpellPreviewProfile(sp);
      const canFree = this.deps.getFreeForgesLeft() > 0;
      const forgeAdAllow = platform.canShowAd('ai_forge_spell');
      const pityState = getForgePityState();
      const equippedCustom = this.deps.getEquippedCustomSpell();
      const unlockedCoreSlots = this.deps.getUnlockedCoreSlotKeys();
      const soulCoreLabel = formatSoulCoreLabel(extractSoulCore(sp));
      const savedList = spellCodex.list();
      const spellArtSrc = this.deps.getSpellArtUrl(sp);
      const jadeCode = encodeSpellSeed(sp);
      const ownedClues = daoClueStore.getOwnedClueIds();
      const unlockedRecipes = daoClueStore.getUnlockedRecipeIds();
      const clueProgress = daoClueStore.getProgress();
      const resonance = evaluateDaoResonance(
        this.selectedForm,
        this.selectedElement,
        this.selectedIntent,
        unlockedRecipes
      );
      const activeWeakness = this.deps.getActiveBossWeakness();

      const bodyHtml =
        this.activeTab === 'clues'
          ? this.renderCluesTab(ownedClues, unlockedRecipes, isTitleMode)
          : this.activeTab === 'codex'
            ? this.renderCodexTab(savedList, isTitleMode)
            : this.renderAssemblyTab({
                sp,
                pMeta,
                sMeta,
                profile,
                canFree,
                forgeAdAllow,
                pityState,
                equippedCustom,
                unlockedCoreSlots,
                soulCoreLabel,
                spellArtSrc,
                jadeCode,
                resonance,
                activeWeakness,
                isTitleMode,
              });

      this.deps.modalWrap.classList.add('active');
      this.deps.modalWrap.classList.remove('is-start-backdrop');
      this.deps.modalWrap.innerHTML = `
        <div class="forge-modal dao-pavilion-modal guochao-modal">
          <div class="modal-header">
            <div class="forge-header-left">
              <div class="forge-title-row">
                <span class="forge-crest-medallion">
                  ${this.deps.renderBespokeImg(this.deps.crestIconUrl, '☯', 'forge-crest-img', '万法参悟台')}
                </span>
                <div>
                  <h2>☯ 万法参悟台 <span class="provider-pill">残卷寻道 · 预设流派演化</span></h2>
                  <div class="forge-tabs">
                    <button class="tab-btn ${this.activeTab === 'assembly' ? 'active' : ''}" data-dao-tab="assembly">☯ 三槽参悟盘</button>
                    <button class="tab-btn ${this.activeTab === 'clues' ? 'active' : ''}" data-dao-tab="clues">📜 秘卷残页 (${clueProgress.unlockedRecipes}/${clueProgress.totalRecipes})</button>
                    <button class="tab-btn ${this.activeTab === 'codex' ? 'active' : ''}" data-dao-tab="codex">📚 宗门藏经阁 (${savedList.length})</button>
                  </div>
                </div>
              </div>
            </div>
            <button class="close-btn" id="dao-pavilion-close" title="关闭">✕</button>
          </div>
          ${bodyHtml}
        </div>
      `;

      // Bind header controls
      this.deps.modalWrap.querySelector('#dao-pavilion-close')?.addEventListener('click', closePavilion);
      this.deps.modalWrap.querySelectorAll('[data-dao-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const next = btn.getAttribute('data-dao-tab') as 'assembly' | 'clues' | 'codex';
          if (next) {
            this.activeTab = next;
            render();
          }
        });
      });

      if (this.activeTab === 'assembly') {
        this.bindAssemblyEvents(render, refreshPreview, closePavilion, isTitleMode);
      } else if (this.activeTab === 'clues') {
        this.bindCluesEvents(render, refreshPreview, closePavilion, isTitleMode);
      } else {
        this.bindCodexEvents(render, closePavilion, isTitleMode);
      }
    };

    render();
  }

  private renderAssemblyTab(ctx: {
    sp: SpellSpec;
    pMeta: (typeof ELEMENT_META)[ElementType];
    sMeta: (typeof ELEMENT_META)[ElementType];
    profile: ReturnType<typeof computeSpellPreviewProfile>;
    canFree: boolean;
    forgeAdAllow: { allowed: boolean; remaining?: number | null; dailyCap?: number | null };
    pityState: ReturnType<typeof getForgePityState>;
    equippedCustom: { spec: SpellSpec; level: number } | null;
    unlockedCoreSlots: CoreSlotKey[];
    soulCoreLabel: string;
    spellArtSrc: string;
    jadeCode: string;
    resonance: ReturnType<typeof evaluateDaoResonance>;
    activeWeakness: ElementType | null;
    isTitleMode: boolean;
  }): string {
    const {
      sp,
      pMeta,
      sMeta,
      profile,
      canFree,
      forgeAdAllow,
      pityState,
      equippedCustom,
      unlockedCoreSlots,
      soulCoreLabel,
      spellArtSrc,
      jadeCode,
      resonance,
      activeWeakness,
      isTitleMode,
    } = ctx;

    const formChips = DAO_FORM_SEALS.map((f) => {
      const picked = this.selectedForm === f.id;
      return `<button type="button" class="dao-seal-chip ${picked ? 'is-picked' : ''}" data-dao-form="${f.id}" title="${escHtml(f.tagline)}">
        <span class="dao-seal-ico">${f.icon}</span>
        <span class="dao-seal-name">${f.name}</span>
      </button>`;
    }).join('');

    const elementChips = DAO_ELEMENT_SEALS.map((el) => {
      const m = ELEMENT_META[el];
      const picked = this.selectedElement === el;
      const isCounter = activeWeakness === el;
      return `<button type="button" class="el-orb ${picked ? 'picked' : ''} ${isCounter ? 'is-boss-counter' : ''}" data-dao-el="${el}" style="--el-color:${m.cssColor}">
        <span class="orb-gem"></span>${m.icon} ${m.label}${isCounter ? '<em class="dao-counter-tag">克盾</em>' : ''}
      </button>`;
    }).join('');

    const intentChips = DAO_INTENT_SEALS.map((it) => {
      const picked = this.selectedIntent === it.id;
      return `<button type="button" class="dao-intent-chip ${picked ? 'is-picked' : ''}" data-dao-intent="${it.id}" style="--it-c:${it.accent}" title="${escHtml(it.tagline)}">
        <span class="dao-intent-head">${it.icon} <strong>${it.name}</strong></span>
        <span class="dao-intent-sub">${it.tagline}</span>
      </button>`;
    }).join('');

    const resTone =
      resonance.matchedScore === 3
        ? 'is-perfect'
        : resonance.matchedScore === 2
          ? 'is-warm'
          : 'is-calm';

    const branchesHtml = sp.customBranches
      ? `<div class="dao-branches-preview">
          <div class="dao-branches-title">🌿 局内三重境专属演化分道（二选一）：</div>
          <div class="dao-branches-grid">
            ${sp.customBranches
              .map(
                (b) => `<div class="dao-branch-mini" style="--bc:${b.accent}">
                  <strong>${b.icon} ${b.name}</strong>
                  <span>${b.pros}</span>
                </div>`
              )
              .join('')}
          </div>
        </div>`
      : '';

    const statBarsHtml = `
      <div class="dao-bd-stats">
        <div class="dao-bd-head">
          <span class="dao-role-pill">${profile.roleBadge}</span>
          <span class="dao-dps-chip">一重标准秒伤 ≈ <strong>${profile.expectedDpsLv1}</strong> · 调息 ${sp.baseCooldown.toFixed(1)}秒</span>
        </div>
        <div class="dao-bar-grid">
          <div class="dao-bar-row"><span>爆发</span><i class="dao-bar"><b style="width:${profile.burstScore}%;background:${pMeta.cssColor}"></b></i><em>${profile.burstScore}</em></div>
          <div class="dao-bar-row"><span>清场</span><i class="dao-bar"><b style="width:${profile.clearScore}%;background:#fbbf24"></b></i><em>${profile.clearScore}</em></div>
          <div class="dao-bar-row"><span>破盾</span><i class="dao-bar"><b style="width:${profile.shieldScore}%;background:#38bdf8"></b></i><em>${profile.shieldScore}</em></div>
          <div class="dao-bar-row"><span>控场</span><i class="dao-bar"><b style="width:${profile.controlScore}%;background:#c084fc"></b></i><em>${profile.controlScore}</em></div>
        </div>
      </div>
    `;

    const actionHtml = !this.forgedIsCommitted
      ? `<div class="dao-commit-hint">👆 确认三槽印记满意后，点击左侧「🔥 开炉参悟」破封定型，即可装备、吞噬升阶或炼化魂核！</div>`
      : !isTitleMode && equippedCustom
        ? `<div class="refine-three-box">
            <div class="refine-three-title">☯ 悟道三向炼化（当前本命：《${escHtml(equippedCustom.spec.name)}》${equippedCustom.level}重）</div>
            <div class="refine-three-row">
              <button class="btn-gold" id="dao-btn-equip">🔄 改换本命（保留${equippedCustom.level}重）</button>
              <button class="btn-gold" id="dao-btn-devour">🔥 吞噬升阶（晋升创世大道）</button>
            </div>
            <div class="soul-core-box">
              <div class="soul-core-hint">💎 炼化魂核灌注：${escHtml(soulCoreLabel)}</div>
              <div class="soul-core-slots">
                ${unlockedCoreSlots
                  .map(
                    (sk) =>
                      `<button type="button" class="btn-soul-slot" data-dao-infuse="${sk}">注入·${CORE_SLOT_LABELS[sk]}</button>`
                  )
                  .join('')}
              </div>
            </div>
          </div>`
        : `<button class="btn-gold" id="dao-btn-equip">${
            isTitleMode ? '📚 永久收录宗门藏经阁' : '⚔️ 装备为本命神通并收入藏经阁'
          }</button>`;

    return `
      <div class="dao-resonance-bar ${resTone}">
        <span class="dao-res-dots">
          <i class="${resonance.matchedScore >= 1 ? 'lit' : ''}"></i>
          <i class="${resonance.matchedScore >= 2 ? 'lit' : ''}"></i>
          <i class="${resonance.matchedScore >= 3 ? 'lit' : ''}"></i>
        </span>
        <span class="dao-res-text">${escHtml(resonance.message)}</span>
        <button type="button" class="dao-res-clue-link" id="dao-jump-clues">📜 查残卷线索</button>
      </div>

      <div class="forge-body dao-body">
        <div class="forge-left dao-left">
          <div class="dao-slot-section">
            <label class="field-lbl"><span class="lbl-num">壹</span> 择【法相印】决定 3D 施法本体形态：</label>
            <div class="dao-form-grid">${formChips}</div>
          </div>

          <div class="dao-slot-section">
            <label class="field-lbl"><span class="lbl-num">贰</span> 择【灵脉印】注入主五行法则与特效色脉：</label>
            <div class="orb-row">${elementChips}</div>
          </div>

          <div class="dao-slot-section">
            <label class="field-lbl"><span class="lbl-num">叁</span> 择【真意印】配置流派机制与因果触发：</label>
            <div class="dao-intent-grid">${intentChips}</div>
          </div>

          <div class="forge-pity-bar">
            <span>🔮 鸿蒙保底炉（累计 ${pityState.totalForges} 炉 · 保底同步觉醒残卷）</span>
            <span>距天阶 <strong>${pityState.toNextTianJie}</strong> · 距鸿蒙 <strong>${pityState.toNextHongMeng}</strong></span>
          </div>

          <button class="btn-gold forge-go-btn" id="dao-btn-commit" ${!canFree && !forgeAdAllow.allowed ? 'disabled' : ''}>
            ${
              canFree
                ? `🔥 开炉参悟定型（免费剩余 ${this.deps.getFreeForgesLeft()} 次）`
                : forgeAdAllow.allowed
                  ? `📺 观礼免费开炉参悟（今日剩余 ${forgeAdAllow.remaining ?? 0}/${forgeAdAllow.dailyCap ?? 5} 次）`
                  : '今日观礼开炉次数已达上限（明日重置）'
            }
          </button>
        </div>

        <div class="forge-right dao-right">
          <div class="scroll-card mythic-shimmer ${resonance.matchedScore === 3 ? 'is-secret-match' : ''}" style="--card-glow:${pMeta.cssColor}">
            <div class="scroll-crest-gem" aria-hidden="true"></div>
            <div class="scroll-art-header">
              <div class="scroll-art-emblem">
                ${this.deps.renderBespokeImg(spellArtSrc, pMeta.icon, 'scroll-art-img', sp.name)}
              </div>
              <div class="scroll-head-meta">
                <div class="scroll-top">
                  <span class="scroll-rank">${sp.rank ?? '天阶神通'}</span>
                  <span class="scroll-stars">${'★'.repeat(sp.stars ?? 4)}</span>
                </div>
                <div class="scroll-title">《${escHtml(sp.name)}》</div>
                <div class="scroll-tags">
                  <span class="el-chip" style="--chip-c:${pMeta.cssColor}">主·${pMeta.label}</span>
                  <span class="el-chip" style="--chip-c:${sMeta.cssColor}">副·${sMeta.label}</span>
                  <span class="el-chip carrier-chip">${CARRIER_SHORT[sp.carrier] ?? sp.carrier}</span>
                </div>
              </div>
            </div>

            ${
              sp.recipeId
                ? `<div class="secret-mantra-ribbon">✨ 精雕上古秘卷绝学（首破收录图鉴领 +💎${COMPENDIUM_SECRET_REWARD_STONES} 灵石）</div>`
                : ''
            }

            ${
              sp.logicSummary
                ? `<div class="logic-chain">
                    <div><strong>① 起手：</strong>${escHtml(sp.logicSummary.stage1)}</div>
                    <div><strong>② 演化：</strong>${escHtml(sp.logicSummary.stage2)}</div>
                    <div><strong>③ 因果：</strong>${escHtml(sp.logicSummary.stage3)}</div>
                    ${
                      sp.logicSummary.partnerHint
                        ? `<div class="partner-line"><strong>⛓️ 流派搭档：</strong>${escHtml(sp.logicSummary.partnerHint)}</div>`
                        : ''
                    }
                  </div>`
                : ''
            }

            ${statBarsHtml}
            ${branchesHtml}

            <div class="jade-code-strip">
              <span class="jade-code-label">📜 玉简传道码 <strong id="dao-jade-code">${jadeCode}</strong></span>
              <button type="button" class="btn-mini-jade" id="dao-btn-copy-jade">📋 复制分享</button>
            </div>

            <div class="scroll-actions">${actionHtml}</div>
          </div>
        </div>
      </div>
    `;
  }

  private renderCluesTab(
    ownedClues: readonly string[],
    unlockedRecipes: readonly string[],
    isTitleMode: boolean
  ): string {
    const cards = DAO_RECIPES.map((r) => {
      const unlocked = unlockedRecipes.includes(r.id);
      const hasClue = ownedClues.includes(r.id);
      const pm = ELEMENT_META[r.element];
      const sm = ELEMENT_META[r.secondary];
      const formSpec = getDaoFormSeal(r.form);
      const intentSpec = getDaoIntentSeal(r.intent);

      if (unlocked) {
        return `
          <div class="dao-clue-card is-unlocked" style="--cc:${pm.cssColor}">
            <div class="dao-clue-top">
              <strong>${pm.icon} 《${r.title}》</strong>
              <span class="dao-clue-badge is-done">✓ 已破封 · ${r.rank}</span>
            </div>
            <div class="dao-clue-formula">
              配方：<b>${formSpec.icon}${formSpec.name}</b> × <b>${pm.icon}${pm.label}</b> × <b>${intentSpec.icon}${intentSpec.name}</b>
              <span class="dao-clue-sec">（副脉 ${sm.icon}${sm.label}）</span>
            </div>
            <div class="dao-clue-desc">${r.verdict}</div>
            <div class="dao-clue-actions">
              <button type="button" class="btn-mini-jade" data-dao-fill-recipe="${r.id}">☯ 填入参悟盘</button>
              ${
                !isTitleMode
                  ? `<button type="button" class="btn-mini-gold" data-dao-quick-equip="${r.id}">⚔️ 直接装配出战</button>`
                  : ''
              }
            </div>
          </div>
        `;
      }

      if (hasClue) {
        return `
          <div class="dao-clue-card is-clue" style="--cc:${pm.cssColor}">
            <div class="dao-clue-top">
              <strong>📜 残卷 · ${r.title.slice(0, 2)}□□□□</strong>
              <span class="dao-clue-badge is-ready">已获线索 · 待拼印破封</span>
            </div>
            <div class="dao-clue-quote">${r.clue}</div>
            <div class="dao-clue-actions">
              <button type="button" class="btn-mini-gold" data-dao-try-clue="${r.id}">🔍 照卷去拼印</button>
              <button type="button" class="btn-mini-jade" data-dao-fill-recipe="${r.id}">⚡ 一键照方填印</button>
            </div>
          </div>
        `;
      }

      return `
        <div class="dao-clue-card is-mist">
          <div class="dao-clue-top">
            <strong>🌫️ 未知上古秘卷</strong>
            <span class="dao-clue-badge is-locked">尚未拓印</span>
          </div>
          <div class="dao-clue-quote">「大道隐于山海秘境之中，唯有亲历沙场机缘方可拓印此卷残页…」</div>
          <div class="dao-clue-hint">🧭 寻访线索：${r.sourceHint}（亦可在参悟盘盲探共鸣破封！）</div>
        </div>
      `;
    }).join('');

    return `
      <div class="dao-clues-wrap">
        <div class="dao-clues-banner">
          <span>📜 探索秘境奇遇（上古剑碑 / 魔碑 / 灵泉 / 雷桩 / 财宝裂隙）或斩杀大妖，均可拓印上古残卷线索！</span>
          <strong>已破封 ${unlockedRecipes.length}/${DAO_RECIPES.length} · 持有残卷 ${ownedClues.length}/${DAO_RECIPES.length}</strong>
        </div>
        <div class="dao-clues-grid">${cards}</div>
      </div>
    `;
  }

  private renderCodexTab(
    savedList: ReturnType<typeof spellCodex.list>,
    isTitleMode: boolean
  ): string {
    const pinnedId = spellCodex.getPinnedId();
    const listHtml =
      savedList.length === 0
        ? `<div class="codex-empty">藏经阁暂无收录。去「三槽参悟盘」拼印破封秘传绝学，或输入道友玉简码即可永久收藏！</div>`
        : `<div class="codex-grid">${savedList
            .map((item) => {
              const pm = ELEMENT_META[item.primary];
              const art = this.deps.getSpellArtUrl(item);
              const isPinned = item.id === pinnedId;
              const bestText =
                item.bestRunDamage && item.bestRunDamage > 0
                  ? ` · 最高战绩 ${fmtCompactDmg(item.bestRunDamage)}`
                  : '';
              return `
                <div class="codex-item ${isPinned ? 'is-pinned-item' : ''}" style="--card-glow:${pm.cssColor}">
                  <div class="codex-top">
                    <div class="codex-title-wrap">
                      <span class="codex-thumb">${this.deps.renderBespokeImg(art, pm.icon, 'codex-thumb-img', item.name)}</span>
                      <strong>《${escHtml(item.name)}》${isPinned ? ' <em class="dao-pin-tag">本命</em>' : ''}</strong>
                    </div>
                    <span class="scroll-rank">${escHtml(item.rank ?? '天阶')} · ${item.starLevel ?? 1}★</span>
                  </div>
                  <div class="codex-meta">形态：${escHtml(CARRIER_SHORT[item.carrier] ?? item.carrier)} · 调息 ${item.baseCooldown}秒 · 基准伤 ${item.baseDamage}${bestText}</div>
                  <div class="codex-actions">
                    ${isTitleMode ? '' : `<button class="btn-mini-gold" data-dao-codex-equip="${escHtml(item.id)}">⚔️ 立即装备</button>`}
                    <button class="btn-mini-jade" data-dao-codex-pin="${escHtml(item.id)}">${isPinned ? '★ 已锁本命' : '☆ 设本命'}</button>
                    <button class="btn-mini-jade" data-dao-codex-copy="${escHtml(item.id)}">📋 码</button>
                    <button class="btn-mini-del" data-dao-codex-del="${escHtml(item.id)}">删</button>
                  </div>
                </div>
              `;
            })
            .join('')}</div>`;

    return `
      <div class="dao-codex-wrap">
        <div class="dao-jade-import-bar">
          <input id="dao-jade-import-input" type="text" maxlength="24" placeholder="📥 粘贴道友 12 位玉简传道码（如 WF-XXXX-XXXX-XXXX）一键参悟收录" />
          <button type="button" class="btn-mini-gold" id="dao-jade-import-btn">导入玉简</button>
        </div>
        ${listHtml}
      </div>
    `;
  }

  private bindAssemblyEvents(
    render: () => void,
    refreshPreview: () => void,
    closePavilion: () => void,
    isTitleMode: boolean
  ): void {
    this.deps.modalWrap.querySelector('#dao-jump-clues')?.addEventListener('click', () => {
      this.activeTab = 'clues';
      render();
    });

    this.deps.modalWrap.querySelectorAll('[data-dao-form]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const f = btn.getAttribute('data-dao-form') as DaoFormSealId;
        if (!f || f === this.selectedForm) return;
        this.selectedForm = f;
        sfx.playXpPickup();
        refreshPreview();
        render();
      });
    });

    this.deps.modalWrap.querySelectorAll('[data-dao-el]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn.getAttribute('data-dao-el') as ElementType;
        if (!el || el === this.selectedElement) return;
        this.selectedElement = el;
        sfx.playXpPickup();
        refreshPreview();
        render();
      });
    });

    this.deps.modalWrap.querySelectorAll('[data-dao-intent]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const it = btn.getAttribute('data-dao-intent') as DaoIntentSealId;
        if (!it || it === this.selectedIntent) return;
        this.selectedIntent = it;
        sfx.playXpPickup();
        refreshPreview();
        render();
      });
    });

    this.deps.modalWrap.querySelector('#dao-btn-commit')?.addEventListener('click', async () => {
      if (this.deps.getFreeForgesLeft() > 0) {
        this.deps.onConsumeFreeForge();
      } else {
        const allow = platform.canShowAd('ai_forge_spell');
        if (!allow.allowed) {
          this.deps.onShowToast('今日观礼开炉次数已达上限，明日重置！');
          return;
        }
        const ok = await platform.showRewardedAd('ai_forge_spell', '观礼免费开炉参悟一门绝世神通！');
        if (!ok) return;
        this.deps.onSyncDailyAd();
      }

      const outcome = compileDaoAssembly({
        form: this.selectedForm,
        element: this.selectedElement,
        intent: this.selectedIntent,
      });
      this.forgedSpell = outcome.spell;
      this.forgedIsCommitted = true;
      sfx.playBreakthrough();
      platform.vibrate('heavy');

      if (outcome.matchedRecipe) {
        const isNewComp = compendium.recordSecretMantra(outcome.matchedRecipe.id);
        feelTelemetry.recordSecretMantraFound(outcome.matchedRecipe.id);
        if (outcome.newlyUnlockedRecipe || isNewComp) {
          this.deps.onShowToast(
            `✨ 破封上古秘卷《${outcome.matchedRecipe.title}》！图鉴可领 +💎${COMPENDIUM_SECRET_REWARD_STONES} 灵石！`
          );
        }
      }
      if (outcome.pityTriggered === 'hongmeng') {
        this.deps.onShowToast('🌟 50 炉鸿蒙保底触发！直出【鸿蒙仙法】并觉醒上古残卷！');
      } else if (outcome.pityTriggered === 'tianjie') {
        this.deps.onShowToast('✨ 10 炉天阶保底触发！晋升【天阶神通】！');
      }
      if (outcome.bonusClueGranted) {
        this.deps.onShowToast(`📜 保底灵机感应！额外拓印残卷：《${outcome.bonusClueGranted.title}》线索！`);
      }

      feelTelemetry.recordAiForge(true, false);
      render();
    });

    this.deps.modalWrap.querySelector('#dao-btn-copy-jade')?.addEventListener('click', () => {
      if (!this.forgedSpell) return;
      const code = encodeSpellSeed(this.forgedSpell);
      copyJadeToClipboard(code, this.forgedSpell);
      this.deps.onShowToast(`📜 已复制玉简传道码 ${code}，发给道友即可切磋参悟！`);
    });

    this.deps.modalWrap.querySelector('#dao-btn-equip')?.addEventListener('click', () => {
      if (!this.forgedSpell) return;
      spellCodex.saveSpell(this.forgedSpell);
      if (isTitleMode) {
        spellCodex.setPinnedSpell(this.forgedSpell.id);
        this.deps.onShowToast(`📚 《${this.forgedSpell.name}》已入藏经阁并锁定本命，开局即携！`);
      } else {
        this.deps.onEquipCustomSpell(this.forgedSpell, true);
        this.deps.onShowToast(`✨ 本命神通已定：《${this.forgedSpell.name}》破空出鞘！`);
      }
      closePavilion();
    });

    this.deps.modalWrap.querySelector('#dao-btn-devour')?.addEventListener('click', () => {
      if (!this.forgedSpell) return;
      const evolved = this.deps.onDevourCustomSpell(this.forgedSpell);
      if (evolved) {
        spellCodex.saveSpell(evolved);
        this.deps.onShowToast(`🔥 吞噬升阶！《${evolved.name}》晋升【${evolved.rank ?? '创世大道'}】！`);
        closePavilion();
      }
    });

    this.deps.modalWrap.querySelectorAll('[data-dao-infuse]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.forgedSpell) return;
        const sk = btn.getAttribute('data-dao-infuse') as CoreSlotKey;
        const core = this.deps.onInfuseSoulCore(sk, this.forgedSpell);
        if (core) {
          this.deps.onShowToast(`💎 ${CORE_SLOT_LABELS[sk]}已灌注「${formatSoulCoreLabel(core)}」！`);
          closePavilion();
        }
      });
    });
  }

  private bindCluesEvents(
    render: () => void,
    refreshPreview: () => void,
    closePavilion: () => void,
    isTitleMode: boolean
  ): void {
    this.deps.modalWrap.querySelectorAll('[data-dao-try-clue]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-dao-try-clue');
        const rec = DAO_RECIPES.find((r) => r.id === id);
        if (rec) {
          // Helpfully set the Form seal so player experiences cracking the Element + Intent with live compass!
          this.selectedForm = rec.form;
          refreshPreview();
        }
        this.activeTab = 'assembly';
        render();
      });
    });

    this.deps.modalWrap.querySelectorAll('[data-dao-fill-recipe]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-dao-fill-recipe');
        const rec = DAO_RECIPES.find((r) => r.id === id);
        if (!rec) return;
        this.selectedForm = rec.form;
        this.selectedElement = rec.element;
        this.selectedIntent = rec.intent;
        sfx.playXpPickup();
        refreshPreview();
        this.activeTab = 'assembly';
        render();
        this.deps.onShowToast(`☯ 已按残卷填好三槽印记，点击「开炉参悟」即可破封《${rec.title}》！`);
      });
    });

    this.deps.modalWrap.querySelectorAll('[data-dao-quick-equip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (isTitleMode) return;
        const id = btn.getAttribute('data-dao-quick-equip');
        if (!id) return;
        // GF-19-02: Reuse existing Codex entry or mark quick-equipped copy isTrialCopy=true so salvage yields 0 fragments!
        const existing = spellCodex.list().find((s) => s.recipeId === id);
        if (existing) {
          this.deps.onEquipCustomSpell(existing, true);
          this.deps.onShowToast(`⚔️ 已直接装配已破封绝学《${existing.name}》出战！`);
          closePavilion();
          return;
        }
        const spec = buildDaoSpellByRecipeId(id);
        if (!spec) return;
        const trialSpec = { ...spec, isTrialCopy: true };
        spellCodex.saveSpell(trialSpec);
        this.deps.onEquipCustomSpell(trialSpec, true);
        this.deps.onShowToast(`⚔️ 已直接装配已破封绝学《${trialSpec.name}》出战！`);
        closePavilion();
      });
    });
  }

  private bindCodexEvents(
    render: () => void,
    closePavilion: () => void,
    isTitleMode: boolean
  ): void {
    const doImport = () => {
      const inp = this.deps.modalWrap.querySelector('#dao-jade-import-input') as HTMLInputElement | null;
      const code = inp?.value.trim() ?? '';
      if (!code) {
        this.deps.onShowToast('请先粘贴 12 位玉简传道码（如 WF-XXXX-XXXX-XXXX）');
        return;
      }
      const decoded = decodeSpellSeed(code, 1);
      if (!decoded.ok) {
        this.deps.onShowToast(`⚠️ ${decoded.error}`);
        return;
      }
      // GF-19-02: Deduplicate imported Jade Codes and mark isTrialCopy=true to close infinite salvage-fragment exploit!
      const canonicalCode = encodeSpellSeed(decoded.spell);
      const duplicate = spellCodex.list().find((s) => encodeSpellSeed(s) === canonicalCode);
      const targetSpell = duplicate ?? { ...decoded.spell, isTrialCopy: true };
      if (!duplicate) {
        spellCodex.saveSpell(targetSpell);
      }
      sfx.playBreakthrough();
      if (!isTitleMode) {
        this.deps.onEquipCustomSpell(targetSpell, true);
        this.deps.onShowToast(`📜 玉简参悟成功！《${targetSpell.name}》已立即装备出战！`);
        closePavilion();
      } else {
        this.deps.onShowToast(
          duplicate
            ? `📜 藏经阁中已收录同款神通《${targetSpell.name}》！`
            : `📜 玉简参悟成功！《${targetSpell.name}》已作为拓印秘卷收录藏经阁！`
        );
        render();
      }
    };

    this.deps.modalWrap.querySelector('#dao-jade-import-btn')?.addEventListener('click', doImport);
    this.deps.modalWrap.querySelector('#dao-jade-import-input')?.addEventListener('keydown', (e) => {
      if ((e as KeyboardEvent).key === 'Enter') doImport();
    });

    this.deps.modalWrap.querySelectorAll('[data-dao-codex-equip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-dao-codex-equip');
        const found = spellCodex.list().find((s) => s.id === id);
        if (found) {
          this.deps.onEquipCustomSpell(found, true);
          this.deps.onShowToast(`📚 从藏经阁祭出《${found.name}》！`);
          closePavilion();
        }
      });
    });

    this.deps.modalWrap.querySelectorAll('[data-dao-codex-pin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-dao-codex-pin');
        if (!id) return;
        spellCodex.setPinnedSpell(id);
        sfx.playXpPickup();
        this.deps.onShowToast('★ 已设为开局默认本命神通！');
        render();
      });
    });

    this.deps.modalWrap.querySelectorAll('[data-dao-codex-copy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-dao-codex-copy');
        const found = spellCodex.list().find((s) => s.id === id);
        if (found) {
          const code = encodeSpellSeed(found);
          copyJadeToClipboard(code, found);
          this.deps.onShowToast(`📋 已复制《${found.name}》玉简码：${code}`);
        }
      });
    });

    this.deps.modalWrap.querySelectorAll('[data-dao-codex-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-dao-codex-del');
        if (id) {
          spellCodex.removeSpell(id);
          render();
        }
      });
    });
  }
}
