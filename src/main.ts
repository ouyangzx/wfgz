import './style.css';
import './commercial.css';
import { analytics } from './platform/analytics';
import { platform } from './platform/minigame';
import { isAdFreeCardActive } from './platform/monetizationConfig';
import { spellCodex } from './xianxia/core/codex';
import { getStageSpec } from './xianxia/content/enemies';
import { feelTelemetry } from './xianxia/core/feelTelemetry';
import { decodeSpellSeed, parseLaunchSpellShare } from './xianxia/core/seedCodec';
import { sectMeta } from './xianxia/core/sectMeta';
import type { RunMode } from './xianxia/core/types';
import { progression } from './xianxia/meta/progression';
import { Xianxia3DEngine } from './xianxia/engine';
import { XianxiaUiController } from './xianxia/ui';
import { CommercialUiController } from './xianxia/uiCommercial';

const SPEED_2X_STORAGE_KEY = 'wanfa_speed2x_unlocked_v1';

function bootstrap(): void {
  const bootStart = Date.now();
  const glCanvas = document.getElementById('gl-canvas') as HTMLCanvasElement | null;
  const hudCanvas = document.getElementById('hud-canvas') as HTMLCanvasElement | null;
  const uiLayer = document.getElementById('ui-layer') as HTMLElement | null;

  if (!glCanvas || !hudCanvas || !uiLayer) {
    throw new Error('Missing #gl-canvas, #hud-canvas, or #ui-layer');
  }

  let engine: Xianxia3DEngine | undefined;
  let commercialUi: CommercialUiController | undefined;
  let speed2xUnlocked =
    isAdFreeCardActive() || platform.getStorage<boolean>(SPEED_2X_STORAGE_KEY, false);
  let speed2xEnabled = false;

  const launchDungeonRun = (mode: 'mine' | 'tower' | 'boss_trial' | 'weekly_trial', floor?: number) => {
    ui.hideStartScreen();
    ui.closeModal(false);
    engine?.startDungeon(mode, floor);
    if (speed2xEnabled) {
      engine?.setSpeed2x(true);
    }
  };

  const ui = new XianxiaUiController(uiLayer, {
    onStartStage: (stageId) => {
      engine?.startStage(stageId);
      if (speed2xEnabled) {
        engine?.setSpeed2x(true);
      }
    },
    onStartDungeon: launchDungeonRun,
    onApplyStageFork: (forkId) => engine?.applyStageFork(forkId),
    getLastBossContext: () => engine?.getLastBossContext() ?? {},
    onCastSlot: (slotKey) => engine?.triggerManualSpell(slotKey),
    onDash: () => engine?.triggerDash(),
    onDeployTower: () => engine?.triggerDeployTower(),
    onCycleTower: () => {
      engine?.cycleTowerKind();
    },
    onSelectDantianCircuit: (id) => {
      engine?.selectDantianCircuit(id);
    },
    getDantianCircuitId: () => engine?.getDantianCircuitSnapshot().activeId ?? 'sword_fire_cycle',
    onTriggerUltimate: () => engine?.triggerUltimate(),
    onContinueEndless: () => engine?.continueEndless(),
    onApplyBranchEvolution: (slotKey, branchId) => engine?.applyBranchEvolution(slotKey, branchId),
    onToggleSpeed2x: async () => {
      if (!speed2xUnlocked) {
        const allow = platform.canShowAd('speed_boost_2x');
        if (!allow.allowed) {
          ui.showToast('今日二倍极速观礼次数已达上限，请明日再来！');
          return;
        }
        engine?.setPaused(true);
        const ok = await platform.showRewardedAd('speed_boost_2x', '激活整局二倍极速割草体验');
        engine?.setPaused(false);
        if (!ok) return;
        progression.syncDailyAdProgress();
        speed2xUnlocked = true;
        platform.setStorage(SPEED_2X_STORAGE_KEY, true);
        speed2xEnabled = true;
        engine?.setSpeed2x(true);
        ui.showToast('🚀 已开启二倍极速割草并永久记录本机偏好！');
        return;
      }
      speed2xEnabled = !speed2xEnabled;
      engine?.setSpeed2x(speed2xEnabled);
    },
    onToggleAutoPilot: () => {
      if (!engine) return false;
      const next = !engine.isAutoPilotEnabled();
      engine.setAutoPilot(next);
      return next;
    },
    isAutoPilotEnabled: () => engine?.isAutoPilotEnabled() ?? false,
    onBeginTowerDrag: (x, y) => engine?.beginTowerDrag(x, y) ?? false,
    onUpdateTowerDrag: (x, y) => engine?.updateTowerDrag(x, y),
    onCommitTowerDrag: (x, y, wasDragged) => engine?.commitTowerDrag(x, y, wasDragged) ?? false,
    onCancelTowerDrag: () => engine?.cancelTowerDrag(),
    onClearFocusTarget: () => engine?.clearFocusTarget(),
    onRestart: () => {
      if (!engine) return;
      const mode = engine.getRunMode();
      if (mode === 'tower') {
        const floor = engine.getTowerFloor();
        launchDungeonRun('tower', floor);
        ui.showToast(`🗼 重新挑战通天剑塔 第 ${floor} 层！`);
        return;
      }
      if (mode === 'weekly_trial') {
        launchDungeonRun('weekly_trial');
        ui.showToast('⚡ 重新开启本周天劫周赛冲榜！');
        return;
      }
      if (mode === 'boss_trial') {
        engine.setPaused(true);
        ui.openStartScreen();
        ui.showToast('👹 妖王试炼按次计数，已返回主界面！');
        return;
      }
      if (mode === 'mine') {
        engine.setPaused(true);
        ui.openStartScreen();
        ui.showToast('⛏️ 灵脉矿洞不可免费重开，已返回主界面！');
        return;
      }
      const stageId = engine.getCurrentStageId();
      const curProfile = sectMeta.getProfile();
      const curSpec = getStageSpec(stageId);
      const launchStage = () => {
        ui.hideStartScreen();
        ui.closeModal(false);
        engine?.startStage(stageId);
        if (speed2xEnabled) engine?.setSpeed2x(true);
        ui.showToast('⚔️ 新一轮渡劫守山开始！快斩妖破封新神通！');
      };
      if (commercialUi) {
        engine.setPaused(true);
        commercialUi.tryConsumeStaminaForRun(
          curProfile.runsPlayed,
          curSpec.index === 0,
          launchStage,
          () => ui.closeModal(true)
        );
      } else {
        launchStage();
      }
    },
    onPauseChange: (paused) => engine?.setPaused(paused),
    onEquipCustomSpell: (spell, preserveLevel = true) =>
      engine?.equipCustomSpell(spell, preserveLevel),
    onDevourCustomSpell: (material) => engine?.devourCustomSpell(material) ?? null,
    onInfuseSoulCore: (slotKey, material) => engine?.infuseSoulCoreToSlot(slotKey, material) ?? null,
    onApplyUpgrade: (up) => engine?.applyUpgrade(up),
    onApplyAllUpgrades: (choices) => engine?.applyAllUpgrades(choices),
    onRerollUpgrades: (excludeIds, consumeFree) => engine?.rerollUpgrades(excludeIds, consumeFree) ?? [],
    onConsumeFreeForge: () => engine?.consumeFreeForge(),
    onRevive: () => engine?.reviveWithTribulationClear(),
    onSectBonusChanged: () => {
      feelTelemetry.recordMetaUpgradeBetweenRuns();
      engine?.applyLiveSectBonuses();
    },
    onSetQualityPreset: (preset) => engine?.setQualityPreset(preset),
    getQualityPreset: () => engine?.getQualityPreset() ?? 'high',
    getCurrentStageId: () => engine?.getCurrentStageId() ?? 'stage_qingyun',
    getRunMode: (): RunMode => engine?.getRunMode() ?? 'stage',
    getTowerFloor: () => engine?.getTowerFloor() ?? 1,
    getLevel: () => engine?.getLevel() ?? 1,
    getFreeForgesLeft: () => engine?.getFreeForgesLeft() ?? 0,
    getFreeRerollsLeft: () => engine?.getFreeRerollsLeft() ?? 0,
    getUpgradeBuildState: () =>
      engine?.getUpgradeBuildState() ?? {
        level: 1,
        slotLevels: {},
        slotTrajectories: {},
        slotTriggers: {},
        pickedUpgradeIds: [],
        unlockedTowers: [],
        activeTowerCount: 0,
        dashElement: null,
        hasCustomSpell: false,
        bossWeakness: null,
        causalCount: 0,
        unlockedSlots: ['sword'],
        branches: {},
        towerSealed: false,
        activeOaths: [],
      },
    getActiveBossWeakness: () => engine?.getActiveBoss()?.weakness ?? null,
    getEquippedCustomSpell: () => engine?.getEquippedCustomSpell() ?? null,
    getUnlockedCoreSlotKeys: () => engine?.getUnlockedCoreSlotKeys() ?? ['sword'],
    getDamageBreakdown: () => engine?.getDamageBreakdown() ?? [],
  });

  engine = new Xianxia3DEngine(
    glCanvas,
    hudCanvas,
    {
      onHudUpdate: (hud) => ui.updateHud(hud),
      onLevelUpChoices: (choices, realmName, buildState, jackpot) =>
        ui.openLevelUpModal(choices, realmName, buildState, jackpot),
      onBranchEvolution: (slotKey, branches, customTitle) =>
        ui.openBranchEvolutionModal(slotKey, branches, customTitle),
      onStageForkChoices: (choices) => ui.openStageForkModal(choices),
      onBossAppear: () => {
        // Boss arrival is dramatized by #boss-alert-banner triggered in ui.updateHud.
      },
      onVictory: (info) => ui.openVictoryModal(info),
      onGameOver: (kills, wave, realmName, bossKills, maxCausalCombo, earnedStones) =>
        ui.openGameOverModal(kills, wave, realmName, bossKills, maxCausalCombo, earnedStones),
      onToast: (msg) => ui.showToast(msg),
    },
    false
  );

  commercialUi = new CommercialUiController({
    modalWrap: ui.getModalWrap(),
    onShowToast: (msg) => ui.showToast(msg),
    onBonusChanged: () => {
      feelTelemetry.recordMetaUpgradeBetweenRuns();
      engine?.applyLiveSectBonuses();
    },
    onCloseModal: () => ui.closeModal(true),
    onPauseChange: (paused) => engine?.setPaused(paused),
    onEquipCodexSpell: (spellId) => {
      const found = spellCodex.list().find((s) => s.id === spellId);
      if (found) {
        engine?.equipCustomSpell(found, true);
      }
    },
    onStartDungeon: launchDungeonRun,
    getHighestClearedStage: () => Math.max(1, sectMeta.getHighestClearedChapter()),
  });
  ui.setCommercialUi(commercialUi);

  // WeChat / URL jade scroll click-to-trial viral loop (deduplicated per session)
  const handledShareCodes = new Set<string>();
  const applyIncomingSpellShare = (queryMap: Record<string, string | undefined>): boolean => {
    const parsed = parseLaunchSpellShare(queryMap);
    if (!parsed || handledShareCodes.has(parsed.code)) return false;
    const decoded = decodeSpellSeed(parsed.code, Math.max(1, sectMeta.getProfile().bestWave));
    if (!decoded.ok) return false;
    handledShareCodes.add(parsed.code);
    spellCodex.setPendingTrialSpell(decoded.spell, parsed.inviter, decoded.code);
    const merit = spellCodex.recordPreachSuccess(parsed.inviter, decoded.code);
    const bonusTxt =
      merit.stonesGained > 0
        ? `（获传道功德 💎+${merit.stonesGained} · 🧧+${merit.talismansGained}）`
        : '';
    ui.showToast(`📜 已获道友传道玉简《${decoded.spell.name}》${bonusTxt}，点击镇守山门免费试玩！`);
    return true;
  };

  // Lifecycle pause & attribution tracking for mini-game / mobile web
  analytics.startHeartbeat(platform.kind);
  platform.onLifecycle({
    onHide: () => {
      analytics.pauseHeartbeat();
      engine?.setPaused(true);
    },
    onShow: (showQuery) => {
      analytics.resumeHeartbeat();
      const merged: Record<string, string | undefined> = {
        ...showQuery.raw,
        ...(showQuery.shareSpellCode ? { spell: showQuery.shareSpellCode } : {}),
        ...(showQuery.inviterOpenId ? { inviter: showQuery.inviterOpenId } : {}),
      };
      applyIncomingSpellShare(merged);
    },
  });

  const launchQuery = platform.getLaunchQuery();
  const initialQueryMap: Record<string, string | undefined> = {
    ...launchQuery.raw,
    ...(launchQuery.shareSpellCode ? { spell: launchQuery.shareSpellCode } : {}),
    ...(launchQuery.inviterOpenId ? { inviter: launchQuery.inviterOpenId } : {}),
  };
  if (typeof window !== 'undefined' && window.location?.search) {
    const webParams = new URLSearchParams(window.location.search);
    webParams.forEach((v, k) => {
      if (!initialQueryMap[k]) initialQueryMap[k] = v;
    });
  }
  applyIncomingSpellShare(initialQueryMap);

  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  analytics.track('app_launch', {
    duration_ms: Math.max(0, Date.now() - bootStart),
    device_tier: dpr >= 2 ? 'high' : dpr >= 1.3 ? 'medium' : 'low',
    channel: launchQuery.channel ?? 'direct',
    share_inviter: launchQuery.inviterOpenId,
    platform: platform.kind,
  });
  analytics.track('first_frame_rendered', {
    duration_ms: Math.max(0, Date.now() - bootStart),
    device_tier: dpr >= 2 ? 'high' : dpr >= 1.3 ? 'medium' : 'low',
    channel: launchQuery.channel ?? 'direct',
  });

  // Float Guochao Title & Stage Select cleanly over the live animated 3D Qingyun Courtyard
  ui.openStartScreen();
}

bootstrap();
