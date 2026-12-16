import * as THREE from 'three';
import {
  attachOptionalGlbOverride,
  createSwordPbrMaterial,
  getVfxPbrTexturePack,
} from './assets';
import { DUNHUANG_ELEMENT_PALETTE } from './palette';
import {
  createFrostIceTexture,
  createGlowParticleTexture,
  createRuneCircleTexture,
  createSlashCrescentTexture,
} from './textures';
import {
  createEnergyRibbonShaderMaterial,
  createFlameVortexShaderMaterial,
  createFlipbookMaterial,
  createFrostGroundShaderMaterial,
  createGroundScorchGlyphShaderMaterial,
  createInkSmokeUnderlayShaderMaterial,
  createInstancedShockwaveShaderMaterial,
  createPainterlyErosionRibbonMaterial,
  createTidalWaveShaderMaterial,
  createWaterCrystalShaderMaterial,
} from './shaders';
import {
  createCrystalClusterGeometry,
  createGrandSwordQiWingsGeometry,
  createHeroHanJianGeometry,
  createMonumentalGrandSwordGeometry,
  createStarburstQuadMesh,
} from './vfxGeometry';

// ==================== TEXTURE & SHARED GEOMETRY CACHES ====================

let cachedGlowTex: THREE.CanvasTexture | null = null;
let cachedSlashTex: THREE.CanvasTexture | null = null;
let cachedFrostIceTex: THREE.CanvasTexture | null = null;
const runeTexCache = new Map<string, THREE.CanvasTexture>();

let sharedUnitCyl: THREE.CylinderGeometry | null = null;
let sharedUnitPlane: THREE.PlaneGeometry | null = null;
let sharedUnitOcta: THREE.OctahedronGeometry | null = null;
let sharedUnitCircle: THREE.CircleGeometry | null = null;
let sharedFlyingSwordGeo: THREE.BufferGeometry | null = null;

export function hexToCss(hex: number): string {
  return `#${(hex & 0xffffff).toString(16).padStart(6, '0')}`;
}

function getGlowTex(): THREE.CanvasTexture {
  if (!cachedGlowTex) cachedGlowTex = createGlowParticleTexture();
  return cachedGlowTex;
}

function getSlashTex(): THREE.CanvasTexture {
  if (!cachedSlashTex) cachedSlashTex = createSlashCrescentTexture();
  return cachedSlashTex;
}

export function getCachedFrostIceTexture(): THREE.CanvasTexture {
  if (!cachedFrostIceTex) cachedFrostIceTex = createFrostIceTexture();
  return cachedFrostIceTex;
}

export function getCachedSwordSealTexture(_colorCss = '#ffd566'): THREE.Texture {
  return getVfxPbrTexturePack().daoistSeal;
}

export function getCachedBaguaTexture(_primaryCss = '#fde047'): THREE.Texture {
  return getVfxPbrTexturePack().daoistSeal;
}

export function getCachedRuneCircleTexture(colorCss = '#38bdf8'): THREE.CanvasTexture {
  const key = colorCss.toLowerCase();
  let tex = runeTexCache.get(key);
  if (!tex) {
    tex = createRuneCircleTexture(colorCss);
    runeTexCache.set(key, tex);
  }
  return tex;
}

function getUnitCyl(): THREE.CylinderGeometry {
  if (!sharedUnitCyl) {
    sharedUnitCyl = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
    sharedUnitCyl.userData.shared = true;
  }
  return sharedUnitCyl;
}

function getUnitPlane(): THREE.PlaneGeometry {
  if (!sharedUnitPlane) {
    sharedUnitPlane = new THREE.PlaneGeometry(1, 1);
    sharedUnitPlane.userData.shared = true;
  }
  return sharedUnitPlane;
}

function getUnitOcta(): THREE.OctahedronGeometry {
  if (!sharedUnitOcta) {
    sharedUnitOcta = new THREE.OctahedronGeometry(1, 0);
    sharedUnitOcta.userData.shared = true;
  }
  return sharedUnitOcta;
}

function getUnitCircle(): THREE.CircleGeometry {
  if (!sharedUnitCircle) {
    sharedUnitCircle = new THREE.CircleGeometry(1, 20);
    sharedUnitCircle.userData.shared = true;
  }
  return sharedUnitCircle;
}

interface MergeGeoPart {
  geo: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  colorHex?: number;
}

const _tmpPos = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();
const _tmpScale = new THREE.Vector3();
const _tmpColor = new THREE.Color();

function makePartMatrix(
  px: number,
  py: number,
  pz: number,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
  order: THREE.EulerOrder = 'XYZ'
): THREE.Matrix4 {
  _tmpPos.set(px, py, pz);
  _tmpEuler.set(rx, ry, rz, order);
  _tmpQuat.setFromEuler(_tmpEuler);
  _tmpScale.set(sx, sy, sz);
  return new THREE.Matrix4().compose(_tmpPos, _tmpQuat, _tmpScale);
}

/**
 * Merges multiple transformed BufferGeometries into a single non-indexed BufferGeometry
 * (with position, normal, uv, and optional vertex color) to slash dynamic VFX DrawCalls.
 * Automatically disposes all input geometries that are not marked `userData.shared = true`.
 */
function mergeVfxParts(parts: MergeGeoPart[], withVertexColors = false): THREE.BufferGeometry {
  const prepared: { geo: THREE.BufferGeometry; colorHex?: number; count: number }[] = [];
  let totalVerts = 0;

  for (const part of parts) {
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    g.applyMatrix4(part.matrix);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pos = g.getAttribute('position');
    totalVerts += pos.count;
    prepared.push({ geo: g, colorHex: part.colorHex, count: pos.count });
    if (!part.geo.userData?.shared) {
      part.geo.dispose();
    }
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = withVertexColors ? new Float32Array(totalVerts * 3) : null;

  let vOff = 0;
  for (const item of prepared) {
    const pos = item.geo.getAttribute('position');
    const norm = item.geo.getAttribute('normal');
    const uv = item.geo.getAttribute('uv');
    if (colors) {
      _tmpColor.setHex(item.colorHex ?? 0xffffff);
    }
    for (let i = 0; i < item.count; i++) {
      const i3 = (vOff + i) * 3;
      const i2 = (vOff + i) * 2;
      positions[i3] = pos.getX(i);
      positions[i3 + 1] = pos.getY(i);
      positions[i3 + 2] = pos.getZ(i);
      normals[i3] = norm ? norm.getX(i) : 0;
      normals[i3 + 1] = norm ? norm.getY(i) : 1;
      normals[i3 + 2] = norm ? norm.getZ(i) : 0;
      uvs[i2] = uv ? uv.getX(i) : 0;
      uvs[i2 + 1] = uv ? uv.getY(i) : 0;
      if (colors) {
        colors[i3] = _tmpColor.r;
        colors[i3 + 1] = _tmpColor.g;
        colors[i3 + 2] = _tmpColor.b;
      }
    }
    vOff += item.count;
    item.geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (colors) {
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  return merged;
}

/**
 * Safely dispose non-shared geometries and materials inside a VFX Object3D tree.
 * Cached procedural textures and shared primitive geometries are never disposed.
 */
export function disposeVfxObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      // PERF-03: Release instanceMatrix / instanceColor GPU VBOs on three@0.187+
      obj.dispose();
    }
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      const geo = obj.geometry;
      if (geo && !geo.userData?.shared) {
        geo.dispose();
      }
      const mat = obj.material;
      if (Array.isArray(mat)) {
        for (const m of mat) {
          if (m && !m.userData?.shared) m.dispose();
        }
      } else if (mat && !mat.userData?.shared) {
        mat.dispose();
      }
    }
  });
}

// ==================== LIGHTWEIGHT ZERO-DEPENDENCY GEOMETRY MERGER ====================

interface ColoredGeoPart {
  geo: THREE.BufferGeometry;
  color: [number, number, number];
}

function mergeColoredGeometries(parts: ColoredGeoPart[]): THREE.BufferGeometry {
  const prepared: { pos: Float32Array; norm: Float32Array; col: Float32Array; count: number }[] = [];
  let totalVerts = 0;

  for (const part of parts) {
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    g.computeVertexNormals();
    const posAttr = g.getAttribute('position');
    const normAttr = g.getAttribute('normal');
    const colAttr = g.getAttribute('color');
    const count = posAttr.count;
    const pos = new Float32Array(count * 3);
    const norm = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      pos[i * 3] = posAttr.getX(i);
      pos[i * 3 + 1] = posAttr.getY(i);
      pos[i * 3 + 2] = posAttr.getZ(i);
      norm[i * 3] = normAttr.getX(i);
      norm[i * 3 + 1] = normAttr.getY(i);
      norm[i * 3 + 2] = normAttr.getZ(i);
      if (colAttr) {
        col[i * 3] = colAttr.getX(i) * part.color[0];
        col[i * 3 + 1] = colAttr.getY(i) * part.color[1];
        col[i * 3 + 2] = colAttr.getZ(i) * part.color[2];
      } else {
        col[i * 3] = part.color[0];
        col[i * 3 + 1] = part.color[1];
        col[i * 3 + 2] = part.color[2];
      }
    }

    prepared.push({ pos, norm, col, count });
    totalVerts += count;
    g.dispose();
    part.geo.dispose();
  }

  const outPos = new Float32Array(totalVerts * 3);
  const outNorm = new Float32Array(totalVerts * 3);
  const outCol = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const item of prepared) {
    outPos.set(item.pos, offset);
    outNorm.set(item.norm, offset);
    outCol.set(item.col, offset);
    offset += item.count * 3;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(outCol, 3));
  merged.computeBoundingSphere();
  return merged;
}

// ==================== 1. SCULPTED 3D FLYING SWORD GEOMETRY ====================

/**
 * Faceted Sculpted Chinese Immortal Flying Sword (八面青云古仙剑) aligned along +X:
 *  - Slender 6-section eight-faceted Jian blade with recessed dark-meteoric fuller (血槽)
 *    and razor-bright beveled cutting edges (80/15/5 Dunhuang metal contrast!)
 *  - Sculpted swept cloud-wing crossguard (展翼云纹吞口剑格, ZERO BoxGeometry/ConeGeometry!)
 *    with central glowing spirit-jade orb inlay
 *  - Wrapped dark-wood grip, gilded lotus pommel, and flowing cinnabar sword tassel (朱砂剑穗)
 *  - Merged into ONE 1-DC BufferGeometry with baked vertex colors (100% InstancedMesh compatible!)
 */
export function createFlyingSwordGeometry(): THREE.BufferGeometry {
  if (sharedFlyingSwordGeo) return sharedFlyingSwordGeo;

  const bladePos: number[] = [];
  const bladeCol: number[] = [];

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    ca: [number, number, number],
    cb: [number, number, number],
    cc: [number, number, number]
  ) => {
    bladePos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    bladeCol.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
  };

  // Dunhuang meteoric-iron & razor frost-edge vertex color palette (multiplies cleanly with instanceColor!)
  const cFuller: [number, number, number] = [0.16, 0.22, 0.34]; // Deep recessed cold Xuan-Tie fuller
  const cRidge: [number, number, number] = [0.80, 0.86, 0.94]; // Crisp bevel shoulder
  const cEdgeTop: [number, number, number] = [1.0, 1.0, 1.0]; // Razor mirror cutting edge
  const cEdgeBot: [number, number, number] = [0.78, 0.86, 0.95];
  const cUnder: [number, number, number] = [0.28, 0.36, 0.48];

  // Elongated, slender Xianxia immortal Jian silhouette (x: -0.32 -> +2.42, razor graceful aspect ratio!)
  interface BladeSection {
    x: number;
    edgeW: number;
    ridgeW: number;
    ridgeH: number;
    fullerH: number;
  }
  const sections: BladeSection[] = [
    { x: -0.32, edgeW: 0.136, ridgeW: 0.056, ridgeH: 0.058, fullerH: 0.036 }, // Collar socket
    { x: 0.12, edgeW: 0.114, ridgeW: 0.046, ridgeH: 0.052, fullerH: 0.030 }, // Slender waist (束腰)
    { x: 1.08, edgeW: 0.138, ridgeW: 0.052, ridgeH: 0.054, fullerH: 0.034 }, // Classic Han-Jian leaf swell
    { x: 1.78, edgeW: 0.088, ridgeW: 0.030, ridgeH: 0.038, fullerH: 0.038 }, // Taper ridge merges
  ];
  const tipPt: [number, number, number] = [2.42, 0, 0];

  const getRing = (s: BladeSection): { pts: [number, number, number][]; cols: [number, number, number][] } => ({
    pts: [
      [s.x, s.fullerH, 0], // 0: top fuller center
      [s.x, s.ridgeH, s.ridgeW], // 1: top-L ridge
      [s.x, 0, s.edgeW], // 2: sharp L edge
      [s.x, -s.ridgeH * 0.88, s.ridgeW], // 3: bot-L ridge
      [s.x, -s.fullerH * 0.85, 0], // 4: bot fuller center
      [s.x, -s.ridgeH * 0.88, -s.ridgeW], // 5: bot-R ridge
      [s.x, 0, -s.edgeW], // 6: sharp R edge
      [s.x, s.ridgeH, -s.ridgeW], // 7: top-R ridge
    ],
    cols: [cFuller, cRidge, cEdgeTop, cUnder, cFuller, cUnder, cEdgeBot, cRidge],
  });

  const rings = sections.map(getRing);
  for (let r = 0; r < rings.length - 1; r++) {
    const a = rings[r];
    const b = rings[r + 1];
    for (let k = 0; k < 8; k++) {
      const kn = (k + 1) % 8;
      pushTri(a.pts[k], a.pts[kn], b.pts[kn], a.cols[k], a.cols[kn], b.cols[kn]);
      pushTri(a.pts[k], b.pts[kn], b.pts[k], a.cols[k], b.cols[kn], b.cols[k]);
    }
  }
  // Razor 8-face pyramid tip
  const last = rings[rings.length - 1];
  for (let k = 0; k < 8; k++) {
    const kn = (k + 1) % 8;
    pushTri(last.pts[k], last.pts[kn], tipPt, last.cols[k], last.cols[kn], cEdgeTop);
  }

  const bladeGeo = new THREE.BufferGeometry();
  bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(bladePos, 3));
  bladeGeo.setAttribute('color', new THREE.Float32BufferAttribute(bladeCol, 3));

  // Sculpted Swept Cloud-Wing Crossguard (展翼吞口剑格 — custom extruded faceted wings, zero Box/Cone!)
  const guardPos: number[] = [];
  const guardCol: number[] = [];
  const pushGuardTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    col: [number, number, number]
  ) => {
    guardPos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    guardCol.push(col[0], col[1], col[2], col[0], col[1], col[2], col[0], col[1], col[2]);
  };
  const cBronzeDark: [number, number, number] = [0.46, 0.34, 0.16];
  const cGoldBright: [number, number, number] = [1.0, 0.86, 0.44];
  const cGoldHot: [number, number, number] = [1.0, 0.96, 0.78];

  for (const side of [-1, 1]) {
    // Swept cloud-scroll wing hugging blade root then flaring forward & upward like an immortal crane wing
    const w0Top: [number, number, number] = [-0.42, 0.11, 0];
    const w0Bot: [number, number, number] = [-0.42, -0.1, 0];
    const wCollar: [number, number, number] = [-0.14, 0.08, side * 0.17];
    const wCollarB: [number, number, number] = [-0.14, -0.075, side * 0.17];
    const wMidTop: [number, number, number] = [-0.34, 0.095, side * 0.34];
    const wMidBot: [number, number, number] = [-0.34, -0.08, side * 0.34];
    const wTip: [number, number, number] = [-0.08, 0.035, side * 0.56]; // Forward-swept crane wing tip
    const wBackSpur: [number, number, number] = [-0.52, 0.02, side * 0.28]; // Back-swept cloud scroll spur

    const order = (p1: [number, number, number], p2: [number, number, number], p3: [number, number, number], col: [number, number, number]) => {
      if (side > 0) pushGuardTri(p1, p3, p2, col);
      else pushGuardTri(p1, p2, p3, col);
    };
    order(w0Top, wCollar, wMidTop, cGoldBright);
    order(wCollar, wTip, wMidTop, cGoldHot);
    order(w0Top, wMidTop, wBackSpur, cBronzeDark);
    order(w0Bot, wMidBot, wCollarB, cBronzeDark);
    order(wCollarB, wMidBot, wTip, cBronzeDark);
    order(w0Bot, wBackSpur, wMidBot, cBronzeDark);
    // Wing outer edges
    order(wCollar, wCollarB, wTip, cGoldHot);
    order(wMidTop, wTip, wMidBot, cGoldBright);
    order(wBackSpur, wMidTop, wMidBot, cBronzeDark);
  }
  const guardGeo = new THREE.BufferGeometry();
  guardGeo.setAttribute('position', new THREE.Float32BufferAttribute(guardPos, 3));
  guardGeo.setAttribute('color', new THREE.Float32BufferAttribute(guardCol, 3));

  // Spirit-Jade Heart Gem inset at guard center
  const guardGem = new THREE.OctahedronGeometry(0.115, 0);
  guardGem.scale(1.1, 1.05, 0.82);
  guardGem.translate(-0.28, 0.02, 0);

  // Tapered dark-wood wrapped hilt (玄木缠柄)
  const grip = new THREE.CylinderGeometry(0.052, 0.064, 0.52, 6);
  grip.rotateZ(Math.PI / 2);
  grip.translate(-0.68, 0, 0);

  // Gilded Cloud Pommel (鎏金云纹剑首)
  const pommel = new THREE.OctahedronGeometry(0.125, 0);
  pommel.scale(1.25, 0.78, 0.92);
  pommel.translate(-0.98, 0, 0);

  // Flowing Cinnabar Sword Tassel Ribbon (朱砂飘逸剑穗 — unmistakable Chinese Xianxia signature!)
  const tasselPos: number[] = [];
  const tasselCol: number[] = [];
  const cTasselRoot: [number, number, number] = [0.95, 0.24, 0.14];
  const cTasselTip: [number, number, number] = [1.0, 0.72, 0.28];
  const tSegs = 4;
  for (let i = 0; i < tSegs; i++) {
    const f0 = i / tSegs;
    const f1 = (i + 1) / tSegs;
    const x0 = -1.04 - f0 * 0.62;
    const x1 = -1.04 - f1 * 0.62;
    const y0 = Math.sin(f0 * Math.PI * 1.4) * 0.06;
    const y1 = Math.sin(f1 * Math.PI * 1.4) * 0.06;
    const w0 = 0.055 * (1 - f0 * 0.65);
    const w1 = 0.055 * (1 - f1 * 0.65);
    const c0: [number, number, number] = [
      cTasselRoot[0] + (cTasselTip[0] - cTasselRoot[0]) * f0,
      cTasselRoot[1] + (cTasselTip[1] - cTasselRoot[1]) * f0,
      cTasselRoot[2] + (cTasselTip[2] - cTasselRoot[2]) * f0,
    ];
    const c1: [number, number, number] = [
      cTasselRoot[0] + (cTasselTip[0] - cTasselRoot[0]) * f1,
      cTasselRoot[1] + (cTasselTip[1] - cTasselRoot[1]) * f1,
      cTasselRoot[2] + (cTasselTip[2] - cTasselRoot[2]) * f1,
    ];
    // Crossed double-sided vertical & horizontal tassel ribbons so it reads sharply under FrontSide InstancedMesh!
    tasselPos.push(x0, y0, -w0, x1, y1, -w1, x1, y1, w1, x0, y0, -w0, x1, y1, w1, x0, y0, w0);
    tasselCol.push(...c0, ...c1, ...c1, ...c0, ...c1, ...c0);
    tasselPos.push(x0, y0, -w0, x1, y1, w1, x1, y1, -w1, x0, y0, -w0, x0, y0, w0, x1, y1, w1);
    tasselCol.push(...c0, ...c1, ...c1, ...c0, ...c0, ...c1);
    tasselPos.push(x0, y0 - w0, 0, x1, y1 - w1, 0, x1, y1 + w1, 0, x0, y0 - w0, 0, x1, y1 + w1, 0, x0, y0 + w0, 0);
    tasselCol.push(...c0, ...c1, ...c1, ...c0, ...c1, ...c0);
    tasselPos.push(x0, y0 - w0, 0, x1, y1 + w1, 0, x1, y1 - w1, 0, x0, y0 - w0, 0, x0, y0 + w0, 0, x1, y1 + w1, 0);
    tasselCol.push(...c0, ...c1, ...c1, ...c0, ...c0, ...c1);
  }
  const tasselGeo = new THREE.BufferGeometry();
  tasselGeo.setAttribute('position', new THREE.Float32BufferAttribute(tasselPos, 3));
  tasselGeo.setAttribute('color', new THREE.Float32BufferAttribute(tasselCol, 3));

  sharedFlyingSwordGeo = mergeColoredGeometries([
    { geo: bladeGeo, color: [1.0, 1.0, 1.0] },
    { geo: guardGeo, color: [1.0, 1.0, 1.0] },
    { geo: guardGem, color: [0.95, 0.98, 1.0] },
    { geo: grip, color: [0.22, 0.2, 0.26] },
    { geo: pommel, color: [0.96, 0.8, 0.42] },
    { geo: tasselGeo, color: [1.0, 1.0, 1.0] },
  ]);
  sharedFlyingSwordGeo.userData.shared = true;
  return sharedFlyingSwordGeo;
}

// ==================== 2. SCULPTED LOW-POLY DEMON MINION GEOMETRIES ====================

/**
 * Sharper armored imp silhouette facing +X (rotated by PI when marching left toward the gate):
 * armored torso, jagged shoulder pauldrons, hunched head, dorsal spikes, and stub claws.
 */
export function createDemonMinionBodyGeometry(): THREE.BufferGeometry {
  const torso = new THREE.CylinderGeometry(0.38, 0.25, 0.56, 6);
  torso.scale(0.95, 1.0, 1.15);
  torso.translate(0, -0.02, 0);

  const lowerArmor = new THREE.ConeGeometry(0.34, 0.36, 5);
  lowerArmor.rotateX(Math.PI);
  lowerArmor.translate(-0.02, -0.32, 0);

  const head = new THREE.DodecahedronGeometry(0.27, 0);
  head.scale(1.08, 0.96, 0.96);
  head.translate(0.12, 0.38, 0);

  const jaw = new THREE.BoxGeometry(0.22, 0.12, 0.24);
  jaw.translate(0.24, 0.27, 0);

  const pauldronL = new THREE.ConeGeometry(0.23, 0.46, 4);
  pauldronL.rotateX(0.68);
  pauldronL.rotateZ(-0.22);
  pauldronL.translate(-0.02, 0.24, 0.4);

  const pauldronR = new THREE.ConeGeometry(0.23, 0.46, 4);
  pauldronR.rotateX(-0.68);
  pauldronR.rotateZ(-0.22);
  pauldronR.translate(-0.02, 0.24, -0.4);

  const spineTop = new THREE.ConeGeometry(0.13, 0.34, 4);
  spineTop.rotateZ(0.75);
  spineTop.translate(-0.28, 0.22, 0);

  const spineLow = new THREE.ConeGeometry(0.11, 0.26, 4);
  spineLow.rotateZ(0.95);
  spineLow.translate(-0.26, -0.02, 0);

  const clawL = new THREE.ConeGeometry(0.11, 0.42, 4);
  clawL.rotateZ(-Math.PI / 2 + 0.28);
  clawL.translate(0.28, 0.04, 0.34);

  const clawR = new THREE.ConeGeometry(0.11, 0.42, 4);
  clawR.rotateZ(-Math.PI / 2 + 0.28);
  clawR.translate(0.28, 0.04, -0.34);

  return mergeColoredGeometries([
    { geo: torso, color: [0.96, 0.96, 0.98] },
    { geo: lowerArmor, color: [0.64, 0.64, 0.7] },
    { geo: head, color: [1.0, 1.0, 1.0] },
    { geo: jaw, color: [0.76, 0.74, 0.78] },
    { geo: pauldronL, color: [1.0, 0.92, 0.92] },
    { geo: pauldronR, color: [1.0, 0.92, 0.92] },
    { geo: spineTop, color: [0.82, 0.78, 0.84] },
    { geo: spineLow, color: [0.74, 0.7, 0.76] },
    { geo: clawL, color: [0.85, 0.85, 0.88] },
    { geo: clawR, color: [0.85, 0.85, 0.88] },
  ]);
}

/**
 * Glowing twin curved demon horns + brow crest + fierce eyes (rendered via MeshBasicMaterial).
 */
export function createDemonTwinHornGeometry(): THREE.BufferGeometry {
  const hornLBase = new THREE.ConeGeometry(0.115, 0.44, 4);
  hornLBase.rotateX(0.42);
  hornLBase.rotateZ(0.32);
  hornLBase.translate(0.05, 0.2, 0.22);

  const hornLTip = new THREE.ConeGeometry(0.075, 0.34, 4);
  hornLTip.rotateX(0.18);
  hornLTip.rotateZ(-0.22);
  hornLTip.translate(0.04, 0.46, 0.31);

  const hornRBase = new THREE.ConeGeometry(0.115, 0.44, 4);
  hornRBase.rotateX(-0.42);
  hornRBase.rotateZ(0.32);
  hornRBase.translate(0.05, 0.2, -0.22);

  const hornRTip = new THREE.ConeGeometry(0.075, 0.34, 4);
  hornRTip.rotateX(-0.18);
  hornRTip.rotateZ(-0.22);
  hornRTip.translate(0.04, 0.46, -0.31);

  const crest = new THREE.ConeGeometry(0.085, 0.28, 4);
  crest.rotateZ(-0.45);
  crest.translate(0.24, 0.14, 0);

  const eyeL = new THREE.OctahedronGeometry(0.075, 0);
  eyeL.scale(0.8, 0.65, 1.1);
  eyeL.translate(0.36, -0.08, 0.12);

  const eyeR = new THREE.OctahedronGeometry(0.075, 0);
  eyeR.scale(0.8, 0.65, 1.1);
  eyeR.translate(0.36, -0.08, -0.12);

  return mergeColoredGeometries([
    { geo: hornLBase, color: [1.0, 0.96, 0.9] },
    { geo: hornLTip, color: [1.0, 1.0, 1.0] },
    { geo: hornRBase, color: [1.0, 0.96, 0.9] },
    { geo: hornRTip, color: [1.0, 1.0, 1.0] },
    { geo: crest, color: [1.0, 1.0, 1.0] },
    { geo: eyeL, color: [1.0, 1.0, 1.0] },
    { geo: eyeR, color: [1.0, 1.0, 1.0] },
  ]);
}

// ==================== 3. ZERO-GC DUAL-LAYER INK-BONE + DUNHUANG MINERAL PARTICLE SYSTEM ====================

const MAX_GLOW_PARTICLES = 1500;
const MAX_INK_PARTICLES = 460;

export interface GlowEmitOptions {
  speedMin?: number;
  speedMax?: number;
  upMin?: number;
  upMax?: number;
  sizeMin?: number;
  sizeMax?: number;
  lifeMin?: number;
  lifeMax?: number;
  gravity?: number;
  drag?: number;
  /** Skip paired dark sumi-e ink underlay when pure glow is desired. */
  noInk?: boolean;
}

export class GlowBurstSystem {
  /** Additive Dunhuang Mineral Heavy-Color + Razor Starburst + Talisman Ember layer (renderOrder 21). */
  public readonly points: THREE.Points;
  /** NormalBlending Sumi-e Ink Splatter & Brush-Smoke Underlay layer (renderOrder 19, 1 DC total). */
  public readonly inkPoints: THREE.Points;

  private readonly positions = new Float32Array(MAX_GLOW_PARTICLES * 3);
  private readonly colors = new Float32Array(MAX_GLOW_PARTICLES * 3);
  private readonly sizes = new Float32Array(MAX_GLOW_PARTICLES);
  private readonly alphas = new Float32Array(MAX_GLOW_PARTICLES);
  private readonly cells = new Float32Array(MAX_GLOW_PARTICLES);

  private readonly vx = new Float32Array(MAX_GLOW_PARTICLES);
  private readonly vy = new Float32Array(MAX_GLOW_PARTICLES);
  private readonly vz = new Float32Array(MAX_GLOW_PARTICLES);
  private readonly gravity = new Float32Array(MAX_GLOW_PARTICLES);
  private readonly drag = new Float32Array(MAX_GLOW_PARTICLES);
  private readonly life = new Float32Array(MAX_GLOW_PARTICLES);
  private readonly maxLife = new Float32Array(MAX_GLOW_PARTICLES);
  private readonly startSize = new Float32Array(MAX_GLOW_PARTICLES);
  private readonly endSize = new Float32Array(MAX_GLOW_PARTICLES);

  // Paired zero-GC Sumi-e Ink Splatter / Smoke Underlay pool
  private readonly inkPositions = new Float32Array(MAX_INK_PARTICLES * 3);
  private readonly inkColors = new Float32Array(MAX_INK_PARTICLES * 3);
  private readonly inkSizes = new Float32Array(MAX_INK_PARTICLES);
  private readonly inkAlphas = new Float32Array(MAX_INK_PARTICLES);
  private readonly inkSeeds = new Float32Array(MAX_INK_PARTICLES);
  private readonly inkVx = new Float32Array(MAX_INK_PARTICLES);
  private readonly inkVy = new Float32Array(MAX_INK_PARTICLES);
  private readonly inkVz = new Float32Array(MAX_INK_PARTICLES);
  private readonly inkGravity = new Float32Array(MAX_INK_PARTICLES);
  private readonly inkDrag = new Float32Array(MAX_INK_PARTICLES);
  private readonly inkLife = new Float32Array(MAX_INK_PARTICLES);
  private readonly inkMaxLife = new Float32Array(MAX_INK_PARTICLES);
  private readonly inkStartSize = new Float32Array(MAX_INK_PARTICLES);
  private readonly inkEndSize = new Float32Array(MAX_INK_PARTICLES);

  private cursor = 0;
  private activeCount = 0;
  private inkCursor = 0;
  private inkActiveCount = 0;
  private readonly tmpColor = new THREE.Color();
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly inkGeometry: THREE.BufferGeometry;
  private readonly inkMaterial: THREE.ShaderMaterial;

  constructor(pixelRatio = 1) {
    this.positions.fill(-999);
    this.alphas.fill(0);
    this.sizes.fill(0);
    this.life.fill(1);
    this.maxLife.fill(1);

    this.inkPositions.fill(-999);
    this.inkAlphas.fill(0);
    this.inkSizes.fill(0);
    this.inkLife.fill(1);
    this.inkMaxLife.fill(1);

    this.geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(this.colors, 3);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    const sizeAttr = new THREE.BufferAttribute(this.sizes, 1);
    sizeAttr.setUsage(THREE.DynamicDrawUsage);
    const alphaAttr = new THREE.BufferAttribute(this.alphas, 1);
    alphaAttr.setUsage(THREE.DynamicDrawUsage);
    const cellAttr = new THREE.BufferAttribute(this.cells, 1);
    cellAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry.setAttribute('position', posAttr);
    this.geometry.setAttribute('aColor', colAttr);
    this.geometry.setAttribute('aSize', sizeAttr);
    this.geometry.setAttribute('aAlpha', alphaAttr);
    this.geometry.setAttribute('aCell', cellAttr);

    const hitAtlas = getVfxPbrTexturePack().hitParticlesAtlas;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: hitAtlas },
        uPixelRatio: { value: pixelRatio },
      },
      vertexShader: `
        attribute float aSize;
        attribute vec3 aColor;
        attribute float aAlpha;
        attribute float aCell;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vCell;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vCell = aCell;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          float ps = aSize * uPixelRatio * (290.0 / max(1.0, -mvPosition.z));
          gl_PointSize = clamp(ps, 0.0, 54.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vCell;
        void main() {
          if (vAlpha <= 0.005) discard;
          // 2x2 Hit Particle Atlas: 0=ink smoke (TL), 1=4pt starburst (TR), 2=talisman ember (BL), 3=frost crystal (BR)
          float col = mod(floor(vCell + 0.5), 2.0);
          float row = floor((vCell + 0.5) * 0.5);
          vec2 cellUv = vec2(col * 0.5 + 0.015 + gl_PointCoord.x * 0.47, (1.0 - row) * 0.5 - 0.015 - gl_PointCoord.y * 0.47);
          vec4 tex = texture2D(uMap, cellUv);
          float alpha = tex.a * vAlpha * 0.84;
          if (alpha <= 0.01) discard;
          // Preserve jewel-like Dunhuang mineral saturation (no pastel washout!) + razor HDR starburst core
          float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
          float coreHot = smoothstep(0.76, 0.99, lum);
          vec3 mineralRgb = vColor * mix(0.68, 1.38, lum);
          vec3 baseCol = mix(mineralRgb, tex.rgb * mix(vec3(1.0), vColor, 0.72), 0.34);
          float cellPunch = vCell > 0.5 && vCell < 1.5 ? 1.48 : (vCell > 1.5 ? 1.35 : 1.18);
          vec3 finalCol = mix(baseCol * cellPunch, vec3(1.22, 1.16, 1.0), coreHot * 0.46);
          gl_FragColor = vec4(finalCol, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 21;

    // Build paired NormalBlending Sumi-e Ink Splatter & Brush-Smoke Underlay (1 DC total, 0 extra textures)
    this.inkGeometry = new THREE.BufferGeometry();
    const inkPosAttr = new THREE.BufferAttribute(this.inkPositions, 3);
    inkPosAttr.setUsage(THREE.DynamicDrawUsage);
    const inkColAttr = new THREE.BufferAttribute(this.inkColors, 3);
    inkColAttr.setUsage(THREE.DynamicDrawUsage);
    const inkSizeAttr = new THREE.BufferAttribute(this.inkSizes, 1);
    inkSizeAttr.setUsage(THREE.DynamicDrawUsage);
    const inkAlphaAttr = new THREE.BufferAttribute(this.inkAlphas, 1);
    inkAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    const inkSeedAttr = new THREE.BufferAttribute(this.inkSeeds, 1);
    inkSeedAttr.setUsage(THREE.DynamicDrawUsage);

    this.inkGeometry.setAttribute('position', inkPosAttr);
    this.inkGeometry.setAttribute('aColor', inkColAttr);
    this.inkGeometry.setAttribute('aSize', inkSizeAttr);
    this.inkGeometry.setAttribute('aAlpha', inkAlphaAttr);
    this.inkGeometry.setAttribute('aSeed', inkSeedAttr);

    this.inkMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: hitAtlas },
        uPixelRatio: { value: pixelRatio },
      },
      vertexShader: `
        attribute float aSize;
        attribute vec3 aColor;
        attribute float aAlpha;
        attribute float aSeed;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vSeed;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vSeed = aSeed;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          float ps = aSize * uPixelRatio * (310.0 / max(1.0, -mvPosition.z));
          gl_PointSize = clamp(ps, 0.0, 66.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vSeed;
        void main() {
          if (vAlpha <= 0.006) discard;
          vec2 centered = gl_PointCoord - 0.5;
          float c = cos(vSeed * 6.28318);
          float s = sin(vSeed * 6.28318);
          vec2 rotUv = vec2(centered.x * c - centered.y * s, centered.x * s + centered.y * c) + 0.5;
          // Sample cell 0 (top-left ink cloud) in 2x2 hitParticlesAtlas
          vec2 smokeUv = vec2(0.015 + clamp(rotUv.x, 0.0, 1.0) * 0.47, 0.985 - clamp(rotUv.y, 0.0, 1.0) * 0.47);
          vec4 smokeTex = texture2D(uMap, smokeUv);

          // Procedural sumi-e ink splatter droplet breakup for calligraphic flying-ink specs
          float r = length(centered) * 2.0;
          float ang = atan(centered.y, centered.x);
          float splatterEdge = 0.62 + 0.24 * sin(ang * 5.0 + vSeed * 18.0) + 0.14 * cos(ang * 9.0 - vSeed * 11.0);
          float droplet = smoothstep(splatterEdge, splatterEdge * 0.38, r);
          float isDroplet = step(0.48, fract(vSeed * 7.31));
          float mask = mix(smokeTex.a * 0.88, max(droplet * 0.94, smokeTex.a * 0.42), isDroplet);

          float alpha = mask * vAlpha * 0.82;
          if (alpha <= 0.012) discard;

          // Deep pine-soot black core with subtle dark-mineral ink rim (no gray haze!)
          float rim = smoothstep(0.28, 0.88, r);
          vec3 inkCore = vec3(0.018, 0.024, 0.032);
          vec3 col = mix(inkCore, vColor * 0.22, rim * 0.68);
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    this.inkPoints = new THREE.Points(this.inkGeometry, this.inkMaterial);
    this.inkPoints.frustumCulled = false;
    this.inkPoints.renderOrder = 19;
  }

  public setPixelRatio(dpr: number): void {
    this.material.uniforms.uPixelRatio.value = dpr;
    this.inkMaterial.uniforms.uPixelRatio.value = dpr;
  }

  private allocSlot(): number {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_GLOW_PARTICLES;
    return idx;
  }

  private allocInkSlot(): number {
    const idx = this.inkCursor;
    this.inkCursor = (this.inkCursor + 1) % MAX_INK_PARTICLES;
    return idx;
  }

  private spawnOneInk(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    startSz: number,
    endSz: number,
    dur: number,
    grav: number,
    dragVal: number
  ): void {
    const idx = this.allocInkSlot();
    if (this.inkLife[idx] >= this.inkMaxLife[idx]) {
      this.inkActiveCount = Math.min(MAX_INK_PARTICLES, this.inkActiveCount + 1);
    }
    const i3 = idx * 3;
    this.inkPositions[i3] = x;
    this.inkPositions[i3 + 1] = y;
    this.inkPositions[i3 + 2] = z;
    this.inkColors[i3] = r;
    this.inkColors[i3 + 1] = g;
    this.inkColors[i3 + 2] = b;
    this.inkVx[idx] = vx;
    this.inkVy[idx] = vy;
    this.inkVz[idx] = vz;
    this.inkGravity[idx] = grav;
    this.inkDrag[idx] = dragVal;
    this.inkLife[idx] = 0;
    this.inkMaxLife[idx] = Math.max(0.12, dur);
    this.inkStartSize[idx] = startSz;
    this.inkEndSize[idx] = endSz;
    this.inkSizes[idx] = startSz;
    this.inkAlphas[idx] = 1.0;
    this.inkSeeds[idx] = Math.random();
  }

  public emitInkSplash(
    x: number,
    y: number,
    z: number,
    tintHex: number,
    count: number,
    opts?: GlowEmitOptions
  ): void {
    this.tmpColor.setHex(tintHex);
    const cr = this.tmpColor.r;
    const cg = this.tmpColor.g;
    const cb = this.tmpColor.b;
    const sMin = (opts?.speedMin ?? 3.2) * 0.72;
    const sMax = (opts?.speedMax ?? 10.5) * 0.82;
    const uMin = (opts?.upMin ?? 1.4) * 0.65;
    const uMax = (opts?.upMax ?? 5.2) * 0.75;
    const szMin = (opts?.sizeMin ?? 0.85) * 1.18;
    const szMax = (opts?.sizeMax ?? 1.65) * 1.32;
    const lMin = (opts?.lifeMin ?? 0.28) * 1.15;
    const lMax = (opts?.lifeMax ?? 0.56) * 1.2;
    const grav = (opts?.gravity ?? 10.0) * 0.65;
    const dragVal = (opts?.drag ?? 3.8) * 1.1;

    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = sMin + Math.random() * (sMax - sMin);
      const sz = szMin + Math.random() * (szMax - szMin);
      this.spawnOneInk(
        x + (Math.random() - 0.5) * 0.42,
        Math.max(0.18, y + (Math.random() - 0.5) * 0.25),
        z + (Math.random() - 0.5) * 0.42,
        Math.cos(ang) * spd,
        uMin + Math.random() * (uMax - uMin),
        Math.sin(ang) * spd,
        cr,
        cg,
        cb,
        sz,
        sz * 1.48,
        lMin + Math.random() * (lMax - lMin),
        grav,
        dragVal
      );
    }
  }

  private spawnOne(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    startSz: number,
    endSz: number,
    dur: number,
    grav: number,
    dragVal: number,
    cellIdx = 1
  ): void {
    const idx = this.allocSlot();
    if (this.life[idx] >= this.maxLife[idx]) {
      this.activeCount = Math.min(MAX_GLOW_PARTICLES, this.activeCount + 1);
    }
    const i3 = idx * 3;
    this.positions[i3] = x;
    this.positions[i3 + 1] = y;
    this.positions[i3 + 2] = z;
    this.colors[i3] = r;
    this.colors[i3 + 1] = g;
    this.colors[i3 + 2] = b;
    this.vx[idx] = vx;
    this.vy[idx] = vy;
    this.vz[idx] = vz;
    this.gravity[idx] = grav;
    this.drag[idx] = dragVal;
    this.life[idx] = 0;
    this.maxLife[idx] = Math.max(0.08, dur);
    this.startSize[idx] = startSz;
    this.endSize[idx] = endSz;
    this.sizes[idx] = startSz;
    this.alphas[idx] = 1.0;
    this.cells[idx] = cellIdx;
  }

  public emitBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    opts?: GlowEmitOptions
  ): void {
    this.tmpColor.setHex(colorHex);
    const cr = this.tmpColor.r;
    const cg = this.tmpColor.g;
    const cb = this.tmpColor.b;

    const sMin = opts?.speedMin ?? 4.0;
    const sMax = opts?.speedMax ?? 13.5;
    const uMin = opts?.upMin ?? 2.0;
    const uMax = opts?.upMax ?? 7.5;
    const szMin = opts?.sizeMin ?? 0.55;
    const szMax = opts?.sizeMax ?? 1.25;
    const lMin = opts?.lifeMin ?? 0.2;
    const lMax = opts?.lifeMax ?? 0.46;
    const grav = opts?.gravity ?? 12.0;
    const dragVal = opts?.drag ?? 3.6;

    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = sMin + Math.random() * (sMax - sMin);
      const hot = Math.random() < 0.16;
      const sz = szMin + Math.random() * (szMax - szMin);
      this.spawnOne(
        x + (Math.random() - 0.5) * 0.35,
        y + (Math.random() - 0.5) * 0.25,
        z + (Math.random() - 0.5) * 0.35,
        Math.cos(ang) * spd,
        uMin + Math.random() * (uMax - uMin),
        Math.sin(ang) * spd,
        hot ? Math.min(1, cr * 0.72 + 0.28) : cr,
        hot ? Math.min(1, cg * 0.72 + 0.28) : cg,
        hot ? Math.min(1, cb * 0.72 + 0.28) : cb,
        sz,
        sz * 0.12,
        lMin + Math.random() * (lMax - lMin),
        grav,
        dragVal,
        cr > 0.7 && cb < 0.45 ? (i % 3 === 0 ? 2 : 1) : cb > 0.72 && cr < 0.55 ? (i % 3 === 0 ? 3 : 1) : i % 4 === 0 ? 2 : 1
      );
    }

    // Paired NormalBlending sumi-e ink splatter bone beneath every mineral burst!
    if (!opts?.noInk && count >= 3) {
      const inkCount = Math.min(12, Math.max(2, Math.round(count * 0.38)));
      this.emitInkSplash(x, y, z, colorHex, inkCount, opts);
    }
  }

  public emitDirectionalSparks(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    colorHex: number,
    count: number,
    spread = 0.72
  ): void {
    this.tmpColor.setHex(colorHex);
    const cr = this.tmpColor.r;
    const cg = this.tmpColor.g;
    const cb = this.tmpColor.b;
    const baseAng = Math.atan2(dirZ, dirX);

    for (let i = 0; i < count; i++) {
      const ang = baseAng + (Math.random() - 0.5) * spread * 2;
      const spd = 7.5 + Math.random() * 14.0;
      const hot = i % 5 === 0;
      const sz = 0.52 + Math.random() * 0.65;
      this.spawnOne(
        x,
        y,
        z,
        Math.cos(ang) * spd,
        2.4 + Math.random() * 6.2,
        Math.sin(ang) * spd,
        hot ? Math.min(1, cr * 0.65 + 0.35) : cr,
        hot ? Math.min(1, cg * 0.65 + 0.35) : cg,
        hot ? Math.min(1, cb * 0.65 + 0.35) : cb,
        sz,
        0.08,
        0.18 + Math.random() * 0.22,
        14.0,
        4.2,
        cr > 0.7 && cb < 0.45 ? (i % 3 === 0 ? 2 : 1) : cb > 0.72 && cr < 0.55 ? (i % 3 === 0 ? 3 : 1) : 1
      );
    }
    if (count >= 3) {
      const inkCount = Math.min(6, Math.max(1, Math.round(count * 0.34)));
      for (let i = 0; i < inkCount; i++) {
        const ang = baseAng + (Math.random() - 0.5) * spread * 2.2;
        const spd = 4.2 + Math.random() * 8.5;
        const sz = 0.88 + Math.random() * 0.75;
        this.spawnOneInk(
          x,
          Math.max(0.18, y),
          z,
          Math.cos(ang) * spd,
          1.4 + Math.random() * 3.4,
          Math.sin(ang) * spd,
          cr,
          cg,
          cb,
          sz,
          sz * 1.45,
          0.26 + Math.random() * 0.24,
          8.5,
          4.5
        );
      }
    }
  }

  public emitRisingQi(x: number, z: number, radius: number, colorHex: number, count: number): void {
    this.tmpColor.setHex(colorHex);
    const cr = this.tmpColor.r;
    const cg = this.tmpColor.g;
    const cb = this.tmpColor.b;

    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random()) * radius;
      const px = x + Math.cos(ang) * rad;
      const pz = z + Math.sin(ang) * rad;
      const swirlX = -Math.sin(ang) * 2.2;
      const swirlZ = Math.cos(ang) * 2.2;
      const hot = Math.random() < 0.2;
      const sz = 0.58 + Math.random() * 0.65;
      this.spawnOne(
        px,
        0.2 + Math.random() * 0.5,
        pz,
        swirlX + (Math.random() - 0.5) * 0.9,
        4.2 + Math.random() * 4.6,
        swirlZ + (Math.random() - 0.5) * 0.9,
        hot ? Math.min(1, cr * 0.68 + 0.32) : cr,
        hot ? Math.min(1, cg * 0.68 + 0.32) : cg,
        hot ? Math.min(1, cb * 0.68 + 0.32) : cb,
        sz,
        0.12,
        0.48 + Math.random() * 0.42,
        -1.2,
        1.2,
        i % 2 === 0 ? 0 : 1
      );
    }
  }

  public emitFrostMist(x: number, y: number, z: number, colorHex: number, count: number): void {
    this.tmpColor.setHex(colorHex);
    const cr = this.tmpColor.r;
    const cg = this.tmpColor.g;
    const cb = this.tmpColor.b;

    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.8 + Math.random() * 2.4;
      const sz = 0.72 + Math.random() * 0.65;
      this.spawnOne(
        x + (Math.random() - 0.5) * 0.9,
        y + (Math.random() - 0.5) * 0.4,
        z + (Math.random() - 0.5) * 0.9,
        Math.cos(ang) * spd - 1.2,
        0.35 + Math.random() * 1.0,
        Math.sin(ang) * spd,
        cr,
        cg,
        cb,
        sz,
        sz * 1.08,
        0.28 + Math.random() * 0.24,
        -0.3,
        2.4,
        i % 3 === 0 ? 0 : 3
      );
    }
  }

  /**
   * Starlight particles spawned around the outer rim and sucked swiftly inward into a Black Hole!
   */
  public emitInwardSpiral(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    colorHex: number,
    count: number
  ): void {
    this.tmpColor.setHex(colorHex);
    const cr = this.tmpColor.r;
    const cg = this.tmpColor.g;
    const cb = this.tmpColor.b;

    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = radius * (0.72 + Math.random() * 0.42);
      const px = cx + Math.cos(ang) * r;
      const py = cy + (Math.random() - 0.5) * 1.6;
      const pz = cz + Math.sin(ang) * r;
      const dur = 0.36 + Math.random() * 0.22;
      // Aim directly inward + slight tangential swirl so starlight spirals right into the core
      const invDur = 1.0 / dur;
      const vx = ((cx - px) * 1.05 - Math.sin(ang) * 4.5) * invDur * 0.85;
      const vy = (cy - py) * invDur * 0.95;
      const vz = ((cz - pz) * 1.05 + Math.cos(ang) * 4.5) * invDur * 0.85;
      const starWhite = Math.random() < 0.25;
      this.spawnOne(
        px,
        py,
        pz,
        vx,
        vy,
        vz,
        starWhite ? 0.92 : cr,
        starWhite ? 0.95 : cg,
        starWhite ? 1.0 : cb,
        0.72 + Math.random() * 0.48,
        0.14,
        dur,
        0,
        0.2
      );
    }
  }

  public emitTrail(x: number, y: number, z: number, colorHex: number, size = 1.15): void {
    this.tmpColor.setHex(colorHex);
    this.spawnOne(
      x + (Math.random() - 0.5) * 0.65,
      y + (Math.random() - 0.5) * 0.55,
      z + (Math.random() - 0.5) * 0.65,
      (Math.random() - 0.5) * 3.2,
      1.8 + Math.random() * 3.6,
      (Math.random() - 0.5) * 3.2,
      this.tmpColor.r,
      this.tmpColor.g,
      this.tmpColor.b,
      size,
      0.2,
      0.28 + Math.random() * 0.24,
      -2.0,
      2.6
    );
  }

  public update(dt: number): void {
    if (this.activeCount > 0) {
      let aliveNow = 0;
      for (let i = 0; i < MAX_GLOW_PARTICLES; i++) {
        const ml = this.maxLife[i];
        const l = this.life[i];
        if (l >= ml) continue;

        const nl = l + dt;
        this.life[i] = nl;
        if (nl >= ml) {
          this.alphas[i] = 0;
          this.sizes[i] = 0;
          this.positions[i * 3 + 1] = -999;
          continue;
        }

        aliveNow++;
        const t = nl / ml;
        const damp = Math.exp(-this.drag[i] * dt);
        this.vx[i] *= damp;
        this.vz[i] *= damp;
        this.vy[i] -= this.gravity[i] * dt;

        const i3 = i * 3;
        this.positions[i3] += this.vx[i] * dt;
        this.positions[i3 + 1] += this.vy[i] * dt;
        this.positions[i3 + 2] += this.vz[i] * dt;

        if (this.positions[i3 + 1] < 0.08 && this.gravity[i] > 0) {
          this.positions[i3 + 1] = 0.08;
          this.vy[i] = Math.abs(this.vy[i]) * 0.35;
        }

        this.sizes[i] = this.startSize[i] + (this.endSize[i] - this.startSize[i]) * t;
        this.alphas[i] = t < 0.14 ? t / 0.14 : Math.max(0, (1 - t) * (1 - t * 0.35));
      }

      this.activeCount = aliveNow;
      (this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (this.geometry.getAttribute('aColor') as THREE.BufferAttribute).needsUpdate = true;
      (this.geometry.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
      (this.geometry.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
      (this.geometry.getAttribute('aCell') as THREE.BufferAttribute).needsUpdate = true;
    }

    if (this.inkActiveCount > 0) {
      let inkAlive = 0;
      for (let i = 0; i < MAX_INK_PARTICLES; i++) {
        const ml = this.inkMaxLife[i];
        const l = this.inkLife[i];
        if (l >= ml) continue;

        const nl = l + dt;
        this.inkLife[i] = nl;
        if (nl >= ml) {
          this.inkAlphas[i] = 0;
          this.inkSizes[i] = 0;
          this.inkPositions[i * 3 + 1] = -999;
          continue;
        }

        inkAlive++;
        const t = nl / ml;
        const damp = Math.exp(-this.inkDrag[i] * dt);
        this.inkVx[i] *= damp;
        this.inkVz[i] *= damp;
        this.inkVy[i] -= this.inkGravity[i] * dt;

        const i3 = i * 3;
        this.inkPositions[i3] += this.inkVx[i] * dt;
        this.inkPositions[i3 + 1] += this.inkVy[i] * dt;
        this.inkPositions[i3 + 2] += this.inkVz[i] * dt;

        if (this.inkPositions[i3 + 1] < 0.08 && this.inkGravity[i] > 0) {
          this.inkPositions[i3 + 1] = 0.08;
          this.inkVy[i] = 0;
        }

        this.inkSizes[i] = this.inkStartSize[i] + (this.inkEndSize[i] - this.inkStartSize[i]) * t;
        this.inkAlphas[i] = t < 0.12 ? t / 0.12 : Math.max(0, (1 - t) * (1 - t * 0.45));
      }

      this.inkActiveCount = inkAlive;
      (this.inkGeometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (this.inkGeometry.getAttribute('aColor') as THREE.BufferAttribute).needsUpdate = true;
      (this.inkGeometry.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
      (this.inkGeometry.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
      (this.inkGeometry.getAttribute('aSeed') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  public clear(): void {
    this.positions.fill(-999);
    this.alphas.fill(0);
    this.sizes.fill(0);
    this.life.fill(1);
    this.maxLife.fill(1);
    this.activeCount = 0;
    (this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('aCell') as THREE.BufferAttribute).needsUpdate = true;

    this.inkPositions.fill(-999);
    this.inkAlphas.fill(0);
    this.inkSizes.fill(0);
    this.inkLife.fill(1);
    this.inkMaxLife.fill(1);
    this.inkActiveCount = 0;
    (this.inkGeometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.inkGeometry.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
    (this.inkGeometry.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
    (this.inkGeometry.getAttribute('aSeed') as THREE.BufferAttribute).needsUpdate = true;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.inkGeometry.dispose();
    this.inkMaterial.dispose();
  }
}

// ==================== 4. POOLED CURVED CRESCENT SLASH ARC SYSTEM ====================

interface SlashArcSlot {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  baseScale: number;
  startYaw: number;
  sweepDir: number;
}

const MAX_SLASH_ARCS = 28;

export class SlashArcSystem {
  public readonly group = new THREE.Group();
  private readonly slots: SlashArcSlot[] = [];
  private cursor = 0;

  constructor() {
    const tex = getSlashTex();
    const plane = getUnitPlane();
    for (let i = 0; i < MAX_SLASH_ARCS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        color: 0xffe066,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        forceSinglePass: true,
      });
      const mesh = new THREE.Mesh(plane, mat);
      mesh.visible = false;
      mesh.renderOrder = 18;
      this.group.add(mesh);
      this.slots.push({
        active: false,
        mesh,
        mat,
        life: 0,
        maxLife: 0.22,
        baseScale: 2.8,
        startYaw: 0,
        sweepDir: 1,
      });
    }
  }

  public spawnSlash(
    x: number,
    y: number,
    z: number,
    angle: number,
    scale: number,
    colorHex: number,
    duration = 0.22
  ): void {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_SLASH_ARCS;

    slot.active = true;
    slot.life = 0;
    slot.maxLife = duration;
    slot.baseScale = scale;
    slot.startYaw = angle;
    slot.sweepDir = Math.random() > 0.5 ? 1 : -1;
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 1.0;

    slot.mesh.visible = true;
    slot.mesh.position.set(x, y, z);
    slot.mesh.rotation.order = 'YXZ';
    slot.mesh.rotation.set(-Math.PI / 2 + (Math.random() - 0.5) * 0.45, angle, 0);
    slot.mesh.scale.setScalar(scale * 0.65);
  }

  public spawnCrossSlash(x: number, y: number, z: number, scale: number, colorHex: number): void {
    const a = Math.random() * Math.PI * 2;
    this.spawnSlash(x, y, z, a, scale, colorHex, 0.28);
    this.spawnSlash(x, y + 0.18, z, a + Math.PI * 0.55, scale * 1.15, 0xffffff, 0.24);
  }

  public update(dt: number): void {
    for (let i = 0; i < MAX_SLASH_ARCS; i++) {
      const slot = this.slots[i];
      if (!slot.active) continue;

      slot.life += dt;
      if (slot.life >= slot.maxLife) {
        slot.active = false;
        slot.mesh.visible = false;
        continue;
      }

      const t = slot.life / slot.maxLife;
      const easeOut = 1 - (1 - t) * (1 - t);
      const s = slot.baseScale * (0.65 + easeOut * 0.85);
      slot.mesh.scale.set(s, s, 1);
      slot.mesh.rotation.y = slot.startYaw + slot.sweepDir * easeOut * 1.45;
      slot.mat.opacity = (t < 0.18 ? 0.84 : Math.max(0, 0.84 * (1 - (t - 0.18) / 0.82)));
    }
  }

  public clear(): void {
    for (const slot of this.slots) {
      slot.active = false;
      slot.mesh.visible = false;
    }
  }

  public dispose(): void {
    for (const slot of this.slots) {
      slot.mat.dispose();
    }
  }
}

// ==================== 5. BATCHED VOLUMETRIC 3D LIGHTNING & TOWER LASER FENCE ====================

export interface VolumetricBeamHandle {
  group: THREE.Group;
  coreMat: THREE.MeshBasicMaterial;
  auraMat: THREE.MeshBasicMaterial;
  nodeMat: THREE.MeshBasicMaterial;
}

const CYL6_COS = [1, 0.5, -0.5, -1, -0.5, 0.5];
const CYL6_SIN = [0, 0.8660254, 0.8660254, 0, -0.8660254, -0.8660254];
const OCTA_VERTS = [
  1, 0, 0,
  -1, 0, 0,
  0, 1, 0,
  0, -1, 0,
  0, 0, 1,
  0, 0, -1,
];
const OCTA_INDICES = [
  0, 2, 4,  4, 2, 1,  1, 2, 5,  5, 2, 0,
  4, 3, 0,  1, 3, 4,  5, 3, 1,  0, 3, 5,
];

interface BoltSegmentDef {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  radius: number;
}

function buildMergedCylindersGeometry(segs: BoltSegmentDef[]): THREE.BufferGeometry {
  const count = segs.length;
  const positions = new Float32Array(count * 12 * 3);
  const indices = new Uint16Array(count * 36);
  let vCursor = 0;
  let iCursor = 0;

  for (let s = 0; s < count; s++) {
    const seg = segs[s];
    const dx = seg.bx - seg.ax;
    const dy = seg.by - seg.ay;
    const dz = seg.bz - seg.az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.02) continue;

    const invLen = 1 / len;
    const tx = dx * invLen;
    const ty = dy * invLen;
    const tz = dz * invLen;

    // Build orthonormal basis (u, v) perpendicular to segment axis t
    let ux: number;
    let uy: number;
    let uz: number;
    if (Math.abs(ty) < 0.95) {
      // cross(t, (0, 1, 0)) = (-tz, 0, tx)
      const ul = Math.hypot(tz, tx) || 1;
      ux = -tz / ul;
      uy = 0;
      uz = tx / ul;
    } else {
      // cross(t, (1, 0, 0)) = (0, tz, -ty)
      const ul = Math.hypot(tz, ty) || 1;
      ux = 0;
      uy = tz / ul;
      uz = -ty / ul;
    }
    // v = cross(t, u)
    const vx = ty * uz - tz * uy;
    const vy = tz * ux - tx * uz;
    const vz = tx * uy - ty * ux;

    const vBase = vCursor;
    const r = seg.radius;
    for (let k = 0; k < 6; k++) {
      const c = CYL6_COS[k] * r;
      const sn = CYL6_SIN[k] * r;
      const ox = ux * c + vx * sn;
      const oy = uy * c + vy * sn;
      const oz = uz * c + vz * sn;

      const bOff = (vBase + k) * 3;
      positions[bOff] = seg.ax + ox;
      positions[bOff + 1] = seg.ay + oy;
      positions[bOff + 2] = seg.az + oz;

      const tOff = (vBase + 6 + k) * 3;
      positions[tOff] = seg.bx + ox;
      positions[tOff + 1] = seg.by + oy;
      positions[tOff + 2] = seg.bz + oz;
    }
    vCursor += 12;

    for (let k = 0; k < 6; k++) {
      const kNext = (k + 1) % 6;
      const a = vBase + k;
      const b = vBase + kNext;
      const c = vBase + 6 + k;
      const d = vBase + 6 + kNext;
      indices[iCursor++] = a;
      indices[iCursor++] = b;
      indices[iCursor++] = d;
      indices[iCursor++] = a;
      indices[iCursor++] = d;
      indices[iCursor++] = c;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions.subarray(0, vCursor * 3), 3));
  geo.setIndex(new THREE.BufferAttribute(indices.subarray(0, iCursor), 1));
  return geo;
}

function buildMergedOctaNodesGeometry(
  nodes: { x: number; y: number; z: number; r: number }[]
): THREE.BufferGeometry {
  const count = nodes.length;
  const positions = new Float32Array(count * 6 * 3);
  const indices = new Uint16Array(count * 24);
  let iCursor = 0;

  for (let n = 0; n < count; n++) {
    const nd = nodes[n];
    const vBase = n * 6;
    for (let k = 0; k < 6; k++) {
      const pOff = (vBase + k) * 3;
      positions[pOff] = nd.x + OCTA_VERTS[k * 3] * nd.r;
      positions[pOff + 1] = nd.y + OCTA_VERTS[k * 3 + 1] * nd.r;
      positions[pOff + 2] = nd.z + OCTA_VERTS[k * 3 + 2] * nd.r;
    }
    for (let k = 0; k < 24; k++) {
      indices[iCursor++] = vBase + OCTA_INDICES[k];
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}

/**
 * Batched luminous 3D volumetric lightning bolt (1 merged core mesh + 1 merged aura mesh + 1 merged node mesh!).
 * Slashes 12-jump chain lightning from 40-60 DrawCalls down to 2-3 DrawCalls with zero visual compromise!
 */
export function buildVolumetricLightningBolt(
  points: THREE.Vector3[],
  colorHex: number,
  coreRadius = 0.095,
  auraRadius = 0.27,
  addForks = true
): VolumetricBeamHandle {
  const group = new THREE.Group();

  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const auraMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const nodeMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const coreSegs: BoltSegmentDef[] = [];
  const auraSegs: BoltSegmentDef[] = [];
  const jointNodes: { x: number; y: number; z: number; r: number }[] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    auraSegs.push({ ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, radius: auraRadius });
    coreSegs.push({ ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, radius: coreRadius });

    // Subtle branching electric fork off alternate joints
    if (addForks && i > 0 && i % 2 === 1 && points.length >= 3) {
      const fx = a.x + (Math.random() - 0.5) * 2.6;
      const fy = Math.max(0.25, a.y + (Math.random() - 0.4) * 1.8);
      const fz = a.z + (Math.random() - 0.5) * 2.6;
      auraSegs.push({ ax: a.x, ay: a.y, az: a.z, bx: fx, by: fy, bz: fz, radius: auraRadius * 0.55 });
      coreSegs.push({ ax: a.x, ay: a.y, az: a.z, bx: fx, by: fy, bz: fz, radius: coreRadius * 0.55 });
    }

    if (i > 0) {
      jointNodes.push({ x: a.x, y: a.y, z: a.z, r: auraRadius * 1.15 });
    }
  }

  if (points.length >= 2) {
    const last = points[points.length - 1];
    jointNodes.push({ x: last.x, y: last.y, z: last.z, r: auraRadius * 1.45 });
  }

  if (auraSegs.length > 0) {
    const auraMesh = new THREE.Mesh(buildMergedCylindersGeometry(auraSegs), auraMat);
    group.add(auraMesh);
  }
  if (coreSegs.length > 0) {
    const coreMesh = new THREE.Mesh(buildMergedCylindersGeometry(coreSegs), coreMat);
    group.add(coreMesh);
  }
  if (jointNodes.length > 0) {
    const nodeMesh = new THREE.Mesh(buildMergedOctaNodesGeometry(jointNodes), nodeMat);
    group.add(nodeMesh);
  }

  group.renderOrder = 16;
  return { group, coreMat, auraMat, nodeMat };
}

/**
 * Dramatic Heavenly Sky Lightning strike from y=22 down to impact point (x, z) with side forks!
 */
export function buildSkyLightningBolt(x: number, z: number, colorHex = 0xe879f9): VolumetricBeamHandle {
  const pts: THREE.Vector3[] = [
    new THREE.Vector3(x + (Math.random() - 0.5) * 2.2, 22, z + (Math.random() - 0.5) * 1.4),
    new THREE.Vector3(x + (Math.random() - 0.5) * 1.4, 14.5, z + (Math.random() - 0.5) * 1.2),
    new THREE.Vector3(x + (Math.random() - 0.5) * 1.0, 7.6, z + (Math.random() - 0.5) * 1.0),
    new THREE.Vector3(x + (Math.random() - 0.5) * 0.45, 2.8, z + (Math.random() - 0.5) * 0.45),
    new THREE.Vector3(x, 0.25, z),
  ];
  const handle = buildVolumetricLightningBolt(pts, colorHex, 0.18, 0.54, true);

  // Add bright vertical ground impact rune flash
  const flash = new THREE.Mesh(
    getUnitPlane(),
    new THREE.MeshBasicMaterial({
      map: getCachedRuneCircleTexture(hexToCss(colorHex)),
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  flash.rotation.x = -Math.PI / 2;
  flash.position.set(x, 0.14, z);
  flash.scale.set(4.2, 4.2, 1);
  handle.group.add(flash);
  return handle;
}

export function updateVolumetricLightningBolt(handle: VolumetricBeamHandle, progress: number): void {
  const flicker = 0.72 + Math.sin(progress * 44) * 0.28;
  const fade = Math.max(0, 1 - progress * progress);
  handle.coreMat.opacity = 0.98 * fade * flicker;
  handle.auraMat.opacity = 0.62 * fade;
  handle.nodeMat.opacity = 0.85 * fade;
}

export interface TowerLaserVisual {
  group: THREE.Group;
  coreMat: THREE.MeshBasicMaterial;
  auraMat: THREE.MeshBasicMaterial;
  curtainMat: THREE.MeshBasicMaterial;
  groundMat: THREE.MeshBasicMaterial;
}

/**
 * Multi-layer volumetric 3D Laser Barrier Fence between two Spirit Towers:
 * twin white-hot core rails, violet-magenta outer plasma sheaths, vertical energy curtain, and floor glow strip.
 */
export function buildTowerLaserFence(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  colorHex = 0xe879f9
): TowerLaserVisual {
  const dist = Math.max(0.5, Math.hypot(bx - ax, bz - az));
  const group = new THREE.Group();
  group.position.set((ax + bx) / 2, 0, (az + bz) / 2);
  group.rotation.y = -Math.atan2(bz - az, bx - ax);

  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const auraMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const curtainMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const groundMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });

  const cyl = getUnitCyl();
  const plane = getUnitPlane();
  const octa = getUnitOcta();

  for (const railY of [1.05, 1.95]) {
    const auraBeam = new THREE.Mesh(cyl, auraMat);
    auraBeam.rotation.z = Math.PI / 2;
    auraBeam.position.y = railY;
    auraBeam.scale.set(0.24, dist, 0.24);
    group.add(auraBeam);

    const coreBeam = new THREE.Mesh(cyl, coreMat);
    coreBeam.rotation.z = Math.PI / 2;
    coreBeam.position.y = railY;
    coreBeam.scale.set(0.085, dist, 0.085);
    group.add(coreBeam);
  }

  // Translucent vertical plasma curtain between the rails & floor
  const curtain = new THREE.Mesh(plane, curtainMat);
  curtain.position.y = 1.15;
  curtain.scale.set(dist, 1.9, 1);
  group.add(curtain);

  // Glowing floor cutting strip
  const groundStrip = new THREE.Mesh(plane, groundMat);
  groundStrip.rotation.x = -Math.PI / 2;
  groundStrip.position.y = 0.08;
  groundStrip.scale.set(dist, 0.65, 1);
  group.add(groundStrip);

  // Endpoint anchor nodes connecting into each tower
  for (const sign of [-1, 1]) {
    const anchor = new THREE.Mesh(octa, coreMat);
    anchor.position.set(sign * (dist * 0.5), 1.5, 0);
    anchor.scale.setScalar(0.32);
    group.add(anchor);
  }

  group.renderOrder = 15;
  return { group, coreMat, auraMat, curtainMat, groundMat };
}

export function updateTowerLaserFence(visual: TowerLaserVisual, elapsed: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(elapsed * 14);
  const fastFlicker = 0.84 + 0.16 * Math.sin(elapsed * 37);
  visual.coreMat.opacity = (0.82 + pulse * 0.18) * fastFlicker;
  visual.auraMat.opacity = 0.42 + pulse * 0.34;
  visual.curtainMat.opacity = 0.14 + pulse * 0.18;
  visual.groundMat.opacity = 0.3 + pulse * 0.24;
}

// ==================== 6. UPGRADED 3D BAGUA SWORD DOMAIN ====================

export interface SwordDomainUserData {
  baguaPlane: THREE.Mesh;
  outerRunePlane: THREE.Mesh;
  swordsMesh: THREE.Mesh;
  beamsMesh: THREE.Mesh;
  inkUnderlayMat: THREE.ShaderMaterial;
  pillarMat: THREE.ShaderMaterial;
  swordPbrMat: THREE.MeshStandardMaterial;
  fadeMats: THREE.MeshBasicMaterial[];
}

/**
 * UPGRADED 3D BAGUA SWORD DOMAIN (anti-primitive 5 DrawCalls!):
 *  1. Dark ink-gold seal grounding underlay (NormalBlending — zero additive washout!)
 *  2. Crisp rotating Bagua Taiji + counter-rotating Daoist sword-rune halo
 *  3. 8 High-Density Sculpted PBR Damascus Han-Jian Swords (`createHeroHanJianGeometry` + `createSwordPbrMaterial`)
 *  4. 1-DC Crossed Painterly Calligraphy Sword-Qi Pillars (`vfx_ribbon_packed.webp`, ZERO naked CylinderGeometry!)
 */
export function buildSwordDomainMesh(radius: number, primaryHex = 0xfde047): THREE.Group {
  const group = new THREE.Group();
  const colorCss = hexToCss(primaryHex);
  const plane = getUnitPlane();
  const fadeMats: THREE.MeshBasicMaterial[] = [];

  // 1. Dark ink-slate seal grounding underlay (NormalBlending)
  const inkUnderlayMat = createInkSmokeUnderlayShaderMaterial(0x0b1620, primaryHex, 'radial');
  inkUnderlayMat.uniforms.uOpacity.value = 0.56;
  const inkUnderlay = new THREE.Mesh(plane, inkUnderlayMat);
  inkUnderlay.rotation.x = -Math.PI / 2;
  inkUnderlay.position.y = 0.055;
  inkUnderlay.scale.set(radius * 2.28, radius * 2.28, 1);
  inkUnderlay.renderOrder = 8;
  group.add(inkUnderlay);

  // 2. Crisp rotating Bagua Taiji + 8 Trigrams floor decal
  const baguaMat = new THREE.MeshBasicMaterial({
    map: getCachedBaguaTexture(colorCss),
    color: primaryHex,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const baguaPlane = new THREE.Mesh(plane, baguaMat);
  baguaPlane.rotation.x = -Math.PI / 2;
  baguaPlane.position.y = 0.1;
  baguaPlane.scale.set(radius * 2.08, radius * 2.08, 1);
  group.add(baguaPlane);
  fadeMats.push(baguaMat);

  // 3. Counter-rotating outer Daoist rune halo ring
  const outerRuneMat = new THREE.MeshBasicMaterial({
    map: getCachedRuneCircleTexture(colorCss),
    color: 0xffffff,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const outerRunePlane = new THREE.Mesh(plane, outerRuneMat);
  outerRunePlane.rotation.x = -Math.PI / 2;
  outerRunePlane.position.y = 0.12;
  outerRunePlane.scale.set(radius * 2.26, radius * 2.26, 1);
  group.add(outerRunePlane);
  fadeMats.push(outerRuneMat);

  // 4. Batched 8 High-Density Sculpted Damascus Han-Jian Swords (1 DC PBR!)
  const swordGeo = createHeroHanJianGeometry();
  const swordPbrMat = createSwordPbrMaterial({
    tintHex: 0xffffff,
    emissiveHex: primaryHex,
    emissiveIntensity: 1.15,
    repeatX: 1,
    repeatY: 1.35,
  });

  // 5. Batched 8 Crossed Calligraphy Brush Sword-Qi Pillars (1 DC, ZERO naked CylinderGeometry!)
  const pillarMat = createPainterlyErosionRibbonMaterial(
    {
      darkHex: 0x0c141d,
      mineralHex: primaryHex,
      hotHex: 0xfff8dc,
      accentHex: primaryHex,
    },
    {
      additive: true,
      scrollSpeed: 1.9,
      opacity: 0.78,
      noiseScale: 1.6,
      coreBoost: 1.35,
    }
  );
  // Rotate unit plane so UV.x (0=tail -> 1=tip) flows smoothly upward from ground to heaven!
  const vRibbonPlane = new THREE.PlaneGeometry(1, 1);
  vRibbonPlane.rotateZ(Math.PI / 2);

  const swordParts: MergeGeoPart[] = [];
  const pillarParts: MergeGeoPart[] = [];

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const px = Math.cos(ang) * radius * 0.87;
    const pz = Math.sin(ang) * radius * 0.87;

    swordParts.push({
      geo: swordGeo,
      matrix: makePartMatrix(px, 2.25, pz, 0, -ang, -Math.PI / 2, 1.18, 1.18, 1.18, 'YXZ'),
    });
    // Crossed double calligraphy qi ribbons per sword (crisp from every camera angle!)
    pillarParts.push({
      geo: vRibbonPlane,
      matrix: makePartMatrix(px, 2.75, pz, 0, ang, 0, 1.35, 5.5, 1.0),
    });
    pillarParts.push({
      geo: vRibbonPlane,
      matrix: makePartMatrix(px, 2.75, pz, 0, ang + Math.PI * 0.5, 0, 1.35, 5.5, 1.0),
    });
  }

  const swordsMesh = new THREE.Mesh(mergeVfxParts(swordParts, false), swordPbrMat);
  const beamsMesh = new THREE.Mesh(mergeVfxParts(pillarParts, false), pillarMat);
  vRibbonPlane.dispose();
  beamsMesh.renderOrder = 16;
  group.add(swordsMesh, beamsMesh);

  group.userData.vfx = {
    baguaPlane,
    outerRunePlane,
    swordsMesh,
    beamsMesh,
    inkUnderlayMat,
    pillarMat,
    swordPbrMat,
    fadeMats,
  } satisfies SwordDomainUserData;

  return group;
}

export function updateSwordDomainMesh(group: THREE.Group, life: number, maxLife: number, dt: number): void {
  const data = group.userData.vfx as SwordDomainUserData | undefined;
  if (!data) return;

  // Snappy opening expansion + graceful fade near expiry
  const openT = Math.min(1, life / 0.22);
  const openScale = 0.35 + 0.65 * (1 - (1 - openT) * (1 - openT));
  group.scale.setScalar(openScale);

  group.rotation.y += dt * 0.55;
  data.baguaPlane.rotation.z += dt * 0.85;
  data.outerRunePlane.rotation.z -= dt * 1.15;

  data.swordsMesh.position.y = Math.sin(life * 4.5) * 0.24;
  data.pillarMat.uniforms.uTime.value = life;
  data.inkUnderlayMat.uniforms.uTime.value = life;
  const beamPulse = 0.94 + Math.sin(life * 6.5) * 0.12;
  data.beamsMesh.scale.set(1, beamPulse, 1);

  const remain = Math.max(0, maxLife - life);
  if (remain < 0.45) {
    const f = remain / 0.45;
    data.inkUnderlayMat.uniforms.uOpacity.value = 0.56 * f;
    data.inkUnderlayMat.uniforms.uDissolve.value = 1 - f;
    data.pillarMat.uniforms.uOpacity.value = 0.78 * f;
    data.pillarMat.uniforms.uDissolve.value = 1 - f;
    data.fadeMats[0].opacity = 0.62 * f;
    data.fadeMats[1].opacity = 0.48 * f;
    data.swordsMesh.scale.setScalar(Math.max(0.05, f));
  }
}

// ==================== 7. BATCHED 12-SEGMENT FRESNEL WATER-CRYSTAL ICE DRAGON & FROST RIVER ====================

export interface IceDragonUserData {
  waterShader: THREE.ShaderMaterial;
  headFinsMesh: THREE.Mesh;
}

/**
 * Batched 12-segment Fresnel Water-Crystal Ice Dragon:
 * Head merged into 3 DrawCalls + 11 interlocking body-and-fin segments = 14 DrawCalls total (down from 42!).
 */
export function buildIceDragonMesh(
  primaryHex: number,
  secondaryHex: number
): { group: THREE.Group; segments: THREE.Object3D[] } {
  const group = new THREE.Group();
  const segments: THREE.Object3D[] = [];

  const waterShader = createWaterCrystalShaderMaterial(primaryHex, secondaryHex);
  const finMat = new THREE.MeshBasicMaterial({
    color: 0xbaf4ff,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const hornEyeMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
  });

  // Segment 0: Ornate Sculpted Eastern Water-Crystal Dragon Head (batched into 3 DrawCalls!)
  const headGroup = new THREE.Group();
  const headWaterParts: MergeGeoPart[] = [
    {
      geo: new THREE.ConeGeometry(0.84, 2.55, 6),
      matrix: makePartMatrix(0.35, 0.1, 0, 0, 0, -Math.PI / 2, 1.0, 1.0, 0.9),
    },
    {
      geo: new THREE.ConeGeometry(0.54, 1.85, 5),
      matrix: makePartMatrix(0.24, -0.34, 0, 0, 0, -Math.PI / 2 - 0.18),
    },
    {
      geo: new THREE.OctahedronGeometry(0.76, 1),
      matrix: makePartMatrix(-0.28, 0.24, 0, 0, 0, 0, 1.18, 0.82, 1.28),
    },
  ];
  const headBodyMesh = new THREE.Mesh(mergeVfxParts(headWaterParts, false), waterShader);
  headGroup.add(headBodyMesh);

  const headFinParts: MergeGeoPart[] = [
    {
      geo: getUnitOcta(),
      matrix: makePartMatrix(0.42, -0.1, 0, 0, 0, 0, 0.5, 0.34, 0.45),
    },
    {
      geo: new THREE.ConeGeometry(0.24, 1.28, 4),
      matrix: makePartMatrix(-0.58, 0.84, 0, 0, 0, 0.7),
    },
  ];
  const headHornEyeParts: MergeGeoPart[] = [];

  for (const side of [-1, 1]) {
    headHornEyeParts.push({
      geo: new THREE.ConeGeometry(0.16, 1.72, 5),
      matrix: makePartMatrix(-0.62, 0.88, side * 0.42, side * 0.3, 0, 0.82),
      colorHex: 0xdff9ff,
    });
    headHornEyeParts.push({
      geo: getUnitOcta(),
      matrix: makePartMatrix(0.18, 0.32, side * 0.56, 0, 0, 0, 0.28, 0.16, 0.16),
      colorHex: 0xffe066,
    });
    headFinParts.push({
      geo: new THREE.ConeGeometry(0.095, 0.84, 4),
      matrix: makePartMatrix(-0.92, 1.18, side * 0.62, side * 0.44, 0, 0.28),
    });
    headFinParts.push({
      geo: new THREE.ConeGeometry(0.16, 1.25, 4),
      matrix: makePartMatrix(-0.45, 0.08, side * 0.78, side * 0.72, 0, 1.12),
    });
    headFinParts.push({
      geo: new THREE.PlaneGeometry(2.15, 0.2),
      matrix: makePartMatrix(-0.55, -0.14, side * 1.12, 0, side * 0.38, -0.18),
    });
  }

  const headFinsMesh = new THREE.Mesh(mergeVfxParts(headFinParts, false), finMat);
  const headHornsEyesMesh = new THREE.Mesh(mergeVfxParts(headHornEyeParts, true), hornEyeMat);
  headGroup.add(headFinsMesh, headHornsEyesMesh);

  headGroup.position.set(0, 1.22, 0);
  group.add(headGroup);
  segments.push(headGroup);

  // Segments 1..11: 11 interlocking water-crystal segments (body + dorsal spine + wings/tail merged into 1 Mesh/seg!)
  const totalBodySegs = 11;
  for (let s = 1; s <= totalBodySegs; s++) {
    const frac = s / totalBodySegs;
    const r = 0.86 * (1 - frac * 0.66) + 0.14;
    const segParts: MergeGeoPart[] = [
      {
        geo: new THREE.OctahedronGeometry(r, 1),
        matrix: makePartMatrix(0, 0, 0, 0, 0, 0, 1.52, 0.88, 0.96),
      },
      {
        geo: new THREE.ConeGeometry(r * 0.3, r * 1.72, 4),
        matrix: makePartMatrix(-0.1, r * 0.92, 0, 0, 0, 0.64),
      },
    ];

    if (s === 2 || s === 5) {
      const wingScale = s === 2 ? 1.35 : 1.0;
      for (const side of [-1, 1]) {
        segParts.push({
          geo: new THREE.ConeGeometry(r * 0.32 * wingScale, r * 2.1 * wingScale, 4),
          matrix: makePartMatrix(-0.18, 0.08, side * r * 1.15, side * 1.24, 0, 0.72, 0.55, 1.0, 1.15),
        });
      }
    }

    if (s === totalBodySegs) {
      for (const side of [-1, 1]) {
        segParts.push({
          geo: new THREE.ConeGeometry(0.32, 1.85, 4),
          matrix: makePartMatrix(-0.85, 0.08, side * 0.32, 0, side * 0.32, Math.PI / 2, 0.3, 1.0, 1.35),
        });
      }
    }

    const segMesh = new THREE.Mesh(mergeVfxParts(segParts, false), waterShader);
    segMesh.position.set(-s * 0.68, 1.18, 0);
    group.add(segMesh);
    segments.push(segMesh);
  }

  group.userData.vfx = { waterShader, headFinsMesh } satisfies IceDragonUserData;
  return { group, segments };
}

export function updateIceDragonMesh(group: THREE.Group, life: number): void {
  const data = group.userData.vfx as IceDragonUserData | undefined;
  if (!data) return;
  data.waterShader.uniforms.uTime.value = life;
  data.headFinsMesh.rotation.y = Math.sin(life * 11) * 0.08;
}

export interface FrostPatchUserData {
  frostShader: THREE.ShaderMaterial;
  spikesMesh: THREE.Mesh;
  spikeShader: THREE.ShaderMaterial;
}

/**
 * Batched Organic Glacial Frost River tile: 1 translucent glacier plane + 1 merged ice-spike mesh (2 DrawCalls!).
 */
export function buildFrostPatchMesh(radius: number): THREE.Group {
  const group = new THREE.Group();

  const frostShader = createFrostGroundShaderMaterial(getCachedFrostIceTexture());
  const frostPlane = new THREE.Mesh(getUnitPlane(), frostShader);
  frostPlane.rotation.x = -Math.PI / 2;
  frostPlane.rotation.z = (Math.random() - 0.5) * 0.42;
  frostPlane.position.y = 0.06 + Math.random() * 0.02;
  frostPlane.scale.set(radius * 2.15 * 1.35, radius * 2.15 * 0.9, 1);
  group.add(frostPlane);

  // Merge 4-5 angled translucent crystal ice spikes into a SINGLE BufferGeometry!
  const spikeShader = createWaterCrystalShaderMaterial(0x7ef9ff, 0x0284c7);
  spikeShader.uniforms.uOpacity.value = 0.72;
  const spikeParts: MergeGeoPart[] = [];
  const spikeCount = 4 + (Math.random() > 0.45 ? 1 : 0);
  for (let i = 0; i < spikeCount; i++) {
    const ang = (i / spikeCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.7;
    const dist = radius * (0.28 + Math.random() * 0.56);
    const h = 0.48 + Math.random() * 0.52;
    const w = 0.14 + Math.random() * 0.09;
    spikeParts.push({
      geo: new THREE.ConeGeometry(w, h, 4),
      matrix: makePartMatrix(
        Math.cos(ang) * dist,
        h * 0.36,
        Math.sin(ang) * dist,
        Math.sin(ang) * (0.24 + Math.random() * 0.22),
        0,
        -Math.cos(ang) * (0.24 + Math.random() * 0.22)
      ),
    });
  }
  const spikesMesh = new THREE.Mesh(mergeVfxParts(spikeParts, false), spikeShader);
  group.add(spikesMesh);

  group.userData.vfx = {
    frostShader,
    spikesMesh,
    spikeShader,
  } satisfies FrostPatchUserData;

  return group;
}

export function updateFrostPatchMesh(group: THREE.Group, remainRatio: number, elapsed: number): void {
  const data = group.userData.vfx as FrostPatchUserData | undefined;
  if (!data) return;
  data.frostShader.uniforms.uTime.value = elapsed;
  data.frostShader.uniforms.uLifeRemain.value = remainRatio;
  data.spikeShader.uniforms.uTime.value = elapsed;
  data.spikeShader.uniforms.uOpacity.value = 0.72 * Math.min(1, remainRatio * 2.2);
  const shrink = remainRatio < 0.3 ? Math.max(0.05, remainRatio / 0.3) : 1.0;
  data.spikesMesh.scale.set(1, shrink, 1);
}

// ==================== 8. BATCHED 3D FIRE TORNADO ====================

export interface FlameVortexUserData {
  outerFunnel: THREE.Mesh;
  innerFunnel: THREE.Mesh;
  outerShader: THREE.ShaderMaterial;
  innerShader: THREE.ShaderMaterial;
  inkUnderlayMesh?: THREE.Mesh;
  inkUnderlayMat?: THREE.ShaderMaterial;
  inkShroudMesh?: THREE.Mesh;
  inkShroudMat?: THREE.ShaderMaterial;
  ringsMesh: THREE.Mesh;
  floorRune: THREE.Mesh;
}

function createHelicalFunnelGeometry(
  topRadius: number,
  bottomRadius: number,
  height: number,
  radialSegs: number,
  heightSegs: number,
  twistRad: number
): THREE.CylinderGeometry {
  const geo = new THREE.CylinderGeometry(topRadius, bottomRadius, height, radialSegs, heightSegs, true);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const normY = (y + height * 0.5) / height; // 0 at bottom -> 1 at top
    const angle = normY * twistRad;
    const bulge = 1 + Math.sin(normY * Math.PI) * 0.16;
    const rx = (x * Math.cos(angle) - z * Math.sin(angle)) * bulge;
    const rz = (x * Math.sin(angle) + z * Math.cos(angle)) * bulge;
    pos.setXYZ(i, rx, y, rz);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Batched Helical Fire Tornado: floor rune + 2 FBM flame funnels + 1 merged 6-ring ember mesh (4 DrawCalls total!).
 */
export function buildFlameVortexMesh(radius: number, primaryHex: number, secondaryHex: number): THREE.Group {
  const group = new THREE.Group();

  // 0. Dark Sumi-e Ink Underlay on floor (NormalBlending ink vortex anchor so cinnabar fire pops!)
  const inkUnderlayMat = createInkSmokeUnderlayShaderMaterial(0x0b0505, primaryHex, 'radial');
  inkUnderlayMat.uniforms.uOpacity.value = 0.86;
  inkUnderlayMat.uniforms.uScrollSpeed.value = 1.15;
  const inkUnderlayMesh = new THREE.Mesh(getUnitPlane(), inkUnderlayMat);
  inkUnderlayMesh.rotation.x = -Math.PI / 2;
  inkUnderlayMesh.position.y = 0.06;
  inkUnderlayMesh.scale.set(radius * 2.38, radius * 2.38, 1);
  inkUnderlayMesh.renderOrder = 11;
  group.add(inkUnderlayMesh);

  // 1. Glowing scorched rune ring on floor
  const floorRune = new THREE.Mesh(
    getUnitPlane(),
    new THREE.MeshBasicMaterial({
      map: getCachedRuneCircleTexture(hexToCss(primaryHex)),
      color: 0xffffff,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  floorRune.rotation.x = -Math.PI / 2;
  floorRune.position.y = 0.09;
  floorRune.scale.set(radius * 2.15, radius * 2.15, 1);
  group.add(floorRune);

  // 1b. Calligraphy Black-Ink Outer Swirl Shroud (NormalBlending wrapping the cinnabar-gold flame core!)
  const inkShroudMat = createPainterlyErosionRibbonMaterial(
    {
      darkHex: 0x070404,
      mineralHex: primaryHex,
      hotHex: secondaryHex,
      accentHex: secondaryHex,
    },
    {
      additive: false,
      scrollSpeed: 1.85,
      opacity: 0.88,
      noiseScale: 1.65,
      coreBoost: 1.12,
    }
  );
  const inkShroudMesh = new THREE.Mesh(
    createHelicalFunnelGeometry(radius * 0.88, radius * 0.24, 6.4, 16, 8, -3.1),
    inkShroudMat
  );
  inkShroudMesh.position.y = 3.15;
  inkShroudMesh.renderOrder = 14;
  group.add(inkShroudMesh);

  // 2. Helical outer fiery energy cone powered by scrolling 2D FBM GLSL flame shader
  const outerShader = createFlameVortexShaderMaterial(primaryHex, secondaryHex);
  const outerFunnel = new THREE.Mesh(
    createHelicalFunnelGeometry(radius * 0.72, radius * 0.18, 6.2, 16, 8, 2.8),
    outerShader
  );
  outerFunnel.position.y = 3.1;
  outerFunnel.renderOrder = 16;
  group.add(outerFunnel);

  // 3. Blazing inner plasma flame core shader (counter-twisting for rich fiery depth)
  const innerShader = createFlameVortexShaderMaterial(secondaryHex, 0xfff3b0);
  innerShader.uniforms.uOpacity.value = 0.72;
  const innerFunnel = new THREE.Mesh(
    createHelicalFunnelGeometry(radius * 0.38, radius * 0.09, 5.7, 12, 6, -3.4),
    innerShader
  );
  innerFunnel.position.y = 2.85;
  innerFunnel.renderOrder = 17;
  group.add(innerFunnel);

  // 4. Six stacked swirling ember rings merged into ONE vertex-colored BufferGeometry!
  const ringColors = [primaryHex, secondaryHex, 0xffb703, 0xd9381e, 0xffe066, primaryHex];
  const ringParts: MergeGeoPart[] = [];
  for (let i = 0; i < 6; i++) {
    const frac = i / 5;
    const ringRadius = 0.72 + frac * (radius * 0.66);
    const tube = 0.14 - frac * 0.03;
    ringParts.push({
      geo: new THREE.TorusGeometry(ringRadius, tube, 6, 18),
      matrix: makePartMatrix(0, 0.55 + i * 0.96, 0, Math.PI / 2 + (i % 2 === 0 ? 0.16 : -0.16), i * 0.6, 0),
      colorHex: ringColors[i],
    });
  }
  const ringsMesh = new THREE.Mesh(
    mergeVfxParts(ringParts, true),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  ringsMesh.renderOrder = 18;
  group.add(ringsMesh);

  group.userData.vfx = {
    outerFunnel,
    innerFunnel,
    outerShader,
    innerShader,
    inkUnderlayMesh,
    inkUnderlayMat,
    inkShroudMesh,
    inkShroudMat,
    ringsMesh,
    floorRune,
  } satisfies FlameVortexUserData;

  return group;
}

export function updateFlameVortexMesh(group: THREE.Group, life: number, dt: number): void {
  const data = group.userData.vfx as FlameVortexUserData | undefined;
  if (!data) return;
  data.outerShader.uniforms.uTime.value = life;
  data.innerShader.uniforms.uTime.value = life * 1.35 + 3.1;
  data.outerFunnel.rotation.y += dt * 4.2;
  data.innerFunnel.rotation.y -= dt * 7.2;
  data.floorRune.rotation.z -= dt * 3.8;
  if (data.inkUnderlayMat && data.inkUnderlayMesh) {
    data.inkUnderlayMat.uniforms.uTime.value = life;
    data.inkUnderlayMesh.rotation.z += dt * 2.2;
  }
  if (data.inkShroudMat && data.inkShroudMesh) {
    data.inkShroudMat.uniforms.uTime.value = life;
    data.inkShroudMesh.rotation.y -= dt * 3.4;
  }
  data.ringsMesh.rotation.y += dt * 8.4;
  data.ringsMesh.position.x = Math.cos(life * 9) * 0.16;
  data.ringsMesh.position.z = Math.sin(life * 9) * 0.16;
}

// ==================== 9. UPGRADED 3D BLACK HOLE ====================

export interface BlackHoleUserData {
  accretionDisc: THREE.Mesh;
  groundRune: THREE.Mesh;
  photonRing: THREE.Mesh;
  outerRing: THREE.Mesh;
  rimHalo: THREE.Mesh;
  empoweredTintApplied: boolean;
}

/**
 * Pitch-black event horizon orb with bright violet rim-glow halo,
 * angled swirling accretion disc using createRuneCircleTexture, and gravitational floor rune!
 */
export function buildBlackHoleMesh(radius: number, primaryHex: number, secondaryHex: number): THREE.Group {
  const group = new THREE.Group();
  const coreY = 1.85;

  // 1. Pitch-black event horizon orb
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.38, 2),
    new THREE.MeshBasicMaterial({ color: 0x03020a })
  );
  core.position.y = coreY;
  group.add(core);

  // 2. Bright violet rim-glow halo (BackSide shell wraps cleanly around the black orb from every angle)
  const rimHalo = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.62, 2),
    new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
    })
  );
  rimHalo.position.y = coreY;
  group.add(rimHalo);

  // Outer gravitational lensing aura shell
  const lensShell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.05, 1),
    new THREE.MeshBasicMaterial({
      color: primaryHex,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
    })
  );
  lensShell.position.y = coreY;
  group.add(lensShell);

  // 3. Equatorial photon ring hugging the event horizon
  const photonRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.66, 0.12, 8, 28),
    new THREE.MeshBasicMaterial({
      color: 0xf3e8ff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  photonRing.position.y = coreY;
  photonRing.rotation.set(Math.PI / 2 - 0.28, 0, 0.16);
  group.add(photonRing);

  // 4. Angled swirling accretion disc using createRuneCircleTexture
  const accretionDisc = new THREE.Mesh(
    getUnitPlane(),
    new THREE.MeshBasicMaterial({
      map: getCachedRuneCircleTexture('#a855f7'),
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  accretionDisc.position.y = coreY;
  accretionDisc.rotation.set(-Math.PI / 2 + 0.34, 0, 0.18);
  accretionDisc.scale.set(radius * 2.18, radius * 2.18, 1);
  group.add(accretionDisc);

  // Outer tilted plasma vortex torus
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.72, 0.15, 6, 26),
    new THREE.MeshBasicMaterial({
      color: secondaryHex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  outerRing.position.y = coreY;
  outerRing.rotation.set(Math.PI / 2 + 0.32, 0, -0.22);
  group.add(outerRing);

  // 5. Gravitational pull rune decal on the stone floor
  const groundRune = new THREE.Mesh(
    getUnitPlane(),
    new THREE.MeshBasicMaterial({
      map: getCachedRuneCircleTexture('#818cf8'),
      color: 0xffffff,
      transparent: true,
      opacity: 0.64,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  groundRune.rotation.x = -Math.PI / 2;
  groundRune.position.y = 0.08;
  groundRune.scale.set(radius * 2.15, radius * 2.15, 1);
  group.add(groundRune);

  group.userData.vfx = {
    accretionDisc,
    groundRune,
    photonRing,
    outerRing,
    rimHalo,
    empoweredTintApplied: false,
  } satisfies BlackHoleUserData;

  return group;
}

export function updateBlackHoleMesh(group: THREE.Group, life: number, dt: number, empowered: boolean): void {
  const data = group.userData.vfx as BlackHoleUserData | undefined;
  if (!data) return;

  data.accretionDisc.rotation.z += dt * 5.2;
  data.groundRune.rotation.z -= dt * 2.2;
  data.photonRing.rotation.z -= dt * 6.5;
  data.outerRing.rotation.z += dt * 4.2;

  const pulse = 1 + Math.sin(life * 10) * 0.08;
  data.rimHalo.scale.setScalar(pulse);

  if (empowered && !data.empoweredTintApplied) {
    data.empoweredTintApplied = true;
    (data.rimHalo.material as THREE.MeshBasicMaterial).color.setHex(0xff5a26);
    (data.outerRing.material as THREE.MeshBasicMaterial).color.setHex(0xffb703);
    (data.accretionDisc.material as THREE.MeshBasicMaterial).color.setHex(0xff7833);
  }
}

// ==================== 10. UPGRADED METEOR / FIVE-FINGER SLAM & IMPACT DECAL ====================

export interface MeteorUserData {
  meteorBody: THREE.Group;
  skyBeamOuter: THREE.Mesh;
  skyBeamCore: THREE.Mesh;
  warningRune: THREE.Mesh;
  warningPulse: THREE.Mesh;
}

/**
 * Anchored at ground (x, 0, z):
 * vertical golden sky-beam warning + pulsing rune target + blazing diagonal meteor rock with flame wake!
 */
export function buildMeteorEffectMesh(radius: number, primaryHex: number, secondaryHex: number): THREE.Group {
  const group = new THREE.Group();
  const plane = getUnitPlane();
  const cyl = getUnitCyl();

  // 1. Ground target warning rune circle
  const warningRune = new THREE.Mesh(
    plane,
    new THREE.MeshBasicMaterial({
      map: getCachedRuneCircleTexture(hexToCss(primaryHex)),
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  warningRune.rotation.x = -Math.PI / 2;
  warningRune.position.y = 0.09;
  warningRune.scale.set(radius * 2.05, radius * 2.05, 1);
  group.add(warningRune);

  // Expanding inner fill disc showing exact impact countdown
  const warningPulse = new THREE.Mesh(
    getUnitCircle(),
    new THREE.MeshBasicMaterial({
      color: primaryHex,
      transparent: true,
      opacity: 0.25,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  warningPulse.rotation.x = -Math.PI / 2;
  warningPulse.position.y = 0.07;
  warningPulse.scale.setScalar(0.1);
  group.add(warningPulse);

  // 2. Vertical golden sky-beam warning column
  const skyBeamOuter = new THREE.Mesh(
    cyl,
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  skyBeamOuter.position.y = 11.5;
  skyBeamOuter.scale.set(radius * 0.42, 23, radius * 0.42);
  group.add(skyBeamOuter);

  const skyBeamCore = new THREE.Mesh(
    cyl,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  skyBeamCore.position.y = 11.5;
  skyBeamCore.scale.set(0.16, 23, 0.16);
  group.add(skyBeamCore);

  // 3. Blazing descending meteor rock + flame cone wake
  const meteorBody = new THREE.Group();
  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(1.55, 0),
    new THREE.MeshStandardMaterial({
      color: primaryHex,
      emissive: secondaryHex,
      emissiveIntensity: 1.05,
      flatShading: true,
      roughness: 0.45,
    })
  );
  meteorBody.add(rock);

  const magmaHalo = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.92, 0),
    new THREE.MeshBasicMaterial({
      color: 0xffb703,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  meteorBody.add(magmaHalo);

  const flameWake = new THREE.Mesh(
    new THREE.ConeGeometry(1.65, 5.4, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: secondaryHex,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  flameWake.position.set(-0.7, 2.7, 0);
  flameWake.rotation.z = 0.24;
  meteorBody.add(flameWake);

  meteorBody.position.set(-4.5, 19.5, 0);
  group.add(meteorBody);

  group.userData.vfx = {
    meteorBody,
    skyBeamOuter,
    skyBeamCore,
    warningRune,
    warningPulse,
  } satisfies MeteorUserData;

  return group;
}

export function updateMeteorEffectMesh(
  group: THREE.Group,
  radius: number,
  prog: number,
  dt: number
): { worldOffsetX: number; worldOffsetY: number } {
  const data = group.userData.vfx as MeteorUserData | undefined;
  const offX = -(1 - prog) * 4.5;
  const offY = 0.95 + (1 - prog) * 18.5;

  if (data) {
    data.meteorBody.position.set(offX, offY, 0);
    data.meteorBody.children[0].rotation.x += dt * 7;
    data.meteorBody.children[0].rotation.y += dt * 5;
    data.warningRune.rotation.z += dt * (2.5 + prog * 5);
    data.warningPulse.scale.setScalar(Math.max(0.08, prog * radius));

    // Sky beam tightens and intensifies as meteor approaches impact
    const beamRadius = radius * (0.48 - prog * 0.28);
    data.skyBeamOuter.scale.set(beamRadius, 23, beamRadius);
    (data.skyBeamOuter.material as THREE.MeshBasicMaterial).opacity = 0.22 + prog * 0.42;
    (data.skyBeamCore.material as THREE.MeshBasicMaterial).opacity = 0.55 + prog * 0.4;
  }

  return { worldOffsetX: offX, worldOffsetY: offY };
}

export interface ImpactDecalUserData {
  mats: THREE.MeshBasicMaterial[];
  baseOpacities: number[];
  scorchMat?: THREE.ShaderMaterial;
}

/**
 * Sumi-e Ink Splatter + Dunhuang Mineral Scorch Crater Decal left on the dark flagstones after impacts!
 */
export function buildImpactDecalMesh(radius: number, colorHex: number): THREE.Group {
  const group = new THREE.Group();
  const mats: THREE.MeshBasicMaterial[] = [];
  const baseOpacities: number[] = [];

  // 1. Hand-painted Sumi-e Scorch & Cracked Mineral Seal (NormalBlending dark ink crater + mineral fissures!)
  const scorchMat = createGroundScorchGlyphShaderMaterial(
    {
      darkHex: 0x06090d,
      mineralHex: colorHex,
      hotHex: 0xfff2c2,
      accentHex: colorHex,
    },
    {
      glyphQuad: [Math.random() < 0.5 ? 0 : 1, Math.random() < 0.5 ? 0 : 1],
      glyphIntensity: 0.72,
      crackIntensity: 1.18,
      opacity: 0.92,
    }
  );
  const scorchPlane = new THREE.Mesh(getUnitPlane(), scorchMat);
  scorchPlane.rotation.x = -Math.PI / 2;
  scorchPlane.rotation.z = Math.random() * Math.PI * 2;
  scorchPlane.position.y = 0.055;
  scorchPlane.scale.set(radius * 2.18, radius * 2.18, 1);
  scorchPlane.renderOrder = 9;
  group.add(scorchPlane);

  // 2. Glowing mineral cracked rune ring accent
  const runeMat = new THREE.MeshBasicMaterial({
    map: getCachedRuneCircleTexture(hexToCss(colorHex)),
    color: 0xffffff,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const rune = new THREE.Mesh(getUnitPlane(), runeMat);
  rune.rotation.x = -Math.PI / 2;
  rune.position.y = 0.085;
  rune.scale.set(radius * 1.85, radius * 1.85, 1);
  rune.renderOrder = 10;
  group.add(rune);
  mats.push(runeMat);
  baseOpacities.push(0.78);

  // 3. Radial molten-gold / mineral ground fissure shards merged into 1 BufferGeometry
  const crackMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  mats.push(crackMat);
  baseOpacities.push(0.72);

  const plane = getUnitPlane();
  const crackParts: MergeGeoPart[] = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + (Math.random() - 0.5) * 0.32;
    const len = radius * (0.58 + Math.random() * 0.4);
    crackParts.push({
      geo: plane,
      matrix: makePartMatrix(
        Math.cos(ang) * len * 0.45,
        0.095,
        Math.sin(ang) * len * 0.45,
        -Math.PI / 2,
        -ang,
        0,
        len,
        0.12 + Math.random() * 0.08,
        1,
        'YXZ'
      ),
    });
  }
  const crackMesh = new THREE.Mesh(mergeVfxParts(crackParts, false), crackMat);
  crackMesh.renderOrder = 11;
  group.add(crackMesh);

  group.userData.vfx = { mats, baseOpacities, scorchMat } satisfies ImpactDecalUserData;
  return group;
}

export function updateImpactDecalMesh(group: THREE.Group, progress: number): void {
  const data = group.userData.vfx as ImpactDecalUserData | undefined;
  if (!data) return;
  const fade = Math.max(0, 1 - progress * progress);
  for (let i = 0; i < data.mats.length; i++) {
    data.mats[i].opacity = data.baseOpacities[i] * fade;
  }
  if (data.scorchMat) {
    data.scorchMat.uniforms.uTime.value = progress * 3.0;
    data.scorchMat.uniforms.uDissolve.value = Math.max(0, (progress - 0.42) / 0.58);
    data.scorchMat.uniforms.uOpacity.value = 0.92 * Math.max(0, 1 - progress * 0.72);
  }
}

// ==================== 11. UPGRADED SHOCKWAVE, FROST WAVE & BOSS TELEGRAPH ====================

export interface ShockwaveUserData {
  outerMat: THREE.MeshBasicMaterial;
  innerMat: THREE.MeshBasicMaterial;
}

/**
 * Dual-layer additive shockwave (bright white-tinted leading ring + luminous elemental outer wave).
 */
export function buildShockwaveMesh(colorHex: number): THREE.Group {
  const group = new THREE.Group();

  const outerMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const outer = new THREE.Mesh(new THREE.RingGeometry(0.58, 1.0, 24), outerMat);
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = 0.15;
  group.add(outer);

  const innerMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const inner = new THREE.Mesh(new THREE.RingGeometry(0.86, 0.98, 24), innerMat);
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = 0.18;
  group.add(inner);

  group.userData.vfx = { outerMat, innerMat } satisfies ShockwaveUserData;
  return group;
}

export function updateShockwaveMesh(group: THREE.Group, radius: number, prog: number): void {
  const ease = 1 - (1 - prog) * (1 - prog);
  const s = 0.45 + ease * radius;
  group.scale.set(s, 1, s);
  const data = group.userData.vfx as ShockwaveUserData | undefined;
  if (data) {
    const fade = Math.max(0, 1 - prog);
    data.outerMat.opacity = 0.92 * fade;
    data.innerMat.opacity = 0.85 * fade * fade;
  }
}

export interface FrostWaveUserData {
  tidalShader: THREE.ShaderMaterial;
  lanceShader: THREE.ShaderMaterial;
}

function createCurledTidalWaveGeometry(widthZ: number, heightY: number): THREE.BufferGeometry {
  const segZ = 22;
  const segProfile = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segProfile; iy++) {
    const v = iy / segProfile; // 0 = floor base -> 1 = curling forward lip
    // Parametric rolling ocean crest profile curling toward +X
    const theta = v * Math.PI * 0.88;
    const px = -Math.cos(theta) * 1.35 + Math.pow(v, 1.8) * 1.45;
    const py = Math.sin(theta) * heightY * 0.92 + (v > 0.75 ? -(v - 0.75) * heightY * 0.65 : 0);

    for (let ix = 0; ix <= segZ; ix++) {
      const u = ix / segZ; // 0..1 across widthZ
      const z = (u - 0.5) * widthZ;
      // Forward crescent bow so center leads ahead of flanks
      const bowX = Math.cos((u - 0.5) * Math.PI) * 0.95;
      const archScale = 0.72 + 0.28 * Math.cos((u - 0.5) * Math.PI);
      positions.push(px + bowX, Math.max(0.05, py * archScale), z);
      uvs.push(u, v);
    }
  }

  const stride = segZ + 1;
  for (let iy = 0; iy < segProfile; iy++) {
    for (let ix = 0; ix < segZ; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 3D Rolling Curved Tsunami Wave (极寒冰潮) with createTidalWaveShaderMaterial
 * + sharp crystalline ice lances bursting forward through the crest!
 */
export function buildFrostWaveMesh(radius: number, colorHex: number): THREE.Group {
  const group = new THREE.Group();

  const tidalShader = createTidalWaveShaderMaterial(colorHex);
  const waveSurface = new THREE.Mesh(createCurledTidalWaveGeometry(radius * 1.95, 2.75), tidalShader);
  group.add(waveSurface);

  // Sculpted asymmetric multi-shard ice crystal lances bursting forward through the wave crest (1 DC, ZERO naked ConeGeometry!)
  const lanceShader = createWaterCrystalShaderMaterial(0xbaf4ff, colorHex);
  lanceShader.uniforms.uOpacity.value = 0.9;
  const lanceParts: MergeGeoPart[] = [];
  for (let i = -3; i <= 3; i++) {
    const frac = i / 3;
    const zPos = frac * radius * 0.78;
    const bowX = Math.cos(frac * Math.PI * 0.5) * 0.95;
    const len = 2.6 - Math.abs(i) * 0.24;
    const shardCluster = createCrystalClusterGeometry({
      spikeCount: 3,
      maxHeight: len,
      baseRadius: 0.28,
      spreadRadius: 0.26,
      seed: 4100 + i * 37,
    });
    lanceParts.push({
      geo: shardCluster,
      matrix: makePartMatrix(bowX + 0.25, 0.85 - Math.abs(i) * 0.07, zPos, 0, 0, -Math.PI / 2 + 0.26),
    });
  }
  group.add(new THREE.Mesh(mergeVfxParts(lanceParts, true), lanceShader));

  // Organic frost spray foam carpet sliding directly under the tsunami base
  const foamFloor = new THREE.Mesh(
    getUnitPlane(),
    createFrostGroundShaderMaterial(getCachedFrostIceTexture())
  );
  foamFloor.rotation.x = -Math.PI / 2;
  foamFloor.position.set(-0.35, 0.08, 0);
  foamFloor.scale.set(3.2, radius * 2.05, 1);
  group.add(foamFloor);

  group.userData.vfx = { tidalShader, lanceShader } satisfies FrostWaveUserData;
  return group;
}

export function updateFrostWaveMesh(group: THREE.Group, life: number): void {
  const data = group.userData.vfx as FrostWaveUserData | undefined;
  if (!data) return;
  data.tidalShader.uniforms.uTime.value = life;
  data.lanceShader.uniforms.uTime.value = life;
}

/**
 * Upgraded Boss Telegraph ring using etched crimson Xianxia rune circle!
 */
export function buildBossTelegraphRings(radius: number): { outerRing: THREE.Mesh; fillDisc: THREE.Mesh } {
  // P1-4 Muted Readability: NormalBlending crimson fill + toneMapped=false ring cuts crisply through bright Ice/Fire/Thunder ground fields!
  const outerRing = new THREE.Mesh(
    getUnitPlane(),
    new THREE.MeshBasicMaterial({
      map: getCachedRuneCircleTexture('#ff2d20'),
      color: 0xffffff,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      opacity: 0.98,
      blending: THREE.NormalBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.scale.set(radius * 2.08, radius * 2.08, 1);
  outerRing.renderOrder = 15;

  const fillDisc = new THREE.Mesh(
    getUnitCircle(),
    new THREE.MeshBasicMaterial({
      color: 0xdc1e1e,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      opacity: 0.42,
      blending: THREE.NormalBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  fillDisc.rotation.x = -Math.PI / 2;
  fillDisc.scale.set(0.01, 0.01, 1);
  fillDisc.renderOrder = 14;

  return { outerRing, fillDisc };
}


// ==================== 12. POOLED 4x4 FLIPBOOK EXPLOSION SYSTEM ====================

interface FlipbookExplosionSlot {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  life: number;
  maxLife: number;
  baseScale: number;
  spinSpeed: number;
  rollAngle: number;
}

const MAX_FLIPBOOK_EXPLOSIONS = 26;

/**
 * Zero-GC pooled animated 4x4 painterly explosion & shockwave flipbook billboards!
 * Triggered on Elemental Reactions, Corpse Explosions, Meteor Slams, and Boss Shield Breaks.
 */
export class FlipbookExplosionSystem {
  public readonly group = new THREE.Group();
  private readonly slots: FlipbookExplosionSlot[] = [];
  private cursor = 0;
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly rollQuat = new THREE.Quaternion();
  private readonly zAxis = new THREE.Vector3(0, 0, 1);
  private readonly whiteColor = new THREE.Color(0xffffff);
  private readonly fireTex: THREE.Texture;
  private readonly frostTex: THREE.Texture;

  constructor() {
    const pack = getVfxPbrTexturePack();
    this.fireTex = pack.flipbookFire;
    this.frostTex = pack.flipbookFrost;
    const plane = getUnitPlane();
    for (let i = 0; i < MAX_FLIPBOOK_EXPLOSIONS; i++) {
      const mat = createFlipbookMaterial(this.fireTex);
      const mesh = new THREE.Mesh(plane, mat);
      mesh.visible = false;
      mesh.renderOrder = 19;
      this.group.add(mesh);
      this.slots.push({
        active: false,
        mesh,
        mat,
        life: 0,
        maxLife: 0.42,
        baseScale: 4.5,
        spinSpeed: 0,
        rollAngle: 0,
      });
    }
  }

  public spawnExplosion(
    x: number,
    y: number,
    z: number,
    scale: number,
    colorHex: number,
    duration = 0.42
  ): void {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_FLIPBOOK_EXPLOSIONS;

    slot.active = true;
    slot.life = 0;
    slot.maxLife = duration;
    slot.baseScale = scale;
    slot.rollAngle = Math.random() * Math.PI * 2;
    slot.spinSpeed = (Math.random() > 0.5 ? 1 : -1) * (0.4 + Math.random() * 0.7);
    // Select Crimson Lotus Fire vs Glacial Crystal/Thunder 4x4 Flipbook automatically by hue!
    const rCh = (colorHex >> 16) & 0xff;
    const bCh = colorHex & 0xff;
    slot.mat.uniforms.uMap.value = bCh > rCh + 24 ? this.frostTex : this.fireTex;
    // Gently blend tint toward white so hand-painted lotus/crystal core highlights stay vivid!
    (slot.mat.uniforms.uColor.value as THREE.Color).setHex(colorHex).lerp(this.whiteColor, 0.58);
    slot.mat.uniforms.uFrame.value = 0;
    slot.mat.uniforms.uOpacity.value = 1.0;

    slot.mesh.visible = true;
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.setScalar(scale * 0.8);
  }

  public update(dt: number, cameraQuat?: THREE.Quaternion): void {
    for (let i = 0; i < MAX_FLIPBOOK_EXPLOSIONS; i++) {
      const slot = this.slots[i];
      if (!slot.active) continue;

      slot.life += dt;
      if (slot.life >= slot.maxLife) {
        slot.active = false;
        slot.mesh.visible = false;
        continue;
      }

      const t = slot.life / slot.maxLife;
      slot.mat.uniforms.uFrame.value = t * 15.0;
      slot.mat.uniforms.uOpacity.value = t < 0.75 ? 1.0 : Math.max(0, 1 - (t - 0.75) / 0.25);

      const s = slot.baseScale * (0.78 + t * 0.48);
      slot.mesh.scale.setScalar(s);
      slot.rollAngle += slot.spinSpeed * dt;

      if (cameraQuat) {
        this.rollQuat.setFromAxisAngle(this.zAxis, slot.rollAngle);
        this.tmpQuat.copy(cameraQuat).multiply(this.rollQuat);
        slot.mesh.quaternion.copy(this.tmpQuat);
      } else {
        slot.mesh.rotation.set(-0.82, -0.1, slot.rollAngle);
      }
    }
  }

  public clear(): void {
    for (const slot of this.slots) {
      slot.active = false;
      slot.mesh.visible = false;
    }
  }

  public dispose(): void {
    for (const slot of this.slots) {
      slot.mat.dispose();
    }
  }
}

// ==================== 13. SEAMLESS FEATHERED SWORD RIBBON TRAIL SYSTEM ====================

const MAX_SWORD_RIBBONS = 128;
const SWORD_TRAIL_PTS = 11;
const SWORD_SEGS_PER_RIBBON = SWORD_TRAIL_PTS - 1;
const SWORD_VERTS_PER_RIBBON = SWORD_SEGS_PER_RIBBON * 6;

// Pre-allocated zero-GC scratch buffers for seamless averaged-tangent ribbon rails
const scratchLX = new Float32Array(32);
const scratchLZ = new Float32Array(32);
const scratchRX = new Float32Array(32);
const scratchRZ = new Float32Array(32);

function computeSeamlessRibbonRails(pts: Float32Array, ptCount: number, baseWidth: number, fade: number): void {
  let prevSx = 0;
  let prevSz = 1;
  const invN = 1 / Math.max(1, ptCount - 1);

  for (let k = 0; k < ptCount; k++) {
    const px = pts[k * 3];
    const pz = pts[k * 3 + 2];

    let tx: number;
    let tz: number;
    if (k === 0) {
      tx = pts[0] - pts[3];
      tz = pts[2] - pts[5];
    } else if (k === ptCount - 1) {
      tx = pts[(k - 1) * 3] - px;
      tz = pts[(k - 1) * 3 + 2] - pz;
    } else {
      // Averaged incoming + outgoing tangent eliminates miter gaps & sharp折角 creases!
      tx = pts[(k - 1) * 3] - pts[(k + 1) * 3];
      tz = pts[(k - 1) * 3 + 2] - pts[(k + 1) * 3 + 2];
    }

    const len = Math.hypot(tx, tz);
    let sx = prevSx;
    let sz = prevSz;
    if (len > 0.0008) {
      sx = -tz / len;
      sz = tx / len;
      prevSx = sx;
      prevSz = sz;
    }

    const frac = k * invN;
    // Gently swell slightly behind hilt, then taper smoothly into a fine ink-brush tail
    const profile = (1.0 - frac * 0.88) * (0.85 + 0.15 * Math.sin(frac * Math.PI));
    const hw = baseWidth * profile * fade;
    scratchLX[k] = px + sx * hw;
    scratchLZ[k] = pz + sz * hw;
    scratchRX[k] = px - sx * hw;
    scratchRZ[k] = pz - sz * hw;
  }
}

interface SwordRibbonSlot {
  active: boolean;
  attached: boolean;
  fadeLife: number;
  fadeMax: number;
  width: number;
  sampleAccum: number;
  r: number;
  g: number;
  b: number;
  pts: Float32Array; // SWORD_TRAIL_PTS * 3
}

/**
 * Single-drawcall, zero-GC feathered flowing Xianxia sword-qi ribbon trail pool!
 * Uses 11 nodes, averaged-tangent shared rail vertices, and createEnergyRibbonShaderMaterial().
 */
export class SwordRibbonSystem {
  public readonly mesh: THREE.Mesh;

  private readonly slots: SwordRibbonSlot[] = [];
  private readonly positions: Float32Array;
  private readonly uvs: Float32Array;
  private readonly colors: Float32Array;
  private readonly alphas: Float32Array;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly tmpColor = new THREE.Color();
  private cursor = 0;
  private elapsed = 0;
  private wasEmpty = true;

  constructor() {
    const totalVerts = MAX_SWORD_RIBBONS * SWORD_VERTS_PER_RIBBON;
    this.positions = new Float32Array(totalVerts * 3);
    this.uvs = new Float32Array(totalVerts * 2);
    this.colors = new Float32Array(totalVerts * 3);
    this.alphas = new Float32Array(totalVerts);

    // Pre-fill static UV pattern once for all ribbons (u = 0 head -> 1 tail, v = 0 left -> 1 right)
    const invSegs = 1 / SWORD_SEGS_PER_RIBBON;
    let uvPtr = 0;
    for (let r = 0; r < MAX_SWORD_RIBBONS; r++) {
      for (let k = 0; k < SWORD_SEGS_PER_RIBBON; k++) {
        const u0 = k * invSegs;
        const u1 = (k + 1) * invSegs;
        // Tri 1: aL(u0,0), aR(u0,1), bL(u1,0); Tri 2: aR(u0,1), bR(u1,1), bL(u1,0)
        this.uvs[uvPtr] = u0;
        this.uvs[uvPtr + 1] = 0;
        this.uvs[uvPtr + 2] = u0;
        this.uvs[uvPtr + 3] = 1;
        this.uvs[uvPtr + 4] = u1;
        this.uvs[uvPtr + 5] = 0;
        this.uvs[uvPtr + 6] = u0;
        this.uvs[uvPtr + 7] = 1;
        this.uvs[uvPtr + 8] = u1;
        this.uvs[uvPtr + 9] = 1;
        this.uvs[uvPtr + 10] = u1;
        this.uvs[uvPtr + 11] = 0;
        uvPtr += 12;
      }
    }

    this.geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const uvAttr = new THREE.BufferAttribute(this.uvs, 2);
    const colAttr = new THREE.BufferAttribute(this.colors, 3);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    const alphaAttr = new THREE.BufferAttribute(this.alphas, 1);
    alphaAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry.setAttribute('position', posAttr);
    this.geometry.setAttribute('uv', uvAttr);
    this.geometry.setAttribute('aColor', colAttr);
    this.geometry.setAttribute('aAlpha', alphaAttr);

    this.material = createEnergyRibbonShaderMaterial('lightning');
    this.material.uniforms.uOpacity.value = 0.86;

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 14;

    for (let i = 0; i < MAX_SWORD_RIBBONS; i++) {
      this.slots.push({
        active: false,
        attached: false,
        fadeLife: 0,
        fadeMax: 0.2,
        width: 0.34,
        sampleAccum: 0,
        r: 1,
        g: 0.85,
        b: 0.35,
        pts: new Float32Array(SWORD_TRAIL_PTS * 3),
      });
    }
  }

  public startRibbon(x: number, y: number, z: number, colorHex: number, width = 0.34): number {
    let idx = -1;
    for (let n = 0; n < MAX_SWORD_RIBBONS; n++) {
      const candidate = (this.cursor + n) % MAX_SWORD_RIBBONS;
      if (!this.slots[candidate].active) {
        idx = candidate;
        this.cursor = (candidate + 1) % MAX_SWORD_RIBBONS;
        break;
      }
    }
    if (idx === -1) {
      idx = this.cursor;
      this.cursor = (this.cursor + 1) % MAX_SWORD_RIBBONS;
    }

    const slot = this.slots[idx];
    slot.active = true;
    slot.attached = true;
    slot.fadeLife = 0;
    slot.fadeMax = 0.2;
    slot.width = width;
    slot.sampleAccum = 0;
    this.tmpColor.setHex(colorHex);
    slot.r = this.tmpColor.r;
    slot.g = this.tmpColor.g;
    slot.b = this.tmpColor.b;

    for (let k = 0; k < SWORD_TRAIL_PTS; k++) {
      slot.pts[k * 3] = x;
      slot.pts[k * 3 + 1] = y;
      slot.pts[k * 3 + 2] = z;
    }
    return idx;
  }

  public updateRibbonHead(
    ribbonId: number,
    x: number,
    y: number,
    z: number,
    dt: number,
    colorHex?: number,
    width?: number
  ): void {
    if (ribbonId < 0 || ribbonId >= MAX_SWORD_RIBBONS) return;
    const slot = this.slots[ribbonId];
    if (!slot.active || !slot.attached) return;

    if (colorHex !== undefined) {
      this.tmpColor.setHex(colorHex);
      slot.r = this.tmpColor.r;
      slot.g = this.tmpColor.g;
      slot.b = this.tmpColor.b;
    }
    if (width !== undefined) slot.width = width;

    slot.sampleAccum += dt;
    if (slot.sampleAccum >= 0.014) {
      slot.sampleAccum = 0;
      for (let k = SWORD_TRAIL_PTS - 1; k >= 1; k--) {
        slot.pts[k * 3] = slot.pts[(k - 1) * 3];
        slot.pts[k * 3 + 1] = slot.pts[(k - 1) * 3 + 1];
        slot.pts[k * 3 + 2] = slot.pts[(k - 1) * 3 + 2];
      }
    }
    slot.pts[0] = x;
    slot.pts[1] = y;
    slot.pts[2] = z;
  }

  public detachRibbon(ribbonId: number): void {
    if (ribbonId < 0 || ribbonId >= MAX_SWORD_RIBBONS) return;
    const slot = this.slots[ribbonId];
    if (!slot.active) return;
    slot.attached = false;
    slot.fadeLife = 0;
  }

  public update(dt: number): void {
    this.elapsed += dt;
    this.material.uniforms.uTime.value = this.elapsed;

    let anyActive = false;
    for (let r = 0; r < MAX_SWORD_RIBBONS; r++) {
      if (this.slots[r].active) {
        anyActive = true;
        break;
      }
    }
    if (!anyActive) {
      if (this.wasEmpty) return;
      this.alphas.fill(0);
      (this.geometry.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
      this.wasEmpty = true;
      return;
    }
    this.wasEmpty = false;

    const pos = this.positions;
    const col = this.colors;
    const alp = this.alphas;
    let pCursor = 0;
    let aCursor = 0;

    for (let r = 0; r < MAX_SWORD_RIBBONS; r++) {
      const slot = this.slots[r];
      if (!slot.active) {
        if (alp[aCursor] !== 0) {
          alp.fill(0, aCursor, aCursor + SWORD_VERTS_PER_RIBBON);
        }
        pCursor += SWORD_VERTS_PER_RIBBON * 3;
        aCursor += SWORD_VERTS_PER_RIBBON;
        continue;
      }

      let fade = 1.0;
      if (!slot.attached) {
        slot.fadeLife += dt;
        if (slot.fadeLife >= slot.fadeMax) {
          slot.active = false;
          alp.fill(0, aCursor, aCursor + SWORD_VERTS_PER_RIBBON);
          pCursor += SWORD_VERTS_PER_RIBBON * 3;
          aCursor += SWORD_VERTS_PER_RIBBON;
          continue;
        }
        fade = 1.0 - slot.fadeLife / slot.fadeMax;
      }

      const pts = slot.pts;
      computeSeamlessRibbonRails(pts, SWORD_TRAIL_PTS, slot.width, fade);

      const sr = slot.r;
      const sg = slot.g;
      const sb = slot.b;

      for (let k = 0; k < SWORD_SEGS_PER_RIBBON; k++) {
        const ay = pts[k * 3 + 1];
        const by = pts[(k + 1) * 3 + 1];

        const aLx = scratchLX[k];
        const aLz = scratchLZ[k];
        const aRx = scratchRX[k];
        const aRz = scratchRZ[k];
        const bLx = scratchLX[k + 1];
        const bLz = scratchLZ[k + 1];
        const bRx = scratchRX[k + 1];
        const bRz = scratchRZ[k + 1];

        // Tri 1: aL, aR, bL
        pos[pCursor] = aLx;
        pos[pCursor + 1] = ay;
        pos[pCursor + 2] = aLz;
        pos[pCursor + 3] = aRx;
        pos[pCursor + 4] = ay;
        pos[pCursor + 5] = aRz;
        pos[pCursor + 6] = bLx;
        pos[pCursor + 7] = by;
        pos[pCursor + 8] = bLz;

        // Tri 2: aR, bR, bL
        pos[pCursor + 9] = aRx;
        pos[pCursor + 10] = ay;
        pos[pCursor + 11] = aRz;
        pos[pCursor + 12] = bRx;
        pos[pCursor + 13] = by;
        pos[pCursor + 14] = bRz;
        pos[pCursor + 15] = bLx;
        pos[pCursor + 16] = by;
        pos[pCursor + 17] = bLz;

        for (let v = 0; v < 6; v++) {
          const ci = pCursor + v * 3;
          col[ci] = sr;
          col[ci + 1] = sg;
          col[ci + 2] = sb;
          alp[aCursor + v] = fade;
        }

        pCursor += 18;
        aCursor += 6;
      }
    }

    (this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('aColor') as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
  }

  public clear(): void {
    for (const slot of this.slots) {
      slot.active = false;
      slot.attached = false;
    }
    this.alphas.fill(0);
    (this.geometry.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

// ==================== 14. 24-POINT SMOOTH FEATHERED ICE DRAGON RIBBON WAKE ====================

const DRAGON_RIBBON_PTS = 24;
const DRAGON_RIBBON_SEGS = DRAGON_RIBBON_PTS - 1;

/**
 * 24-point flowing icy-cyan water-mist ribbon trailing smoothly behind a slithering Ice Dragon.
 * Powered by createEnergyRibbonShaderMaterial() with seamless averaged-tangent rails!
 */
export class DragonRibbonTrail {
  public readonly mesh: THREE.Mesh;

  private readonly pts = new Float32Array(DRAGON_RIBBON_PTS * 3);
  private readonly positions = new Float32Array(DRAGON_RIBBON_SEGS * 6 * 3);
  private readonly uvs = new Float32Array(DRAGON_RIBBON_SEGS * 6 * 2);
  private readonly colors = new Float32Array(DRAGON_RIBBON_SEGS * 6 * 3);
  private readonly alphas = new Float32Array(DRAGON_RIBBON_SEGS * 6);
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly color = new THREE.Color();
  private sampleAccum = 0;
  private elapsed = 0;

  constructor(startX: number, startY: number, startZ: number, colorHex: number) {
    this.color.setHex(colorHex);
    for (let i = 0; i < DRAGON_RIBBON_PTS; i++) {
      this.pts[i * 3] = startX;
      this.pts[i * 3 + 1] = startY;
      this.pts[i * 3 + 2] = startZ;
    }

    const invSegs = 1 / DRAGON_RIBBON_SEGS;
    let uvPtr = 0;
    for (let k = 0; k < DRAGON_RIBBON_SEGS; k++) {
      const u0 = k * invSegs;
      const u1 = (k + 1) * invSegs;
      this.uvs[uvPtr] = u0;
      this.uvs[uvPtr + 1] = 0;
      this.uvs[uvPtr + 2] = u0;
      this.uvs[uvPtr + 3] = 1;
      this.uvs[uvPtr + 4] = u1;
      this.uvs[uvPtr + 5] = 0;
      this.uvs[uvPtr + 6] = u0;
      this.uvs[uvPtr + 7] = 1;
      this.uvs[uvPtr + 8] = u1;
      this.uvs[uvPtr + 9] = 1;
      this.uvs[uvPtr + 10] = u1;
      this.uvs[uvPtr + 11] = 0;
      uvPtr += 12;
    }

    for (let v = 0; v < DRAGON_RIBBON_SEGS * 6; v++) {
      this.colors[v * 3] = this.color.r;
      this.colors[v * 3 + 1] = this.color.g;
      this.colors[v * 3 + 2] = this.color.b;
      this.alphas[v] = 0.76;
    }

    this.geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', posAttr);
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(this.uvs, 2));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));

    this.material = createEnergyRibbonShaderMaterial();
    this.material.uniforms.uOpacity.value = 0.55;

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 15;
  }

  public update(x: number, y: number, z: number, dt: number): void {
    this.elapsed += dt;
    this.material.uniforms.uTime.value = this.elapsed;

    this.sampleAccum += dt;
    if (this.sampleAccum >= 0.018) {
      this.sampleAccum = 0;
      for (let k = DRAGON_RIBBON_PTS - 1; k >= 1; k--) {
        this.pts[k * 3] = this.pts[(k - 1) * 3];
        this.pts[k * 3 + 1] = this.pts[(k - 1) * 3 + 1];
        this.pts[k * 3 + 2] = this.pts[(k - 1) * 3 + 2];
      }
    }
    this.pts[0] = x;
    this.pts[1] = y;
    this.pts[2] = z;

    computeSeamlessRibbonRails(this.pts, DRAGON_RIBBON_PTS, 1.38, 1.0);

    const pos = this.positions;
    const pts = this.pts;
    let c = 0;

    for (let k = 0; k < DRAGON_RIBBON_SEGS; k++) {
      const ay = pts[k * 3 + 1];
      const by = pts[(k + 1) * 3 + 1];

      pos[c] = scratchLX[k];
      pos[c + 1] = ay;
      pos[c + 2] = scratchLZ[k];
      pos[c + 3] = scratchRX[k];
      pos[c + 4] = ay;
      pos[c + 5] = scratchRZ[k];
      pos[c + 6] = scratchLX[k + 1];
      pos[c + 7] = by;
      pos[c + 8] = scratchLZ[k + 1];

      pos[c + 9] = scratchRX[k];
      pos[c + 10] = ay;
      pos[c + 11] = scratchRZ[k];
      pos[c + 12] = scratchRX[k + 1];
      pos[c + 13] = by;
      pos[c + 14] = scratchRZ[k + 1];
      pos[c + 15] = scratchLX[k + 1];
      pos[c + 16] = by;
      pos[c + 17] = scratchLZ[k + 1];

      c += 18;
    }

    (this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}


// ==================== 15. 3D CAUSAL SYNERGY TETHERS & TRI-TOWER IMMORTAL ARRAY ====================

/**
 * Curved 3D luminous energy tether connecting two synergistic actors
 * (e.g., Black Hole devouring Fire Tornado, Spirit Tower assist strike, Sword Domain Echo ray).
 */
export function buildCausalTetherBeam(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  colorHex: number,
  arcHeight = 1.6,
  coreRadius = 0.09,
  auraRadius = 0.26
): VolumetricBeamHandle {
  const pts: THREE.Vector3[] = [];
  const segs = 5;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const arch = Math.sin(t * Math.PI) * arcHeight;
    pts.push(
      new THREE.Vector3(
        x0 + (x1 - x0) * t,
        y0 + (y1 - y0) * t + arch,
        z0 + (z1 - z0) * t
      )
    );
  }
  return buildVolumetricLightningBolt(pts, colorHex, coreRadius, auraRadius, false);
}

export interface TriTowerArrayVisual {
  group: THREE.Group;
  centerX: number;
  centerZ: number;
  radius: number;
  baguaSeal: THREE.Mesh;
  outerRune: THREE.Mesh;
  fillMat: THREE.MeshBasicMaterial;
  spireCore: THREE.Mesh;
  spireAura: THREE.Mesh;
}

/**
 * Purple-Gold Tri-Tower Immortal-Slaying Array (三塔诛仙大阵) formed when >=3 Spirit Towers
 * create a closed triangle link! Continuously burns demons & shreds Boss shields inside!
 */
export function buildTriTowerArrayMesh(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number
): TriTowerArrayVisual {
  const group = new THREE.Group();
  const centerX = (ax + bx + cx) / 3;
  const centerZ = (az + bz + cz) / 3;
  const dA = Math.hypot(ax - centerX, az - centerZ);
  const dB = Math.hypot(bx - centerX, bz - centerZ);
  const dC = Math.hypot(cx - centerX, cz - centerZ);
  const radius = Math.max(4.5, (dA + dB + dC) / 3 + 1.4);

  // 1. Translucent purple-gold triangular formation floor
  const triGeo = new THREE.BufferGeometry();
  triGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([ax, 0.11, az, bx, 0.11, bz, cx, 0.11, cz], 3)
  );
  triGeo.computeVertexNormals();
  const fillMat = new THREE.MeshBasicMaterial({
    color: 0xc084fc,
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const triMesh = new THREE.Mesh(triGeo, fillMat);
  group.add(triMesh);

  // 2. Rotating glowing purple-gold Bagua & Daoist Rune seal at the array centroid
  const sealSize = Math.min(11.5, Math.max(5.5, radius * 1.15));
  const baguaSeal = new THREE.Mesh(
    getUnitPlane(),
    new THREE.MeshBasicMaterial({
      map: getCachedBaguaTexture('#fde047'),
      color: 0xfde047,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  baguaSeal.rotation.x = -Math.PI / 2;
  baguaSeal.position.set(centerX, 0.14, centerZ);
  baguaSeal.scale.set(sealSize, sealSize, 1);
  group.add(baguaSeal);

  const outerRune = new THREE.Mesh(
    getUnitPlane(),
    new THREE.MeshBasicMaterial({
      map: getCachedRuneCircleTexture('#e879f9'),
      color: 0xffffff,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  outerRune.rotation.x = -Math.PI / 2;
  outerRune.position.set(centerX, 0.16, centerZ);
  outerRune.scale.set(sealSize * 1.24, sealSize * 1.24, 1);
  group.add(outerRune);

  // 3. Ascending purple-gold immortal array light spire at centroid
  const cyl = getUnitCyl();
  const spireAura = new THREE.Mesh(
    cyl,
    new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  spireAura.position.set(centerX, 3.2, centerZ);
  spireAura.scale.set(0.68, 6.4, 0.68);
  group.add(spireAura);

  const spireCore = new THREE.Mesh(
    cyl,
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  spireCore.position.set(centerX, 3.0, centerZ);
  spireCore.scale.set(0.18, 6.0, 0.18);
  group.add(spireCore);

  return { group, centerX, centerZ, radius, baguaSeal, outerRune, fillMat, spireCore, spireAura };
}

export function updateTriTowerArrayMesh(visual: TriTowerArrayVisual, elapsed: number, dt: number): void {
  visual.baguaSeal.rotation.z += dt * 1.05;
  visual.outerRune.rotation.z -= dt * 1.45;
  const pulse = 0.5 + 0.5 * Math.sin(elapsed * 6.5);
  visual.fillMat.opacity = 0.12 + pulse * 0.12;
  const spireScale = 0.85 + pulse * 0.35;
  visual.spireAura.scale.set(0.65 * spireScale, 6.4, 0.65 * spireScale);
  visual.spireCore.scale.set(0.16 * spireScale, 6.0, 0.16 * spireScale);
}

// ==================== 16. GUOCHAO CAST SEAL POOL, 3D GRAND SWORD, SKY SWORD RAIN & GLACIAL ERUPTION ====================

interface CastSealSlot {
  active: boolean;
  life: number;
  maxLife: number;
  baseScale: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

/**
 * Pooled zero-GC Guochao 8-Ray Sword-Array Cast Seals flashing under the hero on sword/spell volleys.
 */
export class CastSealSystem {
  public readonly group = new THREE.Group();
  private slots: CastSealSlot[] = [];
  private cursor = 0;

  constructor(poolSize = 12) {
    const tex = getCachedSwordSealTexture('#ffffff');
    const plane = getUnitPlane();
    for (let i = 0; i < poolSize; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        color: 0xffd566,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        forceSinglePass: true,
      });
      const mesh = new THREE.Mesh(plane, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.renderOrder = 14;
      this.group.add(mesh);
      this.slots.push({ active: false, life: 0, maxLife: 0.36, baseScale: 3.4, mesh, mat });
    }
  }

  public spawnSeal(x: number, z: number, scale: number, colorHex: number, duration = 0.36): void {
    let slot = this.slots.find((s) => !s.active);
    if (!slot) {
      slot = this.slots[this.cursor];
      this.cursor = (this.cursor + 1) % this.slots.length;
    }
    slot.active = true;
    slot.life = 0;
    slot.maxLife = Math.max(0.16, duration);
    slot.baseScale = Math.max(1.8, scale);
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.68;
    slot.mesh.position.set(x, 0.14, z);
    slot.mesh.rotation.z = Math.random() * Math.PI * 2;
    slot.mesh.scale.set(slot.baseScale * 0.55, slot.baseScale * 0.55, 1);
    slot.mesh.visible = true;
  }

  public update(dt: number): void {
    for (const s of this.slots) {
      if (!s.active) continue;
      s.life += dt;
      const t = s.life / s.maxLife;
      if (t >= 1) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const easeOut = 1 - (1 - t) * (1 - t);
      const sc = s.baseScale * (0.55 + easeOut * 0.65);
      s.mesh.scale.set(sc, sc, 1);
      s.mesh.rotation.z += dt * 3.8;
      const fadeIn = Math.min(1, t / 0.18);
      const fadeOut = Math.pow(1 - t, 1.55);
      s.mat.opacity = 0.68 * fadeIn * fadeOut;
    }
  }

  public clear(): void {
    for (const s of this.slots) {
      s.active = false;
      s.mesh.visible = false;
    }
  }

  public dispose(): void {
    for (const s of this.slots) {
      s.mat.dispose();
    }
  }
}

export interface GrandSwordUserData {
  hiltSeal: THREE.Mesh;
  bladeMat: THREE.MeshStandardMaterial;
  wingsMesh: THREE.Mesh;
  wingsMat: THREE.ShaderMaterial;
  groundScorch: THREE.Mesh;
  groundMat: THREE.ShaderMaterial;
  tipStarburst: THREE.Mesh;
}

/**
 * UPGRADED Lv3+ 「破空巨剑 · 太古斩仙剑」 (strictly 5 DrawCalls, PBR Normal/Roughness + HDR IBL + GLB Slot!):
 *  1. 1-DC High-Density Sculpted 6.8m Shang-Zhou Greatsword (`createMonumentalGrandSwordGeometry`)
 *     with real Sobel-baked Yunlei/Taotie Bronze Normal + Roughness + Gold Inlay Emissive PBR material
 *  2. 1-DC Swept Painterly Calligraphy Ink-Gold Sword-Qi Crescent Wings (AI-painted brushwork!)
 *  3. 1-DC Charred Shattered Bronze-Seal Ground Cleave Trail (`NormalBlending`)
 *  4. 1-DC Spinning Perpendicular Imperial Gold Bagua Sword-Seal Halo behind the ringed pommel
 *  5. 1-DC Razor Blade-Tip Starburst Flare
 */
export function buildGrandSwordMesh(primaryHex = 0xe6a23c): THREE.Group {
  const group = new THREE.Group();
  const baseTriad = DUNHUANG_ELEMENT_PALETTE.metal;
  const triad = {
    darkHex: 0x0e1015,
    mineralHex: primaryHex === 0xfde047 ? baseTriad.mineralHex : primaryHex,
    hotHex: 0xfff8dc,
    accentHex: primaryHex,
  };

  // DC 1: High-Density Sculpted 6.8m Damascus Xuan-Tie Immortal Greatsword (repeatX=1 locks fuller & silver cutting edges!)
  const bladeMat = createSwordPbrMaterial({
    tintHex: 0xffffff,
    emissiveHex: primaryHex === 0xfde047 ? 0xffcc55 : primaryHex,
    emissiveIntensity: 1.12,
    repeatX: 1,
    repeatY: 1.6,
  });
  const mainBlade = new THREE.Mesh(createMonumentalGrandSwordGeometry(), bladeMat);
  mainBlade.renderOrder = 18;
  group.add(mainBlade);
  attachOptionalGlbOverride('sword_grand', group, mainBlade, { scale: 1.0 });

  // DC 2: Swept Painterly Ink-Gold Sword-Qi Crescent Wings (AI-painted calligraphy ribbon!)
  const wingsMat = createPainterlyErosionRibbonMaterial(triad, {
    additive: false,
    scrollSpeed: 2.8,
    opacity: 0.92,
    noiseScale: 1.5,
    coreBoost: 1.42,
  });
  const wingsMesh = new THREE.Mesh(createGrandSwordQiWingsGeometry(), wingsMat);
  wingsMesh.renderOrder = 17;
  group.add(wingsMesh);

  // DC 3: Ground Charred Cleave Scorch Trail (AI-painted shattered bronze seal & molten fissures!)
  const groundMat = createGroundScorchGlyphShaderMaterial(triad, {
    glyphQuad: null,
    crackIntensity: 1.15,
    opacity: 0.88,
  });
  const groundScorch = new THREE.Mesh(getUnitPlane(), groundMat);
  groundScorch.rotation.x = -Math.PI / 2;
  groundScorch.position.set(1.0, -1.28, 0);
  groundScorch.scale.set(8.4, 3.6, 1);
  groundScorch.renderOrder = 11;
  group.add(groundScorch);

  // DC 4: Spinning Perpendicular Imperial Gold Bagua Sword-Seal Halo orbiting behind the ringed pommel
  const hiltSealMat = new THREE.MeshBasicMaterial({
    map: getCachedSwordSealTexture(hexToCss(triad.mineralHex)),
    color: triad.mineralHex,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const hiltSeal = new THREE.Mesh(getUnitPlane(), hiltSealMat);
  hiltSeal.rotation.y = Math.PI / 2;
  hiltSeal.position.set(-3.04, 0, 0);
  hiltSeal.scale.set(4.6, 4.6, 1);
  hiltSeal.renderOrder = 19;
  group.add(hiltSeal);

  // DC 5: Razor Tip Starburst Flare gleaming at the elongated 5.65m spearhead point
  const tipStarburst = createStarburstQuadMesh(triad.hotHex, 3.0);
  tipStarburst.position.set(5.65, 0, 0);
  group.add(tipStarburst);

  group.renderOrder = 17;
  group.userData.vfx = {
    hiltSeal,
    bladeMat,
    wingsMesh,
    wingsMat,
    groundScorch,
    groundMat,
    tipStarburst,
  } satisfies GrandSwordUserData;

  return group;
}

export function updateGrandSwordMesh(group: THREE.Group, life: number, dt: number): void {
  const data = group.userData.vfx as GrandSwordUserData | undefined;
  if (!data) return;
  data.hiltSeal.rotation.z += dt * 7.4;
  data.bladeMat.emissiveIntensity = 1.25 + 0.48 * Math.sin(life * 16);
  data.wingsMat.uniforms.uTime.value = life;
  data.groundMat.uniforms.uTime.value = life;
  const wingBreath = 1.0 + Math.sin(life * 18) * 0.08;
  data.wingsMesh.scale.set(1.0, wingBreath, wingBreath);
  data.tipStarburst.scale.setScalar(0.75 + Math.sin(life * 26) * 0.28);
  data.tipStarburst.rotation.x += dt * 8.0;
  group.position.y = 1.48 + Math.sin(life * 14) * 0.1;
}

interface FallingSwordEntry {
  baseScale: number;
  tx: number;
  tz: number;
  startX: number;
  startZ: number;
  yaw: number;
  startDelay: number;
  fallDuration: number;
  landed: boolean;
  landTime: number;
}

export interface SkySwordRainUserData {
  darkUnderlay: THREE.Mesh;
  darkUnderlayMat: THREE.MeshBasicMaterial;
  groundSeal: THREE.Mesh;
  outerRune: THREE.Mesh;
  groundSealMat: THREE.MeshBasicMaterial;
  outerRuneMat: THREE.MeshBasicMaterial;
  bladesInstanced: THREE.InstancedMesh;
  aurasInstanced: THREE.InstancedMesh;
  auraMat: THREE.MeshBasicMaterial;
  swords: FallingSwordEntry[];
  detonateAt: number;
  detonated: boolean;
}

const _rainPos = new THREE.Vector3();
const _rainScale = new THREE.Vector3();
const _rainZeroScale = new THREE.Vector3(0, 0, 0);
const _rainEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _rainQuat = new THREE.Quaternion();
const _rainMat4 = new THREE.Matrix4();
const _rainColorScratch = new THREE.Color();
let _cachedSkySwordGeo: THREE.BufferGeometry | null = null;

function getSharedSkySwordGeo(): THREE.BufferGeometry {
  if (!_cachedSkySwordGeo) {
    _cachedSkySwordGeo = createFlyingSwordGeometry();
    _cachedSkySwordGeo.userData.shared = true;
  }
  return _cachedSkySwordGeo;
}

/**
 * 「万剑天雨 · 剑阵归墟」: Batched 5-DC version (34 DC -> 5 DC!) using 2 InstancedMesh
 * (blades + auras) + NormalBlending dark ground scorch underlay + dual Guochao targeting seals!
 */
export function buildSkySwordRainMesh(
  radius: number,
  count: number,
  primaryHex: number,
  secondaryHex: number
): THREE.Group {
  const group = new THREE.Group();
  const clampedCount = Math.max(10, Math.min(16, count));

  // 0. NormalBlending dark ink-scorch ground underlay (prevents Additive whiteout!)
  const darkUnderlayMat = new THREE.MeshBasicMaterial({
    map: getGlowTex(),
    color: 0x090d16,
    transparent: true,
    opacity: 0.62,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const darkUnderlay = new THREE.Mesh(getUnitPlane(), darkUnderlayMat);
  darkUnderlay.rotation.x = -Math.PI / 2;
  darkUnderlay.position.y = 0.08;
  darkUnderlay.scale.set(radius * 2.42, radius * 2.42, 1);
  group.add(darkUnderlay);

  // 1. Ground rotating Guochao sword-array targeting seal
  const groundSealMat = new THREE.MeshBasicMaterial({
    map: getCachedSwordSealTexture(hexToCss(primaryHex)),
    color: primaryHex,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const groundSeal = new THREE.Mesh(getUnitPlane(), groundSealMat);
  groundSeal.rotation.x = -Math.PI / 2;
  groundSeal.position.y = 0.11;
  groundSeal.scale.set(radius * 2.18, radius * 2.18, 1);
  group.add(groundSeal);

  const outerRuneMat = new THREE.MeshBasicMaterial({
    map: getCachedRuneCircleTexture(hexToCss(secondaryHex)),
    color: 0xffffff,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const outerRune = new THREE.Mesh(getUnitPlane(), outerRuneMat);
  outerRune.rotation.x = -Math.PI / 2;
  outerRune.position.y = 0.13;
  outerRune.scale.set(radius * 2.34, radius * 2.34, 1);
  group.add(outerRune);

  // 2. Instanced sculpted 3D plunging swords + instanced glow auras (2 DC total!)
  const swordGeo = getSharedSkySwordGeo();
  const bladeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
  const auraMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.46,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const bladesInstanced = new THREE.InstancedMesh(swordGeo, bladeMat, clampedCount);
  bladesInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  bladesInstanced.frustumCulled = false;

  const aurasInstanced = new THREE.InstancedMesh(swordGeo, auraMat, clampedCount);
  aurasInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  aurasInstanced.frustumCulled = false;

  const swords: FallingSwordEntry[] = [];
  _rainQuat.identity();
  _rainMat4.compose(_rainPos.set(0, -100, 0), _rainQuat, _rainZeroScale);

  for (let i = 0; i < clampedCount; i++) {
    const r = radius * 0.9 * Math.sqrt((i + 0.5) / clampedCount);
    const theta = i * 2.39996 + Math.random() * 0.25;
    const tx = Math.cos(theta) * r;
    const tz = Math.sin(theta) * r;
    const yaw = (Math.random() - 0.5) * 0.34;
    const plungeHoriz = 9.5;
    const startX = tx - Math.cos(yaw) * plungeHoriz;
    const startZ = tz - Math.sin(yaw) * plungeHoriz;
    const baseScale = 1.32 + (i % 3) * 0.14;

    bladesInstanced.setMatrixAt(i, _rainMat4);
    aurasInstanced.setMatrixAt(i, _rainMat4);
    _rainColorScratch.setHex(i % 2 === 0 ? primaryHex : secondaryHex);
    bladesInstanced.setColorAt(i, _rainColorScratch);
    aurasInstanced.setColorAt(i, _rainColorScratch);

    const startDelay = (i / Math.max(1, clampedCount - 1)) * 0.42;
    swords.push({
      baseScale,
      tx,
      tz,
      startX,
      startZ,
      yaw,
      startDelay,
      fallDuration: 0.2,
      landed: false,
      landTime: 0,
    });
  }
  bladesInstanced.instanceMatrix.needsUpdate = true;
  aurasInstanced.instanceMatrix.needsUpdate = true;
  if (bladesInstanced.instanceColor) bladesInstanced.instanceColor.needsUpdate = true;
  if (aurasInstanced.instanceColor) aurasInstanced.instanceColor.needsUpdate = true;
  group.add(bladesInstanced);
  group.add(aurasInstanced);

  group.renderOrder = 16;
  group.userData.vfx = {
    darkUnderlay,
    darkUnderlayMat,
    groundSeal,
    outerRune,
    groundSealMat,
    outerRuneMat,
    bladesInstanced,
    aurasInstanced,
    auraMat,
    swords,
    detonateAt: 1.14,
    detonated: false,
  } satisfies SkySwordRainUserData;

  return group;
}

const _rainNewlyLandedScratch: { x: number; z: number }[] = [];
const _rainResultScratch = { newlyLanded: _rainNewlyLandedScratch, detonated: false };

export function updateSkySwordRainMesh(
  group: THREE.Group,
  life: number,
  dt: number
): { newlyLanded: { x: number; z: number }[]; detonated: boolean } {
  _rainNewlyLandedScratch.length = 0;
  _rainResultScratch.detonated = false;
  const data = group.userData.vfx as SkySwordRainUserData | undefined;
  if (!data) return _rainResultScratch;

  data.groundSeal.rotation.z += dt * (data.detonated ? 6.5 : 2.6);
  data.outerRune.rotation.z -= dt * (data.detonated ? 7.5 : 3.2);

  let detonatedNow = false;
  if (!data.detonated && life >= data.detonateAt) {
    data.detonated = true;
    detonatedNow = true;
  }

  const postDet = data.detonated ? Math.min(1, (life - data.detonateAt) / 0.26) : 0;
  if (data.detonated) {
    const fade = Math.max(0, 1 - postDet);
    data.darkUnderlayMat.opacity = 0.62 * fade;
    data.groundSealMat.opacity = 0.72 * fade;
    data.outerRuneMat.opacity = 0.48 * fade;
    data.auraMat.opacity = 0.82 * fade;
  } else {
    const chargePulse = 0.62 + Math.sin(life * 20) * 0.14;
    data.darkUnderlayMat.opacity = 0.62;
    data.groundSealMat.opacity = chargePulse;
    data.outerRuneMat.opacity = 0.44 + Math.sin(life * 16) * 0.12;
    data.auraMat.opacity = 0.48 + Math.min(0.4, life * 0.35);
  }

  for (let i = 0; i < data.swords.length; i++) {
    const sw = data.swords[i];
    if (life < sw.startDelay) {
      _rainMat4.compose(_rainPos.set(0, -100, 0), _rainQuat.identity(), _rainZeroScale);
      data.bladesInstanced.setMatrixAt(i, _rainMat4);
      data.aurasInstanced.setMatrixAt(i, _rainMat4);
      continue;
    }

    _rainEuler.set(0, -sw.yaw, -1.16);
    _rainQuat.setFromEuler(_rainEuler);
    const t = Math.min(1, (life - sw.startDelay) / sw.fallDuration);
    let scMult = 1.0;

    if (t < 1) {
      const fallEase = t * t;
      _rainPos.set(
        sw.startX + (sw.tx - sw.startX) * fallEase,
        22.0 + (0.28 - 22.0) * fallEase,
        sw.startZ + (sw.tz - sw.startZ) * fallEase
      );
    } else {
      if (!sw.landed) {
        sw.landed = true;
        sw.landTime = life;
        _rainNewlyLandedScratch.push({ x: group.position.x + sw.tx, z: group.position.z + sw.tz });
      }
      if (!data.detonated) {
        const sinceLand = life - sw.landTime;
        const damp = Math.exp(-sinceLand * 4.5);
        const tremble = Math.sin(sinceLand * 68) * 0.08 * damp;
        _rainPos.set(sw.tx + tremble, 0.28, sw.tz);
      } else {
        const fade = Math.max(0.05, 1 - postDet);
        _rainPos.set(sw.tx, 0.28 + postDet * 3.8, sw.tz);
        scMult = fade;
      }
    }

    const sc = sw.baseScale * scMult;
    _rainScale.setScalar(sc);
    _rainMat4.compose(_rainPos, _rainQuat, _rainScale);
    data.bladesInstanced.setMatrixAt(i, _rainMat4);

    _rainScale.set(sc * 1.18, sc * 1.35, sc * 1.35);
    _rainMat4.compose(_rainPos, _rainQuat, _rainScale);
    data.aurasInstanced.setMatrixAt(i, _rainMat4);
  }

  data.bladesInstanced.instanceMatrix.needsUpdate = true;
  data.aurasInstanced.instanceMatrix.needsUpdate = true;

  _rainResultScratch.detonated = detonatedNow;
  return _rainResultScratch;
}

export interface GlacialEruptionUserData {
  spiresMesh: THREE.Mesh;
  spireShader: THREE.ShaderMaterial;
  frostShader: THREE.ShaderMaterial;
  inkUnderlayMat: THREE.ShaderMaterial;
  starburst: THREE.Mesh;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
}

/**
 * UPGRADED Anti-Primitive 「玄冰龙吟爆」 (5 DrawCalls, ZERO naked ConeGeometry!):
 *  1. Dark abyssal frost-mist underlay (`NormalBlending`) grounding the eruption on bluestone
 *  2. Fractured organic frost sheet base
 *  3. 1-DC Merged Asymmetric Multi-Cluster Sculpted Glacial Crystal Pinnacles (central 5-shard peak + 6 jagged outer clusters!)
 *  4. 2-Frame razor ice-white Starburst Flash on detonation + expanding crystalline rune ring
 */
export function buildGlacialEruptionMesh(radius: number, primaryHex = 0x38bdf8): THREE.Group {
  const group = new THREE.Group();

  // 1. Abyssal deep-ice ink-mist grounding underlay (NormalBlending)
  const inkUnderlayMat = createInkSmokeUnderlayShaderMaterial(0x061926, primaryHex, 'radial');
  inkUnderlayMat.uniforms.uOpacity.value = 0.68;
  const inkBase = new THREE.Mesh(getUnitPlane(), inkUnderlayMat);
  inkBase.rotation.x = -Math.PI / 2;
  inkBase.position.y = 0.065;
  inkBase.scale.set(radius * 2.45, radius * 2.45, 1);
  group.add(inkBase);

  // 2. Fractured organic frost sheet base
  const frostShader = createFrostGroundShaderMaterial(getCachedFrostIceTexture());
  const frostBase = new THREE.Mesh(getUnitPlane(), frostShader);
  frostBase.rotation.x = -Math.PI / 2;
  frostBase.rotation.z = Math.random() * Math.PI * 2;
  frostBase.position.y = 0.095;
  frostBase.scale.set(radius * 2.35, radius * 2.35, 1);
  group.add(frostBase);

  // 3. Central 5-shard sculpted glacier cluster + 6 radiating asymmetric crystal clusters merged into 1 DC!
  const spireShader = createWaterCrystalShaderMaterial(0x9ff9ff, primaryHex);
  const spireParts: MergeGeoPart[] = [];
  const centerH = 3.8 + radius * 0.3;
  spireParts.push({
    geo: createCrystalClusterGeometry({
      spikeCount: 5,
      maxHeight: centerH,
      baseRadius: 0.62,
      spreadRadius: 0.72,
      seed: 7101,
    }),
    matrix: makePartMatrix(0, 0, 0),
  });

  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + (Math.random() - 0.5) * 0.24;
    const dist = radius * (0.36 + (i % 2) * 0.24);
    const h = 2.25 + (i % 3) * 0.58;
    const w = 0.36 + (i % 2) * 0.1;
    spireParts.push({
      geo: createCrystalClusterGeometry({
        spikeCount: 3,
        maxHeight: h,
        baseRadius: w,
        spreadRadius: 0.35,
        seed: 7200 + i * 53,
      }),
      matrix: makePartMatrix(
        Math.cos(ang) * dist,
        0,
        Math.sin(ang) * dist,
        Math.sin(ang) * 0.36,
        ang,
        -Math.cos(ang) * 0.36
      ),
    });
  }
  const spiresMesh = new THREE.Mesh(mergeVfxParts(spireParts, true), spireShader);
  group.add(spiresMesh);

  // 4. 2-Frame Glacial Shatter Starburst Flare on eruption peak
  const starburst = createStarburstQuadMesh(0xdcf8ff, radius * 1.15);
  starburst.position.y = 1.45;
  group.add(starburst);

  // 5. Expanding crystalline burst halo ring
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xa5f3fc,
    transparent: true,
    opacity: 0.76,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.82, 1.0, 28), ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.18;
  ringMesh.scale.set(radius * 0.3, radius * 0.3, 1);
  group.add(ringMesh);

  group.renderOrder = 15;
  group.userData.vfx = {
    spiresMesh,
    spireShader,
    frostShader,
    inkUnderlayMat,
    starburst,
    ringMesh,
    ringMat,
  } satisfies GlacialEruptionUserData;

  return group;
}

export function updateGlacialEruptionMesh(group: THREE.Group, life: number, maxLife: number): void {
  const data = group.userData.vfx as GlacialEruptionUserData | undefined;
  if (!data) return;
  const prog = Math.min(1, life / Math.max(0.05, maxLife));
  data.spireShader.uniforms.uTime.value = life;
  data.frostShader.uniforms.uTime.value = life;
  data.frostShader.uniforms.uLifeRemain.value = Math.max(0, 1 - prog);
  data.inkUnderlayMat.uniforms.uTime.value = life;
  data.inkUnderlayMat.uniforms.uOpacity.value = 0.68 * Math.max(0, 1 - Math.max(0, (prog - 0.62) / 0.38));
  data.inkUnderlayMat.uniforms.uDissolve.value = Math.max(0, (prog - 0.58) / 0.42);

  // Snappy 2-frame starburst punch on ice shatter burst
  const burstAmp = prog < 0.22 ? 1 - prog / 0.22 : 0;
  data.starburst.visible = burstAmp > 0.04;
  if (data.starburst.visible) {
    data.starburst.scale.setScalar(0.4 + (1 - burstAmp) * 0.95);
    data.starburst.rotation.y = life * 5.2;
    (data.starburst.material as THREE.MeshBasicMaterial).opacity = burstAmp * 0.94;
  }

  // Rapid burst-up (0..0.15), glistening crystalline hold (0.15..0.68), shattering melt (0.68..1.0)
  let scaleY = 1.0;
  let alpha = 0.92;
  if (prog < 0.15) {
    const t = prog / 0.15;
    scaleY = 0.08 + 1.08 * (1 - (1 - t) * (1 - t));
  } else if (prog < 0.25) {
    const t = (prog - 0.15) / 0.1;
    scaleY = 1.16 - 0.16 * t;
  } else if (prog > 0.68) {
    const t = (prog - 0.68) / 0.32;
    scaleY = Math.max(0.05, 1 - t * 0.92);
    alpha = 0.92 * (1 - t);
  }
  data.spireShader.uniforms.uOpacity.value = alpha;
  data.spiresMesh.scale.set(1, scaleY, 1);

  const ringT = Math.min(1, prog * 2.2);
  const ringScale = 0.35 + ringT * 1.15;
  data.ringMesh.scale.setScalar(ringScale * 3.8);
  data.ringMat.opacity = 0.76 * Math.max(0, 1 - ringT);
}

// ==================== 17. ZERO-GC SINGLE-DRAWCALL DYNAMIC BEAM POOL & INSTANCED SHOCKWAVE POOL ====================

const MAX_BEAM_SEGS = 420;
// Approximate normalized arena->camera view vector (-6.2, 41.5, 34.5) for camera-facing 3D beam billboarding
const BEAM_CAM_X = -0.114;
const BEAM_CAM_Y = 0.764;
const BEAM_CAM_Z = 0.635;

/**
 * Zero-GC Single-DrawCall Pooled 3D Energy Beam System:
 * Powers ALL Chain Lightning, Sky Lightning Pillars, Dash Arcs, Causal Tethers & Superconduct Arcs
 * in ONE single DrawCall with 0 runtime BufferGeometry / Material / Mesh allocations!
 */
export class DynamicBeamPool {
  public readonly mesh: THREE.Mesh;
  private geometry: THREE.BufferGeometry;
  private material: THREE.ShaderMaterial;
  private positions: Float32Array;
  private uvs: Float32Array;
  private colors: Float32Array;
  private alphas: Float32Array;

  private segActive: Uint8Array;
  private segLife: Float32Array;
  private segMaxLife: Float32Array;
  private segPhase: Float32Array;
  private segOpacity: Float32Array;

  private cursor = 0;
  private elapsed = 0;
  private camX = BEAM_CAM_X;
  private camY = BEAM_CAM_Y;
  private camZ = BEAM_CAM_Z;
  private geomDirty = false;
  private colorDirty = false;
  private alphaDirty = false;
  private tmpColor = new THREE.Color();

  /** VFX-03: Align 3D energy beams with active landscape or 9:16 rotated portrait camera direction. */
  public setViewDir(x: number, y: number, z: number): void {
    const len = Math.hypot(x, y, z);
    if (len < 0.001) return;
    this.camX = x / len;
    this.camY = y / len;
    this.camZ = z / len;
  }

  constructor() {
    this.positions = new Float32Array(MAX_BEAM_SEGS * 6 * 3);
    this.uvs = new Float32Array(MAX_BEAM_SEGS * 6 * 2);
    this.colors = new Float32Array(MAX_BEAM_SEGS * 6 * 3);
    this.alphas = new Float32Array(MAX_BEAM_SEGS * 6);

    this.segActive = new Uint8Array(MAX_BEAM_SEGS);
    this.segLife = new Float32Array(MAX_BEAM_SEGS);
    this.segMaxLife = new Float32Array(MAX_BEAM_SEGS);
    this.segPhase = new Float32Array(MAX_BEAM_SEGS);
    this.segOpacity = new Float32Array(MAX_BEAM_SEGS);

    // Pre-bake UVs: u in [0.18..0.52] keeps bolt ends incandescent while v in [0..1] drives feathered ribbon core!
    for (let s = 0; s < MAX_BEAM_SEGS; s++) {
      const u = s * 12;
      this.uvs[u] = 0.18;
      this.uvs[u + 1] = 0.0;
      this.uvs[u + 2] = 0.18;
      this.uvs[u + 3] = 1.0;
      this.uvs[u + 4] = 0.52;
      this.uvs[u + 5] = 0.0;
      this.uvs[u + 6] = 0.18;
      this.uvs[u + 7] = 1.0;
      this.uvs[u + 8] = 0.52;
      this.uvs[u + 9] = 1.0;
      this.uvs[u + 10] = 0.52;
      this.uvs[u + 11] = 0.0;
    }

    this.geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(this.colors, 3);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    const alphaAttr = new THREE.BufferAttribute(this.alphas, 1);
    alphaAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry.setAttribute('position', posAttr);
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(this.uvs, 2));
    this.geometry.setAttribute('aColor', colAttr);
    this.geometry.setAttribute('aAlpha', alphaAttr);

    this.material = createEnergyRibbonShaderMaterial('lightning');
    this.material.uniforms.uOpacity.value = 1.05;

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 17;
  }

  private addSegment(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    halfW: number,
    r: number,
    g: number,
    b: number,
    duration: number,
    opacity = 0.96,
    phase = 0
  ): void {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.03) return;

    // Cross segment direction with active camera direction for crisp billboard perpendicular (landscape & 9:16 portrait!)
    let sx = dy * this.camZ - dz * this.camY;
    let sy = dz * this.camX - dx * this.camZ;
    let sz = dx * this.camY - dy * this.camX;
    let sLen = Math.hypot(sx, sy, sz);
    if (sLen < 0.001) {
      sx = 1;
      sy = 0;
      sz = 0;
      sLen = 1;
    }
    const scale = halfW / sLen;
    sx *= scale;
    sy *= scale;
    sz *= scale;

    const slot = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_BEAM_SEGS;

    this.segActive[slot] = 1;
    this.segLife[slot] = 0;
    this.segMaxLife[slot] = Math.max(0.08, duration);
    this.segPhase[slot] = phase;
    this.segOpacity[slot] = opacity;

    const p = slot * 18;
    const pos = this.positions;
    // Tri 1: AL, AR, BL
    pos[p] = ax - sx;
    pos[p + 1] = ay - sy;
    pos[p + 2] = az - sz;
    pos[p + 3] = ax + sx;
    pos[p + 4] = ay + sy;
    pos[p + 5] = az + sz;
    pos[p + 6] = bx - sx;
    pos[p + 7] = by - sy;
    pos[p + 8] = bz - sz;
    // Tri 2: AR, BR, BL
    pos[p + 9] = ax + sx;
    pos[p + 10] = ay + sy;
    pos[p + 11] = az + sz;
    pos[p + 12] = bx + sx;
    pos[p + 13] = by + sy;
    pos[p + 14] = bz + sz;
    pos[p + 15] = bx - sx;
    pos[p + 16] = by - sy;
    pos[p + 17] = bz - sz;

    const col = this.colors;
    for (let k = 0; k < 6; k++) {
      const cOff = p + k * 3;
      col[cOff] = r;
      col[cOff + 1] = g;
      col[cOff + 2] = b;
    }

    const aOff = slot * 6;
    for (let k = 0; k < 6; k++) {
      this.alphas[aOff + k] = opacity;
    }

    this.geomDirty = true;
    this.colorDirty = true;
    this.alphaDirty = true;
  }

  public spawnPolyline(
    points: THREE.Vector3[],
    colorHex: number,
    width = 0.56,
    duration = 0.3,
    addForks = false
  ): void {
    if (points.length < 2) return;
    this.tmpColor.setHex(colorHex);
    const r = this.tmpColor.r;
    const g = this.tmpColor.g;
    const b = this.tmpColor.b;
    const halfW = width * 0.5;
    const basePhase = Math.random() * 6.28;

    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const bPt = points[i + 1];
      this.addSegment(a.x, a.y, a.z, bPt.x, bPt.y, bPt.z, halfW, r, g, b, duration, 0.96, basePhase + i * 0.4);
      if (addForks && i > 0 && i % 2 === 1 && points.length >= 3) {
        const fx = a.x + (Math.random() - 0.5) * 2.4;
        const fy = Math.max(0.25, a.y + (Math.random() - 0.4) * 1.6);
        const fz = a.z + (Math.random() - 0.5) * 2.4;
        this.addSegment(a.x, a.y, a.z, fx, fy, fz, halfW * 0.58, r, g, b, duration * 0.85, 0.78, basePhase + i);
      }
    }
  }

  public spawnFlatArcChain(
    coords: { x: number; z: number }[],
    y: number,
    colorHex: number,
    width = 0.58,
    duration = 0.34,
    pointCount?: number
  ): void {
    const len = pointCount !== undefined ? Math.min(pointCount, coords.length) : coords.length;
    if (len < 2) return;
    this.tmpColor.setHex(colorHex);
    const r = this.tmpColor.r;
    const g = this.tmpColor.g;
    const b = this.tmpColor.b;
    const halfW = width * 0.5;
    const phase = Math.random() * 6.28;

    for (let i = 0; i < len - 1; i++) {
      const a = coords[i];
      const bPt = coords[i + 1];
      const mx = (a.x + bPt.x) * 0.5 + (Math.random() - 0.5) * 0.9;
      const my = y + 0.55 + Math.random() * 0.45;
      const mz = (a.z + bPt.z) * 0.5 + (Math.random() - 0.5) * 0.9;
      this.addSegment(a.x, y, a.z, mx, my, mz, halfW, r, g, b, duration, 0.96, phase + i * 0.5);
      this.addSegment(mx, my, mz, bPt.x, y, bPt.z, halfW, r, g, b, duration, 0.96, phase + i * 0.5 + 0.2);
    }
  }

  public spawnSkyBolt(x: number, z: number, colorHex = 0xe879f9, duration = 0.32): void {
    this.tmpColor.setHex(colorHex);
    const r = this.tmpColor.r;
    const g = this.tmpColor.g;
    const b = this.tmpColor.b;
    const phase = Math.random() * 6.28;

    const x0 = x + (Math.random() - 0.5) * 2.0;
    const z0 = z + (Math.random() - 0.5) * 1.4;
    const x1 = x + (Math.random() - 0.5) * 1.4;
    const z1 = z + (Math.random() - 0.5) * 1.2;
    const x2 = x + (Math.random() - 0.5) * 0.9;
    const z2 = z + (Math.random() - 0.5) * 0.9;
    const x3 = x + (Math.random() - 0.5) * 0.45;
    const z3 = z + (Math.random() - 0.5) * 0.45;

    this.addSegment(x0, 22.0, z0, x1, 14.4, z1, 0.56, r, g, b, duration, 1.0, phase);
    this.addSegment(x1, 14.4, z1, x2, 7.5, z2, 0.52, r, g, b, duration, 1.0, phase + 0.3);
    this.addSegment(x2, 7.5, z2, x3, 2.7, z3, 0.48, r, g, b, duration, 1.0, phase + 0.6);
    this.addSegment(x3, 2.7, z3, x, 0.22, z, 0.46, r, g, b, duration, 1.0, phase + 0.9);
    // Two jagged electric forks branching down off the pillar
    this.addSegment(x1, 14.4, z1, x1 + (Math.random() - 0.5) * 3.8, 9.6, z1 + (Math.random() - 0.5) * 3.2, 0.28, r, g, b, duration * 0.85, 0.8, phase + 1.2);
    this.addSegment(x2, 7.5, z2, x2 + (Math.random() - 0.5) * 3.4, 3.6, z2 + (Math.random() - 0.5) * 3.0, 0.26, r, g, b, duration * 0.85, 0.8, phase + 1.5);
  }

  public spawnTether(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    colorHex: number,
    arcHeight = 1.6,
    width = 0.44,
    duration = 0.32
  ): void {
    this.tmpColor.setHex(colorHex);
    const r = this.tmpColor.r;
    const g = this.tmpColor.g;
    const b = this.tmpColor.b;
    const halfW = width * 0.5;
    const phase = Math.random() * 6.28;
    const segs = 5;

    let px = x0;
    let py = y0;
    let pz = z0;
    for (let i = 1; i <= segs; i++) {
      const t = i / segs;
      const nx = x0 + (x1 - x0) * t;
      const ny = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * arcHeight;
      const nz = z0 + (z1 - z0) * t;
      this.addSegment(px, py, pz, nx, ny, nz, halfW, r, g, b, duration, 0.94, phase + i * 0.3);
      px = nx;
      py = ny;
      pz = nz;
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;
    this.material.uniforms.uTime.value = this.elapsed;

    let anyUpdated = false;
    for (let s = 0; s < MAX_BEAM_SEGS; s++) {
      if (!this.segActive[s]) continue;
      this.segLife[s] += dt;
      const prog = this.segLife[s] / this.segMaxLife[s];
      const aOff = s * 6;
      if (prog >= 1) {
        this.segActive[s] = 0;
        for (let k = 0; k < 6; k++) this.alphas[aOff + k] = 0;
      } else {
        const flicker = 0.74 + 0.26 * Math.sin(prog * 38 + this.segPhase[s]);
        const alpha = (1 - prog * prog) * this.segOpacity[s] * flicker;
        for (let k = 0; k < 6; k++) this.alphas[aOff + k] = alpha;
      }
      anyUpdated = true;
    }

    if (this.geomDirty) {
      (this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      this.geomDirty = false;
    }
    if (this.colorDirty) {
      (this.geometry.getAttribute('aColor') as THREE.BufferAttribute).needsUpdate = true;
      this.colorDirty = false;
    }
    if (this.alphaDirty || anyUpdated) {
      (this.geometry.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
      this.alphaDirty = false;
    }
  }

  public clear(): void {
    this.segActive.fill(0);
    this.alphas.fill(0);
    (this.geometry.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

const MAX_INSTANCED_SHOCKWAVES = 16;

/**
 * Zero-GC Single-DrawCall Instanced Shockwave Pool:
 * Up to 16 simultaneous hollow dual-ring elemental shockwaves rendered in 1 DrawCall
 * with 0 RingGeometry allocations and 0 disposals during combat!
 */
export class InstancedShockwavePool {
  public readonly mesh: THREE.InstancedMesh;
  private geometry: THREE.PlaneGeometry;
  private material: THREE.ShaderMaterial;
  private colors: Float32Array;
  private progresses: Float32Array;
  private colorAttr: THREE.InstancedBufferAttribute;
  private progressAttr: THREE.InstancedBufferAttribute;

  private active: Uint8Array;
  private posX: Float32Array;
  private posZ: Float32Array;
  private maxRadius: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;

  private cursor = 0;
  private dummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();

  constructor() {
    this.geometry = new THREE.PlaneGeometry(2, 2);
    this.geometry.rotateX(-Math.PI / 2);

    this.colors = new Float32Array(MAX_INSTANCED_SHOCKWAVES * 3);
    this.progresses = new Float32Array(MAX_INSTANCED_SHOCKWAVES);
    this.colorAttr = new THREE.InstancedBufferAttribute(this.colors, 3);
    this.colorAttr.setUsage(THREE.DynamicDrawUsage);
    this.progressAttr = new THREE.InstancedBufferAttribute(this.progresses, 1);
    this.progressAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('aColor', this.colorAttr);
    this.geometry.setAttribute('aProgress', this.progressAttr);

    this.material = createInstancedShockwaveShaderMaterial();
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, MAX_INSTANCED_SHOCKWAVES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 15;

    this.active = new Uint8Array(MAX_INSTANCED_SHOCKWAVES);
    this.posX = new Float32Array(MAX_INSTANCED_SHOCKWAVES);
    this.posZ = new Float32Array(MAX_INSTANCED_SHOCKWAVES);
    this.maxRadius = new Float32Array(MAX_INSTANCED_SHOCKWAVES);
    this.life = new Float32Array(MAX_INSTANCED_SHOCKWAVES);
    this.maxLife = new Float32Array(MAX_INSTANCED_SHOCKWAVES);

    this.clear();
  }

  public spawn(x: number, z: number, maxRadius: number, colorHex: number, duration = 0.4): void {
    let slot = -1;
    for (let i = 0; i < MAX_INSTANCED_SHOCKWAVES; i++) {
      if (!this.active[i]) {
        slot = i;
        break;
      }
    }
    if (slot === -1) {
      slot = this.cursor;
      this.cursor = (this.cursor + 1) % MAX_INSTANCED_SHOCKWAVES;
    }

    this.active[slot] = 1;
    this.posX[slot] = x;
    this.posZ[slot] = z;
    this.maxRadius[slot] = maxRadius;
    this.life[slot] = 0;
    this.maxLife[slot] = Math.max(0.14, duration);

    this.tmpColor.setHex(colorHex);
    const c3 = slot * 3;
    this.colors[c3] = this.tmpColor.r;
    this.colors[c3 + 1] = this.tmpColor.g;
    this.colors[c3 + 2] = this.tmpColor.b;
    this.progresses[slot] = 0.01;
    this.colorAttr.needsUpdate = true;
    this.progressAttr.needsUpdate = true;
  }

  public update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < MAX_INSTANCED_SHOCKWAVES; i++) {
      if (!this.active[i]) continue;
      dirty = true;
      this.life[i] += dt;
      const prog = this.life[i] / this.maxLife[i];
      if (prog >= 1) {
        this.active[i] = 0;
        this.progresses[i] = 0;
        this.dummy.position.set(0, -60, 0);
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
      } else {
        const ease = 1 - (1 - prog) * (1 - prog);
        const r = 0.45 + ease * this.maxRadius[i];
        this.progresses[i] = Math.max(0.01, prog);
        this.dummy.position.set(this.posX[i], 0.16 + i * 0.002, this.posZ[i]);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(r, 1, r);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
      }
    }
    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.progressAttr.needsUpdate = true;
    }
  }

  public clear(): void {
    this.active.fill(0);
    this.progresses.fill(0);
    this.dummy.position.set(0, -60, 0);
    this.dummy.rotation.set(0, 0, 0);
    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    for (let i = 0; i < MAX_INSTANCED_SHOCKWAVES; i++) {
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.progressAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}

// ==================== 18. FIELD ENCOUNTER PROPS (QI GATHERING NODE & IMMORTAL TREASURE CHEST) ====================

export interface QiNodeUserData {
  outerSeal: THREE.Mesh;
  progressDisc: THREE.Mesh;
  pillarAura: THREE.Mesh;
  pillarCore: THREE.Mesh;
  progressMat: THREE.MeshBasicMaterial;
  auraMat: THREE.MeshBasicMaterial;
}

/**
 * ⛩️ 聚灵阵眼 (Qi Gathering Capture Node): golden Daoist capture circle + radial fill disc
 * + rising celestial qi pillar (built entirely from shared unit primitives -> zero geometry leak!).
 */
export function buildQiNodeMesh(radius = 3.2): THREE.Group {
  const group = new THREE.Group();
  const plane = getUnitPlane();
  const cyl = getUnitCyl();

  const outerSeal = new THREE.Mesh(
    plane,
    new THREE.MeshBasicMaterial({
      map: getCachedBaguaTexture('#fde047'),
      color: 0xfde047,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  outerSeal.rotation.x = -Math.PI / 2;
  outerSeal.position.y = 0.12;
  outerSeal.scale.set(radius * 2.1, radius * 2.1, 1);
  group.add(outerSeal);

  const progressMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const progressDisc = new THREE.Mesh(getUnitCircle(), progressMat);
  progressDisc.rotation.x = -Math.PI / 2;
  progressDisc.position.y = 0.1;
  progressDisc.scale.setScalar(0.1);
  group.add(progressDisc);

  const auraMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const pillarAura = new THREE.Mesh(cyl, auraMat);
  pillarAura.position.y = 3.8;
  pillarAura.scale.set(radius * 0.38, 7.6, radius * 0.38);
  group.add(pillarAura);

  const pillarCore = new THREE.Mesh(
    cyl,
    new THREE.MeshBasicMaterial({
      color: 0xfffbeb,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  pillarCore.position.y = 3.6;
  pillarCore.scale.set(0.16, 7.2, 0.16);
  group.add(pillarCore);

  group.renderOrder = 14;
  group.userData.vfx = {
    outerSeal,
    progressDisc,
    pillarAura,
    pillarCore,
    progressMat,
    auraMat,
  } satisfies QiNodeUserData;

  return group;
}

export function updateQiNodeMesh(
  group: THREE.Group,
  radius: number,
  progress: number,
  elapsed: number,
  dt: number
): void {
  const data = group.userData.vfx as QiNodeUserData | undefined;
  if (!data) return;
  const capturing = progress > 0.01;
  data.outerSeal.rotation.z += dt * (capturing ? 3.2 : 1.1);
  const fillR = Math.max(0.12, Math.min(1, progress) * radius * 0.94);
  data.progressDisc.scale.setScalar(fillR);
  data.progressMat.color.setHex(capturing ? 0x7ef9ff : 0xfde047);
  data.progressMat.opacity = capturing ? 0.34 + Math.sin(elapsed * 12) * 0.08 : 0.14;
  const pulse = 0.9 + Math.sin(elapsed * 6) * 0.15;
  data.pillarAura.scale.set(radius * 0.36 * pulse, 7.6, radius * 0.36 * pulse);
  data.auraMat.opacity = capturing ? 0.36 : 0.2;
}

export interface TreasureChestUserData {
  chestBody: THREE.Mesh;
  beacon: THREE.Mesh;
  floorSeal: THREE.Mesh;
}

/**
 * 🎁 仙宝灵匣 (Immortal Treasure Chest): hovering golden-jade faceted reliquary + sky beacon + rune halo!
 */
export function buildTreasureChestMesh(): THREE.Group {
  const group = new THREE.Group();
  const plane = getUnitPlane();
  const cyl = getUnitCyl();

  const floorSeal = new THREE.Mesh(
    plane,
    new THREE.MeshBasicMaterial({
      map: getCachedSwordSealTexture('#fde047'),
      color: 0xfde047,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  floorSeal.rotation.x = -Math.PI / 2;
  floorSeal.position.y = 0.12;
  floorSeal.scale.set(3.2, 3.2, 1);
  group.add(floorSeal);

  const beacon = new THREE.Mesh(
    cyl,
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  beacon.position.y = 4.2;
  beacon.scale.set(0.55, 8.4, 0.55);
  group.add(beacon);

  // Merged jade-gold reliquary orb & gold trim (1 DrawCall!)
  const chestParts: MergeGeoPart[] = [
    {
      geo: new THREE.BoxGeometry(0.95, 0.68, 0.72),
      matrix: makePartMatrix(0, 0, 0),
      colorHex: 0x0f766e,
    },
    {
      geo: new THREE.BoxGeometry(1.04, 0.18, 0.8),
      matrix: makePartMatrix(0, 0.32, 0),
      colorHex: 0xfde047,
    },
    {
      geo: getUnitOcta(),
      matrix: makePartMatrix(0, 0.62, 0, 0, 0, 0, 0.28, 0.36, 0.28),
      colorHex: 0x7ef9ff,
    },
  ];
  const chestBody = new THREE.Mesh(
    mergeVfxParts(chestParts, true),
    new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true })
  );
  chestBody.position.y = 1.05;
  group.add(chestBody);

  group.renderOrder = 15;
  group.userData.vfx = { chestBody, beacon, floorSeal } satisfies TreasureChestUserData;
  return group;
}

export function updateTreasureChestMesh(group: THREE.Group, elapsed: number, dt: number): void {
  const data = group.userData.vfx as TreasureChestUserData | undefined;
  if (!data) return;
  data.chestBody.rotation.y += dt * 2.2;
  data.chestBody.position.y = 1.05 + Math.sin(elapsed * 4.5) * 0.2;
  data.floorSeal.rotation.z += dt * 1.8;
  const pulse = 0.85 + Math.sin(elapsed * 7) * 0.2;
  data.beacon.scale.set(0.52 * pulse, 8.4, 0.52 * pulse);
}
