import * as THREE from 'three';
import { platform } from '../platform/minigame';
import { ELEMENT_META } from './content/elements';
import { BOSS_CATALOG } from './content/enemies';
import { ElementType, RealmId, TowerSpec } from './core/types';
import { createSwordPbrMaterial, getVfxPbrTexturePack, isLiteMaterialMode, loadMetaArtSpriteTexture } from './render/assets';
import { createHeroHanJianGeometry } from './render/vfxGeometry';
import {
  CombatMoodInput,
  REALM_ATMOSPHERE_SPECS,
  createBrazierFlamesAndEmbers,
  createCourtyardEdgeMist,
  createDriftingCourtyardPetals,
  createEnhancedAmbientMotes,
  createSanctuaryGodRays,
  createSanctuaryWardShaderMaterial,
} from './render/atmosphere';
import { setPlaneAtlasCellUv } from './render/companionsAndPortals';
import {
  MINION_ATLAS_COLS,
  MINION_ATLAS_INSET,
  MINION_ATLAS_ROWS,
  polishEnvironmentTexture,
  polishSpriteTexture,
} from './render/texturePolish';
import {
  createBaguaTexture,
  createGlowParticleTexture,
  createRuneCircleTexture,
  createStoneTileTexture,
  loadSpriteTexture,
} from './render/textures';

let activeTextureRenderer: THREE.WebGLRenderer | null = null;
const cachedSceneRuneTextures = new Map<string, THREE.CanvasTexture>();
let cachedSceneGlowTexture: THREE.CanvasTexture | null = null;

function getCachedSceneRuneTexture(colorCss: string): THREE.CanvasTexture {
  let tex = cachedSceneRuneTextures.get(colorCss);
  if (!tex) {
    tex = createRuneCircleTexture(colorCss);
    tex.userData.shared = true;
    cachedSceneRuneTextures.set(colorCss, tex);
  }
  return tex;
}

function getCachedSceneGlowTexture(): THREE.CanvasTexture {
  if (!cachedSceneGlowTexture) {
    cachedSceneGlowTexture = createGlowParticleTexture();
    cachedSceneGlowTexture.userData.shared = true;
  }
  return cachedSceneGlowTexture;
}

/**
 * Registers the active WebGLRenderer so sprite & environment textures automatically use
 * hardware-capped anisotropic filtering, SRGBColorSpace, and crisp mipmaps.
 */
export function setSceneTextureRenderer(renderer: THREE.WebGLRenderer | null): void {
  activeTextureRenderer = renderer;
}

/**
 * Single-Drawcall 4x2 Shan Hai Jing Minion Billboard Atlas Material (`minions_atlas.png`, 1024x512).
 * Uses `MINION_ATLAS_COLS/ROWS/INSET` UV scaling so all 8 archetypes render with crisp cutout
 * (`alpha >= 0.14`) and zero mipmap edge bleed, without modifying `shaders.ts`.
 */
export function createShanhaiMinionAtlasMaterial(atlasTex: THREE.Texture): THREE.ShaderMaterial {
  polishSpriteTexture(atlasTex, activeTextureRenderer);
  const uScale = 1 / MINION_ATLAS_COLS - MINION_ATLAS_INSET * 2;
  const vScale = 1 / MINION_ATLAS_ROWS - MINION_ATLAS_INSET * 2;

  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: atlasTex },
      uAtlasScale: { value: new THREE.Vector2(uScale, vScale) },
    },
    vertexShader: `
      uniform vec2 uAtlasScale;
      attribute vec2 aUvOffset;
      attribute vec3 aTint;
      attribute float aFlash;
      attribute vec2 aSquash;

      varying vec2 vUv;
      varying vec2 vLocalUv;
      varying vec3 vTint;
      varying float vFlash;

      void main() {
        vUv = aUvOffset + uv * uAtlasScale;
        vLocalUv = uv;
        vTint = aTint;
        vFlash = aFlash;

        if (aSquash.x <= 0.001 || aSquash.y <= 0.001) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        vec3 worldCenter = instanceMatrix[3].xyz;
        float c = instanceMatrix[0][0];
        float s = instanceMatrix[0][1];

        vec2 scaled = vec2(position.x * aSquash.x, position.y * aSquash.y);
        vec2 rotated = vec2(
          scaled.x * c - scaled.y * s,
          scaled.x * s + scaled.y * c
        );

        vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 worldPos = worldCenter + camRight * rotated.x + camUp * rotated.y;

        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;

      varying vec2 vUv;
      varying vec2 vLocalUv;
      varying vec3 vTint;
      varying float vFlash;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        if (tex.a < 0.14) discard;

        vec3 rawRgb = tex.rgb * vTint;
        float lum = dot(rawRgb, vec3(0.299, 0.587, 0.114));
        float cMax = max(rawRgb.r, max(rawRgb.g, rawRgb.b));
        float cMin = min(rawRgb.r, min(rawRgb.g, rawRgb.b));
        float chroma = cMax - cMin;

        // Dark-Ink Demon Horde Integration: pulls bright/pastel monster bodies (including pale cyan/white beasts)
        // into cohesive Yujian-Fengmo charcoal-ink silhouette mass while keeping fierce fiery/violet eyes bright!
        float warmOrViolet = clamp((rawRgb.r - rawRgb.g * 0.45) + max(0.0, rawRgb.b - rawRgb.g) * 0.65, 0.0, 1.0);
        float hotAccent = smoothstep(0.38, 0.76, chroma) * smoothstep(0.42, 0.85, lum) * smoothstep(0.14, 0.52, warmOrViolet);
        vec3 inkDeep = pow(max(vec3(0.0001), rawRgb), vec3(1.28)) * vec3(0.66, 0.71, 0.78);
        vec3 sootTone = mix(vec3(lum * 0.48) * vec3(0.72, 0.80, 0.88), inkDeep, 0.68);
        vec3 rgb = mix(sootTone, rawRgb * 1.18, hotAccent * 0.88);

        // Ground-contact ink shadow anchoring each minion's feet into the dark flagstones
        float footShade = mix(0.62, 1.0, smoothstep(0.0, 0.28, vLocalUv.y));
        rgb *= footShade;

        if (vFlash > 0.01) {
          rgb = mix(rgb, vec3(1.26, 1.2, 1.08), clamp(vFlash, 0.0, 1.0));
        } else if (vFlash < -0.01) {
          float f = clamp(-vFlash, 0.0, 1.0);
          vec3 iceCol = vec3(0.24, 0.82, 1.18) * (0.55 + lum * 0.78);
          rgb = mix(rgb, iceCol, f * 0.82);
        }

        gl_FragColor = vec4(rgb, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: false,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
}

/**
 * Vast Miniature Diorama Battlefield (~3x area for massive 300-600 tiny demon tides!)
 */
export const ARENA_BOUNDS = {
  gateX: -20.5,
  minX: -19.2,
  maxX: 24.5,
  minZ: -12.4,
  maxZ: 12.4,
  spawnX: 29.0,
};

export interface DioramaHandles {
  gateBarrier: THREE.Mesh;
  baguaDisc: THREE.Mesh;
  lanternLights: THREE.PointLight[];
  floatingCrystals: THREE.Mesh[];
  /** Upper central archway roof + upper pillar shafts + vertical Bagua + rear Sanctuary Hall hidden in 9:16 rotated portrait camera. */
  portraitOccluderGroup: THREE.Group;
  /** Low-profile carved lotus pier capitals & ground-threshold Bagua medallion shown only in 9:16 portrait view (VFX-02). */
  portraitLowGateGroup: THREE.Group;
  /** Ground-threshold Bagua disc rotated when in portrait mode. */
  portraitGroundBagua: THREE.Mesh;
  /** Wave-1 #1: Dynamically tints sky, fog, courtyard floor, ink mountain horizon & cloud sea across all 6 Realms! */
  setRealmAtmosphere: (realmId: RealmId) => void;
  /** Live Atmosphere Director: smooth torch flicker, Boss storm deepening, Ultimate celestial radiance & ward barrier shader! */
  updateAtmosphere: (mood: CombatMoodInput) => void;
  /** Toggles decorative mist & drifting petals for eco quality tier without touching gameplay silhouettes. */
  setAtmosphereEcoMode: (eco: boolean) => void;
}

export interface HeroVisual {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  swordBoard: THREE.Mesh;
  orbitGroup: THREE.Group;
  orbitSwords: THREE.Mesh[];
  auraRing: THREE.Mesh;
  spriteMesh?: THREE.Mesh;
  dharmaAvatarMesh: THREE.Mesh;
}

export interface FocusReticleVisual {
  root: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
}

export interface TowerGhostVisual {
  root: THREE.Group;
  rangeRing: THREE.Mesh;
  coreDisc: THREE.Mesh;
  beacon: THREE.Mesh;
  setAppearance: (colorHex: number, valid: boolean) => void;
}

export interface BossVisual {
  root: THREE.Group;
  bodyMeshes: THREE.Mesh[];
  shieldMesh: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  baseColor: THREE.Color;
  spriteMesh?: THREE.Mesh;
}

export interface TowerVisual {
  root: THREE.Group;
  topCrystal: THREE.Mesh;
  rangeRing: THREE.Mesh;
  spriteMesh?: THREE.Mesh;
}

function flatMat(
  color: number,
  options?: {
    emissive?: number;
    emissiveIntensity?: number;
    roughness?: number;
    metalness?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    depthWrite?: boolean;
    map?: THREE.Texture;
  }
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    roughness: options?.roughness ?? 0.78,
    metalness: options?.metalness ?? 0.12,
    emissive: options?.emissive ?? 0x000000,
    emissiveIntensity: options?.emissiveIntensity ?? 0,
    transparent: options?.transparent ?? false,
    opacity: options?.opacity ?? 1,
    side: options?.side ?? THREE.FrontSide,
    depthWrite: options?.depthWrite ?? true,
    map: options?.map ?? null,
  });
}

function hexToCss(colorHex: number): string {
  return `#${colorHex.toString(16).padStart(6, '0')}`;
}

let cachedContactShadowTex: THREE.CanvasTexture | null = null;

/**
 * Soft radial contact shadow texture grounding HD-2D sprite billboards cleanly onto the 3D stone plaza.
 */
function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const size = 64;
  const canvas = platform.createOffscreenCanvas(size, size) as unknown as HTMLCanvasElement | null;
  if (!canvas) throw new Error('Offscreen 2D canvas unavailable for contact shadow');
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 2, half, half, half - 1);
    grad.addColorStop(0.0, 'rgba(3, 9, 14, 0.72)');
    grad.addColorStop(0.45, 'rgba(4, 11, 16, 0.44)');
    grad.addColorStop(0.8, 'rgba(5, 13, 19, 0.14)');
    grad.addColorStop(1.0, 'rgba(5, 13, 19, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  cachedContactShadowTex = tex;
  return tex;
}

function createGroundedShadowDisc(radius: number, y = 0.032, opacity = 0.85): THREE.Mesh {
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = y;
  return shadow;
}

/**
 * Creates a soft rectangular edge-vignette CanvasTexture that deepens courtyard margins
 * while keeping the sunlit center crystal clear for dramatic miniature diorama contrast.
 */
function createCourtyardVignetteTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = platform.createOffscreenCanvas(w, h) as unknown as HTMLCanvasElement | null;
  if (!canvas) throw new Error('Offscreen 2D canvas unavailable for vignette');
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, w, h);

    // Top & bottom parapet margin shading (+Z / -Z edges: rich dark sumi-e framing along bridge rails)
    const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.32);
    topGrad.addColorStop(0.0, 'rgba(6, 13, 18, 0.54)');
    topGrad.addColorStop(0.48, 'rgba(8, 17, 23, 0.22)');
    topGrad.addColorStop(1.0, 'rgba(8, 17, 23, 0.0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, w, h * 0.32);

    const botGrad = ctx.createLinearGradient(0, h, 0, h * 0.68);
    botGrad.addColorStop(0.0, 'rgba(6, 13, 18, 0.56)');
    botGrad.addColorStop(0.48, 'rgba(8, 17, 23, 0.24)');
    botGrad.addColorStop(1.0, 'rgba(8, 17, 23, 0.0)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, h * 0.68, w, h * 0.32);

    // Far-right demonic approach shadow edge (deep crimson-ink menace for the demon tide entrance)
    const rightGrad = ctx.createLinearGradient(w, 0, w * 0.72, 0);
    rightGrad.addColorStop(0.0, 'rgba(18, 7, 10, 0.52)');
    rightGrad.addColorStop(0.55, 'rgba(12, 8, 14, 0.2)');
    rightGrad.addColorStop(1.0, 'rgba(12, 8, 14, 0.0)');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(w * 0.72, 0, w * 0.28, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Lightweight Fresnel rim-glow ShaderMaterial for Boss Shield Dome:
 * transparent center keeps the HD-2D Boss illustration crystal-clear while the outer
 * silhouette pulses with luminous crystalline elemental energy.
 */
function createBossFresnelShieldMaterial(colorHex: number): THREE.ShaderMaterial {
  const color = new THREE.Color(colorHex);
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vLocalPos = position;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uTime;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        float ndotv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), 2.35);
        float scan = 0.82 + 0.18 * sin(vLocalPos.y * 4.2 - uTime * 3.6);
        float alpha = clamp(fresnel * 0.92 * scan + 0.04, 0.0, 0.95);
        vec3 col = mix(uColor, vec3(1.0), fresnel * 0.45) * (0.95 + fresnel * 0.65);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Creates a clean tilted camera-facing HD-2D illuminated sprite plane mesh
 * (bottom-center pivot at y=0 so feet stay grounded on the stone bridge).
 */
/**
 * VFX-03: Orients HD-2D sprite planes (Hero / Bosses / Spirit Towers) cleanly toward either
 * the landscape camera (-6.2, 41.5, 34.5) or the 9:16 rotated portrait camera (-39.5, 42.0, 3.2).
 */
export function orientHd2dSpriteForCamera(mesh: THREE.Object3D, isPortrait: boolean): void {
  mesh.rotation.order = 'YXZ';
  if (isPortrait) {
    mesh.rotation.y = -Math.PI * 0.5 + 0.08;
    mesh.rotation.x = -0.68;
  } else {
    mesh.rotation.y = -0.14;
    mesh.rotation.x = -0.66;
  }
}

function createHd2dSpriteMesh(
  texture: THREE.Texture,
  width: number,
  height: number,
  options?: {
    color?: number;
    emissive?: number;
    emissiveIntensity?: number;
    roughness?: number;
    metalness?: number;
  }
): THREE.Mesh {
  polishSpriteTexture(texture, activeTextureRenderer);
  const geo = new THREE.PlaneGeometry(width, height);
  geo.translate(0, height * 0.5, 0);

  const mat = new THREE.MeshStandardMaterial({
    map: texture,
    emissiveMap: texture,
    color: options?.color ?? 0xffffff,
    emissive: options?.emissive ?? 0xffffff,
    emissiveIntensity: options?.emissiveIntensity ?? 0.24,
    roughness: options?.roughness ?? 0.82,
    metalness: options?.metalness ?? 0.04,
    transparent: true,
    alphaTest: 0.14,
    depthWrite: true,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });

  const mesh = new THREE.Mesh(geo, mat);
  // Tilted cleanly toward the high 50-degree diorama camera (-6.2, 41.5, 34.5)
  mesh.rotation.order = 'YXZ';
  mesh.rotation.y = -0.14;
  mesh.rotation.x = -0.66;
  return mesh;
}

/**
 * Builds a crisp non-indexed faceted diamond-cross-section Xianxia spirit sword blade
 * pointing toward +X, with raised central ridge and razor diamond point.
 */
function createDiamondBladeGeometry(
  length: number,
  halfWidth: number,
  ridgeHeight: number,
  offsetX = 0
): THREE.BufferGeometry {
  const shoulderX = length * 0.74;
  const bTop: [number, number, number] = [offsetX, ridgeHeight * 0.88, 0];
  const bBot: [number, number, number] = [offsetX, -ridgeHeight * 0.88, 0];
  const bL: [number, number, number] = [offsetX, 0, -halfWidth * 0.86];
  const bR: [number, number, number] = [offsetX, 0, halfWidth * 0.86];

  const mTop: [number, number, number] = [offsetX + shoulderX, ridgeHeight * 0.62, 0];
  const mBot: [number, number, number] = [offsetX + shoulderX, -ridgeHeight * 0.62, 0];
  const mL: [number, number, number] = [offsetX + shoulderX, 0, -halfWidth * 0.72];
  const mR: [number, number, number] = [offsetX + shoulderX, 0, halfWidth * 0.72];

  const tip: [number, number, number] = [offsetX + length, 0, 0];

  const positions: number[] = [];
  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number]
  ) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  // Top-Right (+Y, +Z)
  pushTri(bTop, bR, mR);
  pushTri(bTop, mR, mTop);
  pushTri(mTop, mR, tip);

  // Top-Left (+Y, -Z)
  pushTri(bTop, mTop, mL);
  pushTri(bTop, mL, bL);
  pushTri(mTop, tip, mL);

  // Bottom-Right (-Y, +Z)
  pushTri(bR, bBot, mBot);
  pushTri(bR, mBot, mR);
  pushTri(mR, mBot, tip);

  // Bottom-Left (-Y, -Z)
  pushTri(bBot, bL, mL);
  pushTri(bBot, mL, mBot);
  pushTri(mBot, mL, tip);

  // Base cap (-X)
  pushTri(bTop, bL, bBot);
  pushTri(bTop, bBot, bR);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

interface SculptedSwordOptions {
  bladeGeo: THREE.BufferGeometry;
  bladeMat: THREE.Material;
  guardMat: THREE.Material;
  gripMat: THREE.Material;
  pommelMat: THREE.Material;
  guardX: number;
  guardSpan: number;
  gripLength: number;
  pommelRadius: number;
  thrusterMat?: THREE.Material;
}

/**
 * Builds a complete sculpted 3D Xianxia sword (diamond blade Mesh with crossguard,
 * hilt grip, pommel gem, and optional thruster crystal attached as children).
 */
function createSculptedSwordMesh(opts: SculptedSwordOptions): THREE.Mesh {
  const blade = new THREE.Mesh(opts.bladeGeo, opts.bladeMat);

  // Merge central crossguard collar + twin swept golden wings into 1 single DrawCall!
  const guardParts: THREE.BufferGeometry[] = [];
  const tmpDummy = new THREE.Object3D();

  const collarBase = new THREE.BoxGeometry(
    opts.guardSpan * 0.24,
    opts.guardSpan * 0.22,
    opts.guardSpan * 0.65
  );
  const collarGeo = collarBase.toNonIndexed();
  collarBase.dispose();
  tmpDummy.position.set(opts.guardX, 0, 0);
  tmpDummy.rotation.set(0, 0, 0);
  tmpDummy.scale.set(1, 1, 1);
  tmpDummy.updateMatrix();
  collarGeo.applyMatrix4(tmpDummy.matrix);
  guardParts.push(collarGeo);

  const wingBase = new THREE.ConeGeometry(opts.guardSpan * 0.14, opts.guardSpan * 0.48, 4);
  for (const side of [-1, 1]) {
    const wg = wingBase.toNonIndexed();
    tmpDummy.position.set(opts.guardX + opts.guardSpan * 0.1, 0, side * opts.guardSpan * 0.42);
    tmpDummy.rotation.set(side * (Math.PI * 0.5), 0, -0.38);
    tmpDummy.updateMatrix();
    wg.applyMatrix4(tmpDummy.matrix);
    guardParts.push(wg);
  }
  wingBase.dispose();

  const guardMesh = new THREE.Mesh(mergeNonIndexedGeometries(guardParts), opts.guardMat);
  blade.add(guardMesh);

  // Wrapped jade-ebony hilt
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(opts.pommelRadius * 0.58, opts.pommelRadius * 0.66, opts.gripLength, 6),
    opts.gripMat
  );
  grip.rotation.z = Math.PI / 2;
  grip.position.set(opts.guardX - opts.gripLength * 0.5 - opts.guardSpan * 0.08, 0, 0);
  blade.add(grip);

  // Faceted pommel gem
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(opts.pommelRadius, 0), opts.pommelMat);
  pommel.position.set(opts.guardX - opts.gripLength - opts.guardSpan * 0.12, 0, 0);
  blade.add(pommel);

  // Optional glowing thruster crystal behind pommel (hero flying-sword surfboard)
  if (opts.thrusterMat) {
    const thrusterCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(opts.pommelRadius * 1.45, 0),
      opts.thrusterMat
    );
    thrusterCore.scale.set(1.5, 0.85, 0.85);
    thrusterCore.position.set(opts.guardX - opts.gripLength - opts.guardSpan * 0.36, 0, 0);
    blade.add(thrusterCore);

    const flameTail = new THREE.Mesh(
      new THREE.ConeGeometry(opts.pommelRadius * 1.15, opts.gripLength * 1.25, 5),
      opts.thrusterMat
    );
    flameTail.rotation.z = Math.PI / 2;
    flameTail.position.set(opts.guardX - opts.gripLength - opts.guardSpan * 0.72, 0, 0);
    blade.add(flameTail);
  }

  return blade;
}

/**
 * Merges an array of already-transformed non-indexed BufferGeometries into a single BufferGeometry.
 * Safely aligns position, normal, and optional uv attributes without external loader pitfalls.
 */
function mergeNonIndexedGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let hasAnyUv = false;

  for (let i = 0; i < geos.length; i++) {
    const g = geos[i];
    const pos = g.getAttribute('position');
    if (!pos) continue;
    totalVerts += pos.count;
    if (g.getAttribute('uv')) hasAnyUv = true;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = hasAnyUv ? new Float32Array(totalVerts * 2) : null;

  let vOffset = 0;
  for (let i = 0; i < geos.length; i++) {
    const g = geos[i];
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    if (!pos || !norm) continue;
    const count = pos.count;

    for (let v = 0; v < count; v++) {
      const dst3 = (vOffset + v) * 3;
      positions[dst3] = pos.getX(v);
      positions[dst3 + 1] = pos.getY(v);
      positions[dst3 + 2] = pos.getZ(v);

      normals[dst3] = norm.getX(v);
      normals[dst3 + 1] = norm.getY(v);
      normals[dst3 + 2] = norm.getZ(v);
    }

    if (uvs) {
      const uv = g.getAttribute('uv');
      if (uv) {
        for (let v = 0; v < count; v++) {
          const dst2 = (vOffset + v) * 2;
          uvs[dst2] = uv.getX(v);
          uvs[dst2 + 1] = uv.getY(v);
        }
      }
    }

    vOffset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (uvs) merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Batches all static non-animated child THREE.Meshes inside `root` by
 * (material identity + castShadow + receiveShadow), baking exact transforms into
 * merged BufferGeometries while preserving every dynamic/noBatch subtree untouched.
 */
function batchStaticMeshesInRoot(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const localMat = new THREE.Matrix4();

  const buckets = new Map<THREE.Material, Map<string, THREE.Mesh[]>>();

  const collect = (node: THREE.Object3D) => {
    if (
      node !== root &&
      (node.userData?.noBatch === true ||
        node instanceof THREE.InstancedMesh ||
        node.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender)
    ) {
      return;
    }

    if (node instanceof THREE.Mesh && !Array.isArray(node.material)) {
      let matBuckets = buckets.get(node.material);
      if (!matBuckets) {
        matBuckets = new Map();
        buckets.set(node.material, matBuckets);
      }
      const key = `${node.castShadow ? 1 : 0}_${node.receiveShadow ? 1 : 0}`;
      let list = matBuckets.get(key);
      if (!list) {
        list = [];
        matBuckets.set(key, list);
      }
      list.push(node);
    }

    for (let i = 0; i < node.children.length; i++) {
      collect(node.children[i]);
    }
  };

  collect(root);

  const removedGeos = new Set<THREE.BufferGeometry>();
  const mergedMeshes: THREE.Mesh[] = [];

  for (const [material, matBuckets] of buckets.entries()) {
    for (const meshes of matBuckets.values()) {
      if (meshes.length < 2) continue;

      const transformedGeos: THREE.BufferGeometry[] = [];
      const castShadow = meshes[0].castShadow;
      const receiveShadow = meshes[0].receiveShadow;

      for (let i = 0; i < meshes.length; i++) {
        const m = meshes[i];
        const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        localMat.multiplyMatrices(invRoot, m.matrixWorld);
        g.applyMatrix4(localMat);

        // Preserve outward triangle winding if a negative mirror scale was ever used
        if (localMat.determinant() < 0) {
          const pos = g.getAttribute('position');
          const norm = g.getAttribute('normal');
          const uv = g.getAttribute('uv');
          for (let v = 0; v < pos.count; v += 3) {
            const v1 = v + 1;
            const v2 = v + 2;
            const px = pos.getX(v1), py = pos.getY(v1), pz = pos.getZ(v1);
            pos.setXYZ(v1, pos.getX(v2), pos.getY(v2), pos.getZ(v2));
            pos.setXYZ(v2, px, py, pz);
            if (norm) {
              const nx = norm.getX(v1), ny = norm.getY(v1), nz = norm.getZ(v1);
              norm.setXYZ(v1, norm.getX(v2), norm.getY(v2), norm.getZ(v2));
              norm.setXYZ(v2, nx, ny, nz);
            }
            if (uv) {
              const ux = uv.getX(v1), uy = uv.getY(v1);
              uv.setXY(v1, uv.getX(v2), uv.getY(v2));
              uv.setXY(v2, ux, uy);
            }
          }
          if (norm) {
            for (let v = 0; v < norm.count; v++) {
              norm.setXYZ(v, -norm.getX(v), -norm.getY(v), -norm.getZ(v));
            }
          }
        }

        transformedGeos.push(g);
        removedGeos.add(m.geometry);
        m.parent?.remove(m);
      }

      const mergedGeo = mergeNonIndexedGeometries(transformedGeos);
      const mergedMesh = new THREE.Mesh(mergedGeo, material);
      mergedMesh.castShadow = castShadow;
      mergedMesh.receiveShadow = receiveShadow;
      mergedMeshes.push(mergedMesh);
    }
  }

  for (let i = 0; i < mergedMeshes.length; i++) {
    root.add(mergedMeshes[i]);
  }

  // Prune empty static Group shells left behind after extraction
  const pruneEmpty = (node: THREE.Object3D): boolean => {
    for (let i = node.children.length - 1; i >= 0; i--) {
      const child = node.children[i];
      if (child.userData?.noBatch === true) continue;
      if (pruneEmpty(child)) {
        node.remove(child);
      }
    }
    return node !== root && node.type === 'Group' && node.children.length === 0;
  };
  pruneEmpty(root);

  // Dispose original loose geometries only if no surviving mesh still references them
  const liveGeos = new Set<THREE.BufferGeometry>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) liveGeos.add(obj.geometry);
  });
  for (const g of removedGeos) {
    if (!liveGeos.has(g)) g.dispose();
  }
}

/**
 * Carved stone dragon-head bridge bollard mounted along parapet piers.
 */
function createDragonBollard(
  outwardSignZ: number,
  stoneMat: THREE.Material,
  darkStoneMat: THREE.Material,
  goldMat: THREE.Material,
  jadeEyeMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();

  // Stepped square pedestal base (shadow-casting pruned; parapet rails & merlons carry main wall shadow)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.42, 1.38), darkStoneMat);
  plinth.position.y = 0.21;
  plinth.receiveShadow = true;
  g.add(plinth);

  const post = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.22, 1.06), stoneMat);
  post.position.y = 1.02;
  post.receiveShadow = true;
  g.add(post);

  // Golden relief neck collar
  const collar = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.14, 1.16), goldMat);
  collar.position.y = 1.62;
  g.add(collar);

  // Sculpted angular low-poly dragon head facing outward along Z
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.92, 0);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.56, 0.92), stoneMat);
  skull.receiveShadow = true;
  headGroup.add(skull);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.34, 0.68), stoneMat);
  snout.position.set(0, -0.04, outwardSignZ * 0.56);
  snout.receiveShadow = true;
  headGroup.add(snout);

  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.48), darkStoneMat);
  brow.position.set(0, 0.24, outwardSignZ * 0.28);
  brow.receiveShadow = true;
  headGroup.add(brow);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.52), darkStoneMat);
  jaw.position.set(0, -0.24, outwardSignZ * 0.44);
  jaw.receiveShadow = true;
  headGroup.add(jaw);

  // Swept-back twin dragon horns & stone mane crest
  const hornGeo = new THREE.ConeGeometry(0.12, 0.58, 4);
  for (const sx of [-0.3, 0.3]) {
    const horn = new THREE.Mesh(hornGeo, goldMat);
    horn.position.set(sx, 0.44, -outwardSignZ * 0.22);
    horn.rotation.x = -outwardSignZ * 0.58;
    horn.rotation.z = sx > 0 ? -0.18 : 0.18;
    headGroup.add(horn);

    // Tiny glowing jade eye studs
    const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), jadeEyeMat);
    eye.position.set(sx * 1.15, 0.08, outwardSignZ * 0.46);
    headGroup.add(eye);
  }

  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.52, 4), stoneMat);
  crest.position.set(0, 0.42, -outwardSignZ * 0.12);
  crest.rotation.x = -outwardSignZ * 0.45;
  crest.receiveShadow = true;
  headGroup.add(crest);

  g.add(headGroup);
  return g;
}

/**
 * Ceremonial swaying jade-and-gold Xianxia banner on a bronze-gold pole.
 * Static pole/crossbar merges into global diorama batches; swaying cloth is locally batched (3 DrawCalls).
 */
function createSwayingBanner(
  phaseOffset: number,
  poleMat: THREE.Material,
  goldMat: THREE.Material,
  jadeClothMat: THREE.Material,
  emblemMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  // Stone banner base socket & bronze flagpole (static — merges into global diorama batches)
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.36, 6), poleMat);
  socket.position.y = 0.18;
  group.add(socket);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6.2, 6), poleMat);
  pole.position.y = 3.1;
  group.add(pole);

  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), goldMat);
  finial.scale.set(0.75, 1.5, 0.75);
  finial.position.y = 6.38;
  group.add(finial);

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.65, 6), goldMat);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(0.14, 5.75, 0);
  group.add(bar);

  // Hanging banner pivot (sways gently from the top crossbar)
  const bannerPivot = new THREE.Group();
  bannerPivot.position.set(0.14, 5.72, 0);

  const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.1, 1.32), jadeClothMat);
  cloth.position.y = -1.55;
  bannerPivot.add(cloth);

  for (const bz of [-0.67, 0.67]) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.14, 0.08), goldMat);
    trim.position.set(0, -1.55, bz);
    bannerPivot.add(trim);
  }
  const bottomBar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 1.4), goldMat);
  bottomBar.position.set(0, -3.12, 0);
  bannerPivot.add(bottomBar);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.54, 0.72, 4), jadeClothMat);
  tail.rotation.z = Math.PI;
  tail.scale.set(0.14, 1, 1.15);
  tail.position.set(0, -3.48, 0);
  bannerPivot.add(tail);

  const tassel = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), goldMat);
  tassel.position.set(0, -3.9, 0);
  bannerPivot.add(tassel);

  for (const bx of [-0.045, 0.045]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.38, 8), emblemMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(bx, -1.35, 0);
    bannerPivot.add(ring);

    const core = new THREE.Mesh(new THREE.CircleGeometry(0.14, 8), emblemMat);
    core.rotation.y = Math.PI / 2;
    core.position.set(bx * 1.05, -1.35, 0);
    bannerPivot.add(core);
  }

  // Collapse the 10 banner pieces inside bannerPivot down to 3 clean local meshes
  batchStaticMeshesInRoot(bannerPivot);
  bannerPivot.userData.noBatch = true;

  // Smooth zero-allocation wind sway animation driven by the first merged banner mesh
  const swayDriver = bannerPivot.children[0];
  if (swayDriver) {
    swayDriver.onBeforeRender = () => {
      const t = performance.now() * 0.001;
      bannerPivot.rotation.z = 0.08 + Math.sin(t * 2.1 + phaseOffset) * 0.075;
      bannerPivot.rotation.x = Math.cos(t * 1.5 + phaseOffset * 1.3) * 0.04;
    };
  }

  group.add(bannerPivot);
  return group;
}

/**
 * Builds merged low-poly top & bottom cloud geometries so all 12 drifting cloud banks
 * render in just 2 InstancedMesh DrawCalls total (down from 60!).
 */
function createMergedCloudGeometries(): {
  topGeo: THREE.BufferGeometry;
  bottomGeo: THREE.BufferGeometry;
} {
  const puffs: [number, number, number, number, number, number, boolean][] = [
    [0, 0.15, 0, 2.3, 0.78, 1.45, true],
    [-1.7, -0.05, 0.35, 1.65, 0.65, 1.15, true],
    [1.8, -0.02, -0.25, 1.75, 0.68, 1.2, true],
    [-0.5, -0.35, -0.1, 2.1, 0.58, 1.35, false],
    [1.1, -0.32, 0.3, 1.55, 0.52, 1.05, false],
  ];

  const basePuff = new THREE.DodecahedronGeometry(1, 0);
  const topParts: THREE.BufferGeometry[] = [];
  const bottomParts: THREE.BufferGeometry[] = [];
  const dummy = new THREE.Object3D();

  puffs.forEach(([px, py, pz, sx, sy, sz, isTop], i) => {
    const g = basePuff.index ? basePuff.toNonIndexed() : basePuff.clone();
    dummy.position.set(px, py, pz);
    dummy.scale.set(sx, sy, sz);
    dummy.rotation.set(0.3 + i * 0.7, 0.5 + i * 1.1, i * 0.25);
    dummy.updateMatrix();
    g.applyMatrix4(dummy.matrix);
    if (isTop) topParts.push(g);
    else bottomParts.push(g);
  });
  basePuff.dispose();

  return {
    topGeo: mergeNonIndexedGeometries(topParts),
    bottomGeo: mergeNonIndexedGeometries(bottomParts),
  };
}

/**
 * Builds the Vast 45-degree High-Angle Low-Poly 3D Xianxia Fortress Plaza & Bridge Diorama.
 */
export function buildXianxiaDiorama(
  scene: THREE.Scene,
  renderer?: THREE.WebGLRenderer | null
): DioramaHandles {
  if (renderer) {
    setSceneTextureRenderer(renderer);
  }
  const initPal = REALM_ATMOSPHERE_SPECS.qingyun;
  scene.background = new THREE.Color(initPal.bg);
  scene.fog = new THREE.FogExp2(initPal.fog, initPal.fogDensity);

  // Dark Ink-Wash Guochao Lighting: moody charcoal-slate floor + warm amber sanctuary glow + fierce crimson demon rim
  const liteBoostHemi = isLiteMaterialMode() ? 1.18 : 1.0;
  const liteBoostSun = isLiteMaterialMode() ? 1.12 : 1.0;
  const hemi = new THREE.HemisphereLight(
    initPal.hemiSky,
    initPal.hemiGround,
    initPal.hemiIntensity * liteBoostHemi
  );
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(initPal.sunColor, initPal.sunIntensity * liteBoostSun);
  sun.position.set(-20, 42, 22);
  sun.castShadow = true;
  sun.userData.isPrimaryShadowLight = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 6;
  sun.shadow.camera.far = 115;
  sun.shadow.camera.left = -36;
  sun.shadow.camera.right = 36;
  sun.shadow.camera.top = 24;
  sun.shadow.camera.bottom = -24;
  sun.shadow.bias = -0.0008;
  scene.add(sun);

  const demonGlow = new THREE.DirectionalLight(initPal.demonLight, initPal.demonIntensity);
  demonGlow.position.set(38, 18, -10);
  scene.add(demonGlow);

  // Warm golden aura light spilling from the Sanctuary Bagua Gate across the Hero terrace
  const sanctuaryGlow = new THREE.PointLight(0xffcb57, 6.2, 32);
  sanctuaryGlow.position.set(-19.6, 5.2, 0);
  scene.add(sanctuaryGlow);

  // Shared Architectural Materials: sunlit AI-painted `mat_floor_albedo.jpg` + 0-KB self-bump micro-relief!
  const vfxPack = getVfxPbrTexturePack();
  const terraceStoneTex = polishEnvironmentTexture(createStoneTileTexture(), activeTextureRenderer, {
    repeatX: 0.86,
    repeatY: 2.42,
  });

  const floorTex =
    vfxPack.floorAlbedo ??
    polishEnvironmentTexture(createStoneTileTexture(), activeTextureRenderer, {
      repeatX: 5.6,
      repeatY: 2.45,
    });
  const deckTopMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    bumpMap: floorTex,
    bumpScale: 0.1,
    color: initPal.floor,
    roughness: 0.78,
    metalness: 0.06,
  });
  const terraceTopMat = new THREE.MeshStandardMaterial({
    map: terraceStoneTex,
    bumpMap: terraceStoneTex,
    bumpScale: 0.09,
    color: initPal.floor,
    roughness: 0.76,
    metalness: 0.07,
  });

  const bridgeBodyMat = flatMat(0x1b2a32, { roughness: 0.88, metalness: 0.06 });
  const wallMat = flatMat(0x354954, { roughness: 0.84 });
  const darkStoneMat = flatMat(0x1e2c34, { roughness: 0.9 });
  const archStoneMat = flatMat(0x2b3e48, { roughness: 0.85 });
  const recessMat = flatMat(0x0c161c, { roughness: 0.96 });
  const goldTrimMat = flatMat(0xdfb245, {
    emissive: 0x6e4600,
    emissiveIntensity: 0.46,
    roughness: 0.34,
    metalness: 0.58,
  });
  const goldRoofMat = flatMat(0xe8b938, {
    emissive: 0x804b00,
    emissiveIntensity: 0.48,
    roughness: 0.36,
    metalness: 0.44,
  });
  const jadeRoofMat = flatMat(0x1e5c60, { roughness: 0.62, metalness: 0.14 });
  const darkTimberMat = flatMat(0x3b241d, { roughness: 0.82 });
  const jadeEyeMat = new THREE.MeshBasicMaterial({ color: 0x5eead4 });

  // Root container for static diorama geometry (batched by material & shadow flags at end of build)
  const dioramaGroup = new THREE.Group();
  scene.add(dioramaGroup);

  // ==================== 1. STONE BRIDGE DECK, TILES & GOLDEN TRIMS ====================
  const bridgeGroup = new THREE.Group();

  // Solid deep carved stone deck body
  const deckBody = new THREE.Mesh(new THREE.BoxGeometry(62, 2.6, 27.2), bridgeBodyMat);
  deckBody.position.set(4, -1.32, 0);
  deckBody.receiveShadow = true;
  bridgeGroup.add(deckBody);

  // Crisp UV-aligned carved temple stone tile plaza surface
  const deckSurface = new THREE.Mesh(new THREE.PlaneGeometry(62, 27.0), deckTopMat);
  deckSurface.rotation.x = -Math.PI / 2;
  deckSurface.position.set(4, 0.002, 0);
  deckSurface.receiveShadow = true;
  bridgeGroup.add(deckSurface);

  // Deep sumi-e perimeter margin overlay framing the carved dark-slate courtyard
  const courtyardVignette = new THREE.Mesh(
    new THREE.PlaneGeometry(62, 27.0),
    new THREE.MeshBasicMaterial({
      map: createCourtyardVignetteTexture(),
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    })
  );
  courtyardVignette.rotation.x = -Math.PI / 2;
  courtyardVignette.position.set(4, 0.006, 0);
  bridgeGroup.add(courtyardVignette);

  // Weathered imperial bronze-gold Taiji-Bagua inlaid relief medallion flush at courtyard center
  const centerBaguaInlay = new THREE.Mesh(
    new THREE.PlaneGeometry(11.8, 11.8),
    new THREE.MeshBasicMaterial({
      map: createBaguaTexture(),
      color: 0xd9b366,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    })
  );
  centerBaguaInlay.rotation.x = -Math.PI / 2;
  centerBaguaInlay.position.set(-1.5, 0.012, 0);
  centerBaguaInlay.renderOrder = 1;
  bridgeGroup.add(centerBaguaInlay);

  // Subtle weathered antique-bronze floor inlays & carved stone runner curbs (no harsh bright yellow grid lines!)
  const floorInlayBronzeMat = flatMat(0x473f33, {
    emissive: 0x1c1408,
    emissiveIntensity: 0.14,
    roughness: 0.74,
    metalness: 0.42,
  });
  const borderTrimGeo = new THREE.BoxGeometry(49.5, 0.032, 0.22);
  for (const side of [-1, 1]) {
    const innerGold = new THREE.Mesh(borderTrimGeo, floorInlayBronzeMat);
    innerGold.position.set(6.5, 0.012, side * 12.55);
    bridgeGroup.add(innerGold);

    const stoneCurb = new THREE.Mesh(new THREE.BoxGeometry(60.5, 0.14, 0.52), wallMat);
    stoneCurb.position.set(4, 0.06, side * 12.88);
    stoneCurb.receiveShadow = true;
    bridgeGroup.add(stoneCurb);
  }

  // Subtle weathered bronze transverse seam inlays (muted antique patina, never fighting golden VFX!)
  const crossTrimGeo = new THREE.BoxGeometry(0.14, 0.016, 24.6);
  for (const cx of [-12, 12, 24]) {
    const crossTrim = new THREE.Mesh(crossTrimGeo, floorInlayBronzeMat);
    crossTrim.position.set(cx, 0.008, 0);
    bridgeGroup.add(crossTrim);
  }

  // Subtle Etched Courtyard Bagua Stone Emblem Centerpiece at (0, 0, 0) — zero Z-fighting Y separation!
  const courtMedallion = new THREE.Mesh(
    new THREE.CylinderGeometry(4.85, 5.05, 0.024, 8),
    darkStoneMat
  );
  courtMedallion.rotation.y = Math.PI / 8;
  courtMedallion.position.set(0, 0.012, 0);
  courtMedallion.receiveShadow = true;
  bridgeGroup.add(courtMedallion);

  const courtGoldBorder = new THREE.Mesh(
    new THREE.RingGeometry(4.56, 4.78, 8),
    new THREE.MeshBasicMaterial({
      color: 0x9c7e42,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    })
  );
  courtGoldBorder.rotation.x = -Math.PI / 2;
  courtGoldBorder.rotation.z = Math.PI / 8;
  courtGoldBorder.position.set(0, 0.042, 0);
  courtGoldBorder.renderOrder = 2;
  bridgeGroup.add(courtGoldBorder);

  const courtBaguaTex = createBaguaTexture('#bfa676');
  const courtBagua = new THREE.Mesh(
    new THREE.PlaneGeometry(8.5, 8.5),
    new THREE.MeshBasicMaterial({
      map: courtBaguaTex,
      color: 0xcab07c,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  courtBagua.rotation.x = -Math.PI / 2;
  courtBagua.position.set(0, 0.036, 0);
  courtBagua.renderOrder = 1;
  bridgeGroup.add(courtBagua);

  // Raised Left Sanctuary Terrace (sits cleanly behind hero minX = -19.2)
  const terraceBody = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.48, 27.0), bridgeBodyMat);
  terraceBody.position.set(-24.2, 0.24, 0);
  terraceBody.receiveShadow = true;
  bridgeGroup.add(terraceBody);

  const terraceSurface = new THREE.Mesh(new THREE.PlaneGeometry(8.9, 26.8), terraceTopMat);
  terraceSurface.rotation.x = -Math.PI / 2;
  terraceSurface.position.set(-24.2, 0.485, 0);
  terraceSurface.receiveShadow = true;
  bridgeGroup.add(terraceSurface);

  // Golden cornice lip along terrace front edge
  const terraceLip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 26.8), goldTrimMat);
  terraceLip.position.set(-19.72, 0.44, 0);
  bridgeGroup.add(terraceLip);

  // Grand low-profile ceremonial stone steps descending from Sanctuary Terrace to Plaza
  const stepWidths = [0.62, 0.62, 0.62];
  const stepHeights = [0.36, 0.24, 0.12];
  for (let i = 0; i < 3; i++) {
    const sx = -19.42 + i * 0.58;
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(stepWidths[i], stepHeights[i], 8.6),
      wallMat
    );
    step.position.set(sx, stepHeights[i] * 0.5, 0);
    step.receiveShadow = true;
    bridgeGroup.add(step);

    const stepGold = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 8.64), goldTrimMat);
    stepGold.position.set(sx + stepWidths[i] * 0.46, stepHeights[i] + 0.01, 0);
    bridgeGroup.add(stepGold);
  }
  // Low flanking stair cheek curbs
  for (const sz of [-4.52, 4.52]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.48, 0.5), darkStoneMat);
    cheek.position.set(-18.85, 0.24, sz);
    cheek.receiveShadow = true;
    bridgeGroup.add(cheek);
  }

  // ==================== 2. PARAPET BATTLEMENTS & DRAGON-HEAD BOLLARDS ====================
  const merlonGeo = new THREE.BoxGeometry(1.65, 1.05, 0.96);
  const merlonCapGeo = new THREE.BoxGeometry(1.78, 0.16, 1.08);
  const railGeo = new THREE.BoxGeometry(60.6, 0.78, 0.92);
  const railGoldGeo = new THREE.BoxGeometry(60.6, 0.1, 0.98);

  const dragonPierXs = [-16, -6, 4, 14, 24];
  for (const side of [-1, 1]) {
    const zEdge = side * 13.38;

    const rail = new THREE.Mesh(railGeo, wallMat);
    rail.position.set(4, 0.39, zEdge);
    rail.castShadow = true;
    rail.receiveShadow = true;
    bridgeGroup.add(rail);

    // Subtle golden horizontal fascia inlay along parapet walls
    const railGold = new THREE.Mesh(railGoldGeo, goldTrimMat);
    railGold.position.set(4, 0.72, zEdge);
    bridgeGroup.add(railGold);

    // Battlement merlons with stone coping caps (skip spots occupied by dragon bollards)
    for (let x = -18.5; x <= 29.5; x += 3.2) {
      const nearBollard = dragonPierXs.some((bx) => Math.abs(bx - x) < 1.35);
      if (nearBollard) continue;
      const merlon = new THREE.Mesh(merlonGeo, wallMat);
      merlon.position.set(x, 0.88, zEdge);
      merlon.castShadow = true;
      merlon.receiveShadow = true;
      bridgeGroup.add(merlon);

      const cap = new THREE.Mesh(merlonCapGeo, darkStoneMat);
      cap.position.set(x, 1.44, zEdge);
      cap.receiveShadow = true;
      bridgeGroup.add(cap);
    }

    // Carved Dragon-Head Stone Bollards at major bridge piers
    for (const bx of dragonPierXs) {
      const bollard = createDragonBollard(side, wallMat, darkStoneMat, goldTrimMat, jadeEyeMat);
      bollard.position.set(bx, 0.0, zEdge);
      bridgeGroup.add(bollard);
    }
  }

  // ==================== 3. ARCHED BRIDGE BAYS & SIDE BUTTRESSES ====================
  const pierXs = [-18, -6, 6, 18, 30];
  const pierCoreGeo = new THREE.BoxGeometry(3.1, 19.0, 26.8);
  const buttressMainGeo = new THREE.BoxGeometry(2.15, 11.5, 2.35);
  const buttressSlopeGeo = new THREE.BoxGeometry(1.75, 4.6, 1.9);

  for (const px of pierXs) {
    const pier = new THREE.Mesh(pierCoreGeo, darkStoneMat);
    pier.position.set(px, -11.5, 0);
    pier.receiveShadow = true;
    bridgeGroup.add(pier);

    // Sculpted projecting side buttresses along +Z (camera foreground!) & -Z (under-deck: no castShadow)
    for (const side of [-1, 1]) {
      const buttress = new THREE.Mesh(buttressMainGeo, archStoneMat);
      buttress.position.set(px, -7.8, side * 14.1);
      buttress.receiveShadow = true;
      bridgeGroup.add(buttress);

      // Sloped upper buttress capital shoulder right beneath bridge deck
      const shoulder = new THREE.Mesh(buttressSlopeGeo, wallMat);
      shoulder.position.set(px, -2.55, side * 14.35);
      shoulder.rotation.x = side * 0.34;
      shoulder.receiveShadow = true;
      bridgeGroup.add(shoulder);

      // Subtle bronze-gold buttress cornice cap
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.24, 1.55), goldTrimMat);
      cap.position.set(px, -1.65, side * 13.95);
      bridgeGroup.add(cap);
    }
  }

  // Segmented Curved Stone Bridge Arches between piers (iconic Thronefall / concept-art underside!)
  const archSpanCenters = [-12, 0, 12, 24];
  const voussoirGeo = new THREE.BoxGeometry(1.58, 1.25, 1.42);
  const keystoneGeo = new THREE.BoxGeometry(1.35, 1.55, 1.62);
  const spandrelGeo = new THREE.BoxGeometry(9.6, 4.6, 0.9);
  const archRadius = 4.65;
  const archSegments = 9;

  for (const ax of archSpanCenters) {
    for (const side of [-1, 1]) {
      const zFace = side * 13.55;

      // Dark shadowy recessed arch backing spandrel so the curved arch stone rim pops crisply
      const spandrel = new THREE.Mesh(spandrelGeo, recessMat);
      spandrel.position.set(ax, -4.5, side * 12.95);
      bridgeGroup.add(spandrel);

      // Curved stone voussoir blocks forming the arch
      for (let i = 0; i < archSegments; i++) {
        const t = i / (archSegments - 1); // 0..1
        const angle = Math.PI * (0.1 + 0.8 * t);
        const vx = ax - Math.cos(angle) * archRadius;
        const vy = -7.65 + Math.sin(angle) * archRadius;
        const isKeystone = i === Math.floor(archSegments / 2);

        const block = new THREE.Mesh(
          isKeystone ? keystoneGeo : voussoirGeo,
          isKeystone ? goldTrimMat : wallMat
        );
        block.position.set(vx, vy, zFace);
        block.rotation.z = angle - Math.PI / 2;
        if (!isKeystone) block.receiveShadow = true;
        bridgeGroup.add(block);
      }
    }
  }

  // Decorative under-deck horizontal stone stringcourse molding on +Z & -Z sides
  for (const side of [-1, 1]) {
    const molding = new THREE.Mesh(new THREE.BoxGeometry(62.2, 0.42, 0.72), wallMat);
    molding.position.set(4, -0.35, side * 13.78);
    molding.receiveShadow = true;
    bridgeGroup.add(molding);
  }

  dioramaGroup.add(bridgeGroup);

  // ==================== 4. GOLDEN SANCTUARY PAGODA GATE & TWIN WATCHTOWERS ====================
  const gateGroup = new THREE.Group();
  gateGroup.position.set(-23.2, 0.46, 0);

  // Separate static-batched sub-group for tall central pagoda roof, upper pillar shafts & rear hall (hidden in 9:16 portrait)
  const portraitOccluderGroup = new THREE.Group();
  gateGroup.add(portraitOccluderGroup);

  // VFX-02: Coherent low-profile pier finials & horizontal threshold Bagua medallion shown ONLY in 9:16 portrait view
  const portraitLowGateGroup = new THREE.Group();
  portraitLowGateGroup.visible = false;
  gateGroup.add(portraitLowGateGroup);

  // Twin carved stone plinths + split lacquered pillars (lower pier y=0..3.75 stays flush with curtain walls; upper shaft hides in portrait)
  for (const pz of [-3.4, 3.4]) {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.75, 1.75), wallMat);
    plinth.position.set(0, 0.375, pz);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    gateGroup.add(plinth);

    const lowerPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.64, 3.0, 8), darkTimberMat);
    lowerPillar.position.set(0, 2.25, pz);
    lowerPillar.castShadow = true;
    gateGroup.add(lowerPillar);

    for (const cy of [1.1, 3.4]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.22, 8), goldTrimMat);
      band.position.set(0, cy, pz);
      gateGroup.add(band);
    }

    // Upper shaft (y=3.75..6.35) + top collar hidden cleanly in 9:16 portrait mode
    const upperPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.6, 2.6, 8), darkTimberMat);
    upperPillar.position.set(0, 5.05, pz);
    upperPillar.castShadow = true;
    portraitOccluderGroup.add(upperPillar);

    const upperBand = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.22, 8), goldTrimMat);
    upperBand.position.set(0, 5.7, pz);
    portraitOccluderGroup.add(upperBand);

    // Carved stone-and-gold lotus pier capital seated atop y=3.75 in portrait mode (zero sawed-off stumps!)
    const pierCap = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.32, 1.52), jadeRoofMat);
    pierCap.position.set(0, 3.88, pz);
    portraitLowGateGroup.add(pierCap);

    const pierRim = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.12, 1.62), goldTrimMat);
    pierRim.position.set(0, 3.68, pz);
    portraitLowGateGroup.add(pierRim);

    const pierJewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), goldRoofMat);
    pierJewel.scale.set(0.85, 1.35, 0.85);
    pierJewel.position.set(0, 4.32, pz);
    portraitLowGateGroup.add(pierJewel);
  }

  // Ornate architrave lintel & Dougong bracket blocks
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.92, 8.6), darkTimberMat);
  lintel.position.set(0, 6.25, 0);
  lintel.castShadow = true;
  portraitOccluderGroup.add(lintel);

  const lintelGold = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.22, 8.75), goldTrimMat);
  lintelGold.position.set(0, 6.68, 0);
  portraitOccluderGroup.add(lintelGold);

  for (let dz = -3.0; dz <= 3.01; dz += 1.2) {
    const dougong = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.38, 0.42), goldTrimMat);
    dougong.position.set(0.12, 6.72, dz);
    portraitOccluderGroup.add(dougong);
  }

  // Sweeping Double-Tier Golden Pagoda Roof with upturned eaves & Chiwen dragon-tail ridge finials
  const roof1 = new THREE.Mesh(new THREE.ConeGeometry(5.9, 1.95, 4), goldRoofMat);
  roof1.rotation.y = Math.PI / 4;
  roof1.scale.set(0.64, 1, 1.32);
  roof1.position.set(0, 7.65, 0);
  roof1.castShadow = true;
  portraitOccluderGroup.add(roof1);

  // Upturned golden corner eave flourishes on tier 1
  const eaveCurlGeo = new THREE.ConeGeometry(0.42, 1.15, 4);
  for (const ex of [-2.4, 2.4]) {
    for (const ez of [-5.1, 5.1]) {
      const curl = new THREE.Mesh(eaveCurlGeo, goldRoofMat);
      curl.position.set(ex, 7.05, ez);
      curl.rotation.z = ex > 0 ? -0.65 : 0.65;
      curl.rotation.x = ez > 0 ? 0.55 : -0.55;
      portraitOccluderGroup.add(curl);
    }
  }

  const midNeck = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 5.6), darkTimberMat);
  midNeck.position.set(0, 8.45, 0);
  portraitOccluderGroup.add(midNeck);

  const roof2 = new THREE.Mesh(new THREE.ConeGeometry(3.9, 1.75, 4), goldRoofMat);
  roof2.rotation.y = Math.PI / 4;
  roof2.scale.set(0.64, 1, 1.24);
  roof2.position.set(0, 9.55, 0);
  roof2.castShadow = true;
  portraitOccluderGroup.add(roof2);

  // Golden top ridge beam + twin Chiwen finials + central lotus jewel spire
  const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.38, 4.4), goldTrimMat);
  ridgeBeam.position.set(0, 10.38, 0);
  portraitOccluderGroup.add(ridgeBeam);

  for (const fz of [-2.15, 2.15]) {
    const chiwen = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.92, 4), goldRoofMat);
    chiwen.position.set(0, 10.75, fz);
    chiwen.rotation.x = fz > 0 ? 0.42 : -0.42;
    portraitOccluderGroup.add(chiwen);
  }
  const gateSpire = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), goldRoofMat);
  gateSpire.scale.set(0.75, 1.55, 0.75);
  gateSpire.position.set(0, 11.05, 0);
  portraitOccluderGroup.add(gateSpire);

  // ---- LUMINOUS ROTATING GOLDEN BAGUA SEAL + CRISP 3D GOLDEN HALO FRAME (Landscape vertical; replaced by horizontal threshold seal in portrait!) ----
  const baguaTex = createBaguaTexture('#ffd566');
  const baguaDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(5.15, 5.15),
    new THREE.MeshBasicMaterial({
      map: baguaTex,
      color: 0xffffff,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    })
  );
  baguaDisc.rotation.y = Math.PI / 2;
  baguaDisc.position.set(0.95, 3.35, 0);
  baguaDisc.userData.noBatch = true;
  portraitOccluderGroup.add(baguaDisc);

  // Horizontal threshold Bagua medallion embedded flush on the Sanctuary terrace floor for 9:16 portrait mode
  const portraitGroundBagua = new THREE.Mesh(
    new THREE.PlaneGeometry(6.2, 6.2),
    new THREE.MeshBasicMaterial({
      map: baguaTex,
      color: 0xffdf7a,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  portraitGroundBagua.rotation.x = -Math.PI / 2;
  portraitGroundBagua.position.set(1.4, 0.12, 0);
  portraitGroundBagua.userData.noBatch = true;
  portraitLowGateGroup.add(portraitGroundBagua);

  // Soft warm golden additive halo bloom behind the Bagua seal
  const baguaBackGlow = new THREE.Mesh(
    new THREE.CircleGeometry(2.65, 24),
    new THREE.MeshBasicMaterial({
      color: 0xffcf56,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  baguaBackGlow.rotation.y = Math.PI / 2;
  baguaBackGlow.position.set(0.84, 3.35, 0);
  portraitOccluderGroup.add(baguaBackGlow);

  // Crisp 3D Golden Octagonal Halo Frame cradling the rotating Bagua seal
  const haloFrameGroup = new THREE.Group();
  haloFrameGroup.position.set(0.9, 3.35, 0);
  haloFrameGroup.rotation.y = Math.PI / 2;

  const outerOctaHalo = new THREE.Mesh(new THREE.TorusGeometry(2.62, 0.14, 6, 8), goldRoofMat);
  outerOctaHalo.rotation.z = Math.PI / 8;
  haloFrameGroup.add(outerOctaHalo);

  const innerHaloRim = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.06, 6, 24), goldTrimMat);
  haloFrameGroup.add(innerHaloRim);

  const studGeo = new THREE.OctahedronGeometry(0.18, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    const stud = new THREE.Mesh(studGeo, goldRoofMat);
    stud.position.set(Math.cos(a) * 2.66, Math.sin(a) * 2.66, 0);
    haloFrameGroup.add(stud);
  }
  portraitOccluderGroup.add(haloFrameGroup);

  // Sanctuary Wing Curtain Walls linking Gate to Twin Watchtowers
  for (const side of [-1, 1]) {
    const wingWall = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.6, 4.4), wallMat);
    wingWall.position.set(-0.3, 1.8, side * 5.9);
    wingWall.castShadow = true;
    wingWall.receiveShadow = true;
    gateGroup.add(wingWall);

    const wingCoping = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.42, 4.6), jadeRoofMat);
    wingCoping.position.set(-0.3, 3.75, side * 5.9);
    gateGroup.add(wingCoping);

    const wingGold = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.12, 4.62), goldTrimMat);
    wingGold.position.set(-0.3, 3.52, side * 5.9);
    gateGroup.add(wingGold);
  }

  // Rear Sanctuary Temple Hall silhouette behind the Gate (rich upper-left architectural framing in landscape; hidden in portrait!)
  const rearHall = new THREE.Mesh(new THREE.BoxGeometry(4.2, 5.2, 13.5), bridgeBodyMat);
  rearHall.position.set(-4.6, 2.6, 0);
  rearHall.receiveShadow = true;
  portraitOccluderGroup.add(rearHall);

  const rearRoof1 = new THREE.Mesh(new THREE.ConeGeometry(8.6, 2.3, 4), jadeRoofMat);
  rearRoof1.rotation.y = Math.PI / 4;
  rearRoof1.scale.set(0.55, 1, 1.38);
  rearRoof1.position.set(-4.6, 6.2, 0);
  portraitOccluderGroup.add(rearRoof1);

  const rearRoof2 = new THREE.Mesh(new THREE.ConeGeometry(5.6, 1.85, 4), jadeRoofMat);
  rearRoof2.rotation.y = Math.PI / 4;
  rearRoof2.scale.set(0.55, 1, 1.32);
  rearRoof2.position.set(-4.6, 7.85, 0);
  portraitOccluderGroup.add(rearRoof2);

  const rearRidge = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.3, 6.4), goldTrimMat);
  rearRidge.position.set(-4.6, 8.75, 0);
  portraitOccluderGroup.add(rearRidge);

  // Warm glowing sanctuary hall window panels
  const windowGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd782 });
  for (const wz of [-4.2, 0, 4.2]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.35, 1.15), windowGlowMat);
    win.position.set(-2.46, 3.4, wz);
    portraitOccluderGroup.add(win);
  }

  // ---- TWIN WATCHTOWERS + SWAYING JADE & GOLD BANNERS ----
  const jadeBannerMat = flatMat(0x168d94, {
    emissive: 0x0a4a4e,
    emissiveIntensity: 0.35,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  const bannerEmblemMat = new THREE.MeshBasicMaterial({
    color: 0xffd566,
    side: THREE.DoubleSide,
  });

  for (const tz of [-9.6, 9.6]) {
    const watchtower = new THREE.Group();
    watchtower.position.set(-0.4, 0, tz);

    // Battered carved stone fortress base
    const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.55, 3.8, 4), wallMat);
    basePlinth.rotation.y = Math.PI / 4;
    basePlinth.position.y = 1.9;
    basePlinth.castShadow = true;
    basePlinth.receiveShadow = true;
    watchtower.add(basePlinth);

    // Recessed arched dark doorway on front face
    const doorway = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.7, 1.1), recessMat);
    doorway.position.set(1.68, 0.9, 0);
    watchtower.add(doorway);

    // Stone balcony cornice & golden balustrade trim
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.38, 3.85), darkStoneMat);
    balcony.position.y = 3.92;
    balcony.receiveShadow = true;
    watchtower.add(balcony);

    const balconyGold = new THREE.Mesh(new THREE.BoxGeometry(3.96, 0.14, 3.96), goldTrimMat);
    balconyGold.position.y = 4.18;
    watchtower.add(balconyGold);

    // Upper timber pavilion with corner pillars & warm glowing lantern core
    const upperCore = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.05, 2.35), darkTimberMat);
    upperCore.position.y = 5.1;
    watchtower.add(upperCore);

    const upperWindow = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.72, 1.15), windowGlowMat);
    upperWindow.position.y = 5.15;
    watchtower.add(upperWindow);

    const upperWindowZ = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 2.48), windowGlowMat);
    upperWindowZ.position.y = 5.15;
    watchtower.add(upperWindowZ);

    for (const px of [-1.42, 1.42]) {
      for (const pz of [-1.42, 1.42]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.1, 0.24), darkTimberMat);
        post.position.set(px, 5.12, pz);
        watchtower.add(post);
      }
    }

    // Double-tier upturned jade pagoda roof + golden spire
    const tRoof1 = new THREE.Mesh(new THREE.ConeGeometry(3.45, 1.55, 4), jadeRoofMat);
    tRoof1.rotation.y = Math.PI / 4;
    tRoof1.position.y = 6.75;
    tRoof1.castShadow = true;
    watchtower.add(tRoof1);

    const tRoof2 = new THREE.Mesh(new THREE.ConeGeometry(2.15, 1.35, 4), jadeRoofMat);
    tRoof2.rotation.y = Math.PI / 4;
    tRoof2.position.y = 7.95;
    tRoof2.castShadow = true;
    watchtower.add(tRoof2);

    const tSpire = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), goldRoofMat);
    tSpire.scale.set(0.75, 1.6, 0.75);
    tSpire.position.y = 8.9;
    watchtower.add(tSpire);

    gateGroup.add(watchtower);
  }

  // 4 Grand Swaying Jade & Gold Banners flanking the Twin Watchtowers & Sanctuary Plaza
  const bannerSpecs: [number, number, number][] = [
    [2.6, -6.5, 0.0],
    [2.6, 6.5, 1.4],
    [2.2, -11.9, 2.6],
    [2.2, 11.9, 3.9],
  ];
  for (const [bx, bz, phase] of bannerSpecs) {
    const banner = createSwayingBanner(phase, darkTimberMat, goldTrimMat, jadeBannerMat, bannerEmblemMat);
    banner.position.set(bx, 0, bz);
    gateGroup.add(banner);
  }

  // Charming Sanctuary Corner Props (tucked safely behind gateX = -20.5)
  const crateMat = flatMat(0x7c5334, { roughness: 0.85 });
  for (const [cx, cy, cz, s] of [
    [1.8, 0.42, 8.0, 0.84],
    [1.0, 0.42, 8.65, 0.84],
    [1.45, 1.18, 8.28, 0.72],
  ]) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crateMat);
    crate.position.set(cx, cy, cz);
    crate.rotation.y = cx * 0.6;
    gateGroup.add(crate);
  }

  dioramaGroup.add(gateGroup);

  // ==================== 5. ANIMATED GUOCHAO TAOIST WARD BARRIER ====================
  const wardBarrierMat = createSanctuaryWardShaderMaterial();
  const gateBarrier = new THREE.Mesh(new THREE.PlaneGeometry(25.6, 4.4), wardBarrierMat);
  gateBarrier.rotation.y = Math.PI / 2;
  gateBarrier.position.set(ARENA_BOUNDS.gateX, 2.2, 0);
  gateBarrier.renderOrder = 7;
  scene.add(gateBarrier);

  const barrierLine = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.18, 25.6),
    new THREE.MeshBasicMaterial({ color: 0x7ef9ff })
  );
  barrierLine.position.set(ARENA_BOUNDS.gateX, 0.09, 0);
  dioramaGroup.add(barrierLine);

  // ==================== 6. DRAMATIC CANYON CLIFFS, JADE PINES & LANTERNS ====================
  const cliffMatDark = flatMat(0x2b4e5e, { roughness: 0.88 });
  const cliffMatMid = flatMat(0x3c6675, { roughness: 0.85 });
  const cliffMatRed = flatMat(0x5c2c26, { emissive: 0x6e2010, emissiveIntensity: 0.42, roughness: 0.86 });
  const magmaCrackMat = new THREE.MeshBasicMaterial({ color: 0xff6b2b });

  const cliffSpecs: [number, number, number, number, number, boolean][] = [
    [-31, -5, -19, 9.5, 22, false],
    [-16, -6, -22, 8.8, 19, false],
    [-2, -7, -23.5, 9.8, 18.5, false],
    [13, -7, -23, 9.6, 19.5, true],
    [26, -6, -21, 10.5, 22, true],
    [36, -5, -17, 11.5, 25, true],
    [36, -5, 18, 10.8, 22, true],
    [22, -8, 21.5, 9.2, 16.5, true],
    [-29, -6, 19.5, 9.0, 18.5, false],
    [-15, -9, 22.5, 8.2, 14.5, false],
  ];

  for (const [x, y, z, r, h, isVolcanic] of cliffSpecs) {
    const peak = new THREE.Mesh(
      new THREE.ConeGeometry(r, h, 5),
      isVolcanic ? cliffMatRed : x < -10 ? cliffMatMid : cliffMatDark
    );
    peak.position.set(x, y + h / 2 - 4, z);
    peak.rotation.y = x * 0.42 + z * 0.13;
    dioramaGroup.add(peak);

    // Secondary terraced shoulder rock for chunky Thronefall cliff silhouettes
    const terraceRock = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.52, r * 0.72, h * 0.55, 6),
      isVolcanic ? cliffMatRed : cliffMatDark
    );
    terraceRock.position.set(x + (x > 0 ? -2.2 : 2.2), y + h * 0.15 - 4.5, z * 0.88);
    terraceRock.rotation.y = z * 0.25;
    dioramaGroup.add(terraceRock);

    // Glowing magma fissure veins on volcanic demon-side cliffs
    if (isVolcanic && x > 18) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.42, h * 0.34, 0.42), magmaCrackMat);
      seam.position.set(x - r * 0.34, y + h * 0.25 - 3, z > 0 ? z - r * 0.3 : z + r * 0.3);
      seam.rotation.z = 0.28;
      dioramaGroup.add(seam);
    }
  }

  // Stylized Multi-Tiered Low-Poly Jade Pines near Sanctuary (canopies cast soft shadows)
  const pineMat = flatMat(0x358a66, { roughness: 0.8 });
  const pineLightMat = flatMat(0x4aad80, { roughness: 0.76 });
  const trunkMat = flatMat(0x63442e, { roughness: 0.86 });
  for (const [px, pz, scale] of [
    [-26.5, -15.2, 1.15],
    [-21.2, -16.2, 0.95],
    [-26.5, 15.2, 1.1],
    [-21.4, 16.0, 0.92],
    [-28.2, -7.2, 1.2],
  ]) {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 2.5, 5), trunkMat);
    trunk.position.y = 1.25;
    tree.add(trunk);

    const canopy1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.7, 0), pineMat);
    canopy1.position.set(0, 2.75, 0);
    canopy1.scale.set(1.25, 0.62, 1.25);
    canopy1.castShadow = true;
    tree.add(canopy1);

    const canopy2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.25, 0), pineLightMat);
    canopy2.position.set(0.2, 3.65, -0.15);
    canopy2.scale.set(1.15, 0.65, 1.15);
    canopy2.castShadow = true;
    tree.add(canopy2);

    const canopy3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), pineLightMat);
    canopy3.position.set(-0.1, 4.35, 0.1);
    canopy3.scale.set(1.05, 0.72, 1.05);
    canopy3.castShadow = true;
    tree.add(canopy3);

    tree.scale.setScalar(scale);
    tree.position.set(px, 0.4, pz);
    dioramaGroup.add(tree);
  }

  // Carved Stone Palace Lanterns + PointLights + Warm Glowing Lantern Light Pools (all 7 pools share 1 batch!)
  const lanternLights: THREE.PointLight[] = [];
  const lanternOrbMat = new THREE.MeshBasicMaterial({ color: 0xffdf7a });
  const glowPoolTex = createGlowParticleTexture();
  const warmPoolMat = new THREE.MeshBasicMaterial({
    map: glowPoolTex,
    color: 0xffae42,
    transparent: true,
    opacity: 0.31,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Warm golden Sanctuary Gate archway floor light pool
  const gatePool = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 11.5), warmPoolMat);
  gatePool.rotation.x = -Math.PI / 2;
  gatePool.position.set(-21.2, 0.496, 0);
  dioramaGroup.add(gatePool);

  for (const lz of [-12.8, 12.8]) {
    const lgt = new THREE.PointLight(0xffb84d, 3.0, 21);
    lgt.position.set(-19.5, 3.2, lz);
    scene.add(lgt);
    lanternLights.push(lgt);

    const lantern = new THREE.Group();
    lantern.position.set(-19.5, 0.0, lz);
    const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 1.35, 6), wallMat);
    lBase.position.y = 0.68;
    lBase.receiveShadow = true;
    lantern.add(lBase);
    const lCage = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.68), darkStoneMat);
    lCage.position.y = 1.42;
    lCage.receiveShadow = true;
    lantern.add(lCage);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), lanternOrbMat);
    orb.position.y = 1.85;
    lantern.add(orb);
    const lRoof = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.56, 4), jadeRoofMat);
    lRoof.rotation.y = Math.PI / 4;
    lRoof.position.y = 2.38;
    lantern.add(lRoof);
    dioramaGroup.add(lantern);

    // Warm golden light pool spilling inward from each palace lantern
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 7.8), warmPoolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(-19.0, 0.02, lz > 0 ? 11.4 : -11.4);
    dioramaGroup.add(pool);
  }

  // 4 Bridge-Flank Stone Lantern Braziers with Warm Glowing Light Pools along the Parapet Edges
  for (const bx of [-6, 12]) {
    for (const side of [-1, 1]) {
      const bz = side * 12.66;
      const brazier = new THREE.Group();
      brazier.position.set(bx, 0, bz);

      const bStand = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 0.92, 6), darkStoneMat);
      bStand.position.y = 0.46;
      bStand.receiveShadow = true;
      brazier.add(bStand);

      const bBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.3, 0.28, 6), goldTrimMat);
      bBowl.position.y = 1.02;
      brazier.add(bBowl);

      const bFlame = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), lanternOrbMat);
      bFlame.scale.set(0.85, 1.35, 0.85);
      bFlame.position.y = 1.35;
      brazier.add(bFlame);
      dioramaGroup.add(brazier);

      // Warm golden light pool spilling onto nearby bridge stones
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 6.8), warmPoolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(bx, 0.02, side * 11.2);
      dioramaGroup.add(pool);
    }
  }

  // Sculpted Floating Spirit Crystals along Bridge Flanks (animated by engine.ts)
  const floatingCrystals: THREE.Mesh[] = [];
  const crysMat = flatMat(0x38bdf8, {
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.2,
  });
  const crysRingMat = new THREE.MeshBasicMaterial({
    color: 0x7ef9ff,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    opacity: 0.72,
  });
  for (const [cx, cz] of [
    [-16.5, -12.1],
    [-16.5, 12.1],
    [10.0, -12.2],
    [10.0, 12.2],
  ]) {
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 0), crysMat);
    c.scale.set(0.76, 1.55, 0.76);
    c.position.set(cx, 1.8, cz);

    // Subtle glowing crystal halo & satellite shards attached to floating crystal
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.84, 6), crysRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(1.25, 1.25, 1);
    c.add(ring);

    scene.add(c);
    floatingCrystals.push(c);
  }

  // ==================== 7. GUOCHAO INK MOUNTAIN HORIZON CYCLORAMA & SCROLLING CLOUD SEA ====================
  // 1-DC 360° Curved Ink Mountain Horizon Cyclorama (`env_horizon_ink_vista.jpg`, toneMapped=false so distant clouds stay luminous!)
  const horizonMat = new THREE.MeshBasicMaterial({
    map: vfxPack.horizonVista,
    color: initPal.horizon,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
    toneMapped: false,
  });
  const horizonDome = new THREE.Mesh(
    new THREE.CylinderGeometry(68, 68, 46, 28, 1, true),
    horizonMat
  );
  horizonDome.position.set(2, 6.5, 0);
  horizonDome.renderOrder = -2;
  scene.add(horizonDome);

  // 1-DC Scrolling Guochao Dark Ink Cloud Sea (`env_ink_cloud_sea.webp`, NormalBlending dark-ink chasm mist!)
  const cloudSeaMat = new THREE.MeshBasicMaterial({
    map: vfxPack.cloudSea,
    color: initPal.cloud,
    transparent: true,
    opacity: 0.72,
    blending: THREE.NormalBlending,
    depthWrite: false,
  });
  const cloudSeaMesh = new THREE.Mesh(new THREE.PlaneGeometry(156, 132), cloudSeaMat);
  cloudSeaMesh.rotation.x = -Math.PI / 2;
  cloudSeaMesh.position.set(4, -9.2, 0);
  cloudSeaMesh.onBeforeRender = () => {
    const t = performance.now() * 0.000045;
    if (vfxPack.cloudSea) {
      vfxPack.cloudSea.offset.set(t, t * 0.45);
    }
  };
  scene.add(cloudSeaMesh);

  const chasmFloorMat = new THREE.MeshBasicMaterial({ color: initPal.bg });
  const chasmFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(168, 136),
    chasmFloorMat
  );
  chasmFloor.rotation.x = -Math.PI / 2;
  chasmFloor.position.set(4, -17.5, 0);
  dioramaGroup.add(chasmFloor);

  // 6-Realm Atmosphere Palette + Dynamic Combat Mood Director (Boss Storm / Ultimate Ascension / Torch Flicker!)
  const godRays = createSanctuaryGodRays();
  scene.add(godRays.mesh);

  const edgeMist = createCourtyardEdgeMist();
  scene.add(edgeMist.mesh);

  const brazierFx = createBrazierFlamesAndEmbers([
    [-19.5, 1.85, -12.8, 1.15],
    [-19.5, 1.85, 12.8, 1.15],
    [-6.0, 1.32, -12.66, 0.98],
    [-6.0, 1.32, 12.66, 0.98],
    [12.0, 1.32, -12.66, 0.98],
    [12.0, 1.32, 12.66, 0.98],
  ]);
  scene.add(brazierFx.group);

  const ambientMotes = createEnhancedAmbientMotes();
  scene.add(ambientMotes.points);

  const driftingPetals = createDriftingCourtyardPetals();
  scene.add(driftingPetals.mesh);

  let activeRealmPal = REALM_ATMOSPHERE_SPECS.qingyun;
  let moodBossWeight = 0;
  let moodPhase2Weight = 0;
  let moodUltWeight = 0;
  const scratchColorA = new THREE.Color();
  const scratchColorB = new THREE.Color();
  const bossFogTint = new THREE.Color(0x3a1828);
  const bossDemonTint = new THREE.Color(0xff3824);
  const bossRayTint = new THREE.Color(0xff8c66);
  const ultRayTint = new THREE.Color(0xfff0a8);
  const ultSunTint = new THREE.Color(0xfff6cf);

  const setRealmAtmosphere = (realmId: RealmId): void => {
    const pal = REALM_ATMOSPHERE_SPECS[realmId] ?? REALM_ATMOSPHERE_SPECS.qingyun;
    activeRealmPal = pal;
    if (scene.background instanceof THREE.Color) scene.background.setHex(pal.bg);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.setHex(pal.fog);
      scene.fog.density = pal.fogDensity;
    }
    hemi.color.setHex(pal.hemiSky);
    hemi.groundColor.setHex(pal.hemiGround);
    hemi.intensity = pal.hemiIntensity * liteBoostHemi;
    sun.color.setHex(pal.sunColor);
    sun.intensity = pal.sunIntensity * liteBoostSun;
    horizonMat.color.setHex(pal.horizon);
    deckTopMat.color.setHex(pal.floor);
    terraceTopMat.color.setHex(pal.floor);
    cloudSeaMat.color.setHex(pal.cloud);
    chasmFloorMat.color.setHex(pal.bg);
    demonGlow.color.setHex(pal.demonLight);
    demonGlow.intensity = pal.demonIntensity;
    godRays.material.uniforms.uColor.value.setHex(pal.godRayColor);
    godRays.material.uniforms.uIntensity.value = pal.godRayIntensity;
    edgeMist.material.uniforms.uColor.value.setHex(pal.mistColor);
    edgeMist.material.uniforms.uOpacity.value = pal.mistOpacity;
    ambientMotes.material.uniforms.uColorA.value.setHex(pal.moteColorA);
    ambientMotes.material.uniforms.uColorB.value.setHex(pal.moteColorB);
    ambientMotes.material.uniforms.uCell.value = pal.moteCell;
    driftingPetals.material.uniforms.uColor.value.setHex(pal.petalColor);
  };

  const updateAtmosphere = (mood: CombatMoodInput): void => {
    const t = mood.elapsed;
    const lerpRate = Math.min(1, Math.max(0.01, mood.dt) * 2.6);
    moodBossWeight += ((mood.bossActive ? 1 : 0) - moodBossWeight) * lerpRate;
    moodPhase2Weight += ((mood.bossPhase2 ? 1 : 0) - moodPhase2Weight) * lerpRate;
    moodUltWeight += ((mood.ultimateActive ? 1 : 0) - moodUltWeight) * (lerpRate * 1.4);

    // 1. Update GPU shaders
    godRays.material.uniforms.uTime.value = t;
    edgeMist.material.uniforms.uTime.value = t;
    brazierFx.flameMat.uniforms.uTime.value = t;
    brazierFx.emberMat.uniforms.uTime.value = t;
    ambientMotes.material.uniforms.uTime.value = t;
    driftingPetals.material.uniforms.uTime.value = t;
    wardBarrierMat.uniforms.uTime.value = t;
    wardBarrierMat.uniforms.uFlash.value = mood.gateFlash;
    wardBarrierMat.uniforms.uLowHp.value = mood.lowHpRatio;

    // 2. Organic dual-harmonic torchlight flicker on palace lanterns & Sanctuary Gate bounce
    const pulseA = Math.sin(t * 7.8) * 0.36 + Math.sin(t * 13.4) * 0.2;
    const pulseB = Math.cos(t * 8.6 + 1.4) * 0.36 + Math.sin(t * 12.1 + 0.9) * 0.2;
    if (lanternLights[0]) lanternLights[0].intensity = 4.2 + pulseA;
    if (lanternLights[1]) lanternLights[1].intensity = 4.2 + pulseB;
    sanctuaryGlow.intensity = 5.6 + Math.sin(t * 3.4) * 0.5 + moodUltWeight * 3.6;

    // 3. Smooth Combat Mood Modulation: Boss Ink-Crimson Storm vs Ultimate Celestial Gold Ascension!
    const pal = activeRealmPal;
    if (scene.fog instanceof THREE.FogExp2) {
      scratchColorA.setHex(pal.fog).lerp(bossFogTint, moodBossWeight * 0.42 + moodPhase2Weight * 0.28);
      scene.fog.color.copy(scratchColorA);
      scene.fog.density = pal.fogDensity * (1 + moodBossWeight * 0.18 + moodPhase2Weight * 0.18 - moodUltWeight * 0.18);
    }

    scratchColorA.setHex(pal.demonLight).lerp(bossDemonTint, moodBossWeight * 0.5 + moodPhase2Weight * 0.38);
    demonGlow.color.copy(scratchColorA);
    demonGlow.intensity = pal.demonIntensity * (1 + moodBossWeight * 0.38 + moodPhase2Weight * 0.46);

    hemi.intensity = pal.hemiIntensity * liteBoostHemi * (1 - moodBossWeight * 0.12 - moodPhase2Weight * 0.1 + moodUltWeight * 0.14);
    scratchColorA.setHex(pal.sunColor).lerp(ultSunTint, moodUltWeight * 0.72);
    sun.color.copy(scratchColorA);
    sun.intensity = pal.sunIntensity * liteBoostSun * (1 - moodBossWeight * 0.1 - moodPhase2Weight * 0.14 + moodUltWeight * 0.24);

    scratchColorA.setHex(pal.godRayColor).lerp(bossRayTint, moodPhase2Weight * 0.48);
    scratchColorB.copy(scratchColorA).lerp(ultRayTint, moodUltWeight * 0.75);
    godRays.material.uniforms.uColor.value.copy(scratchColorB);
    godRays.material.uniforms.uIntensity.value =
      pal.godRayIntensity * (1 + moodUltWeight * 0.85 + moodBossWeight * 0.12);

    ambientMotes.material.uniforms.uSpeedMult.value = 1.0 + moodUltWeight * 1.45 + moodPhase2Weight * 0.55;
    ambientMotes.material.uniforms.uOpacity.value = 0.78 + moodUltWeight * 0.22;
  };

  const setAtmosphereEcoMode = (eco: boolean): void => {
    edgeMist.mesh.visible = !eco;
    driftingPetals.mesh.visible = !eco;
  };

  // Batch portrait occluder & low-gate groups independently & preserve toggleability during full diorama batching
  batchStaticMeshesInRoot(portraitOccluderGroup);
  portraitOccluderGroup.userData.noBatch = true;
  batchStaticMeshesInRoot(portraitLowGateGroup);
  portraitLowGateGroup.userData.noBatch = true;

  // Batch all static diorama meshes (~400 loose meshes -> ~30 merged DrawCalls, 0 visual drift!)
  batchStaticMeshesInRoot(dioramaGroup);

  // Stylized drifting low-poly dark sumi-e ink cloud banks rendered in 2 InstancedMesh DrawCalls total!
  const cloudTopMat = flatMat(0x4b6874, {
    emissive: 0x162a33,
    emissiveIntensity: 0.22,
    roughness: 0.94,
    transparent: true,
    opacity: 0.78,
  });
  const cloudBottomMat = flatMat(0x192a33, {
    emissive: 0x0a161c,
    emissiveIntensity: 0.25,
    roughness: 0.96,
    transparent: true,
    opacity: 0.76,
  });

  const cloudLayouts: [number, number, number, number, number][] = [
    [-26, -6.4, 17.5, 1.35, 0.55],
    [-8, -7.8, 19.8, 1.6, 0.42],
    [10, -6.8, 18.2, 1.45, 0.5],
    [27, -8.2, 20.5, 1.5, 0.38],
    [-22, -5.8, -17.8, 1.55, 0.46],
    [-4, -7.2, -19.5, 1.75, 0.36],
    [14, -6.2, -18.4, 1.5, 0.48],
    [30, -7.5, -19.2, 1.4, 0.4],
    [-16, -10.8, 15.8, 1.9, 0.28],
    [6, -11.2, 16.4, 2.0, 0.32],
    [-10, -10.4, -16.2, 1.85, 0.3],
    [20, -11.0, -16.6, 1.7, 0.35],
  ];

  const { topGeo: cloudTopGeo, bottomGeo: cloudBottomGeo } = createMergedCloudGeometries();
  const cloudTopInstanced = new THREE.InstancedMesh(cloudTopGeo, cloudTopMat, cloudLayouts.length);
  const cloudBottomInstanced = new THREE.InstancedMesh(cloudBottomGeo, cloudBottomMat, cloudLayouts.length);
  cloudTopInstanced.frustumCulled = false;
  cloudBottomInstanced.frustumCulled = false;
  cloudTopInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  cloudBottomInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const cloudDummy = new THREE.Object3D();
  const updateCloudMatrices = (t: number) => {
    const span = 82;
    for (let i = 0; i < cloudLayouts.length; i++) {
      const [baseX, baseY, z, scale, speed] = cloudLayouts[i];
      const wrappedX = ((((baseX + 38 + t * speed) % span) + span) % span) - 38;
      cloudDummy.position.set(wrappedX, baseY + Math.sin(t * 0.7 + i * 1.17) * 0.42, z);
      cloudDummy.rotation.set(0, (i % 5) * 0.65, 0);
      cloudDummy.scale.setScalar(scale);
      cloudDummy.updateMatrix();
      cloudTopInstanced.setMatrixAt(i, cloudDummy.matrix);
      cloudBottomInstanced.setMatrixAt(i, cloudDummy.matrix);
    }
    cloudTopInstanced.instanceMatrix.needsUpdate = true;
    cloudBottomInstanced.instanceMatrix.needsUpdate = true;
  };
  updateCloudMatrices(0);

  cloudTopInstanced.onBeforeRender = () => {
    updateCloudMatrices(performance.now() * 0.001);
  };
  scene.add(cloudTopInstanced);
  scene.add(cloudBottomInstanced);

  return {
    gateBarrier,
    baguaDisc,
    lanternLights,
    floatingCrystals,
    portraitOccluderGroup,
    portraitLowGateGroup,
    portraitGroundBagua,
    setRealmAtmosphere,
    updateAtmosphere,
    setAtmosphereEcoMode,
  };
}

/**
 * HD-2D Illuminated Xianxia Sword Immortal Hero Billboard grounded with 3D contact shadow,
 * glowing Rune Circle Aura, 3D Flying-Sword Surfboard, & 12 sculpted 3D Orbital Flying Swords!
 */
export function createHeroVisual(): HeroVisual {
  const root = new THREE.Group();
  root.scale.setScalar(0.8);
  const bodyGroup = new THREE.Group();

  const goldMat = flatMat(0xffd566, {
    emissive: 0xd97706,
    emissiveIntensity: 0.65,
    roughness: 0.32,
    metalness: 0.55,
  });
  const cyanAccentMat = flatMat(0x67e8f9, {
    emissive: 0x06b6d4,
    emissiveIntensity: 0.78,
    roughness: 0.3,
  });
  const darkGripMat = flatMat(0x16323a, { roughness: 0.7 });

  // 1. Soft 3D Grounded Contact Shadow Disc on the stone plaza
  root.add(createGroundedShadowDisc(1.42, 0.032, 0.88));

  // 2. Sleek Luminous Cyan Spirit-Wake Anchor beneath the Hero's illustrated flying sword
  const wakeGeo = new THREE.ConeGeometry(0.32, 1.85, 6);
  wakeGeo.rotateZ(Math.PI / 2);
  const swordBoard = new THREE.Mesh(
    wakeGeo,
    flatMat(0x7ef9ff, {
      emissive: 0x22d3ee,
      emissiveIntensity: 1.15,
      roughness: 0.2,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    })
  );
  swordBoard.scale.set(1.0, 0.22, 0.62);
  swordBoard.position.set(-0.35, 0.16, 0.02);
  root.add(swordBoard);

  // 3. Upgraded Luminous Antique-Gold Taiji-Bagua Ground Array beneath Hero (signature Yujian-Fengmo anchor!)
  const heroBaguaTex = createBaguaTexture();
  const auraRing = new THREE.Mesh(
    new THREE.PlaneGeometry(3.85, 3.85),
    new THREE.MeshBasicMaterial({
      map: heroBaguaTex,
      color: 0xf8d474,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.07;
  root.add(auraRing);

  // 4. HD-2D Illuminated Sword Immortal Sprite Billboard (luminous antique-gold rim anchor on dark ink floor)
  const heroSpriteTex = loadSpriteTexture('./assets/sprites/hero_sword_immortal.webp');
  const spriteMesh = createHd2dSpriteMesh(heroSpriteTex, 4.15, 4.15, {
    color: 0xeef5f4,
    emissive: 0xffe4a8,
    emissiveIntensity: 0.3,
    roughness: 0.84,
    metalness: 0.04,
  });
  spriteMesh.position.set(0, 0.18, 0.06);
  spriteMesh.onBeforeRender = () => {
    const t = performance.now() * 0.001;
    const breath = Math.sin(t * 4.2);
    spriteMesh.scale.set(1.0 - breath * 0.016, 1.0 + breath * 0.025, 1.0);
  };
  bodyGroup.add(spriteMesh);

  // 4b. Wave-1 Golden Astral Dharma Avatar (additive projection rising behind Hero during 6s Ultimate!)
  const dharmaTex = loadMetaArtSpriteTexture('hero_dharma_avatar.png', 0x000000);
  const dharmaGeo = new THREE.PlaneGeometry(7.2, 7.2);
  dharmaGeo.translate(0, 3.6, 0);
  const dharmaMat = new THREE.MeshBasicMaterial({
    map: dharmaTex,
    color: 0xffefaa,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const dharmaAvatarMesh = new THREE.Mesh(dharmaGeo, dharmaMat);
  dharmaAvatarMesh.position.set(-0.55, 0.35, -0.42);
  dharmaAvatarMesh.visible = false;
  dharmaAvatarMesh.renderOrder = 14;
  bodyGroup.add(dharmaAvatarMesh);

  root.add(bodyGroup);

  // 5. High-Density Sculpted 3D Orbital Han-Jian Swords (1 DC per blade, Damascus Xuan-Tie PBR + gilded fuller runes!)
  const orbitGroup = new THREE.Group();
  orbitGroup.position.y = 1.12;
  const orbitSwords: THREE.Mesh[] = [];

  const orbitSwordGeo = createHeroHanJianGeometry();
  const orbitSwordMat = createSwordPbrMaterial({
    tintHex: 0xffffff,
    emissiveHex: 0xffcc55,
    emissiveIntensity: 1.05,
    repeatX: 1,
    repeatY: 1.35,
  });

  for (let i = 0; i < 12; i++) {
    const sw = new THREE.Mesh(orbitSwordGeo, orbitSwordMat);
    sw.scale.setScalar(0.84);
    sw.visible = i < 4;
    orbitGroup.add(sw);
    orbitSwords.push(sw);
  }
  root.add(orbitGroup);

  void goldMat;
  void cyanAccentMat;
  void darkGripMat;

  return { root, bodyGroup, swordBoard, orbitGroup, orbitSwords, auraRing, spriteMesh, dharmaAvatarMesh };
}

/**
 * Route A Tactical 3D Golden Focus Reticle: marks player-tapped Boss / Minion / Ground point.
 */
export function createFocusReticleVisual(): FocusReticleVisual {
  const root = new THREE.Group();
  root.visible = false;

  const runeTex = getCachedSceneRuneTexture('#fde047');
  const outerRing = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 3.8),
    new THREE.MeshBasicMaterial({
      map: runeTex,
      color: 0xfde047,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.09;
  outerRing.renderOrder = 8;
  root.add(outerRing);

  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 1.05, 28),
    new THREE.MeshBasicMaterial({
      color: 0x7ef9ff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.1;
  innerRing.renderOrder = 9;
  root.add(innerRing);

  return { root, outerRing, innerRing };
}

/**
 * Route A Live 3D Tower Drag-Placement Ghost Ring: previews tower range & drop location under finger.
 */
export function createTowerGhostVisual(): TowerGhostVisual {
  const root = new THREE.Group();
  root.visible = false;

  const rangeMat = new THREE.MeshBasicMaterial({
    color: 0x7ef9ff,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const rangeRing = new THREE.Mesh(new THREE.RingGeometry(7.2, 7.65, 44), rangeMat);
  rangeRing.rotation.x = -Math.PI / 2;
  rangeRing.position.y = 0.11;
  rangeRing.renderOrder = 9;
  root.add(rangeRing);

  const coreMat = new THREE.MeshBasicMaterial({
    map: getCachedSceneRuneTexture('#7ef9ff'),
    color: 0x7ef9ff,
    transparent: true,
    opacity: 0.86,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const coreDisc = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), coreMat);
  coreDisc.rotation.x = -Math.PI / 2;
  coreDisc.position.y = 0.12;
  coreDisc.renderOrder = 10;
  root.add(coreDisc);

  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.85, 4.6, 12, 1, true), beaconMat);
  beacon.position.y = 2.35;
  beacon.renderOrder = 10;
  root.add(beacon);

  return {
    root,
    rangeRing,
    coreDisc,
    beacon,
    setAppearance: (colorHex: number, valid: boolean) => {
      const col = valid ? colorHex : 0xff4d6d;
      rangeMat.color.setHex(col);
      coreMat.color.setHex(col);
      beaconMat.color.setHex(valid ? 0xfde047 : 0xff4d6d);
    },
  };
}

/**
 * Deployable HD-2D Illuminated Spirit Towers grounded with 3D carved octagonal dais,
 * contact shadow, Rune Circle range ring, & batched elemental 3D framing per tower type!
 */
export function createTowerVisual(spec: TowerSpec): TowerVisual {
  const root = new THREE.Group();
  const darkMat = flatMat(0x0c171d, { roughness: 0.88 });
  const goldMat = flatMat(0xe6b847, {
    emissive: 0x7c4800,
    emissiveIntensity: 0.46,
    roughness: 0.36,
    metalness: 0.56,
  });
  const glowMat = flatMat(spec.colorHex, {
    emissive: spec.colorHex,
    emissiveIntensity: 1.18,
    roughness: 0.26,
    metalness: 0.22,
  });

  // 1. Soft 3D Grounded Contact Shadow Disc
  root.add(createGroundedShadowDisc(1.88, 0.032, 0.92));

  // 2. Crisp Rotating Xianxia Rune Circle tactical ground range ring (cached GPU texture)
  const runeTex = getCachedSceneRuneTexture(hexToCss(spec.colorHex));
  const ringSize = spec.range * 0.88;
  const rangeRing = new THREE.Mesh(
    new THREE.PlaneGeometry(ringSize, ringSize),
    new THREE.MeshBasicMaterial({
      map: runeTex,
      color: 0xffffff,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      opacity: 0.64,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  rangeRing.rotation.x = -Math.PI / 2;
  rangeRing.position.y = 0.08;
  root.add(rangeRing);

  // 3. Static 3D foundation & elemental framing group (batched by material into ~2–3 DrawCalls!)
  const staticGroup = new THREE.Group();

  const pedLower = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.46, 0.08, 8), darkMat);
  pedLower.position.y = 0.04;
  pedLower.receiveShadow = true;
  staticGroup.add(pedLower);

  const pedTrim = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.045, 5, 8), goldMat);
  pedTrim.rotation.x = Math.PI / 2;
  pedTrim.position.y = 0.09;
  staticGroup.add(pedTrim);

  // 4. Bespoke 2×2 HD-2D Spirit Tower Atlas (`towers_atlas.png`, per-geometry UV -> ZERO texture `.offset` mutation!)
  const towerTex = loadSpriteTexture('./assets/sprites/towers_atlas.webp');
  const spriteMesh = createHd2dSpriteMesh(towerTex, 4.15, 4.15, {
    color: 0xcbd8df,
    emissive: spec.colorHex,
    emissiveIntensity: 0.28,
    roughness: 0.84,
    metalness: 0.05,
  });
  const towerCol = spec.kind === 'frost_altar' || spec.kind === 'prism_mirror' ? 1 : 0;
  const towerRow = spec.kind === 'sword_monolith' || spec.kind === 'prism_mirror' ? 1 : 0;
  setPlaneAtlasCellUv(spriteMesh.geometry as THREE.PlaneGeometry, towerCol, towerRow, 2, 2, 0.012);
  spriteMesh.position.set(0, 0.06, 0.04);
  root.add(spriteMesh);

  let topCrystal: THREE.Mesh;

  if (spec.kind === 'thunder_pagoda') {
    // ---- THUNDER PAGODA: GLOWING 3D PLASMA COIL + SINGLE-MESH SPIRE ORB & HALO ----
    const coilMat = new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.74,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const baseCoil = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.036, 5, 24), coilMat);
    baseCoil.position.y = 0.55;
    baseCoil.rotation.x = Math.PI / 2 + 0.16;
    staticGroup.add(baseCoil);

    // Merge spire core octahedron + tilted plasma halo torus into 1 single DrawCall!
    const coreRaw = new THREE.OctahedronGeometry(0.22, 0);
    const haloRaw = new THREE.TorusGeometry(0.54, 0.032, 5, 18);
    const haloNonIdx = haloRaw.toNonIndexed();
    haloRaw.dispose();
    haloNonIdx.rotateX(Math.PI / 3);
    const mergedSpireGeo = mergeNonIndexedGeometries([
      coreRaw.index ? coreRaw.toNonIndexed() : coreRaw.clone(),
      haloNonIdx,
    ]);
    coreRaw.dispose();

    topCrystal = new THREE.Mesh(mergedSpireGeo, coilMat);
    topCrystal.position.y = 2.65;
    root.add(topCrystal);
  } else if (spec.kind === 'frost_altar') {
    // ---- FROST ALTAR: BATCHED 6-PETAL CRYSTALLINE LOTUS + MERGED ORBITING ICE SHARDS ----
    const iceOuterMat = flatMat(0x38bdf8, {
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.18,
      transparent: true,
      opacity: 0.84,
    });
    const iceInnerMat = flatMat(0xcffafe, {
      emissive: 0x38bdf8,
      emissiveIntensity: 1.05,
      roughness: 0.16,
      metalness: 0.25,
    });

    const outerPetalGeo = new THREE.ConeGeometry(0.34, 1.18, 4);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const petal = new THREE.Mesh(outerPetalGeo, iceOuterMat);
      petal.position.set(Math.cos(ang) * 0.96, 0.88, Math.sin(ang) * 0.96);
      petal.rotation.z = -Math.cos(ang) * 0.68;
      petal.rotation.x = Math.sin(ang) * 0.68;
      petal.scale.set(1.0, 1.0, 0.62);
      staticGroup.add(petal);
    }

    topCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), iceInnerMat);
    topCrystal.scale.set(0.85, 1.35, 0.85);
    topCrystal.position.y = 2.65;

    // Merge all 3 orbiting frost diamond satellites into 1 single DrawCall!
    const satBase = new THREE.OctahedronGeometry(0.16, 0);
    const satParts: THREE.BufferGeometry[] = [];
    const satDummy = new THREE.Object3D();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const g = satBase.index ? satBase.toNonIndexed() : satBase.clone();
      satDummy.position.set(Math.cos(a) * 0.85, -0.35, Math.sin(a) * 0.85);
      satDummy.rotation.set(0, 0, 0);
      satDummy.scale.set(1, 1, 1);
      satDummy.updateMatrix();
      g.applyMatrix4(satDummy.matrix);
      satParts.push(g);
    }
    satBase.dispose();
    topCrystal.add(new THREE.Mesh(mergeNonIndexedGeometries(satParts), glowMat));
    root.add(topCrystal);
  } else {
    // ---- SWORD MONOLITH: BATCHED PLANTED CAIRN SWORDS + BATCHED 4 MINIATURE ORBITING BLADES ----
    const miniBladeGeo = createDiamondBladeGeometry(0.92, 0.1, 0.05, 0);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.35;
      const planted = createSculptedSwordMesh({
        bladeGeo: miniBladeGeo,
        bladeMat: glowMat,
        guardMat: goldMat,
        gripMat: darkMat,
        pommelMat: goldMat,
        guardX: 0,
        guardSpan: 0.36,
        gripLength: 0.22,
        pommelRadius: 0.06,
      });
      planted.position.set(Math.cos(ang) * 1.05, 0.86, Math.sin(ang) * 1.05);
      planted.rotation.y = -ang;
      planted.rotation.z = -Math.PI * 0.42;
      staticGroup.add(planted);
    }

    topCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), glowMat);
    topCrystal.scale.set(0.8, 1.35, 0.8);
    topCrystal.position.y = 2.65;

    // Build all 4 orbiting miniature swords into a child group and batch by material (16 -> 3 DrawCalls!)
    const orbitSwordRig = new THREE.Group();
    const orbitMiniBladeGeo = createDiamondBladeGeometry(0.86, 0.095, 0.048, -0.2);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const miniSword = createSculptedSwordMesh({
        bladeGeo: orbitMiniBladeGeo,
        bladeMat: glowMat,
        guardMat: goldMat,
        gripMat: darkMat,
        pommelMat: goldMat,
        guardX: -0.2,
        guardSpan: 0.34,
        gripLength: 0.18,
        pommelRadius: 0.055,
      });
      miniSword.position.set(Math.cos(ang) * 1.32, -1.05 + (i % 2) * 0.28, Math.sin(ang) * 1.32);
      miniSword.rotation.y = -ang + Math.PI / 2;
      miniSword.rotation.z = 0.22;
      orbitSwordRig.add(miniSword);
    }
    batchStaticMeshesInRoot(orbitSwordRig);
    topCrystal.add(orbitSwordRig);
    root.add(topCrystal);
  }

  // Collapse static dais/petals/cairn swords by material into minimal DrawCalls
  batchStaticMeshesInRoot(staticGroup);
  root.add(staticGroup);

  return { root, topCrystal, rangeRing, spriteMesh };
}

function resolveBossSpriteUrl(element: ElementType, bossId?: string): string {
  const catalogSpec = bossId ? BOSS_CATALOG[bossId] : undefined;
  if (catalogSpec?.spriteFile) {
    return `./assets/sprites/${catalogSpec.spriteFile}`;
  }
  switch (bossId) {
    case 'flame_lord':
      return './assets/sprites/boss_flame_lord.webp';
    case 'ancient_treant':
      return './assets/sprites/boss_ancient_treant.png';
    case 'iron_golem':
      return './assets/sprites/boss_iron_golem.png';
    case 'abyss_dragon':
      return './assets/sprites/boss_abyss_dragon.png';
    case 'sword_fiend':
      return './assets/sprites/boss_sword_fiend.png';
    case 'xiang_liu':
      return './assets/sprites/boss_xiang_liu.png';
    case 'zhu_yin':
      return './assets/sprites/boss_zhu_yin.png';
    case 'tao_tie':
      return './assets/sprites/boss_tao_tie.png';
    case 'jiu_wei_hu':
      return './assets/sprites/boss_jiu_wei_hu.png';
    default:
      if (element === 'wood') return './assets/sprites/boss_ancient_treant.png';
      if (element === 'earth') return './assets/sprites/boss_iron_golem.png';
      if (element === 'water') return './assets/sprites/boss_abyss_dragon.png';
      if (element === 'metal') return './assets/sprites/boss_sword_fiend.png';
      if (element === 'thunder') return './assets/sprites/boss_jiu_wei_hu.png';
      if (element === 'void') return './assets/sprites/boss_zhu_yin.png';
      return './assets/sprites/boss_flame_lord.webp';
  }
}

/**
 * Towering HD-2D Illuminated Five-Element Demon Lord Boss Billboard (with dedicated bespoke
 * artwork per Boss!) grounded with 3D contact shadow, swinging elemental aura wisps,
 * GLSL Fresnel Rim Shield Dome, geodesic wireframe, rotating Rune Halo, & single-mesh orbiting shards!
 */
export function createBossVisual(element: ElementType, bossId?: string): BossVisual {
  const meta = ELEMENT_META[element];
  const root = new THREE.Group();
  const bodyMeshes: THREE.Mesh[] = [];

  const obsidianColor =
    element === 'fire'
      ? 0x241313
      : element === 'wood'
        ? 0x182b1b
        : element === 'water'
          ? 0x0f2538
          : element === 'metal'
            ? 0x222936
            : 0x2b231a;

  const baseColor = new THREE.Color(obsidianColor);

  const hotAccentMat = flatMat(meta.colorHex, {
    emissive: meta.colorHex,
    emissiveIntensity: 1.45,
    roughness: 0.22,
    metalness: 0.15,
  });

  // 1. Ominous 3D Grounded Contact Shadow Disc + Molten Elemental Floor Under-Glow
  root.add(createGroundedShadowDisc(3.35, 0.036, 0.96));

  const floorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, 6.8),
    new THREE.MeshBasicMaterial({
      map: getCachedSceneGlowTexture(),
      color: meta.colorHex,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.y = 0.045;
  root.add(floorGlow);

  // 2. Towering Dedicated HD-2D Boss Sprite Billboard (Ch.1 Mid-Boss flame_lord stays in main pkg; all others stream from `subpackages/meta_art/`!)
  const bossSpriteUrl = resolveBossSpriteUrl(element, bossId);
  const bossFileName = bossSpriteUrl.split('/').pop() ?? 'boss_flame_lord.webp';
  const isMetaArtBoss = bossFileName !== 'boss_flame_lord.webp';
  const bossTex = isMetaArtBoss
    ? loadMetaArtSpriteTexture(bossFileName, meta.colorHex)
    : loadSpriteTexture(bossSpriteUrl);
  const spriteMesh = createHd2dSpriteMesh(bossTex, 7.6, 7.6, {
    color: 0xc2cdd4,
    emissive: meta.colorHex,
    emissiveIntensity: 0.36,
    roughness: 0.8,
    metalness: 0.06,
  });
  spriteMesh.position.set(0, 0.08, 0.1);
  spriteMesh.onBeforeRender = () => {
    const t = performance.now() * 0.001;
    const breath = Math.sin(t * 3.4);
    spriteMesh.scale.set(1.0 - breath * 0.018, 1.0 + breath * 0.028, 1.0);
  };
  root.add(spriteMesh);
  bodyMeshes.push(spriteMesh);

  // 3. Subtle Swinging 3D Elemental Fist Ember Wisps (leftArm & rightArm driven by engine.ts)
  const buildAuraClawArm = (side: number): THREE.Mesh => {
    const wispMat = flatMat(meta.colorHex, {
      emissive: meta.colorHex,
      emissiveIntensity: 1.15,
      roughness: 0.25,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const armGeo = new THREE.OctahedronGeometry(0.24, 0);
    armGeo.translate(0, -0.75, 0);
    const arm = new THREE.Mesh(armGeo, wispMat);
    arm.position.set(-0.5, 3.2, side * 2.85);
    bodyMeshes.push(arm);
    return arm;
  };

  const leftArm = buildAuraClawArm(-1);
  root.add(leftArm);

  const rightArm = buildAuraClawArm(1);
  root.add(rightArm);

  // 4. 3D GLSL Fresnel Rim Shield Dome + Geodesic Wireframe + Rotating Elemental Rune Halo!
  const fresnelMat = createBossFresnelShieldMaterial(meta.colorHex);
  const shieldMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(4.35, 2), fresnelMat);
  shieldMesh.position.y = 3.2;
  shieldMesh.onBeforeRender = () => {
    fresnelMat.uniforms.uTime.value = performance.now() * 0.001;
  };
  root.add(shieldMesh);

  const shieldWire = new THREE.Mesh(
    new THREE.IcosahedronGeometry(4.38, 1),
    new THREE.MeshBasicMaterial({
      color: meta.colorHex,
      wireframe: true,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  shieldMesh.add(shieldWire);

  // Ornate rotating equatorial elemental rune halo attached to shieldMesh (cached GPU texture)
  const bossRuneTex = getCachedSceneRuneTexture(meta.cssColor);
  const equatorialHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(9.6, 9.6),
    new THREE.MeshBasicMaterial({
      map: bossRuneTex,
      color: 0xffffff,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  equatorialHalo.rotation.x = -Math.PI / 2;
  equatorialHalo.position.y = -0.35;
  shieldMesh.add(equatorialHalo);

  // Tilted secondary arcane ring
  const tiltedBand = new THREE.Mesh(
    new THREE.TorusGeometry(4.35, 0.085, 6, 32),
    new THREE.MeshBasicMaterial({
      color: meta.colorHex,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  tiltedBand.rotation.x = Math.PI / 2 + 0.42;
  shieldMesh.add(tiltedBand);

  // Merge all 6 orbiting elemental shield shards into 1 single rotating Mesh DrawCall!
  const shardBase = new THREE.OctahedronGeometry(0.32, 0);
  const shardParts: THREE.BufferGeometry[] = [];
  const shardDummy = new THREE.Object3D();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const g = shardBase.index ? shardBase.toNonIndexed() : shardBase.clone();
    shardDummy.position.set(Math.cos(a) * 4.45, Math.sin(a * 2) * 0.68, Math.sin(a) * 4.45);
    shardDummy.rotation.set(0, 0, 0);
    shardDummy.scale.set(0.7, 1.5, 0.7);
    shardDummy.updateMatrix();
    g.applyMatrix4(shardDummy.matrix);
    shardParts.push(g);
  }
  shardBase.dispose();
  shieldMesh.add(new THREE.Mesh(mergeNonIndexedGeometries(shardParts), hotAccentMat));

  return { root, bodyMeshes, shieldMesh, leftArm, rightArm, baseColor, spriteMesh };
}
