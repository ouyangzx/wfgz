/**
 * Shared Guochao UI Image & 9-Slice Atlas Loader for 《万法归宗》.
 * Works identically in Web browsers and WeChat/Douyin native zero-DOM Canvas2D (`wxAdapter.ts` patches `Image`).
 */

import { platform } from '../../platform/minigame';
import { UI_ATLAS_RECTS, UiAtlasSpriteKey } from './uiAtlasManifest';

export type LoadedUiImage = HTMLImageElement;

const listeners = new Set<() => void>();
let atlasImg: LoadedUiImage | null = null;
let atlasLoaded = false;
let titleLogoImg: LoadedUiImage | null = null;
let titleLogoLoaded = false;
let splashImg: LoadedUiImage | null = null;
let splashLoaded = false;
let splashDisposed = false;
let bossBannerImg: LoadedUiImage | null = null;
let bossBannerLoaded = false;

const bossPortraitCache = new Map<string, { img: LoadedUiImage; loaded: boolean }>();

function notifyListeners(): void {
  for (const cb of listeners) {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  }
}

function normalizeRuntimeUrl(url: string): string {
  return platform.kind !== 'web' ? url.replace(/^\.\//, '') : url;
}

function createPlatformImage(url: string, onLoad: () => void): LoadedUiImage | null {
  const g = globalThis as unknown as { Image?: new () => HTMLImageElement };
  if (typeof g.Image !== 'function') return null;
  const img = new g.Image();
  const handleLoad = () => {
    onLoad();
    notifyListeners();
  };
  const handleError = () => {
    // Graceful vector fallback on offline / missing image
  };
  if (typeof img.addEventListener === 'function') {
    img.addEventListener('load', handleLoad);
    img.addEventListener('error', handleError);
  } else {
    img.onload = handleLoad;
    img.onerror = handleError;
  }
  img.src = normalizeRuntimeUrl(url);
  return img;
}

export function subscribeUiAssetsLoaded(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function preloadCoreUiAssets(): void {
  getUiCoreAtlasImage();
  getTitleLogoImage();
}

export function getUiCoreAtlasImage(): LoadedUiImage | null {
  if (!atlasImg) {
    atlasImg = createPlatformImage('./assets/ui/ui_core_atlas.webp', () => {
      atlasLoaded = true;
    });
  }
  return atlasLoaded ? atlasImg : null;
}

export function getTitleLogoImage(): LoadedUiImage | null {
  if (!titleLogoImg) {
    titleLogoImg = createPlatformImage('./assets/ui/title_logo_wanfa.webp', () => {
      titleLogoLoaded = true;
    });
  }
  return titleLogoLoaded ? titleLogoImg : null;
}

export function getSplashKeyartImage(): LoadedUiImage | null {
  if (splashDisposed) return null;
  if (!splashImg) {
    splashImg = createPlatformImage('./assets/ui/splash_keyart_9x16.webp', () => {
      if (!splashDisposed) splashLoaded = true;
    });
  }
  return splashLoaded && !splashDisposed ? splashImg : null;
}

/** Immediately releases splash keyart VRAM/bitmap upon entering Lobby or Battle! */
export function disposeSplashKeyartImage(): void {
  splashDisposed = true;
  splashLoaded = false;
  if (splashImg) {
    try {
      splashImg.onload = null;
      splashImg.onerror = null;
      splashImg.src = '';
    } catch {
      // ignore native image reset quirks
    }
    splashImg = null;
  }
}

export function getBossWarningBannerImage(): LoadedUiImage | null {
  if (!bossBannerImg) {
    const startLoad = () => {
      if (bossBannerImg) return;
      const url = platform.resolveMetaArtAssetUrl('boss_warning_banner.webp');
      bossBannerImg = createPlatformImage(url, () => {
        bossBannerLoaded = true;
      });
    };
    if (platform.kind !== 'web') {
      void platform.loadSubpackage('meta_art').then((ok) => {
        if (ok) startLoad();
      });
    } else {
      startLoad();
    }
  }
  return bossBannerLoaded ? bossBannerImg : null;
}

const MAIN_PKG_BOSS_IDS = new Set(['flame_lord']);

export function getBossPortraitImage(bossId: string): LoadedUiImage | null {
  if (!bossId) return null;
  const cached = bossPortraitCache.get(bossId);
  if (cached) return cached.loaded ? cached.img : null;

  const isMainPkg = MAIN_PKG_BOSS_IDS.has(bossId);
  const fileName = isMainPkg ? `boss_${bossId}.webp` : `boss_${bossId}.png`;
  const url = isMainPkg ? `./assets/sprites/${fileName}` : platform.resolveMetaArtAssetUrl(fileName);

  const entry = { img: null as unknown as LoadedUiImage, loaded: false };
  bossPortraitCache.set(bossId, entry);

  const startLoad = () => {
    const img = createPlatformImage(url, () => {
      entry.loaded = true;
    });
    if (img) entry.img = img;
  };

  if (!isMainPkg && platform.kind !== 'web') {
    void platform.loadSubpackage('meta_art').then((ok) => {
      if (ok) startLoad();
    });
  } else {
    startLoad();
  }
  return null;
}

/**
 * Draw any non-9-slice sprite from `ui_core_atlas.webp` cleanly into `(dx, dy, dw, dh)`.
 * Returns true if atlas was ready and drawn, false if caller should fall back to vector drawing.
 */
export function drawUiAtlasSprite(
  ctx: CanvasRenderingContext2D,
  key: UiAtlasSpriteKey,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  alpha = 1
): boolean {
  const img = getUiCoreAtlasImage();
  if (!img) return false;
  const rect = UI_ATLAS_RECTS[key];
  if (!rect) return false;
  if (alpha < 0.999) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, dx, dy, dw, dh);
    ctx.restore();
  } else {
    ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, dx, dy, dw, dh);
  }
  return true;
}

/**
 * Draw a 9-slice Guochao frame/button from `ui_core_atlas.webp` with crisp unstretched corners!
 * Automatically scales corner thickness proportionally if destination box is small.
 */
export function drawUiAtlasNineSlice(
  ctx: CanvasRenderingContext2D,
  key: 'frame_jade_modal' | 'frame_gold_card' | 'btn_cinnabar_pill',
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  borderScale = 0.52,
  alpha = 1
): boolean {
  const img = getUiCoreAtlasImage();
  if (!img) return false;
  const rect = UI_ATLAS_RECTS[key];
  if (!rect || !rect.slice) return false;

  const { x: sx, y: sy, w: sw, h: sh, slice } = rect;
  const sl = slice.left;
  const sr = slice.right;
  const st = slice.top;
  const sb = slice.bottom;
  const scw = Math.max(1, sw - sl - sr);
  const sch = Math.max(1, sh - st - sb);

  // Cap corner inset so destination never inverts on compact buttons/cards
  const maxXScale = dw / Math.max(1, sl + sr + 4);
  const maxYScale = dh / Math.max(1, st + sb + 4);
  const effScale = Math.min(borderScale, maxXScale, maxYScale);
  const dl = Math.max(2, Math.round(sl * effScale));
  const dr = Math.max(2, Math.round(sr * effScale));
  const dt = Math.max(2, Math.round(st * effScale));
  const db = Math.max(2, Math.round(sb * effScale));
  const dcw = Math.max(0, dw - dl - dr);
  const dch = Math.max(0, dh - dt - db);

  ctx.save();
  if (alpha < 0.999) ctx.globalAlpha *= alpha;

  // 4 corners
  ctx.drawImage(img, sx, sy, sl, st, dx, dy, dl, dt);
  ctx.drawImage(img, sx + sw - sr, sy, sr, st, dx + dw - dr, dy, dr, dt);
  ctx.drawImage(img, sx, sy + sh - sb, sl, sb, dx, dy + dh - db, dl, db);
  ctx.drawImage(img, sx + sw - sr, sy + sh - sb, sr, sb, dx + dw - dr, dy + dh - db, dr, db);

  // 4 edges + center
  if (dcw > 0) {
    ctx.drawImage(img, sx + sl, sy, scw, st, dx + dl, dy, dcw, dt);
    ctx.drawImage(img, sx + sl, sy + sh - sb, scw, sb, dx + dl, dy + dh - db, dcw, db);
  }
  if (dch > 0) {
    ctx.drawImage(img, sx, sy + st, sl, sch, dx, dy + dt, dl, dch);
    ctx.drawImage(img, sx + sw - sr, sy + st, sr, sch, dx + dw - dr, dy + dt, dr, dch);
  }
  if (dcw > 0 && dch > 0) {
    ctx.drawImage(img, sx + sl, sy + st, scw, sch, dx + dl, dy + dt, dcw, dch);
  }

  ctx.restore();
  return true;
}
