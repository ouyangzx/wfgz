import * as THREE from 'three';
import { getVfxPbrTexturePack } from './assets';

// ==================== SHARED CACHED TEXTURES & HELPERS ====================

function getSlashTexture(): THREE.Texture {
  return getVfxPbrTexturePack().slashArcBrush;
}

function getParryWaveTexture(): THREE.Texture {
  return getVfxPbrTexturePack().parryWaveBrush;
}

function getSealTexture(): THREE.Texture {
  return getVfxPbrTexturePack().daoistSeal;
}

/** Shared scratch objects for zero-GC matrix composition */
const scratchPos = new THREE.Vector3();
const scratchQuat = new THREE.Quaternion();
const scratchScale = new THREE.Vector3();
const scratchEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const scratchMat4 = new THREE.Matrix4();
const scratchColor = new THREE.Color();
const scratchRollQuat = new THREE.Quaternion();
const scratchZAxis = new THREE.Vector3(0, 0, 1);

function writeMat4ToInstanceArray(arr: Float32Array, index: number, mat: THREE.Matrix4): void {
  const src = mat.elements;
  const off = index * 16;
  arr[off] = src[0];
  arr[off + 1] = src[1];
  arr[off + 2] = src[2];
  arr[off + 3] = src[3];
  arr[off + 4] = src[4];
  arr[off + 5] = src[5];
  arr[off + 6] = src[6];
  arr[off + 7] = src[7];
  arr[off + 8] = src[8];
  arr[off + 9] = src[9];
  arr[off + 10] = src[10];
  arr[off + 11] = src[11];
  arr[off + 12] = src[12];
  arr[off + 13] = src[13];
  arr[off + 14] = src[14];
  arr[off + 15] = src[15];
}

// ==================== 1. INSTANCED SLASH ARC POOL (28 -> 1 DC) ====================

const SLASH_VERT = /* glsl */ `
  attribute vec3 aColor;
  attribute vec4 aMeta; // (progress, intensity, fade, unused)
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec4 vMeta;

  void main() {
    vUv = uv;
    vColor = aColor;
    vMeta = aMeta;
    vec4 mvPos = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      mvPos = instanceMatrix * mvPos;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * mvPos;
  }
`;

const SLASH_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec4 vMeta;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    float alpha = tex.a * vMeta.z;
    if (alpha < 0.01) discard;
    float hotCore = smoothstep(0.68, 0.98, tex.r);
    vec3 col = mix(vColor * tex.rgb * 1.24, vec3(1.16, 1.08, 0.88), hotCore * 0.42) * vMeta.y;
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class InstancedSlashArcPool {
  public readonly mesh: THREE.InstancedMesh;
  public readonly maxCount: number;
  private readonly geometry: THREE.PlaneGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly colors: Float32Array;
  private readonly metas: Float32Array;
  private readonly colorAttr: THREE.InstancedBufferAttribute;
  private readonly metaAttr: THREE.InstancedBufferAttribute;

  // Compact SOA state arrays (0..activeCount-1 are always live)
  private readonly posX: Float32Array;
  private readonly posY: Float32Array;
  private readonly posZ: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly baseScale: Float32Array;
  private readonly startYaw: Float32Array;
  private readonly tiltX: Float32Array;
  private readonly sweepDir: Float32Array;
  private readonly colR: Float32Array;
  private readonly colG: Float32Array;
  private readonly colB: Float32Array;

  private activeCount = 0;
  private wasEmpty = true;

  constructor(scene?: THREE.Scene, maxCount = 28) {
    this.maxCount = Math.max(1, maxCount);
    this.geometry = new THREE.PlaneGeometry(1.45, 0.78);

    this.colors = new Float32Array(this.maxCount * 3);
    this.metas = new Float32Array(this.maxCount * 4);
    this.colorAttr = new THREE.InstancedBufferAttribute(this.colors, 3);
    this.colorAttr.setUsage(THREE.DynamicDrawUsage);
    this.metaAttr = new THREE.InstancedBufferAttribute(this.metas, 4);
    this.metaAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('aColor', this.colorAttr);
    this.geometry.setAttribute('aMeta', this.metaAttr);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: getSlashTexture() },
      },
      vertexShader: SLASH_VERT,
      fragmentShader: SLASH_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, this.maxCount);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 18;
    this.mesh.count = 0;

    this.posX = new Float32Array(this.maxCount);
    this.posY = new Float32Array(this.maxCount);
    this.posZ = new Float32Array(this.maxCount);
    this.life = new Float32Array(this.maxCount);
    this.maxLife = new Float32Array(this.maxCount);
    this.baseScale = new Float32Array(this.maxCount);
    this.startYaw = new Float32Array(this.maxCount);
    this.tiltX = new Float32Array(this.maxCount);
    this.sweepDir = new Float32Array(this.maxCount);
    this.colR = new Float32Array(this.maxCount);
    this.colG = new Float32Array(this.maxCount);
    this.colB = new Float32Array(this.maxCount);

    scene?.add(this.mesh);
  }

  private findOldestSlot(): number {
    let oldest = 0;
    let maxRatio = -1;
    for (let i = 0; i < this.activeCount; i++) {
      const r = this.life[i] / this.maxLife[i];
      if (r > maxRatio) {
        maxRatio = r;
        oldest = i;
      }
    }
    return oldest;
  }

  private writeSlotGpu(i: number, t: number): void {
    const easeOut = 1 - (1 - t) * (1 - t);
    const s = this.baseScale[i] * (0.65 + easeOut * 0.85);
    const yaw = this.startYaw[i] + this.sweepDir[i] * easeOut * 1.45;
    const fade = t < 0.18 ? 0.88 : Math.max(0, 0.88 * (1 - (t - 0.18) / 0.82));
    const intensity = 1.18 - t * 0.28;

    scratchPos.set(this.posX[i], this.posY[i], this.posZ[i]);
    scratchEuler.set(this.tiltX[i], yaw, 0, 'YXZ');
    scratchQuat.setFromEuler(scratchEuler);
    scratchScale.set(s, s, 1);
    scratchMat4.compose(scratchPos, scratchQuat, scratchScale);
    writeMat4ToInstanceArray(this.mesh.instanceMatrix.array as Float32Array, i, scratchMat4);

    const c3 = i * 3;
    this.colors[c3] = this.colR[i];
    this.colors[c3 + 1] = this.colG[i];
    this.colors[c3 + 2] = this.colB[i];

    const m4 = i * 4;
    this.metas[m4] = t;
    this.metas[m4 + 1] = intensity;
    this.metas[m4 + 2] = fade;
    this.metas[m4 + 3] = 0;
  }

  public spawn(
    x: number,
    y: number,
    z: number,
    angle: number,
    scale: number,
    colorHex: number,
    duration = 0.22
  ): void {
    const idx = this.activeCount < this.maxCount ? this.activeCount++ : this.findOldestSlot();
    scratchColor.setHex(colorHex);

    this.posX[idx] = x;
    this.posY[idx] = y;
    this.posZ[idx] = z;
    this.life[idx] = 0;
    this.maxLife[idx] = Math.max(0.08, duration);
    this.baseScale[idx] = scale;
    this.startYaw[idx] = angle;
    this.tiltX[idx] = -Math.PI * 0.5 + (Math.random() - 0.5) * 0.45;
    this.sweepDir[idx] = Math.random() > 0.5 ? 1 : -1;
    this.colR[idx] = scratchColor.r;
    this.colG[idx] = scratchColor.g;
    this.colB[idx] = scratchColor.b;

    this.writeSlotGpu(idx, 0);
    this.mesh.count = this.activeCount;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
    this.metaAttr.needsUpdate = true;
    this.wasEmpty = false;
  }

  /** Drop-in alias for legacy SlashArcSystem.spawnSlash */
  public spawnSlash(
    x: number,
    y: number,
    z: number,
    angle: number,
    scale: number,
    colorHex: number,
    duration = 0.22
  ): void {
    this.spawn(x, y, z, angle, scale, colorHex, duration);
  }

  /** Drop-in alias for legacy SlashArcSystem.spawnCrossSlash (used by sword_myriad re-seek flash!) */
  public spawnCrossSlash(x: number, y: number, z: number, scale: number, colorHex: number): void {
    const a = Math.random() * Math.PI * 2;
    this.spawn(x, y, z, a, scale, colorHex, 0.26);
    this.spawn(x, y + 0.18, z, a + Math.PI * 0.55, scale * 1.12, 0xffffff, 0.22);
  }

  public update(dt: number): void {
    if (this.activeCount === 0) {
      if (!this.wasEmpty) {
        this.mesh.count = 0;
        this.wasEmpty = true;
      }
      return;
    }

    let i = 0;
    while (i < this.activeCount) {
      const nextLife = this.life[i] + dt;
      const maxL = this.maxLife[i];
      if (nextLife >= maxL) {
        const last = this.activeCount - 1;
        if (i !== last) {
          this.posX[i] = this.posX[last];
          this.posY[i] = this.posY[last];
          this.posZ[i] = this.posZ[last];
          this.life[i] = this.life[last];
          this.maxLife[i] = this.maxLife[last];
          this.baseScale[i] = this.baseScale[last];
          this.startYaw[i] = this.startYaw[last];
          this.tiltX[i] = this.tiltX[last];
          this.sweepDir[i] = this.sweepDir[last];
          this.colR[i] = this.colR[last];
          this.colG[i] = this.colG[last];
          this.colB[i] = this.colB[last];
        }
        this.activeCount = last;
        continue;
      }
      this.life[i] = nextLife;
      this.writeSlotGpu(i, nextLife / maxL);
      i += 1;
    }

    this.mesh.count = this.activeCount;
    if (this.activeCount > 0) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.colorAttr.needsUpdate = true;
      this.metaAttr.needsUpdate = true;
      this.wasEmpty = false;
    } else {
      this.wasEmpty = true;
    }
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public reset(): void {
    this.activeCount = 0;
    this.mesh.count = 0;
    this.wasEmpty = true;
  }

  public clear(): void {
    this.reset();
  }

  public dispose(): void {
    this.mesh.parent?.remove(this.mesh);
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}

// ==================== 2. INSTANCED 4x4 FLIPBOOK EXPLOSION POOL (26 -> 1 DC) ====================

const FLIPBOOK_VERT = /* glsl */ `
  attribute vec3 aColor;
  attribute vec4 aFrameData; // (frameFloat 0..15, opacity, intensity, unused)
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec4 vFrameData;

  void main() {
    vUv = uv;
    vColor = aColor;
    vFrameData = aFrameData;
    vec4 mvPos = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      mvPos = instanceMatrix * mvPos;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * mvPos;
  }
`;

const FLIPBOOK_FRAG = /* glsl */ `
  uniform sampler2D uMapFire;
  uniform sampler2D uMapFrost;
  uniform sampler2D uMapThunderVoid;
  uniform sampler2D uMapVenomWood;
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec4 vFrameData;

  vec4 sampleFlipbookFrame(float idx, vec2 uv, float sheet) {
    float col = mod(idx, 4.0);
    float row = floor(idx * 0.25);
    vec2 cellUv = vec2(col * 0.25 + 0.002 + uv.x * 0.246, 1.0 - (row + 1.0) * 0.25 + 0.002 + uv.y * 0.246);
    if (sheet > 2.5) return texture2D(uMapVenomWood, cellUv);
    if (sheet > 1.5) return texture2D(uMapThunderVoid, cellUv);
    if (sheet > 0.5) return texture2D(uMapFrost, cellUv);
    return texture2D(uMapFire, cellUv);
  }

  void main() {
    float f = clamp(vFrameData.x, 0.0, 15.0);
    float f0 = floor(f);
    float f1 = min(15.0, f0 + 1.0);
    float frac = f - f0;

    vec4 s0 = sampleFlipbookFrame(f0, vUv, vFrameData.w);
    vec4 s1 = sampleFlipbookFrame(f1, vUv, vFrameData.w);
    vec4 tex = mix(s0, s1, frac);

    float alpha = tex.a * vFrameData.y;
    if (alpha < 0.015) discard;

    // Preserve hand-painted Dunhuang Mineral RGB richness with crisp contrast over dark-ink slate
    vec3 tint = mix(vec3(1.0), vColor, 0.56);
    float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
    vec3 col = tex.rgb * tint * (1.16 + smoothstep(0.55, 0.98, lum) * 0.34) * vFrameData.z;
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class InstancedFlipbookExplosionPool {
  public readonly mesh: THREE.InstancedMesh;
  public readonly maxCount: number;
  private readonly geometry: THREE.PlaneGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly colors: Float32Array;
  private readonly frameData: Float32Array;
  private readonly colorAttr: THREE.InstancedBufferAttribute;
  private readonly frameAttr: THREE.InstancedBufferAttribute;

  private readonly posX: Float32Array;
  private readonly posY: Float32Array;
  private readonly posZ: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly baseScale: Float32Array;
  private readonly rollAngle: Float32Array;
  private readonly spinSpeed: Float32Array;
  private readonly colR: Float32Array;
  private readonly colG: Float32Array;
  private readonly colB: Float32Array;
  private readonly sheetKind: Float32Array;

  private activeCount = 0;
  private wasEmpty = true;

  constructor(scene?: THREE.Scene, maxCount = 26) {
    this.maxCount = Math.max(1, maxCount);
    this.geometry = new THREE.PlaneGeometry(1, 1);

    this.colors = new Float32Array(this.maxCount * 3);
    this.frameData = new Float32Array(this.maxCount * 4);
    this.colorAttr = new THREE.InstancedBufferAttribute(this.colors, 3);
    this.colorAttr.setUsage(THREE.DynamicDrawUsage);
    this.frameAttr = new THREE.InstancedBufferAttribute(this.frameData, 4);
    this.frameAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('aColor', this.colorAttr);
    this.geometry.setAttribute('aFrameData', this.frameAttr);

    const pack = getVfxPbrTexturePack();
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMapFire: { value: pack.flipbookFire },
        uMapFrost: { value: pack.flipbookFrost },
        uMapThunderVoid: { value: pack.flipbookThunderVoid },
        uMapVenomWood: { value: pack.flipbookVenomWood },
      },
      vertexShader: FLIPBOOK_VERT,
      fragmentShader: FLIPBOOK_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, this.maxCount);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 19;
    this.mesh.count = 0;

    this.posX = new Float32Array(this.maxCount);
    this.posY = new Float32Array(this.maxCount);
    this.posZ = new Float32Array(this.maxCount);
    this.life = new Float32Array(this.maxCount);
    this.maxLife = new Float32Array(this.maxCount);
    this.baseScale = new Float32Array(this.maxCount);
    this.rollAngle = new Float32Array(this.maxCount);
    this.spinSpeed = new Float32Array(this.maxCount);
    this.colR = new Float32Array(this.maxCount);
    this.colG = new Float32Array(this.maxCount);
    this.colB = new Float32Array(this.maxCount);
    this.sheetKind = new Float32Array(this.maxCount);

    scene?.add(this.mesh);
  }

  private findOldestSlot(): number {
    let oldest = 0;
    let maxRatio = -1;
    for (let i = 0; i < this.activeCount; i++) {
      const r = this.life[i] / this.maxLife[i];
      if (r > maxRatio) {
        maxRatio = r;
        oldest = i;
      }
    }
    return oldest;
  }

  private writeSlotGpu(i: number, t: number, cameraQuat?: THREE.Quaternion): void {
    const s = this.baseScale[i] * (0.78 + t * 0.48);
    const opacity = t < 0.72 ? 1.0 : Math.max(0, 1 - (t - 0.72) / 0.28);
    const intensity = 1.15 - t * 0.25;

    scratchPos.set(this.posX[i], this.posY[i], this.posZ[i]);
    if (cameraQuat) {
      scratchRollQuat.setFromAxisAngle(scratchZAxis, this.rollAngle[i]);
      scratchQuat.copy(cameraQuat).multiply(scratchRollQuat);
    } else {
      scratchEuler.set(-0.82, -0.1, this.rollAngle[i], 'XYZ');
      scratchQuat.setFromEuler(scratchEuler);
    }
    scratchScale.set(s, s, s);
    scratchMat4.compose(scratchPos, scratchQuat, scratchScale);
    writeMat4ToInstanceArray(this.mesh.instanceMatrix.array as Float32Array, i, scratchMat4);

    const c3 = i * 3;
    this.colors[c3] = this.colR[i];
    this.colors[c3 + 1] = this.colG[i];
    this.colors[c3 + 2] = this.colB[i];

    const f4 = i * 4;
    this.frameData[f4] = t * 15.0;
    this.frameData[f4 + 1] = opacity;
    this.frameData[f4 + 2] = intensity;
    this.frameData[f4 + 3] = this.sheetKind[i];
  }

  public spawn(
    x: number,
    y: number,
    z: number,
    scale: number,
    colorHex: number,
    duration = 0.42
  ): void {
    const idx = this.activeCount < this.maxCount ? this.activeCount++ : this.findOldestSlot();
    scratchColor.setHex(colorHex);

    this.posX[idx] = x;
    this.posY[idx] = y;
    this.posZ[idx] = z;
    this.life[idx] = 0;
    this.maxLife[idx] = Math.max(0.14, duration);
    this.baseScale[idx] = scale;
    this.rollAngle[idx] = Math.random() * Math.PI * 2;
    this.spinSpeed[idx] = (Math.random() > 0.5 ? 1 : -1) * (0.4 + Math.random() * 0.7);
    this.colR[idx] = scratchColor.r;
    this.colG[idx] = scratchColor.g;
    this.colB[idx] = scratchColor.b;
    const rCh = (colorHex >> 16) & 0xff;
    const gCh = (colorHex >> 8) & 0xff;
    const bCh = colorHex & 0xff;
    // 4-sheet elemental routing: 3=Venom/Wood green, 2=Thunder/Void purple-indigo, 1=Water/Ice cyan, 0=Fire/Metal/Earth
    if (gCh > rCh + 24 && gCh > bCh + 14) {
      this.sheetKind[idx] = 3.0;
    } else if (bCh > 150 && rCh > 90 && gCh < 165) {
      this.sheetKind[idx] = 2.0;
    } else if (bCh > rCh + 24) {
      this.sheetKind[idx] = 1.0;
    } else {
      this.sheetKind[idx] = 0.0;
    }

    this.writeSlotGpu(idx, 0);
    this.mesh.count = this.activeCount;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
    this.frameAttr.needsUpdate = true;
    this.wasEmpty = false;
  }

  /** Drop-in alias for legacy FlipbookExplosionSystem.spawnExplosion */
  public spawnExplosion(
    x: number,
    y: number,
    z: number,
    scale: number,
    colorHex: number,
    duration = 0.42
  ): void {
    this.spawn(x, y, z, scale, colorHex, duration);
  }

  public update(dt: number, cameraQuat?: THREE.Quaternion): void {
    if (this.activeCount === 0) {
      if (!this.wasEmpty) {
        this.mesh.count = 0;
        this.wasEmpty = true;
      }
      return;
    }

    let i = 0;
    while (i < this.activeCount) {
      const nextLife = this.life[i] + dt;
      const maxL = this.maxLife[i];
      if (nextLife >= maxL) {
        const last = this.activeCount - 1;
        if (i !== last) {
          this.posX[i] = this.posX[last];
          this.posY[i] = this.posY[last];
          this.posZ[i] = this.posZ[last];
          this.life[i] = this.life[last];
          this.maxLife[i] = this.maxLife[last];
          this.baseScale[i] = this.baseScale[last];
          this.rollAngle[i] = this.rollAngle[last];
          this.spinSpeed[i] = this.spinSpeed[last];
          this.colR[i] = this.colR[last];
          this.colG[i] = this.colG[last];
          this.colB[i] = this.colB[last];
          this.sheetKind[i] = this.sheetKind[last];
        }
        this.activeCount = last;
        continue;
      }
      this.life[i] = nextLife;
      this.rollAngle[i] += this.spinSpeed[i] * dt;
      this.writeSlotGpu(i, nextLife / maxL, cameraQuat);
      i += 1;
    }

    this.mesh.count = this.activeCount;
    if (this.activeCount > 0) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.colorAttr.needsUpdate = true;
      this.frameAttr.needsUpdate = true;
      this.wasEmpty = false;
    } else {
      this.wasEmpty = true;
    }
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public reset(): void {
    this.activeCount = 0;
    this.mesh.count = 0;
    this.wasEmpty = true;
  }

  public clear(): void {
    this.reset();
  }

  public dispose(): void {
    this.mesh.parent?.remove(this.mesh);
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}

// ==================== 3. INSTANCED CAST SEAL & VERTICAL BAGUA HALO POOL (12 -> 1 DC) ====================

export interface CastSealSpawnOptions {
  /** Override Y height (defaults to 0.14 horizontal, 2.1 vertical) */
  y?: number;
  /** Upright vertical Bagua Sword Halo behind Hero for sword_myriad */
  vertical?: boolean;
  /** Horizontal yaw facing angle (radians) when vertical is true */
  yaw?: number;
  /** Spin angular speed in rad/s (default 3.8 horizontal, 2.1 vertical) */
  spinSpeed?: number;
  /** Emissive brightness multiplier */
  intensity?: number;
}

const SEAL_VERT = /* glsl */ `
  attribute vec3 aColor;
  attribute vec4 aMeta; // (progress, intensity, alpha, verticalMode)
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec4 vMeta;

  void main() {
    vUv = uv;
    vColor = aColor;
    vMeta = aMeta;
    vec4 mvPos = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      mvPos = instanceMatrix * mvPos;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * mvPos;
  }
`;

const SEAL_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec4 vMeta;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    float alpha = tex.a * vMeta.z;
    if (alpha < 0.01) discard;

    // For vertical sword_myriad Bagua Halo (vMeta.w > 0.5), add subtle cyan-gold dual-ring shimmer
    vec2 centered = vUv - 0.5;
    float dist = length(centered) * 2.0;
    float ringBoost = vMeta.w > 0.5
      ? smoothstep(0.68, 0.88, dist) * (1.0 - smoothstep(0.92, 1.0, dist)) * 0.55
      : 0.0;

    vec3 rimGold = vec3(1.0, 0.92, 0.62);
    vec3 col = mix(vColor * tex.rgb, rimGold, ringBoost + smoothstep(0.7, 0.98, tex.r) * 0.35) * vMeta.y;
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class InstancedCastSealPool {
  public readonly mesh: THREE.InstancedMesh;
  public readonly maxCount: number;
  private readonly geometry: THREE.PlaneGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly colors: Float32Array;
  private readonly metas: Float32Array;
  private readonly colorAttr: THREE.InstancedBufferAttribute;
  private readonly metaAttr: THREE.InstancedBufferAttribute;

  private readonly posX: Float32Array;
  private readonly posY: Float32Array;
  private readonly posZ: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly baseScale: Float32Array;
  private readonly spinAngle: Float32Array;
  private readonly spinSpeed: Float32Array;
  private readonly yaw: Float32Array;
  private readonly vertical: Uint8Array;
  private readonly intensity: Float32Array;
  private readonly colR: Float32Array;
  private readonly colG: Float32Array;
  private readonly colB: Float32Array;

  private activeCount = 0;
  private wasEmpty = true;

  constructor(scene?: THREE.Scene, maxCount = 12) {
    this.maxCount = Math.max(1, maxCount);
    this.geometry = new THREE.PlaneGeometry(1, 1);

    this.colors = new Float32Array(this.maxCount * 3);
    this.metas = new Float32Array(this.maxCount * 4);
    this.colorAttr = new THREE.InstancedBufferAttribute(this.colors, 3);
    this.colorAttr.setUsage(THREE.DynamicDrawUsage);
    this.metaAttr = new THREE.InstancedBufferAttribute(this.metas, 4);
    this.metaAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('aColor', this.colorAttr);
    this.geometry.setAttribute('aMeta', this.metaAttr);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: getSealTexture() },
      },
      vertexShader: SEAL_VERT,
      fragmentShader: SEAL_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, this.maxCount);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 14;
    this.mesh.count = 0;

    this.posX = new Float32Array(this.maxCount);
    this.posY = new Float32Array(this.maxCount);
    this.posZ = new Float32Array(this.maxCount);
    this.life = new Float32Array(this.maxCount);
    this.maxLife = new Float32Array(this.maxCount);
    this.baseScale = new Float32Array(this.maxCount);
    this.spinAngle = new Float32Array(this.maxCount);
    this.spinSpeed = new Float32Array(this.maxCount);
    this.yaw = new Float32Array(this.maxCount);
    this.vertical = new Uint8Array(this.maxCount);
    this.intensity = new Float32Array(this.maxCount);
    this.colR = new Float32Array(this.maxCount);
    this.colG = new Float32Array(this.maxCount);
    this.colB = new Float32Array(this.maxCount);

    scene?.add(this.mesh);
  }

  private findOldestSlot(): number {
    let oldest = 0;
    let maxRatio = -1;
    for (let i = 0; i < this.activeCount; i++) {
      const r = this.life[i] / this.maxLife[i];
      if (r > maxRatio) {
        maxRatio = r;
        oldest = i;
      }
    }
    return oldest;
  }

  private writeSlotGpu(i: number, t: number): void {
    const isVert = this.vertical[i] === 1;
    const easeOut = 1 - (1 - t) * (1 - t);
    const sc = isVert
      ? this.baseScale[i] * (0.72 + easeOut * 0.34)
      : this.baseScale[i] * (0.55 + easeOut * 0.65);

    const fadeIn = Math.min(1, t / 0.16);
    const fadeOut = Math.pow(Math.max(0, 1 - t), isVert ? 1.35 : 1.55);
    const baseAlpha = isVert ? 0.86 : 0.68;
    const alpha = baseAlpha * fadeIn * fadeOut;

    scratchPos.set(this.posX[i], this.posY[i], this.posZ[i]);
    if (isVert) {
      // Upright halo facing along yaw, spinning smoothly around its local Z axis
      scratchEuler.set(0, this.yaw[i], this.spinAngle[i], 'YXZ');
    } else {
      // Horizontal ground seal lying flat on XZ, spinning around its local Z normal
      scratchEuler.set(-Math.PI * 0.5, 0, this.spinAngle[i], 'XYZ');
    }
    scratchQuat.setFromEuler(scratchEuler);
    scratchScale.set(sc, sc, 1);
    scratchMat4.compose(scratchPos, scratchQuat, scratchScale);
    writeMat4ToInstanceArray(this.mesh.instanceMatrix.array as Float32Array, i, scratchMat4);

    const c3 = i * 3;
    this.colors[c3] = this.colR[i];
    this.colors[c3 + 1] = this.colG[i];
    this.colors[c3 + 2] = this.colB[i];

    const m4 = i * 4;
    this.metas[m4] = t;
    this.metas[m4 + 1] = this.intensity[i];
    this.metas[m4 + 2] = alpha;
    this.metas[m4 + 3] = isVert ? 1 : 0;
  }

  public spawn(
    x: number,
    z: number,
    scale: number,
    colorHex: number,
    duration = 0.36,
    opts?: CastSealSpawnOptions
  ): void {
    const idx = this.activeCount < this.maxCount ? this.activeCount++ : this.findOldestSlot();
    const isVert = Boolean(opts?.vertical);
    scratchColor.setHex(colorHex);

    this.posX[idx] = x;
    this.posY[idx] = opts?.y ?? (isVert ? 2.1 : 0.14);
    this.posZ[idx] = z;
    this.life[idx] = 0;
    this.maxLife[idx] = Math.max(0.16, duration);
    this.baseScale[idx] = Math.max(1.6, scale);
    this.spinAngle[idx] = Math.random() * Math.PI * 2;
    this.spinSpeed[idx] = opts?.spinSpeed ?? (isVert ? 2.1 : 3.8);
    this.yaw[idx] = opts?.yaw ?? Math.PI * 0.5;
    this.vertical[idx] = isVert ? 1 : 0;
    this.intensity[idx] = opts?.intensity ?? (isVert ? 1.28 : 1.05);
    this.colR[idx] = scratchColor.r;
    this.colG[idx] = scratchColor.g;
    this.colB[idx] = scratchColor.b;

    this.writeSlotGpu(idx, 0);
    this.mesh.count = this.activeCount;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
    this.metaAttr.needsUpdate = true;
    this.wasEmpty = false;
  }

  /** Drop-in alias for legacy CastSealSystem.spawnSeal (now supports optional vertical halo!) */
  public spawnSeal(
    x: number,
    z: number,
    scale: number,
    colorHex: number,
    duration = 0.36,
    opts?: CastSealSpawnOptions
  ): void {
    this.spawn(x, z, scale, colorHex, duration, opts);
  }

  /** Convenience helper for sword_myriad upright 4.8m cyan-gold Bagua Sword Halo behind hero */
  public spawnVerticalHalo(
    x: number,
    y: number,
    z: number,
    yaw = Math.PI * 0.5,
    scale = 4.8,
    colorHex = 0x5ce1e6,
    duration = 0.45
  ): void {
    this.spawn(x, z, scale, colorHex, duration, {
      y,
      vertical: true,
      yaw,
      spinSpeed: 2.2,
      intensity: 1.32,
    });
  }

  public update(dt: number): void {
    if (this.activeCount === 0) {
      if (!this.wasEmpty) {
        this.mesh.count = 0;
        this.wasEmpty = true;
      }
      return;
    }

    let i = 0;
    while (i < this.activeCount) {
      const nextLife = this.life[i] + dt;
      const maxL = this.maxLife[i];
      if (nextLife >= maxL) {
        const last = this.activeCount - 1;
        if (i !== last) {
          this.posX[i] = this.posX[last];
          this.posY[i] = this.posY[last];
          this.posZ[i] = this.posZ[last];
          this.life[i] = this.life[last];
          this.maxLife[i] = this.maxLife[last];
          this.baseScale[i] = this.baseScale[last];
          this.spinAngle[i] = this.spinAngle[last];
          this.spinSpeed[i] = this.spinSpeed[last];
          this.yaw[i] = this.yaw[last];
          this.vertical[i] = this.vertical[last];
          this.intensity[i] = this.intensity[last];
          this.colR[i] = this.colR[last];
          this.colG[i] = this.colG[last];
          this.colB[i] = this.colB[last];
        }
        this.activeCount = last;
        continue;
      }
      this.life[i] = nextLife;
      this.spinAngle[i] += this.spinSpeed[i] * dt;
      this.writeSlotGpu(i, nextLife / maxL);
      i += 1;
    }

    this.mesh.count = this.activeCount;
    if (this.activeCount > 0) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.colorAttr.needsUpdate = true;
      this.metaAttr.needsUpdate = true;
      this.wasEmpty = false;
    } else {
      this.wasEmpty = true;
    }
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public reset(): void {
    this.activeCount = 0;
    this.mesh.count = 0;
    this.wasEmpty = true;
  }

  public clear(): void {
    this.reset();
  }

  public dispose(): void {
    this.mesh.parent?.remove(this.mesh);
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}

// ==================== 4. INSTANCED CALLIGRAPHY PARRY WAVE POOL (16 -> 1 DC, ZERO NEW/DISPOSE) ====================

const GHOST_VERT = /* glsl */ `
  attribute vec3 aColor;
  attribute vec4 aMeta; // (progress, alpha, unused, unused)
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec4 vMeta;

  void main() {
    vUv = uv;
    vColor = aColor;
    vMeta = aMeta;
    vec4 mvPos = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      mvPos = instanceMatrix * mvPos;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * mvPos;
  }
`;

const GHOST_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec4 vMeta;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    float alpha = tex.a * vMeta.y;
    if (alpha < 0.012) discard;
    float core = smoothstep(0.55, 0.96, max(tex.r, max(tex.g, tex.b)));
    vec3 tint = mix(vec3(1.0), vColor, 0.55);
    vec3 col = mix(tex.rgb * tint, vec3(1.0, 0.98, 0.88), core * 0.42) * 1.32;
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class DashGhostInstancedPool {
  public readonly mesh: THREE.InstancedMesh;
  public readonly maxCount: number;
  private readonly geometry: THREE.PlaneGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly colors: Float32Array;
  private readonly metas: Float32Array;
  private readonly colorAttr: THREE.InstancedBufferAttribute;
  private readonly metaAttr: THREE.InstancedBufferAttribute;

  private readonly posX: Float32Array;
  private readonly posY: Float32Array;
  private readonly posZ: Float32Array;
  private readonly yaw: Float32Array;
  private readonly baseScale: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly colR: Float32Array;
  private readonly colG: Float32Array;
  private readonly colB: Float32Array;

  private activeCount = 0;
  private wasEmpty = true;

  constructor(scene?: THREE.Scene, maxCount = 16) {
    this.maxCount = Math.max(1, maxCount);
    // Wave-1 Part 2: Replace legacy 5-sided ConeGeometry with wide sweeping calligraphy parry wave plane!
    this.geometry = new THREE.PlaneGeometry(4.4, 4.4);
    this.geometry.rotateX(-Math.PI * 0.5);

    this.colors = new Float32Array(this.maxCount * 3);
    this.metas = new Float32Array(this.maxCount * 4);
    this.colorAttr = new THREE.InstancedBufferAttribute(this.colors, 3);
    this.colorAttr.setUsage(THREE.DynamicDrawUsage);
    this.metaAttr = new THREE.InstancedBufferAttribute(this.metas, 4);
    this.metaAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('aColor', this.colorAttr);
    this.geometry.setAttribute('aMeta', this.metaAttr);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: getParryWaveTexture() },
      },
      vertexShader: GHOST_VERT,
      fragmentShader: GHOST_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, this.maxCount);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 16;
    this.mesh.count = 0;

    this.posX = new Float32Array(this.maxCount);
    this.posY = new Float32Array(this.maxCount);
    this.posZ = new Float32Array(this.maxCount);
    this.yaw = new Float32Array(this.maxCount);
    this.baseScale = new Float32Array(this.maxCount);
    this.life = new Float32Array(this.maxCount);
    this.maxLife = new Float32Array(this.maxCount);
    this.colR = new Float32Array(this.maxCount);
    this.colG = new Float32Array(this.maxCount);
    this.colB = new Float32Array(this.maxCount);

    scene?.add(this.mesh);
  }

  private findOldestSlot(): number {
    let oldest = 0;
    let maxRatio = -1;
    for (let i = 0; i < this.activeCount; i++) {
      const r = this.life[i] / this.maxLife[i];
      if (r > maxRatio) {
        maxRatio = r;
        oldest = i;
      }
    }
    return oldest;
  }

  private writeSlotGpu(i: number, t: number): void {
    const easeOut = 1 - (1 - t) * (1 - t);
    const remain = Math.max(0, 1 - t);
    const sxz = this.baseScale[i] * (0.72 + easeOut * 0.65);

    scratchPos.set(this.posX[i], this.posY[i] + t * 0.22, this.posZ[i]);
    scratchEuler.set(0, this.yaw[i], 0, 'YXZ');
    scratchQuat.setFromEuler(scratchEuler);
    scratchScale.set(sxz, 1.0, sxz);
    scratchMat4.compose(scratchPos, scratchQuat, scratchScale);
    writeMat4ToInstanceArray(this.mesh.instanceMatrix.array as Float32Array, i, scratchMat4);

    const c3 = i * 3;
    this.colors[c3] = this.colR[i];
    this.colors[c3 + 1] = this.colG[i];
    this.colors[c3 + 2] = this.colB[i];

    const m4 = i * 4;
    this.metas[m4] = t;
    this.metas[m4 + 1] = 0.92 * remain * (0.35 + remain * 0.65);
    this.metas[m4 + 2] = 0;
    this.metas[m4 + 3] = 0;
  }

  public spawn(
    x: number,
    y: number,
    z: number,
    colorHex = 0x7ef9ff,
    duration = 0.28,
    yaw = 0,
    scale = 1.0
  ): void {
    const idx = this.activeCount < this.maxCount ? this.activeCount++ : this.findOldestSlot();
    scratchColor.setHex(colorHex);

    this.posX[idx] = x;
    this.posY[idx] = y;
    this.posZ[idx] = z;
    this.yaw[idx] = yaw;
    this.baseScale[idx] = scale;
    this.life[idx] = 0;
    this.maxLife[idx] = Math.max(0.1, duration);
    this.colR[idx] = scratchColor.r;
    this.colG[idx] = scratchColor.g;
    this.colB[idx] = scratchColor.b;

    this.writeSlotGpu(idx, 0);
    this.mesh.count = this.activeCount;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
    this.metaAttr.needsUpdate = true;
    this.wasEmpty = false;
  }

  public update(dt: number): void {
    if (this.activeCount === 0) {
      if (!this.wasEmpty) {
        this.mesh.count = 0;
        this.wasEmpty = true;
      }
      return;
    }

    let i = 0;
    while (i < this.activeCount) {
      const nextLife = this.life[i] + dt;
      const maxL = this.maxLife[i];
      if (nextLife >= maxL) {
        const last = this.activeCount - 1;
        if (i !== last) {
          this.posX[i] = this.posX[last];
          this.posY[i] = this.posY[last];
          this.posZ[i] = this.posZ[last];
          this.yaw[i] = this.yaw[last];
          this.baseScale[i] = this.baseScale[last];
          this.life[i] = this.life[last];
          this.maxLife[i] = this.maxLife[last];
          this.colR[i] = this.colR[last];
          this.colG[i] = this.colG[last];
          this.colB[i] = this.colB[last];
        }
        this.activeCount = last;
        continue;
      }
      this.life[i] = nextLife;
      this.writeSlotGpu(i, nextLife / maxL);
      i += 1;
    }

    this.mesh.count = this.activeCount;
    if (this.activeCount > 0) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.colorAttr.needsUpdate = true;
      this.metaAttr.needsUpdate = true;
      this.wasEmpty = false;
    } else {
      this.wasEmpty = true;
    }
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public reset(): void {
    this.activeCount = 0;
    this.mesh.count = 0;
    this.wasEmpty = true;
  }

  public clear(): void {
    this.reset();
  }

  public dispose(): void {
    this.mesh.parent?.remove(this.mesh);
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}

// ==================== 5. FAST 8-FACE MINION ICE CAGE (-90% VERTS, 0 HEAVY SDF) ====================

const FAST_ICE_VERT = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vec4 localPos = vec4(position, 1.0);
    vec3 localNorm = normal;
    #ifdef USE_INSTANCING
      localPos = instanceMatrix * localPos;
      localNorm = mat3(instanceMatrix) * localNorm;
    #endif
    vec4 mvPos = modelViewMatrix * localPos;
    vViewDir = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * localNorm);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FAST_ICE_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewDir);
    float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.0);
    float shimmer = 0.94 + 0.06 * sin(uTime * 4.2);
    vec3 col = (uColor * 0.46 + mix(uColor, vec3(0.92, 0.99, 1.0), 0.72) * fresnel * 1.4) * shimmer;
    float alpha = clamp((0.24 + fresnel * 0.66) * uOpacity, 0.0, 0.9);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** 8-face crystalline Octahedron replacing 80-face detail=1 cage (-90% vertices) */
export function createFastMinionIceGeometry(): THREE.OctahedronGeometry {
  return new THREE.OctahedronGeometry(0.86, 0);
}

/** Lightweight Fresnel ice material with zero atan() / hex-SDF loops and FrontSide culling */
export function createFastMinionIceMaterial(colorHex = 0x7ef9ff): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: 0.78 },
      uTime: { value: 0 },
    },
    vertexShader: FAST_ICE_VERT,
    fragmentShader: FAST_ICE_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
}
