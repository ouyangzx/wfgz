import * as THREE from 'three';
import type { BeastId, TowerSpec } from '../core/types';
import type { TowerVisual } from '../scene';

interface BeastVisualPalette {
  coreHex: number;
  ringHex: number;
  wingHex: number;
}

const BEAST_PALETTES: Record<BeastId, BeastVisualPalette> = {
  ice_tiger: { coreHex: 0x67e8f9, ringHex: 0x38bdf8, wingHex: 0xe0f2fe },
  thunder_roc: { coreHex: 0xc084fc, ringHex: 0xa855f7, wingHex: 0xfde047 },
  flame_phoenix: { coreHex: 0xff6b2c, ringHex: 0xf97316, wingHex: 0xfde047 },
  wood_tortoise: { coreHex: 0x4ade80, ringHex: 0x22c55e, wingHex: 0x86efac },
};

/**
 * Lightweight 3D Orbiting Guardian Spirit Beast Companion (<= 1-2 DrawCalls, 0 GC in `update`).
 * Floats gracefully beside the hero, recolors cleanly by BeastId, and flares on active cast!
 */
export class SpiritBeastVisual {
  public readonly root = new THREE.Group();
  private readonly bodyGroup = new THREE.Group();
  private readonly coreMesh: THREE.Mesh;
  private readonly coreMat: THREE.MeshBasicMaterial;
  private readonly haloMesh: THREE.Mesh;
  private readonly haloMat: THREE.MeshBasicMaterial;
  private readonly leftWing: THREE.Mesh;
  private readonly rightWing: THREE.Mesh;
  private readonly wingMat: THREE.MeshBasicMaterial;
  private readonly sharedGeos: THREE.BufferGeometry[] = [];

  private activeBeast: BeastId | null = null;
  private elapsed = 0;
  private pulseTimer = 0;

  constructor(scene: THREE.Scene) {
    const coreGeo = new THREE.OctahedronGeometry(0.46, 0);
    this.coreMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    this.coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
    this.bodyGroup.add(this.coreMesh);

    const haloGeo = new THREE.RingGeometry(0.62, 0.78, 16);
    this.haloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.haloMesh = new THREE.Mesh(haloGeo, this.haloMat);
    this.haloMesh.rotation.x = -Math.PI * 0.5;
    this.bodyGroup.add(this.haloMesh);

    const wingGeo = new THREE.ConeGeometry(0.24, 0.72, 4);
    wingGeo.rotateZ(Math.PI * 0.5);
    this.wingMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.leftWing = new THREE.Mesh(wingGeo, this.wingMat);
    this.leftWing.position.set(0, 0.05, -0.52);
    this.rightWing = new THREE.Mesh(wingGeo, this.wingMat);
    this.rightWing.position.set(0, 0.05, 0.52);
    this.rightWing.rotation.y = Math.PI;
    this.bodyGroup.add(this.leftWing, this.rightWing);

    this.sharedGeos.push(coreGeo, haloGeo, wingGeo);
    this.root.add(this.bodyGroup);
    this.root.visible = false;
    scene.add(this.root);
  }

  public setBeast(id: BeastId | null): void {
    this.activeBeast = id;
    if (!id) {
      this.root.visible = false;
      return;
    }
    const pal = BEAST_PALETTES[id];
    this.coreMat.color.setHex(pal.coreHex);
    this.haloMat.color.setHex(pal.ringHex);
    this.wingMat.color.setHex(pal.wingHex);
    this.root.visible = true;
  }

  public triggerCastPulse(): void {
    this.pulseTimer = 0.45;
  }

  public getWorldPosition(out: { x: number; y: number; z: number }): void {
    out.x = this.root.position.x;
    out.y = this.root.position.y;
    out.z = this.root.position.z;
  }

  public update(dt: number, heroX: number, heroZ: number, castPulse = false): void {
    if (!this.activeBeast) return;
    if (castPulse) this.pulseTimer = 0.45;
    this.elapsed += dt;
    if (this.pulseTimer > 0) this.pulseTimer = Math.max(0, this.pulseTimer - dt);

    const orbitAng = this.elapsed * 1.9 + 0.8;
    const tx = heroX - 1.35 + Math.cos(orbitAng) * 1.15;
    const tz = heroZ - 1.65 + Math.sin(orbitAng) * 1.15;
    const ty = 2.05 + Math.sin(this.elapsed * 4.2) * 0.22;

    const lerp = Math.min(1, dt * 8);
    this.root.position.x += (tx - this.root.position.x) * lerp;
    this.root.position.y += (ty - this.root.position.y) * lerp;
    this.root.position.z += (tz - this.root.position.z) * lerp;

    const pulseScale = 1 + (this.pulseTimer / 0.45) * 0.45;
    this.bodyGroup.scale.setScalar(pulseScale);
    this.coreMesh.rotation.y += dt * 3.1;
    this.haloMesh.rotation.z -= dt * 2.4;

    const flap = Math.sin(this.elapsed * 11) * 0.38;
    this.leftWing.rotation.x = flap;
    this.rightWing.rotation.x = -flap;
  }

  public dispose(): void {
    this.root.parent?.remove(this.root);
    for (let i = 0; i < this.sharedGeos.length; i++) {
      this.sharedGeos[i].dispose();
    }
    this.coreMat.dispose();
    this.haloMat.dispose();
    this.wingMat.dispose();
  }
}

/**
 * Twin Spatial Warp Portals (「🌀 乾坤折跃门」) — cyan entry gate & golden exit gate (0 GC in `update`).
 */
export class QiankunPortalVisual {
  public readonly root = new THREE.Group();
  private readonly entryGroup = new THREE.Group();
  private readonly exitGroup = new THREE.Group();
  private readonly entryRing: THREE.Mesh;
  private readonly exitRing: THREE.Mesh;
  private readonly entryCoreMat: THREE.MeshBasicMaterial;
  private readonly exitCoreMat: THREE.MeshBasicMaterial;
  private readonly entryRingMat: THREE.MeshBasicMaterial;
  private readonly exitRingMat: THREE.MeshBasicMaterial;
  private readonly sharedGeos: THREE.BufferGeometry[] = [];

  private visible = false;
  private elapsed = 0;
  private warpPulse = 0;

  constructor(scene: THREE.Scene) {
    const ringGeo = new THREE.TorusGeometry(1.55, 0.14, 8, 24);
    const coreGeo = new THREE.CircleGeometry(1.42, 20);

    this.entryRingMat = new THREE.MeshBasicMaterial({
      color: 0x38e8d8,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.entryCoreMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.entryRing = new THREE.Mesh(ringGeo, this.entryRingMat);
    const entryCore = new THREE.Mesh(coreGeo, this.entryCoreMat);
    this.entryGroup.add(this.entryRing, entryCore);
    this.entryGroup.rotation.y = Math.PI * 0.5;

    this.exitRingMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.exitCoreMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.exitRing = new THREE.Mesh(ringGeo, this.exitRingMat);
    const exitCore = new THREE.Mesh(coreGeo, this.exitCoreMat);
    this.exitGroup.add(this.exitRing, exitCore);
    this.exitGroup.rotation.y = Math.PI * 0.5;

    this.sharedGeos.push(ringGeo, coreGeo);
    this.root.add(this.entryGroup, this.exitGroup);
    this.root.visible = false;
    scene.add(this.root);
  }

  public setVisible(
    visible: boolean,
    entryX = -2,
    entryZ = 0,
    exitX = 11,
    exitZ = -4
  ): void {
    this.visible = visible;
    this.root.visible = visible;
    if (visible) {
      this.entryGroup.position.set(entryX, 1.65, entryZ);
      this.exitGroup.position.set(exitX, 1.65, exitZ);
    }
  }

  public pulseWarp(): void {
    this.warpPulse = 0.35;
  }

  public update(dt: number): void {
    if (!this.visible) return;
    this.elapsed += dt;
    if (this.warpPulse > 0) this.warpPulse = Math.max(0, this.warpPulse - dt);

    const pulse = 1 + (this.warpPulse / 0.35) * 0.22 + Math.sin(this.elapsed * 4.5) * 0.04;
    this.entryGroup.scale.setScalar(pulse);
    this.exitGroup.scale.setScalar(pulse);
    this.entryRing.rotation.z += dt * 2.8;
    this.exitRing.rotation.z -= dt * 3.1;
    this.entryCoreMat.opacity = 0.32 + (this.warpPulse / 0.35) * 0.35;
    this.exitCoreMat.opacity = 0.34 + (this.warpPulse / 0.35) * 0.35;
  }

  public dispose(): void {
    this.root.parent?.remove(this.root);
    for (let i = 0; i < this.sharedGeos.length; i++) {
      this.sharedGeos[i].dispose();
    }
    this.entryRingMat.dispose();
    this.entryCoreMat.dispose();
    this.exitRingMat.dispose();
    this.exitCoreMat.dispose();
  }
}

/**
 * Faceted Jade-Gold 「🪞 太极分光镜」 TowerVisual builder compatible with engine.ts ActiveTower
 * without modifying `scene.ts`!
 */
export function createPrismMirrorVisual(spec?: Pick<TowerSpec, 'range' | 'colorHex'>): TowerVisual {
  const root = new THREE.Group();
  const accentHex = spec?.colorHex ?? 0x38e8d8;
  const range = spec?.range ?? 14.5;

  // Compact jade pedestal
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 0.92, 0.55, 6),
    new THREE.MeshStandardMaterial({
      color: 0x0f2e38,
      emissive: accentHex,
      emissiveIntensity: 0.28,
      roughness: 0.45,
      metalness: 0.55,
    })
  );
  base.position.y = 0.28;
  root.add(base);

  // Faceted prismatic mirror monolith (rotates smoothly as `topCrystal` in engine Step 6!)
  const topCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.86, 0),
    new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  topCrystal.scale.set(0.62, 1.55, 1.05);
  topCrystal.position.y = 2.65;
  root.add(topCrystal);

  // Golden Bagua mirror frame ring
  const frameRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.08, 6, 18),
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  frameRing.position.y = 2.65;
  frameRing.rotation.y = Math.PI * 0.5;
  root.add(frameRing);

  // Ground refraction range indicator
  const rangeRing = new THREE.Mesh(
    new THREE.RingGeometry(Math.max(1.8, range * 0.22), Math.max(2.1, range * 0.24), 24),
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  rangeRing.rotation.x = -Math.PI * 0.5;
  rangeRing.position.y = 0.09;
  root.add(rangeRing);

  return { root, topCrystal, rangeRing };
}
