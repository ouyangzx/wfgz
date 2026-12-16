import * as THREE from 'three';
import { AdPlacement, getLocalDateKey, platform } from '../../platform/minigame';
import { AD_PLACEMENT_SPECS } from '../../platform/monetizationConfig';
import { sfx } from '../audio';
import { ELEMENT_META } from '../content/elements';
import { STAGE_CATALOG } from '../content/enemies';
import { TOWER_CATALOG } from '../content/towers';
import { formatChineseNumber } from '../core/balanceFormulas';
import { spellCodex } from '../core/codex';
import { SectTalentId, sectMeta } from '../core/sectMeta';
import {
  AnySkillBranchId,
  BranchSlotKey,
  ElementType,
  GameHudSnapshot,
  QualityPreset,
  SkillBranchSpec,
  StageForkOption,
  UpgradeSpec,
  VictorySummaryInfo,
} from '../core/types';
import { compileDaoAssembly, getBossCounterDaoSpell } from '../dao/daoEngine';
import {
  DAO_ELEMENT_SEALS,
  DAO_FORM_SEALS,
  DAO_INTENT_SEALS,
  DaoFormSealId,
  DaoIntentSealId,
} from '../dao/daoRecipes';
import type { Xianxia3DEngine } from '../engine';
import { BEAST_SPECS, BeastId, beastStore } from '../meta/beasts';
import { computeAllMetaBonuses, progression } from '../meta/progression';
import { RUNE_AFFIX_SPECS, RUNE_TIERS } from '../meta/runes';
import { STAMINA_AD_REFILL_AMOUNT, staminaPatrol } from '../meta/staminaPatrol';
import {
  disposeSplashKeyartImage,
  drawUiAtlasSprite,
  preloadCoreUiAssets,
  subscribeUiAssetsLoaded,
} from '../ui/uiAtlasLoader';
import { UiAtlasSpriteKey } from '../ui/uiAtlasManifest';
import {
  canUseNativeAd,
  drawAdSimModal,
  drawBootSplashScreen,
  drawBossWarningBanner,
  drawBranchModal,
  drawDaoModal,
  drawForkModal,
  drawGameOverModal,
  drawLevelUpModal,
  drawLobbyScreen,
  drawPauseModal,
  drawPrivacyModal,
  drawSevenDayModal,
  drawUpgradeSheetModal,
  drawVictoryModal,
  getStaminaRefillTip,
} from './modals';
import {
  UI_FONT,
  UiHitRect,
  UiLayoutFrame,
  computeUiLayoutFrame,
  drawButton,
  drawCircleActionButton,
  drawJadePanel,
  drawPillBadge,
  drawProgressBar,
  traceRoundRect,
  truncateText,
} from './primitives';

type ActiveModalState =
  | { kind: 'none' }
  | { kind: 'splash'; startedAt: number; targetMode: 'combat' | 'lobby' }
  | { kind: 'lobby' }
  | { kind: 'pause' }
  | { kind: 'levelup'; choices: UpgradeSpec[] }
  | { kind: 'branch'; slotKey: BranchSlotKey; branches: SkillBranchSpec[] }
  | { kind: 'fork'; options: StageForkOption[] }
  | { kind: 'victory'; info: VictorySummaryInfo; doubled: boolean }
  | { kind: 'gameover'; kills: number; wave: number; realmName: string; earnedStones: number; doubled: boolean }
  | { kind: 'upgrade'; returnTo: 'lobby' | 'none' }
  | { kind: 'dao'; returnTo: 'lobby' | 'none' }
  | { kind: 'seven_day'; returnTo: 'lobby' | 'none' }
  | { kind: 'privacy'; returnTo: 'lobby' | 'none' };

interface AdSimOverlayState {
  rewardLabel: string;
  secondsLeft: number;
  timerId: ReturnType<typeof setInterval> | null;
  resolve: (ok: boolean) => void;
}

const LOBBY_FREE_FORGE_DATE_KEY = 'wanfa_lobby_free_forge_date_v1';

const CORE_SKILL_ICONS: Record<string, string> = {
  sword: '⚔️',
  ice: '🐉',
  lightning: '⚡',
  vortex: '🔥',
  custom: '☯️',
};

const CORE_SKILL_ATLAS_ICONS: Record<string, UiAtlasSpriteKey> = {
  sword: 'icon_sword',
  ice: 'icon_ice_dragon',
  lightning: 'icon_thunder',
  vortex: 'icon_fire_furnace',
  custom: 'icon_ultimate',
};

/**
 * Zero-DOM 9:16 Portrait Canvas 2D UI Engine for 《万法归宗》 Mini-Game.
 *
 * Renders onto a dedicated offscreen 2D canvas and composites as 1 orthogonal WebGL quad
 * inside `engine.onAfterRender`. Strictly dirty-flag driven:
 *  - Static modals / lobby: 0 Canvas2D repaints/s and 0 WebGL texImage2D uploads/s!
 *  - Live combat HUD: throttled to <= 12Hz on state changes, immediate on user taps.
 */
export class CanvasUiManager {
  private engine: Xianxia3DEngine | null = null;
  private uiCanvas: HTMLCanvasElement;
  private uiCtx: CanvasRenderingContext2D;
  private orthoScene: THREE.Scene;
  private orthoCam: THREE.OrthographicCamera;
  private uiTex: THREE.CanvasTexture;
  private uiMat: THREE.MeshBasicMaterial;
  private uiMesh: THREE.Mesh;

  private frame: UiLayoutFrame;
  private uiDpr = 1;
  private dirty = true;
  private lastHudPaintAt = 0;

  private hud: GameHudSnapshot | null = null;
  private modal: ActiveModalState = { kind: 'none' };
  private adSim: AdSimOverlayState | null = null;
  private hits: UiHitRect[] = [];
  private pressedId: string | null = null;
  private activePointerId: number | null = null;

  private selectedStageIndex = 0;
  private selectedBeastIdx = 0;
  private runAdCounts: Partial<Record<AdPlacement, number>> = {};

  private daoFormIdx = 0;
  private daoElemIdx = 0;
  private daoIntentIdx = 0;

  private toastText = '';
  private toastUntilMs = 0;
  private bossBanner: {
    bossName: string;
    bossElement: ElementType;
    weakness: ElementType;
    bossId?: string;
    startedAt: number;
    durationMs: number;
  } | null = null;
  private towerDragState: { pointerId: number; startX: number; startY: number; dragged: boolean } | null = null;
  private modalOpenedAt = 0;
  private adInFlight = false;
  private unsubResize: (() => void) | null = null;
  private unsubUiAssets: (() => void) | null = null;

  constructor() {
    const vp = platform.getViewportMetrics();
    this.uiDpr = platform.kind === 'web' ? Math.min(2, vp.pixelRatio) : Math.min(1.5, vp.pixelRatio);
    this.frame = computeUiLayoutFrame(
      vp.width,
      vp.height,
      vp.safeTop,
      vp.safeBottom,
      vp.menuButtonRight,
      vp.menuButtonBottom
    );

    const canvas = platform.createOffscreenCanvas(
      Math.max(1, Math.floor(vp.width * this.uiDpr)),
      Math.max(1, Math.floor(vp.height * this.uiDpr))
    ) as unknown as HTMLCanvasElement | null;
    if (!canvas) {
      throw new Error('[CanvasUiManager] Offscreen 2D UI canvas unavailable');
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('[CanvasUiManager] Offscreen 2D UI context unavailable');
    }
    this.uiCanvas = canvas;
    this.uiCtx = ctx;

    this.orthoScene = new THREE.Scene();
    this.orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.uiTex = new THREE.CanvasTexture(this.uiCanvas);
    this.uiTex.colorSpace = THREE.SRGBColorSpace;
    this.uiTex.minFilter = THREE.LinearFilter;
    this.uiTex.magFilter = THREE.LinearFilter;
    this.uiTex.generateMipmaps = false;

    this.uiMat = new THREE.MeshBasicMaterial({
      map: this.uiTex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.uiMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.uiMat);
    this.uiMesh.frustumCulled = false;
    this.orthoScene.add(this.uiMesh);

    const profile = sectMeta.getProfile();
    this.selectedStageIndex = Math.min(STAGE_CATALOG.length - 1, Math.max(0, profile.unlockedStageIndex));

    // Register pure-Canvas simulated rewarded ad for Web preview (real wx/tt uses native SDK directly!)
    if (platform.kind === 'web') {
      platform.registerWebAdSimulator((_placement, rewardLabel) => this.openSimulatedAd(rewardLabel));
    }

    this.unsubResize = platform.onWindowResize(this.handleResize);
    this.unsubUiAssets = subscribeUiAssetsLoaded(() => this.markDirty());
    preloadCoreUiAssets();
  }

  public attachEngine(engine: Xianxia3DEngine): void {
    this.engine = engine;
    this.markDirty();
  }

  public isModalBlockingCombat(): boolean {
    return this.adSim !== null || this.adInFlight || this.modal.kind !== 'none';
  }

  public cancelActivePointer(): void {
    if (this.towerDragState) {
      this.towerDragState = null;
      this.engine?.cancelTowerDrag();
    }
    if (this.activePointerId !== null || this.pressedId !== null) {
      this.activePointerId = null;
      this.pressedId = null;
      this.markDirty();
    }
  }

  public openBootSplash(targetMode: 'combat' | 'lobby'): void {
    this.cancelActivePointer();
    this.engine?.setPaused(true);
    this.modal = { kind: 'splash', startedAt: performance.now(), targetMode };
    this.markDirty();
  }

  private finishBootSplash(): void {
    if (this.modal.kind !== 'splash') return;
    const targetMode = this.modal.targetMode;
    // Immediately release 9:16 Splash Keyart VRAM/bitmap upon entering Lobby or Battle!
    disposeSplashKeyartImage();
    if (targetMode === 'lobby') {
      this.openLobby();
    } else {
      this.modal = { kind: 'none' };
      this.engine?.setPaused(false);
      this.markDirty();
    }
  }

  public showBossWarning(
    bossName: string,
    bossElement: ElementType,
    weakness: ElementType,
    bossId?: string
  ): void {
    this.bossBanner = {
      bossName,
      bossElement,
      weakness,
      bossId,
      startedAt: performance.now(),
      durationMs: 2800,
    };
    this.markDirty();
  }

  public markDirty(): void {
    this.dirty = true;
  }

  private handleResize = (): void => {
    const vp = platform.getViewportMetrics();
    this.uiDpr = platform.kind === 'web' ? Math.min(2, vp.pixelRatio) : Math.min(1.5, vp.pixelRatio);
    this.frame = computeUiLayoutFrame(
      vp.width,
      vp.height,
      vp.safeTop,
      vp.safeBottom,
      vp.menuButtonRight,
      vp.menuButtonBottom
    );
    const nw = Math.max(1, Math.floor(vp.width * this.uiDpr));
    const nh = Math.max(1, Math.floor(vp.height * this.uiDpr));
    if (this.uiCanvas.width !== nw || this.uiCanvas.height !== nh) {
      this.uiCanvas.width = nw;
      this.uiCanvas.height = nh;
      // Recreate texture backing on resize so Three WebGL2 allocates exact dimensions cleanly
      this.uiTex.dispose();
      this.uiTex = new THREE.CanvasTexture(this.uiCanvas);
      this.uiTex.colorSpace = THREE.SRGBColorSpace;
      this.uiTex.minFilter = THREE.LinearFilter;
      this.uiTex.magFilter = THREE.LinearFilter;
      this.uiTex.generateMipmaps = false;
      this.uiMat.map = this.uiTex;
      this.uiMat.needsUpdate = true;
    }
    this.markDirty();
  };

  // ==================== ENGINE EVENT SUBSCRIPTIONS ====================

  public onHudUpdate(hud: GameHudSnapshot): void {
    this.hud = hud;
    if (this.modal.kind === 'none' && this.adSim === null) {
      const now = performance.now();
      if (now - this.lastHudPaintAt >= 80) {
        this.dirty = true;
      }
    }
  }

  public showToast(msg: string): void {
    this.toastText = msg;
    this.toastUntilMs = performance.now() + 2600;
    this.markDirty();
  }

  public openLevelUpChoices(choices: UpgradeSpec[]): void {
    if (!choices.length) {
      this.engine?.setPaused(false);
      return;
    }
    this.cancelActivePointer();
    this.modalOpenedAt = performance.now();
    this.modal = { kind: 'levelup', choices };
    this.markDirty();
  }

  public openBranchEvolution(slotKey: BranchSlotKey, branches: SkillBranchSpec[]): void {
    if (!branches.length) {
      this.engine?.setPaused(false);
      return;
    }
    this.cancelActivePointer();
    this.modalOpenedAt = performance.now();
    this.modal = { kind: 'branch', slotKey, branches };
    this.markDirty();
  }

  public openStageFork(options: StageForkOption[]): void {
    if (!options.length) {
      this.engine?.setPaused(false);
      return;
    }
    this.cancelActivePointer();
    this.modalOpenedAt = performance.now();
    this.modal = { kind: 'fork', options };
    this.markDirty();
  }

  public openGameOver(kills: number, wave: number, realmName: string, earnedStones?: number): void {
    this.cancelActivePointer();
    const safeStones =
      earnedStones ?? sectMeta.calculateRunStones(kills, wave, this.hud?.bossKillsThisRun ?? 0);
    this.modalOpenedAt = performance.now();
    this.modal = {
      kind: 'gameover',
      kills,
      wave,
      realmName,
      earnedStones: safeStones,
      doubled: false,
    };
    this.markDirty();
  }

  public openVictory(info: VictorySummaryInfo): void {
    this.cancelActivePointer();
    this.modalOpenedAt = performance.now();
    this.modal = { kind: 'victory', info, doubled: false };
    this.markDirty();
  }

  public openLobby(): void {
    if (this.adInFlight) return;
    this.cancelActivePointer();
    this.engine?.enterTitleDiorama();
    const profile = sectMeta.getProfile();
    this.selectedStageIndex = Math.min(STAGE_CATALOG.length - 1, Math.max(0, profile.unlockedStageIndex));
    this.modal = { kind: 'lobby' };
    this.markDirty();
  }

  // ==================== POINTER INTERCEPTION ====================

  public handlePointer(phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number, id: number): boolean {
    if (phase === 'cancel') {
      if (this.towerDragState && (id === -1 || this.towerDragState.pointerId === id)) {
        this.towerDragState = null;
        this.engine?.cancelTowerDrag();
      }
      if (this.activePointerId !== null && (id === -1 || this.activePointerId === id)) {
        this.activePointerId = null;
        this.pressedId = null;
        this.markDirty();
      }
      return this.isModalBlockingCombat();
    }

    // Native WeChat/Douyin ad load/show lock: swallow all touches cleanly until ad settles!
    if (this.adInFlight && !this.adSim) {
      return true;
    }
    if (phase === 'down') {
      const hit = this.findHit(x, y);
      if (hit) {
        this.activePointerId = id;
        this.pressedId = hit.id;
        // Route A: Pressing the Tower button initiates live 3D drag-to-place ghost ring!
        if (hit.id === 'hud_tower' && !hit.disabled && this.engine?.beginTowerDrag(x, y)) {
          this.towerDragState = { pointerId: id, startX: x, startY: y, dragged: false };
        }
        this.markDirty();
        return true;
      }
      // Any open modal blocks touch-through to the 3D battlefield!
      if (this.isModalBlockingCombat()) {
        this.activePointerId = id;
        return true;
      }
      return false;
    }

    if (phase === 'move') {
      if (this.towerDragState && this.towerDragState.pointerId === id) {
        if (!this.towerDragState.dragged && Math.hypot(x - this.towerDragState.startX, y - this.towerDragState.startY) > 16) {
          this.towerDragState.dragged = true;
        }
        this.engine?.updateTowerDrag(x, y);
        return true;
      }
      if (this.activePointerId === id) {
        return true;
      }
      return this.isModalBlockingCombat();
    }

    // phase === 'up'
    if (this.towerDragState && this.towerDragState.pointerId === id) {
      const wasDragged = this.towerDragState.dragged;
      this.towerDragState = null;
      this.activePointerId = null;
      this.pressedId = null;
      sfx.unlock();
      this.engine?.commitTowerDrag(x, y, wasDragged);
      this.markDirty();
      return true;
    }
    if (this.activePointerId === id) {
      const prevPressed = this.pressedId;
      this.activePointerId = null;
      this.pressedId = null;
      if (prevPressed) {
        const hit = this.findHit(x, y);
        if (hit && hit.id === prevPressed && !hit.disabled) {
          sfx.unlock();
          platform.vibrate('light');
          hit.onClick();
        }
        this.markDirty();
        return true;
      }
      if (this.isModalBlockingCombat()) {
        return true;
      }
    }
    return this.isModalBlockingCombat();
  }

  private findHit(x: number, y: number): UiHitRect | null {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const r = this.hits[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        return r;
      }
    }
    return null;
  }

  // ==================== RENDER COMPOSITE PASS (1 DRAW CALL) ====================

  public render(renderer: THREE.WebGLRenderer): void {
    const now = performance.now();
    if (this.modal.kind === 'splash') {
      const elapsed = now - this.modal.startedAt;
      if (elapsed >= 1350) {
        this.finishBootSplash();
      } else if (now - this.lastHudPaintAt >= 50) {
        this.dirty = true;
      }
    }
    if (this.bossBanner) {
      const elapsed = now - this.bossBanner.startedAt;
      if (elapsed >= this.bossBanner.durationMs) {
        this.bossBanner = null;
        this.dirty = true;
      } else if (now - this.lastHudPaintAt >= 42) {
        this.dirty = true;
      }
    }
    if (this.toastText && now >= this.toastUntilMs) {
      this.toastText = '';
      this.dirty = true;
    }

    if (this.dirty) {
      this.redrawCanvas();
      this.dirty = false;
      this.lastHudPaintAt = now;
      this.uiTex.needsUpdate = true;
    }

    renderer.render(this.orthoScene, this.orthoCam);
  }

  private redrawCanvas(): void {
    const ctx = this.uiCtx;
    this.hits.length = 0;

    ctx.save();
    ctx.setTransform(this.uiDpr, 0, 0, this.uiDpr, 0, 0);
    ctx.clearRect(0, 0, this.frame.viewW, this.frame.viewH);

    // Full-screen 9:16 Boot Splash (disposes splash bitmap immediately on transition!)
    if (this.modal.kind === 'splash') {
      const prog = Math.min(1, (performance.now() - this.modal.startedAt) / 1350);
      drawBootSplashScreen(
        { ctx, hits: this.hits, frame: this.frame, pressedId: this.pressedId },
        prog,
        () => this.finishBootSplash()
      );
      ctx.restore();
      return;
    }

    // Layer 1: Base Screen (keep Lobby visible behind Lobby-opened modals instead of flashing Combat HUD!)
    const isLobbyBase =
      this.modal.kind === 'lobby' || ('returnTo' in this.modal && this.modal.returnTo === 'lobby');
    if (isLobbyBase) {
      this.paintLobby(ctx);
    } else {
      this.paintCombatHud(ctx);
      if (this.bossBanner) {
        drawBossWarningBanner(ctx, this.frame, {
          bossName: this.bossBanner.bossName,
          bossElement: this.bossBanner.bossElement,
          weakness: this.bossBanner.weakness,
          bossId: this.bossBanner.bossId,
          progress: (performance.now() - this.bossBanner.startedAt) / this.bossBanner.durationMs,
        });
      }
    }

    // Layer 2: Active Modal Overlay — strictly clear underlying base-layer hit targets so backdrop never clicks through!
    if (this.modal.kind !== 'none' && this.modal.kind !== 'lobby') {
      this.hits.length = 0;
    }
    const mc = { ctx, hits: this.hits, frame: this.frame, pressedId: this.pressedId };
    switch (this.modal.kind) {
      case 'pause':
        drawPauseModal(mc, {
          quality: this.engine?.getQualityPreset() ?? 'medium',
          muted: sfx.isMuted(),
          onResume: () => {
            this.modal = { kind: 'none' };
            this.engine?.setPaused(false);
            this.markDirty();
          },
          onCycleQuality: () => {
            const cur = this.engine?.getQualityPreset() ?? 'medium';
            const next: QualityPreset = cur === 'eco' ? 'medium' : cur === 'medium' ? 'high' : 'eco';
            this.engine?.setQualityPreset(next);
            this.showToast(`🎨 画质已切换为【${next === 'high' ? '极清' : next === 'medium' ? '均衡' : '省电'}】`);
            this.markDirty();
          },
          onToggleMute: () => {
            sfx.setMuted(!sfx.isMuted());
            this.showToast(sfx.isMuted() ? '🔇 音效已静音' : '🔊 音效已开启');
            this.markDirty();
          },
          onReturnLobby: () => this.openLobby(),
        });
        break;

      case 'levelup': {
        const curChoices = this.modal.choices;
        const buildState = this.engine?.getUpgradeBuildState() ?? {
          level: this.hud?.level ?? 1,
          unlockedSlots: ['sword'],
          slotLevels: { sword: 1 },
          slotTrajectories: {},
          slotTriggers: {},
          dashElement: null,
          activeOaths: [],
          activeTowerCount: 0,
          unlockedTowers: ['thunder_pagoda'],
          causalCount: 0,
          hasCustomSpell: false,
          bossWeakness: null,
          pickedUpgradeIds: [],
          branches: {},
          activeFusions: [],
          triTowerActivated: false,
          towerSealed: false,
          oathCount: 0,
          hasTranscensionAffix: false,
        };
        const hasCursed = curChoices.some((c) => c.isCursed);
        drawLevelUpModal(mc, {
          choices: curChoices,
          buildState,
          freeRerollsLeft: this.engine?.getFreeRerollsLeft() ?? 0,
          canRerollAd: this.canUseRunAd('reroll_upgrades'),
          canTakeAllAd: this.canUseRunAd('take_all_upgrades'),
          hasCursed,
          onPick: (u) => {
            if (performance.now() - this.modalOpenedAt < 220) return;
            this.modal = { kind: 'none' };
            this.engine?.applyUpgrade(u);
            this.engine?.setPaused(false);
            this.showToast(`✨ 已领悟【${u.title}】`);
          },
          onReroll: () => {
            void this.handleRerollUpgrades(curChoices);
          },
          onTakeAll: () => {
            void this.handleTakeAllUpgrades(curChoices);
          },
        });
        break;
      }

      case 'branch': {
        const { slotKey, branches } = this.modal;
        drawBranchModal(mc, slotKey, branches, (branchId: AnySkillBranchId) => {
          if (performance.now() - this.modalOpenedAt < 220) return;
          this.modal = { kind: 'none' };
          this.engine?.applyBranchEvolution(slotKey, branchId);
          this.showToast('☯ 大道分歧已择定，神通质变！');
        });
        break;
      }

      case 'fork': {
        const { options } = this.modal;
        drawForkModal(mc, options, (opt) => {
          if (performance.now() - this.modalOpenedAt < 220) return;
          this.modal = { kind: 'none' };
          this.engine?.applyStageFork(opt.id);
        });
        break;
      }

      case 'victory': {
        const st = this.modal;
        drawVictoryModal(mc, {
          info: st.info,
          doubled: st.doubled,
          canDoubleAd: canUseNativeAd('double_spirit_stones'),
          onDoubleStones: () => {
            void this.handleVictoryDoubleStones();
          },
          onNextStage: () => {
            const nextId = st.info.nextStageId ?? st.info.stageId;
            this.launchStageWithStamina(nextId);
          },
          onReturnLobby: () => this.openLobby(),
        });
        break;
      }

      case 'gameover': {
        const st = this.modal;
        drawGameOverModal(mc, {
          kills: st.kills,
          wave: st.wave,
          realmName: st.realmName,
          earnedStones: st.earnedStones,
          doubled: st.doubled,
          canDoubleAd: canUseNativeAd('double_spirit_stones'),
          canReviveAd: this.canUseRunAd('tribulation_revive'),
          onRevive: () => {
            void this.handleReviveAd();
          },
          onDoubleStones: () => {
            void this.handleGameOverDoubleStones();
          },
          onRetry: () => {
            const sid = this.engine?.getCurrentStageId() ?? STAGE_CATALOG[0].id;
            this.launchStageWithStamina(sid);
          },
          onReturnLobby: () => this.openLobby(),
        });
        break;
      }

      case 'upgrade': {
        const ret = this.modal.returnTo;
        drawUpgradeSheetModal(mc, {
          selectedBeastIdx: this.selectedBeastIdx,
          onUpgradeTalent: (id: SectTalentId) => this.handleUpgradeTalent(id),
          onCycleBeast: (delta: number) => {
            const owned = beastStore.getSnapshot().beasts.filter((b) => b.state.owned);
            if (owned.length > 1) {
              this.selectedBeastIdx = (this.selectedBeastIdx + delta + owned.length) % owned.length;
              this.markDirty();
            }
          },
          onEquipBeast: (id: BeastId) => {
            const res = beastStore.setPrimaryBeast(id);
            if (res.ok) {
              const spec = BEAST_SPECS[id];
              computeAllMetaBonuses();
              this.engine?.applyLiveSectBonuses();
              this.showToast(`${spec.icon} ${spec.name}已出战随行护道！`);
            }
            this.markDirty();
          },
          onOpenSevenDay: () => {
            this.modal = { kind: 'seven_day', returnTo: ret };
            this.markDirty();
          },
          onClose: () => {
            this.modal = ret === 'lobby' ? { kind: 'lobby' } : { kind: 'none' };
            if (ret === 'none') this.engine?.setPaused(false);
            this.markDirty();
          },
        });
        break;
      }

      case 'dao': {
        const ret = this.modal.returnTo;
        const form = DAO_FORM_SEALS[this.daoFormIdx]?.id ?? 'sword_domain';
        const element = DAO_ELEMENT_SEALS[this.daoElemIdx] ?? 'metal';
        const intent = DAO_INTENT_SEALS[this.daoIntentIdx]?.id ?? 'domain_echo';
        drawDaoModal(mc, {
          form,
          element,
          intent,
          freeForgesLeft:
            ret === 'lobby' ? this.getLobbyFreeForgesLeft() : (this.engine?.getFreeForgesLeft() ?? 0),
          canAdForge: canUseNativeAd('ai_forge_spell'),
          equippedSpell:
            ret === 'lobby'
              ? (spellCodex.getPinnedSpell() ?? this.engine?.getEquippedCustomSpell()?.spec ?? null)
              : (this.engine?.getEquippedCustomSpell()?.spec ?? this.hud?.customSpell ?? null),
          onCycleForm: (d) => {
            this.daoFormIdx = (this.daoFormIdx + d + DAO_FORM_SEALS.length) % DAO_FORM_SEALS.length;
            this.markDirty();
          },
          onCycleElement: (d) => {
            this.daoElemIdx = (this.daoElemIdx + d + DAO_ELEMENT_SEALS.length) % DAO_ELEMENT_SEALS.length;
            this.markDirty();
          },
          onCycleIntent: (d) => {
            this.daoIntentIdx = (this.daoIntentIdx + d + DAO_INTENT_SEALS.length) % DAO_INTENT_SEALS.length;
            this.markDirty();
          },
          onForge: () => {
            void this.handleDaoForge(form, element, intent, ret);
          },
          onClose: () => {
            this.modal = ret === 'lobby' ? { kind: 'lobby' } : { kind: 'none' };
            if (ret === 'none') this.engine?.setPaused(false);
            this.markDirty();
          },
        });
        break;
      }

      case 'seven_day': {
        const ret = this.modal.returnTo;
        drawSevenDayModal(mc, {
          onClaimDay: (day) => {
            const res = progression.claimSevenDayReward(day);
            if (res.ok) {
              sfx.playBreakthrough();
              computeAllMetaBonuses();
              this.engine?.applyLiveSectBonuses();
              const beastTxt = res.grantedBeastId
                ? res.beastNewlyUnlocked
                  ? ` · 新结契【${BEAST_SPECS[res.grantedBeastId].name}】`
                  : ` · 【${BEAST_SPECS[res.grantedBeastId].name}】转精魄+${res.beastShardsGained ?? 20}`
                : '';
              const runeTxt = res.grantedRune
                ? ` · 获赠【${RUNE_TIERS[res.grantedRune.tier].shortLabel}·${RUNE_AFFIX_SPECS[res.grantedRune.affix].name}】`
                : '';
              this.showToast(`🎁 第${day}日仙礼：灵石 +${res.stonesGained}${beastTxt}${runeTxt}`);
            }
            this.markDirty();
          },
          onClose: () => {
            this.modal = ret === 'lobby' ? { kind: 'lobby' } : { kind: 'none' };
            if (ret === 'none') this.engine?.setPaused(false);
            this.markDirty();
          },
        });
        break;
      }

      case 'privacy': {
        const ret = this.modal.returnTo;
        drawPrivacyModal(mc, {
          onClose: () => {
            this.modal = ret === 'lobby' ? { kind: 'lobby' } : { kind: 'none' };
            if (ret === 'none') this.engine?.setPaused(false);
            this.markDirty();
          },
        });
        break;
      }

      default:
        break;
    }

    // Layer 3: Simulated Ad Countdown Overlay (Web Preview) or Native Ad Loading Guard (WeChat/Douyin)
    if (this.adSim) {
      this.hits.length = 0;
      const sim = this.adSim;
      drawAdSimModal(mc, {
        rewardLabel: sim.rewardLabel,
        secondsLeft: sim.secondsLeft,
        onCancel: () => this.finishSimulatedAd(false),
        onCompleteNow: () => {
          if (sim.secondsLeft <= 0) this.finishSimulatedAd(true);
        },
      });
    } else if (this.adInFlight) {
      this.hits.length = 0;
      ctx.save();
      ctx.fillStyle = 'rgba(3, 12, 17, 0.72)';
      ctx.fillRect(0, 0, this.frame.viewW, this.frame.viewH);
      const pw = Math.min(this.frame.frameW - 60, 260);
      const ph = 72;
      const px = Math.round(this.frame.frameX + (this.frame.frameW - pw) * 0.5);
      const py = Math.round((this.frame.viewH - ph) * 0.5);
      drawJadePanel(ctx, px, py, pw, ph, 14, '#fde047', 0.96);
      ctx.font = `800 13.5px ${UI_FONT}`;
      ctx.fillStyle = '#fff5cc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('📺 正在唤醒观礼视频，请稍候…', px + pw * 0.5, py + ph * 0.5);
      ctx.restore();
    }

    // Layer 4: Transient Pure-Chinese Toast Banner
    if (this.toastText) {
      this.paintToast(ctx);
    }

    ctx.restore();
  }

  // ==================== SCREEN 1: LOBBY WIRING ====================

  private paintLobby(ctx: CanvasRenderingContext2D): void {
    drawLobbyScreen(
      { ctx, hits: this.hits, frame: this.frame, pressedId: this.pressedId },
      {
        selectedStageIndex: this.selectedStageIndex,
        onSelectStageDelta: (delta) => {
          this.selectedStageIndex = Math.max(0, Math.min(STAGE_CATALOG.length - 1, this.selectedStageIndex + delta));
          this.markDirty();
        },
        onStartBattle: (stageId) => this.launchStageWithStamina(stageId),
        onOpenUpgradeSheet: () => {
          const snap = beastStore.getSnapshot();
          const owned = snap.beasts.filter((b) => b.state.owned);
          const priIdx = snap.primaryBeastId ? owned.findIndex((b) => b.spec.id === snap.primaryBeastId) : 0;
          this.selectedBeastIdx = priIdx >= 0 ? priIdx : 0;
          this.modal = { kind: 'upgrade', returnTo: 'lobby' };
          this.markDirty();
        },
        onOpenDaoPavilion: () => {
          this.modal = { kind: 'dao', returnTo: 'lobby' };
          this.markDirty();
        },
        onOpenSevenDay: () => {
          this.modal = { kind: 'seven_day', returnTo: 'lobby' };
          this.markDirty();
        },
        onClaimPatrol: () => {
          const highest = Math.max(1, sectMeta.getHighestClearedChapter());
          const res = staminaPatrol.claimPatrol(highest);
          if (res.ok) {
            sfx.playBreakthrough();
            this.showToast(`⛰️ 闭关收获 +💎 ${res.stonesGained} 灵石！`);
          } else {
            this.showToast('闭关灵气聚集中，稍后再来收取！');
          }
          this.markDirty();
        },
        onRefillStaminaAd: () => {
          void this.handleRefillStaminaAd();
        },
        onClaimAdMilestone: (id) => {
          const res = progression.claimAdMilestone(id);
          if (res.ok) {
            sfx.playBreakthrough();
            this.showToast(`✨ 领取天道赐福：灵石 +💎 ${res.stonesGained}！`);
          }
          this.markDirty();
        },
        onToggleMute: () => {
          sfx.setMuted(!sfx.isMuted());
          this.showToast(sfx.isMuted() ? '🔇 音效已静音' : '🔊 音效已开启');
          this.markDirty();
        },
        onOpenPrivacy: () => {
          void platform.openPrivacyContract().then((openedNative) => {
            if (!openedNative && this.modal.kind === 'lobby') {
              this.modal = { kind: 'privacy', returnTo: 'lobby' };
              this.markDirty();
            }
          });
        },
      }
    );
  }

  // ==================== SCREEN 2: COMBAT MINIMALIST PORTRAIT HUD ====================

  private paintCombatHud(ctx: CanvasRenderingContext2D): void {
    const f = this.frame;
    const hud = this.hud;
    const x0 = f.frameX + 10;
    const w = f.frameW - 20;
    const yTop = f.safeTop + 2;

    // 0. Feather-Light Edge Contrast Strips + Dynamic Combat Mood Peripheral Aura (keeps 3D battlefield crystal bright!)
    ctx.save();
    const topV = ctx.createLinearGradient(0, 0, 0, f.safeTop + 86);
    topV.addColorStop(0, 'rgba(6, 18, 26, 0.36)');
    topV.addColorStop(1, 'rgba(6, 18, 26, 0)');
    ctx.fillStyle = topV;
    ctx.fillRect(f.frameX, 0, f.frameW, f.safeTop + 86);

    const botV = ctx.createLinearGradient(0, f.viewH - f.safeBottom - 92, 0, f.viewH);
    botV.addColorStop(0, 'rgba(6, 18, 26, 0)');
    botV.addColorStop(1, 'rgba(6, 18, 26, 0.32)');
    ctx.fillStyle = botV;
    ctx.fillRect(f.frameX, f.viewH - f.safeBottom - 92, f.frameW, f.safeBottom + 92);

    const gateRatio = hud ? hud.gateHp / Math.max(1, hud.gateMaxHp) : 1;
    const ultGlow = Boolean(hud && hud.ultimateActiveLeft > 0);
    const dangerGlow = gateRatio < 0.3 || Boolean(hud?.boss && hud.boss.phase === 2);
    if (ultGlow || dangerGlow) {
      const cx = f.frameX + f.frameW * 0.5;
      const cy = f.viewH * 0.5;
      const rOuter = Math.max(f.frameW, f.viewH) * 0.62;
      const aura = ctx.createRadialGradient(cx, cy, rOuter * 0.48, cx, cy, rOuter);
      aura.addColorStop(0, 'rgba(0,0,0,0)');
      aura.addColorStop(1, ultGlow ? 'rgba(250, 204, 21, 0.24)' : 'rgba(220, 38, 38, 0.26)');
      ctx.fillStyle = aura;
      ctx.fillRect(f.frameX, 0, f.frameW, f.viewH);
    }
    ctx.restore();

    // 1. Top Golden XP Bar (strictly constrained left of WeChat top-right system capsule!)
    const xpRatio = hud ? hud.xp / Math.max(1, hud.xpNext) : 0;
    const realmLabel = hud ? `${hud.realmName} · ${hud.level}重` : '炼气一层 · 1重';
    const xpW = Math.max(120, Math.min(w, f.menuButtonRight - x0));
    drawProgressBar(ctx, x0, yTop, xpW, 14, xpRatio, '#d49b38', '#fef08a', realmLabel);

    // 2. Top Controls Row: Pause | 1×/2× Speed | Wave Pill | Lobby Shortcut (hidden during First-180s Zero-Lobby run!)
    const isFirstRun = sectMeta.getProfile().runsPlayed === 0;
    const rowY = yTop + 19;
    drawButton(ctx, this.hits, {
      id: 'hud_pause',
      x: x0,
      y: rowY,
      w: 34,
      h: 30,
      label: '⏸',
      variant: 'ghost',
      fontSize: 13,
      radius: 10,
      pressed: this.pressedId === 'hud_pause',
      onClick: () => {
        this.engine?.setPaused(true);
        this.modal = { kind: 'pause' };
        this.markDirty();
      },
    });

    const is2x = Boolean(hud?.speed2x);
    drawButton(ctx, this.hits, {
      id: 'hud_speed',
      x: x0 + 39,
      y: rowY,
      w: 44,
      h: 30,
      label: is2x ? '2倍' : '1倍',
      variant: is2x ? 'gold' : 'jade',
      fontSize: 11.5,
      radius: 10,
      pressed: this.pressedId === 'hud_speed',
      onClick: () => {
        this.engine?.setSpeed2x(!is2x);
        this.showToast(!is2x ? '⚡ 已开启二倍速极速割草！' : '已恢复常规战速');
        this.markDirty();
      },
    });

    // Right-side Lobby quick-home button (hidden on First Run to protect 180s onboarding flow; Pause menu still has exit!)
    const homeW = isFirstRun ? 0 : 54;
    const homeX = Math.min(x0 + w - homeW, f.menuButtonRight - homeW);
    if (!isFirstRun) {
      drawButton(ctx, this.hits, {
        id: 'hud_home',
        x: homeX,
        y: rowY,
        w: homeW,
        h: 30,
        label: '🏠大厅',
        variant: 'ghost',
        fontSize: 11,
        radius: 10,
        pressed: this.pressedId === 'hud_home',
        onClick: () => this.openLobby(),
      });
    }

    // Center Wave & Remaining Enemies Pill
    const waveX = x0 + 88;
    const waveW = Math.max(100, homeX - waveX - (isFirstRun ? 2 : 6));
    const waveTxt = hud
      ? hud.endlessMode
        ? `无尽第${hud.wave}波 · 妖${hud.enemyCount}`
        : `第${hud.wave}/${hud.totalWaves}波 · 妖${hud.enemyCount}`
      : '第1/5波 · 妖潮来袭';
    drawPillBadge(ctx, waveX, rowY, waveW, 30, waveTxt, '#fff3c4', 'rgba(8, 28, 36, 0.88)');

    // 3. Route A Unified Single HP Bar: 「⛩️ 护山气血」 (full-width high-clarity gauge!)
    const hpY = rowY + 35;
    const gatePct = hud ? hud.gateHp / Math.max(1, hud.gateMaxHp) : 1;
    const lowHp = gatePct < 0.3;
    drawProgressBar(
      ctx,
      x0,
      hpY,
      w,
      18,
      gatePct,
      lowHp ? '#b91c1c' : '#0284c7',
      lowHp ? '#fb7185' : '#38e8d8',
      `⛩️ 护山气血 ${Math.max(0, Math.ceil(hud?.gateHp ?? 100))}/${Math.ceil(hud?.gateMaxHp ?? 100)}`
    );

    // Compact KPI strip: Spirit Stones + Kills + Causal Combo
    const kpiY = hpY + 23;
    const stones = hud?.spiritStones ?? sectMeta.getProfile().spiritStones;
    const kills = hud?.kills ?? 0;
    const combo = hud?.causalCombo ?? 0;
    drawPillBadge(ctx, x0, kpiY, 94, 22, formatChineseNumber(stones), '#fde68a', 'rgba(6, 22, 28, 0.82)', 'icon_spirit_stone');
    drawPillBadge(ctx, x0 + 99, kpiY, 84, 22, `⚔️ 斩${kills}`, '#9efcf0', 'rgba(6, 22, 28, 0.82)');
    if (combo > 0) {
      drawPillBadge(
        ctx,
        x0 + 188,
        kpiY,
        Math.min(118, x0 + w - (x0 + 188)),
        22,
        `☯ 因果×${combo}`,
        '#f472b6',
        'rgba(34, 14, 42, 0.86)'
      );
    }

    // 4. Dynamic Boss HP + Shield Bar + Counter-Loan Ad Strip
    let topDynamicBottomY = kpiY + 28;
    const focus = hud?.focusTarget ?? null;
    if (hud?.boss) {
      const b = hud.boss;
      const bMeta = ELEMENT_META[b.element];
      const wMeta = ELEMENT_META[b.weakness];
      const bossY = topDynamicBottomY;
      const hasShield = b.shield > 0;
      const showLoan = hasShield && this.canUseRunAd('counter_boss_loan');
      const boxH = showLoan ? 80 : hasShield ? 56 : 50;
      drawJadePanel(ctx, x0, bossY, w, boxH, 12, bMeta.cssColor, 0.9);

      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `800 12.5px ${UI_FONT}`;
      ctx.fillStyle = '#fff5cc';
      const focusBossTag = focus?.isBoss ? ' 🎯集火' : '';
      ctx.fillText(
        `${bMeta.icon} ${b.name}${b.phase === 2 ? '·狂暴' : ''}${b.stunned ? '（破盾虚弱）' : ''}${focusBossTag}`,
        x0 + 10,
        bossY + 14
      );
      ctx.textAlign = 'right';
      ctx.font = `700 11px ${UI_FONT}`;
      ctx.fillStyle = focus?.isBoss ? '#fde047' : wMeta.cssColor;
      ctx.fillText(
        focus?.isBoss ? `易伤+18% · 破盾+25%` : `弱点：${wMeta.icon}${wMeta.label} ×300%`,
        x0 + w - 10,
        bossY + 14
      );
      ctx.restore();

      drawProgressBar(ctx, x0 + 10, bossY + 25, w - 20, 12, b.hp / Math.max(1, b.maxHp), '#b91c1c', '#fb7185');
      if (hasShield) {
        drawProgressBar(
          ctx,
          x0 + 10,
          bossY + 40,
          w - 20,
          8,
          b.shield / Math.max(1, b.maxShield),
          '#0284c7',
          '#7dd3fc'
        );
        if (this.canUseRunAd('counter_boss_loan')) {
          drawButton(ctx, this.hits, {
            id: 'hud_boss_counter',
            x: x0 + 10,
            y: bossY + 52,
            w: w - 20,
            h: 24,
            label: `观礼借【${wMeta.label}系克制神通】极速破盾`,
            atlasIcon: 'icon_ad_seal',
            variant: 'gold',
            fontSize: 11,
            radius: 8,
            pressed: this.pressedId === 'hud_boss_counter',
            onClick: () => {
              void this.handleBossCounterLoan(b.weakness);
            },
          });
        }
      }
      topDynamicBottomY = bossY + boxH + 6;
    }

    // 4B. Route A Focus Target Lock Strip (+18% Vulnerability visual feedback; auto-omitted when already merged into Boss bar)
    if (focus && !focus.isBoss) {
      const fY = topDynamicBottomY;
      const fW = Math.min(w, 232);
      const fLabel =
        focus.mode === 'point'
          ? `🎯 集火阵眼 · 区域易伤+18% (${Math.ceil(focus.timeLeft)}秒)`
          : `🎯 集火 ${focus.name} · 易伤+18%`;
      drawProgressBar(
        ctx,
        x0,
        fY,
        fW,
        18,
        focus.mode === 'point' ? Math.min(1, focus.timeLeft / 5.0) : focus.hpRatio,
        '#d97706',
        '#fde047',
        fLabel,
        'rgba(18, 14, 6, 0.88)',
        'rgba(250, 204, 21, 0.82)'
      );
      this.hits.push({
        id: 'hud_focus_clear',
        x: x0,
        y: fY,
        w: fW,
        h: 20,
        onClick: () => {
          this.engine?.clearFocusTarget();
          this.markDirty();
        },
      });
    }

    // 5. Bottom Comfort Zone: Active Skill Strip (Left) + Thumb Action Arc (Right)
    const botY = f.viewH - f.safeBottom - 10;

    // Bottom-Left: Unlocked Skill Icons Strip (sized so all 5 slots incl. custom Dao spell fit cleanly on 375/390/1280px!)
    const slots = (hud?.slots ?? []).filter((s) => s.unlocked).slice(0, 5);
    const slotSize = w < 365 ? 34 : 36;
    const slotGap = 4;
    const slotStartY = botY - slotSize;
    const rightClusterLeft = x0 + w - 138;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      const sx = x0 + i * (slotSize + slotGap);
      if (sx + slotSize > rightClusterLeft) break;
      const el = ELEMENT_META[s.element];
      const cdRatio = Math.max(0, Math.min(1, s.cooldownRatio));

      ctx.save();
      traceRoundRect(ctx, sx, slotStartY, slotSize, slotSize, 10);
      ctx.fillStyle = 'rgba(8, 26, 34, 0.88)';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = el.cssColor;
      ctx.stroke();

      if (cdRatio > 0.02) {
        const ch = slotSize * cdRatio;
        traceRoundRect(ctx, sx, slotStartY + (slotSize - ch), slotSize, ch, 8);
        ctx.fillStyle = 'rgba(2, 8, 12, 0.62)';
        ctx.fill();
      }

      const atlasKey = CORE_SKILL_ATLAS_ICONS[s.slotKey];
      const icSz = slotSize - 8;
      const drewAtlas =
        atlasKey !== undefined &&
        drawUiAtlasSprite(ctx, atlasKey, sx + 4, slotStartY + 1, icSz, icSz);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (!drewAtlas) {
        ctx.font = `700 17px ${UI_FONT}`;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(CORE_SKILL_ICONS[s.slotKey] ?? el.icon, sx + slotSize * 0.5, slotStartY + slotSize * 0.44);
      }
      ctx.font = `800 9px ${UI_FONT}`;
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(4, 12, 16, 0.92)';
      ctx.strokeText(`${s.level}阶`, sx + slotSize * 0.5, slotStartY + slotSize - 6);
      ctx.fillStyle = '#fde68a';
      ctx.fillText(`${s.level}阶`, sx + slotSize * 0.5, slotStartY + slotSize - 6);
      ctx.restore();
    }

    // Active Dual-Spell Fusions Strip (above bottom-left skill dock — rewards v0.20 76%+ fusion reachability!)
    const activeFusions = hud?.activeFusions ?? [];
    if (activeFusions.length > 0) {
      let fx = x0;
      const fy = slotStartY - 24;
      for (let i = 0; i < Math.min(2, activeFusions.length); i++) {
        const fu = activeFusions[i];
        const fw = Math.min(108, rightClusterLeft - fx - 4);
        if (fw < 54) break;
        drawPillBadge(ctx, fx, fy, fw, 19, `${fu.icon}${fu.name}`, fu.accent || '#fde047', 'rgba(28, 16, 6, 0.92)');
        fx += fw + 4;
      }
    } else if ((hud?.wave ?? 1) === 1 && (hud?.kills ?? 0) < 16) {
      // Brief Wave-1 Route A one-hand tip (auto-fades once player gets going — crisp agency cue!)
      ctx.save();
      ctx.font = `700 10.5px ${UI_FONT}`;
      ctx.fillStyle = 'rgba(253, 230, 138, 0.92)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText('🎯 点妖魔集火（易伤+18%）· 亮金按 ⚡ 破招', x0 + 2, slotStartY - 6);
      ctx.restore();
    }

    // Bottom-Right: Route A 3 Ergonomic Golden Lotus Rings (剑仙真身 / 拖放落塔 / 剑意破招)
    const rightEdge = x0 + w;
    const ultPct = Math.max(0, Math.min(100, Math.round(hud?.ultimateCharge ?? 0)));
    const ultReady = ultPct >= 100;
    const ultR = 32;
    const ultCx = rightEdge - ultR - 2;
    const ultCy = botY - ultR - 2;
    drawCircleActionButton(ctx, this.hits, {
      id: 'hud_ult',
      cx: ultCx,
      cy: ultCy,
      r: ultR,
      icon: '☯',
      atlasIcon: 'icon_ultimate',
      label: ultReady ? '真身!' : `${ultPct}%`,
      accent: ultReady ? '#fde047' : '#38e8d8',
      fillRatio: ultPct / 100,
      activeGlow: ultReady,
      pressed: this.pressedId === 'hud_ult',
      onClick: () => {
        if (!ultReady) {
          this.showToast(`☯ 太极剑心蓄能 ${ultPct}%，蓄满即可释放剑仙真身！`);
          return;
        }
        this.engine?.triggerUltimate();
      },
    });

    // Tower Drag-or-Tap Ring + Cycle Tower Pill (P0-2 + P1-1 + v0.20 18s live recharge ring!)
    const towerCharges = hud?.towerCharges ?? 0;
    const towerMaxCharges = hud?.towerMaxCharges ?? 3;
    const towerRechRatio = hud?.towerRechargeRatio ?? 1;
    const towerRechSec = hud?.towerRechargeSecLeft ?? 0;
    const unlockedTowers = hud?.unlockedTowers ?? [];
    const showTowerCluster = !hud?.towerSealed && (towerCharges > 0 || unlockedTowers.length > 0);
    const activeTowerSpec = TOWER_CATALOG[hud?.selectedTowerKind ?? 'thunder_pagoda'] ?? TOWER_CATALOG.thunder_pagoda;
    const towR = 27;
    const towCx = rightEdge - towR - 4;
    const towCy = ultCy - ultR - towR - 14;
    if (showTowerCluster) {
      const isRecharging = towerCharges < towerMaxCharges && towerRechSec > 0;
      drawCircleActionButton(ctx, this.hits, {
        id: 'hud_tower',
        cx: towCx,
        cy: towCy,
        r: towR,
        icon: activeTowerSpec.icon,
        label: towerCharges > 0 ? '拖放塔' : isRecharging ? `${towerRechSec}秒蓄塔` : '拖放塔',
        accent: '#c084fc',
        fillRatio: isRecharging ? towerRechRatio : 1,
        showArcWhenDisabled: true,
        badgeText: `${towerCharges}/${towerMaxCharges}`,
        disabled: towerCharges <= 0 || Boolean(hud?.towerSealed),
        pressed: this.pressedId === 'hud_tower',
        onClick: () => {
          this.engine?.triggerDeployTower();
        },
      });
      if (unlockedTowers.length >= 2) {
        drawButton(ctx, this.hits, {
          id: 'hud_tower_cycle',
          x: towCx - towR - 58,
          y: towCy - 14,
          w: 52,
          h: 28,
          label: '⇄切塔',
          variant: 'jade',
          fontSize: 10.5,
          radius: 14,
          pressed: this.pressedId === 'hud_tower_cycle',
          onClick: () => {
            this.engine?.cycleTowerKind();
          },
        });
      }
    }

    // Sword-Intent Parry Wave Ring (left of Ultimate — erupts gold-amber glow when Perfect Parry window opens!)
    const dashCd = hud?.dashCooldownRatio ?? 0;
    const parryDanger = Boolean(hud?.parryDangerActive) && dashCd <= 0.01;
    const dashR = 27;
    const dashCx = ultCx - ultR - dashR - 14;
    const dashCy = botY - dashR - 4;
    drawCircleActionButton(ctx, this.hits, {
      id: 'hud_dash',
      cx: dashCx,
      cy: dashCy,
      r: dashR,
      icon: '⚡',
      atlasIcon: 'icon_parry',
      label: parryDanger ? '反斩!' : '破招',
      accent: parryDanger ? '#fbbf24' : '#67e8f9',
      fillRatio: 1 - dashCd,
      activeGlow: parryDanger,
      glowColor: 'rgba(251, 146, 60, 0.52)',
      pressed: this.pressedId === 'hud_dash',
      onClick: () => {
        this.engine?.triggerDash();
      },
    });

    // Compact Dao Pavilion quick button (P1-1: hidden on First Run so novices stay in core 180s flow without modal interruption!)
    const freeForges = hud?.freeForgesLeft ?? 0;
    if (!isFirstRun) {
      drawButton(ctx, this.hits, {
        id: 'hud_dao',
        x: rightEdge - 78,
        y: (showTowerCluster ? towCy - towR : ultCy - ultR) - 42,
        w: 76,
        h: 30,
        label: freeForges > 0 ? `☯ 参悟×${freeForges}` : '☯ 参悟',
        variant: freeForges > 0 ? 'gold' : 'jade',
        fontSize: 11.5,
        radius: 15,
        redDot: freeForges,
        pressed: this.pressedId === 'hud_dao',
        onClick: () => {
          this.engine?.setPaused(true);
          this.modal = { kind: 'dao', returnTo: 'none' };
          this.markDirty();
        },
      });
    }
  }

  private paintToast(ctx: CanvasRenderingContext2D): void {
    const f = this.frame;
    const tw = Math.min(f.frameW - 36, Math.max(180, this.toastText.length * 13 + 34));
    const th = 34;
    const tx = Math.round(f.frameX + (f.frameW - tw) * 0.5);
    // Strictly clear above hud_dao (viewH - safeBottom - 182) in combat, and below WeChat capsule (menuButtonBottom + 6) in lobby/modals!
    const ty =
      this.modal.kind === 'none'
        ? Math.round(f.viewH - f.safeBottom - 232)
        : Math.round(f.menuButtonBottom + 6);

    ctx.save();
    traceRoundRect(ctx, tx, ty, tw, th, 17);
    ctx.fillStyle = 'rgba(7, 24, 32, 0.94)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
    ctx.stroke();

    ctx.font = `800 12.5px ${UI_FONT}`;
    ctx.fillStyle = '#fff5cc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateText(ctx, this.toastText, tw - 20), tx + tw * 0.5, ty + th * 0.52);
    ctx.restore();
  }

  // ==================== ACTIONS & AD FLOWS ====================

  private canUseRunAd(placement: AdPlacement): boolean {
    if (!canUseNativeAd(placement)) return false;
    const maxPerRun = AD_PLACEMENT_SPECS[placement].perRunCap;
    if (maxPerRun === undefined) return true;
    return (this.runAdCounts[placement] ?? 0) < maxPerRun;
  }

  private recordRunAd(placement: AdPlacement): void {
    this.runAdCounts[placement] = (this.runAdCounts[placement] ?? 0) + 1;
    progression.syncDailyAdProgress();
  }

  private launchStageWithStamina(stageId: string): void {
    if (this.adInFlight) return;
    const profile = sectMeta.getProfile();
    const isCh1 = stageId === STAGE_CATALOG[0].id;
    const res = staminaPatrol.consumeForRun(profile.runsPlayed, isCh1);
    if (!res.allowed) {
      this.showToast(
        this.modal.kind === 'lobby'
          ? '🫧 灵气不足！点击顶部灵气栏 📺+ 可观礼补给 +15 灵气'
          : '🫧 灵气不足！返回大厅点击顶部灵气栏 📺+ 可观礼补给 +15 灵气'
      );
      this.markDirty();
      return;
    }
    this.cancelActivePointer();
    this.runAdCounts = {};
    this.modal = { kind: 'none' };
    this.engine?.startStage(stageId);
    this.markDirty();
  }

  private handleUpgradeTalent(id: SectTalentId): void {
    const res = sectMeta.upgradeTalent(id);
    if (!res.ok) {
      this.showToast(res.reason === 'max_level' ? '✨ 该灵脉已达圆满重数！' : '💎 灵石不足，斩妖或领取闭关可得！');
      return;
    }
    sfx.playBreakthrough();
    computeAllMetaBonuses();
    this.engine?.applyLiveSectBonuses();
    this.showToast(`⚡ 灵脉强化成功！升至第 ${res.newLevel} 重！`);
    this.markDirty();
  }

  private async handleRefillStaminaAd(): Promise<void> {
    if (this.adInFlight) return;
    const st = staminaPatrol.getStaminaSnapshot();
    if (st.adRefillsLeft <= 0 || !canUseNativeAd('stamina_refill')) {
      this.showToast('今日灵气观礼补给已达上限，每6分钟自动恢复1点');
      return;
    }
    this.adInFlight = true;
    this.markDirty();
    try {
      const ok = await platform.showRewardedAd('stamina_refill', getStaminaRefillTip());
      if (!ok) return;
      progression.syncDailyAdProgress();
      const r = staminaPatrol.claimAdRefill();
      if (r.ok) {
        sfx.playBreakthrough();
        this.showToast(`🫧 灵气充盈！获得 +${STAMINA_AD_REFILL_AMOUNT} 灵气`);
      }
      this.markDirty();
    } finally {
      this.adInFlight = false;
      this.markDirty();
    }
  }

  private async handleRerollUpgrades(curChoices: UpgradeSpec[]): Promise<void> {
    if (!this.engine || this.adInFlight || this.modal.kind !== 'levelup') return;
    const hasFree = this.engine.getFreeRerollsLeft() > 0;
    if (!hasFree) {
      if (!this.canUseRunAd('reroll_upgrades')) {
        this.showToast('本局观礼换批次数已达上限，请直接择一突破');
        return;
      }
      this.adInFlight = true;
      this.markDirty();
      try {
        const ok = await platform.showRewardedAd('reroll_upgrades', '观礼换一批境界突破神通');
        if (!ok || this.modal.kind !== 'levelup' || this.modal.choices !== curChoices) return;
        this.recordRunAd('reroll_upgrades');
      } finally {
        this.adInFlight = false;
        this.markDirty();
      }
    }
    const fresh = this.engine.rerollUpgrades(
      curChoices.map((c) => c.id),
      hasFree
    );
    if (fresh.length > 0 && this.modal.kind === 'levelup' && this.modal.choices === curChoices) {
      this.modal = { kind: 'levelup', choices: fresh };
      this.showToast('🎲 已推演一批全新境界神通！');
      this.markDirty();
    }
  }

  private async handleTakeAllUpgrades(curChoices: UpgradeSpec[]): Promise<void> {
    if (!this.engine || this.adInFlight || this.modal.kind !== 'levelup') return;
    if (!this.canUseRunAd('take_all_upgrades')) return;
    this.adInFlight = true;
    this.markDirty();
    try {
      const ok = await platform.showRewardedAd('take_all_upgrades', '看广告全都要：同时领悟全部 3 项神通');
      if (!ok || this.modal.kind !== 'levelup' || this.modal.choices !== curChoices) return;
      this.recordRunAd('take_all_upgrades');
      sfx.playBreakthrough();
      this.modal = { kind: 'none' };
      this.engine.applyAllUpgrades(curChoices);
      this.engine.setPaused(false);
      this.showToast('🔥 三项神通全部收入囊中！');
      this.markDirty();
    } finally {
      this.adInFlight = false;
      this.markDirty();
    }
  }

  private async handleBossCounterLoan(weakness: ElementType): Promise<void> {
    if (!this.engine || this.adInFlight || !this.canUseRunAd('counter_boss_loan')) return;
    const wMeta = ELEMENT_META[weakness];
    this.adInFlight = true;
    this.engine.setPaused(true);
    this.markDirty();
    try {
      const ok = await platform.showRewardedAd('counter_boss_loan', `临阵借用【${wMeta.label}系克制神通】极速破盾`);
      if (!ok || this.modal.kind !== 'none') return;
      this.recordRunAd('counter_boss_loan');
      const spell = getBossCounterDaoSpell(weakness);
      this.engine.equipCustomSpell(spell, true);
      sfx.playBreakthrough();
      this.showToast(`🔥 已借用【${spell.name}】破除大妖护盾！`);
      this.markDirty();
    } finally {
      this.adInFlight = false;
      if (this.modal.kind === 'none') {
        this.engine.setPaused(false);
      }
      this.markDirty();
    }
  }

  private async handleReviveAd(): Promise<void> {
    if (!this.engine || this.adInFlight || this.modal.kind !== 'gameover') return;
    if (this.modal.doubled || !this.canUseRunAd('tribulation_revive')) return;
    this.adInFlight = true;
    this.markDirty();
    try {
      const ok = await platform.showRewardedAd('tribulation_revive', '天劫清屏 + 山门与修士回满血继续割草');
      if (!ok || this.modal.kind !== 'gameover' || this.modal.doubled) return;
      this.recordRunAd('tribulation_revive');
      this.modal = { kind: 'none' };
      this.engine.reviveWithTribulationClear();
      this.showToast('⚡ 天劫降世清屏，山门与修士已回满血！');
      this.markDirty();
    } finally {
      this.adInFlight = false;
      this.markDirty();
    }
  }

  private async handleSettlementDoubleStones(expectedKind: 'victory' | 'gameover'): Promise<void> {
    if (this.adInFlight || this.modal.kind !== expectedKind || this.modal.doubled) return;
    const amt = this.modal.kind === 'victory' ? this.modal.info.earnedStones : this.modal.earnedStones;
    if (amt <= 0 || !canUseNativeAd('double_spirit_stones')) return;
    this.adInFlight = true;
    this.markDirty();
    try {
      const ok = await platform.showRewardedAd('double_spirit_stones', `看广告双倍领取本局灵石 +💎 ${amt}`);
      if (!ok || this.modal.kind !== expectedKind || this.modal.doubled) return;
      progression.syncDailyAdProgress();
      sectMeta.grantStones(amt);
      this.modal = { ...this.modal, doubled: true };
      sfx.playBreakthrough();
      this.showToast(`💎 灵石翻倍成功！额外获得 +${amt} 灵石！`);
      this.markDirty();
    } finally {
      this.adInFlight = false;
      this.markDirty();
    }
  }

  private async handleVictoryDoubleStones(): Promise<void> {
    await this.handleSettlementDoubleStones('victory');
  }

  private async handleGameOverDoubleStones(): Promise<void> {
    await this.handleSettlementDoubleStones('gameover');
  }

  private getLobbyFreeForgesLeft(): number {
    const usedDate = platform.getStorage<string>(LOBBY_FREE_FORGE_DATE_KEY, '');
    return usedDate === getLocalDateKey() ? 0 : 1;
  }

  private consumeLobbyFreeForge(): void {
    platform.setStorage(LOBBY_FREE_FORGE_DATE_KEY, getLocalDateKey());
  }

  private async handleDaoForge(
    form: DaoFormSealId,
    element: ElementType,
    intent: DaoIntentSealId,
    returnTo: 'lobby' | 'none'
  ): Promise<void> {
    if (this.adInFlight || this.modal.kind !== 'dao') return;
    const hasFree =
      returnTo === 'lobby'
        ? this.getLobbyFreeForgesLeft() > 0
        : (this.engine?.getFreeForgesLeft() ?? 0) > 0;
    if (!hasFree) {
      if (!canUseNativeAd('ai_forge_spell')) {
        this.showToast('今日参悟观礼次数已达上限');
        return;
      }
      this.adInFlight = true;
      this.markDirty();
      try {
        const ok = await platform.showRewardedAd('ai_forge_spell', '开炉参悟并装备专属自创神通');
        if (!ok || this.modal.kind !== 'dao') return;
        progression.syncDailyAdProgress();
      } finally {
        this.adInFlight = false;
        this.markDirty();
      }
    } else if (returnTo === 'lobby') {
      this.consumeLobbyFreeForge();
    } else {
      this.engine?.consumeFreeForge();
    }
    const res = compileDaoAssembly({ form, element, intent });
    // Persist forged spell in Codex & pin when forged in Lobby (do NOT mutate paused Lobby diorama spellSlots!)
    const saved = spellCodex.saveSpell(res.spell);
    if (returnTo === 'lobby') {
      if (saved) spellCodex.setPinnedSpell(saved.id);
    } else {
      this.engine?.equipCustomSpell(res.spell, true);
    }
    sfx.playBreakthrough();
    this.showToast(
      res.matchedRecipe
        ? `🌟 破封秘传绝学《${res.spell.name}》并已装备！`
        : `✨ 参悟神通《${res.spell.name}》并已装备！`
    );
    this.modal = returnTo === 'lobby' ? { kind: 'lobby' } : { kind: 'none' };
    if (returnTo === 'none') this.engine?.setPaused(false);
    this.markDirty();
  }

  // ==================== WEB PREVIEW SIMULATED AD OVERLAY ====================

  private openSimulatedAd(rewardLabel: string): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      if (this.adSim) {
        resolve(false);
        return;
      }
      this.adSim = {
        rewardLabel,
        secondsLeft: 2,
        timerId: null,
        resolve,
      };
      this.adSim.timerId = setInterval(() => {
        if (!this.adSim) return;
        this.adSim.secondsLeft = Math.max(0, this.adSim.secondsLeft - 1);
        this.markDirty();
        if (this.adSim.secondsLeft <= 0 && this.adSim.timerId) {
          clearInterval(this.adSim.timerId);
          this.adSim.timerId = null;
        }
      }, 1000);
      this.markDirty();
    });
  }

  private finishSimulatedAd(completed: boolean): void {
    const sim = this.adSim;
    if (!sim) return;
    if (sim.timerId) clearInterval(sim.timerId);
    this.adSim = null;
    this.markDirty();
    sim.resolve(completed);
  }

  public dispose(): void {
    this.unsubResize?.();
    this.unsubResize = null;
    this.unsubUiAssets?.();
    this.unsubUiAssets = null;
    disposeSplashKeyartImage();
    if (this.adSim?.timerId) clearInterval(this.adSim.timerId);
    this.uiTex.dispose();
    this.uiMat.dispose();
    this.uiMesh.geometry.dispose();
  }
}
