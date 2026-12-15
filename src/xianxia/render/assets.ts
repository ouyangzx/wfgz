import * as THREE from 'three';
import { platform } from '../../platform/minigame';

declare const __MINIGAME_NATIVE__: boolean | undefined;
const COMPILE_MINIGAME_NATIVE = typeof __MINIGAME_NATIVE__ !== 'undefined' && __MINIGAME_NATIVE__ === true;

/**
 * Shared Production PBR Texture & Optional GLB Asset Manager for 《万法归宗》.
 *
 * - Loads AI-painted & Sobel-baked 512px PBR maps from `./assets/vfx/`
 *   (strictly relative `./assets/...` for both Vite dev & WeChat/Douyin mini-game builds).
 * - Provides high-craft `MeshPhysicalMaterial` factories (Shang-Zhou bronze, Damascus immortal
 *   sword steel, translucent sapphire-jade dragon scales, carved temple bluestone courtyard)
 *   that react richly to HDR IBL (`RoomEnvironment`) + directional rim lighting.
 * - Exposes a zero-crash `attachOptionalGlbOverride()` hook so dropping any sculpted `.glb`
 *   model into `public/models/<slot>.glb` automatically upgrades that mesh with zero code edits!
 */

export interface VfxPbrTexturePack {
  // Dedicated Immortal Han-Jian Damascus Steel & Celestial Gold Rune PBR Set
  swordAlbedo: THREE.Texture;
  swordNormal: THREE.Texture;
  swordRoughness: THREE.Texture;
  swordEmissive: THREE.Texture;
  // Ancient Shang-Zhou Engraved Bronze Relic PBR Set
  bronzeAlbedo: THREE.Texture;
  bronzeNormal: THREE.Texture;
  bronzeRoughness: THREE.Texture;
  bronzeEmissive: THREE.Texture;
  // Anatomical Eastern Glacial Dragon Scales & Jade Belly Armor PBR Set
  dragonAlbedo: THREE.Texture;
  dragonNormal: THREE.Texture;
  dragonRoughness: THREE.Texture;
  dragonEmissive: THREE.Texture;
  // Hand-Painted Guochao VFX Plates (unused inkRibbon/groundScorch purged; floor PBR lazy-loaded in preview only)
  daoistSeal: THREE.Texture;
  ribbonPacked: THREE.Texture;
  scorchPacked: THREE.Texture;
  flipbookFire: THREE.Texture;
  flipbookFrost: THREE.Texture;
  flipbookThunderVoid: THREE.Texture;
  flipbookVenomWood: THREE.Texture;
  floorAlbedo: THREE.Texture;
  horizonVista: THREE.Texture;
  cloudSea: THREE.Texture;
  // Wave-1 Part 2: 4 AI-Baked MatCap Spheres + 3 Core 2D Combat VFX Brushes
  matcapSwordSteel: THREE.Texture;
  matcapAncientBronze: THREE.Texture;
  matcapIceJade: THREE.Texture;
  matcapImperialGold: THREE.Texture;
  parryWaveBrush: THREE.Texture;
  slashArcBrush: THREE.Texture;
  hitParticlesAtlas: THREE.Texture;
  lightningArc: THREE.Texture;
}

const texLoader = new THREE.TextureLoader();

let cachedPack: VfxPbrTexturePack | null = null;
let cachedDummyNeutralTex: THREE.DataTexture | null = null;

function getDummyNeutralTex(): THREE.Texture {
  if (!cachedDummyNeutralTex) {
    cachedDummyNeutralTex = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
    cachedDummyNeutralTex.needsUpdate = true;
    cachedDummyNeutralTex.userData.shared = true;
  }
  return cachedDummyNeutralTex;
}
let cachedFloorPack: {
  floorAlbedo: THREE.Texture;
  floorNormal: THREE.Texture;
  floorRoughness: THREE.Texture;
} | null = null;
let subpackageRequested = false;
const repeatTexCache = new Map<string, THREE.Texture>();
const glbCache = new Map<string, Promise<THREE.Group | null>>();

function getRepeatedTex(
  base: THREE.Texture,
  key: string,
  rx: number,
  ry: number,
  ox = 0,
  oy = 0
): THREE.Texture {
  if (
    Math.abs(base.repeat.x - rx) < 1e-3 &&
    Math.abs(base.repeat.y - ry) < 1e-3 &&
    Math.abs(base.offset.x - ox) < 1e-3 &&
    Math.abs(base.offset.y - oy) < 1e-3
  ) {
    return base;
  }
  const cacheKey = `${key}_${rx}_${ry}_${ox}_${oy}`;
  let tex = repeatTexCache.get(cacheKey);
  if (!tex) {
    tex = base.clone();
    tex.repeat.set(rx, ry);
    tex.offset.set(ox, oy);
    tex.userData.shared = true;
    // Avoid WebGL empty-image warning when cloning an async-loading Texture before onload
    if (base.image) {
      tex.needsUpdate = true;
    }
    repeatTexCache.set(cacheKey, tex);
  }
  return tex;
}

let liteMaterialMode = platform.kind !== 'web';
const matcapTextureCache = new Map<string, THREE.Texture>();

/**
 * Enables IBL-free lightweight shading for WeChat/Douyin mini-games and eco mode.
 * Coupled with omitting `RoomEnvironment` PMREM so high-metalness swords/relics never turn black.
 */
export function setLiteMaterialMode(enabled: boolean): void {
  liteMaterialMode = enabled;
}

export function isLiteMaterialMode(): boolean {
  return liteMaterialMode;
}

export type StylizedMatcapPalette = 'sword_steel' | 'ancient_bronze' | 'ice_jade' | 'imperial_gold';

function createProceduralMatcapCanvas(palette: StylizedMatcapPalette): HTMLCanvasElement {
  const size = 256;
  const c = platform.createOffscreenCanvas(size, size) as unknown as HTMLCanvasElement | null;
  if (!c) {
    throw new Error('Offscreen 2D canvas unavailable for MatCap texture');
  }
  const ctx = c.getContext('2d');
  if (ctx) {
    const half = size * 0.5;
    const baseGrad = ctx.createRadialGradient(half * 0.68, half * 0.58, size * 0.04, half, half, half);
    if (palette === 'ancient_bronze') {
      baseGrad.addColorStop(0.0, '#fff2c2');
      baseGrad.addColorStop(0.28, '#d9a452');
      baseGrad.addColorStop(0.66, '#6d4c2c');
      baseGrad.addColorStop(0.92, '#2d3b32');
      baseGrad.addColorStop(1.0, '#f59e0b');
    } else if (palette === 'ice_jade') {
      baseGrad.addColorStop(0.0, '#ffffff');
      baseGrad.addColorStop(0.26, '#a5f3fc');
      baseGrad.addColorStop(0.62, '#0ea5e9');
      baseGrad.addColorStop(0.9, '#0f3047');
      baseGrad.addColorStop(1.0, '#7ef9ff');
    } else if (palette === 'imperial_gold') {
      baseGrad.addColorStop(0.0, '#fffbeb');
      baseGrad.addColorStop(0.28, '#f6d57a');
      baseGrad.addColorStop(0.66, '#b4781f');
      baseGrad.addColorStop(0.9, '#6b1f18');
      baseGrad.addColorStop(1.0, '#fde047');
    } else {
      baseGrad.addColorStop(0.0, '#ffffff');
      baseGrad.addColorStop(0.25, '#dbeafe');
      baseGrad.addColorStop(0.6, '#64748b');
      baseGrad.addColorStop(0.9, '#1e293b');
      baseGrad.addColorStop(1.0, '#67e8f9');
    }
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, size, size);
  }
  return c;
}

/**
 * AI-Baked 256x256 Guochao MatCap sphere texture (from `vfx_pbr` subpackage) with instant
 * procedural sphere placeholder on Frame 1 and WebGL2-safe `tex.dispose()` upgrade on load!
 */
export function createStylizedMatcapTexture(palette: StylizedMatcapPalette): THREE.Texture {
  const existing = matcapTextureCache.get(palette);
  if (existing) return existing;

  const fileMap: Record<StylizedMatcapPalette, string> = {
    sword_steel: 'matcap_sword_steel.webp',
    ancient_bronze: 'matcap_ancient_bronze.webp',
    ice_jade: 'matcap_ice_jade.webp',
    imperial_gold: 'matcap_imperial_gold.webp',
  };
  const tex: THREE.Texture = new THREE.Texture(createProceduralMatcapCanvas(palette));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  tex.userData.shared = true;
  matcapTextureCache.set(palette, tex);

  const url = platform.resolveVfxAssetUrl(fileMap[palette]);
  const startLoad = () => {
    texLoader.load(
      url,
      (loaded) => {
        tex.dispose();
        tex.source = loaded.source;
        tex.needsUpdate = true;
      },
      undefined,
      () => {
        // Keep clean procedural MatCap sphere fallback if offline
      }
    );
  };
  if (platform.kind !== 'web') {
    void platform.loadSubpackage('vfx_pbr').then((ok) => {
      if (ok) startLoad();
    });
  } else {
    startLoad();
  }
  return tex;
}

export function createStylizedMatcapMaterial(
  palette: StylizedMatcapPalette,
  options?: { color?: number; map?: THREE.Texture; normalMap?: THREE.Texture; normalScale?: number; side?: THREE.Side }
): THREE.MeshMatcapMaterial {
  return new THREE.MeshMatcapMaterial({
    matcap: createStylizedMatcapTexture(palette),
    color: options?.color ?? 0xffffff,
    map: options?.map ?? null,
    normalMap: options?.normalMap ?? null,
    normalScale: options?.normalMap ? new THREE.Vector2(options.normalScale ?? 1.2, options.normalScale ?? 1.2) : undefined,
    side: options?.side ?? THREE.FrontSide,
  });
}

function createSolidFallbackImage(hex: number): HTMLCanvasElement {
  const c = platform.createOffscreenCanvas(4, 4) as unknown as HTMLCanvasElement | null;
  if (!c) {
    throw new Error('Offscreen 2D canvas unavailable for fallback texture');
  }
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = `#${hex.toString(16).padStart(6, '0')}`;
    ctx.fillRect(0, 0, 4, 4);
  }
  return c;
}

function createTransparentFallbackImage(): HTMLCanvasElement {
  const c = platform.createOffscreenCanvas(4, 4) as unknown as HTMLCanvasElement | null;
  if (!c) {
    throw new Error('Offscreen 2D canvas unavailable for transparent texture');
  }
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 4, 4);
  }
  return c;
}

const metaArtSpriteCache = new Map<string, THREE.Texture>();

/**
 * Loads a sprite texture stored in `subpackages/meta_art/` on native mini-games
 * (and `./assets/sprites/` on Web) with a transparent 4x4 placeholder so frame 1 never flashes opaque quads,
 * then disposes the 4x4 immutable WebGL2 `texStorage2D` allocation before binding the loaded image.
 */
export function loadMetaArtSpriteTexture(fileName: string, _fallbackHex = 0x1e3a46): THREE.Texture {
  const existing = metaArtSpriteCache.get(fileName);
  if (existing) return existing;

  const url = platform.resolveMetaArtAssetUrl(fileName);
  const tex: THREE.Texture = new THREE.Texture(createTransparentFallbackImage());
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  tex.userData.shared = true;
  metaArtSpriteCache.set(fileName, tex);

  const startLoad = () => {
    texLoader.load(
      url,
      (loaded) => {
        // Dispose old 4x4 immutable WebGL2 texStorage2D handle before upgrading to full resolution!
        tex.dispose();
        tex.source = loaded.source;
        tex.needsUpdate = true;
      },
      undefined,
      () => {
        // Keep safe transparent placeholder if offline
      }
    );
  };

  if (platform.kind !== 'web') {
    void platform.loadSubpackage('meta_art').then((ok) => {
      if (ok) startLoad();
    });
  } else {
    startLoad();
  }
  return tex;
}

function loadVfxTex(
  fileName: string,
  options: {
    srgb?: boolean;
    repeat?: boolean;
    repeatX?: number;
    repeatY?: number;
    fallbackHex?: number;
    alphaFallback?: boolean;
  } = {}
): THREE.Texture {
  const url = platform.resolveVfxAssetUrl(fileName);
  // Wave-0 Rule #2: Initialize with transparent 4x4 for alpha cutout plates (zero solid square flash) or safe tint for opaque PBR!
  const tex: THREE.Texture = new THREE.Texture(
    options.alphaFallback
      ? createTransparentFallbackImage()
      : createSolidFallbackImage(options.fallbackHex ?? 0x808080)
  );
  tex.colorSpace = options.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = options.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = options.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (options.repeat) {
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  tex.userData.shared = true;

  const startLoad = () => {
    texLoader.load(
      url,
      (loaded) => {
        const prevSource = tex.source;
        // Dispose old 4x4 immutable WebGL2 texStorage2D handle before upgrading dimensions!
        tex.dispose();
        tex.source = loaded.source;
        tex.needsUpdate = true;
        // Sync any repeated clones created before image completed loading
        for (const cloned of repeatTexCache.values()) {
          if (cloned.source === prevSource || cloned.source === loaded.source) {
            cloned.dispose();
            cloned.source = loaded.source;
            cloned.needsUpdate = true;
          }
        }
      },
      undefined,
      () => {
        // Safe non-black fallback on both Web and WeChat/Douyin mini-games (uses platform.createOffscreenCanvas!)
        if (!tex.image) {
          tex.image = createSolidFallbackImage(options.fallbackHex ?? 0x808080);
          tex.needsUpdate = true;
        }
      }
    );
  };

  if (platform.kind !== 'web') {
    if (!subpackageRequested) {
      subpackageRequested = true;
    }
    void platform.loadSubpackage('vfx_pbr').then((ok) => {
      if (ok) startLoad();
    });
  } else {
    startLoad();
  }
  return tex;
}

export function getVfxPbrTexturePack(): VfxPbrTexturePack {
  if (cachedPack) return cachedPack;
  // PERF-06: Skip loading the 3 roughness maps in liteMaterialMode (saves ~148KB subpkg & ~3MB VRAM) while keeping normalMap for engraved relief!
  const loadRough = (fileName: string, rx: number, ry: number, fallbackHex: number): THREE.Texture =>
    liteMaterialMode
      ? getDummyNeutralTex()
      : loadVfxTex(fileName, { srgb: false, repeat: true, repeatX: rx, repeatY: ry, fallbackHex });

  cachedPack = {
    swordAlbedo: loadVfxTex('mat_sword_albedo.jpg', { srgb: true, repeat: true, repeatX: 1, repeatY: 1.4, fallbackHex: 0x8da4ba }),
    swordNormal: loadVfxTex('mat_sword_normal.webp', { srgb: false, repeat: true, repeatX: 1, repeatY: 1.4, fallbackHex: 0x8080ff }),
    swordRoughness: loadRough('mat_sword_roughness.jpg', 1, 1.4, 0x444444),
    swordEmissive: loadVfxTex('mat_sword_emissive.jpg', { srgb: true, repeat: true, repeatX: 1, repeatY: 1.4, fallbackHex: 0x261a08 }),

    bronzeAlbedo: loadVfxTex('mat_bronze_albedo.jpg', { srgb: true, repeat: true, repeatX: 2, repeatY: 2, fallbackHex: 0x7c6a52 }),
    bronzeNormal: loadVfxTex('mat_bronze_normal.webp', { srgb: false, repeat: true, repeatX: 2, repeatY: 2, fallbackHex: 0x8080ff }),
    bronzeRoughness: loadRough('mat_bronze_roughness.jpg', 2, 2, 0x888888),
    bronzeEmissive: loadVfxTex('mat_bronze_emissive.jpg', { srgb: true, repeat: true, repeatX: 2, repeatY: 2, fallbackHex: 0x221608 }),

    dragonAlbedo: loadVfxTex('mat_dragon_albedo.jpg', { srgb: true, repeat: true, repeatX: 6, repeatY: 1, fallbackHex: 0x1c79a8 }),
    dragonNormal: loadVfxTex('mat_dragon_normal.webp', { srgb: false, repeat: true, repeatX: 6, repeatY: 1, fallbackHex: 0x8080ff }),
    dragonRoughness: loadRough('mat_dragon_roughness.jpg', 6, 1, 0x555555),
    dragonEmissive: loadVfxTex('mat_dragon_emissive.jpg', { srgb: true, repeat: true, repeatX: 6, repeatY: 1, fallbackHex: 0x0ea5e9 }),

    daoistSeal: loadVfxTex('vfx_daoist_seal.webp', { srgb: true, repeat: false, fallbackHex: 0xfde047, alphaFallback: true }),
    ribbonPacked: loadVfxTex('vfx_ribbon_packed.webp', { srgb: false, repeat: true, fallbackHex: 0xffffff, alphaFallback: true }),
    scorchPacked: loadVfxTex('vfx_scorch_packed.webp', { srgb: false, repeat: false, fallbackHex: 0x444444, alphaFallback: true }),
    flipbookFire: loadVfxTex('vfx_flipbook_fire.webp', { srgb: true, repeat: false, fallbackHex: 0xff6b26, alphaFallback: true }),
    flipbookFrost: loadVfxTex('vfx_flipbook_frost.webp', { srgb: true, repeat: false, fallbackHex: 0x38bdf8, alphaFallback: true }),
    flipbookThunderVoid: loadVfxTex('vfx_flipbook_thunder_void.webp', { srgb: true, repeat: false, fallbackHex: 0xa855f7, alphaFallback: true }),
    flipbookVenomWood: loadVfxTex('vfx_flipbook_venom_wood.webp', { srgb: true, repeat: false, fallbackHex: 0x4ade80, alphaFallback: true }),
    floorAlbedo: loadVfxTex('mat_floor_albedo.jpg', { srgb: true, repeat: true, repeatX: 5.6, repeatY: 2.45, fallbackHex: 0x1a313b }),
    horizonVista: loadVfxTex('env_horizon_ink_vista.jpg', { srgb: true, repeat: false, fallbackHex: 0x091a22 }),
    cloudSea: loadVfxTex('env_ink_cloud_sea.webp', { srgb: true, repeat: true, repeatX: 2.2, repeatY: 2.2, fallbackHex: 0x123a46, alphaFallback: true }),

    matcapSwordSteel: createStylizedMatcapTexture('sword_steel'),
    matcapAncientBronze: createStylizedMatcapTexture('ancient_bronze'),
    matcapIceJade: createStylizedMatcapTexture('ice_jade'),
    matcapImperialGold: createStylizedMatcapTexture('imperial_gold'),
    parryWaveBrush: loadVfxTex('vfx_parry_wave_brush.webp', { srgb: true, repeat: false, fallbackHex: 0x7ef9ff, alphaFallback: true }),
    slashArcBrush: loadVfxTex('vfx_slash_arc_brush.webp', { srgb: true, repeat: false, fallbackHex: 0x7ef9ff, alphaFallback: true }),
    hitParticlesAtlas: loadVfxTex('vfx_hit_particles_atlas.webp', { srgb: true, repeat: false, fallbackHex: 0xfde047, alphaFallback: true }),
    lightningArc: loadVfxTex('vfx_lightning_arc.webp', { srgb: true, repeat: true, fallbackHex: 0xffffff, alphaFallback: true }),
  };

  return cachedPack;
}

/**
 * Injects an AI-baked 256x256 Guochao MatCap reflection lookup into IBL-free `MeshStandardMaterial`
 * (`liteMaterialMode`) via `onBeforeCompile`, preserving full `normalMap`, `emissiveMap`, and
 * dynamic `emissiveIntensity` support with zero `RoomEnvironment` PMREM VRAM overhead!
 */
function attachLiteMatcapSheen(
  mat: THREE.MeshStandardMaterial,
  palette: StylizedMatcapPalette,
  strength: number
): THREE.MeshStandardMaterial {
  const matcapTex = createStylizedMatcapTexture(palette);
  mat.customProgramCacheKey = () => `wanfa_lite_matcap_${palette}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uLiteMatcap = { value: matcapTex };
    shader.uniforms.uLiteMatcapStrength = { value: strength };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uLiteMatcap;
        uniform float uLiteMatcapStrength;`
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          vec3 mcViewDir = normalize(vViewPosition);
          vec3 mcHoriz = vec3(mcViewDir.z, 0.0, -mcViewDir.x);
          vec3 mcX = length(mcHoriz) > 0.001 ? normalize(mcHoriz) : vec3(1.0, 0.0, 0.0);
          vec3 mcY = cross(mcViewDir, mcX);
          vec2 mcUv = vec2(dot(mcX, normal), dot(mcY, normal)) * 0.49 + 0.5;
          vec3 mcSample = texture2D(uLiteMatcap, clamp(mcUv, 0.01, 0.99)).rgb;
          outgoingLight = mix(outgoingLight, outgoingLight * 0.55 + mcSample * diffuseColor.rgb * 1.15, uLiteMatcapStrength);
        }
        #include <opaque_fragment>`
      );
  };
  return mat;
}

/**
 * Dedicated UV-Aligned Immortal Han-Jian Damascus Steel PBR Material (`MeshPhysicalMaterial`):
 * Cold folded Tamahagane steel bevels + mirror-polished frost cutting edges + recessed Xuan-Tie fuller
 * inlaid with glowing golden Yunlei sword runes! (`repeatX = 1` locks fuller & edges to exact 8-facet UVs!)
 */
export function createSwordPbrMaterial(options?: {
  tintHex?: number;
  emissiveHex?: number;
  emissiveIntensity?: number;
  useVertexColors?: boolean;
  repeatX?: number;
  repeatY?: number;
}): THREE.MeshStandardMaterial {
  const pack = getVfxPbrTexturePack();
  const rx = options?.repeatX ?? 1;
  const ry = options?.repeatY ?? 1.4;
  const map = getRepeatedTex(pack.swordAlbedo, 'swordAlbedo', rx, ry);
  const emissiveMap = getRepeatedTex(pack.swordEmissive, 'swordEmissive', rx, ry);

  if (liteMaterialMode) {
    // VFX-01 + Wave-1 MatCap: NormalMap relief + AI-baked Damascus Steel MatCap reflection (zero PMREM IBL cost!)
    const normalMap = getRepeatedTex(pack.swordNormal, 'swordNormal', rx, ry);
    return attachLiteMatcapSheen(
      new THREE.MeshStandardMaterial({
        color: options?.tintHex ?? 0xc8d9ea,
        vertexColors: Boolean(options?.useVertexColors),
        map,
        normalMap,
        normalScale: new THREE.Vector2(1.55, 1.55),
        roughness: 0.34,
        metalness: 0.38,
        emissive: new THREE.Color(options?.emissiveHex ?? 0xffcc55),
        emissiveMap,
        emissiveIntensity: Math.min(1.05, options?.emissiveIntensity ?? 0.95),
        side: THREE.DoubleSide,
      }),
      'sword_steel',
      0.56
    );
  }

  const normalMap = getRepeatedTex(pack.swordNormal, 'swordNormal', rx, ry);
  const roughnessMap = getRepeatedTex(pack.swordRoughness, 'swordRoughness', rx, ry);

  return new THREE.MeshPhysicalMaterial({
    color: options?.tintHex ?? 0xffffff,
    vertexColors: Boolean(options?.useVertexColors),
    map,
    normalMap,
    normalScale: new THREE.Vector2(1.85, 1.85),
    roughnessMap,
    roughness: 0.44,
    metalness: 0.86,
    clearcoat: 0.24,
    clearcoatRoughness: 0.30,
    emissive: new THREE.Color(options?.emissiveHex ?? 0xffcc55),
    emissiveMap,
    emissiveIntensity: options?.emissiveIntensity ?? 1.05,
    envMapIntensity: 1.12,
    side: THREE.DoubleSide,
  });
}

/**
 * Anatomical Sapphire-Jade Carved Ice Dragon Scales + Jade Belly Armor PBR Material (`MeshPhysicalMaterial`):
 * Head->Tail overlapping pointed crystal scales + dorsal spirit meridian vein (`v=0/1`) +
 * segmented moonlit jade ventral belly plates (`v=0.5`) when `repeatY = 1`!
 */
export function createDragonCrystalPbrMaterial(options?: {
  tintHex?: number;
  emissiveHex?: number;
  emissiveIntensity?: number;
  repeatX?: number;
  repeatY?: number;
  offsetY?: number;
}): THREE.MeshStandardMaterial {
  const pack = getVfxPbrTexturePack();
  const rx = options?.repeatX ?? 6;
  const ry = options?.repeatY ?? 1;
  const oy = options?.offsetY ?? 0;
  const map = getRepeatedTex(pack.dragonAlbedo, 'dragonAlbedo', rx, ry, 0, oy);
  const emissiveMap = getRepeatedTex(pack.dragonEmissive, 'dragonEmissive', rx, ry, 0, oy);

  if (liteMaterialMode) {
    const normalMap = getRepeatedTex(pack.dragonNormal, 'dragonNormal', rx, ry, 0, oy);
    return attachLiteMatcapSheen(
      new THREE.MeshStandardMaterial({
        color: options?.tintHex ?? 0xd8f3ff,
        map,
        normalMap,
        normalScale: new THREE.Vector2(1.8, 1.8),
        roughness: 0.3,
        metalness: 0.24,
        emissive: new THREE.Color(options?.emissiveHex ?? 0x38bdf8),
        emissiveMap,
        emissiveIntensity: Math.min(0.95, options?.emissiveIntensity ?? 0.85),
        side: THREE.DoubleSide,
      }),
      'ice_jade',
      0.54
    );
  }

  const normalMap = getRepeatedTex(pack.dragonNormal, 'dragonNormal', rx, ry, 0, oy);
  const roughnessMap = getRepeatedTex(pack.dragonRoughness, 'dragonRoughness', rx, ry, 0, oy);

  return new THREE.MeshPhysicalMaterial({
    color: options?.tintHex ?? 0xffffff,
    map,
    normalMap,
    normalScale: new THREE.Vector2(2.25, 2.25),
    roughnessMap,
    roughness: 0.36,
    metalness: 0.18,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
    iridescence: 0.55,
    iridescenceIOR: 1.45,
    emissive: new THREE.Color(options?.emissiveHex ?? 0x38bdf8),
    emissiveMap,
    emissiveIntensity: options?.emissiveIntensity ?? 0.82,
    envMapIntensity: 1.18,
    side: THREE.DoubleSide,
  });
}

/**
 * Heavy Ancient Shang-Zhou Engraved Bronze Relic PBR Material (Furnace / Pantian Seal / Armillary):
 */
export function createBronzeRelicPbrMaterial(options?: {
  tintHex?: number;
  emissiveHex?: number;
  emissiveIntensity?: number;
}): THREE.MeshStandardMaterial {
  const pack = getVfxPbrTexturePack();

  if (liteMaterialMode) {
    return attachLiteMatcapSheen(
      new THREE.MeshStandardMaterial({
        color: options?.tintHex ?? 0xd8be96,
        map: pack.bronzeAlbedo,
        normalMap: pack.bronzeNormal,
        normalScale: new THREE.Vector2(1.5, 1.5),
        roughness: 0.38,
        metalness: 0.42,
        emissive: new THREE.Color(options?.emissiveHex ?? 0xff9f38),
        emissiveMap: pack.bronzeEmissive,
        emissiveIntensity: Math.min(1.05, options?.emissiveIntensity ?? 0.98),
        side: THREE.DoubleSide,
      }),
      'ancient_bronze',
      0.56
    );
  }

  return new THREE.MeshPhysicalMaterial({
    color: options?.tintHex ?? 0xd8c3a5,
    map: pack.bronzeAlbedo,
    normalMap: pack.bronzeNormal,
    normalScale: new THREE.Vector2(1.65, 1.65),
    roughnessMap: pack.bronzeRoughness,
    roughness: 0.46,
    metalness: 0.88,
    clearcoat: 0.42,
    clearcoatRoughness: 0.26,
    emissive: new THREE.Color(options?.emissiveHex ?? 0xff9f38),
    emissiveMap: pack.bronzeEmissive,
    emissiveIntensity: options?.emissiveIntensity ?? 1.45,
    envMapIntensity: 1.5,
    side: THREE.DoubleSide,
  });
}

/**
 * Ancient Carved Temple Courtyard Bluestone Floor PBR Material:
 */
export function createCourtyardFloorPbrMaterial(): THREE.MeshStandardMaterial {
  if (!cachedFloorPack) {
    cachedFloorPack = {
      floorAlbedo: loadVfxTex('mat_floor_albedo.jpg', { srgb: true, repeat: true, repeatX: 11, repeatY: 7, fallbackHex: 0x3b4d54 }),
      floorNormal: loadVfxTex('mat_floor_normal.webp', { srgb: false, repeat: true, repeatX: 11, repeatY: 7, fallbackHex: 0x8080ff }),
      floorRoughness: loadVfxTex('mat_floor_roughness.jpg', { srgb: false, repeat: true, repeatX: 11, repeatY: 7, fallbackHex: 0xcccccc }),
    };
  }
  return new THREE.MeshStandardMaterial({
    color: 0xb6ccd1,
    map: cachedFloorPack.floorAlbedo,
    normalMap: cachedFloorPack.floorNormal,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: cachedFloorPack.floorRoughness,
    roughness: 0.84,
    metalness: 0.12,
    envMapIntensity: 0.72,
  });
}

/**
 * Optional High-Poly GLB Drop-In Slot (`public/models/<slotName>.glb`):
 * Checks once per slot name (cached). If an artist/Meshy/Hunyuan3D `.glb` file exists,
 * clones it into `parent` and hides `fallbackMesh` seamlessly — zero errors if absent!
 */
export type GlbModelSlot =
  | 'sword_han'
  | 'sword_grand'
  | 'dragon_head'
  | 'furnace_bronze'
  | 'pantian_seal'
  | 'armillary_sphere';

export function loadOptionalGlbSlot(slot: GlbModelSlot): Promise<THREE.Group | null> {
  // PERF-05: Dead-code eliminate GLTFLoader (~117KB raw) in native mini-game bundle until Phase 3 GLB slots ship
  if (COMPILE_MINIGAME_NATIVE) {
    return Promise.resolve(null);
  }
  // Opt-in flag prevents noisy 404 HEAD requests in production when public/models/ is absent
  const host = globalThis as unknown as { __ENABLE_GLB_OVERRIDES__?: boolean };
  if (!host.__ENABLE_GLB_OVERRIDES__) {
    return Promise.resolve(null);
  }
  const existing = glbCache.get(slot);
  if (existing) return existing;

  const url = `./models/${slot}.glb`;
  const finalizeGltfScene = (gltfScene: THREE.Group): THREE.Group => {
    gltfScene.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) {
        if (mesh.geometry) mesh.geometry.userData.shared = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m) m.userData.shared = true;
        }
      }
    });
    return gltfScene;
  };

  const promise = fetch(url, { method: 'HEAD' })
    .then(async (res) => {
      if (!res.ok) return null;
      const ct = res.headers.get('content-type') ?? '';
      // Vite SPA fallback returns text/html for missing files; reject HTML!
      if (ct.includes('text/html')) return null;
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const loader = new GLTFLoader();
      return new Promise<THREE.Group | null>((resolve) => {
        loader.load(
          url,
          (gltf) => resolve(finalizeGltfScene(gltf.scene)),
          undefined,
          () => resolve(null)
        );
      });
    })
    .catch(() => null);

  glbCache.set(slot, promise);
  return promise;
}

export function attachOptionalGlbOverride(
  slot: GlbModelSlot,
  parent: THREE.Object3D,
  fallbackMesh: THREE.Object3D,
  options?: { scale?: number; rotY?: number; offsetY?: number }
): void {
  void loadOptionalGlbSlot(slot).then((template) => {
    if (!template || !parent.parent) return;
    const clone = template.clone(true);
    if (options?.scale) clone.scale.setScalar(options.scale);
    if (options?.rotY) clone.rotation.y = options.rotY;
    if (options?.offsetY) clone.position.y = options.offsetY;
    clone.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });
    fallbackMesh.visible = false;
    parent.add(clone);
  });
}
