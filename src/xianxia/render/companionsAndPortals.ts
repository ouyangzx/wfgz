import * as THREE from 'three';
import type { BeastId, TowerSpec } from '../core/types';
import { orientHd2dSpriteForCamera, type TowerVisual } from '../scene';
import { getVfxPbrTexturePack, loadMetaArtSpriteTexture } from './assets';
import { loadSpriteTexture } from './textures';

interface BeastVisualMeta {
  col: number;
  row: number;
  coreHex: number;
  ringHex: number;
  archetype: 'winged' | 'tortoise' | 'predator' | 'dragon';
}

// Matches 4x2 `beasts_atlas.png` (1024x512, stored in subpackages/meta_art on native mini-games!)
const BEAST_VISUALS: Record<BeastId, BeastVisualMeta> = {
  ice_tiger: { col: 0, row: 0, coreHex: 0x67e8f9, ringHex: 0x38bdf8, archetype: 'predator' },
  thunder_roc: { col: 1, row: 0, coreHex: 0xc084fc, ringHex: 0xa855f7, archetype: 'winged' },
  flame_phoenix: { col: 2, row: 0, coreHex: 0xff6b2c, ringHex: 0xf97316, archetype: 'winged' },
  wood_tortoise: { col: 3, row: 0, coreHex: 0x4ade80, ringHex: 0x22c55e, archetype: 'tortoise' },
  gold_qilin: { col: 0, row: 1, coreHex: 0xfacc15, ringHex: 0xf59e0b, archetype: 'predator' },
  void_kunpeng: { col: 1, row: 1, coreHex: 0x818cf8, ringHex: 0x6366f1, archetype: 'winged' },
  earth_xuanwu: { col: 2, row: 1, coreHex: 0xd99b43, ringHex: 0xb45309, archetype: 'tortoise' },
  azure_dragon: { col: 3, row: 1, coreHex: 0x2dd4bf, ringHex: 0x06b6d4, archetype: 'dragon' },
};

/** Writes exact cell UVs into a PlaneGeometry (ZERO mutation of shared atlas texture `.offset`!). */
export function setPlaneAtlasCellUv(
  geo: THREE.PlaneGeometry,
  col: number,
  row: number,
  cols: number,
  rows: number,
  inset = 0.008
): void {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const u0 = col / cols + inset;
  const u1 = (col + 1) / cols - inset;
  const v1 = 1 - row / rows - inset;
  const v0 = 1 - (row + 1) / rows + inset;
  uv.setXY(0, u0, v1);
  uv.setXY(1, u1, v1);
  uv.setXY(2, u0, v0);
  uv.setXY(3, u1, v0);
  uv.needsUpdate = true;
}

/**
 * VFX-04 Upgraded HD-2D Orbiting Guardian Spirit Beast Companion (3 DrawCalls, 0 GC in `update`).
 * Renders all 8 hand-painted Guochao beasts from `beasts_atlas.png` (4×2) over a dark-ink
 * Daoist seal underlay & archetype-matched spinning spirit halo — zero octahedrons or cone wings!
 */
export class SpiritBeastVisual {
  public readonly root = new THREE.Group();
  private readonly bodyGroup = new THREE.Group();
  private readonly spriteGeo: THREE.PlaneGeometry;
  private readonly spriteMat: THREE.MeshBasicMaterial;
  private readonly spriteMesh: THREE.Mesh;
  private readonly inkUnderlayMat: THREE.MeshBasicMaterial;
  private readonly inkUnderlay: THREE.Mesh;
  private readonly haloMat: THREE.MeshBasicMaterial;
  private readonly haloMesh: THREE.Mesh;
  private readonly sharedGeos: THREE.BufferGeometry[] = [];

  private activeBeast: BeastId | null = null;
  private elapsed = 0;
  private pulseTimer = 0;

  constructor(scene: THREE.Scene) {
    const pack = getVfxPbrTexturePack();
    const atlasTex = loadMetaArtSpriteTexture('beasts_atlas.png', 0x1a3846);

    // DC 1: Dark-Ink Obsidian Backing Disc (NormalBlending for crisp figure-ground contrast without Bloom!)
    const underlayGeo = new THREE.CircleGeometry(1.18, 20);
    this.inkUnderlayMat = new THREE.MeshBasicMaterial({
      color: 0x051016,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      depthWrite: false,
    });
    this.inkUnderlay = new THREE.Mesh(underlayGeo, this.inkUnderlayMat);
    this.inkUnderlay.rotation.x = -Math.PI * 0.5;
    this.inkUnderlay.position.y = -0.78;
    this.bodyGroup.add(this.inkUnderlay);

    // DC 2: Carved Daoist Spirit Halo Seal orbiting beneath/behind the Guardian Beast
    const haloGeo = new THREE.PlaneGeometry(2.55, 2.55);
    this.haloMat = new THREE.MeshBasicMaterial({
      map: pack.daoistSeal,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.haloMesh = new THREE.Mesh(haloGeo, this.haloMat);
    this.haloMesh.rotation.x = -Math.PI * 0.5;
    this.haloMesh.position.y = -0.74;
    this.bodyGroup.add(this.haloMesh);

    // DC 3: Bespoke HD-2D Guochao Guardian Beast Sprite (`beasts_atlas.png` 4×2)
    this.spriteGeo = new THREE.PlaneGeometry(2.35, 2.35);
    setPlaneAtlasCellUv(this.spriteGeo, 0, 0, 4, 2);
    this.spriteMat = new THREE.MeshBasicMaterial({
      map: atlasTex,
      color: 0xffffff,
      transparent: true,
      alphaTest: 0.14,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      depthWrite: true,
    });
    this.spriteMesh = new THREE.Mesh(this.spriteGeo, this.spriteMat);
    this.spriteMesh.position.y = 0.22;
    orientHd2dSpriteForCamera(this.spriteMesh, false);
    this.bodyGroup.add(this.spriteMesh);

    this.sharedGeos.push(underlayGeo, haloGeo, this.spriteGeo);
    this.root.add(this.bodyGroup);
    this.root.visible = false;
    scene.add(this.root);
  }

  public setPortraitOrientation(isPortrait: boolean): void {
    orientHd2dSpriteForCamera(this.spriteMesh, isPortrait);
  }

  public setBeast(id: BeastId | null): void {
    this.activeBeast = id;
    if (!id) {
      this.root.visible = false;
      return;
    }
    const meta = BEAST_VISUALS[id];
    setPlaneAtlasCellUv(this.spriteGeo, meta.col, meta.row, 4, 2);
    this.haloMat.color.setHex(meta.ringHex);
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

    const meta = BEAST_VISUALS[this.activeBeast];
    const orbitSpeed = meta.archetype === 'tortoise' ? 1.15 : meta.archetype === 'dragon' ? 2.15 : 1.75;
    const bobAmp = meta.archetype === 'tortoise' ? 0.1 : 0.24;
    const orbitAng = this.elapsed * orbitSpeed + 0.8;
    const tx = heroX - 1.55 + Math.cos(orbitAng) * 1.25;
    const tz = heroZ - 1.75 + Math.sin(orbitAng) * 1.25;
    const ty = 1.95 + Math.sin(this.elapsed * 4.0) * bobAmp;

    const lerp = Math.min(1, dt * 8);
    this.root.position.x += (tx - this.root.position.x) * lerp;
    this.root.position.y += (ty - this.root.position.y) * lerp;
    this.root.position.z += (tz - this.root.position.z) * lerp;

    const pulseRatio = this.pulseTimer / 0.45;
    const breath = Math.sin(this.elapsed * 4.6) * 0.035;
    const pulseScale = 1 + pulseRatio * 0.36;
    this.bodyGroup.scale.set(pulseScale * (1 - breath * 0.5), pulseScale * (1 + breath), pulseScale);
    this.haloMesh.rotation.z -= dt * (meta.archetype === 'tortoise' ? 1.4 : 2.6);
    this.haloMat.opacity = 0.66 + pulseRatio * 0.34;
  }

  public dispose(): void {
    this.root.parent?.remove(this.root);
    for (let i = 0; i < this.sharedGeos.length; i++) {
      this.sharedGeos[i].dispose();
    }
    this.spriteMat.dispose();
    this.inkUnderlayMat.dispose();
    this.haloMat.dispose();
  }
}

/**
 * VFX-09 Upgraded Twin Spatial Warp Portals (「🌀 乾坤折跃门」) —
 * Dark-ink obsidian backing + carved rotating Daoist Bagua bronze-jade portal disc
 * (cyan entry gate & imperial-gold exit gate, 0 GC in `update`, zero naked Torus/Circle primitives!).
 */
export class QiankunPortalVisual {
  public readonly root = new THREE.Group();
  private readonly entryGroup = new THREE.Group();
  private readonly exitGroup = new THREE.Group();
  private readonly entryOuterSeal: THREE.Mesh;
  private readonly entryInnerSeal: THREE.Mesh;
  private readonly exitOuterSeal: THREE.Mesh;
  private readonly exitInnerSeal: THREE.Mesh;
  private readonly entryOuterMat: THREE.MeshBasicMaterial;
  private readonly entryInnerMat: THREE.MeshBasicMaterial;
  private readonly exitOuterMat: THREE.MeshBasicMaterial;
  private readonly exitInnerMat: THREE.MeshBasicMaterial;
  private readonly inkBackingMat: THREE.MeshBasicMaterial;
  private readonly sharedGeos: THREE.BufferGeometry[] = [];

  private visible = false;
  private elapsed = 0;
  private warpPulse = 0;

  constructor(scene: THREE.Scene) {
    const pack = getVfxPbrTexturePack();
    const backingGeo = new THREE.CircleGeometry(1.72, 24);
    const outerGeo = new THREE.PlaneGeometry(3.85, 3.85);
    const innerGeo = new THREE.PlaneGeometry(2.45, 2.45);

    this.inkBackingMat = new THREE.MeshBasicMaterial({
      color: 0x051018,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      depthWrite: false,
    });

    this.entryOuterMat = new THREE.MeshBasicMaterial({
      map: pack.daoistSeal,
      color: 0x38e8d8,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.entryInnerMat = new THREE.MeshBasicMaterial({
      map: pack.daoistSeal,
      color: 0x7ef9ff,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const entryBack = new THREE.Mesh(backingGeo, this.inkBackingMat);
    entryBack.renderOrder = 12;
    this.entryOuterSeal = new THREE.Mesh(outerGeo, this.entryOuterMat);
    this.entryOuterSeal.position.z = -0.04;
    this.entryOuterSeal.renderOrder = 13;
    this.entryInnerSeal = new THREE.Mesh(innerGeo, this.entryInnerMat);
    this.entryInnerSeal.position.z = -0.08;
    this.entryInnerSeal.renderOrder = 14;
    this.entryGroup.add(entryBack, this.entryOuterSeal, this.entryInnerSeal);
    this.entryGroup.rotation.y = Math.PI * 0.5;

    this.exitOuterMat = new THREE.MeshBasicMaterial({
      map: pack.daoistSeal,
      color: 0xfde047,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.exitInnerMat = new THREE.MeshBasicMaterial({
      map: pack.daoistSeal,
      color: 0xfb923c,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const exitBack = new THREE.Mesh(backingGeo, this.inkBackingMat);
    exitBack.renderOrder = 12;
    this.exitOuterSeal = new THREE.Mesh(outerGeo, this.exitOuterMat);
    this.exitOuterSeal.position.z = -0.04;
    this.exitOuterSeal.renderOrder = 13;
    this.exitInnerSeal = new THREE.Mesh(innerGeo, this.exitInnerMat);
    this.exitInnerSeal.position.z = -0.08;
    this.exitInnerSeal.renderOrder = 14;
    this.exitGroup.add(exitBack, this.exitOuterSeal, this.exitInnerSeal);
    this.exitGroup.rotation.y = Math.PI * 0.5;

    this.sharedGeos.push(backingGeo, outerGeo, innerGeo);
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
      this.entryGroup.position.set(entryX, 1.85, entryZ);
      this.exitGroup.position.set(exitX, 1.85, exitZ);
    }
  }

  public pulseWarp(): void {
    this.warpPulse = 0.35;
  }

  public update(dt: number): void {
    if (!this.visible) return;
    this.elapsed += dt;
    if (this.warpPulse > 0) this.warpPulse = Math.max(0, this.warpPulse - dt);

    const wRatio = this.warpPulse / 0.35;
    const pulse = 1 + wRatio * 0.24 + Math.sin(this.elapsed * 4.2) * 0.04;
    this.entryGroup.scale.setScalar(pulse);
    this.exitGroup.scale.setScalar(pulse);
    this.entryOuterSeal.rotation.z += dt * 1.65;
    this.entryInnerSeal.rotation.z -= dt * 3.1;
    this.exitOuterSeal.rotation.z -= dt * 1.75;
    this.exitInnerSeal.rotation.z += dt * 3.25;
    this.entryInnerMat.opacity = 0.62 + wRatio * 0.36;
    this.exitInnerMat.opacity = 0.62 + wRatio * 0.36;
  }

  public dispose(): void {
    this.root.parent?.remove(this.root);
    for (let i = 0; i < this.sharedGeos.length; i++) {
      this.sharedGeos[i].dispose();
    }
    this.inkBackingMat.dispose();
    this.entryOuterMat.dispose();
    this.entryInnerMat.dispose();
    this.exitOuterMat.dispose();
    this.exitInnerMat.dispose();
  }
}

/**
 * VFX-09 & Wave-1 #6 Upgraded HD-2D 「🪞 太极分光镜」 TowerVisual builder using
 * `towers_atlas.png` cell (1,1) (per-geometry UV, zero shared texture offset mutation!)
 * paired with a rotating Daoist Bagua refraction aura & grounded shadow.
 */
export function createPrismMirrorVisual(spec?: Pick<TowerSpec, 'range' | 'colorHex'>): TowerVisual {
  const root = new THREE.Group();
  const accentHex = spec?.colorHex ?? 0x38e8d8;
  const range = spec?.range ?? 14.5;
  const pack = getVfxPbrTexturePack();

  // Dark grounded shadow disc
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.42, 18),
    new THREE.MeshBasicMaterial({
      color: 0x040d12,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI * 0.5;
  shadow.position.y = 0.03;
  root.add(shadow);

  // Bespoke HD-2D Taiji Bronze Prism Mirror from `towers_atlas.png` cell (col=1, row=1)
  const towersAtlas = loadSpriteTexture('./assets/sprites/towers_atlas.webp');
  const spriteGeo = new THREE.PlaneGeometry(4.1, 4.1);
  spriteGeo.translate(0, 2.05, 0);
  setPlaneAtlasCellUv(spriteGeo, 1, 1, 2, 2, 0.012);
  const spriteMat = new THREE.MeshStandardMaterial({
    map: towersAtlas,
    emissiveMap: towersAtlas,
    color: 0xffffff,
    emissive: 0xffe49e,
    emissiveIntensity: 0.24,
    roughness: 0.78,
    metalness: 0.08,
    transparent: true,
    alphaTest: 0.14,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
  orientHd2dSpriteForCamera(spriteMesh, false);
  root.add(spriteMesh);

  // Horizontal Rotating Bagua Refraction Crown floating cleanly above the mirror (never slices spriteMesh in either orientation!)
  const topCrystal = new THREE.Mesh(
    new THREE.PlaneGeometry(2.35, 2.35),
    new THREE.MeshBasicMaterial({
      map: pack.daoistSeal,
      color: 0x7ef9ff,
      transparent: true,
      opacity: 0.74,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  topCrystal.rotation.x = -Math.PI * 0.5;
  topCrystal.position.set(0, 3.85, 0);
  root.add(topCrystal);

  // Ground carved Daoist Seal range indicator
  const rangeRing = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.max(4.4, range * 0.65), Math.max(4.4, range * 0.65)),
    new THREE.MeshBasicMaterial({
      map: pack.daoistSeal,
      color: accentHex,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  rangeRing.rotation.x = -Math.PI * 0.5;
  rangeRing.position.y = 0.07;
  root.add(rangeRing);

  return { root, topCrystal, rangeRing, spriteMesh };
}
