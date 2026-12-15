import * as THREE from 'three';
import { getStarburstFlareTexture } from './textures';

/**
 * Phase P0 Batched Anti-Primitive Procedural Geometry Factory (`vfxGeometry.ts`)
 * Enforces vfx-art-director Iron Law #4:
 *  - ZERO naked ConeGeometry / CylinderGeometry / TorusGeometry / IcosahedronGeometry
 *  - Merges multi-part silhouettes into 1 single non-indexed BufferGeometry (1 DrawCall!)
 */

function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Merges an array of BufferGeometries into a single non-indexed 1-DC BufferGeometry
 * preserving position, normal, and uv attributes. Disposes temporary inputs if requested.
 */
export function mergeNonIndexedGeometries(
  parts: THREE.BufferGeometry[],
  disposeInputs = true
): THREE.BufferGeometry {
  const nonIndexed: THREE.BufferGeometry[] = [];
  let totalVerts = 0;

  for (let i = 0; i < parts.length; i++) {
    const raw = parts[i];
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    const posAttr = g.getAttribute('position');
    if (!posAttr || posAttr.count === 0) {
      g.dispose();
      continue;
    }
    if (!g.getAttribute('uv')) {
      const dummyUv = new Float32Array(posAttr.count * 2);
      g.setAttribute('uv', new THREE.BufferAttribute(dummyUv, 2));
    }
    totalVerts += posAttr.count;
    nonIndexed.push(g);
    if (disposeInputs) raw.dispose();
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let offset = 0;
  for (let i = 0; i < nonIndexed.length; i++) {
    const g = nonIndexed[i];
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const u = g.getAttribute('uv');
    const count = p.count;
    for (let v = 0; v < count; v++) {
      const i3 = (offset + v) * 3;
      const i2 = (offset + v) * 2;
      positions[i3] = p.getX(v);
      positions[i3 + 1] = p.getY(v);
      positions[i3 + 2] = p.getZ(v);
      normals[i3] = n.getX(v);
      normals[i3 + 1] = n.getY(v);
      normals[i3 + 2] = n.getZ(v);
      uvs[i2] = u.getX(v);
      uvs[i2 + 1] = u.getY(v);
    }
    offset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Builds a single asymmetric, diagonally-chiseled crystal shard (zero toy-cone symmetry!).
 * UV.y maps cleanly 0 (grounded dark base) -> 1 (razor chiseled tip).
 */
function buildSingleCrystalShard(
  height: number,
  baseRadius: number,
  sides: number,
  twist: number,
  slantX: number,
  slantZ: number,
  rng: () => number
): THREE.BufferGeometry {
  const rings = 4; // base, lower-belly, upper-shoulder, razor chisel tip
  const ringHeights = [0, height * 0.24, height * 0.72, height];
  const ringRadii = [baseRadius * 0.92, baseRadius * 1.12, baseRadius * 0.56, baseRadius * 0.03];

  // Asymmetric radial profile per vertex around cross-section
  const angleOffsets: number[] = [];
  const radScales: number[] = [];
  for (let s = 0; s < sides; s++) {
    angleOffsets.push((s / sides) * Math.PI * 2 + (rng() - 0.5) * 0.22);
    radScales.push(0.76 + rng() * 0.44);
  }
  // Diagonal chiseled bevel across shoulder ring
  const bevelDir = rng() * Math.PI * 2;
  const bevelAmp = height * 0.14;

  const verts: number[] = [];
  const uvs: number[] = [];

  const getPt = (rIdx: number, sIdx: number): [number, number, number] => {
    const si = ((sIdx % sides) + sides) % sides;
    const frac = rIdx / (rings - 1);
    const a = angleOffsets[si] + twist * frac;
    const rad = ringRadii[rIdx] * radScales[si];
    let y = ringHeights[rIdx];
    if (rIdx === 2) {
      y += Math.cos(a - bevelDir) * bevelAmp;
    }
    const ox = slantX * frac * frac;
    const oz = slantZ * frac * frac;
    return [Math.cos(a) * rad + ox, y, Math.sin(a) * rad + oz];
  };

  for (let r = 0; r < rings - 1; r++) {
    const v0 = r / (rings - 1);
    const v1 = (r + 1) / (rings - 1);
    for (let s = 0; s < sides; s++) {
      const u0 = s / sides;
      const u1 = (s + 1) / sides;
      const p00 = getPt(r, s);
      const p10 = getPt(r, s + 1);
      const p01 = getPt(r + 1, s);
      const p11 = getPt(r + 1, s + 1);

      verts.push(...p00, ...p10, ...p11, ...p00, ...p11, ...p01);
      uvs.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * 1 DC Asymmetric Multi-Spike Crystal / Obsidian Cluster Geometry:
 * Builds 4-6 jagged, staggered, outward-leaning sculpted crystal spikes fused into 1 DrawCall.
 */
export function createCrystalClusterGeometry(options?: {
  spikeCount?: number;
  maxHeight?: number;
  baseRadius?: number;
  spreadRadius?: number;
  seed?: number;
}): THREE.BufferGeometry {
  const spikeCount = options?.spikeCount ?? 5;
  const maxHeight = options?.maxHeight ?? 3.6;
  const baseRadius = options?.baseRadius ?? 0.56;
  const spreadRadius = options?.spreadRadius ?? 0.72;
  const rng = prng(options?.seed ?? 90127);

  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < spikeCount; i++) {
    const isHero = i === 0;
    const ang = isHero ? rng() * Math.PI * 2 : ((i - 1) / Math.max(1, spikeCount - 1)) * Math.PI * 2 + (rng() - 0.5) * 0.45;
    const h = isHero ? maxHeight : maxHeight * (0.42 + rng() * 0.36);
    const r = isHero ? baseRadius : baseRadius * (0.55 + rng() * 0.35);
    const tiltOut = isHero ? 0.14 : 0.34 + rng() * 0.32;
    const shard = buildSingleCrystalShard(
      h,
      r,
      isHero ? 6 : 5,
      (rng() - 0.5) * 0.38,
      Math.cos(ang) * h * tiltOut,
      Math.sin(ang) * h * tiltOut,
      rng
    );
    if (!isHero) {
      shard.translate(Math.cos(ang) * spreadRadius * (0.45 + rng() * 0.55), -0.05, Math.sin(ang) * spreadRadius * (0.45 + rng() * 0.55));
    }
    parts.push(shard);
  }
  return mergeNonIndexedGeometries(parts, true);
}

/**
 * 1 DC Ring of Asymmetric Crystal Clusters (e.g. for `fusion_ice_thunder` Glacial-Thunder Cage):
 * Replaces 6 separate naked ConeGeometry + 18 orb/halo primitives (24 DC) with ONE sculpted DrawCall!
 */
export function createCrystalClusterRingGeometry(
  clusterCount = 6,
  ringRadius = 4.35,
  maxHeight = 4.2,
  seed = 31415
): THREE.BufferGeometry {
  const rng = prng(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < clusterCount; i++) {
    const baseAng = (i / clusterCount) * Math.PI * 2 + (rng() - 0.5) * 0.16;
    const rad = ringRadius * (0.93 + rng() * 0.13);
    const h = maxHeight * (0.78 + rng() * 0.36);
    const cluster = createCrystalClusterGeometry({
      spikeCount: i % 2 === 0 ? 4 : 3,
      maxHeight: h,
      baseRadius: 0.48 + rng() * 0.14,
      spreadRadius: 0.65,
      seed: seed + i * 197,
    });
    // Slight inward/outward dramatic gesture so ring feels alive & organic
    cluster.rotateY(-baseAng + Math.PI * 0.5);
    cluster.translate(Math.cos(baseAng) * rad, 0, Math.sin(baseAng) * rad);
    parts.push(cluster);
  }
  return mergeNonIndexedGeometries(parts, true);
}

/**
 * 1 DC S-Curved Twisted Helical Ribbon Strips Geometry:
 * Replaces stiff CylinderGeometry / TorusGeometry rings with dynamic, tapering 3D painterly
 * wind/flame/ink/star-track ribbons spiraling smoothly upward!
 */
export function createTwistedRibbonSpiralGeometry(options?: {
  stripCount?: number;
  segments?: number;
  bottomRadius?: number;
  topRadius?: number;
  height?: number;
  turns?: number;
  ribbonWidth?: number;
  sWaveAmp?: number;
  seed?: number;
}): THREE.BufferGeometry {
  const stripCount = options?.stripCount ?? 4;
  const segments = options?.segments ?? 28;
  const bottomRadius = options?.bottomRadius ?? 1.1;
  const topRadius = options?.topRadius ?? 3.6;
  const height = options?.height ?? 5.4;
  const turns = options?.turns ?? 1.45;
  const ribbonWidth = options?.ribbonWidth ?? 0.95;
  const sWaveAmp = options?.sWaveAmp ?? 0.32;
  const rng = prng(options?.seed ?? 55109);

  const parts: THREE.BufferGeometry[] = [];

  for (let s = 0; s < stripCount; s++) {
    const phase = (s / stripCount) * Math.PI * 2 + rng() * 0.4;
    const localTurns = turns * (0.85 + rng() * 0.3);
    const localHeight = height * (0.82 + rng() * 0.28);
    const localWidth = ribbonWidth * (0.78 + rng() * 0.42);
    const twistPhase = rng() * Math.PI * 2;

    const verts: number[] = [];
    const uvs: number[] = [];

    const spinePts: THREE.Vector3[] = [];
    const sideVecs: THREE.Vector3[] = [];

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const ang = phase + t * localTurns * Math.PI * 2;
      const rBase = THREE.MathUtils.lerp(bottomRadius, topRadius, Math.pow(t, 0.85));
      const r = rBase + Math.sin(t * Math.PI * 2.5 + s) * sWaveAmp;
      const y = 0.14 + t * localHeight;
      const cx = Math.cos(ang) * r;
      const cz = Math.sin(ang) * r;
      spinePts.push(new THREE.Vector3(cx, y, cz));

      // Ribbon width tapers gently at tail & tip, tilting dramatically along tangent
      const widthEnv = Math.sin(t * Math.PI) * 0.8 + 0.2;
      const hw = localWidth * 0.5 * widthEnv;
      const bank = Math.sin(t * Math.PI * 2 + twistPhase) * 0.55;
      const radialX = Math.cos(ang);
      const radialZ = Math.sin(ang);
      // Tilt strip between vertical and radial outward flare so it reads from both 45° top-down and low angle!
      const sx = radialX * Math.sin(bank + 0.55) * hw;
      const sy = Math.cos(bank + 0.55) * hw;
      const sz = radialZ * Math.sin(bank + 0.55) * hw;
      sideVecs.push(new THREE.Vector3(sx, sy, sz));
    }

    for (let i = 0; i < segments; i++) {
      const u0 = i / segments;
      const u1 = (i + 1) / segments;
      const a0 = spinePts[i].clone().sub(sideVecs[i]);
      const b0 = spinePts[i].clone().add(sideVecs[i]);
      const a1 = spinePts[i + 1].clone().sub(sideVecs[i + 1]);
      const b1 = spinePts[i + 1].clone().add(sideVecs[i + 1]);

      verts.push(
        a0.x, a0.y, a0.z,
        a1.x, a1.y, a1.z,
        b1.x, b1.y, b1.z,
        a0.x, a0.y, a0.z,
        b1.x, b1.y, b1.z,
        b0.x, b0.y, b0.z
      );
      uvs.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    parts.push(geo);
  }

  return mergeNonIndexedGeometries(parts, true);
}

/**
 * Helper to build a 3-plane crossed jagged lightning bolt ribbon along a polyline (visible from ALL angles!)
 */
function buildCrossedBoltPolyline(
  points: THREE.Vector3[],
  startWidth: number,
  endWidth: number
): THREE.BufferGeometry {
  const verts: number[] = [];
  const uvs: number[] = [];
  const planes = 3;
  const n = points.length;

  for (let p = 0; p < planes; p++) {
    const planeAng = (p / planes) * Math.PI;
    const dirX = Math.cos(planeAng);
    const dirZ = Math.sin(planeAng);
    for (let i = 0; i < n - 1; i++) {
      const t0 = i / (n - 1);
      const t1 = (i + 1) / (n - 1);
      const w0 = THREE.MathUtils.lerp(startWidth, endWidth, t0) * 0.5;
      const w1 = THREE.MathUtils.lerp(startWidth, endWidth, t1) * 0.5;
      const p0 = points[i];
      const p1 = points[i + 1];

      // Build perpendicular cross-axis based on segment direction
      const seg = p1.clone().sub(p0);
      const isHorizontal = Math.abs(seg.y) < Math.hypot(seg.x, seg.z) * 0.7;
      let ox0: number, oy0: number, oz0: number;
      if (isHorizontal) {
        const horiz = new THREE.Vector3(-seg.z, 0, seg.x).normalize();
        const up = new THREE.Vector3(0, 1, 0);
        const ax = horiz.multiplyScalar(Math.cos(planeAng)).add(up.multiplyScalar(Math.sin(planeAng)));
        ox0 = ax.x;
        oy0 = ax.y;
        oz0 = ax.z;
      } else {
        ox0 = dirX;
        oy0 = 0;
        oz0 = dirZ;
      }

      verts.push(
        p0.x - ox0 * w0, p0.y - oy0 * w0, p0.z - oz0 * w0,
        p1.x - ox0 * w1, p1.y - oy0 * w1, p1.z - oz0 * w1,
        p1.x + ox0 * w1, p1.y + oy0 * w1, p1.z + oz0 * w1,
        p0.x - ox0 * w0, p0.y - oy0 * w0, p0.z - oz0 * w0,
        p1.x + ox0 * w1, p1.y + oy0 * w1, p1.z + oz0 * w1,
        p0.x + ox0 * w0, p0.y + oy0 * w0, p0.z + oz0 * w0
      );
      uvs.push(t0, 0, t1, 0, t1, 1, t0, 0, t1, 1, t0, 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * 1 DC Jagged Crossed-Plane Lightning Pillar + Ground-Grabbing Forked Roots:
 * Completely replaces straight CylinderGeometry thunder laser tubes!
 */
export function createCrossedLightningBoltGeometry(options?: {
  height?: number;
  segments?: number;
  width?: number;
  jitter?: number;
  forkCount?: number;
  groundSpread?: number;
  seed?: number;
}): THREE.BufferGeometry {
  const height = options?.height ?? 14.5;
  const segments = options?.segments ?? 14;
  const width = options?.width ?? 1.15;
  const jitter = options?.jitter ?? 0.92;
  const forkCount = options?.forkCount ?? 4;
  const groundSpread = options?.groundSpread ?? 3.4;
  const rng = prng(options?.seed ?? 77319);

  const parts: THREE.BufferGeometry[] = [];

  // Main jagged lightning trunk from sky cloud down to impact point
  const trunk: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const y = (1 - t) * height;
    const env = Math.sin(t * Math.PI); // pin top & ground impact point
    const jx = (rng() - 0.5) * 2 * jitter * env;
    const jz = (rng() - 0.5) * 2 * jitter * env;
    trunk.push(new THREE.Vector3(jx, y, jz));
  }
  parts.push(buildCrossedBoltPolyline(trunk, width * 0.72, width * 1.15));

  // Secondary thinner entwined arc
  const twin: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const y = (1 - t) * height;
    const ang = t * Math.PI * 3.5;
    const rad = Math.sin(t * Math.PI) * jitter * 1.1;
    twin.push(
      new THREE.Vector3(
        Math.cos(ang) * rad + (rng() - 0.5) * 0.4,
        y,
        Math.sin(ang) * rad + (rng() - 0.5) * 0.4
      )
    );
  }
  parts.push(buildCrossedBoltPolyline(twin, width * 0.28, width * 0.42));

  // Forked descending & ground-grabbing branches
  for (let f = 0; f < forkCount; f++) {
    const startIdx = 5 + Math.floor((f / Math.max(1, forkCount)) * (segments - 7));
    const startPt = trunk[Math.min(segments - 2, startIdx)];
    const dirAng = (f / forkCount) * Math.PI * 2 + (rng() - 0.5) * 0.6;
    const branchPts: THREE.Vector3[] = [startPt.clone()];
    const bSegs = 5;
    for (let s = 1; s <= bSegs; s++) {
      const frac = s / bSegs;
      const dist = groundSpread * (0.65 + rng() * 0.4) * frac;
      const y = THREE.MathUtils.lerp(startPt.y, 0.14, Math.pow(frac, 0.85));
      branchPts.push(
        new THREE.Vector3(
          startPt.x + Math.cos(dirAng) * dist + (rng() - 0.5) * 0.45,
          y,
          startPt.z + Math.sin(dirAng) * dist + (rng() - 0.5) * 0.45
        )
      );
    }
    parts.push(buildCrossedBoltPolyline(branchPts, width * 0.42, width * 0.14));
  }

  return mergeNonIndexedGeometries(parts, true);
}

/**
 * 1 DC Sculpted Shang-Zhou Octagonal Bronze Alchemy Cauldron (`八角兽足太古炎炉`):
 * Merges faceted beveled belly, flared ritual rim, 4 angled beast-legs, and 2 square ears
 * into ONE single DrawCall with clean wrap UVs for `BronzeOrnamentStrip.R` cloud-thunder grooves!
 */
export function createBronzeCauldronGeometry(radius = 1.65): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Lathe sculpted octagonal cauldron body (recessed foot, swelling belly, constricted neck, flared lip)
  const profile = [
    new THREE.Vector2(radius * 0.48, 0.42),
    new THREE.Vector2(radius * 0.82, 0.66),
    new THREE.Vector2(radius * 0.96, 1.15),
    new THREE.Vector2(radius * 0.86, 1.62),
    new THREE.Vector2(radius * 0.74, 1.82),
    new THREE.Vector2(radius * 1.04, 2.04),
    new THREE.Vector2(radius * 0.94, 2.16),
    new THREE.Vector2(radius * 0.68, 1.86),
  ];
  const body = new THREE.LatheGeometry(profile, 8);
  body.computeVertexNormals();
  parts.push(body);

  // 4 splayed sculpted bronze beast-legs gripping the bluestone floor
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const leg = new THREE.CylinderGeometry(radius * 0.12, radius * 0.18, 0.95, 5);
    leg.rotateZ(0.24);
    leg.rotateY(-a);
    leg.translate(Math.cos(a) * radius * 0.68, 0.46, Math.sin(a) * radius * 0.68);
    parts.push(leg);
  }

  // 2 ritual upturned bronze cauldron ear handles (鼎耳)
  for (const dir of [-1, 1]) {
    const ear = new THREE.BoxGeometry(radius * 0.24, 0.72, radius * 0.44);
    ear.rotateZ(dir * -0.22);
    ear.translate(dir * radius * 0.98, 2.26, 0);
    parts.push(ear);
  }

  return mergeNonIndexedGeometries(parts, true);
}

/**
 * 1 DC Sculpted Blooming Crimson Lotus Petals Crown (`红莲业火冠`):
 * Merges 8 or 16 curved, S-cupped, flame-tipped petals into ONE DrawCall (replacing 16 DC!).
 */
export function createSculptedLotusCrownGeometry(
  radius = 4.2,
  petalCount = 8,
  doubleTier = false
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const buildPetal = (w: number, h: number, cupDepth: number): THREE.BufferGeometry => {
    const segU = 3;
    const segV = 5;
    const verts: number[] = [];
    const uvs: number[] = [];

    const pt = (iu: number, iv: number): [number, number, number] => {
      const u = iu / segU; // 0..1 across width
      const v = iv / segV; // 0..1 base to pointed flame tip
      const uCentered = (u - 0.5) * 2; // -1..1
      // Pointed lotus silhouette tapering sharply at base and tip
      const widthEnv = Math.sin(Math.pow(v, 0.72) * Math.PI) * (1.0 - v * 0.16);
      const x = uCentered * w * 0.5 * widthEnv;
      const y = v * h;
      // S-curve outward bloom + transverse cupping + whipped flame tip
      const zCurve = Math.sin(v * Math.PI * 0.82) * cupDepth - Math.pow(v, 2.6) * cupDepth * 0.65;
      const cup = (1 - uCentered * uCentered) * cupDepth * 0.35 * Math.sin(v * Math.PI);
      return [x, y, zCurve + cup];
    };

    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const p00 = pt(iu, iv);
        const p10 = pt(iu + 1, iv);
        const p01 = pt(iu, iv + 1);
        const p11 = pt(iu + 1, iv + 1);
        // Flip U/V so BrushRibbon U runs base(0)->tip(1) and V runs across petal width!
        const u0 = iv / segV;
        const u1 = (iv + 1) / segV;
        const v0 = iu / segU;
        const v1 = (iu + 1) / segU;
        verts.push(...p00, ...p10, ...p11, ...p00, ...p11, ...p01);
        uvs.push(u0, v0, u0, v1, u1, v1, u0, v0, u1, v1, u1, v0);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return geo;
  };

  for (let i = 0; i < petalCount; i++) {
    const ang = (i / petalCount) * Math.PI * 2;
    const petal = buildPetal(radius * 0.58, radius * 0.96, 0.72);
    petal.rotateX(0.46); // lean dramatically outward in blooming lotus posture
    petal.rotateY(-ang + Math.PI / 2);
    petal.translate(Math.cos(ang) * radius * 0.42, 0.55, Math.sin(ang) * radius * 0.42);
    parts.push(petal);
  }

  if (doubleTier) {
    for (let i = 0; i < petalCount; i++) {
      const ang = ((i + 0.5) / petalCount) * Math.PI * 2;
      const innerPetal = buildPetal(radius * 0.44, radius * 1.12, 0.48);
      innerPetal.rotateX(0.22);
      innerPetal.rotateY(-ang + Math.PI / 2);
      innerPetal.translate(Math.cos(ang) * radius * 0.28, 1.05, Math.sin(ang) * radius * 0.28);
      parts.push(innerPetal);
    }
  }

  return mergeNonIndexedGeometries(parts, true);
}

/**
 * 1 DC Sculpted Buzhou Pantian Bronze Square Seal (`不周番天印 · 覆斗龙钮方印`):
 * Zero plain BoxGeometry! Stepped chamfered base + sloping 覆斗 pyramidal body + arched dragon crest knob.
 */
export function createBronzeSealGeometry(width = 3.2, height = 2.8): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Massive beveled square stamp plinth (bottom 45% of seal)
  const plinth = new THREE.CylinderGeometry(width * 0.66, width * 0.72, height * 0.46, 4, 1);
  plinth.rotateY(Math.PI / 4);
  plinth.translate(0, height * 0.23, 0);
  parts.push(plinth);

  // 2. Stepped chamfered collar & sloping 覆斗 upper terrace (Han imperial seal profile)
  const terrace = new THREE.CylinderGeometry(width * 0.42, width * 0.62, height * 0.28, 4, 1);
  terrace.rotateY(Math.PI / 4);
  terrace.translate(0, height * 0.58, 0);
  parts.push(terrace);

  // 3. Sculpted arched geometric Dragon-Knob crest (龙钮) spanning diagonally across top
  const archSegments = 5;
  for (let i = 0; i < archSegments; i++) {
    const t = i / (archSegments - 1) - 0.5; // -0.5..0.5
    const x = t * width * 0.52;
    const archY = height * 0.72 + Math.cos(t * Math.PI) * height * 0.32;
    const seg = new THREE.BoxGeometry(width * 0.18, height * 0.2, width * 0.22);
    seg.rotateZ(-t * 1.15);
    seg.translate(x, archY, 0);
    parts.push(seg);
  }
  // 4 carved corner bronze fangs gripping plinth corners
  for (let c = 0; c < 4; c++) {
    const a = (c / 4) * Math.PI * 2 + Math.PI / 4;
    const r = width * 0.54;
    const rib = new THREE.BoxGeometry(width * 0.12, height * 0.52, width * 0.12);
    rib.rotateY(-a);
    rib.translate(Math.cos(a) * r, height * 0.27, Math.sin(a) * r);
    parts.push(rib);
  }

  return mergeNonIndexedGeometries(parts, true);
}

/**
 * 1 DC Nested Flat Beveled Bronze Armillary Sphere Rings (`周天浑天星仪`):
 * Zero round TorusGeometry! Uses sharp flat beveled rectangular bronze astronomical bands
 * with cardinal pointer fins and seamless UVs for `BronzeOrnamentStrip.G` 28-mansion ticks.
 */
export function createArmillaryRingsGeometry(radius = 3.2): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const buildFlatBronzeBand = (
    rOuter: number,
    rInner: number,
    bandHeight: number,
    segs: number,
    rotX: number,
    rotY: number,
    rotZ: number
  ): THREE.BufferGeometry => {
    const ringParts: THREE.BufferGeometry[] = [];
    // Outer cylinder wall, inner wall, top & bottom flat beveled rims
    const outer = new THREE.CylinderGeometry(rOuter, rOuter, bandHeight, segs, 1, true);
    const inner = new THREE.CylinderGeometry(rInner, rInner, bandHeight, segs, 1, true);
    // Flip inner winding by negative scale? Better: build thin top/bottom annulus via RingGeometry
    const topRim = new THREE.RingGeometry(rInner, rOuter, segs, 1);
    topRim.rotateX(-Math.PI / 2);
    topRim.translate(0, bandHeight * 0.5, 0);
    const botRim = new THREE.RingGeometry(rInner, rOuter, segs, 1);
    botRim.rotateX(Math.PI / 2);
    botRim.translate(0, -bandHeight * 0.5, 0);
    ringParts.push(outer, inner, topRim, botRim);

    // 4 sculpted cardinal bronze astrolabe pointer fins (四象标针)
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const fin = new THREE.BoxGeometry(0.42, bandHeight * 1.45, 0.12);
      fin.rotateY(-a);
      fin.translate(Math.cos(a) * (rOuter + 0.14), 0, Math.sin(a) * (rOuter + 0.14));
      ringParts.push(fin);
    }

    const band = mergeNonIndexedGeometries(ringParts, true);
    band.rotateX(rotX);
    band.rotateY(rotY);
    band.rotateZ(rotZ);
    return band;
  };

  // Three nested intersecting astronomical bands: Horizon Ring, Ecliptic Ring, Meridian Ring
  parts.push(buildFlatBronzeBand(radius * 1.02, radius * 0.88, 0.24, 24, 0.18, 0, 0.08));
  parts.push(buildFlatBronzeBand(radius * 0.84, radius * 0.72, 0.22, 24, 1.02, 0.45, 0.35));
  parts.push(buildFlatBronzeBand(radius * 0.68, radius * 0.58, 0.18, 20, -0.88, 1.15, -0.4));

  return mergeNonIndexedGeometries(parts, true);
}

/**
 * 1 DC Merged Ring of Sculpted Orbiting Flying Swords (replaces 12 DC separate blade+aura meshes!)
 */
export function createSwordRingMergedGeometry(
  swordGeo: THREE.BufferGeometry,
  count = 6,
  radius = 3.7,
  baseY = 1.9,
  swordScale = 1.38
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2;
    const g = swordGeo.clone();
    // Strip vertex color dependency and generate clean UVs from local X/Y so mineral shader works cleanly!
    const pos = g.getAttribute('position');
    const uvs = new Float32Array(pos.count * 2);
    for (let v = 0; v < pos.count; v++) {
      const lx = pos.getX(v);
      const lz = pos.getZ(v);
      uvs[v * 2] = Math.min(1, Math.max(0, (lz + 0.35) / 0.7));
      uvs[v * 2 + 1] = Math.min(1, Math.max(0, (lx + 0.9) / 2.2));
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.scale(swordScale, swordScale, swordScale);
    // Dynamic staggered banking & swooping dive angle (not stiff flat horizontal circle)
    g.rotateZ(0.24 + (i % 2 === 0 ? 0.14 : -0.1));
    g.rotateY(-ang + Math.PI / 2);
    g.translate(
      Math.cos(ang) * radius,
      baseY + (i % 2) * 0.72 + Math.sin(ang * 2) * 0.25,
      Math.sin(ang) * radius
    );
    parts.push(g);
  }
  return mergeNonIndexedGeometries(parts, true);
}

/**
 * Creates a razor-sharp 2-frame Anisotropic 4/8-Point Starburst Impact Mesh (1 DC, crossed 2 planes
 * so it pops cleanly from both 45° overhead and low angles!).
 */
export function createStarburstQuadMesh(
  colorHex: number,
  size = 3.2
): THREE.Mesh {
  const p1 = new THREE.PlaneGeometry(size, size);
  const p2 = new THREE.PlaneGeometry(size, size);
  p2.rotateX(-Math.PI / 2);
  const p3 = new THREE.PlaneGeometry(size * 0.85, size * 0.85);
  p3.rotateY(Math.PI / 2);
  const merged = mergeNonIndexedGeometries([p1, p2, p3], true);

  const mat = new THREE.MeshBasicMaterial({
    map: getStarburstFlareTexture(),
    color: colorHex,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const mesh = new THREE.Mesh(merged, mat);
  mesh.renderOrder = 24;
  return mesh;
}


// Re-export high-density smooth Catmull-Rom sculpted swords & 44x14 slender Eastern dragon assets
export {
  createHeroHanJianGeometry,
  createMonumentalGrandSwordGeometry,
  createGrandSwordQiWingsGeometry,
  createDragonHeadGeometry,
  createDragonHornAndCrestGeometry,
  createDragonWhiskersGeometry,
  createDragonEyesGeometry,
  ContinuousIceDragonBody,
} from './vfxSculptedModels';
