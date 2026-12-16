import * as THREE from 'three';
import { RealmId } from '../core/types';
import { getVfxPbrTexturePack } from './assets';

/**
 * High-Craft Guochao Xianxia Atmospheric Lighting, Volumetric God-Rays, Swirling Courtyard Mist,
 * Flickering Brazier Flames/Embers, Sanctuary Ward Barrier Shader & Filmic Color Grading.
 *
 * All systems are 100% GPU-driven (zero per-frame JS allocations) and respect Three.js r187
 * `forceSinglePass: true` and WebGL2 `pow(max(0.0001, ...))` safety rules.
 */

export interface RealmAtmosphereSpec {
  bg: number;
  fog: number;
  fogDensity: number;
  horizon: number;
  floor: number;
  cloud: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunColor: number;
  sunIntensity: number;
  demonLight: number;
  demonIntensity: number;
  godRayColor: number;
  godRayIntensity: number;
  mistColor: number;
  mistOpacity: number;
  moteColorA: number;
  moteColorB: number;
  moteCell: number; // 0=smoke, 1=starburst, 2=ember, 3=frost
  petalColor: number;
}

export const REALM_ATMOSPHERE_SPECS: Record<RealmId, RealmAtmosphereSpec> = {
  qingyun: {
    bg: 0x081116,
    fog: 0x0c1920,
    fogDensity: 0.0058,
    horizon: 0x6f8b96,
    floor: 0x465b65,
    cloud: 0x24424e,
    hemiSky: 0x7da4ba,
    hemiGround: 0x132028,
    hemiIntensity: 0.86,
    sunColor: 0xffe2b0,
    sunIntensity: 1.66,
    demonLight: 0xff4620,
    demonIntensity: 1.54,
    godRayColor: 0xf6cf7e,
    godRayIntensity: 0.22,
    mistColor: 0x264250,
    mistOpacity: 0.48,
    moteColorA: 0xffd066,
    moteColorB: 0x56d8e8,
    moteCell: 1,
    petalColor: 0xd94e2a,
  },
  magma: {
    bg: 0x100705,
    fog: 0x190b08,
    fogDensity: 0.006,
    horizon: 0x8f5e4a,
    floor: 0x57433b,
    cloud: 0x6b2c15,
    hemiSky: 0xc98b6a,
    hemiGround: 0x21110b,
    hemiIntensity: 0.84,
    sunColor: 0xffc690,
    sunIntensity: 1.64,
    demonLight: 0xff3b14,
    demonIntensity: 1.86,
    godRayColor: 0xffa652,
    godRayIntensity: 0.22,
    mistColor: 0x612512,
    mistOpacity: 0.44,
    moteColorA: 0xff7b29,
    moteColorB: 0xffe074,
    moteCell: 2,
    petalColor: 0xe6481e,
  },
  glacier: {
    bg: 0x06101a,
    fog: 0x0a1a28,
    fogDensity: 0.0058,
    horizon: 0x6b94ad,
    floor: 0x486170,
    cloud: 0x1d4761,
    hemiSky: 0x82bede,
    hemiGround: 0x112332,
    hemiIntensity: 0.88,
    sunColor: 0xd6f0ff,
    sunIntensity: 1.66,
    demonLight: 0x249be6,
    demonIntensity: 1.48,
    godRayColor: 0xa6e6ff,
    godRayIntensity: 0.24,
    mistColor: 0x214861,
    mistOpacity: 0.48,
    moteColorA: 0xc2f0ff,
    moteColorB: 0x38bdf8,
    moteCell: 3,
    petalColor: 0xb8eeff,
  },
  venom: {
    bg: 0x06120d,
    fog: 0x0b1c15,
    fogDensity: 0.006,
    horizon: 0x5b8570,
    floor: 0x3e584b,
    cloud: 0x184432,
    hemiSky: 0x72b895,
    hemiGround: 0x0f2119,
    hemiIntensity: 0.85,
    sunColor: 0xd8f0c0,
    sunIntensity: 1.62,
    demonLight: 0x1fbf7a,
    demonIntensity: 1.58,
    godRayColor: 0x99e8a8,
    godRayIntensity: 0.22,
    mistColor: 0x1a4533,
    mistOpacity: 0.46,
    moteColorA: 0x4ade80,
    moteColorB: 0xfde047,
    moteCell: 0,
    petalColor: 0x34d399,
  },
  swordtomb: {
    bg: 0x100c08,
    fog: 0x19130c,
    fogDensity: 0.0058,
    horizon: 0x8d7d62,
    floor: 0x544b3c,
    cloud: 0x4c3b20,
    hemiSky: 0xc9b388,
    hemiGround: 0x211b11,
    hemiIntensity: 0.86,
    sunColor: 0xffe0a0,
    sunIntensity: 1.72,
    demonLight: 0xe68a14,
    demonIntensity: 1.6,
    godRayColor: 0xf7d278,
    godRayIntensity: 0.25,
    mistColor: 0x453620,
    mistOpacity: 0.42,
    moteColorA: 0xffd25a,
    moteColorB: 0xfff3c4,
    moteCell: 1,
    petalColor: 0xf5b942,
  },
  chaos: {
    bg: 0x090612,
    fog: 0x110b21,
    fogDensity: 0.006,
    horizon: 0x6e5b8c,
    floor: 0x463d58,
    cloud: 0x362059,
    hemiSky: 0x937ac0,
    hemiGround: 0x181029,
    hemiIntensity: 0.85,
    sunColor: 0xdcc8ff,
    sunIntensity: 1.64,
    demonLight: 0x9b4dff,
    demonIntensity: 1.68,
    godRayColor: 0xc9a3ff,
    godRayIntensity: 0.24,
    mistColor: 0x321e52,
    mistOpacity: 0.46,
    moteColorA: 0xc084fc,
    moteColorB: 0xfde047,
    moteCell: 1,
    petalColor: 0xa78bfa,
  },
};

export interface CombatMoodInput {
  elapsed: number;
  dt: number;
  bossActive: boolean;
  bossPhase2: boolean;
  ultimateActive: boolean;
  gateFlash: number;
  lowHpRatio: number; // 0 = healthy (>=30%), 0..1 = danger urgency
}

/** Merge plain BufferGeometries with matching position/normal/uv attributes into 1 DrawCall. */
function mergeSimpleGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const phase = new Float32Array(totalVerts);
  const indices = new Uint32Array(totalIdx);

  let vOff = 0;
  let iOff = 0;
  for (let gIdx = 0; gIdx < geos.length; gIdx++) {
    const g = geos[gIdx];
    const pAttr = g.attributes.position;
    const nAttr = g.attributes.normal;
    const uAttr = g.attributes.uv;
    const count = pAttr.count;
    for (let i = 0; i < count; i++) {
      pos[(vOff + i) * 3] = pAttr.getX(i);
      pos[(vOff + i) * 3 + 1] = pAttr.getY(i);
      pos[(vOff + i) * 3 + 2] = pAttr.getZ(i);
      norm[(vOff + i) * 3] = nAttr ? nAttr.getX(i) : 0;
      norm[(vOff + i) * 3 + 1] = nAttr ? nAttr.getY(i) : 1;
      norm[(vOff + i) * 3 + 2] = nAttr ? nAttr.getZ(i) : 0;
      uv[(vOff + i) * 2] = uAttr ? uAttr.getX(i) : 0;
      uv[(vOff + i) * 2 + 1] = uAttr ? uAttr.getY(i) : 0;
      phase[vOff + i] = gIdx * 1.37;
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) {
        indices[iOff + i] = g.index.getX(i) + vOff;
      }
      iOff += g.index.count;
    } else {
      for (let i = 0; i < count; i++) {
        indices[iOff + i] = vOff + i;
      }
      iOff += count;
    }
    vOff += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  merged.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

// ==================== 1. VOLUMETRIC HEAVENLY GOD-RAYS (1 DC) ====================

export interface GodRaysHandle {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
}

export function createSanctuaryGodRays(): GodRaysHandle {
  const beamConfigs: Array<{ x: number; y: number; z: number; w: number; h: number; rotY: number; rotZ: number; rotX: number }> = [
    { x: -15.5, y: 12.2, z: -1.8, w: 8.8, h: 28.0, rotY: 0.22, rotZ: -0.34, rotX: 0.14 },
    { x: -12.0, y: 12.8, z: 3.2, w: 7.2, h: 28.0, rotY: -0.18, rotZ: -0.38, rotX: -0.12 },
    { x: -6.5, y: 13.0, z: -4.2, w: 6.4, h: 27.0, rotY: 0.45, rotZ: -0.32, rotX: 0.1 },
    { x: -16.8, y: 11.8, z: 1.0, w: 9.6, h: 27.5, rotY: Math.PI * 0.48, rotZ: -0.28, rotX: 0.16 },
    { x: -8.5, y: 12.4, z: 0.4, w: 7.6, h: 27.0, rotY: -0.62, rotZ: -0.35, rotX: -0.08 },
  ];

  const geos: THREE.BufferGeometry[] = [];
  const mat4 = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);

  for (const b of beamConfigs) {
    const g = new THREE.PlaneGeometry(b.w, b.h);
    pos.set(b.x, b.y, b.z);
    euler.set(b.rotX, b.rotY, b.rotZ, 'YXZ');
    quat.setFromEuler(euler);
    mat4.compose(pos, quat, scale);
    g.applyMatrix4(mat4);
    geos.push(g);
  }

  const merged = mergeSimpleGeos(geos);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xffe49e) },
      uIntensity: { value: 0.34 },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      varying vec2 vUv;
      varying float vPhase;
      varying float vViewFacing;

      void main() {
        vUv = uv;
        vPhase = aPhase;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        vec3 v = normalize(-mvPos.xyz);
        vViewFacing = abs(dot(n, v));
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying float vPhase;
      varying float vViewFacing;

      void main() {
        float across = sin(vUv.x * 3.14159265);
        float beamProfile = pow(max(0.0001, across), 2.1);
        float verticalFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.08, vUv.y);
        float ribbon1 = 0.72 + 0.28 * sin(vUv.x * 11.0 + uTime * 0.42 + vPhase);
        float ribbon2 = 0.78 + 0.22 * sin(vUv.x * 19.0 - uTime * 0.28 + vUv.y * 3.0 + vPhase * 1.7);
        float breathe = 0.86 + 0.14 * sin(uTime * 0.75 + vPhase);
        float angleSoft = smoothstep(0.08, 0.55, vViewFacing);

        float alpha = beamProfile * verticalFade * ribbon1 * ribbon2 * breathe * angleSoft * uIntensity;
        if (alpha < 0.004) discard;
        vec3 col = mix(uColor, vec3(1.0, 0.98, 0.9), beamProfile * 0.32);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });

  const mesh = new THREE.Mesh(merged, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return { mesh, material };
}

// ==================== 2. SWIRLING COURTYARD EDGE MIST & ABYSS VAPOR (1 DC) ====================

export interface EdgeMistHandle {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
}

export function createCourtyardEdgeMist(): EdgeMistHandle {
  const pack = getVfxPbrTexturePack();
  const strips: Array<{ x: number; y: number; z: number; w: number; d: number; rotY: number }> = [
    // South & North bridge chasm vapor hugging parapets (leaves center arena crystal clear!)
    { x: 2.0, y: 0.48, z: 14.4, w: 66.0, d: 10.5, rotY: 0 },
    { x: 2.0, y: 0.48, z: -14.4, w: 66.0, d: 10.5, rotY: 0 },
    // Eastern Demon Spawn Gorge swirling mist curtain
    { x: 29.5, y: 0.85, z: 0.0, w: 14.0, d: 34.0, rotY: 0 },
    // Soft elevated misty veil floating slightly higher along flanks
    { x: 4.0, y: 2.2, z: 16.5, w: 60.0, d: 9.0, rotY: 0 },
    { x: 4.0, y: 2.2, z: -16.5, w: 60.0, d: 9.0, rotY: 0 },
  ];

  const geos: THREE.BufferGeometry[] = [];
  const mat4 = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);

  for (const s of strips) {
    const g = new THREE.PlaneGeometry(s.w, s.d);
    g.rotateX(-Math.PI / 2);
    pos.set(s.x, s.y, s.z);
    euler.set(0, s.rotY, 0);
    quat.setFromEuler(euler);
    mat4.compose(pos, quat, scale);
    g.applyMatrix4(mat4);
    geos.push(g);
  }

  const merged = mergeSimpleGeos(geos);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMap: { value: pack.cloudSea },
      uColor: { value: new THREE.Color(0x5fd6e4) },
      uOpacity: { value: 0.36 },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        vUv = uv;
        vPhase = aPhase;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uMap;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying float vPhase;

      void main() {
        vec2 uv1 = vUv * vec2(2.6, 1.15) + vec2(-uTime * 0.028 + vPhase * 0.13, uTime * 0.012);
        vec2 uv2 = vUv * vec2(1.7, 0.9) + vec2(-uTime * 0.018 - vPhase * 0.07, -uTime * 0.015);
        vec4 s1 = texture2D(uMap, uv1);
        vec4 s2 = texture2D(uMap, uv2);
        float cloud = (s1.a * 0.62 + s2.a * 0.52);

        float edgeX = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        float edgeY = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.66, vUv.y);
        float alpha = cloud * edgeX * edgeY * uOpacity;
        if (alpha < 0.008) discard;

        vec3 inkBase = uColor * 0.42;
        vec3 mistCrest = mix(uColor * 1.08, vec3(0.66, 0.78, 0.84), 0.28);
        vec3 tint = mix(inkBase, mistCrest, clamp(s1.r * 0.75 + 0.18, 0.0, 1.0));
        gl_FragColor = vec4(tint, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });

  const mesh = new THREE.Mesh(merged, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return { mesh, material };
}

// ==================== 3. FLICKERING BRAZIER FLAMES & RISING EMBERS (2 DC) ====================

export interface BrazierFxHandle {
  group: THREE.Group;
  flameMat: THREE.ShaderMaterial;
  emberMat: THREE.ShaderMaterial;
}

export function createBrazierFlamesAndEmbers(
  brazierCoords: Array<[number, number, number, number]> // [x, y, z, scale]
): BrazierFxHandle {
  const group = new THREE.Group();

  // A. Crossed animated flame plumes on every lantern & brazier (1 DC total!)
  const flameGeos: THREE.BufferGeometry[] = [];
  const mat4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const euler = new THREE.Euler();

  for (const [bx, by, bz, bs] of brazierCoords) {
    for (let card = 0; card < 2; card++) {
      const g = new THREE.PlaneGeometry(1.15 * bs, 1.85 * bs);
      g.translate(0, 0.72 * bs, 0);
      pos.set(bx, by, bz);
      euler.set(0, card * Math.PI * 0.5 + 0.38, 0);
      quat.setFromEuler(euler);
      scl.set(1, 1, 1);
      mat4.compose(pos, quat, scl);
      g.applyMatrix4(mat4);
      flameGeos.push(g);
    }
  }

  const mergedFlames = mergeSimpleGeos(flameGeos);
  const flameMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uTime;
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        vUv = uv;
        vPhase = aPhase;
        vec3 p = position;
        float sway = sin(uTime * 7.5 + aPhase * 2.3 + uv.y * 4.5) * 0.11 * uv.y;
        float flutter = cos(uTime * 11.2 + aPhase * 3.1) * 0.06 * uv.y;
        p.x += sway;
        p.z += flutter;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying float vPhase;

      void main() {
        vec2 uv = vUv;
        // Organic flickering flame silhouette (teardrop narrowed upward + dancing tongue)
        float dx = (uv.x - 0.5) * 2.0;
        float wiggle = sin(uv.y * 9.5 - uTime * 11.0 + vPhase) * 0.16 * uv.y;
        float width = mix(0.74, 0.08, pow(max(0.0001, uv.y), 0.82));
        float dist = abs(dx + wiggle) / max(0.05, width);
        float shape = smoothstep(1.0, 0.18, dist) * smoothstep(0.0, 0.16, uv.y) * smoothstep(1.0, 0.2, uv.y);

        float flicker = 0.86 + 0.14 * sin(uTime * 14.5 + vPhase * 4.0);
        float alpha = shape * flicker;
        if (alpha < 0.02) discard;

        // Incandescent white-gold core -> amber -> fiery cinnabar tip
        vec3 core = vec3(1.0, 0.97, 0.78);
        vec3 mid = vec3(1.0, 0.66, 0.18);
        vec3 tip = vec3(0.95, 0.24, 0.08);
        float heat = clamp((1.0 - uv.y * 0.88) * (1.0 - dist * 0.55), 0.0, 1.0);
        vec3 col = mix(tip, mix(mid, core, smoothstep(0.45, 0.92, heat)), smoothstep(0.08, 0.62, heat)) * 1.42;
        gl_FragColor = vec4(col, alpha * 0.92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });

  const flameMesh = new THREE.Mesh(mergedFlames, flameMat);
  flameMesh.frustumCulled = false;
  flameMesh.renderOrder = 12;
  group.add(flameMesh);

  // B. Rising hearth embers swirling upward from every brazier (1 DC total!)
  const embersPerBrazier = 9;
  const totalEmbers = brazierCoords.length * embersPerBrazier;
  const ePos = new Float32Array(totalEmbers * 3);
  const eSeed = new Float32Array(totalEmbers * 3);
  let cursor = 0;
  for (let b = 0; b < brazierCoords.length; b++) {
    const [bx, by, bz] = brazierCoords[b];
    for (let k = 0; k < embersPerBrazier; k++) {
      ePos[cursor * 3] = bx;
      ePos[cursor * 3 + 1] = by + 0.3;
      ePos[cursor * 3 + 2] = bz;
      eSeed[cursor * 3] = 1.1 + ((k * 37 + b * 17) % 10) * 0.16; // rise speed
      eSeed[cursor * 3 + 1] = (k / embersPerBrazier) * Math.PI * 2 + b * 1.1; // phase
      eSeed[cursor * 3 + 2] = 0.25 + ((k * 13 + b * 7) % 8) * 0.09; // swirl radius
      cursor++;
    }
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
  emberGeo.setAttribute('aSeed', new THREE.BufferAttribute(eSeed, 3));

  const emberMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      varying float vLife;
      void main() {
        float spd = aSeed.x;
        float ph = aSeed.y;
        float rad = aSeed.z;
        float life = fract(uTime * 0.34 * spd + ph * 0.159);
        vLife = life;
        vec3 p = position;
        p.y += life * 4.8;
        p.x += sin(uTime * 2.4 + ph + life * 4.2) * rad + life * 0.55;
        p.z += cos(uTime * 2.1 + ph * 1.4 + life * 3.8) * rad;
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPos;
        gl_PointSize = clamp((1.0 - life * 0.55) * (165.0 / max(10.0, -mvPos.z)), 2.2, 8.5);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vLife;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r = length(c) * 2.0;
        if (r > 1.0) discard;
        float glow = pow(max(0.0001, 1.0 - r), 1.8);
        float fade = smoothstep(0.0, 0.14, vLife) * smoothstep(1.0, 0.55, vLife);
        vec3 col = mix(vec3(1.0, 0.92, 0.58), vec3(1.0, 0.36, 0.12), vLife) * 1.45;
        gl_FragColor = vec4(col, glow * fade * 0.9);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const emberPoints = new THREE.Points(emberGeo, emberMat);
  emberPoints.frustumCulled = false;
  emberPoints.renderOrder = 13;
  group.add(emberPoints);

  return { group, flameMat, emberMat };
}

// ==================== 4. SANCTUARY WARD BARRIER SHADER (UPGRADES gateBarrier!) ====================

export function createSanctuaryWardShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFlash: { value: 0 },
      uLowHp: { value: 0 },
      uColor: { value: new THREE.Color(0x42e8dc) },
      uGoldColor: { value: new THREE.Color(0xfde047) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uFlash;
      uniform float uLowHp;
      uniform vec3 uColor;
      uniform vec3 uGoldColor;
      varying vec2 vUv;

      // Crisp procedural hexagonal Taoist ward lattice
      float hexGrid(vec2 p) {
        p *= vec2(18.0, 4.8);
        vec2 r = vec2(1.0, 1.73205);
        vec2 h = r * 0.5;
        vec2 a = mod(p, r) - h;
        vec2 b = mod(p - h, r) - h;
        vec2 gv = dot(a, a) < dot(b, b) ? a : b;
        float edge = max(abs(gv.x), dot(abs(gv), normalize(r)));
        return smoothstep(0.43, 0.495, edge);
      }

      void main() {
        float bottomAnchor = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.16, vUv.y);
        float sideSoft = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x);
        float hex = hexGrid(vUv + vec2(uTime * 0.015, -uTime * 0.06));
        float wave = 0.5 + 0.5 * sin(vUv.x * 26.0 - uTime * 3.2 + sin(vUv.y * 8.0));
        float groundRim = exp(-vUv.y * 8.5) * 0.85;
        float topLine = smoothstep(0.88, 0.98, vUv.y) * smoothstep(1.0, 0.97, vUv.y) * 0.55;

        float dangerPulse = uLowHp * (0.5 + 0.5 * sin(uTime * 7.0));
        vec3 baseCol = mix(uColor, uGoldColor, 0.28 + wave * 0.24);
        vec3 alertCol = vec3(1.0, 0.26, 0.22);
        vec3 col = mix(baseCol, alertCol, clamp(uFlash * 0.88 + dangerPulse * 0.58, 0.0, 1.0));

        float intensity = (0.14 + hex * 0.32 + groundRim * 0.55 + topLine + uFlash * 0.52 + dangerPulse * 0.24);
        float alpha = clamp(intensity * bottomAnchor * sideSoft, 0.0, 0.88);
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(col * (1.15 + uFlash * 0.65), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
}

// ==================== 5. ENHANCED REALM-AWARE QI MOTES & DRIFTING PETALS (2 DC) ====================

export interface EnhancedMotesHandle {
  points: THREE.Points;
  material: THREE.ShaderMaterial;
}

export function createEnhancedAmbientMotes(): EnhancedMotesHandle {
  const count = 185;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4); // x: speed, y: phase, z: size, w: mixRatio

  let s = 0x51494d4f;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    positions[i * 3] = -26 + rand() * 58;
    positions[i * 3 + 1] = 0.5 + rand() * 12.5;
    positions[i * 3 + 2] = (rand() - 0.5) * 32;
    seeds[i * 4] = 0.35 + rand() * 0.65;
    seeds[i * 4 + 1] = rand() * Math.PI * 2;
    seeds[i * 4 + 2] = 7.5 + rand() * 11.5;
    seeds[i * 4 + 3] = rand();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));

  const pack = getVfxPbrTexturePack();
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMap: { value: pack.hitParticlesAtlas },
      uColorA: { value: new THREE.Color(0xffe074) },
      uColorB: { value: new THREE.Color(0x7ef9ff) },
      uCell: { value: 1.0 },
      uSpeedMult: { value: 1.0 },
      uOpacity: { value: 0.78 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime;
      uniform float uSpeedMult;
      varying float vAlpha;
      varying float vMix;

      void main() {
        float speed = aSeed.x * uSpeedMult;
        float phase = aSeed.y;
        float baseSize = aSeed.z;
        vMix = aSeed.w;

        vec3 p = position;
        float span = 12.8;
        float localY = mod(p.y + uTime * speed, span);
        p.y = 0.45 + localY;
        p.x += sin(uTime * 0.58 + phase) * 1.15;
        p.z += cos(uTime * 0.46 + phase * 1.35) * 0.92;

        float edgeFade = smoothstep(0.0, 1.6, localY) * smoothstep(span, span - 2.4, localY);
        float twinkle = 0.52 + 0.48 * sin(uTime * 2.8 + phase * 2.3);
        vAlpha = edgeFade * twinkle;

        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = clamp(baseSize * (44.0 / max(10.0, -mvPosition.z)), 3.0, 18.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uCell;
      uniform float uOpacity;
      varying float vAlpha;
      varying float vMix;

      void main() {
        float col = mod(floor(uCell + 0.5), 2.0);
        float row = floor((uCell + 0.5) * 0.5);
        vec2 cellUv = vec2(col * 0.5 + 0.02 + gl_PointCoord.x * 0.46, (1.0 - row) * 0.5 - 0.02 - gl_PointCoord.y * 0.46);
        vec4 tex = texture2D(uMap, cellUv);
        float a = tex.a * vAlpha * uOpacity;
        if (a < 0.015) discard;
        vec3 baseCol = mix(uColorA, uColorB, step(0.68, vMix));
        gl_FragColor = vec4(tex.rgb * baseCol * 1.35, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  points.renderOrder = 14;
  return { points, material };
}

export interface DriftingPetalsHandle {
  mesh: THREE.InstancedMesh;
  material: THREE.ShaderMaterial;
}

export function createDriftingCourtyardPetals(): DriftingPetalsHandle {
  const count = 42;
  const geo = new THREE.PlaneGeometry(0.46, 0.24);
  const seeds = new Float32Array(count * 4);
  const basePositions = new Float32Array(count * 3);

  let s = 0x77123a9b;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    basePositions[i * 3] = -24 + rand() * 52;
    basePositions[i * 3 + 1] = 1.4 + rand() * 9.5;
    basePositions[i * 3 + 2] = (rand() - 0.5) * 26;
    seeds[i * 4] = 1.6 + rand() * 1.8; // drift speed
    seeds[i * 4 + 1] = rand() * Math.PI * 2; // phase
    seeds[i * 4 + 2] = 0.7 + rand() * 0.75; // scale
    seeds[i * 4 + 3] = rand(); // gold vs jade tint
  }

  geo.setAttribute('aBasePos', new THREE.InstancedBufferAttribute(basePositions, 3));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xc2f5ea) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aBasePos;
      attribute vec4 aSeed;
      uniform float uTime;
      varying vec2 vUv;
      varying float vTint;
      varying float vAlpha;

      void main() {
        vUv = uv;
        vTint = aSeed.w;
        float spd = aSeed.x;
        float ph = aSeed.y;
        float sc = aSeed.z;

        // Gentle mountain cross-breeze drifting from -X/+Z toward +X/-Z
        float spanX = 56.0;
        float wx = mod(aBasePos.x + 26.0 + uTime * spd, spanX) - 26.0;
        float wy = mod(aBasePos.y - uTime * 0.42 + 10.0, 10.5) + 0.6;
        float wz = aBasePos.z + sin(uTime * 0.9 + ph) * 2.1;

        float angleA = uTime * 2.4 + ph;
        float angleB = uTime * 1.7 + ph * 1.6;
        vec3 local = position * sc;
        // 3D tumbling leaf rotation
        float ca = cos(angleA); float sa = sin(angleA);
        local.xy = mat2(ca, -sa, sa, ca) * local.xy;
        float cb = cos(angleB); float sb = sin(angleB);
        local.xz = mat2(cb, -sb, sb, cb) * local.xz;

        vAlpha = smoothstep(0.6, 2.0, wy) * smoothstep(11.1, 8.8, wy) * 0.72;
        vec4 mvPos = modelViewMatrix * vec4(vec3(wx, wy, wz) + local, 1.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec2 vUv;
      varying float vTint;
      varying float vAlpha;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        // Graceful pointed willow leaf / petal silhouette
        float leaf = abs(p.y) / max(0.12, 1.0 - p.x * p.x);
        if (leaf > 0.92) discard;
        float edge = smoothstep(0.92, 0.35, leaf);
        vec3 col = mix(uColor, vec3(1.0, 0.88, 0.52), step(0.65, vTint));
        gl_FragColor = vec4(col * 1.15, edge * vAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });

  const mesh = new THREE.InstancedMesh(geo, material, count);
  const ident = new THREE.Matrix4();
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, ident);
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 15;
  return { mesh, material };
}

// ==================== 6. WEB FILMIC GUOCHAO COLOR GRADING + VIGNETTE PASS ====================

export const GuochaoFilmicGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uVignetteStrength: { value: 0.22 },
    uVignetteColor: { value: new THREE.Color(0x060b0f) },
    uTintAura: { value: new THREE.Color(0x000000) },
    uTintAuraStrength: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignetteStrength;
    uniform vec3 uVignetteColor;
    uniform vec3 uTintAura;
    uniform float uTintAuraStrength;
    varying vec2 vUv;

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;

      // Dark-Ink Slate Filmic Contrast: anchors deep sumi-e flagstones (never gray wash, never crushed black)
      col = pow(max(vec3(0.0001), col), vec3(1.04));

      // Split-toning: cool pine-soot ink shadows + warm antique-gold mineral highlights
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 shadowTint = vec3(0.92, 0.99, 1.04);
      vec3 highlightTint = vec3(1.05, 1.01, 0.94);
      col *= mix(shadowTint, highlightTint, smoothstep(0.16, 0.78, luma));

      // Selective Dunhuang Mineral Vibrance: keeps low-chroma dark slate restrained while making
      // cinnabar red, azurite blue, imperial violet & gold particles pop like jewels (+22% chroma!)
      float cMax = max(col.r, max(col.g, col.b));
      float cMin = min(col.r, min(col.g, col.b));
      float chroma = cMax - cMin;
      float mineralBoost = 1.05 + smoothstep(0.06, 0.36, chroma) * 0.22;
      col = mix(vec3(luma), col, mineralBoost);

      // Sumi-e peripheral ink-wash depth framing (sRGB space for rich dark slate edges)
      vec3 vigSrgb = pow(max(vec3(0.0001), uVignetteColor), vec3(1.0 / 2.2));
      vec2 centered = (vUv - 0.5) * vec2(1.06, 1.0);
      float dist = length(centered);
      float vig = smoothstep(0.42, 0.96, dist);
      col = mix(col, vigSrgb, vig * uVignetteStrength);
      col += uTintAura * vig * uTintAuraStrength;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), tex.a);
    }
  `,
};
