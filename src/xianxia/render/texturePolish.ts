import * as THREE from 'three';

/**
 * Shared 4x2 Shan Hai Jing minion sprite atlas layout (`public/assets/sprites/minions_atlas.png`, 1024x512).
 * Row 0 (top half): crimson_imp, shadow_runner, venom_crawler, crimson_brute.
 * Row 1 (bottom half): bi_fang_spark, fei_yi_frost, qiong_qi_raider, xuan_gui_shell.
 */
export const MINION_ATLAS_COLS = 4;
export const MINION_ATLAS_ROWS = 2;

/**
 * Normalized UV inset applied around every atlas cell to prevent neighbor texel / mipmap bleed
 * while staying safely inside the 14px per-cell transparent margin created by optimize-sprites.py.
 */
export const MINION_ATLAS_INSET = 0.008;

export interface AtlasUvRect {
  /** Left UV coordinate in [0, 1] */
  u0: number;
  /** Bottom UV coordinate in [0, 1] (Three.js flipY=true convention: row 0 is top half) */
  v0: number;
  /** Cell UV width after safety inset */
  uScale: number;
  /** Cell UV height after safety inset */
  vScale: number;
  /** Clamped column index (0..cols-1) */
  col: number;
  /** Clamped row index (0..rows-1) */
  row: number;
}

export interface EnvironmentTexturePolishOptions {
  repeatX?: number;
  repeatY?: number;
  /** Set false for non-color data maps (roughness / bump / normal). Defaults to true (sRGB color). */
  isColor?: boolean;
}

function resolveSafeAnisotropy(renderer?: THREE.WebGLRenderer | null, cap = 8): number {
  if (!renderer || !renderer.capabilities || typeof renderer.capabilities.getMaxAnisotropy !== 'function') {
    return Math.min(4, cap);
  }
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  return Math.max(1, Math.min(cap, Number.isFinite(maxAniso) ? maxAniso : 4));
}

/**
 * Polishes an HD-2D sprite / billboard / atlas texture for razor-sharp silhouette readability
 * at tilted 3D isometric camera angles without bright fringes or shimmer:
 * - SRGBColorSpace for true Guochao gold/jade pigment saturation
 * - Trilinear mipmapping (`LinearMipmapLinearFilter`) + anisotropic filtering (`min(8, maxAnisotropy)`)
 * - ClampToEdgeWrapping to avoid wrap-around edge seams
 */
export function polishSpriteTexture(
  tex: THREE.Texture,
  renderer?: THREE.WebGLRenderer | null
): THREE.Texture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = resolveSafeAnisotropy(renderer, 8);
  if (tex.image) {
    tex.needsUpdate = true;
  }
  return tex;
}

/**
 * Polishes tiled courtyard / ground / stone environment textures for crisp angled viewing clarity:
 * - RepeatWrapping with optional repeat scale
 * - Anisotropic filtering (`min(8, maxAnisotropy)`) eliminating distant oblique floor blur
 * - Trilinear mipmapping + optional sRGB color space
 */
export function polishEnvironmentTexture(
  tex: THREE.Texture,
  renderer?: THREE.WebGLRenderer | null,
  opts?: EnvironmentTexturePolishOptions
): THREE.Texture {
  if (opts?.isColor !== false) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (opts?.repeatX !== undefined || opts?.repeatY !== undefined) {
    tex.repeat.set(opts.repeatX ?? tex.repeat.x, opts.repeatY ?? tex.repeat.y);
  }
  tex.anisotropy = resolveSafeAnisotropy(renderer, 8);
  if (tex.image) {
    tex.needsUpdate = true;
  }
  return tex;
}

/**
 * Computes the inset UV rectangle for `(col, row)` inside a `cols x rows` sprite atlas
 * using Three.js's default `flipY = true` convention (`row = 0` = top strip, `row = rows - 1` = bottom strip).
 * Ready for instanced shader `vec4(u0, v0, uScale, vScale)` attributes or `Texture.offset / repeat`.
 */
export function computeAtlasUvRect(
  col: number,
  row: number,
  cols = MINION_ATLAS_COLS,
  rows = MINION_ATLAS_ROWS,
  inset = MINION_ATLAS_INSET
): AtlasUvRect {
  const safeCols = Math.max(1, Math.floor(cols));
  const safeRows = Math.max(1, Math.floor(rows));
  const clampedCol = Math.max(0, Math.min(safeCols - 1, Math.floor(col)));
  const clampedRow = Math.max(0, Math.min(safeRows - 1, Math.floor(row)));

  const cellW = 1 / safeCols;
  const cellH = 1 / safeRows;
  const safeInsetU = Math.max(0, Math.min(cellW * 0.2, inset));
  const safeInsetV = Math.max(0, Math.min(cellH * 0.2, inset));

  const u0 = clampedCol * cellW + safeInsetU;
  // Row 0 is the top strip in PNG space -> highest V band in Three.js flipY=true UV space
  const v0 = 1 - (clampedRow + 1) * cellH + safeInsetV;
  const uScale = cellW - safeInsetU * 2;
  const vScale = cellH - safeInsetV * 2;

  return {
    u0,
    v0,
    uScale,
    vScale,
    col: clampedCol,
    row: clampedRow,
  };
}
