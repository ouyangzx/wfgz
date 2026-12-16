/**
 * Pure Canvas 2D Modal & Lobby Renderers for 《万法归宗》 Zero-DOM 9:16 Mini-Game.
 * Covers: Screen 1 (Lobby), Screen 3 (Level-up / Branch / Fork), Screen 4 (Pause / Victory / Defeat /
 * 3-Multiplier Upgrade Sheet / 3-Slot Dao Pavilion / 7-Day Sign-in / Web Preview Ad Simulator).
 */

import { platform } from '../../platform/minigame';
import { ELEMENT_META } from '../content/elements';
import { BOSS_CATALOG, STAGE_CATALOG, getStageSpec } from '../content/enemies';
import { formatChineseNumber, getPowerReadinessBadge } from '../core/balanceFormulas';
import { SECT_TALENTS, SectTalentId, sectMeta } from '../core/sectMeta';
import {
  AnySkillBranchId,
  BranchSlotKey,
  ElementType,
  QualityPreset,
  SkillBranchSpec,
  SpellSpec,
  StageForkOption,
  UpgradeBuildState,
  UpgradeSpec,
  VictorySummaryInfo,
} from '../core/types';
import {
  DaoFormSealId,
  DaoIntentSealId,
  evaluateDaoResonance,
  getDaoFormSeal,
  getDaoIntentSeal,
} from '../dao/daoRecipes';
import { daoClueStore } from '../dao/daoEngine';
import { BEAST_SPECS, BeastId, beastStore } from '../meta/beasts';
import { resolveCultivationRealm } from '../meta/cultivationRealm';
import { computeAllMetaBonuses, progression } from '../meta/progression';
import { STAMINA_AD_REFILL_AMOUNT, staminaPatrol } from '../meta/staminaPatrol';
import { sfx } from '../audio';
import {
  getBossPortraitImage,
  getBossWarningBannerImage,
  getSplashKeyartImage,
  getTitleLogoImage,
} from '../ui/uiAtlasLoader';
import {
  UI_FONT,
  UiHitRect,
  UiLayoutFrame,
  drawButton,
  drawJadePanel,
  drawPillBadge,
  drawProgressBar,
  drawWrappedText,
  traceRoundRect,
  truncateText,
} from './primitives';

export interface ModalContext {
  ctx: CanvasRenderingContext2D;
  hits: UiHitRect[];
  frame: UiLayoutFrame;
  pressedId: string | null;
}

export interface LobbyCallbacks {
  selectedStageIndex: number;
  onSelectStageDelta: (delta: number) => void;
  onStartBattle: (stageId: string) => void;
  onOpenUpgradeSheet: () => void;
  onOpenDaoPavilion: () => void;
  onOpenSevenDay: () => void;
  onClaimPatrol: () => void;
  onRefillStaminaAd: () => void;
  onClaimAdMilestone: (id: 'ad_ms_3' | 'ad_ms_6' | 'ad_ms_10') => void;
  onToggleMute: () => void;
  onOpenPrivacy: () => void;
}

export function drawLobbyScreen(mc: ModalContext, cb: LobbyCallbacks): void {
  const { ctx, hits, frame, pressedId } = mc;
  const x0 = frame.frameX + 12;
  const w = frame.frameW - 24;
  const profile = sectMeta.getProfile();
  const highestCleared = sectMeta.getHighestClearedChapter();
  const realm = resolveCultivationRealm(highestCleared);
  const meta = computeAllMetaBonuses();
  const stamina = staminaPatrol.getStaminaSnapshot();
  const patrol = staminaPatrol.getPatrolSnapshot(Math.max(1, highestCleared));
  const ms = progression.getAdMilestoneSnapshot();
  const sevenDay = progression.getSevenDaySnapshot();
  const allStages = STAGE_CATALOG;
  const maxUnlocked = Math.min(allStages.length - 1, Math.max(0, profile.unlockedStageIndex));
  const selIdx = Math.max(0, Math.min(allStages.length - 1, cb.selectedStageIndex));
  const stage = allStages[selIdx] ?? STAGE_CATALOG[0];
  const isLocked = selIdx > maxUnlocked;
  const finalBoss = BOSS_CATALOG[stage.finalBossId];
  const readiness = getPowerReadinessBadge(meta.combatPower, stage.recCombatPower);

  // Light top & bottom gradient framing so the sunlit 3D Sanctuary & Sword Immortal shine clearly in center
  const topGrad = ctx.createLinearGradient(0, 0, 0, frame.safeTop + 112);
  topGrad.addColorStop(0, 'rgba(8, 22, 30, 0.56)');
  topGrad.addColorStop(1, 'rgba(8, 22, 30, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, frame.viewW, frame.safeTop + 112);

  const botGrad = ctx.createLinearGradient(0, frame.viewH - 300, 0, frame.viewH);
  botGrad.addColorStop(0, 'rgba(8, 22, 30, 0)');
  botGrad.addColorStop(0.45, 'rgba(8, 22, 30, 0.52)');
  botGrad.addColorStop(1, 'rgba(8, 22, 30, 0.84)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, frame.viewH - 300, frame.viewW, 300);

  // ---- TOP SAFE ZONE ----
  let y = frame.safeTop + 4;
  const topBtnH = 30;
  const topAvailW = Math.max(210, Math.min(w, frame.menuButtonRight - x0));
  const stoneW = Math.min(98, Math.floor(topAvailW * 0.44));
  // Spirit Stones pill (strictly left of WeChat top-right system capsule)
  drawPillBadge(ctx, x0, y, stoneW, topBtnH, formatChineseNumber(profile.spiritStones), '#fde68a', 'rgba(8, 28, 36, 0.86)', 'icon_spirit_stone');
  // Stamina clickable pill with crisp Guochao celadon-jade ad seal (replaces raw 📺 emoji!)
  const stamX = x0 + stoneW + 6;
  const stamW = Math.min(134, Math.max(110, topAvailW - stoneW - 6));
  drawButton(ctx, hits, {
    id: 'lobby_stamina',
    x: stamX,
    y,
    w: stamW,
    h: topBtnH,
    label: `${stamina.current}/${stamina.max} 补灵`,
    atlasIcon: 'icon_ad_seal',
    variant: 'jade',
    fontSize: 11,
    radius: 15,
    pressed: pressedId === 'lobby_stamina',
    onClick: cb.onRefillStaminaAd,
  });

  // Title & Realm subtitle + Flanking Utility Buttons BELOW menuButtonBottom (never hidden on 390px WeChat!)
  y = Math.max(y + topBtnH + 8, frame.menuButtonBottom + 4);
  const utilY = y + 2;
  drawButton(ctx, hits, {
    id: 'lobby_seven',
    x: x0,
    y: utilY,
    w: 66,
    h: 32,
    label: '🎁 七日',
    variant: 'gold',
    fontSize: 11.5,
    radius: 16,
    redDot: sevenDay.unclaimedCount,
    pressed: pressedId === 'lobby_seven',
    onClick: cb.onOpenSevenDay,
  });

  drawButton(ctx, hits, {
    id: 'lobby_mute',
    x: x0 + w - 34,
    y: utilY,
    w: 34,
    h: 32,
    label: sfx.isMuted() ? '🔇' : '🔊',
    variant: 'ghost',
    fontSize: 13.5,
    radius: 16,
    pressed: pressedId === 'lobby_mute',
    onClick: cb.onToggleMute,
  });

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const titleImg = getTitleLogoImage();
  const titleCenterX = frame.frameX + frame.frameW * 0.5;
  if (titleImg) {
    const logoW = Math.min(216, Math.max(152, w - 116));
    const logoH = Math.round(logoW / 3);
    ctx.drawImage(titleImg, Math.round(titleCenterX - logoW * 0.5), y - 16, logoW, logoH);
  } else {
    ctx.font = `900 22px ${UI_FONT}`;
    ctx.fillStyle = '#fff3c4';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(5, 16, 22, 0.85)';
    ctx.strokeText('万 法 归 宗', titleCenterX, y + 12);
    ctx.fillText('万 法 归 宗', titleCenterX, y + 12);
  }
  ctx.font = `700 11px ${UI_FONT}`;
  ctx.fillStyle = '#9efcf0';
  ctx.fillText(
    truncateText(
      ctx,
      `${realm.current.icon} ${realm.current.name}（全伤 ×${realm.current.damageMult.toFixed(2)}）· 战力 ${formatChineseNumber(meta.combatPower)}`,
      w - 16
    ),
    titleCenterX,
    y + 42
  );
  ctx.restore();

  // Daily Ad Milestone Strip (3/6/10)
  y += 54;
  drawJadePanel(ctx, x0, y, w, 46, 12, 'rgba(232, 194, 107, 0.36)', 0.82);
  ctx.save();
  ctx.font = `700 10.5px ${UI_FONT}`;
  ctx.fillStyle = '#fde68a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`✨ 每日观礼赐福 (${ms.dailyAdCount}/${ms.maxRequired}次)`, x0 + 10, y + 14);
  ctx.restore();
  drawProgressBar(ctx, x0 + 10, y + 26, w - 166, 10, ms.progressRatio, '#d49b38', '#fde047');

  const tierBtns = ms.tiers.slice(0, 3);
  for (let i = 0; i < tierBtns.length; i++) {
    const t = tierBtns[i];
    const bx = x0 + w - 150 + i * 48;
    drawButton(ctx, hits, {
      id: `lobby_ms_${t.spec.id}`,
      x: bx,
      y: y + 8,
      w: 44,
      h: 30,
      label: t.claimed ? '已领' : t.claimable ? '🎁领' : `${t.spec.requiredAds}次`,
      variant: t.claimable ? 'cinnabar' : t.claimed ? 'ghost' : 'jade',
      disabled: !t.claimable,
      fontSize: 10.5,
      radius: 9,
      pressed: pressedId === `lobby_ms_${t.spec.id}`,
      onClick: () => cb.onClaimAdMilestone(t.spec.id),
    });
  }

  // ---- BOTTOM ANCHORED ZONE (Chapter Deck + Patrol Bubble + 3-Button Dock + Compliance) ----
  const complianceH = 38;
  const dockH = 56;
  const chapterH = 124;
  const patrolH = 36;
  const bottomBase = frame.viewH - frame.safeBottom - complianceH;
  const dockY = bottomBase - dockH - 6;
  const chapterY = dockY - chapterH - 10;
  const patrolY = chapterY - patrolH - 8;

  // Offline Patrol Floating Bubble
  if (patrolY > y + 60) {
    const patrolLabel =
      patrol.pendingStones > 0
        ? `⛰️ 闭关灵石 +💎${patrol.pendingStones} · 点击收取`
        : `⛰️ 洞府闭关中（每小时 +💎${patrol.hourlyStones}）`;
    drawButton(ctx, hits, {
      id: 'lobby_patrol',
      x: x0 + 16,
      y: patrolY,
      w: w - 32,
      h: patrolH,
      label: patrolLabel,
      variant: patrol.canClaim ? 'jade' : 'ghost',
      fontSize: 12,
      radius: 19,
      redDot: patrol.canClaim ? 1 : 0,
      pressed: pressedId === 'lobby_patrol',
      onClick: cb.onClaimPatrol,
    });
  }

  // Chapter Selection Deck Card
  drawJadePanel(ctx, x0, chapterY, w, chapterH, 16, 'rgba(232, 194, 107, 0.58)', 0.9);
  drawButton(ctx, hits, {
    id: 'lobby_prev_stage',
    x: x0 + 8,
    y: chapterY + 34,
    w: 36,
    h: 58,
    label: '◀',
    variant: 'ghost',
    disabled: selIdx <= 0,
    fontSize: 15,
    radius: 10,
    pressed: pressedId === 'lobby_prev_stage',
    onClick: () => cb.onSelectStageDelta(-1),
  });
  drawButton(ctx, hits, {
    id: 'lobby_next_stage',
    x: x0 + w - 44,
    y: chapterY + 34,
    w: 36,
    h: 58,
    label: '▶',
    variant: 'ghost',
    disabled: selIdx >= allStages.length - 1,
    fontSize: 15,
    radius: 10,
    pressed: pressedId === 'lobby_next_stage',
    onClick: () => cb.onSelectStageDelta(1),
  });

  const cx = frame.frameX + frame.frameW * 0.5;
  const stars = profile.stageBestStars[stage.id] ?? 0;
  const starStr = stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : isLocked ? '🔒 待解锁' : '未首通';
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 16.5px ${UI_FONT}`;
  ctx.fillStyle = isLocked ? '#94a3b8' : '#fff5cc';
  ctx.fillText(truncateText(ctx, stage.name, w - 100), cx, chapterY + 25);

  ctx.font = `700 12px ${UI_FONT}`;
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(starStr, cx, chapterY + 48);

  ctx.font = `600 11.5px ${UI_FONT}`;
  ctx.fillStyle = '#c9ecea';
  ctx.fillText(
    `守关大妖：${finalBoss?.name ?? '秘境妖王'} · ${stage.totalWaves} 波渡劫`,
    cx,
    chapterY + 70
  );

  ctx.font = `700 11px ${UI_FONT}`;
  ctx.fillStyle = readiness.cssClass === 'hard' ? '#fb7185' : readiness.cssClass === 'tight' ? '#fbbf24' : '#4ade80';
  ctx.fillText(
    `推荐战力 ${formatChineseNumber(stage.recCombatPower)} · ${readiness.label}`,
    cx,
    chapterY + 92
  );

  ctx.font = `600 10.5px ${UI_FONT}`;
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText(truncateText(ctx, stage.terrainTitle, w - 104), cx, chapterY + 112);
  ctx.restore();

  // Bottom 3-Button Symmetric Dock
  const sideW = Math.floor((w - 16) * 0.28);
  const midW = w - sideW * 2 - 16;
  const upgradeDots = countAffordableV1Upgrades(profile.spiritStones);
  drawButton(ctx, hits, {
    id: 'lobby_upgrade',
    x: x0,
    y: dockY,
    w: sideW,
    h: dockH,
    label: '⚡ 灵脉',
    subLabel: '强化破境',
    variant: 'jade',
    fontSize: 13,
    radius: 14,
    redDot: upgradeDots,
    pressed: pressedId === 'lobby_upgrade',
    onClick: cb.onOpenUpgradeSheet,
  });

  const freeFirst = profile.runsPlayed === 0 && stage.index === 0;
  drawButton(ctx, hits, {
    id: 'lobby_start',
    x: x0 + sideW + 8,
    y: dockY - 3,
    w: midW,
    h: dockH + 3,
    label: isLocked ? '🔒 需通前章' : '⚔️ 开始渡劫',
    subLabel: isLocked ? `已解锁至第 ${maxUnlocked + 1} 章` : freeFirst ? '首战免灵气' : '消耗 5 灵气',
    variant: 'cinnabar',
    disabled: isLocked,
    fontSize: 16,
    radius: 15,
    pressed: pressedId === 'lobby_start',
    onClick: () => cb.onStartBattle(stage.id),
  });

  drawButton(ctx, hits, {
    id: 'lobby_dao',
    x: x0 + sideW + midW + 16,
    y: dockY,
    w: sideW,
    h: dockH,
    label: '☯ 参悟',
    subLabel: `${daoClueStore.getProgress().unlockedRecipes}/12秘传`,
    variant: 'jade',
    fontSize: 13,
    radius: 14,
    pressed: pressedId === 'lobby_dao',
    onClick: cb.onOpenDaoPavilion,
  });

  // Compliance footer (CADPA 12+ + Unclipped Full 4-Sentence Health Notice + Clickable Privacy Contract)
  const compY = frame.viewH - frame.safeBottom - 34;
  const privW = 58;
  const badgeW = 32;
  drawPillBadge(ctx, x0 + w - privW - badgeW - 4, compY + 4, badgeW, 24, '12+', '#fde68a', 'rgba(18, 42, 50, 0.85)');
  drawButton(ctx, hits, {
    id: 'lobby_privacy',
    x: x0 + w - privW,
    y: compY + 4,
    w: privW,
    h: 24,
    label: '隐私协议',
    variant: 'ghost',
    fontSize: 9.5,
    radius: 8,
    pressed: pressedId === 'lobby_privacy',
    onClick: cb.onOpenPrivacy,
  });

  ctx.save();
  ctx.font = `600 8.5px ${UI_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(186, 218, 218, 0.82)';
  ctx.fillText('抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。', x0, compY + 10);
  ctx.fillText('适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。', x0, compY + 23);
  ctx.restore();
}

function countAffordableV1Upgrades(stones: number): number {
  let count = 0;
  const ids: SectTalentId[] = ['sword_body', 'gate_ward', 'qi_flow'];
  for (const id of ids) {
    const cost = sectMeta.getTalentCost(id);
    if (cost !== null && stones >= cost) count += 1;
  }
  return count;
}

// ==================== SCREEN 3: 肉鸽三选一 / 大道分歧 / 秘境岔路 ====================

const RARITY_ACCENTS: Record<string, { border: string; label: string }> = {
  fusion: { border: '#f97316', label: '合道飞升' },
  cursed: { border: '#fb7185', label: '禁忌誓约' },
  mythic: { border: '#fde047', label: '鸿蒙绝品' },
  epic: { border: '#c084fc', label: '天阶秘传' },
  rare: { border: '#38bdf8', label: '地阶灵法' },
  common: { border: '#5eead4', label: '玄阶心诀' },
};

export interface LevelUpModalState {
  choices: UpgradeSpec[];
  buildState: UpgradeBuildState;
  freeRerollsLeft: number;
  canRerollAd: boolean;
  canTakeAllAd: boolean;
  hasCursed: boolean;
  onPick: (u: UpgradeSpec) => void;
  onReroll: () => void;
  onTakeAll: () => void;
}

export function drawLevelUpModal(mc: ModalContext, st: LevelUpModalState): void {
  const { ctx, hits, frame, pressedId } = mc;
  drawBackdrop(ctx, frame);
  const pad = 14;
  const pw = frame.frameW - pad * 2;
  const px = frame.frameX + pad;
  const cardH = Math.min(118, Math.max(96, Math.floor((frame.viewH - frame.safeTop - frame.safeBottom - 205) / 3)));
  const totalH = 66 + st.choices.length * (cardH + 10) + 64;
  const py = Math.max(frame.safeTop + 14, Math.round((frame.viewH - totalH) * 0.5));

  drawJadePanel(ctx, px, py, pw, totalH, 18, 'rgba(250, 204, 21, 0.72)', 0.96);

  const cx = px + pw * 0.5;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 18px ${UI_FONT}`;
  ctx.fillStyle = '#fff3c4';
  ctx.fillText('✨ 境界突破 · 择一神通', cx, py + 24);
  ctx.font = `600 11.5px ${UI_FONT}`;
  ctx.fillStyle = '#9efcf0';
  ctx.fillText('轻触任意玉简即刻领悟并继续斩妖', cx, py + 45);
  ctx.restore();

  let cy = py + 62;
  for (let i = 0; i < st.choices.length; i++) {
    const u = st.choices[i];
    const rStyle = RARITY_ACCENTS[u.rarity] ?? RARITY_ACCENTS.common;
    const cid = `lvl_card_${i}`;
    hits.push({ id: cid, x: px + 10, y: cy, w: pw - 20, h: cardH, onClick: () => st.onPick(u) });

    const dy = pressedId === cid ? 1.5 : 0;
    drawJadePanel(ctx, px + 10, cy + dy, pw - 20, cardH, 14, rStyle.border, 0.94, 'frame_gold_card');

    // Icon badge
    ctx.save();
    traceRoundRect(ctx, px + 20, cy + 16 + dy, 48, 48, 12);
    ctx.fillStyle = 'rgba(6, 20, 28, 0.9)';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = rStyle.border;
    ctx.stroke();
    ctx.font = `700 24px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(u.icon, px + 44, cy + 41 + dy);

    // Rarity / Fusion / Unseal tag + title
    const isFusionCard = u.id.startsWith('fusion_card_');
    const isUnsealCard = Boolean(u.unlocksSlot);
    const pillLabel = u.isCursed
      ? '禁忌誓约'
      : isFusionCard
        ? '✨合道超武'
        : isUnsealCard
          ? '🔓新神通'
          : rStyle.label;
    const pillAccent = u.isCursed ? '#fb7185' : isFusionCard ? '#fde047' : isUnsealCard ? '#5eead4' : rStyle.border;
    const pillW = isFusionCard || u.isCursed ? 70 : 58;
    const tx = px + 78;
    const tw = pw - 100;
    ctx.textAlign = 'left';
    ctx.font = `800 15px ${UI_FONT}`;
    ctx.fillStyle = isFusionCard ? '#fef08a' : '#fff8dc';
    ctx.fillText(truncateText(ctx, u.title, tw - pillW - 6), tx, cy + 25 + dy);

    // Rarity / Fusion pill right
    drawPillBadge(ctx, px + pw - pillW - 18, cy + 14 + dy, pillW, 20, pillLabel, pillAccent, 'rgba(6, 18, 24, 0.92)');

    // Bright numeric preview delta
    const deltaTxt = u.previewDelta ? u.previewDelta(st.buildState) : u.tag;
    ctx.font = `800 12px ${UI_FONT}`;
    ctx.fillStyle = u.isCursed ? '#fda4af' : isFusionCard ? '#fde047' : '#4ade80';
    ctx.fillText(truncateText(ctx, deltaTxt, tw), tx, cy + 48 + dy);

    // Short wrapped description (includes tradeoff on Cursed Oath)
    ctx.font = `600 11px ${UI_FONT}`;
    ctx.fillStyle = '#cbeae9';
    const bodyCopy = u.isCursed && u.tradeoffText ? `${u.description} ⚠${u.tradeoffText}` : u.description;
    drawWrappedText(ctx, bodyCopy, tx, cy + 68 + dy, tw, 15, 2);
    ctx.restore();

    cy += cardH + 10;
  }

  // Bottom Dual Actions: Reroll + Watch Ad Take All
  const btnY = cy + 4;
  const halfW = Math.floor((pw - 30) * 0.45);
  const rightW = pw - 30 - halfW;
  const rerollLabel = st.freeRerollsLeft > 0 ? `🔄 免费换批 (${st.freeRerollsLeft})` : '观礼换一批';
  drawButton(ctx, hits, {
    id: 'lvl_reroll',
    x: px + 10,
    y: btnY,
    w: halfW,
    h: 46,
    label: rerollLabel,
    atlasIcon: st.freeRerollsLeft > 0 ? undefined : 'icon_ad_seal',
    variant: 'jade',
    disabled: st.freeRerollsLeft <= 0 && !st.canRerollAd,
    fontSize: 12.5,
    radius: 12,
    pressed: pressedId === 'lvl_reroll',
    onClick: st.onReroll,
  });

  drawButton(ctx, hits, {
    id: 'lvl_take_all',
    x: px + 20 + halfW,
    y: btnY,
    w: rightW,
    h: 46,
    label: st.hasCursed ? '含誓约需亲择' : st.canTakeAllAd ? '观礼全都要' : '本局次数已用完',
    atlasIcon: !st.hasCursed && st.canTakeAllAd ? 'icon_ad_seal' : undefined,
    variant: 'gold',
    disabled: st.hasCursed || !st.canTakeAllAd,
    fontSize: 13.5,
    radius: 12,
    pressed: pressedId === 'lvl_take_all',
    onClick: st.onTakeAll,
  });
}

export function drawBranchModal(
  mc: ModalContext,
  slotKey: BranchSlotKey,
  branches: SkillBranchSpec[],
  onPick: (branchId: AnySkillBranchId) => void
): void {
  const { ctx, hits, frame, pressedId } = mc;
  drawBackdrop(ctx, frame);
  const px = frame.frameX + 14;
  const pw = frame.frameW - 28;
  const cardH = Math.min(138, Math.max(108, Math.floor((frame.viewH - frame.safeTop - frame.safeBottom - 160) / Math.max(2, branches.length))));
  const totalH = 68 + branches.length * (cardH + 10) + 12;
  const py = Math.max(frame.safeTop + 14, Math.round((frame.viewH - totalH) * 0.5));

  drawJadePanel(ctx, px, py, pw, totalH, 18, '#facc15', 0.96);
  const slotNames: Record<BranchSlotKey, string> = {
    sword: '青云剑诀',
    ice: '沧溟冰龙',
    lightning: '九霄雷链',
    vortex: '八卦火域',
    custom: '本命参悟神通',
  };

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 18px ${UI_FONT}`;
  ctx.fillStyle = '#fff3c4';
  ctx.fillText(`☯ 大道分歧 · ${slotNames[slotKey]}`, px + pw * 0.5, py + 24);
  ctx.font = `600 11.5px ${UI_FONT}`;
  ctx.fillStyle = '#9efcf0';
  ctx.fillText('三重圆满蜕变 · 择定不可逆本命流派', px + pw * 0.5, py + 45);
  ctx.restore();

  let cy = py + 62;
  for (let i = 0; i < branches.length; i++) {
    const b = branches[i];
    const bid = `branch_${b.id}`;
    hits.push({ id: bid, x: px + 10, y: cy, w: pw - 20, h: cardH, onClick: () => onPick(b.id) });
    const dy = pressedId === bid ? 1.5 : 0;
    drawJadePanel(ctx, px + 10, cy + dy, pw - 20, cardH, 14, b.accent, 0.93);

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `800 15.5px ${UI_FONT}`;
    ctx.fillStyle = '#fff8dc';
    ctx.fillText(truncateText(ctx, `${b.icon} ${b.name}  ·  ${b.subtitle}`, pw - 44), px + 22, cy + 24 + dy);
    ctx.font = `700 11.5px ${UI_FONT}`;
    ctx.fillStyle = '#4ade80';
    drawWrappedText(ctx, `✦ 收益：${b.pros}`, px + 22, cy + 48 + dy, pw - 44, 16, 2);
    ctx.font = `600 11px ${UI_FONT}`;
    ctx.fillStyle = '#fda4af';
    ctx.fillText(truncateText(ctx, `⚠ 代价：${b.cons}`, pw - 44), px + 22, cy + cardH - 18 + dy);
    ctx.restore();
    cy += cardH + 10;
  }
}

export function drawForkModal(
  mc: ModalContext,
  options: StageForkOption[],
  onPick: (opt: StageForkOption) => void
): void {
  const { ctx, hits, frame, pressedId } = mc;
  drawBackdrop(ctx, frame);
  const px = frame.frameX + 14;
  const pw = frame.frameW - 28;
  const cardH = 114;
  const totalH = 66 + options.length * (cardH + 10) + 12;
  const py = Math.max(frame.safeTop + 18, Math.round((frame.viewH - totalH) * 0.5));

  drawJadePanel(ctx, px, py, pw, totalH, 18, '#38bdf8', 0.96);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 18px ${UI_FONT}`;
  ctx.fillStyle = '#fff3c4';
  ctx.fillText('🧭 秘境岔路 · 择道前行', px + pw * 0.5, py + 25);
  ctx.font = `600 11.5px ${UI_FONT}`;
  ctx.fillStyle = '#9efcf0';
  ctx.fillText('选择后续两波战局风貌与奇遇收益', px + pw * 0.5, py + 46);
  ctx.restore();

  let cy = py + 62;
  for (let i = 0; i < options.length; i++) {
    const opt = options[i];
    const fid = `fork_${opt.id}`;
    hits.push({ id: fid, x: px + 10, y: cy, w: pw - 20, h: cardH, onClick: () => onPick(opt) });
    const dy = pressedId === fid ? 1.5 : 0;
    drawJadePanel(ctx, px + 10, cy + dy, pw - 20, cardH, 14, opt.accent, 0.93);

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `800 15.5px ${UI_FONT}`;
    ctx.fillStyle = '#fff8dc';
    ctx.fillText(`${opt.icon} ${opt.name}`, px + 22, cy + 24 + dy);
    drawPillBadge(ctx, px + pw - 90, cy + 13 + dy, 70, 22, opt.tag, opt.accent, 'rgba(6, 18, 24, 0.9)');
    ctx.font = `700 11.5px ${UI_FONT}`;
    ctx.fillStyle = '#4ade80';
    drawWrappedText(ctx, `✦ 奇缘：${opt.benefit}`, px + 22, cy + 50 + dy, pw - 44, 16, 2);
    ctx.font = `600 11px ${UI_FONT}`;
    ctx.fillStyle = '#fda4af';
    ctx.fillText(truncateText(ctx, `⚠ 风险：${opt.risk}`, pw - 44), px + 22, cy + cardH - 18 + dy);
    ctx.restore();
    cy += cardH + 10;
  }
}

// ==================== SCREEN 4A: 暂停 / 胜利 / 战败弹窗 ====================

export function drawPauseModal(
  mc: ModalContext,
  opts: {
    quality: QualityPreset;
    muted: boolean;
    onResume: () => void;
    onCycleQuality: () => void;
    onToggleMute: () => void;
    onReturnLobby: () => void;
  }
): void {
  const { ctx, hits, frame, pressedId } = mc;
  drawBackdrop(ctx, frame);
  const px = frame.frameX + 26;
  const pw = frame.frameW - 52;
  const ph = 294;
  const py = Math.round((frame.viewH - ph) * 0.5);

  drawJadePanel(ctx, px, py, pw, ph, 18, 'rgba(232, 194, 107, 0.65)', 0.96);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 19px ${UI_FONT}`;
  ctx.fillStyle = '#fff3c4';
  ctx.fillText('⏸ 暂歇调息', px + pw * 0.5, py + 30);
  ctx.restore();

  const qName = opts.quality === 'high' ? '极清' : opts.quality === 'medium' ? '均衡' : '省电';
  drawButton(ctx, hits, {
    id: 'pause_resume',
    x: px + 20,
    y: py + 58,
    w: pw - 40,
    h: 48,
    label: '▶ 继续守山渡劫',
    variant: 'gold',
    fontSize: 15,
    pressed: pressedId === 'pause_resume',
    onClick: opts.onResume,
  });
  drawButton(ctx, hits, {
    id: 'pause_quality',
    x: px + 20,
    y: py + 116,
    w: pw - 40,
    h: 44,
    label: `🎨 画质档位：${qName}（点击切换）`,
    variant: 'jade',
    fontSize: 13.5,
    pressed: pressedId === 'pause_quality',
    onClick: opts.onCycleQuality,
  });
  drawButton(ctx, hits, {
    id: 'pause_mute',
    x: px + 20,
    y: py + 170,
    w: pw - 40,
    h: 44,
    label: opts.muted ? '🔇 音效已关闭（点击开启）' : '🔊 音效已开启（点击静音）',
    variant: 'jade',
    fontSize: 13.5,
    pressed: pressedId === 'pause_mute',
    onClick: opts.onToggleMute,
  });
  drawButton(ctx, hits, {
    id: 'pause_lobby',
    x: px + 20,
    y: py + 224,
    w: pw - 40,
    h: 44,
    label: '🏠 返回洞府大厅',
    variant: 'ghost',
    fontSize: 13.5,
    pressed: pressedId === 'pause_lobby',
    onClick: opts.onReturnLobby,
  });
}

export function drawVictoryModal(
  mc: ModalContext,
  opts: {
    info: VictorySummaryInfo;
    doubled: boolean;
    canDoubleAd: boolean;
    onDoubleStones: () => void;
    onNextStage: () => void;
    onReturnLobby: () => void;
  }
): void {
  const { ctx, hits, frame, pressedId } = mc;
  drawBackdrop(ctx, frame);
  const px = frame.frameX + 18;
  const pw = frame.frameW - 36;
  const ph = 376;
  const py = Math.round((frame.viewH - ph) * 0.5);

  drawJadePanel(ctx, px, py, pw, ph, 18, '#fde047', 0.96);
  const cx = px + pw * 0.5;
  const totalStones = opts.doubled ? opts.info.earnedStones * 2 : opts.info.earnedStones;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 21px ${UI_FONT}`;
  ctx.fillStyle = '#fde047';
  ctx.fillText('🏆 守山大捷 · 渡劫成功！', cx, py + 32);
  ctx.font = `700 13px ${UI_FONT}`;
  ctx.fillStyle = '#9efcf0';
  ctx.fillText(
    `${opts.info.stageName}  ·  ${'★'.repeat(Math.max(1, opts.info.stars))}`,
    cx,
    py + 56
  );
  ctx.restore();

  drawKpiGrid(ctx, px + 16, py + 76, pw - 32, [
    { label: '斩妖总数', value: `${opts.info.kills}`, color: '#7ef9ff' },
    { label: '最高因果', value: `×${opts.info.maxCausalCombo}`, color: '#f472b6' },
    { label: '斩杀大妖', value: `${opts.info.bossKills} 尊`, color: '#fb923c' },
    { label: '本局灵石', value: `+💎 ${totalStones}`, color: '#fde047' },
  ]);

  const nextSpec = opts.info.nextStageId ? getStageSpec(opts.info.nextStageId) : null;
  const btnY = py + 196;
  drawButton(ctx, hits, {
    id: 'vic_double',
    x: px + 16,
    y: btnY,
    w: pw - 32,
    h: 48,
    label: opts.doubled
      ? `✅ 已双倍领取 +💎 ${totalStones} 灵石`
      : opts.canDoubleAd
        ? `📺 看广告灵石翻倍（再领 +💎 ${opts.info.earnedStones}）`
        : '今日灵石翻倍次数已用完',
    variant: 'gold',
    disabled: opts.doubled || !opts.canDoubleAd || opts.info.earnedStones <= 0,
    fontSize: 13.5,
    pressed: pressedId === 'vic_double',
    onClick: opts.onDoubleStones,
  });

  drawButton(ctx, hits, {
    id: 'vic_next',
    x: px + 16,
    y: btnY + 58,
    w: pw - 32,
    h: 48,
    label: nextSpec ? `⚔️ 征战【${nextSpec.name}】` : '⚔️ 再战本关',
    variant: 'cinnabar',
    fontSize: 14.5,
    pressed: pressedId === 'vic_next',
    onClick: opts.onNextStage,
  });

  drawButton(ctx, hits, {
    id: 'vic_lobby',
    x: px + 16,
    y: btnY + 116,
    w: pw - 32,
    h: 44,
    label: '🏠 返回洞府大厅强化',
    variant: 'jade',
    fontSize: 13.5,
    pressed: pressedId === 'vic_lobby',
    onClick: opts.onReturnLobby,
  });
}

export function drawGameOverModal(
  mc: ModalContext,
  opts: {
    kills: number;
    wave: number;
    realmName: string;
    earnedStones: number;
    doubled: boolean;
    canDoubleAd: boolean;
    canReviveAd: boolean;
    onRevive: () => void;
    onDoubleStones: () => void;
    onRetry: () => void;
    onReturnLobby: () => void;
  }
): void {
  const { ctx, hits, frame, pressedId } = mc;
  drawBackdrop(ctx, frame);
  const px = frame.frameX + 18;
  const pw = frame.frameW - 36;
  const ph = 424;
  const py = Math.round((frame.viewH - ph) * 0.5);

  drawJadePanel(ctx, px, py, pw, ph, 18, '#fb7185', 0.96);
  const cx = px + pw * 0.5;
  const shownStones = opts.doubled ? opts.earnedStones * 2 : opts.earnedStones;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 20px ${UI_FONT}`;
  ctx.fillStyle = '#fecdd3';
  ctx.fillText('⛩️ 护山大阵险些失守！', cx, py + 32);
  ctx.font = `600 12px ${UI_FONT}`;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(`本局止步第 ${opts.wave} 波 · 境界 ${opts.realmName}`, cx, py + 55);
  ctx.restore();

  drawKpiGrid(ctx, px + 16, py + 74, pw - 32, [
    { label: '闯至波次', value: `第 ${opts.wave} 波`, color: '#fde047' },
    { label: '本局斩妖', value: `${opts.kills}`, color: '#7ef9ff' },
    { label: '当前境界', value: opts.realmName, color: '#c084fc' },
    { label: '结算灵石', value: `+💎 ${shownStones}`, color: '#4ade80' },
  ]);

  const by = py + 190;
  // GF-19-04: Lock revive once player has already claimed doubled defeat stones!
  const reviveBlocked = !opts.canReviveAd || opts.doubled;
  drawButton(ctx, hits, {
    id: 'go_revive',
    x: px + 16,
    y: by,
    w: pw - 32,
    h: 50,
    label: opts.doubled
      ? '已领双倍结算，请复仇再战'
      : opts.canReviveAd
        ? '📺 看广告天劫清屏满血复活'
        : '本局天劫复活次数已用完',
    variant: 'cinnabar',
    disabled: reviveBlocked,
    fontSize: 14,
    pressed: pressedId === 'go_revive',
    onClick: opts.onRevive,
  });

  drawButton(ctx, hits, {
    id: 'go_double',
    x: px + 16,
    y: by + 60,
    w: pw - 32,
    h: 46,
    label: opts.doubled
      ? `✅ 已翻倍领取 +💎 ${shownStones} 灵石`
      : opts.earnedStones <= 0
        ? '本局灵石已结算'
        : opts.canDoubleAd
          ? `📺 看广告灵石翻倍（再领 +💎 ${opts.earnedStones}）`
          : '今日灵石翻倍次数已用完',
    variant: 'gold',
    disabled: opts.doubled || !opts.canDoubleAd || opts.earnedStones <= 0,
    fontSize: 13,
    pressed: pressedId === 'go_double',
    onClick: opts.onDoubleStones,
  });

  const halfW = Math.floor((pw - 40) * 0.5);
  drawButton(ctx, hits, {
    id: 'go_retry',
    x: px + 16,
    y: by + 118,
    w: halfW,
    h: 46,
    label: '⚔️ 复仇再战',
    variant: 'jade',
    fontSize: 13.5,
    pressed: pressedId === 'go_retry',
    onClick: opts.onRetry,
  });
  drawButton(ctx, hits, {
    id: 'go_lobby',
    x: px + 24 + halfW,
    y: by + 118,
    w: pw - 40 - halfW,
    h: 46,
    label: '🏠 洞府强化',
    variant: 'ghost',
    fontSize: 13.5,
    pressed: pressedId === 'go_lobby',
    onClick: opts.onReturnLobby,
  });
}

// ==================== SCREEN 4B: 单页三乘区灵脉强化弹窗 ====================

export function drawUpgradeSheetModal(
  mc: ModalContext,
  opts: {
    selectedBeastIdx: number;
    onUpgradeTalent: (id: SectTalentId) => void;
    onCycleBeast: (delta: number) => void;
    onEquipBeast: (id: BeastId) => void;
    onOpenSevenDay: () => void;
    onClose: () => void;
  }
): void {
  const { ctx, hits, frame, pressedId } = mc;
  drawBackdrop(ctx, frame);
  const px = frame.frameX + 14;
  const pw = frame.frameW - 28;
  const ph = Math.min(frame.viewH - frame.safeTop - frame.safeBottom - 16, 560);
  const py = Math.max(frame.safeTop + 10, Math.round((frame.viewH - ph) * 0.5));

  drawJadePanel(ctx, px, py, pw, ph, 18, 'rgba(232, 194, 107, 0.72)', 0.96);

  const profile = sectMeta.getProfile();
  const highestCleared = sectMeta.getHighestClearedChapter();
  const realm = resolveCultivationRealm(highestCleared);
  const meta = computeAllMetaBonuses();
  const bSnap = beastStore.getSnapshot();
  const ownedBeasts = bSnap.beasts.filter((b) => b.state.owned);

  // Header
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `900 17px ${UI_FONT}`;
  ctx.fillStyle = '#fff3c4';
  ctx.fillText('⚡ 灵脉强化 · 三乘区底盘', px + 16, py + 28);
  ctx.font = `700 12px ${UI_FONT}`;
  ctx.fillStyle = '#fde68a';
  ctx.fillText(`💎 ${formatChineseNumber(profile.spiritStones)}  ·  ⚡ 战力 ${formatChineseNumber(meta.combatPower)}`, px + 16, py + 48);
  ctx.restore();

  drawButton(ctx, hits, {
    id: 'upg_close',
    x: px + pw - 50,
    y: py + 10,
    w: 40,
    h: 40,
    label: '✕',
    variant: 'ghost',
    fontSize: 16,
    radius: 20,
    pressed: pressedId === 'upg_close',
    onClick: opts.onClose,
  });

  // Block 1: Cultivation Realm Breakthrough Banner
  let cy = py + 66;
  drawJadePanel(ctx, px + 12, cy, pw - 24, 68, 12, realm.current.color, 0.88);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `800 14px ${UI_FONT}`;
  ctx.fillStyle = '#fff8dc';
  ctx.fillText(`${realm.current.icon} 境界：${realm.current.name}（全属性 ×${realm.current.damageMult.toFixed(2)}）`, px + 24, cy + 23);
  ctx.font = `600 11px ${UI_FONT}`;
  ctx.fillStyle = '#9efcf0';
  ctx.fillText(
    realm.next
      ? `再通 ${realm.chaptersToNext} 章自动破境至【${realm.next.name}】（×${realm.next.damageMult.toFixed(2)}）`
      : '已臻太初仙尊圆满大境！',
    px + 24,
    cy + 46
  );
  ctx.restore();

  // Block 2: 3 Core Linear Veins (Sword Body, Gate Ward, Qi Flow — exact single-cost display!)
  cy += 78;
  const coreIds: Array<{ id: SectTalentId; extraNote?: string }> = [
    { id: 'sword_body' },
    { id: 'gate_ward' },
    { id: 'qi_flow' },
  ];

  for (let i = 0; i < coreIds.length; i++) {
    const item = coreIds[i];
    const spec = SECT_TALENTS.find((t) => t.id === item.id)!;
    const lv = profile.talents[item.id] ?? 0;
    const cost = sectMeta.getTalentCost(item.id);
    const canAfford = cost !== null && profile.spiritStones >= cost;

    drawJadePanel(ctx, px + 12, cy, pw - 24, 72, 12, 'rgba(94, 234, 212, 0.35)', 0.86);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `800 14px ${UI_FONT}`;
    ctx.fillStyle = '#fff8dc';
    ctx.fillText(`${spec.icon} ${spec.name} · 第 ${lv} 重`, px + 24, cy + 22);
    ctx.font = `700 11.5px ${UI_FONT}`;
    ctx.fillStyle = '#4ade80';
    ctx.fillText(truncateText(ctx, `${spec.formatBonus(lv)}${item.extraNote ? ` · ${item.extraNote}` : ''}`, pw - 144), px + 24, cy + 42);
    ctx.font = `600 10.5px ${UI_FONT}`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(truncateText(ctx, `下重：${spec.formatNextBonus(lv)}`, pw - 144), px + 24, cy + 59);
    ctx.restore();

    drawButton(ctx, hits, {
      id: `upg_talent_${item.id}`,
      x: px + pw - 108,
      y: cy + 16,
      w: 84,
      h: 40,
      label: cost === null ? '已满重' : `💎 ${cost}`,
      subLabel: cost === null ? undefined : '强化',
      variant: canAfford ? 'gold' : 'ghost',
      disabled: !canAfford,
      fontSize: 12,
      radius: 10,
      pressed: pressedId === `upg_talent_${item.id}`,
      onClick: () => opts.onUpgradeTalent(item.id),
    });
    cy += 80;
  }

  // Block 3: Guardian Spirit Beast Slot (supports cycling & deploying ALL owned beasts!)
  const hasOwned = ownedBeasts.length > 0;
  const safeBeastIdx = hasOwned ? ((opts.selectedBeastIdx % ownedBeasts.length) + ownedBeasts.length) % ownedBeasts.length : 0;
  const activeEntry = hasOwned ? ownedBeasts[safeBeastIdx] : null;
  const activeSpec = activeEntry ? activeEntry.spec : BEAST_SPECS.ice_tiger;
  const isPrimary = Boolean(activeEntry && bSnap.primaryBeastId === activeSpec.id);
  const canCycle = ownedBeasts.length > 1;
  const actionW = 76;
  const cycleW = canCycle ? 44 : 0;
  const textMaxW = pw - 42 - actionW - (canCycle ? cycleW + 6 : 0);

  drawJadePanel(ctx, px + 12, cy + 4, pw - 24, 74, 12, activeSpec.accent, 0.88);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `800 13.5px ${UI_FONT}`;
  ctx.fillStyle = '#e0f2fe';
  const titleSuffix = activeEntry ? ` · ${activeEntry.state.starLevel}★` : '';
  const countBadge = ownedBeasts.length > 1 ? ` (${safeBeastIdx + 1}/${ownedBeasts.length})` : '';
  ctx.fillText(
    truncateText(ctx, `${activeSpec.icon} ${activeSpec.name}${titleSuffix}${countBadge}`, textMaxW),
    px + 22,
    cy + 26
  );
  ctx.font = `600 11px ${UI_FONT}`;
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText(
    truncateText(
      ctx,
      activeEntry
        ? isPrimary
          ? `主战护道 · ${activeSpec.activeName}（每${activeSpec.activeIntervalSec}秒）`
          : `已结契 · ${activeSpec.formatAuraAtStar(activeEntry.state.starLevel)}`
        : '次日七日礼直领天阶破盾神兽【玄冰白虎】',
      textMaxW
    ),
    px + 22,
    cy + 50
  );
  ctx.restore();

  if (canCycle) {
    drawButton(ctx, hits, {
      id: 'upg_beast_cycle',
      x: px + pw - 24 - actionW - cycleW - 6,
      y: cy + 20,
      w: cycleW,
      h: 40,
      label: '⇄',
      subLabel: '换兽',
      variant: 'jade',
      fontSize: 12,
      radius: 10,
      pressed: pressedId === 'upg_beast_cycle',
      onClick: () => opts.onCycleBeast(1),
    });
  }

  drawButton(ctx, hits, {
    id: 'upg_beast_btn',
    x: px + pw - 24 - actionW,
    y: cy + 20,
    w: actionW,
    h: 40,
    label: activeEntry ? (isPrimary ? '已出战' : '派遣') : '七日礼',
    variant: activeEntry ? (isPrimary ? 'ghost' : 'gold') : 'jade',
    disabled: Boolean(activeEntry && isPrimary),
    fontSize: 12,
    radius: 10,
    pressed: pressedId === 'upg_beast_btn',
    onClick: activeEntry ? () => opts.onEquipBeast(activeSpec.id) : opts.onOpenSevenDay,
  });

  // Block 4 (P0-2): Auto-equipped 7-Day / Milestone Rune Inscription Status Bar (closes reward black hole!)
  const runeY = cy + 84;
  if (runeY + 34 <= py + ph - 8) {
    const activeNotes: string[] = [];
    if (meta.gateShieldBlocks > 0) activeNotes.push(`护山玄盾免疫×${meta.gateShieldBlocks}`);
    if (meta.runeCooldownReduction > 0) activeNotes.push(`冷却-${Math.round(meta.runeCooldownReduction * 100)}%`);
    if (meta.runeBossShieldShred > 0) activeNotes.push(`破盾+${Math.round(meta.runeBossShieldShred * 100)}%`);
    if (meta.startingUltCharge > 0) activeNotes.push(`开局剑心+${Math.round(meta.startingUltCharge)}%`);
    if (meta.stoneGainBonus > 0) activeNotes.push(`灵石+${Math.round(meta.stoneGainBonus * 100)}%`);
    const summaryText =
      activeNotes.length > 0
        ? `🛡️ 护道铭文已生效：${activeNotes.join(' · ')}`
        : '🛡️ 护道铭文：领七日礼自动激活护山玄盾与灵脉词条';
    drawJadePanel(ctx, px + 12, runeY, pw - 24, 34, 10, 'rgba(94, 234, 212, 0.34)', 0.84);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 10.5px ${UI_FONT}`;
    ctx.fillStyle = activeNotes.length > 0 ? '#9efcf0' : '#94a3b8';
    ctx.fillText(truncateText(ctx, summaryText, pw - 44), px + 22, runeY + 17);
    ctx.restore();
  }
}

// ==================== SCREEN 4C: 三槽万法参悟台弹窗 ====================

export interface DaoModalState {
  form: DaoFormSealId;
  element: ElementType;
  intent: DaoIntentSealId;
  freeForgesLeft: number;
  canAdForge: boolean;
  equippedSpell: SpellSpec | null;
  onCycleForm: (delta: number) => void;
  onCycleElement: (delta: number) => void;
  onCycleIntent: (delta: number) => void;
  onForge: () => void;
  onClose: () => void;
}

export function drawDaoModal(mc: ModalContext, st: DaoModalState): void {
  const { ctx, hits, frame, pressedId } = mc;
  drawBackdrop(ctx, frame);
  const px = frame.frameX + 14;
  const pw = frame.frameW - 28;
  const ph = Math.min(frame.viewH - frame.safeTop - frame.safeBottom - 20, 494);
  const py = Math.max(frame.safeTop + 10, Math.round((frame.viewH - ph) * 0.5));

  drawJadePanel(ctx, px, py, pw, ph, 18, '#c084fc', 0.96);
  const prog = daoClueStore.getProgress();
  const formSpec = getDaoFormSeal(st.form);
  const elMeta = ELEMENT_META[st.element];
  const intentSpec = getDaoIntentSeal(st.intent);
  const res = evaluateDaoResonance(st.form, st.element, st.intent, daoClueStore.getUnlockedRecipeIds());

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `900 17px ${UI_FONT}`;
  ctx.fillStyle = '#fff3c4';
  ctx.fillText('☯ 万法参悟台 · 三槽拼印', px + 16, py + 28);
  ctx.font = `600 11.5px ${UI_FONT}`;
  ctx.fillStyle = '#9efcf0';
  ctx.fillText(`已破封 ${prog.unlockedRecipes}/${prog.totalRecipes} 门秘传 · 线索 ${prog.ownedClues}/${prog.totalRecipes}`, px + 16, py + 48);
  ctx.restore();

  drawButton(ctx, hits, {
    id: 'dao_close',
    x: px + pw - 50,
    y: py + 10,
    w: 40,
    h: 40,
    label: '✕',
    variant: 'ghost',
    fontSize: 16,
    radius: 20,
    pressed: pressedId === 'dao_close',
    onClick: st.onClose,
  });

  const rows: Array<{
    key: string;
    slotTitle: string;
    valLabel: string;
    sub: string;
    accent: string;
    onDelta: (d: number) => void;
  }> = [
    {
      key: 'form',
      slotTitle: '一、法相印',
      valLabel: `${formSpec.icon} ${formSpec.name}`,
      sub: formSpec.tagline,
      accent: '#fde047',
      onDelta: st.onCycleForm,
    },
    {
      key: 'elem',
      slotTitle: '二、灵脉印',
      valLabel: `${elMeta.icon} ${elMeta.label}脉`,
      sub: '决定五行相克与场域反应',
      accent: elMeta.cssColor,
      onDelta: st.onCycleElement,
    },
    {
      key: 'intent',
      slotTitle: '三、真意印',
      valLabel: `${intentSpec.icon} ${intentSpec.name}`,
      sub: intentSpec.tagline,
      accent: intentSpec.accent,
      onDelta: st.onCycleIntent,
    },
  ];

  let cy = py + 66;
  for (const r of rows) {
    drawJadePanel(ctx, px + 12, cy, pw - 24, 68, 12, r.accent, 0.86);
    drawButton(ctx, hits, {
      id: `dao_prev_${r.key}`,
      x: px + 18,
      y: cy + 14,
      w: 36,
      h: 40,
      label: '◀',
      variant: 'ghost',
      fontSize: 14,
      radius: 10,
      pressed: pressedId === `dao_prev_${r.key}`,
      onClick: () => r.onDelta(-1),
    });
    drawButton(ctx, hits, {
      id: `dao_next_${r.key}`,
      x: px + pw - 54,
      y: cy + 14,
      w: 36,
      h: 40,
      label: '▶',
      variant: 'ghost',
      fontSize: 14,
      radius: 10,
      pressed: pressedId === `dao_next_${r.key}`,
      onClick: () => r.onDelta(1),
    });
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 10.5px ${UI_FONT}`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(r.slotTitle, px + pw * 0.5, cy + 16);
    ctx.font = `900 15px ${UI_FONT}`;
    ctx.fillStyle = r.accent;
    ctx.fillText(r.valLabel, px + pw * 0.5, cy + 36);
    ctx.font = `600 10.5px ${UI_FONT}`;
    ctx.fillStyle = '#cbeae9';
    ctx.fillText(truncateText(ctx, r.sub, pw - 124), px + pw * 0.5, cy + 54);
    ctx.restore();
    cy += 76;
  }

  // Resonance Preview Card
  const isExact = Boolean(res.exactRecipe);
  drawJadePanel(ctx, px + 12, cy + 2, pw - 24, 108, 14, isExact ? '#fde047' : 'rgba(94, 234, 212, 0.45)', 0.9);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 14px ${UI_FONT}`;
  ctx.fillStyle = isExact ? '#fde047' : '#7dd3fc';
  ctx.fillText(
    isExact ? `🌟 秘传共鸣：《${res.exactRecipe!.title}》` : `✨ 共鸣感应（${res.matchedScore}/3）`,
    px + pw * 0.5,
    cy + 24
  );
  ctx.font = `600 11.5px ${UI_FONT}`;
  ctx.fillStyle = '#d8f3f4';
  drawWrappedText(
    ctx,
    isExact ? res.exactRecipe!.verdict : res.message,
    px + pw * 0.5,
    cy + 50,
    pw - 48,
    16,
    2
  );
  ctx.font = `700 11px ${UI_FONT}`;
  ctx.fillStyle = '#a7f3d0';
  ctx.fillText(
    st.equippedSpell ? `当前已装备：《${st.equippedSpell.name}》` : '尚未装备参悟神通，开炉即刻参战',
    px + pw * 0.5,
    cy + 90
  );
  ctx.restore();

  // Forge CTA
  const forgeY = cy + 120;
  const canForge = st.freeForgesLeft > 0 || st.canAdForge;
  drawButton(ctx, hits, {
    id: 'dao_forge_go',
    x: px + 16,
    y: forgeY,
    w: pw - 32,
    h: 50,
    label:
      st.freeForgesLeft > 0
        ? `🔥 开炉参悟并装备（免费 ×${st.freeForgesLeft}）`
        : st.canAdForge
          ? '📺 看广告开炉参悟并装备'
          : '今日参悟观礼次数已达上限',
    variant: 'cinnabar',
    disabled: !canForge,
    fontSize: 14.5,
    radius: 14,
    pressed: pressedId === 'dao_forge_go',
    onClick: st.onForge,
  });
}

// ==================== SCREEN 4D: 七日飞升签到弹窗 ====================

export function drawSevenDayModal(
  mc: ModalContext,
  opts: {
    onClaimDay: (day: number) => void;
    onClose: () => void;
  }
): void {
  const { ctx, hits, frame, pressedId } = mc;
  drawBackdrop(ctx, frame);
  const px = frame.frameX + 14;
  const pw = frame.frameW - 28;
  const ph = Math.min(frame.viewH - frame.safeTop - frame.safeBottom - 20, 480);
  const py = Math.max(frame.safeTop + 10, Math.round((frame.viewH - ph) * 0.5));

  drawJadePanel(ctx, px, py, pw, ph, 18, '#fde047', 0.96);
  const snap = progression.getSevenDaySnapshot();

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `900 17px ${UI_FONT}`;
  ctx.fillStyle = '#fff3c4';
  ctx.fillText('🎁 七日飞升盛典', px + 16, py + 28);
  ctx.font = `600 11.5px ${UI_FONT}`;
  ctx.fillStyle = '#9efcf0';
  ctx.fillText(`累计登录第 ${snap.loginDayCount} 天 · 每日免费领重磅仙礼`, px + 16, py + 48);
  ctx.restore();

  drawButton(ctx, hits, {
    id: 'seven_close',
    x: px + pw - 50,
    y: py + 10,
    w: 40,
    h: 40,
    label: '✕',
    variant: 'ghost',
    fontSize: 16,
    radius: 20,
    pressed: pressedId === 'seven_close',
    onClick: opts.onClose,
  });

  let cy = py + 66;
  const rowH = 52;
  for (let i = 0; i < snap.days.length; i++) {
    const d = snap.days[i];
    drawJadePanel(
      ctx,
      px + 12,
      cy,
      pw - 24,
      rowH,
      10,
      d.claimable ? '#fde047' : d.claimed ? 'rgba(74, 222, 128, 0.35)' : 'rgba(148, 163, 184, 0.28)',
      0.86
    );
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `800 13px ${UI_FONT}`;
    ctx.fillStyle = d.claimable ? '#fde047' : '#e2f6f5';
    ctx.fillText(`第${d.spec.day}日 · ${d.spec.title}`, px + 22, cy + 18);
    ctx.font = `600 10.5px ${UI_FONT}`;
    ctx.fillStyle = '#9efcf0';
    ctx.fillText(truncateText(ctx, `${d.spec.subtitle}（💎+${d.spec.spiritStones}）`, pw - 134), px + 22, cy + 37);
    ctx.restore();

    drawButton(ctx, hits, {
      id: `seven_claim_${d.spec.day}`,
      x: px + pw - 96,
      y: cy + 9,
      w: 74,
      h: 34,
      label: d.claimed ? '已领取' : d.claimable ? '领取' : '未解锁',
      variant: d.claimable ? 'gold' : 'ghost',
      disabled: !d.claimable,
      fontSize: 12,
      radius: 9,
      pressed: pressedId === `seven_claim_${d.spec.day}`,
      onClick: () => opts.onClaimDay(d.spec.day),
    });
    cy += rowH + 6;
  }
}

// ==================== SCREEN 4E: 合规隐私协议摘要弹窗（纯 Canvas 兜底） ====================

export function drawPrivacyModal(
  mc: ModalContext,
  opts: {
    onClose: () => void;
  }
): void {
  const { ctx, hits, frame, pressedId } = mc;
  drawBackdrop(ctx, frame, 0.78);
  const px = frame.frameX + 18;
  const pw = frame.frameW - 36;
  const ph = 336;
  const py = Math.round((frame.viewH - ph) * 0.5);

  drawJadePanel(ctx, px, py, pw, ph, 18, '#38e8d8', 0.97);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `900 16.5px ${UI_FONT}`;
  ctx.fillStyle = '#fff5cc';
  ctx.fillText('📜 用户协议与隐私保护指引', px + 16, py + 28);
  ctx.restore();

  drawButton(ctx, hits, {
    id: 'privacy_close',
    x: px + pw - 50,
    y: py + 10,
    w: 40,
    h: 40,
    label: '✕',
    variant: 'ghost',
    fontSize: 16,
    radius: 20,
    pressed: pressedId === 'privacy_close',
    onClick: opts.onClose,
  });

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `600 12px ${UI_FONT}`;
  ctx.fillStyle = '#d8f3f4';
  const lines = [
    '1. 本游戏为 12+ 纯观礼激励（无内购）国潮修仙小游戏。',
    '2. 存档与宗门养成进度仅保存在您本机存储空间，不收集敏感个人隐私。',
    '3. 激励视频由微信 / 抖音平台官方组件提供，观礼前均明确提示奖励内容，绝无强制弹窗与诱导分享。',
    '4. 适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。',
  ];
  let ly = py + 62;
  for (const line of lines) {
    drawWrappedText(ctx, line, px + 18, ly, pw - 36, 18, 3);
    ly += 52;
  }
  ctx.restore();

  drawButton(ctx, hits, {
    id: 'privacy_ok',
    x: px + 24,
    y: py + ph - 58,
    w: pw - 48,
    h: 44,
    label: '我已知晓',
    variant: 'gold',
    fontSize: 14,
    pressed: pressedId === 'privacy_ok',
    onClick: opts.onClose,
  });
}

// ==================== WEB PREVIEW SIMULATED REWARDED AD (ZERO DOM) ====================

export function drawAdSimModal(
  mc: ModalContext,
  opts: {
    rewardLabel: string;
    secondsLeft: number;
    onCancel: () => void;
    onCompleteNow: () => void;
  }
): void {
  const { ctx, hits, frame, pressedId } = mc;
  drawBackdrop(ctx, frame, 0.84);
  const px = frame.frameX + 24;
  const pw = frame.frameW - 48;
  const ph = 248;
  const py = Math.round((frame.viewH - ph) * 0.5);

  drawJadePanel(ctx, px, py, pw, ph, 18, '#fde047', 0.98);
  const cx = px + pw * 0.5;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 12px ${UI_FONT}`;
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText('微信 / 抖音原生激励视频预览模拟', cx, py + 28);
  ctx.font = `900 17px ${UI_FONT}`;
  ctx.fillStyle = '#fff5cc';
  drawWrappedText(ctx, opts.rewardLabel, cx, py + 66, pw - 36, 22, 2);

  ctx.font = `800 22px ${UI_FONT}`;
  ctx.fillStyle = '#fde047';
  ctx.fillText(opts.secondsLeft > 0 ? `${opts.secondsLeft} 秒后发放奖励` : '观礼已完成！', cx, py + 128);
  ctx.restore();

  const halfW = Math.floor((pw - 40) * 0.44);
  drawButton(ctx, hits, {
    id: 'ad_sim_cancel',
    x: px + 16,
    y: py + 178,
    w: halfW,
    h: 44,
    label: '放弃退出',
    variant: 'ghost',
    fontSize: 13,
    pressed: pressedId === 'ad_sim_cancel',
    onClick: opts.onCancel,
  });
  drawButton(ctx, hits, {
    id: 'ad_sim_done',
    x: px + 24 + halfW,
    y: py + 178,
    w: pw - 40 - halfW,
    h: 44,
    label: opts.secondsLeft > 0 ? `请稍候 (${opts.secondsLeft}秒)` : '✨ 领取奖励',
    variant: 'gold',
    disabled: opts.secondsLeft > 0,
    fontSize: 13.5,
    pressed: pressedId === 'ad_sim_done',
    onClick: opts.onCompleteNow,
  });
}

// ==================== SHARED HELPERS ====================

function drawBackdrop(ctx: CanvasRenderingContext2D, frame: UiLayoutFrame, alpha = 0.68): void {
  ctx.save();
  ctx.fillStyle = `rgba(3, 12, 17, ${alpha})`;
  ctx.fillRect(0, 0, frame.viewW, frame.viewH);
  ctx.restore();
}

function drawKpiGrid(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  items: Array<{ label: string; value: string; color: string }>
): void {
  const gap = 8;
  const cw = Math.floor((w - gap) * 0.5);
  const ch = 48;
  for (let i = 0; i < items.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const ix = x + col * (cw + gap);
    const iy = y + row * (ch + gap);
    drawJadePanel(ctx, ix, iy, cw, ch, 10, 'rgba(232, 194, 107, 0.28)', 0.84);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 10.5px ${UI_FONT}`;
    ctx.fillStyle = '#9dd5d3';
    ctx.fillText(items[i].label, ix + cw * 0.5, iy + 15);
    ctx.font = `900 15px ${UI_FONT}`;
    ctx.fillStyle = items[i].color;
    ctx.fillText(items[i].value, ix + cw * 0.5, iy + 34);
    ctx.restore();
  }
}

export function getStaminaRefillTip(): string {
  return `观礼补给 +${STAMINA_AD_REFILL_AMOUNT} 灵气`;
}

export function canUseNativeAd(placement: Parameters<typeof platform.canShowAd>[0]): boolean {
  return platform.canShowAd(placement).allowed;
}

// ==================== WAVE-1 BRAND FACADE: 9:16 BOOT SPLASH & BOSS WARNING BANNER ====================

export function drawBootSplashScreen(
  mc: ModalContext,
  progressRatio: number,
  onSkip: () => void
): void {
  const { ctx, hits, frame } = mc;
  hits.push({ id: 'splash_skip', x: 0, y: 0, w: frame.viewW, h: frame.viewH, onClick: onSkip });

  ctx.save();
  ctx.fillStyle = '#061118';
  ctx.fillRect(0, 0, frame.viewW, frame.viewH);

  // Full 9:16 Splash Keyart (aspect-cover inside the portrait frame column)
  const splash = getSplashKeyartImage();
  if (splash && splash.naturalWidth > 0 && splash.naturalHeight > 0) {
    const imgRatio = splash.naturalWidth / splash.naturalHeight;
    const boxRatio = frame.frameW / Math.max(1, frame.viewH);
    let sx = 0;
    let sy = 0;
    let sw = splash.naturalWidth;
    let sh = splash.naturalHeight;
    if (imgRatio > boxRatio) {
      sw = Math.round(splash.naturalHeight * boxRatio);
      sx = Math.round((splash.naturalWidth - sw) * 0.5);
    } else {
      sh = Math.round(splash.naturalWidth / boxRatio);
      sy = Math.round((splash.naturalHeight - sh) * 0.5);
    }
    ctx.drawImage(splash, sx, sy, sw, sh, frame.frameX, 0, frame.frameW, frame.viewH);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, frame.viewH);
    grad.addColorStop(0, '#07141c');
    grad.addColorStop(0.55, '#0c2430');
    grad.addColorStop(1, '#040c10');
    ctx.fillStyle = grad;
    ctx.fillRect(frame.frameX, 0, frame.frameW, frame.viewH);
  }

  // Authentic brushed gold calligraphy Title Logo centered in the top 30% storm-sky negative space
  const cx = frame.frameX + frame.frameW * 0.5;
  const logoImg = getTitleLogoImage();
  const logoY = Math.max(frame.safeTop + 36, Math.round(frame.viewH * 0.11));
  if (logoImg) {
    const lw = Math.min(frame.frameW - 36, 336);
    const lh = Math.round(lw / 3);
    ctx.drawImage(logoImg, Math.round(cx - lw * 0.5), logoY, lw, lh);
  } else {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 36px ${UI_FONT}`;
    ctx.fillStyle = '#fde68a';
    ctx.fillText('万 法 归 宗', cx, logoY + 46);
  }

  // Bottom loading strip inside bottom 15% dark vignette
  const barW = Math.min(frame.frameW - 56, 280);
  const barX = Math.round(cx - barW * 0.5);
  const barY = frame.viewH - frame.safeBottom - 72;
  drawProgressBar(ctx, barX, barY, barW, 12, Math.max(0.08, Math.min(1, progressRatio)), '#d49b38', '#fef08a');

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 12px ${UI_FONT}`;
  ctx.fillStyle = 'rgba(255, 245, 204, 0.9)';
  ctx.fillText('剑阵初开 · 轻触任意处即刻镇山', cx, barY + 26);

  ctx.font = `600 9px ${UI_FONT}`;
  ctx.fillStyle = 'rgba(186, 218, 218, 0.72)';
  ctx.fillText('抵制不良游戏 · 适度游戏益脑 · 合理安排时间', cx, frame.viewH - frame.safeBottom - 16);
  ctx.restore();
}

export interface BossBannerState {
  bossName: string;
  bossElement: ElementType;
  weakness: ElementType;
  bossId?: string;
  progress: number; // 0..1 over duration
}

export function drawBossWarningBanner(
  ctx: CanvasRenderingContext2D,
  frame: UiLayoutFrame,
  banner: BossBannerState
): void {
  const t = Math.max(0, Math.min(1, banner.progress));
  const slideIn = t < 0.14 ? 1 - Math.pow(1 - t / 0.14, 3) : 1;
  const fadeOut = t > 0.8 ? Math.max(0, 1 - (t - 0.8) / 0.2) : 1;
  const alpha = Math.min(slideIn, fadeOut);
  if (alpha <= 0.01) return;

  const bw = Math.min(frame.frameW - 16, 368);
  const bh = Math.round(bw * 0.265);
  const offsetX = Math.round((1 - slideIn) * 60);
  const bx = Math.round(frame.frameX + (frame.frameW - bw) * 0.5) + offsetX;
  const by = Math.max(frame.safeTop + 142, Math.round(frame.viewH * 0.24));

  const bMeta = ELEMENT_META[banner.bossElement];
  const wMeta = ELEMENT_META[banner.weakness];

  ctx.save();
  ctx.globalAlpha = alpha;

  const bannerImg = getBossWarningBannerImage();
  if (bannerImg) {
    ctx.drawImage(bannerImg, bx, by, bw, bh);
  } else {
    drawJadePanel(ctx, bx, by, bw, bh, 14, bMeta.cssColor, 0.94, null);
  }

  // Circular clipped Boss portrait inside the ornate left dragon socket
  const sockCx = bx + bw * 0.156;
  const sockCy = by + bh * 0.505;
  const sockR = bh * 0.355;
  const portrait = banner.bossId ? getBossPortraitImage(banner.bossId) : null;
  ctx.save();
  ctx.beginPath();
  ctx.arc(sockCx, sockCy, sockR, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#090e16';
  ctx.fillRect(sockCx - sockR, sockCy - sockR, sockR * 2, sockR * 2);
  if (portrait && portrait.naturalWidth > 0) {
    const pSize = sockR * 2.15;
    ctx.drawImage(portrait, sockCx - pSize * 0.5, sockCy - pSize * 0.48, pSize, pSize);
  } else {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round(sockR * 1.0)}px ${UI_FONT}`;
    ctx.fillStyle = bMeta.cssColor;
    ctx.fillText(bMeta.icon, sockCx, sockCy + 1);
  }
  ctx.restore();

  // Boss Name + Weakness Typography inside the dark ink ribbon on right 66%
  const textX = bx + bw * 0.33;
  const textMaxW = bw * 0.6;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `800 10.5px ${UI_FONT}`;
  ctx.fillStyle = '#fb7185';
  ctx.fillText('🔥 绝世大妖压境', textX, by + bh * 0.28);

  ctx.font = `900 17px ${UI_FONT}`;
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = 'rgba(4, 10, 14, 0.94)';
  const bossTitle = truncateText(ctx, `${bMeta.icon} ${banner.bossName}`, textMaxW);
  ctx.strokeText(bossTitle, textX, by + bh * 0.53);
  ctx.fillStyle = '#fff5cc';
  ctx.fillText(bossTitle, textX, by + bh * 0.53);

  ctx.font = `800 11px ${UI_FONT}`;
  ctx.fillStyle = wMeta.cssColor;
  ctx.fillText(truncateText(ctx, `弱点破盾：${wMeta.icon}${wMeta.label}系 ×300%`, textMaxW), textX, by + bh * 0.77);

  ctx.restore();
}
