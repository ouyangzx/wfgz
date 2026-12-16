/**
 * Zero-DOM Canvas 2D UI Primitives & 3-Segment Anchor Layout for 《万法归宗》 Mini-Game.
 * Pure Canvas2D — zero HTML/CSS DOM dependencies; works identically on WeChat, Douyin, and Web preview.
 */

import { drawUiAtlasNineSlice, drawUiAtlasSprite } from '../ui/uiAtlasLoader';
import { UiAtlasSpriteKey } from '../ui/uiAtlasManifest';

export interface UiHitRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  disabled?: boolean;
  onClick: () => void;
}

export interface UiLayoutFrame {
  /** Full logical viewport width/height (CSS pixels / wx windowWidth). */
  viewW: number;
  viewH: number;
  /** Centered 9:16 portrait safe column (equals full viewW on portrait phones; centered column on wide desktop). */
  frameX: number;
  frameW: number;
  safeTop: number;
  safeBottom: number;
  menuButtonRight: number;
  menuButtonBottom: number;
  /** Scale factor normalized to 390px baseline width (clamped [0.86, 1.18]). */
  scale: number;
}

export const UI_FONT = '-apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';

export function computeUiLayoutFrame(
  viewW: number,
  viewH: number,
  safeTop: number,
  safeBottom: number,
  menuButtonRight: number,
  menuButtonBottom: number
): UiLayoutFrame {
  const isWideDesktop = viewW > viewH * 0.78;
  const frameW = isWideDesktop ? Math.min(viewW - 24, Math.max(360, Math.round(viewH * 0.54))) : viewW;
  const frameX = Math.round((viewW - frameW) * 0.5);
  const effSafeTop = isWideDesktop ? 12 : Math.max(10, safeTop);
  const effSafeBottom = isWideDesktop ? 12 : Math.max(10, safeBottom);
  const effMenuRight = isWideDesktop
    ? frameX + frameW - 10
    : Math.max(frameX + 200, Math.min(frameX + frameW - 10, menuButtonRight));
  const effMenuBottom = isWideDesktop ? effSafeTop + 34 : Math.max(effSafeTop + 34, menuButtonBottom);
  const scale = Math.max(0.86, Math.min(1.18, frameW / 390));
  return {
    viewW,
    viewH,
    frameX,
    frameW,
    safeTop: effSafeTop,
    safeBottom: effSafeBottom,
    menuButtonRight: effMenuRight,
    menuButtonBottom: effMenuBottom,
    scale,
  };
}

export function traceRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.arcTo(x + w, y, x + w, y + rad, rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  ctx.lineTo(x + rad, y + h);
  ctx.arcTo(x, y + h, x, y + h - rad, rad);
  ctx.lineTo(x, y + rad);
  ctx.arcTo(x, y, x + rad, y, rad);
  ctx.closePath();
}

export function drawJadePanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 16,
  borderColor = 'rgba(232, 194, 107, 0.55)',
  bgAlpha = 0.92,
  frameKey: 'frame_jade_modal' | 'frame_gold_card' | null = 'frame_jade_modal'
): void {
  ctx.save();
  // Prefer crisp Guochao 9-slice frame from ui_core_atlas.webp when decoded (with seamless vector fallback on Frame 0)
  if (frameKey && w >= 64 && h >= 56 && drawUiAtlasNineSlice(ctx, frameKey, x, y, w, h, frameKey === 'frame_gold_card' ? 0.44 : 0.42, Math.min(1, bgAlpha + 0.04))) {
    ctx.restore();
    return;
  }
  traceRoundRect(ctx, x, y, w, h, radius);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, `rgba(14, 42, 50, ${bgAlpha})`);
  grad.addColorStop(1, `rgba(6, 20, 26, ${Math.min(0.98, bgAlpha + 0.05)})`);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  // Inner top gilded highlight hairline
  ctx.beginPath();
  ctx.moveTo(x + radius, y + 1.2);
  ctx.lineTo(x + w - radius, y + 1.2);
  ctx.strokeStyle = 'rgba(255, 242, 190, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

export interface ButtonDrawOptions {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  subLabel?: string;
  atlasIcon?: UiAtlasSpriteKey;
  variant?: 'gold' | 'cinnabar' | 'jade' | 'ghost';
  disabled?: boolean;
  pressed?: boolean;
  radius?: number;
  fontSize?: number;
  redDot?: number;
  onClick: () => void;
}

export function drawButton(
  ctx: CanvasRenderingContext2D,
  hits: UiHitRect[],
  opts: ButtonDrawOptions
): void {
  const {
    id,
    x,
    y,
    w,
    h,
    label,
    subLabel,
    atlasIcon,
    variant = 'gold',
    disabled = false,
    pressed = false,
    radius = 12,
    fontSize = 14,
    redDot = 0,
    onClick,
  } = opts;

  hits.push({ id, x, y, w, h, disabled, onClick });

  ctx.save();
  const dy = pressed && !disabled ? 1.5 : 0;

  if (disabled) {
    traceRoundRect(ctx, x, y + dy, w, h, radius);
    ctx.fillStyle = 'rgba(24, 38, 44, 0.72)';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.stroke();
  } else if (variant === 'cinnabar') {
    if (!(w >= 88 && h >= 32 && drawUiAtlasNineSlice(ctx, 'btn_cinnabar_pill', x - 3, y + dy - 2, w + 6, h + 4, 0.56))) {
      traceRoundRect(ctx, x, y + dy, w, h, radius);
      const g = ctx.createLinearGradient(x, y + dy, x, y + h + dy);
      g.addColorStop(0, '#ef4444');
      g.addColorStop(0.55, '#b91c1c');
      g.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fde68a';
      ctx.stroke();
    }
  } else if (variant === 'gold') {
    traceRoundRect(ctx, x, y + dy, w, h, radius);
    const g = ctx.createLinearGradient(x, y + dy, x, y + h + dy);
    g.addColorStop(0, '#f6d57a');
    g.addColorStop(0.55, '#d49b38');
    g.addColorStop(1, '#9b6c22');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#fff5cc';
    ctx.stroke();
  } else if (variant === 'jade') {
    traceRoundRect(ctx, x, y + dy, w, h, radius);
    const g = ctx.createLinearGradient(x, y + dy, x, y + h + dy);
    g.addColorStop(0, 'rgba(20, 66, 78, 0.94)');
    g.addColorStop(1, 'rgba(9, 32, 40, 0.96)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.65)';
    ctx.stroke();
  } else {
    traceRoundRect(ctx, x, y + dy, w, h, radius);
    ctx.fillStyle = 'rgba(10, 28, 36, 0.8)';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(232, 194, 107, 0.42)';
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const textColor = disabled
    ? 'rgba(186, 204, 210, 0.55)'
    : variant === 'gold'
      ? '#1d1002'
      : variant === 'cinnabar'
        ? '#fff8dc'
        : '#eefcfb';

  const iconPad = atlasIcon ? Math.min(20, Math.max(14, h - 10)) : 0;
  let textOffsetX = 0;
  if (atlasIcon && iconPad > 0) {
    ctx.font = `800 ${fontSize}px ${UI_FONT}`;
    const labelW = Math.min(w - iconPad - 18, ctx.measureText(label).width);
    const groupW = iconPad + 5 + labelW;
    const iconX = x + (w - groupW) * 0.5;
    const iconY = y + dy + (subLabel ? h * 0.38 : h * 0.5) - iconPad * 0.5;
    if (drawUiAtlasSprite(ctx, atlasIcon, iconX, iconY, iconPad, iconPad, disabled ? 0.5 : 1)) {
      textOffsetX = (iconPad + 5) * 0.5;
    }
  }

  ctx.fillStyle = textColor;
  if (subLabel) {
    ctx.font = `800 ${fontSize}px ${UI_FONT}`;
    ctx.fillText(truncateText(ctx, label, w - 14 - iconPad), x + w * 0.5 + textOffsetX, y + dy + h * 0.38);
    ctx.font = `600 ${Math.max(10, fontSize - 3)}px ${UI_FONT}`;
    ctx.fillStyle = disabled ? 'rgba(186, 204, 210, 0.45)' : variant === 'gold' ? 'rgba(29, 16, 2, 0.82)' : '#fde68a';
    ctx.fillText(truncateText(ctx, subLabel, w - 14), x + w * 0.5, y + dy + h * 0.72);
  } else {
    ctx.font = `800 ${fontSize}px ${UI_FONT}`;
    ctx.fillText(truncateText(ctx, label, w - 14 - iconPad), x + w * 0.5 + textOffsetX, y + dy + h * 0.51);
  }

  if (redDot > 0) {
    const rx = x + w - 7;
    const ry = y + 7 + dy;
    ctx.beginPath();
    ctx.arc(rx, ry, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#ef4444';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#fff5cc';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 9px ${UI_FONT}`;
    ctx.fillText(redDot > 9 ? '9+' : String(redDot), rx, ry + 0.5);
  }

  ctx.restore();
}

export function drawProgressBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  fillStart: string,
  fillEnd: string,
  label?: string,
  trackBg = 'rgba(4, 16, 22, 0.84)',
  border = 'rgba(232, 194, 107, 0.42)'
): void {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const rad = h * 0.5;
  ctx.save();
  traceRoundRect(ctx, x, y, w, h, rad);
  ctx.fillStyle = trackBg;
  ctx.fill();

  if (clamped > 0.005) {
    const fw = Math.max(h * 0.7, w * clamped);
    traceRoundRect(ctx, x, y, Math.min(w, fw), h, rad);
    const g = ctx.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, fillStart);
    g.addColorStop(1, fillEnd);
    ctx.fillStyle = g;
    ctx.fill();
  }

  traceRoundRect(ctx, x, y, w, h, rad);
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = border;
  ctx.stroke();

  if (label) {
    ctx.font = `800 ${Math.max(9.5, Math.min(12, h - 2))}px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgba(4, 12, 16, 0.88)';
    ctx.strokeText(label, x + w * 0.5, y + h * 0.52);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x + w * 0.5, y + h * 0.52);
  }
  ctx.restore();
}

export function drawPillBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  text: string,
  accent = '#fde68a',
  bg = 'rgba(8, 28, 36, 0.86)',
  atlasIcon?: UiAtlasSpriteKey
): void {
  ctx.save();
  traceRoundRect(ctx, x, y, w, h, h * 0.5);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = accent;
  ctx.stroke();
  ctx.font = `800 ${Math.max(10, Math.min(12.5, h * 0.52))}px ${UI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = accent;
  let tx = x + w * 0.5;
  let maxTextW = w - 12;
  if (atlasIcon) {
    const ic = Math.min(18, Math.max(13, h - 6));
    if (drawUiAtlasSprite(ctx, atlasIcon, x + 7, y + (h - ic) * 0.5, ic, ic)) {
      tx = x + ic * 0.5 + 4 + (w - ic - 8) * 0.5;
      maxTextW = w - ic - 14;
    }
  }
  ctx.fillText(truncateText(ctx, text, maxTextW), tx, y + h * 0.52);
  ctx.restore();
}

export interface CircleActionOptions {
  id: string;
  cx: number;
  cy: number;
  r: number;
  icon: string;
  atlasIcon?: UiAtlasSpriteKey;
  label: string;
  accent: string;
  fillRatio?: number;
  badgeText?: string;
  activeGlow?: boolean;
  glowColor?: string;
  showArcWhenDisabled?: boolean;
  disabled?: boolean;
  pressed?: boolean;
  onClick: () => void;
}

export function drawCircleActionButton(
  ctx: CanvasRenderingContext2D,
  hits: UiHitRect[],
  opts: CircleActionOptions
): void {
  const {
    id,
    cx,
    cy,
    r,
    icon,
    atlasIcon,
    label,
    accent,
    fillRatio = 1,
    badgeText,
    activeGlow = false,
    glowColor = 'rgba(250, 204, 21, 0.3)',
    showArcWhenDisabled = false,
    disabled = false,
    pressed = false,
    onClick,
  } = opts;

  hits.push({ id, x: cx - r - 4, y: cy - r - 4, w: (r + 4) * 2, h: (r + 4) * 2, disabled, onClick });

  ctx.save();
  const dy = pressed && !disabled ? 1.5 : 0;

  if (activeGlow && !disabled) {
    ctx.beginPath();
    ctx.arc(cx, cy + dy, r + 6, 0, Math.PI * 2);
    ctx.fillStyle = glowColor;
    ctx.fill();
  }

  // Ornate Guochao Lotus Ring backdrop from ui_core_atlas.webp (with crisp radial fallback)
  const ringDia = (r + 5) * 2;
  const drewAtlasRing = drawUiAtlasSprite(
    ctx,
    'ring_lotus_btn',
    cx - ringDia * 0.5,
    cy + dy - ringDia * 0.5,
    ringDia,
    ringDia,
    disabled ? 0.45 : 0.96
  );

  if (!drewAtlasRing) {
    ctx.beginPath();
    ctx.arc(cx, cy + dy, r, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(cx, cy + dy - r * 0.3, r * 0.15, cx, cy + dy, r);
    g.addColorStop(0, activeGlow ? 'rgba(62, 46, 14, 0.96)' : 'rgba(18, 52, 62, 0.94)');
    g.addColorStop(1, 'rgba(6, 20, 26, 0.96)');
    ctx.fillStyle = g;
    ctx.fill();

    ctx.lineWidth = 2.4;
    ctx.strokeStyle = disabled ? 'rgba(148, 163, 184, 0.3)' : 'rgba(232, 194, 107, 0.32)';
    ctx.stroke();
  }

  // Radial charge / ready arc
  const clamped = Math.max(0, Math.min(1, fillRatio));
  if (clamped > 0.01 && (!disabled || showArcWhenDisabled)) {
    ctx.beginPath();
    ctx.arc(cx, cy + dy, r - 1, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * clamped);
    ctx.lineWidth = disabled ? 2.4 : 3.0;
    ctx.strokeStyle = disabled ? 'rgba(192, 132, 252, 0.72)' : accent;
    ctx.stroke();
  }

  const iconSize = Math.round(r * 1.04);
  const drewIcon =
    atlasIcon !== undefined &&
    drawUiAtlasSprite(
      ctx,
      atlasIcon,
      cx - iconSize * 0.5,
      cy + dy - iconSize * 0.62,
      iconSize,
      iconSize,
      disabled ? 0.4 : 1
    );

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (!drewIcon) {
    ctx.font = `700 ${Math.round(r * 0.72)}px ${UI_FONT}`;
    ctx.fillStyle = disabled ? 'rgba(200, 210, 216, 0.45)' : '#ffffff';
    ctx.fillText(icon, cx, cy + dy - r * 0.16);
  }

  ctx.font = `800 ${Math.max(9.5, Math.round(r * 0.34))}px ${UI_FONT}`;
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = 'rgba(4, 12, 16, 0.92)';
  ctx.strokeText(label, cx, cy + dy + r * 0.52);
  ctx.fillStyle = disabled ? 'rgba(186, 204, 210, 0.45)' : accent;
  ctx.fillText(label, cx, cy + dy + r * 0.52);

  if (badgeText) {
    const bw = Math.max(24, badgeText.length * 7 + 10);
    const bh = 16;
    traceRoundRect(ctx, cx + r - bw * 0.75, cy - r - 3 + dy, bw, bh, 8);
    ctx.fillStyle = activeGlow ? '#dc2626' : 'rgba(8, 28, 36, 0.95)';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = accent;
    ctx.stroke();
    ctx.fillStyle = '#fff8dc';
    ctx.font = `800 9.5px ${UI_FONT}`;
    ctx.fillText(badgeText, cx + r - bw * 0.25, cy - r + 5.5 + dy);
  }

  ctx.restore();
}

export function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (maxWidth <= 8) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let end = text.length - 1;
  while (end > 1 && ctx.measureText(text.slice(0, end) + '…').width > maxWidth) {
    end -= 1;
  }
  return text.slice(0, Math.max(1, end)) + '…';
}

export function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 2
): number {
  const chars = Array.from(text);
  const lines: string[] = [];
  let line = '';
  for (let i = 0; i < chars.length; i++) {
    const test = line + chars[i];
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      lines.push(line);
      line = chars[i];
      if (lines.length >= maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) {
    lines.push(line);
  } else if (lines.length === maxLines && chars.length > lines.join('').length) {
    lines[maxLines - 1] = truncateText(ctx, lines[maxLines - 1], maxWidth - 8);
  }
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], x, y + i * lineHeight);
  }
  return lines.length;
}
