import * as THREE from 'three';
import { mergeNonIndexedGeometries } from './vfxGeometry';

// =============================================================================
// SMOOTH HIGH-DENSITY SCULPTED 3D ASSET BUILDERS (PBR-UV + SMOOTH NORMALS)
// =============================================================================

/**
 * Builds a smooth, tapered, parallel-transport organic tube along a Catmull-Rom 3D curve.
 * Indexed prior to normal calculation so shading is 100% silky smooth (ZERO polygon facets!).
 */
function buildTaperedSplineTube(
  points: [number, number, number][],
  rStart: number,
  rEnd: number,
  tubularSegs: number,
  radialSegs: number,
  options?: {
    scaleY?: number;
    scaleZ?: number;
    taperPow?: number;
    uvRepeatV?: number;
    capTip?: boolean;
  }
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const scaleY = options?.scaleY ?? 1.0;
  const scaleZ = options?.scaleZ ?? 1.0;
  const taperPow = options?.taperPow ?? 0.85;
  const uvRepeatV = options?.uvRepeatV ?? 1.0;
  const capTip = options?.capTip ?? true;

  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const rings = tubularSegs + 1;
  const cols = radialSegs + 1;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const nVec = new THREE.Vector3();
  const bVec = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, pt);
    nVec.copy(frames.normals[i]);
    bVec.copy(frames.binormals[i]);

    const rad = Math.max(0.004, THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, taperPow)));
    for (let j = 0; j <= radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const ca = Math.cos(a) * rad * scaleY;
      const sa = Math.sin(a) * rad * scaleZ;
      positions.push(
        pt.x + nVec.x * ca + bVec.x * sa,
        pt.y + nVec.y * ca + bVec.y * sa,
        pt.z + nVec.z * ca + bVec.z * sa
      );
      uvs.push(j / radialSegs, t * uvRepeatV);
    }
  }

  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, d, c, a, c, b);
    }
  }

  if (capTip) {
    const tipIdx = positions.length / 3;
    const tipPt = curve.getPointAt(1);
    const tipTan = curve.getTangentAt(1);
    positions.push(
      tipPt.x + tipTan.x * Math.max(0.02, rEnd * 1.4),
      tipPt.y + tipTan.y * Math.max(0.02, rEnd * 1.4),
      tipPt.z + tipTan.z * Math.max(0.02, rEnd * 1.4)
    );
    uvs.push(0.5, uvRepeatV);
    const lastRingStart = tubularSegs * cols;
    for (let j = 0; j < radialSegs; j++) {
      indices.push(lastRingStart + j, lastRingStart + j + 1, tipIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals(); // Silky smooth interpolated normals across shared vertices!
  return geo;
}

/**
 * Helper: Builds a sharp, crisp multi-station 8-faceted Chinese Jian blade (intentional hard metallic bevels
 * on cutting edges + recessed fuller + clean longitudinal PBR UVs for Damascus/Yunlei engraved reliefs!).
 */
interface JianStation {
  x: number;
  edgeW: number;
  ridgeW: number;
  ridgeH: number;
  fullerH: number;
  vUv: number;
}

function buildFacetedJianBlade(stations: JianStation[], tipX: number): THREE.BufferGeometry {
  const getRing = (st: JianStation): [number, number, number][] => [
    [st.x, st.fullerH, 0],
    [st.x, st.ridgeH, st.ridgeW],
    [st.x, 0, st.edgeW],
    [st.x, -st.ridgeH * 0.92, st.ridgeW],
    [st.x, -st.fullerH * 0.88, 0],
    [st.x, -st.ridgeH * 0.92, -st.ridgeW],
    [st.x, 0, -st.edgeW],
    [st.x, st.ridgeH, -st.ridgeW],
  ];

  const bVerts: number[] = [];
  const bUvs: number[] = [];
  const rings = stations.map(getRing);

  for (let r = 0; r < rings.length - 1; r++) {
    const a = rings[r];
    const b = rings[r + 1];
    const va = stations[r].vUv;
    const vb = stations[r + 1].vUv;
    for (let k = 0; k < 8; k++) {
      const kn = (k + 1) % 8;
      const ua = k / 8;
      const ub = (k + 1) / 8;
      // Outward CCW along +X: (a[k], a[kn], b[kn]) & (a[k], b[kn], b[k])
      bVerts.push(...a[k], ...a[kn], ...b[kn], ...a[k], ...b[kn], ...b[k]);
      bUvs.push(ua, va, ub, va, ub, vb, ua, va, ub, vb, ua, vb);
    }
  }

  const tip: [number, number, number] = [tipX, 0, 0];
  const lastRing = rings[rings.length - 1];
  const vLast = stations[stations.length - 1].vUv;
  for (let k = 0; k < 8; k++) {
    const kn = (k + 1) % 8;
    bVerts.push(...lastRing[k], ...lastRing[kn], ...tip);
    bUvs.push(k / 8, vLast, (k + 1) / 8, vLast, 0.5, vLast + 0.35);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(bVerts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(bUvs, 2));
  geo.computeVertexNormals(); // Sharp razor blade bevels!
  return geo;
}

// =============================================================================
// 1. HIGH-RES SCULPTED HERO HAN-JIAN SWORD (高精雕塑八面汉剑 · PBR 1 DC)
// =============================================================================

let cachedHeroHanJianGeo: THREE.BufferGeometry | null = null;

/**
 * Helper: Builds a sharp, faceted octagonal beveled block/housing (zero bloated spheres/cylinders!).
 */
function buildOctaGuardHousing(
  lenX: number,
  heightY: number,
  widthZ: number,
  centerX: number
): THREE.BufferGeometry {
  const halfX = lenX * 0.5;
  const stations: [number, number, number][] = [
    [centerX - halfX, heightY * 0.58, widthZ * 0.68],
    [centerX - halfX * 0.35, heightY, widthZ],
    [centerX + halfX * 0.35, heightY * 0.92, widthZ * 1.06],
    [centerX + halfX, heightY * 0.52, widthZ * 0.62],
  ];
  const verts: number[] = [];
  const uvs: number[] = [];
  const makeRing = ([x, hy, wz]: [number, number, number]): [number, number, number][] => [
    [x, hy, 0],
    [x, hy * 0.68, wz * 0.68],
    [x, 0, wz],
    [x, -hy * 0.68, wz * 0.68],
    [x, -hy, 0],
    [x, -hy * 0.68, -wz * 0.68],
    [x, 0, -wz],
    [x, hy * 0.68, -wz * 0.68],
  ];
  const rings = stations.map(makeRing);
  for (let r = 0; r < rings.length - 1; r++) {
    const a = rings[r];
    const b = rings[r + 1];
    const va = r / (rings.length - 1);
    const vb = (r + 1) / (rings.length - 1);
    for (let k = 0; k < 8; k++) {
      const kn = (k + 1) % 8;
      const ua = k / 8;
      const ub = (k + 1) / 8;
      verts.push(...a[k], ...a[kn], ...b[kn], ...a[k], ...b[kn], ...b[k]);
      uvs.push(ua, va, ub, va, ub, vb, ua, va, ub, vb, ua, vb);
    }
  }
  const backCap: [number, number, number] = [centerX - halfX * 1.15, 0, 0];
  const frontCap: [number, number, number] = [centerX + halfX * 1.15, 0, 0];
  for (let k = 0; k < 8; k++) {
    const kn = (k + 1) % 8;
    verts.push(...rings[0][kn], ...rings[0][k], ...backCap);
    uvs.push(0.5, 0, 0.5, 0, 0.5, 0);
    verts.push(...rings[rings.length - 1][k], ...rings[rings.length - 1][kn], ...frontCap);
    uvs.push(0.5, 1, 0.5, 1, 0.5, 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * High-Density Sculpted Hero Chinese Han-Jian (~1,350 tris, 1 DC, full PBR UVs):
 *  - Slender, razor-sharp 8-faceted immortal blade (elongated Xianxia proportions!)
 *  - Chiseled octagonal Taotie collar housing (ZERO round spheres!) + swept crane-wing crossguard
 *  - Tapered octagonal hilt & sculpted hollow Han bronze ringed pommel (`环首剑首`)
 */
export function createHeroHanJianGeometry(): THREE.BufferGeometry {
  if (cachedHeroHanJianGeo) return cachedHeroHanJianGeo;

  const parts: THREE.BufferGeometry[] = [];

  // 1. Slender Razor 8-Faceted Immortal Han-Jian Blade (x: -0.30 -> +2.58 — graceful elongated Xianxia profile!)
  parts.push(
    buildFacetedJianBlade(
      [
        { x: -0.30, edgeW: 0.158, ridgeW: 0.062, ridgeH: 0.062, fullerH: 0.036, vUv: 0.0 },
        { x: 0.08, edgeW: 0.128, ridgeW: 0.052, ridgeH: 0.056, fullerH: 0.030, vUv: 0.25 },
        { x: 0.56, edgeW: 0.152, ridgeW: 0.058, ridgeH: 0.058, fullerH: 0.034, vUv: 0.62 },
        { x: 1.42, edgeW: 0.132, ridgeW: 0.048, ridgeH: 0.050, fullerH: 0.032, vUv: 1.25 },
        { x: 2.02, edgeW: 0.084, ridgeW: 0.028, ridgeH: 0.034, fullerH: 0.034, vUv: 1.68 },
      ],
      2.58
    )
  );

  // 2. Chiseled Octagonal Taotie Collar + Swept Crane-Wing Bronze Crossguard (zero bloated balls!)
  parts.push(buildOctaGuardHousing(0.42, 0.105, 0.21, -0.32));

  for (const side of [-1, 1]) {
    // Sleek forward-sweeping crane-wing guard blade
    parts.push(
      buildTaperedSplineTube(
        [
          [-0.42, 0.01, side * 0.08],
          [-0.38, 0.035, side * 0.28],
          [-0.22, 0.045, side * 0.48],
          [0.02, 0.025, side * 0.64],
          [0.20, 0.01, side * 0.68],
        ],
        0.058,
        0.012,
        12,
        8,
        { scaleY: 0.56, scaleZ: 1.2 }
      )
    );
    // Sharp backward-sweeping swallowtail cloud spur
    parts.push(
      buildTaperedSplineTube(
        [
          [-0.42, 0.0, side * 0.16],
          [-0.54, 0.01, side * 0.30],
          [-0.66, 0.0, side * 0.24],
        ],
        0.040,
        0.010,
        8,
        8,
        { scaleY: 0.6 }
      )
    );
  }

  // 3. Tapered Octagonal Cord-Wrapped Hilt (clean silhouette, zero candy-ring bloat!)
  const hiltCore = new THREE.CylinderGeometry(0.044, 0.056, 0.66, 8);
  hiltCore.rotateZ(Math.PI / 2);
  hiltCore.scale(1.0, 0.78, 1.15);
  hiltCore.translate(-0.74, 0, 0);
  parts.push(hiltCore);

  // Subtle gilded collar ferrule at hilt ends
  for (const hx of [-0.48, -0.96]) {
    const fer = new THREE.CylinderGeometry(0.062, 0.062, 0.055, 8);
    fer.rotateZ(Math.PI / 2);
    fer.scale(1.0, 0.78, 1.18);
    fer.translate(hx, 0, 0);
    parts.push(fer);
  }

  // 4. Sculpted Hollow Bronze Ringed Pommel (`汉环首剑首`)
  const pommelRing = new THREE.TorusGeometry(0.11, 0.026, 8, 20);
  pommelRing.rotateX(Math.PI / 2);
  pommelRing.translate(-1.12, 0, 0);
  parts.push(pommelRing);

  cachedHeroHanJianGeo = mergeNonIndexedGeometries(parts, true);
  cachedHeroHanJianGeo.userData.shared = true;
  return cachedHeroHanJianGeo;
}

// =============================================================================
// 2. MONUMENTAL HERO GRAND SWORD ASSET (太古破空巨剑 · PBR ~2,400 TRIS · 1 DC)
// =============================================================================

let cachedGrandSwordGeo: THREE.BufferGeometry | null = null;

/**
 * 1 DC High-Density Sculpted Monumental Chinese Immortal Greatsword (`破空巨剑 · 太古斩仙剑`) aligned along +X:
 *  - Elongated 7.4m 8-faceted ritual broad blade with pinched waist, chiseled shoulders & deep carved fuller
 *  - Angular faceted Taotie guard housing + double-tier swept dragon-wing bronze arms (ZERO spheres or bead rings!)
 *  - Tapered octagonal heavy grip & hollow sculpted bronze ring pommel with faceted floating diamond crystal
 */
export function createMonumentalGrandSwordGeometry(): THREE.BufferGeometry {
  if (cachedGrandSwordGeo) return cachedGrandSwordGeo;

  const parts: THREE.BufferGeometry[] = [];

  // 1. Elongated 7.4m Multi-Station 8-Faceted Xianxia Greatsword Blade (x: -1.02 -> +5.65)
  parts.push(
    buildFacetedJianBlade(
      [
        { x: -1.02, edgeW: 0.56, ridgeW: 0.23, ridgeH: 0.23, fullerH: 0.12, vUv: 0.0 }, // Heavy ritual collar
        { x: -0.28, edgeW: 0.42, ridgeW: 0.18, ridgeH: 0.19, fullerH: 0.095, vUv: 0.34 }, // Pinched sword waist
        { x: 0.48, edgeW: 0.64, ridgeW: 0.24, ridgeH: 0.24, fullerH: 0.115, vUv: 0.72 }, // Serrated shoulder flare
        { x: 1.75, edgeW: 0.55, ridgeW: 0.21, ridgeH: 0.21, fullerH: 0.105, vUv: 1.30 }, // Mid broad blade
        { x: 3.35, edgeW: 0.44, ridgeW: 0.16, ridgeH: 0.16, fullerH: 0.095, vUv: 2.02 }, // Sweeping taper
        { x: 4.48, edgeW: 0.27, ridgeW: 0.095, ridgeH: 0.115, fullerH: 0.115, vUv: 2.55 }, // Razor spear convergence
      ],
      5.65
    )
  );

  // 2. Chiseled Angular Octagonal Taotie Guard Housing + Floating Diamond Heart Gem (ZERO bloated spheres!)
  parts.push(buildOctaGuardHousing(1.22, 0.30, 0.64, -1.0));

  const heartGem = new THREE.OctahedronGeometry(0.24, 0);
  heartGem.scale(1.65, 0.88, 0.95);
  heartGem.translate(-0.98, 0.16, 0);
  parts.push(heartGem);

  for (const side of [-1, 1]) {
    // Primary sweeping celestial dragon-wing guard blade arm (wide majestic 2.15m half-span!)
    parts.push(
      buildTaperedSplineTube(
        [
          [-1.12, 0.02, side * 0.24],
          [-1.08, 0.08, side * 0.86],
          [-0.70, 0.14, side * 1.52],
          [-0.08, 0.11, side * 1.98],
          [0.52, 0.05, side * 2.16],
        ],
        0.21,
        0.036,
        16,
        10,
        { scaleY: 0.52, scaleZ: 1.22, uvRepeatV: 1.5 }
      )
    );
    // Secondary rear swept swallowtail guard spur
    parts.push(
      buildTaperedSplineTube(
        [
          [-1.18, 0.0, side * 0.46],
          [-1.56, 0.04, side * 1.04],
          [-1.94, 0.02, side * 0.94],
        ],
        0.135,
        0.028,
        10,
        8,
        { scaleY: 0.58 }
      )
    );
    // Inner blade-hugging shoulder talon brace
    parts.push(
      buildTaperedSplineTube(
        [
          [-0.82, 0.0, side * 0.40],
          [-0.14, 0.04, side * 0.68],
          [0.54, 0.02, side * 0.74],
        ],
        0.095,
        0.024,
        10,
        8,
        { scaleY: 0.62 }
      )
    );
  }

  // 3. Tapered Octagonal Heavy Bronze Hilt + 3 Chiseled Collar Ferrules (zero bloated Torus bead stack!)
  const hiltCore = new THREE.CylinderGeometry(0.14, 0.175, 1.58, 8);
  hiltCore.rotateZ(Math.PI / 2);
  hiltCore.scale(1.0, 0.78, 1.15);
  hiltCore.translate(-1.92, 0, 0);
  parts.push(hiltCore);

  for (const hx of [-1.42, -1.94, -2.50]) {
    const ferrule = new THREE.CylinderGeometry(0.20, 0.20, 0.12, 8);
    ferrule.rotateZ(Math.PI / 2);
    ferrule.scale(1.0, 0.78, 1.18);
    ferrule.translate(hx, 0, 0);
    parts.push(ferrule);
  }

  // 4. Sculpted Hollow Bronze Ringed Pommel + Sharp Floating Diamond Spirit Pearl
  const pommelRing = new THREE.TorusGeometry(0.36, 0.088, 10, 24);
  pommelRing.rotateX(Math.PI / 2);
  pommelRing.translate(-3.04, 0, 0);
  parts.push(pommelRing);

  const pommelCrystal = new THREE.OctahedronGeometry(0.16, 0);
  pommelCrystal.scale(1.35, 0.85, 0.95);
  pommelCrystal.translate(-3.04, 0, 0);
  parts.push(pommelCrystal);

  cachedGrandSwordGeo = mergeNonIndexedGeometries(parts, true);
  cachedGrandSwordGeo.userData.shared = true;
  return cachedGrandSwordGeo;
}

/**
 * 1 DC High-Segment Swept Painterly Calligraphy Sword-Qi Crescent Wings flanking the Grand Sword
 */
export function createGrandSwordQiWingsGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const segs = 22;

  for (const side of [-1, 1]) {
    const verts: number[] = [];
    const uvs: number[] = [];
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const buildEdge = (t: number): [[number, number, number], [number, number, number]] => {
        const x = 0.85 - t * 4.75;
        const zInner = side * (0.56 + Math.sin(t * Math.PI * 0.72) * 1.24 + t * 0.42);
        const w = (0.48 + Math.sin(t * Math.PI) * 1.32) * (1 - t * 0.22);
        const zOuter = zInner + side * w;
        const yLift = Math.sin(t * Math.PI) * 0.42;
        return [
          [x, yLift * 0.35, zInner],
          [x - 0.38, yLift, zOuter],
        ];
      };
      const [in0, out0] = buildEdge(t0);
      const [in1, out1] = buildEdge(t1);
      // U runs tip(1) -> frayed calligraphy tail(0) matching baked `vfx_ribbon_packed.webp`!
      const u0 = 1 - t0;
      const u1 = 1 - t1;
      verts.push(...in0, ...out0, ...out1, ...in0, ...out1, ...in1);
      uvs.push(u0, 0.12, u0, 0.92, u1, 0.92, u0, 0.12, u1, 0.92, u1, 0.12);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    parts.push(geo);
  }
  return mergeNonIndexedGeometries(parts, true);
}

// =============================================================================
// 3. SLENDER FIERCE EASTERN CELESTIAL DRAGON HEAD, JADE ANTLERS & 44x14 BODY
// (太古沧溟苍龙 · 瘦削方吻鳄首 + 独立霜玉分叉鹿角獠牙 + 20:1 修长蛇躯 + 3D 立体龙爪 + 绕身水墨冰带)
// =============================================================================

let cachedDragonHeadGeo: THREE.BufferGeometry | null = null;
let cachedDragonHornsGeo: THREE.BufferGeometry | null = null;

/**
 * 1 DC Slender, Angular Sculpted Eastern Dragon Skull + Roaring Open Lower Jaw (aligned along +X):
 *  - Narrow, fierce crocodilian/equine Eastern snout (`rx: 0.16..0.44` — half the old bloated width, ZERO big-head fish look!)
 *  - Pronounced angular brow arch, recessed eye sockets, upturned imperial cloud-scroll nose & wide 30° roaring jaw gap!
 *  - Strictly scales-only mesh (antlers, fangs & mane split to `createDragonHornAndCrestGeometry()` for crisp jade-white value contrast!)
 */
export function createDragonHeadGeometry(): THREE.BufferGeometry {
  if (cachedDragonHeadGeo) return cachedDragonHeadGeo;

  const parts: THREE.BufferGeometry[] = [];

  // 1. Slender Angular 9-Station × 16-Segment Eastern Dragon Upper Cranium & Snout (+X forward)
  interface SkullStation {
    x: number;
    yC: number;
    rx: number;
    ryTop: number;
    ryBot: number;
    browRidge: number;
    snoutFlare: number;
    vUv: number;
  }
  const skullStations: SkullStation[] = [
    { x: -0.92, yC: 0.02, rx: 0.30, ryTop: 0.31, ryBot: 0.24, browRidge: 0.0, snoutFlare: 0.0, vUv: 0.0 }, // Lithe neck join
    { x: -0.48, yC: 0.10, rx: 0.42, ryTop: 0.44, ryBot: 0.22, browRidge: 0.16, snoutFlare: 0.0, vUv: 0.22 }, // Angular crown
    { x: -0.04, yC: 0.16, rx: 0.44, ryTop: 0.46, ryBot: 0.14, browRidge: 0.32, snoutFlare: 0.0, vUv: 0.44 }, // Fierce brow arch
    { x: 0.38, yC: 0.12, rx: 0.34, ryTop: 0.34, ryBot: 0.08, browRidge: 0.14, snoutFlare: 0.0, vUv: 0.66 }, // Recessed eye bridge
    { x: 0.86, yC: 0.11, rx: 0.28, ryTop: 0.26, ryBot: 0.07, browRidge: 0.0, snoutFlare: 0.04, vUv: 0.90 }, // Long slender nasal bridge
    { x: 1.32, yC: 0.15, rx: 0.30, ryTop: 0.25, ryBot: 0.07, browRidge: 0.0, snoutFlare: 0.20, vUv: 1.12 }, // Flaring cloud nostrils
    { x: 1.68, yC: 0.22, rx: 0.27, ryTop: 0.23, ryBot: 0.07, browRidge: 0.0, snoutFlare: 0.24, vUv: 1.30 }, // Upturned imperial muzzle
    { x: 1.94, yC: 0.26, rx: 0.18, ryTop: 0.16, ryBot: 0.06, browRidge: 0.0, snoutFlare: 0.08, vUv: 1.44 }, // Crisp squared lip bevel
    { x: 2.10, yC: 0.27, rx: 0.09, ryTop: 0.08, ryBot: 0.03, browRidge: 0.0, snoutFlare: 0.0, vUv: 1.54 }, // Snout tip
  ];

  const sides = 16;
  const cols = sides + 1;
  const sPos: number[] = [];
  const sUv: number[] = [];
  const sIdx: number[] = [];

  for (let r = 0; r < skullStations.length; r++) {
    const st = skullStations[r];
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const ca = Math.cos(a); // +Y top dorsal crest at s=0
      const sa = Math.sin(a); // +Z right cheek at s=4
      const absSa = Math.abs(sa);

      // Chiseled Eastern dragon cranium facets: crisp dorsal nose ridge, high brow peaks, hollow eye sockets!
      const dorsalBridge = ca > 0.72 ? 1.0 + (ca - 0.72) * 0.45 : 1.0;
      const browPeak = ca > 0.28 && absSa > 0.38 && absSa < 0.86 ? 1.0 + st.browRidge : 1.0;
      const eyeRecess = ca > -0.15 && ca < 0.32 && absSa > 0.72 && (r === 2 || r === 3) ? 0.78 : 1.0;
      const nostrilCurl = ca > 0.0 && absSa > 0.45 && absSa < 0.92 ? 1.0 + st.snoutFlare : 1.0;
      // Flatten upper jaw underside cleanly so open roaring mouth looks razor sharp!
      const flatPalate = ca < -0.25 && r >= 3 ? 0.65 : 1.0;

      const ry = (ca >= 0 ? st.ryTop : st.ryBot * flatPalate) * dorsalBridge * browPeak * nostrilCurl;
      const rx = st.rx * eyeRecess * nostrilCurl;
      sPos.push(st.x, st.yC + ca * ry, sa * rx);
      sUv.push(st.vUv * 0.85, s / sides);
    }
  }
  for (let r = 0; r < skullStations.length - 1; r++) {
    for (let s = 0; s < sides; s++) {
      const i00 = r * cols + s;
      const i10 = r * cols + s + 1;
      const i01 = (r + 1) * cols + s;
      const i11 = (r + 1) * cols + s + 1;
      sIdx.push(i00, i10, i11, i00, i11, i01);
    }
  }
  const noseCenterIdx = sPos.length / 3;
  sPos.push(2.16, 0.27, 0);
  sUv.push(1.58, 0.5);
  const lastStart = (skullStations.length - 1) * cols;
  for (let s = 0; s < sides; s++) {
    sIdx.push(lastStart + s, lastStart + s + 1, noseCenterIdx);
  }
  const skullGeo = new THREE.BufferGeometry();
  skullGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
  skullGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sUv, 2));
  skullGeo.setIndex(sIdx);
  skullGeo.computeVertexNormals();
  parts.push(skullGeo);

  // 2. Fierce Wide-Open Roaring Lower Jaw (~30° downward gape so roaring dragon jaw pops even at 45° top-down!)
  parts.push(
    buildTaperedSplineTube(
      [
        [-0.36, -0.14, 0],
        [0.16, -0.34, 0],
        [0.72, -0.58, 0],
        [1.24, -0.74, 0],
        [1.64, -0.72, 0],
      ],
      0.22,
      0.085,
      12,
      10,
      { scaleY: 0.44, scaleZ: 0.96, uvRepeatV: 1.0 }
    )
  );

  cachedDragonHeadGeo = mergeNonIndexedGeometries(parts, true);
  cachedDragonHeadGeo.userData.shared = true;
  return cachedDragonHeadGeo;
}

/**
 * 1 DC High-Contrast Frost-Jade / Gilded-Ivory Dragon Antler Crown, Fangs, Brow Spines & Swept Mane:
 * Rendered with a dedicated bright jade-ivory/gold material so the iconic 4-prong Chinese deer antlers,
 * fierce roaring fangs, and wind-swept royal mane pop unmistakably against the deep sapphire dragon scales!
 */
export function createDragonHornAndCrestGeometry(): THREE.BufferGeometry {
  if (cachedDragonHornsGeo) return cachedDragonHornsGeo;

  const parts: THREE.BufferGeometry[] = [];

  for (const side of [-1, 1]) {
    // 1. Majestic High-Sweeping 4-Prong Eastern Deer Antler (`苍龙鹿角` — bold & unmistakable at 45° overhead!)
    parts.push(
      buildTaperedSplineTube(
        [
          [-0.14, 0.44, side * 0.22],
          [-0.78, 0.98, side * 0.48],
          [-1.58, 1.54, side * 0.78],
          [-2.48, 2.04, side * 1.06],
          [-3.38, 2.66, side * 1.18],
        ],
        0.135,
        0.024,
        18,
        10,
        { taperPow: 0.72, uvRepeatV: 1.6 }
      )
    );
    // Antler Tine 1 (forward-upward royal brow tine)
    parts.push(
      buildTaperedSplineTube(
        [
          [-0.78, 0.98, side * 0.48],
          [-0.56, 1.52, side * 0.72],
          [-0.24, 2.02, side * 0.86],
        ],
        0.082,
        0.016,
        10,
        8
      )
    );
    // Antler Tine 2 (sweeping high mid tine)
    parts.push(
      buildTaperedSplineTube(
        [
          [-1.58, 1.54, side * 0.78],
          [-1.46, 2.12, side * 1.08],
          [-1.52, 2.74, side * 1.24],
        ],
        0.074,
        0.015,
        10,
        8
      )
    );
    // Antler Tine 3 (outer crown rear fork)
    parts.push(
      buildTaperedSplineTube(
        [
          [-2.38, 1.98, side * 1.04],
          [-2.74, 2.48, side * 1.38],
          [-3.12, 2.94, side * 1.54],
        ],
        0.064,
        0.013,
        10,
        8
      )
    );

    // 2. Razor Swept Supraorbital Brow Ridge Fin (sharpens feline/dragon scowl!)
    parts.push(
      buildTaperedSplineTube(
        [
          [0.58, 0.34, side * 0.28],
          [0.14, 0.54, side * 0.44],
          [-0.44, 0.62, side * 0.56],
          [-1.08, 0.58, side * 0.58],
        ],
        0.072,
        0.014,
        10,
        8,
        { scaleY: 0.62, scaleZ: 1.15 }
      )
    );

    // 3. 4 Fierce Curved Ivory Fangs per side (8 interlocking fangs clearly framing roaring mouth!)
    // Front upper saber fang
    parts.push(
      buildTaperedSplineTube(
        [
          [1.48, 0.08, side * 0.22],
          [1.46, -0.22, side * 0.24],
          [1.32, -0.48, side * 0.22],
        ],
        0.056,
        0.008,
        8,
        7
      )
    );
    // Mid upper fang
    parts.push(
      buildTaperedSplineTube(
        [
          [0.98, 0.06, side * 0.24],
          [0.94, -0.16, side * 0.25],
          [0.84, -0.34, side * 0.23],
        ],
        0.044,
        0.008,
        6,
        6
      )
    );
    // Front lower upward fang
    parts.push(
      buildTaperedSplineTube(
        [
          [1.36, -0.66, side * 0.16],
          [1.40, -0.44, side * 0.18],
          [1.32, -0.24, side * 0.17],
        ],
        0.048,
        0.008,
        7,
        6
      )
    );
    // Mid lower fang
    parts.push(
      buildTaperedSplineTube(
        [
          [0.84, -0.54, side * 0.19],
          [0.86, -0.38, side * 0.20],
          [0.80, -0.24, side * 0.19],
        ],
        0.038,
        0.007,
        6,
        6
      )
    );

    // 4. Slender Swept Royal Cheek & Neck Mane Plumes (streamlined back along the slender neck, ZERO puffy cheeks!)
    const maneLocks: [number, number, number, number][] = [
      [0.24, 0.42, 2.05, 0.072],
      [0.02, 0.46, 2.35, 0.078],
      [-0.18, 0.42, 2.0, 0.068],
    ];
    for (let m = 0; m < maneLocks.length; m++) {
      const [y0, z0, len, rad] = maneLocks[m];
      parts.push(
        buildTaperedSplineTube(
          [
            [-0.22 - m * 0.16, y0, side * z0],
            [-0.22 - m * 0.16 - len * 0.48, y0 + 0.18 - m * 0.04, side * (z0 + 0.34)],
            [-0.22 - m * 0.16 - len, y0 + 0.12 - m * 0.08, side * (z0 + 0.18)],
          ],
          rad,
          0.012,
          10,
          7,
          { scaleY: 0.52, scaleZ: 1.15 }
        )
      );
    }
  }

  // 5. Flowing Chin Frost Beard + Crown Dorsal Plume Blades
  parts.push(
    buildTaperedSplineTube(
      [
        [1.26, -0.78, 0],
        [0.64, -1.04, 0],
        [-0.26, -1.16, 0],
      ],
      0.088,
      0.014,
      10,
      7,
      { scaleY: 0.72, scaleZ: 0.55 }
    )
  );
  for (let c = 0; c < 3; c++) {
    const cx = -0.18 - c * 0.36;
    const cy = 0.50 - c * 0.04;
    parts.push(
      buildTaperedSplineTube(
        [
          [cx, cy, 0],
          [cx - 0.62, cy + 0.48 - c * 0.06, 0],
          [cx - 1.52, cy + 0.72 - c * 0.10, 0],
        ],
        0.082 - c * 0.012,
        0.012,
        10,
        7,
        { scaleY: 1.45, scaleZ: 0.36 }
      )
    );
  }

  cachedDragonHornsGeo = mergeNonIndexedGeometries(parts, true);
  cachedDragonHornsGeo.userData.shared = true;
  return cachedDragonHornsGeo;
}

/**
 * 1 DC Long Flowing 3D S-Curved Calligraphy Dragon Whiskers (`飘逸水墨冰须`, 5.4m sweeping grace!)
 */
export function createDragonWhiskersGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const segs = 26;

  for (const side of [-1, 1]) {
    const verts: number[] = [];
    const uvs: number[] = [];
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const evalPt = (t: number): [THREE.Vector3, THREE.Vector3] => {
        const x = 1.66 - t * 5.45;
        const y = 0.14 + Math.sin(t * Math.PI * 2.4) * 0.52 - t * 0.18;
        const z = side * (0.28 + Math.sin(t * Math.PI * 1.45) * 1.18 + t * 1.15);
        const w = 0.16 * (1 - t * 0.74) + 0.025;
        return [new THREE.Vector3(x, y, z), new THREE.Vector3(0, w * 0.72, side * w * 0.78)];
      };
      const [p0, o0] = evalPt(t0);
      const [p1, o1] = evalPt(t1);
      const a0 = p0.clone().sub(o0);
      const b0 = p0.clone().add(o0);
      const a1 = p1.clone().sub(o1);
      const b1 = p1.clone().add(o1);
      const u0 = 1 - t0;
      const u1 = 1 - t1;
      verts.push(a0.x, a0.y, a0.z, a1.x, a1.y, a1.z, b1.x, b1.y, b1.z, a0.x, a0.y, a0.z, b1.x, b1.y, b1.z, b0.x, b0.y, b0.z);
      uvs.push(u0, 0.06, u1, 0.06, u1, 0.94, u0, 0.06, u1, 0.94, u0, 0.94);
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    wGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    wGeo.computeVertexNormals();
    parts.push(wGeo);
  }
  return mergeNonIndexedGeometries(parts, true);
}

/**
 * 1 DC Sculpted Blazing Golden-Amber Almond Dragon Eyes inset snugly inside the slender skull sockets
 */
export function createDragonEyesGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.13, 12, 8);
    eye.scale(1.85, 0.54, 0.66);
    eye.rotateY(side * 0.30);
    eye.rotateZ(-0.18);
    eye.translate(0.18, 0.29, side * 0.36);
    parts.push(eye);
  }
  return mergeNonIndexedGeometries(parts, true);
}

/**
 * ZERO-GC 1-DC Lithe 20:1 Serpentine Eastern Dragon Spine Body (`ContinuousIceDragonBody`) + Coiled Spirit Aura Ribbon:
 *  - 44 smooth rings × 14 radial segments (`totalLength = 16.8m`, lean muscular radius `0.26..0.43` — ZERO fat fish body!)
 *  - Seamless cylindrical UV tiling for our AI-baked pointed ice-jade dragon scales (`mat_dragon_*`)
 *  - 28 swept-back beveled razor dorsal ice-crystal blades along the spine
 *  - 4 FULL 3D SOLID sculpted dragon claw limbs (solid 3D upper arm, forearm & 3 double-sided curved ice talons — ZERO backface cull!)
 *  - 6-blade sweeping phoenix-plume tail fan + dynamic trailing calligraphy frost-wind aura ribbon (`auraGeometry`)!
 */
export class ContinuousIceDragonBody {
  public readonly geometry: THREE.BufferGeometry;
  public readonly auraGeometry: THREE.BufferGeometry;
  private readonly ringCount = 44;
  private readonly sides = 14;
  private readonly totalLength = 16.8;
  private readonly dorsalCount = 28;

  // Zero-GC 3D path history ring buffer (expanded to 180 slots for 16.8m sweeping serpentine trails!)
  private readonly histCap = 180;
  private readonly histX = new Float32Array(180);
  private readonly histY = new Float32Array(180);
  private readonly histZ = new Float32Array(180);
  private readonly histRoll = new Float32Array(180);
  private readonly histDist = new Float32Array(180);
  private histHead = 0;
  private histCount = 0;
  private accumDist = 0;

  // Pre-allocated body sample arrays (zero per-frame heap allocations!)
  private readonly sPosX = new Float32Array(44);
  private readonly sPosY = new Float32Array(44);
  private readonly sPosZ = new Float32Array(44);
  private readonly sRoll = new Float32Array(44);
  private readonly sRad = new Float32Array(44);

  // Dynamic position + analytic smooth normal buffers updated in-place every frame
  private readonly positions: Float32Array;
  private readonly normals: Float32Array;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly normAttr: THREE.BufferAttribute;

  // Dynamic 1-DC billowing calligraphy frost-wind aura ribbon coiling around the dragon spine!
  private readonly auraPositions: Float32Array;
  private readonly auraPosAttr: THREE.BufferAttribute;

  // Precomputed radial unit circle + keel silhouette
  private readonly cosTable = new Float32Array(14);
  private readonly sinTable = new Float32Array(14);
  private readonly radialScaleU = new Float32Array(14);
  private readonly radialScaleR = new Float32Array(14);

  // Scratch vectors & pre-allocated ring buffers (strictly 0 heap allocs per frame!)
  private readonly tmpTan = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();
  private readonly worldUp = new THREE.Vector3(0, 1, 0);
  private readonly ringVertsX = new Float32Array(44 * 14);
  private readonly ringVertsY = new Float32Array(44 * 14);
  private readonly ringVertsZ = new Float32Array(44 * 14);
  private readonly ringNormX = new Float32Array(44 * 14);
  private readonly ringNormY = new Float32Array(44 * 14);
  private readonly ringNormZ = new Float32Array(44 * 14);
  private readonly frameTanX = new Float32Array(44);
  private readonly frameTanY = new Float32Array(44);
  private readonly frameTanZ = new Float32Array(44);
  private readonly frameRightX = new Float32Array(44);
  private readonly frameRightY = new Float32Array(44);
  private readonly frameRightZ = new Float32Array(44);
  private readonly frameUpX = new Float32Array(44);
  private readonly frameUpY = new Float32Array(44);
  private readonly frameUpZ = new Float32Array(44);

  constructor() {
    // Sleek athletic Eastern dragon cross-section (slightly taller oval spine with sharp dorsal keel!)
    for (let s = 0; s < this.sides; s++) {
      const a = (s / this.sides) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      this.cosTable[s] = ca;
      this.sinTable[s] = sa;
      const keel = ca > 0.68 ? 1.0 + (ca - 0.68) * 0.85 : ca < -0.5 ? 0.90 : 1.0;
      this.radialScaleU[s] = 1.04 * keel;
      this.radialScaleR[s] = 0.92;
    }

    // Lithe 20:1 Imperial Serpentine Dragon taper curve (slender neck 0.27 -> athletic chest 0.43 -> whip tail 0.04!)
    for (let r = 0; r < this.ringCount; r++) {
      const f = r / (this.ringCount - 1);
      const neckPinch = 1.0 - Math.exp(-Math.pow(f / 0.075, 2)) * 0.28;
      const chestBulge = Math.exp(-Math.pow((f - 0.14) / 0.12, 2)) * 0.085;
      const taper = Math.pow(1 - f, 0.72);
      const tailEnd = r === this.ringCount - 1 ? 0.2 : 1.0;
      this.sRad[r] = Math.max(0.035, (0.375 * taper * neckPinch + chestBulge) * tailEnd);
    }

    // Triangle counts:
    //  - Continuous smooth dragon body tube: (ringCount - 1) * sides * 2 tris
    //  - 28 solid 3D beveled dorsal ice-crystal crest blades: 28 * 4 tris
    //  - 4 FULL 3D SOLID dragon limbs (2 solid 4-face arm segments + 3 solid 3-face curved talons = 17 tris per limb!): 4 * 17 = 68 tris
    //  - Twin 3-plume sweeping phoenix frost tail fan: 2 sides * 3 plumes * 4 tris = 24 tris
    const tubeTris = (this.ringCount - 1) * this.sides * 2;
    const dorsalTris = this.dorsalCount * 4;
    const clawTris = 4 * 17;
    const tailTris = 2 * 3 * 4;
    const totalVerts = (tubeTris + dorsalTris + clawTris + tailTris) * 3;

    this.positions = new Float32Array(totalVerts * 3);
    this.normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);

    let uOff = 0;
    const pushUv = (u: number, v: number) => {
      uvs[uOff++] = u;
      uvs[uOff++] = v;
    };

    // Tube UVs: seamless cylindrical coordinates (u = 0..1 along spine, v = 0..1 around circumference)
    for (let r = 0; r < this.ringCount - 1; r++) {
      const u0 = r / (this.ringCount - 1);
      const u1 = (r + 1) / (this.ringCount - 1);
      for (let s = 0; s < this.sides; s++) {
        const v0 = s / this.sides;
        const v1 = (s + 1) / this.sides;
        pushUv(u0, v0);
        pushUv(u1, v1);
        pushUv(u0, v1);
        pushUv(u0, v0);
        pushUv(u1, v0);
        pushUv(u1, v1);
      }
    }
    for (let d = 0; d < this.dorsalCount; d++) {
      const uf = d / this.dorsalCount;
      for (let f = 0; f < 4; f++) {
        pushUv(uf, 0.35);
        pushUv(uf + 0.03, 0.65);
        pushUv(uf + 0.05, 0.98);
      }
    }
    for (let c = 0; c < clawTris; c++) {
      pushUv(0.25, 0.3);
      pushUv(0.65, 0.7);
      pushUv(0.95, 0.98);
    }
    for (let t = 0; t < tailTris; t++) {
      pushUv(0.75, 0.4);
      pushUv(0.92, 0.8);
      pushUv(1.0, 1.0);
    }

    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.normAttr = new THREE.BufferAttribute(this.normals, 3);
    this.normAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('normal', this.normAttr);
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

    // Coiled 2-ribbon Spirit-Frost Aura Geometry (2 crossing billowing ribbons along the 44-ring dragon spine!)
    const auraSegs = this.ringCount - 1;
    const auraVerts = auraSegs * 2 * 6; // 2 helical strands * 2 tris * 3 verts
    this.auraPositions = new Float32Array(auraVerts * 3);
    const auraUvs = new Float32Array(auraVerts * 2);
    let au = 0;
    for (let strand = 0; strand < 2; strand++) {
      for (let r = 0; r < auraSegs; r++) {
        // U runs 1 (head) -> 0 (frayed calligraphy tail) matching `vfx_ribbon_packed.webp`!
        const u0 = 1 - r / auraSegs;
        const u1 = 1 - (r + 1) / auraSegs;
        auraUvs[au++] = u0; auraUvs[au++] = 0.08;
        auraUvs[au++] = u1; auraUvs[au++] = 0.08;
        auraUvs[au++] = u1; auraUvs[au++] = 0.92;
        auraUvs[au++] = u0; auraUvs[au++] = 0.08;
        auraUvs[au++] = u1; auraUvs[au++] = 0.92;
        auraUvs[au++] = u0; auraUvs[au++] = 0.92;
      }
    }
    this.auraPosAttr = new THREE.BufferAttribute(this.auraPositions, 3);
    this.auraPosAttr.setUsage(THREE.DynamicDrawUsage);
    this.auraGeometry = new THREE.BufferGeometry();
    this.auraGeometry.setAttribute('position', this.auraPosAttr);
    this.auraGeometry.setAttribute('uv', new THREE.BufferAttribute(auraUvs, 2));
  }

  public seedInitialPath(startX: number, startY: number, startZ: number, dirX = 1, dirZ = 0): void {
    this.histHead = 0;
    this.histCount = 0;
    this.accumDist = 0;
    const len = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / len;
    const nz = dirZ / len;
    const step = 0.22;
    const samples = 84;
    for (let i = samples - 1; i >= 0; i--) {
      const back = i * step;
      // Graceful wide Eastern dragon S-coil right from spawn frame 1!
      const sway = Math.sin(back * 0.52) * 1.15;
      const px = startX - nx * back - nz * sway;
      const py = Math.max(0.45, startY - Math.sin(back * 0.42) * 0.42);
      const pz = startZ - nz * back + nx * sway;
      this.pushSample(px, py, pz, sway * 0.28);
    }
  }

  private pushSample(x: number, y: number, z: number, roll: number): void {
    if (this.histCount > 0) {
      const prev = (this.histHead - 1 + this.histCap) % this.histCap;
      const d = Math.hypot(x - this.histX[prev], y - this.histY[prev], z - this.histZ[prev]);
      if (d < 0.065) {
        this.histX[prev] = x;
        this.histY[prev] = y;
        this.histZ[prev] = z;
        this.histRoll[prev] = roll;
        return;
      }
      this.accumDist += d;
    }
    this.histX[this.histHead] = x;
    this.histY[this.histHead] = y;
    this.histZ[this.histHead] = z;
    this.histRoll[this.histHead] = roll;
    this.histDist[this.histHead] = this.accumDist;
    this.histHead = (this.histHead + 1) % this.histCap;
    if (this.histCount < this.histCap) this.histCount++;
  }

  /**
   * Advances the dragon's 3D arc-length path history and updates positions + smooth analytic normals + coiled aura in-place (ZERO GC!).
   */
  public updateFromHead(headX: number, headY: number, headZ: number, bankRoll: number, life: number): void {
    if (this.histCount === 0) {
      this.seedInitialPath(headX, headY, headZ, 1, 0);
    }
    this.pushSample(headX, headY, headZ, bankRoll);

    const newestIdx = (this.histHead - 1 + this.histCap) % this.histCap;
    const headDist = this.histDist[newestIdx];

    let cursorOffset = 0;
    for (let r = 0; r < this.ringCount; r++) {
      const targetBack = (r / (this.ringCount - 1)) * this.totalLength;
      const targetDist = headDist - targetBack;

      while (cursorOffset < this.histCount - 2) {
        const idxNext = (newestIdx - (cursorOffset + 1) + this.histCap) % this.histCap;
        if (this.histDist[idxNext] <= targetDist) break;
        cursorOffset++;
      }

      const iA = (newestIdx - cursorOffset + this.histCap) % this.histCap;
      const iB = (newestIdx - Math.min(this.histCount - 1, cursorOffset + 1) + this.histCap) % this.histCap;
      const dA = this.histDist[iA];
      const dB = this.histDist[iB];
      const span = Math.max(0.0001, dA - dB);
      const t = Math.max(0, Math.min(1, (dA - targetDist) / span));

      const frac = r / (this.ringCount - 1);
      // Living serpentine muscular S-wave propagating gracefully from neck to whip tail!
      const waveAmp = Math.sin(Math.min(1, frac * 1.15) * Math.PI * 0.85) * 0.44;
      const waveLat = Math.sin(life * 8.8 - r * 0.34) * waveAmp;
      const waveVert = Math.cos(life * 7.2 - r * 0.28) * (waveAmp * 0.36);

      const bx = this.histX[iA] + (this.histX[iB] - this.histX[iA]) * t;
      const by = this.histY[iA] + (this.histY[iB] - this.histY[iA]) * t;
      const bz = this.histZ[iA] + (this.histZ[iB] - this.histZ[iA]) * t;

      // Apply lateral serpentine undulation orthogonal to horizontal path heading
      const dx = this.histX[iA] - this.histX[iB];
      const dz = this.histZ[iA] - this.histZ[iB];
      const hLen = Math.hypot(dx, dz) || 1;
      const perpX = -dz / hLen;
      const perpZ = dx / hLen;

      this.sPosX[r] = bx + perpX * waveLat;
      this.sPosY[r] = Math.max(0.28, by + waveVert);
      this.sPosZ[r] = bz + perpZ * waveLat;
      this.sRoll[r] = this.histRoll[iA] + (this.histRoll[iB] - this.histRoll[iA]) * t;
    }

    const ringVertsX = this.ringVertsX;
    const ringVertsY = this.ringVertsY;
    const ringVertsZ = this.ringVertsZ;
    const ringNormX = this.ringNormX;
    const ringNormY = this.ringNormY;
    const ringNormZ = this.ringNormZ;

    const frameTanX = this.frameTanX;
    const frameTanY = this.frameTanY;
    const frameTanZ = this.frameTanZ;
    const frameRightX = this.frameRightX;
    const frameRightY = this.frameRightY;
    const frameRightZ = this.frameRightZ;
    const frameUpX = this.frameUpX;
    const frameUpY = this.frameUpY;
    const frameUpZ = this.frameUpZ;

    for (let r = 0; r < this.ringCount; r++) {
      const prev = Math.max(0, r - 1);
      const next = Math.min(this.ringCount - 1, r + 1);
      this.tmpTan.set(
        this.sPosX[prev] - this.sPosX[next],
        this.sPosY[prev] - this.sPosY[next],
        this.sPosZ[prev] - this.sPosZ[next]
      );
      if (this.tmpTan.lengthSq() < 1e-6) this.tmpTan.set(1, 0, 0);
      else this.tmpTan.normalize();

      this.tmpRight.crossVectors(this.tmpTan, this.worldUp);
      if (this.tmpRight.lengthSq() < 1e-5) this.tmpRight.set(0, 0, 1);
      else this.tmpRight.normalize();
      this.tmpUp.crossVectors(this.tmpRight, this.tmpTan).normalize();

      const cr = Math.cos(this.sRoll[r]);
      const sr = Math.sin(this.sRoll[r]);
      const rx = this.tmpRight.x * cr + this.tmpUp.x * sr;
      const ry = this.tmpRight.y * cr + this.tmpUp.y * sr;
      const rz = this.tmpRight.z * cr + this.tmpUp.z * sr;
      const ux = -this.tmpRight.x * sr + this.tmpUp.x * cr;
      const uy = -this.tmpRight.y * sr + this.tmpUp.y * cr;
      const uz = -this.tmpRight.z * sr + this.tmpUp.z * cr;

      frameTanX[r] = this.tmpTan.x; frameTanY[r] = this.tmpTan.y; frameTanZ[r] = this.tmpTan.z;
      frameRightX[r] = rx; frameRightY[r] = ry; frameRightZ[r] = rz;
      frameUpX[r] = ux; frameUpY[r] = uy; frameUpZ[r] = uz;

      const rad = this.sRad[r];
      const cx = this.sPosX[r];
      const cy = this.sPosY[r];
      const cz = this.sPosZ[r];

      for (let s = 0; s < this.sides; s++) {
        const ca = this.cosTable[s];
        const sa = this.sinTable[s];
        const locU = ca * rad * this.radialScaleU[s];
        const locR = sa * rad * this.radialScaleR[s];
        const idx = r * this.sides + s;

        ringVertsX[idx] = cx + ux * locU + rx * locR;
        ringVertsY[idx] = cy + uy * locU + ry * locR;
        ringVertsZ[idx] = cz + uz * locU + rz * locR;

        let nx = ux * ca + rx * sa;
        let ny = uy * ca + ry * sa;
        let nz = uz * ca + rz * sa;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        ringNormX[idx] = nx / nLen;
        ringNormY[idx] = ny / nLen;
        ringNormZ[idx] = nz / nLen;
      }
    }

    let pOff = 0;
    let nOff = 0;
    const p = this.positions;
    const n = this.normals;

    const writeSmooth = (idx: number) => {
      p[pOff++] = ringVertsX[idx];
      p[pOff++] = ringVertsY[idx];
      p[pOff++] = ringVertsZ[idx];
      n[nOff++] = ringNormX[idx];
      n[nOff++] = ringNormY[idx];
      n[nOff++] = ringNormZ[idx];
    };

    const writeFlatTri = (
      ax: number, ay: number, az: number,
      bx: number, by: number, bz: number,
      cx: number, cy: number, cz: number
    ) => {
      const e1x = bx - ax; const e1y = by - ay; const e1z = bz - az;
      const e2x = cx - ax; const e2y = cy - ay; const e2z = cz - az;
      let fnx = e1y * e2z - e1z * e2y;
      let fny = e1z * e2x - e1x * e2z;
      let fnz = e1x * e2y - e1y * e2x;
      const fl = Math.hypot(fnx, fny, fnz) || 1;
      fnx /= fl; fny /= fl; fnz /= fl;

      p[pOff++] = ax; p[pOff++] = ay; p[pOff++] = az;
      p[pOff++] = bx; p[pOff++] = by; p[pOff++] = bz;
      p[pOff++] = cx; p[pOff++] = cy; p[pOff++] = cz;
      n[nOff++] = fnx; n[nOff++] = fny; n[nOff++] = fnz;
      n[nOff++] = fnx; n[nOff++] = fny; n[nOff++] = fnz;
      n[nOff++] = fnx; n[nOff++] = fny; n[nOff++] = fnz;
    };

    // Helper: Writes a 4-face solid tapered 3D prism limb segment (zero flat backface culling!)
    const writeSolidPrism4 = (
      ax: number, ay: number, az: number,
      bx: number, by: number, bz: number,
      ux: number, uy: number, uz: number,
      tx: number, ty: number, tz: number,
      rad: number
    ) => {
      const p0x = ax + ux * rad; const p0y = ay + uy * rad; const p0z = az + uz * rad;
      const p1x = ax + tx * rad; const p1y = ay + ty * rad; const p1z = az + tz * rad;
      const p2x = ax - ux * rad; const p2y = ay - uy * rad; const p2z = az - uz * rad;
      const p3x = ax - tx * rad; const p3y = ay - ty * rad; const p3z = az - tz * rad;
      writeFlatTri(p0x, p0y, p0z, bx, by, bz, p1x, p1y, p1z);
      writeFlatTri(p1x, p1y, p1z, bx, by, bz, p2x, p2y, p2z);
      writeFlatTri(p2x, p2y, p2z, bx, by, bz, p3x, p3y, p3z);
      writeFlatTri(p3x, p3y, p3z, bx, by, bz, p0x, p0y, p0z);
    };

    // Helper: Writes a 3-face solid razor curved talon pyramid
    const writeSolidTalon3 = (
      ax: number, ay: number, az: number,
      bx: number, by: number, bz: number,
      ux: number, uy: number, uz: number,
      rx: number, ry: number, rz: number,
      rad: number
    ) => {
      const q0x = ax + ux * rad; const q0y = ay + uy * rad; const q0z = az + uz * rad;
      const q1x = ax - ux * rad * 0.5 + rx * rad * 0.86; const q1y = ay - uy * rad * 0.5 + ry * rad * 0.86; const q1z = az - uz * rad * 0.5 + rz * rad * 0.86;
      const q2x = ax - ux * rad * 0.5 - rx * rad * 0.86; const q2y = ay - uy * rad * 0.5 - ry * rad * 0.86; const q2z = az - uz * rad * 0.5 - rz * rad * 0.86;
      writeFlatTri(q0x, q0y, q0z, bx, by, bz, q1x, q1y, q1z);
      writeFlatTri(q1x, q1y, q1z, bx, by, bz, q2x, q2y, q2z);
      writeFlatTri(q2x, q2y, q2z, bx, by, bz, q0x, q0y, q0z);
    };

    // 1. Write 44×14 silky-smooth outward-CCW slender serpentine dragon body
    for (let r = 0; r < this.ringCount - 1; r++) {
      for (let s = 0; s < this.sides; s++) {
        const sn = (s + 1) % this.sides;
        const i00 = r * this.sides + s;
        const i10 = r * this.sides + sn;
        const i01 = (r + 1) * this.sides + s;
        const i11 = (r + 1) * this.sides + sn;
        writeSmooth(i00); writeSmooth(i11); writeSmooth(i10);
        writeSmooth(i00); writeSmooth(i01); writeSmooth(i11);
      }
    }

    // 2. Write 28 sleek swept-back razor ice-blade dorsal crest fins along the spine!
    for (let d = 0; d < this.dorsalCount; d++) {
      const r = 2 + Math.floor((d / this.dorsalCount) * (this.ringCount - 6));
      const rad = this.sRad[r];
      const finH = rad * (d < 8 ? 2.35 : 1.85);
      const halfW = Math.max(0.032, rad * 0.16);
      const cx = this.sPosX[r]; const cy = this.sPosY[r]; const cz = this.sPosZ[r];
      const tx = frameTanX[r]; const ty = frameTanY[r]; const tz = frameTanZ[r];
      const ux = frameUpX[r]; const uy = frameUpY[r]; const uz = frameUpZ[r];
      const rx = frameRightX[r]; const ry = frameRightY[r]; const rz = frameRightZ[r];

      const fX = cx + ux * rad * 0.96 + tx * 0.28;
      const fY = cy + uy * rad * 0.96 + ty * 0.28;
      const fZ = cz + uz * rad * 0.96 + tz * 0.28;
      const bX = cx + ux * rad * 0.86 - tx * 0.36;
      const bY = cy + uy * rad * 0.86 - ty * 0.36;
      const bZ = cz + uz * rad * 0.86 - tz * 0.36;
      const lX = cx + ux * rad * 0.92 - rx * halfW;
      const lY = cy + uy * rad * 0.92 - ry * halfW;
      const lZ = cz + uz * rad * 0.92 - rz * halfW;
      const rX = cx + ux * rad * 0.92 + rx * halfW;
      const rY = cy + uy * rad * 0.92 + ry * halfW;
      const rZ = cz + uz * rad * 0.92 + rz * halfW;
      const tipX = cx + ux * (rad * 0.96 + finH) - tx * (finH * 1.08);
      const tipY = cy + uy * (rad * 0.96 + finH) - ty * (finH * 1.08);
      const tipZ = cz + uz * (rad * 0.96 + finH) - tz * (finH * 1.08);

      writeFlatTri(fX, fY, fZ, tipX, tipY, tipZ, rX, rY, rZ);
      writeFlatTri(rX, rY, rZ, tipX, tipY, tipZ, bX, bY, bZ);
      writeFlatTri(bX, bY, bZ, tipX, tipY, tipZ, lX, lY, lZ);
      writeFlatTri(lX, lY, lZ, tipX, tipY, tipZ, fX, fY, fZ);
    }

    // 3. Write 4 FULL 3D SOLID sculpted Eastern dragon claw limbs (2 forelimbs at ring 7 + 2 hindlimbs at ring 23!)
    const clawRings = [7, 23];
    for (let ci = 0; ci < clawRings.length; ci++) {
      const r = clawRings[ci];
      const sc = ci === 0 ? 1.38 : 1.12;
      const rad = this.sRad[r];
      const cx = this.sPosX[r]; const cy = this.sPosY[r]; const cz = this.sPosZ[r];
      const tx = frameTanX[r]; const ty = frameTanY[r]; const tz = frameTanZ[r];
      const rx = frameRightX[r]; const ry = frameRightY[r]; const rz = frameRightZ[r];
      const ux = frameUpX[r]; const uy = frameUpY[r]; const uz = frameUpZ[r];

      for (let side = -1; side <= 1; side += 2) {
        const shX = cx + rx * side * rad * 0.78 - ux * rad * 0.14;
        const shY = cy + ry * side * rad * 0.78 - uy * rad * 0.14;
        const shZ = cz + rz * side * rad * 0.78 - uz * rad * 0.14;

        const elX = shX + rx * side * 0.72 * sc - tx * 0.44 * sc - ux * 0.24 * sc;
        const elY = shY + ry * side * 0.72 * sc - ty * 0.44 * sc - uy * 0.24 * sc;
        const elZ = shZ + rz * side * 0.72 * sc - tz * 0.44 * sc - uz * 0.24 * sc;

        const wrX = elX + rx * side * 0.42 * sc + tx * 0.48 * sc - ux * 0.34 * sc;
        const wrY = elY + ry * side * 0.42 * sc + ty * 0.48 * sc - uy * 0.34 * sc;
        const wrZ = elZ + rz * side * 0.42 * sc + tz * 0.48 * sc - uz * 0.34 * sc;

        // Solid 3D upper arm (4 tris) + solid 3D forearm (4 tris)
        writeSolidPrism4(shX, shY, shZ, elX, elY, elZ, ux, uy, uz, tx, ty, tz, 0.16 * sc);
        writeSolidPrism4(elX, elY, elZ, wrX, wrY, wrZ, ux, uy, uz, tx, ty, tz, 0.125 * sc);

        // 3 Solid 3D splayed razor curved ice talons (3 * 3 = 9 tris -> total 17 tris per limb!)
        for (let k = -1; k <= 1; k++) {
          const tTipX = wrX + rx * side * (0.44 + k * 0.20) * sc + tx * (0.56 - k * 0.22) * sc - ux * 0.26 * sc;
          const tTipY = wrY + ry * side * (0.44 + k * 0.20) * sc + ty * (0.56 - k * 0.22) * sc - uy * 0.26 * sc;
          const tTipZ = wrZ + rz * side * (0.44 + k * 0.20) * sc + tz * (0.56 - k * 0.22) * sc - uz * 0.26 * sc;
          writeSolidTalon3(wrX, wrY, wrZ, tTipX, tTipY, tTipZ, ux, uy, uz, rx * side, ry * side, rz * side, 0.068 * sc);
        }
      }
    }

    // 4. Write 6-Blade Layered Sweeping Phoenix-Plume Tail Fan at tail tip
    const tr = this.ringCount - 3;
    const tcx = this.sPosX[tr]; const tcy = this.sPosY[tr]; const tcz = this.sPosZ[tr];
    const ttx = frameTanX[tr]; const tty = frameTanY[tr]; const ttz = frameTanZ[tr];
    const trx = frameRightX[tr]; const tryy = frameRightY[tr]; const trz = frameRightZ[tr];
    const tux = frameUpX[tr]; const tuy = frameUpY[tr]; const tuz = frameUpZ[tr];

    for (let side = -1; side <= 1; side += 2) {
      for (let plume = 0; plume < 3; plume++) {
        const len = 3.15 - plume * 0.52;
        const spread = 1.25 - plume * 0.26;
        const lift = 0.62 - plume * 0.28;
        const mX = tcx - ttx * (len * 0.42) + trx * side * (spread * 0.72) + tux * (lift * 0.55);
        const mY = tcy - tty * (len * 0.42) + tryy * side * (spread * 0.72) + tuy * (lift * 0.55);
        const mZ = tcz - ttz * (len * 0.42) + trz * side * (spread * 0.72) + tuz * (lift * 0.55);
        const tipX = tcx - ttx * len + trx * side * spread + tux * lift;
        const tipY = tcy - tty * len + tryy * side * spread + tuy * lift;
        const tipZ = tcz - ttz * len + trz * side * spread + tuz * lift;
        const inX = tcx - ttx * (len * 0.65) + trx * side * (spread * 0.16) + tux * (lift * 0.18);
        const inY = tcy - tty * (len * 0.65) + tryy * side * (spread * 0.16) + tuy * (lift * 0.18);
        const inZ = tcz - ttz * (len * 0.65) + trz * side * (spread * 0.16) + tuz * (lift * 0.18);

        writeFlatTri(tcx, tcy, tcz, mX, mY, mZ, tipX, tipY, tipZ);
        writeFlatTri(tcx, tcy, tcz, tipX, tipY, tipZ, inX, inY, inZ);
        writeFlatTri(tcx, tcy, tcz, tipX, tipY, tipZ, mX, mY, mZ);
        writeFlatTri(tcx, tcy, tcz, inX, inY, inZ, tipX, tipY, tipZ);
      }
    }

    // 5. Update 1-DC Coiled Calligraphy Spirit-Wind Aura Ribbons hugging the sinuous dragon body!
    const ap = this.auraPositions;
    let aOff = 0;
    const auraSegs = this.ringCount - 1;
    for (let strand = 0; strand < 2; strand++) {
      const phase = strand * Math.PI;
      for (let r = 0; r < auraSegs; r++) {
        const f0 = r / auraSegs;
        const f1 = (r + 1) / auraSegs;
        const w0 = (0.62 + Math.sin(f0 * Math.PI) * 0.85) * (1 - f0 * 0.25);
        const w1 = (0.62 + Math.sin(f1 * Math.PI) * 0.85) * (1 - f1 * 0.25);
        const ang0 = f0 * Math.PI * 3.6 - life * 5.2 + phase;
        const ang1 = f1 * Math.PI * 3.6 - life * 5.2 + phase;
        const orb0 = this.sRad[r] * 1.45 + 0.18;
        const orb1 = this.sRad[r + 1] * 1.45 + 0.18;

        const c0x = this.sPosX[r] + (frameRightX[r] * Math.cos(ang0) + frameUpX[r] * Math.sin(ang0)) * orb0;
        const c0y = this.sPosY[r] + (frameRightY[r] * Math.cos(ang0) + frameUpY[r] * Math.sin(ang0)) * orb0;
        const c0z = this.sPosZ[r] + (frameRightZ[r] * Math.cos(ang0) + frameUpZ[r] * Math.sin(ang0)) * orb0;
        const c1x = this.sPosX[r + 1] + (frameRightX[r + 1] * Math.cos(ang1) + frameUpX[r + 1] * Math.sin(ang1)) * orb1;
        const c1y = this.sPosY[r + 1] + (frameRightY[r + 1] * Math.cos(ang1) + frameUpY[r + 1] * Math.sin(ang1)) * orb1;
        const c1z = this.sPosZ[r + 1] + (frameRightZ[r + 1] * Math.cos(ang1) + frameUpZ[r + 1] * Math.sin(ang1)) * orb1;

        const o0x = (frameRightX[r] * -Math.sin(ang0) + frameUpX[r] * Math.cos(ang0)) * (w0 * 0.5);
        const o0y = (frameRightY[r] * -Math.sin(ang0) + frameUpY[r] * Math.cos(ang0)) * (w0 * 0.5);
        const o0z = (frameRightZ[r] * -Math.sin(ang0) + frameUpZ[r] * Math.cos(ang0)) * (w0 * 0.5);
        const o1x = (frameRightX[r + 1] * -Math.sin(ang1) + frameUpX[r + 1] * Math.cos(ang1)) * (w1 * 0.5);
        const o1y = (frameRightY[r + 1] * -Math.sin(ang1) + frameUpY[r + 1] * Math.cos(ang1)) * (w1 * 0.5);
        const o1z = (frameRightZ[r + 1] * -Math.sin(ang1) + frameUpZ[r + 1] * Math.cos(ang1)) * (w1 * 0.5);

        const a0x = c0x - o0x; const a0y = c0y - o0y; const a0z = c0z - o0z;
        const b0x = c0x + o0x; const b0y = c0y + o0y; const b0z = c0z + o0z;
        const a1x = c1x - o1x; const a1y = c1y - o1y; const a1z = c1z - o1z;
        const b1x = c1x + o1x; const b1y = c1y + o1y; const b1z = c1z + o1z;

        ap[aOff++] = a0x; ap[aOff++] = a0y; ap[aOff++] = a0z;
        ap[aOff++] = a1x; ap[aOff++] = a1y; ap[aOff++] = a1z;
        ap[aOff++] = b1x; ap[aOff++] = b1y; ap[aOff++] = b1z;
        ap[aOff++] = a0x; ap[aOff++] = a0y; ap[aOff++] = a0z;
        ap[aOff++] = b1x; ap[aOff++] = b1y; ap[aOff++] = b1z;
        ap[aOff++] = b0x; ap[aOff++] = b0y; ap[aOff++] = b0z;
      }
    }

    this.posAttr.needsUpdate = true;
    this.normAttr.needsUpdate = true;
    this.auraPosAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.auraGeometry.dispose();
  }
}
