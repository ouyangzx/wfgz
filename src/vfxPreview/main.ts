import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ELEMENT_META } from '../xianxia/content/elements';
import {
  ElementalFieldEngine,
  FIELD_CENTER_X,
  FIELD_CENTER_Z,
  FIELD_DEPTH,
  FIELD_WIDTH,
} from '../xianxia/core/elementalField';
import { ElementType } from '../xianxia/core/types';
import {
  attachOptionalGlbOverride,
  createCourtyardFloorPbrMaterial,
  createSwordPbrMaterial,
} from '../xianxia/render/assets';
import {
  createElementalFieldGroundShaderMaterial,
  createFresnelShieldShaderMaterial,
} from '../xianxia/render/shaders';
import { createHeroHanJianGeometry } from '../xianxia/render/vfxGeometry';
import {
  CastSealSystem,
  DragonRibbonTrail,
  DynamicBeamPool,
  FlipbookExplosionSystem,
  GlowBurstSystem,
  InstancedShockwavePool,
  SlashArcSystem,
  SwordRibbonSystem,
  TowerLaserVisual,
  TriTowerArrayVisual,
  buildBlackHoleMesh,
  createDemonMinionBodyGeometry,
  createDemonTwinHornGeometry,
  buildFlameVortexMesh,
  buildFrostWaveMesh,
  buildGlacialEruptionMesh,
  buildGrandSwordMesh,
  buildIceDragonMesh,
  buildImpactDecalMesh,
  buildMeteorEffectMesh,
  buildSkySwordRainMesh,
  buildSwordDomainMesh,
  buildTowerLaserFence,
  buildTriTowerArrayMesh,
  disposeVfxObject,
  getCachedBaguaTexture,
  getCachedFrostIceTexture,
  updateBlackHoleMesh,
  updateFlameVortexMesh,
  updateFrostWaveMesh,
  updateGlacialEruptionMesh,
  updateGrandSwordMesh,
  updateIceDragonMesh,
  updateImpactDecalMesh,
  updateMeteorEffectMesh,
  updateSkySwordRainMesh,
  updateSwordDomainMesh,
  updateTowerLaserFence,
  updateTriTowerArrayMesh,
} from '../xianxia/render/vfx';
import {
  IceDragonFlightMode,
  ReactionVisualKind,
  buildAbsoluteZeroDomeMesh,
  buildAncientFurnaceMesh,
  buildArmillaryVoidMesh,
  buildBlackHoleV2Mesh,
  buildChakramWheelMesh,
  buildFusionIceThunderMesh,
  buildFusionSwordFireMesh,
  buildFusionSwordIceMesh,
  buildIceCometLanceMesh,
  buildIceDragonV2Mesh,
  buildMeteorSlamV2Mesh,
  buildMyriadSwordArrayMesh,
  buildPantianSealMesh,
  buildReactionBurstV2Mesh,
  buildThunderPillarV2Mesh,
  setChakramInfusion,
  updateAbsoluteZeroDomeMesh,
  updateAncientFurnaceMesh,
  updateArmillaryVoidMesh,
  updateBlackHoleV2Mesh,
  updateChakramWheelMesh,
  updateFusionIceThunderMesh,
  updateFusionSwordFireMesh,
  updateFusionSwordIceMesh,
  updateIceCometLanceMesh,
  updateIceDragonV2Mesh,
  updateMeteorSlamV2Mesh,
  updateMyriadSwordArrayMesh,
  updatePantianSealMesh,
  updateReactionBurstV2Mesh,
  updateThunderPillarV2Mesh,
} from '../xianxia/render/vfxRedesigned';
import {
  COMBO_ELEMENTS,
  COMBO_INFUSIONS,
  COMBO_TRAJECTORIES,
  COMBO_TRIGGERS,
  PreviewInfusion,
  PreviewTabId,
  PreviewTrajectory,
  PreviewTrigger,
  VFX_CATALOG,
  VfxPresetItem,
} from './catalog';

// ==================== TYPES ====================

type CameraPresetId = 'gameplay' | 'heroic' | 'topdown' | 'orbit';

interface LiveProjectile {
  mesh: THREE.Object3D;
  isChakram: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  speed: number;
  life: number;
  maxLife: number;
  trajectory: PreviewTrajectory;
  returning: boolean;
  baseZ: number;
  phase: number;
  ribbonId: number;
  element: ElementType;
  colorHex: number;
  infused: boolean;
  hitDone: boolean;
  isChild: boolean;
  triggers: PreviewTrigger[];
}

interface LiveActor {
  kind: string;
  mesh: THREE.Group;
  life: number;
  maxLife: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  colorHex: number;
  aux?: Record<string, unknown>;
}

interface DummyTarget {
  root: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  iceCage: THREE.Mesh;
  baseX: number;
  baseZ: number;
  phase: number;
  flash: number;
  frozen: number;
  burn: number;
}

// ==================== STUDIO ENGINE ====================

class VfxPreviewStudio {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;

  // Stage & Environment
  private readonly elementalField = new ElementalFieldEngine();
  private readonly fieldGroundMat: THREE.ShaderMaterial;
  private readonly heroAnchor = new THREE.Group();
  private readonly dummiesGroup = new THREE.Group();
  private readonly dummies: DummyTarget[] = [];
  private readonly dummyIceMat: THREE.ShaderMaterial;

  // Pooled Game VFX Systems (exact same pools as Xianxia3DEngine!)
  private readonly glowBursts: GlowBurstSystem;
  private readonly slashArcs = new SlashArcSystem();
  private readonly flipbooks = new FlipbookExplosionSystem();
  private readonly swordRibbons = new SwordRibbonSystem();
  private readonly castSeals = new CastSealSystem(16);
  private readonly beamPool = new DynamicBeamPool();
  private readonly shockwavePool = new InstancedShockwavePool();

  // Active Demo Entities
  private actors: LiveActor[] = [];
  private projectiles: LiveProjectile[] = [];
  private dragonRibbons: DragonRibbonTrail[] = [];
  private towerFences: TowerLaserVisual[] = [];
  private triArrayVisual: TriTowerArrayVisual | null = null;
  private pendingTimers: { delay: number; fn: () => void }[] = [];

  // Studio State
  private activeTab: PreviewTabId = 'redesign';
  private activePreset: VfxPresetItem = VFX_CATALOG[0];
  private variant: 'legacy' | 'redesign' = 'redesign';
  private activeTier: 1 | 3 | 5 = 3;
  private timeScale = 1.0;
  private autoLoop = true;
  private bloomEnabled = true;
  private dummiesVisible = true;
  private loopTimer = 0;
  private loopInterval = 3.6;

  // Combo Lab State
  private comboElement: ElementType = 'metal';
  private comboTrajectory: PreviewTrajectory = 'seek_chain';
  private comboInfusion: PreviewInfusion = 'sword_fire';
  private comboTriggers = new Set<PreviewTrigger>(['on_hit_split', 'on_crit_lightning']);

  // Camera Orbit Controller
  private camPreset: CameraPresetId = 'gameplay';
  private camYaw = -0.22;
  private camPitch = 0.72;
  private camDist = 23.5;
  private camTarget = new THREE.Vector3(0.8, 1.2, 0);
  private targetYaw = -0.22;
  private targetPitch = 0.72;
  private targetDist = 23.5;
  private targetLook = new THREE.Vector3(0.8, 1.2, 0);
  private draggingMode: 'none' | 'orbit' | 'pan' = 'none';
  private dragLastX = 0;
  private dragLastY = 0;

  // Timing & Telemetry
  private elapsed = 0;
  private lastTs = performance.now();
  private fpsFrames = 0;
  private fpsAccum = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060f14);
    this.scene.fog = new THREE.FogExp2(0x071319, 0.015);

    // Real Studio HDR Image-Based Lighting (IBL) via RoomEnvironment + PMREMGenerator
    // Gives metallic Shang-Zhou bronze swords/furnaces & crystal dragon scales crisp physical reflections!
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 1.2;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.5, 180);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5)),
      0.36,
      0.34,
      0.85
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.glowBursts = new GlowBurstSystem(Math.min(2, window.devicePixelRatio || 1));
    this.dummyIceMat = createFresnelShieldShaderMaterial(0x7ef9ff);
    this.dummyIceMat.uniforms.uOpacity.value = 0.82;

    this.buildStageEnvironment();

    this.fieldGroundMat = createElementalFieldGroundShaderMaterial(
      this.elementalField.texture,
      getCachedFrostIceTexture()
    );
    const fieldGeo = new THREE.PlaneGeometry(FIELD_WIDTH, FIELD_DEPTH);
    const fieldMesh = new THREE.Mesh(fieldGeo, this.fieldGroundMat);
    fieldMesh.rotation.x = -Math.PI / 2;
    fieldMesh.position.set(FIELD_CENTER_X, 0.068, FIELD_CENTER_Z);
    fieldMesh.renderOrder = 3;
    this.scene.add(fieldMesh);

    this.scene.add(
      this.glowBursts.inkPoints,
      this.glowBursts.points,
      this.slashArcs.group,
      this.flipbooks.group,
      this.swordRibbons.mesh,
      this.castSeals.group,
      this.beamPool.mesh,
      this.shockwavePool.mesh
    );

    this.bindViewportInteractions();
    this.buildUiBindings();
    this.handleResize();
    window.addEventListener('resize', () => this.handleResize());

    this.selectPreset(VFX_CATALOG[0]);
    this.animate();
  }

  // ==================== STAGE ENVIRONMENT ====================

  private buildStageEnvironment(): void {
    // Warm-gold key light + jade twilight fill + subtle rim matching Qingyun courtyard
    const hemi = new THREE.HemisphereLight(0x88d4db, 0x101c22, 0.95);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xffe4b0, 1.45);
    dir.position.set(-14, 26, 16);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    this.scene.add(dir);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rim.position.set(18, 12, -14);
    this.scene.add(rim);

    // Carved dark celadon-bluestone temple courtyard with real 512px PBR Albedo + Normal + Roughness!
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(66, 44),
      createCourtyardFloorPbrMaterial()
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Subtle inlaid Imperial Gold Bagua meditation medallion on the temple courtyard
    const baguaDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(11.8, 11.8),
      new THREE.MeshBasicMaterial({
        map: getCachedBaguaTexture('#ffd670'),
        color: 0xd8c38e,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      })
    );
    baguaDecal.rotation.x = -Math.PI / 2;
    baguaDecal.position.set(0.5, 0.025, 0);
    this.scene.add(baguaDecal);

    // Subtle spatial 2m reference grid (aligns directly with 288-cell 2x2 Elemental Field!)
    const grid = new THREE.GridHelper(32, 16, 0x2a535e, 0x132b34);
    grid.position.set(0, 0.02, 0);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.24;
    this.scene.add(grid);

    // Hero caster origin beacon (-6.5, 0, 0)
    const pad = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.15, 24),
      new THREE.MeshBasicMaterial({
        color: 0xf0c969,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.04;
    const figure = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 1.65, 6),
      new THREE.MeshStandardMaterial({
        color: 0x2c6e78,
        emissive: 0x164e63,
        emissiveIntensity: 0.45,
        flatShading: true,
      })
    );
    figure.position.y = 0.9;
    const heroHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.04, 6, 20),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    heroHalo.rotation.x = Math.PI / 2;
    heroHalo.position.y = 1.9;
    this.heroAnchor.add(pad, figure, heroHalo);
    this.heroAnchor.position.set(-6.5, 0, 0);
    this.scene.add(this.heroAnchor);

    // Target Dummy Demon Cluster (tests VFX readability & elemental status overlays!)
    const bodyGeo = createDemonMinionBodyGeometry();
    const hornGeo = createDemonTwinHornGeometry();
    const iceCageGeo = new THREE.OctahedronGeometry(0.86, 0);
    const dummyCoords: [number, number][] = [
      [1.2, 0.0],
      [3.2, -2.4],
      [3.4, 2.3],
      [5.6, -1.1],
      [5.8, 1.4],
      [7.6, -3.1],
      [7.8, 0.1],
      [7.6, 3.0],
      [4.5, 0.2],
    ];
    const palette = [0xb91c1c, 0x6b21a8, 0x15803d, 0xe11d48];
    dummyCoords.forEach(([x, z], idx) => {
      const root = new THREE.Group();
      root.position.set(x, 0, z);
      root.rotation.y = Math.PI;
      const baseCol = palette[idx % palette.length];
      const bodyMat = new THREE.MeshStandardMaterial({
        color: baseCol,
        emissive: 0x000000,
        flatShading: true,
        roughness: 0.65,
      });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 0.72;
      body.scale.setScalar(0.92);
      const horns = new THREE.Mesh(
        hornGeo,
        new THREE.MeshBasicMaterial({ color: 0xffb74d, vertexColors: true })
      );
      horns.position.y = 1.05;
      horns.scale.setScalar(0.92);
      const iceCage = new THREE.Mesh(iceCageGeo, this.dummyIceMat);
      iceCage.position.y = 0.85;
      iceCage.visible = false;
      root.add(body, horns, iceCage);
      this.dummiesGroup.add(root);
      this.dummies.push({
        root,
        bodyMat,
        iceCage,
        baseX: x,
        baseZ: z,
        phase: idx * 0.9,
        flash: 0,
        frozen: 0,
        burn: 0,
      });
    });
    this.scene.add(this.dummiesGroup);
  }

  // ==================== CLEAR & SPAWN PLAYBACK ====================

  private clearActiveEffects(): void {
    for (const a of this.actors) {
      this.scene.remove(a.mesh);
      disposeVfxObject(a.mesh);
    }
    this.actors = [];

    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
      disposeVfxObject(p.mesh);
    }
    this.projectiles = [];

    for (const r of this.dragonRibbons) {
      this.scene.remove(r.mesh);
      r.dispose();
    }
    this.dragonRibbons = [];

    for (const f of this.towerFences) {
      this.scene.remove(f.group);
      disposeVfxObject(f.group);
    }
    this.towerFences = [];

    if (this.triArrayVisual) {
      this.scene.remove(this.triArrayVisual.group);
      disposeVfxObject(this.triArrayVisual.group);
      this.triArrayVisual = null;
    }

    this.pendingTimers = [];
    this.glowBursts.clear();
    this.slashArcs.clear();
    this.flipbooks.clear();
    this.swordRibbons.clear();
    this.castSeals.clear();
    this.beamPool.clear();
    this.shockwavePool.clear();
    this.elementalField.clear();

    for (const d of this.dummies) {
      d.flash = 0;
      d.frozen = 0;
      d.burn = 0;
      d.iceCage.visible = false;
      d.bodyMat.emissive.setHex(0x000000);
      d.root.position.set(d.baseX, 0, d.baseZ);
    }
  }

  private schedule(delay: number, fn: () => void): void {
    this.pendingTimers.push({ delay, fn });
  }

  private pulseDummies(
    cx: number,
    cz: number,
    radius: number,
    status?: 'freeze' | 'burn' | 'shock'
  ): void {
    for (const d of this.dummies) {
      if (Math.hypot(d.baseX - cx, d.baseZ - cz) <= radius) {
        d.flash = 0.16;
        if (status === 'freeze') d.frozen = 2.2;
        if (status === 'burn') d.burn = 2.2;
      }
    }
  }

  private triggerCurrentPlayback(): void {
    this.clearActiveEffects();
    this.loopTimer = 0;

    if (this.activeTab === 'combo') {
      this.heroAnchor.visible = true;
      this.loopInterval = 3.2;
      this.playComboLabDemo();
      return;
    }

    const id = this.activePreset.id;
    const isLegacy = Boolean(this.activePreset.hasLegacyCompare && this.variant === 'legacy');
    const tier = this.activeTier;
    const isDirectional = [
      'sword_tempest',
      'ice_meteor',
      'sword_myriad',
      'sword_giant',
      'ice_twin',
      'frost_wave',
    ].includes(id);
    this.heroAnchor.visible = isDirectional;

    // 1. 太古炎炉 / 红莲业火阵
    if (id === 'vortex_furnace') {
      this.loopInterval = 4.2;
      const cx = 2.2;
      const cz = 0;
      const radius = tier === 5 ? 5.8 : 5.0;
      this.elementalField.paintCircle('fire', cx, cz, radius * 0.95, 1.0);
      this.pulseDummies(cx, cz, radius + 1.5, 'burn');
      if (isLegacy) {
        const mesh = buildFlameVortexMesh(radius, 0xff5a26, 0xfde047);
        mesh.position.set(cx, 0, cz);
        this.scene.add(mesh);
        this.actors.push({ kind: 'legacy_vortex', mesh, life: 0, maxLife: 3.6, x: cx, z: cz, vx: 0, vz: 0, radius, colorHex: 0xff5a26 });
      } else {
        const mesh = buildAncientFurnaceMesh(radius, tier === 5, 0xff4518, 0xfde047);
        mesh.position.set(cx, 0, cz);
        this.scene.add(mesh);
        this.castSeals.spawnSeal(cx, cz, radius * 1.6, 0xff5a26, 0.5);
        this.actors.push({ kind: 'furnace_v2', mesh, life: 0, maxLife: 3.5, x: cx, z: cz, vx: 0, vz: 0, radius, colorHex: 0xff4518 });
        // Climax implosion + meteor bursts
        this.schedule(3.15, () => {
          this.flipbooks.spawnExplosion(cx, 1.8, cz, radius * 1.55, 0xff4518, 0.52);
          this.shockwavePool.spawn(cx, cz, radius * 1.45, 0xfde047, 0.45);
          this.glowBursts.emitBurst(cx, 1.5, cz, 0xff5a26, 30, { speedMax: 16, upMax: 11, sizeMax: 1.6 });
          this.pulseDummies(cx, cz, radius + 2.5, 'burn');
        });
      }
      return;
    }

    // 0A. NEW P0 S-Tier #2: 不周番天印 (pantian_seal · 5 DC)
    if (id === 'pantian_seal') {
      this.loopInterval = 3.4;
      const cx = 2.6;
      const cz = 0;
      const radius = 4.6;
      const seal = buildPantianSealMesh(radius);
      seal.position.set(cx, 0, cz);
      this.scene.add(seal);
      this.actors.push({
        kind: 'pantian_seal',
        mesh: seal,
        life: 0,
        maxLife: 3.1,
        x: cx,
        z: cz,
        vx: 0,
        vz: 0,
        radius,
        colorHex: 0xffe48f,
      });
      return;
    }

    // 0B. NEW P0 S-Tier #5: 周天浑天星仪 (armillary_void · 5 DC)
    if (id === 'armillary_void') {
      this.loopInterval = 4.2;
      const cx = 2.4;
      const cz = 0;
      const radius = 5.2;
      const empowered = tier === 5;
      const mesh = buildArmillaryVoidMesh(radius);
      mesh.position.set(cx, 0, cz);
      this.scene.add(mesh);
      this.actors.push({
        kind: 'armillary_void',
        mesh,
        life: 0,
        maxLife: 3.8,
        x: cx,
        z: cz,
        vx: 0,
        vz: 0,
        radius,
        colorHex: 0x3b4cca,
        aux: { empowered: false },
      });
      if (empowered) {
        this.schedule(0.9, () => {
          this.beamPool.spawnTether(-2.0, 2.0, 1.8, cx, 2.05, cz, 0xe04819, 1.8, 0.45, 0.42);
          this.beamPool.spawnTether(-2.0, 1.5, -1.6, cx, 2.05, cz, 0xd4a44a, 1.2, 0.38, 0.42);
          this.shockwavePool.spawn(cx, cz, radius * 1.25, 0xe04819, 0.42);
          this.elementalField.paintCircle('fire', cx, cz, 4.8, 0.9);
          const arm = this.actors.find((a) => a.kind === 'armillary_void');
          if (arm && arm.aux) arm.aux.empowered = true;
          this.pulseDummies(cx, cz, 7.2, 'burn');
        });
      }
      return;
    }

    // 2. 虚空黑洞 · 星炎超新星
    if (id === 'black_hole') {
      this.loopInterval = 4.4;
      const cx = 2.4;
      const cz = 0;
      const radius = 5.6;
      const empowered = tier === 5;
      if (isLegacy) {
        const mesh = buildBlackHoleMesh(radius, 0x818cf8, 0xc084fc);
        mesh.position.set(cx, 0, cz);
        this.scene.add(mesh);
        this.actors.push({
          kind: 'legacy_blackhole',
          mesh,
          life: 0,
          maxLife: 3.8,
          x: cx,
          z: cz,
          vx: 0,
          vz: 0,
          radius,
          colorHex: 0xa855f7,
          aux: { empowered },
        });
      } else {
        const mesh = buildBlackHoleV2Mesh(radius, 0x818cf8, 0xc084fc);
        mesh.position.set(cx, 0, cz);
        this.scene.add(mesh);
        this.actors.push({
          kind: 'blackhole_v2',
          mesh,
          life: 0,
          maxLife: 3.8,
          x: cx,
          z: cz,
          vx: 0,
          vz: 0,
          radius,
          colorHex: 0xa855f7,
          aux: { empowered: false },
        });
        // Lv.5 showcases live 「黑洞吞火 · 星炎超新星」 devour transition!
        if (empowered) {
          const flameDonor = buildFlameVortexMesh(3.2, 0xff5a26, 0xfde047);
          flameDonor.position.set(-2.8, 0, 2.2);
          this.scene.add(flameDonor);
          this.actors.push({
            kind: 'legacy_vortex',
            mesh: flameDonor,
            life: 0,
            maxLife: 1.05,
            x: -2.8,
            z: 2.2,
            vx: 2.8,
            vz: -1.1,
            radius: 3.2,
            colorHex: 0xff5a26,
          });
          this.schedule(0.95, () => {
            this.beamPool.spawnTether(-1.2, 2.0, 1.4, cx, 2.1, cz, 0xff7833, 2.2, 0.55, 0.48);
            this.beamPool.spawnTether(-1.2, 1.4, 1.4, cx, 2.1, cz, 0xc084fc, 1.2, 0.48, 0.48);
            this.shockwavePool.spawn(cx, cz, radius * 1.4, 0xff5a26, 0.48);
            this.flipbooks.spawnExplosion(cx, 2.1, cz, radius * 1.35, 0xff7833, 0.5);
            this.slashArcs.spawnCrossSlash(cx, 2.0, cz, radius * 0.9, 0xff7833);
            this.elementalField.paintCircle('fire', cx, cz, 5.5, 0.95);
            const bh = this.actors.find((a) => a.kind === 'blackhole_v2');
            if (bh && bh.aux) bh.aux.empowered = true;
            this.pulseDummies(cx, cz, 8, 'burn');
          });
        }
      }
      return;
    }

    // 3. 九霄天雷柱 · 太虚紫霄劫
    if (id === 'thunder_pillar') {
      this.loopInterval = 2.8;
      const targets: [number, number][] =
        tier === 5
          ? [[1.2, 0], [4.8, -2.2], [5.2, 2.2], [7.8, 0]]
          : tier === 3
            ? [[1.8, 0], [5.2, -1.9], [5.4, 2.0]]
            : [[3.2, 0]];
      targets.forEach(([tx, tz], idx) => {
        this.schedule(idx * 0.18, () => {
          this.elementalField.paintCircle('thunder', tx, tz, 3.6, 1.0);
          this.pulseDummies(tx, tz, 4.2, 'shock');
          if (isLegacy) {
            this.beamPool.spawnSkyBolt(tx, tz, 0xe879f9, 0.45);
            this.castSeals.spawnSeal(tx, tz, 4.0, 0xe879f9, 0.35);
            this.shockwavePool.spawn(tx, tz, 3.4, 0xc084fc, 0.4);
          } else {
            const pillar = buildThunderPillarV2Mesh(tier === 5 ? 3.5 : 2.9, 0xc084fc, 0xe0f2fe);
            pillar.position.set(tx, 0, tz);
            this.scene.add(pillar);
            this.actors.push({
              kind: 'thunder_pillar_v2',
              mesh: pillar,
              life: 0,
              maxLife: 1.45,
              x: tx,
              z: tz,
              vx: 0,
              vz: 0,
              radius: 3.4,
              colorHex: 0xc084fc,
            });
            this.beamPool.spawnSkyBolt(tx, tz, 0xe0f2fe, 0.38);
            this.shockwavePool.spawn(tx, tz, 4.6, 0xc084fc, 0.45);
            this.glowBursts.emitBurst(tx, 1.2, tz, 0xe879f9, 18, { speedMax: 15, upMax: 10 });
            this.slashArcs.spawnCrossSlash(tx, 1.2, tz, 4.2, 0xe879f9);
          }
        });
      });
      return;
    }

    // 4. 五指镇压 / 天降陨星
    if (id === 'meteor_slam') {
      this.loopInterval = 3.0;
      const drops: [number, number, number][] = [
        [2.2, 0.0, 0.72],
        [5.6, -2.0, 0.95],
        [5.4, 2.2, 1.18],
      ];
      drops.forEach(([tx, tz, delay]) => {
        const mesh = isLegacy
          ? buildMeteorEffectMesh(4.6, 0xd99b43, 0xff5a26)
          : buildMeteorSlamV2Mesh(4.8, 0xd99b43, 0xff5a26);
        mesh.position.set(tx, 0, tz);
        this.scene.add(mesh);
        this.actors.push({
          kind: isLegacy ? 'legacy_meteor' : 'meteor_v2',
          mesh,
          life: 0,
          maxLife: delay,
          x: tx,
          z: tz,
          vx: 0,
          vz: 0,
          radius: 4.8,
          colorHex: 0xff5a26,
        });
      });
      return;
    }

    // 5. 旋风剑轮 · 烈焰风火轮
    if (id === 'sword_tempest') {
      this.loopInterval = 3.0;
      const infusionFire = tier === 5;
      if (infusionFire) {
        this.elementalField.paintCircle('fire', -0.5, 0, 4.4, 1.0);
      }
      this.castSeals.spawnSeal(-6.5, 0, 4.2, 0x38bdf8, 0.38);
      const count = tier === 1 ? 3 : 5;
      for (let i = 0; i < count; i++) {
        const frac = i / Math.max(1, count - 1) - 0.5;
        const ang = frac * 0.72;
        this.spawnDemoProjectile({
          x: -5.8,
          z: frac * 2.2,
          angle: ang,
          speed: 22,
          element: 'metal',
          colorHex: i % 2 === 0 ? 0x38bdf8 : 0xfde047,
          trajectory: 'boomerang',
          useChakram: !isLegacy,
          scale: isLegacy ? 1.05 : 1.0,
          triggers: ['on_hit_split'],
          fireInfuseAtX: infusionFire ? -0.5 : undefined,
        });
      }
      if (tier === 5 && !isLegacy) {
        this.schedule(0.35, () => {
          for (let r = 0; r < 12; r++) {
            const ang = (r / 12) * Math.PI * 2;
            this.spawnDemoProjectile({
              x: -6.2 + Math.cos(ang) * 1.1,
              z: Math.sin(ang) * 1.1,
              angle: ang,
              speed: 24,
              element: 'water',
              colorHex: r % 2 === 0 ? 0x38bdf8 : 0xfde047,
              trajectory: 'homing',
              useChakram: false,
              scale: 0.9,
              triggers: [],
              isChild: true,
            });
          }
          this.shockwavePool.spawn(-6.2, 0, 6.2, 0x38bdf8, 0.42);
        });
      }
      return;
    }

    // 6. 玄冰陨笋 · 绝对零度
    if (id === 'ice_meteor') {
      this.loopInterval = 3.2;
      this.castSeals.spawnSeal(-6.2, 0, 4.8, 0x7ef9ff, 0.42);
      this.shockwavePool.spawn(-6.2, 0, 4.6, 0x7ef9ff, 0.4);
      if (isLegacy) {
        const { group, segments } = buildIceDragonMesh(0x38bdf8, 0xa5f3fc);
        group.position.set(-6.2, 0, 0);
        this.scene.add(group);
        const ribbon = new DragonRibbonTrail(-6.2, 1.18, 0, 0x38bdf8);
        this.scene.add(ribbon.mesh);
        this.dragonRibbons.push(ribbon);
        this.actors.push({
          kind: 'ice_dragon',
          mesh: group,
          life: 0,
          maxLife: 1.65,
          x: -6.2,
          z: 0,
          vx: 13.5,
          vz: 0,
          radius: 3.4,
          colorHex: 0x38bdf8,
          aux: { segments, ribbon, baseZ: 0, phaseOffset: 0, erupt: true },
        });
      } else {
        const lance = buildIceCometLanceMesh(0xa5f3fc, 0x0284c7);
        lance.position.set(-6.5, 1.35, 0);
        this.scene.add(lance);
        const ribbon = new DragonRibbonTrail(-6.5, 1.35, 0, 0x7ef9ff);
        this.scene.add(ribbon.mesh);
        this.dragonRibbons.push(ribbon);
        this.actors.push({
          kind: 'ice_comet_v2',
          mesh: lance,
          life: 0,
          maxLife: 1.15,
          x: -6.5,
          z: 0,
          vx: 16.5,
          vz: 0,
          radius: 3.2,
          colorHex: 0x7ef9ff,
          aux: { ribbon, eruptTimer: 0.14, lv5: tier === 5 },
        });
      }
      return;
    }

    // 7. 万剑归宗 · 凌霄追踪剑阵 (NEW Branch C)
    if (id === 'sword_myriad') {
      this.loopInterval = 3.2;
      const count = tier === 5 ? 18 : 12;
      const arr = buildMyriadSwordArrayMesh(count, 0x38bdf8, 0xfde047);
      arr.position.set(-5.8, 0, 0);
      this.scene.add(arr);
      this.castSeals.spawnSeal(-5.8, 0, 5.2, 0xfde047, 0.5);
      // Pre-aim thin golden lock-on threads to demo targets!
      for (const [tx, tz] of [[1.8, 0], [4.6, -2.2], [4.8, 2.3], [7.2, 0.2]]) {
        this.beamPool.spawnTether(-5.8, 2.4, 0, tx, 1.1, tz, 0xfde047, 1.2, 0.16, 0.36);
      }
      this.actors.push({
        kind: 'sword_myriad',
        mesh: arr,
        life: 0,
        maxLife: 2.5,
        x: -5.8,
        z: 0,
        vx: 0,
        vz: 0,
        radius: 5.0,
        colorHex: 0x38bdf8,
        aux: { ribbonIds: [] as number[] },
      });
      return;
    }

    // 8. 破空巨剑 · 太古斩仙剑（含 8 面汉剑精模近赏 / 5-DC 巨剑 / 巨剑+天剑雨）
    if (id === 'sword_giant') {
      this.castSeals.spawnSeal(-6.2, 0, 5.4, 0xe6a23c, 0.48);
      if (tier === 1) {
        // Lv.1 青云御剑 · 高精 PBR 汉剑 360° 悬浮近赏台 + 5 柄汉剑展扇齐射
        this.loopInterval = 4.2;
        const showcaseGroup = new THREE.Group();
        const showcaseMat = createSwordPbrMaterial({
          tintHex: 0xffffff,
          emissiveHex: 0xffcc55,
          emissiveIntensity: 1.05,
          repeatX: 1,
          repeatY: 1.4,
        });
        const showcaseSword = new THREE.Mesh(createHeroHanJianGeometry(), showcaseMat);
        showcaseSword.scale.setScalar(2.65);
        showcaseSword.rotation.set(0.18, 0.35, 0.22);
        showcaseGroup.add(showcaseSword);
        attachOptionalGlbOverride('sword_han', showcaseGroup, showcaseSword, { scale: 2.65 });
        showcaseGroup.position.set(0.6, 2.35, 0);
        this.scene.add(showcaseGroup);
        this.actors.push({
          kind: 'hero_sword_showcase',
          mesh: showcaseGroup,
          life: 0,
          maxLife: 4.0,
          x: 0.6,
          z: 0,
          vx: 0,
          vz: 0,
          radius: 3.0,
          colorHex: 0xf5c969,
          aux: { swordMat: showcaseMat },
        });

        const angles = [-0.34, -0.17, 0, 0.17, 0.34];
        angles.forEach((ang, idx) => {
          this.spawnDemoProjectile({
            x: -6.0,
            z: (idx - 2) * 0.95,
            angle: ang,
            speed: 13.5,
            element: 'metal',
            colorHex: idx === 2 ? 0xf5c969 : 0x7dd3fc,
            trajectory: 'straight',
            useChakram: false,
            scale: 1.55,
            triggers: [],
          });
        });
        return;
      }

      // Lv.3 / Lv.5: 6.8m 商周雕塑巨剑 + 2 柄护翼汉剑齐进
      this.loopInterval = 3.2;
      this.slashArcs.spawnSlash(-5.5, 1.35, 0, 0, 4.6, 0xfde047, 0.28);
      const mesh = buildGrandSwordMesh(0xe6a23c);
      mesh.position.set(-6.0, 1.48, 0);
      this.scene.add(mesh);
      this.actors.push({
        kind: 'grand_sword',
        mesh,
        life: 0,
        maxLife: 1.75,
        x: -6.0,
        z: 0,
        vx: 11.8,
        vz: 0,
        radius: 3.2,
        colorHex: 0xe6a23c,
        aux: { vfxTimer: 0 },
      });
      // Flanking upgraded Han-Jian escorts showcasing both sword tiers together
      for (const side of [-1, 1]) {
        this.spawnDemoProjectile({
          x: -6.4,
          z: side * 2.15,
          angle: -side * 0.04,
          speed: 14.5,
          element: 'metal',
          colorHex: 0xf5c969,
          trajectory: 'straight',
          useChakram: false,
          scale: 1.38,
          triggers: [],
          isChild: true,
        });
      }
      if (tier === 5) {
        this.schedule(0.55, () => {
          const rain = buildSkySwordRainMesh(5.2, 12, 0xf5c969, 0x38bdf8);
          rain.position.set(4.5, 0, 0);
          this.scene.add(rain);
          this.actors.push({
            kind: 'sky_sword_rain',
            mesh: rain,
            life: 0,
            maxLife: 1.65,
            x: 4.5,
            z: 0,
            vx: 0,
            vz: 0,
            radius: 5.2,
            colorHex: 0xf5c969,
          });
        });
      }
      return;
    }

    // 9. 双龙冰原 · 沧溟冰海（支持 Legacy 散珠平飞 vs V2 连续脊柱+鹿角龙首+3D腾跃/双龙螺旋/盘龙镇海）
    if (id === 'ice_twin') {
      if (isLegacy) {
        this.loopInterval = 3.6;
        const count = tier === 1 ? 1 : 2;
        for (let i = 0; i < count; i++) {
          const bz = count === 2 ? (i === 0 ? -2.4 : 2.4) : 0;
          const { group, segments } = buildIceDragonMesh(0x38bdf8, 0x7ef9ff);
          group.position.set(-6.5, 0, bz);
          this.scene.add(group);
          const ribbon = new DragonRibbonTrail(-6.5, 1.18, bz, 0x38bdf8);
          this.scene.add(ribbon.mesh);
          this.dragonRibbons.push(ribbon);
          this.actors.push({
            kind: 'ice_dragon',
            mesh: group,
            life: 0,
            maxLife: 2.1,
            x: -6.5,
            z: bz,
            vx: 10.5,
            vz: 0,
            radius: 3.8,
            colorHex: 0x38bdf8,
            aux: { segments, ribbon, baseZ: bz, phaseOffset: i * Math.PI, erupt: false, lv5: tier === 5 },
          });
        }
        return;
      }

      // V2 Sculpted Continuous-Body Ice Dragon with true 3D flight choreography!
      const mode: IceDragonFlightMode =
        tier === 1 ? 'leap_dive' : tier === 3 ? 'twin_helix' : 'coiling_sea';
      const count = tier === 1 ? 1 : 2;
      const maxLife = tier === 1 ? 2.55 : tier === 3 ? 2.75 : 3.3;
      this.loopInterval = tier === 1 ? 3.2 : tier === 3 ? 3.55 : 4.15;
      this.castSeals.spawnSeal(-6.6, 0, tier === 5 ? 5.8 : 5.0, 0x38bdf8, 0.52);

      for (let i = 0; i < count; i++) {
        const startZ = mode === 'coiling_sea' ? (i === 0 ? -1.4 : 1.4) : 0;
        const primaryHex = i === 0 ? 0x146c94 : 0x1e40af;
        const accentHex = i === 0 ? 0x67e8f9 : 0xbae6fd;
        const dragonV2 = buildIceDragonV2Mesh({
          mode,
          phaseOffset: i * Math.PI,
          startX: -6.8,
          startZ,
          primaryHex,
          accentHex,
        });
        // IMPORTANT: Keep dragonV2 root at (0,0,0) because ContinuousIceDragonBody writes world-space vertices!
        this.scene.add(dragonV2);

        const ribbon = new DragonRibbonTrail(-6.8, 1.5, startZ, i === 0 ? 0x38bdf8 : 0x7ef9ff);
        this.scene.add(ribbon.mesh);
        this.dragonRibbons.push(ribbon);

        this.actors.push({
          kind: 'ice_dragon_v2',
          mesh: dragonV2,
          life: 0,
          maxLife,
          x: -6.8,
          z: startZ,
          vx: 0,
          vz: 0,
          radius: 4.0,
          colorHex: i === 0 ? 0x38bdf8 : 0x7ef9ff,
          aux: {
            ribbon,
            paintEl: 'water' as ElementType,
            lv5: tier === 5,
            isPrimary: i === 0,
          },
        });
      }
      return;
    }

    // 10. 全图超导电 · 雷域永动
    if (id === 'thunder_grid') {
      this.loopInterval = 2.6;
      this.elementalField.paintCircle('water', 3.5, 0, 6.2, 1.0);
      this.elementalField.paintCircle('thunder', 3.5, 0, 5.2, 0.9);
      this.pulseDummies(3.5, 0, 7.0, 'freeze');
      const pts = [
        new THREE.Vector3(-6.2, 1.5, 0),
        new THREE.Vector3(1.2, 1.1, 0),
        new THREE.Vector3(3.2, 1.1, -2.4),
        new THREE.Vector3(5.6, 1.1, -1.1),
        new THREE.Vector3(7.8, 1.1, 0.1),
        new THREE.Vector3(5.8, 1.1, 1.4),
        new THREE.Vector3(3.4, 1.1, 2.3),
        new THREE.Vector3(7.6, 1.1, 3.0),
      ];
      this.beamPool.spawnPolyline(pts, 0x67e8f9, 0.62, 0.55, true);
      if (tier >= 3) {
        this.schedule(0.28, () => {
          this.beamPool.spawnFlatArcChain(
            [
              { x: 1.2, z: 0 },
              { x: 4.5, z: 0.2 },
              { x: 7.6, z: -3.1 },
              { x: 5.8, z: 1.4 },
              { x: 3.2, z: -2.4 },
            ],
            1.15,
            0xc084fc,
            0.52,
            0.65
          );
          this.shockwavePool.spawn(4.5, 0, 7.2, 0x67e8f9, 0.48);
        });
      }
      return;
    }

    // 11. 八卦剑域
    if (id === 'sword_domain') {
      this.loopInterval = 4.2;
      const dom = buildSwordDomainMesh(5.6, 0xfde047);
      dom.position.set(1.5, 0, 0);
      this.scene.add(dom);
      this.glowBursts.emitRisingQi(1.5, 0, 5.2, 0xfde047, 22);
      this.actors.push({
        kind: 'sword_domain',
        mesh: dom,
        life: 0,
        maxLife: 3.8,
        x: 1.5,
        z: 0,
        vx: 0,
        vz: 0,
        radius: 5.6,
        colorHex: 0xfde047,
      });
      return;
    }

    // 12. 万剑天雨
    if (id === 'sky_sword_rain') {
      this.loopInterval = 2.8;
      const rain = buildSkySwordRainMesh(5.6, 15, 0xffcf56, 0x38bdf8);
      rain.position.set(3.2, 0, 0);
      this.scene.add(rain);
      this.actors.push({
        kind: 'sky_sword_rain',
        mesh: rain,
        life: 0,
        maxLife: 1.8,
        x: 3.2,
        z: 0,
        vx: 0,
        vz: 0,
        radius: 5.6,
        colorHex: 0xffcf56,
      });
      return;
    }

    // 13. 极寒冰潮
    if (id === 'frost_wave') {
      this.loopInterval = 2.8;
      const wave = buildFrostWaveMesh(5.0, 0x38bdf8);
      wave.position.set(-6.5, 0, 0);
      this.scene.add(wave);
      this.actors.push({
        kind: 'frost_wave',
        mesh: wave,
        life: 0,
        maxLife: 1.8,
        x: -6.5,
        z: 0,
        vx: 11.5,
        vz: 0,
        radius: 5.0,
        colorHex: 0x38bdf8,
      });
      return;
    }

    // 14. 合道 ① 焚天诛仙剑阵
    if (id === 'fusion_sword_fire') {
      this.loopInterval = 4.0;
      const cx = 2.0;
      const mesh = buildFusionSwordFireMesh(5.2);
      mesh.position.set(cx, 0, 0);
      this.scene.add(mesh);
      this.elementalField.paintCircle('fire', cx, 0, 5.5, 1.0);
      this.actors.push({
        kind: 'fusion_sword_fire',
        mesh,
        life: 0,
        maxLife: 3.6,
        x: cx,
        z: 0,
        vx: 0,
        vz: 0,
        radius: 5.2,
        colorHex: 0xff5a26,
        aux: { volleyTimer: 0.45 },
      });
      return;
    }

    // 15. 合道 ② 九霄极导天狱
    if (id === 'fusion_ice_thunder') {
      this.loopInterval = 4.0;
      const cx = 2.5;
      const mesh = buildFusionIceThunderMesh(5.2);
      mesh.position.set(cx, 0, 0);
      this.scene.add(mesh);
      this.elementalField.paintCircle('water', cx, 0, 6.2, 1.0);
      this.elementalField.paintCircle('thunder', cx, 0, 5.2, 0.95);
      this.pulseDummies(cx, 0, 6.5, 'freeze');
      this.actors.push({
        kind: 'fusion_ice_thunder',
        mesh,
        life: 0,
        maxLife: 3.6,
        x: cx,
        z: 0,
        vx: 0,
        vz: 0,
        radius: 5.2,
        colorHex: 0x67e8f9,
        aux: { arcTimer: 0.1 },
      });
      return;
    }

    // 16. 合道 ③ 太阴碎星剑河
    if (id === 'fusion_sword_ice') {
      this.loopInterval = 3.6;
      const cx = 2.5;
      const mesh = buildFusionSwordIceMesh(4.6);
      mesh.position.set(cx, 0, 0);
      this.scene.add(mesh);
      this.elementalField.paintCircle('water', cx, 0, 5.5, 1.0);
      this.pulseDummies(cx, 0, 6.0, 'freeze');
      this.actors.push({
        kind: 'fusion_sword_ice',
        mesh,
        life: 0,
        maxLife: 3.2,
        x: cx,
        z: 0,
        vx: 0,
        vz: 0,
        radius: 4.6,
        colorHex: 0x67e8f9,
        aux: { burstTimer: 0.6 },
      });
      return;
    }

    // 17. 合道 ④ 万碑御剑天罗
    if (id === 'fusion_tower_sword') {
      this.loopInterval = 4.0;
      const pts: [number, number][] = [
        [-3.5, -4.4],
        [-3.5, 4.4],
        [4.2, 0.0],
      ];
      // Build 3 stylized spirit monolith pillars + laser fences + tri-tower array!
      const towerRoot = new THREE.Group();
      const pillarMat = new THREE.MeshStandardMaterial({
        color: 0x3b2c5e,
        emissive: 0x6d28d9,
        emissiveIntensity: 0.6,
        flatShading: true,
      });
      const crystalMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
      pts.forEach(([px, pz]) => {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.9, 2.8, 6), pillarMat);
        base.position.set(px, 1.4, pz);
        const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), crystalMat);
        cap.position.set(px, 3.25, pz);
        towerRoot.add(base, cap);
      });
      this.scene.add(towerRoot);
      this.actors.push({
        kind: 'fusion_tower_sword',
        mesh: towerRoot,
        life: 0,
        maxLife: 3.6,
        x: 0,
        z: 0,
        vx: 0,
        vz: 0,
        radius: 5.5,
        colorHex: 0xe879f9,
        aux: { pts, volleyTimer: 0.45 },
      });
      for (let i = 0; i < 3; i++) {
        const [ax, az] = pts[i];
        const [bx, bz] = pts[(i + 1) % 3];
        const f = buildTowerLaserFence(ax, az, bx, bz, 0xe879f9);
        this.scene.add(f.group);
        this.towerFences.push(f);
      }
      this.triArrayVisual = buildTriTowerArrayMesh(pts[0][0], pts[0][1], pts[1][0], pts[1][1], pts[2][0], pts[2][1]);
      this.scene.add(this.triArrayVisual.group);
      return;
    }

    // 18. Six Differentiated Reactions & Causal Tier 4
    if (id.startsWith('rx_')) {
      this.loopInterval = 2.4;
      const map: Record<string, { kind: ReactionVisualKind; field: ElementType; color: number }> = {
        rx_superconduct: { kind: 'superconduct_shatter', field: 'water', color: 0x67e8f9 },
        rx_ice_shatter: { kind: 'ice_shatter', field: 'water', color: 0x7ef9ff },
        rx_vaporize: { kind: 'vaporize_melt', field: 'fire', color: 0xffd166 },
        rx_overload: { kind: 'thunder_overload', field: 'fire', color: 0xf472b6 },
        rx_magma: { kind: 'magma_quake', field: 'fire', color: 0xf97316 },
        rx_plague: { kind: 'plague_detonate', field: 'wood', color: 0x4ade80 },
      };
      const cfg = map[id];
      const cx = 3.2;
      const cz = 0;
      this.elementalField.paintCircle(cfg.field, cx, cz, 4.8, 1.0);
      this.pulseDummies(cx, cz, 5.5, cfg.field === 'water' ? 'freeze' : 'burn');
      const burst = buildReactionBurstV2Mesh(cfg.kind, 4.5);
      burst.position.set(cx, 0, cz);
      this.scene.add(burst);
      this.actors.push({
        kind: 'reaction_v2',
        mesh: burst,
        life: 0,
        maxLife: 1.05,
        x: cx,
        z: cz,
        vx: 0,
        vz: 0,
        radius: 4.5,
        colorHex: cfg.color,
      });
      this.shockwavePool.spawn(cx, cz, 5.8, cfg.color, 0.45);
      this.glowBursts.emitBurst(cx, 1.1, cz, cfg.color, 20, { speedMax: 15, upMax: 9 });
      if (cfg.kind === 'superconduct_shatter') {
        this.beamPool.spawnFlatArcChain(
          [
            { x: cx, z: cz },
            { x: cx + 2.5, z: -2.2 },
            { x: cx + 4.4, z: 0.4 },
            { x: cx + 2.2, z: 2.5 },
            { x: cx - 2.0, z: 0.2 },
          ],
          1.15,
          0x67e8f9,
          0.55,
          0.55
        );
      } else if (cfg.kind === 'ice_shatter') {
        this.slashArcs.spawnCrossSlash(cx, 1.3, cz, 4.8, 0x7ef9ff);
      } else if (cfg.kind === 'thunder_overload') {
        this.beamPool.spawnSkyBolt(cx, cz, 0xe879f9, 0.45);
        this.flipbooks.spawnExplosion(cx, 1.4, cz, 5.5, 0xf472b6, 0.46);
      } else if (cfg.kind === 'magma_quake') {
        const decal = buildImpactDecalMesh(4.6, 0xf97316);
        decal.position.set(cx, 0, cz);
        this.scene.add(decal);
        this.actors.push({ kind: 'impact_decal', mesh: decal, life: 0, maxLife: 1.6, x: cx, z: cz, vx: 0, vz: 0, radius: 4.6, colorHex: 0xf97316 });
      }
      return;
    }

    if (id === 'causal_tier4') {
      this.loopInterval = 3.2;
      this.castSeals.spawnSeal(2.0, 0, 8.8, 0xfde047, 0.72);
      this.shockwavePool.spawn(2.0, 0, 10.5, 0xfde047, 0.55);
      this.glowBursts.emitRisingQi(2.0, 0, 5.5, 0xfde047, 32);
      const pts: [number, number][] = [
        [-2.0, -3.5],
        [3.0, 0.0],
        [7.2, 3.2],
        [6.4, -3.4],
      ];
      pts.forEach(([bx, bz], i) => {
        this.schedule(i * 0.1, () => {
          const p = buildThunderPillarV2Mesh(3.4, 0xfde047, 0xffffff);
          p.position.set(bx, 0, bz);
          this.scene.add(p);
          this.actors.push({ kind: 'thunder_pillar_v2', mesh: p, life: 0, maxLife: 1.4, x: bx, z: bz, vx: 0, vz: 0, radius: 3.4, colorHex: 0xfde047 });
          this.shockwavePool.spawn(bx, bz, 6.5, 0xfde047, 0.45);
          this.pulseDummies(bx, bz, 5.5, 'shock');
        });
      });
    }
  }

  // ==================== INTERACTIVE COMBO LAB DEMO ====================

  private playComboLabDemo(): void {
    const elMeta = ELEMENT_META[this.comboElement];
    const triggers = Array.from(this.comboTriggers);
    const infusion = this.comboInfusion;

    // Trigger: on_dash_cast -> hero dash ghost & arc trail!
    if (triggers.includes('on_dash_cast')) {
      this.beamPool.spawnPolyline(
        [
          new THREE.Vector3(-10.5, 1.1, -1.2),
          new THREE.Vector3(-8.5, 1.25, -0.4),
          new THREE.Vector3(-6.5, 1.1, 0),
        ],
        elMeta.colorHex,
        0.62,
        0.55,
        true
      );
      this.slashArcs.spawnSlash(-6.8, 1.1, 0, 0, 4.2, elMeta.colorHex, 0.3);
      this.glowBursts.emitDirectionalSparks(-7.5, 1.0, 0, 1, 0, elMeta.colorHex, 14);
    }

    this.castSeals.spawnSeal(-6.5, 0, 4.4, elMeta.colorHex, 0.42);

    // Paint field medium based on selected Field Infusion!
    if (infusion === 'sword_fire') {
      const fv = buildFlameVortexMesh(3.6, 0xff5a26, 0xfde047);
      fv.position.set(-0.6, 0, 0);
      this.scene.add(fv);
      this.elementalField.paintCircle('fire', -0.6, 0, 4.2, 1.0);
      this.actors.push({ kind: 'legacy_vortex', mesh: fv, life: 0, maxLife: 2.8, x: -0.6, z: 0, vx: 0, vz: 0, radius: 3.6, colorHex: 0xff5a26 });
    } else if (infusion === 'sword_frost' || infusion === 'frost_conduct') {
      this.elementalField.paintCircle('water', -0.4, 0, 4.6, 1.0);
      this.elementalField.paintCircle('water', 4.0, 0, 4.6, 1.0);
      this.pulseDummies(3.5, 0, 6.0, 'freeze');
      if (infusion === 'frost_conduct') {
        this.schedule(0.45, () => {
          this.elementalField.paintCircle('thunder', 2.8, 0, 4.5, 1.0);
          this.beamPool.spawnFlatArcChain(
            [
              { x: -0.4, z: 0 },
              { x: 1.5, z: -1.6 },
              { x: 3.8, z: 0.4 },
              { x: 5.8, z: -1.1 },
              { x: 7.4, z: 1.4 },
            ],
            1.1,
            0x67e8f9,
            0.58,
            0.65
          );
          const cage = buildReactionBurstV2Mesh('superconduct_shatter', 4.4);
          cage.position.set(3.5, 0, 0);
          this.scene.add(cage);
          this.actors.push({ kind: 'reaction_v2', mesh: cage, life: 0, maxLife: 0.95, x: 3.5, z: 0, vx: 0, vz: 0, radius: 4.4, colorHex: 0x67e8f9 });
        });
      }
    } else if (infusion === 'blackhole_fire') {
      const bh = buildBlackHoleV2Mesh(4.6, 0x818cf8, 0xc084fc);
      bh.position.set(3.4, 0, 0);
      this.scene.add(bh);
      this.actors.push({
        kind: 'blackhole_v2',
        mesh: bh,
        life: 0,
        maxLife: 2.9,
        x: 3.4,
        z: 0,
        vx: 0,
        vz: 0,
        radius: 4.6,
        colorHex: 0xa855f7,
        aux: { empowered: false },
      });
      this.schedule(0.7, () => {
        this.beamPool.spawnTether(-1.5, 1.8, 0, 3.4, 2.0, 0, 0xff7833, 2.0, 0.5, 0.45);
        this.shockwavePool.spawn(3.4, 0, 6.2, 0xff5a26, 0.45);
        const bhActor = this.actors.find((a) => a.kind === 'blackhole_v2');
        if (bhActor?.aux) bhActor.aux.empowered = true;
      });
    }

    // Spawn trajectory carrier!
    if (this.comboTrajectory === 'seek_chain') {
      const arr = buildMyriadSwordArrayMesh(12, elMeta.colorHex, 0xfde047);
      arr.position.set(-5.8, 0, 0);
      this.scene.add(arr);
      this.actors.push({
        kind: 'sword_myriad',
        mesh: arr,
        life: 0,
        maxLife: 2.5,
        x: -5.8,
        z: 0,
        vx: 0,
        vz: 0,
        radius: 5.0,
        colorHex: elMeta.colorHex,
        aux: { ribbonIds: [] as number[], triggers },
      });
    } else if (this.comboTrajectory === 'slither') {
      const dragonV2 = buildIceDragonV2Mesh({
        mode: 'leap_dive',
        phaseOffset: 0,
        startX: -6.4,
        startZ: 0,
        primaryHex: elMeta.colorHex,
        accentHex: 0xffffff,
      });
      this.scene.add(dragonV2);
      const ribbon = new DragonRibbonTrail(-6.4, 1.5, 0, elMeta.colorHex);
      this.scene.add(ribbon.mesh);
      this.dragonRibbons.push(ribbon);
      this.actors.push({
        kind: 'ice_dragon_v2',
        mesh: dragonV2,
        life: 0,
        maxLife: 2.35,
        x: -6.4,
        z: 0,
        vx: 0,
        vz: 0,
        radius: 3.6,
        colorHex: elMeta.colorHex,
        aux: { ribbon, paintEl: this.comboElement, triggers, lv5: false, isPrimary: true },
      });
    } else {
      const count = 5;
      for (let i = 0; i < count; i++) {
        const frac = i / (count - 1) - 0.5;
        this.spawnDemoProjectile({
          x: -5.8,
          z: frac * 2.0,
          angle: frac * 0.56,
          speed: 22,
          element: this.comboElement,
          colorHex: elMeta.colorHex,
          trajectory: this.comboTrajectory,
          useChakram: this.comboTrajectory === 'boomerang',
          scale: 1.05,
          triggers,
          fireInfuseAtX: infusion === 'sword_fire' ? -0.6 : undefined,
          frostInfuseAtX: infusion === 'sword_frost' ? -0.4 : undefined,
        });
      }
    }

    // Trigger: on_expire_nova -> 12 radial blades at end!
    if (triggers.includes('on_expire_nova')) {
      this.schedule(1.65, () => {
        const cx = 3.2;
        this.shockwavePool.spawn(cx, 0, 5.8, elMeta.colorHex, 0.45);
        for (let r = 0; r < 12; r++) {
          const ang = (r / 12) * Math.PI * 2;
          this.spawnDemoProjectile({
            x: cx,
            z: 0,
            angle: ang,
            speed: 21,
            element: this.comboElement,
            colorHex: elMeta.colorHex,
            trajectory: 'straight',
            useChakram: false,
            scale: 0.85,
            triggers: [],
            isChild: true,
          });
        }
      });
    }
  }

  private spawnDemoProjectile(opts: {
    x: number;
    z: number;
    angle: number;
    speed: number;
    element: ElementType;
    colorHex: number;
    trajectory: PreviewTrajectory;
    useChakram: boolean;
    scale: number;
    triggers: PreviewTrigger[];
    isChild?: boolean;
    fireInfuseAtX?: number;
    frostInfuseAtX?: number;
  }): void {
    let mesh: THREE.Object3D;
    if (opts.useChakram) {
      mesh = buildChakramWheelMesh(opts.colorHex, 0xfde047, opts.scale * 0.72);
    } else {
      const sword = new THREE.Mesh(
        createHeroHanJianGeometry(),
        createSwordPbrMaterial({
          tintHex: 0xffffff,
          emissiveHex: opts.colorHex,
          emissiveIntensity: 1.42,
          repeatX: 1,
          repeatY: 1.35,
        })
      );
      sword.scale.setScalar(opts.scale * 1.12);
      mesh = sword;
    }
    mesh.position.set(opts.x, 1.15, opts.z);
    mesh.rotation.y = -opts.angle;
    this.scene.add(mesh);
    const ribbonId = this.swordRibbons.startRibbon(
      opts.x,
      1.15,
      opts.z,
      opts.colorHex,
      opts.isChild ? 0.18 : 0.34
    );

    const p: LiveProjectile = {
      mesh,
      isChakram: opts.useChakram,
      x: opts.x,
      y: 1.15,
      z: opts.z,
      vx: Math.cos(opts.angle) * opts.speed,
      vz: Math.sin(opts.angle) * opts.speed,
      speed: opts.speed,
      life: 0,
      maxLife: opts.trajectory === 'boomerang' ? 1.85 : opts.isChild ? 0.8 : 1.35,
      trajectory: opts.trajectory,
      returning: false,
      baseZ: opts.z,
      phase: Math.random() * 6.28,
      ribbonId,
      element: opts.element,
      colorHex: opts.colorHex,
      infused: false,
      hitDone: false,
      isChild: Boolean(opts.isChild),
      triggers: opts.triggers,
    };
    (p.mesh.userData as Record<string, unknown>).fireInfuseAtX = opts.fireInfuseAtX;
    (p.mesh.userData as Record<string, unknown>).frostInfuseAtX = opts.frostInfuseAtX;
    this.projectiles.push(p);
  }

  // ==================== UPDATE LOOP ====================

  private updateSimulation(dt: number): void {
    this.elapsed += dt;
    this.fieldGroundMat.uniforms.uTime.value = this.elapsed;
    this.dummyIceMat.uniforms.uTime.value = this.elapsed;
    this.elementalField.step(dt);

    // Pending scheduled climax events
    for (let i = this.pendingTimers.length - 1; i >= 0; i--) {
      this.pendingTimers[i].delay -= dt;
      if (this.pendingTimers[i].delay <= 0) {
        const fn = this.pendingTimers[i].fn;
        this.pendingTimers.splice(i, 1);
        fn();
      }
    }

    // Update target dummies
    this.dummiesGroup.visible = this.dummiesVisible;
    for (const d of this.dummies) {
      d.root.position.y = Math.abs(Math.sin(this.elapsed * 3.8 + d.phase)) * 0.14;
      if (d.flash > 0) {
        d.flash = Math.max(0, d.flash - dt);
        d.bodyMat.emissive.setHex(0xffffff);
        d.bodyMat.emissiveIntensity = 1.4 * (d.flash / 0.16);
      } else if (d.burn > 0) {
        d.burn = Math.max(0, d.burn - dt);
        d.bodyMat.emissive.setHex(0xff5a26);
        d.bodyMat.emissiveIntensity = 0.65;
      } else {
        d.bodyMat.emissive.setHex(0x000000);
        d.bodyMat.emissiveIntensity = 0;
      }
      if (d.frozen > 0) {
        d.frozen = Math.max(0, d.frozen - dt);
        d.iceCage.visible = true;
      } else {
        d.iceCage.visible = false;
      }
    }

    // Update Tower Laser Fences & Tri-Tower Array
    for (const f of this.towerFences) updateTowerLaserFence(f, this.elapsed);
    if (this.triArrayVisual) updateTriTowerArrayMesh(this.triArrayVisual, this.elapsed, dt);

    // Update Active Actors
    for (let i = this.actors.length - 1; i >= 0; i--) {
      const a = this.actors[i];
      a.life += dt;

      if (a.kind === 'legacy_vortex') {
        a.x += a.vx * dt;
        a.z += a.vz * dt;
        a.mesh.position.set(a.x, 0, a.z);
        updateFlameVortexMesh(a.mesh, a.life, dt);
        if (Math.random() < dt * 22) this.glowBursts.emitRisingQi(a.x, a.z, a.radius * 0.65, 0xff5a26, 2);
      } else if (a.kind === 'furnace_v2') {
        updateAncientFurnaceMesh(a.mesh, a.life, a.maxLife, dt);
        if (Math.random() < dt * 26) this.glowBursts.emitRisingQi(a.x, a.z, a.radius * 0.6, 0xff5a26, 2);
      } else if (a.kind === 'legacy_blackhole') {
        updateBlackHoleMesh(a.mesh, a.life, dt, Boolean(a.aux?.empowered));
        if (Math.random() < dt * 24) this.glowBursts.emitInwardSpiral(a.x, 1.9, a.z, a.radius * 1.4, a.aux?.empowered ? 0xff7833 : 0xa855f7, 3);
      } else if (a.kind === 'blackhole_v2') {
        const emp = Boolean(a.aux?.empowered);
        updateBlackHoleV2Mesh(a.mesh, a.life, dt, emp);
        if (Math.random() < dt * 28) this.glowBursts.emitInwardSpiral(a.x, 2.15, a.z, a.radius * 1.45, emp ? 0xff7833 : 0xa855f7, 3);
      } else if (a.kind === 'thunder_pillar_v2') {
        updateThunderPillarV2Mesh(a.mesh, a.life, a.maxLife, dt);
      } else if (a.kind === 'legacy_meteor' || a.kind === 'meteor_v2') {
        const prog = Math.min(1, a.life / a.maxLife);
        const off =
          a.kind === 'legacy_meteor'
            ? updateMeteorEffectMesh(a.mesh, a.radius, prog, dt)
            : updateMeteorSlamV2Mesh(a.mesh, a.radius, prog, this.elapsed, dt);
        if (Math.random() < dt * 36 && prog < 0.96) {
          this.glowBursts.emitTrail(a.x + off.worldOffsetX, off.worldOffsetY, a.z, 0xff6b26, 1.7);
        }
        if (a.life >= a.maxLife) {
          this.shockwavePool.spawn(a.x, a.z, a.radius * 1.25, 0xff5a26, 0.45);
          this.flipbooks.spawnExplosion(a.x, 1.5, a.z, a.radius * 1.45, 0xff5a26, 0.5);
          this.slashArcs.spawnCrossSlash(a.x, 1.2, a.z, a.radius * 0.9, 0xfde047);
          this.glowBursts.emitBurst(a.x, 1.0, a.z, 0xff5a26, 22, { speedMax: 16, upMax: 11 });
          this.elementalField.paintCircle('fire', a.x, a.z, a.radius * 0.78, 0.95);
          this.pulseDummies(a.x, a.z, a.radius + 1.0, 'burn');
          const decal = buildImpactDecalMesh(a.radius * 0.95, 0xff5a26);
          decal.position.set(a.x, 0, a.z);
          this.scene.add(decal);
          this.actors.push({ kind: 'impact_decal', mesh: decal, life: 0, maxLife: 1.4, x: a.x, z: a.z, vx: 0, vz: 0, radius: a.radius, colorHex: 0xff5a26 });
        }
      } else if (a.kind === 'impact_decal') {
        updateImpactDecalMesh(a.mesh, Math.min(1, a.life / a.maxLife));
      } else if (a.kind === 'ice_dragon') {
        const phaseOffset = (a.aux?.phaseOffset as number) ?? 0;
        const baseZ = (a.aux?.baseZ as number) ?? 0;
        a.x += a.vx * dt;
        a.z = baseZ + Math.sin(a.life * 6.5 + phaseOffset) * 2.8;
        a.mesh.position.set(a.x, 0, a.z);
        updateIceDragonMesh(a.mesh, a.life);
        const segs = a.aux?.segments as THREE.Object3D[] | undefined;
        segs?.forEach((seg, sIdx) => {
          const ph = a.life * 6.5 + phaseOffset - sIdx * 0.34;
          seg.position.z = Math.sin(ph) * 0.95;
          seg.position.y = 1.18 + Math.cos(a.life * 7 + phaseOffset - sIdx * 0.34) * 0.2;
          seg.rotation.y = -Math.cos(ph) * 0.3;
        });
        const ribbon = a.aux?.ribbon as DragonRibbonTrail | undefined;
        ribbon?.update(a.x, 1.18, a.z, dt);
        const paintEl = (a.aux?.paintEl as ElementType | undefined) ?? 'water';
        if (Math.random() < dt * 14) {
          this.elementalField.paintCircle(paintEl, a.x, a.z, 3.1, 0.95);
          this.pulseDummies(a.x, a.z, 3.8, paintEl === 'fire' ? 'burn' : 'freeze');
        }
        if (a.life >= a.maxLife) {
          const erupt = buildGlacialEruptionMesh(3.8, a.colorHex);
          erupt.position.set(Math.min(9.5, a.x), 0, a.z);
          this.scene.add(erupt);
          this.actors.push({ kind: 'glacial_eruption', mesh: erupt, life: 0, maxLife: 1.05, x: Math.min(9.5, a.x), z: a.z, vx: 0, vz: 0, radius: 3.8, colorHex: a.colorHex });
        }
      } else if (a.kind === 'ice_dragon_v2') {
        const res = updateIceDragonV2Mesh(a.mesh, a.life, a.maxLife, dt);
        a.x = res.headX;
        a.z = res.headZ;
        const ribbon = a.aux?.ribbon as DragonRibbonTrail | undefined;
        ribbon?.update(res.headX, res.headY, res.headZ, dt);

        const paintEl = (a.aux?.paintEl as ElementType | undefined) ?? 'water';
        const triggers = (a.aux?.triggers as PreviewTrigger[] | undefined) ?? [];

        // Paint 288-cell elemental field (stronger swath when diving low over the bluestone floor!)
        if (Math.random() < dt * 16) {
          const brushR = res.headY < 2.1 ? 3.2 : 2.1;
          this.elementalField.paintCircle(paintEl, res.headX, res.headZ, brushR, 0.92);
          this.glowBursts.emitFrostMist(res.headX, Math.max(0.35, res.headY), res.headZ, a.colorHex, 2);
          if (res.headY < 2.6) {
            this.pulseDummies(res.headX, res.headZ, 4.0, paintEl === 'fire' ? 'burn' : 'freeze');
          }
        }

        // Tactile ground-dive frost crash splash!
        if (res.diveSplashNow) {
          this.shockwavePool.spawn(res.headX, res.headZ, 4.4, 0x67e8f9, 0.42);
          this.slashArcs.spawnCrossSlash(res.headX, 0.95, res.headZ, 3.6, 0xe0f4ff);
          this.glowBursts.emitBurst(res.headX, 0.75, res.headZ, 0x67e8f9, 14, { speedMax: 12, upMax: 8.5 });
          this.elementalField.paintCircle(paintEl, res.headX, res.headZ, 3.8, 1.0);
          this.pulseDummies(res.headX, res.headZ, 4.8, paintEl === 'fire' ? 'burn' : 'freeze');

          const splashErupt = buildGlacialEruptionMesh(2.4, a.colorHex);
          splashErupt.position.set(res.headX, 0, res.headZ);
          this.scene.add(splashErupt);
          this.actors.push({
            kind: 'glacial_eruption',
            mesh: splashErupt,
            life: 0,
            maxLife: 0.85,
            x: res.headX,
            z: res.headZ,
            vx: 0,
            vz: 0,
            radius: 2.4,
            colorHex: a.colorHex,
          });
          if (triggers.includes('on_crit_lightning')) {
            this.beamPool.spawnSkyBolt(res.headX, res.headZ, 0xe879f9, 0.36);
          }
        }

        // Finale glacial eruption on completion
        if (a.life >= a.maxLife) {
          const isLv5 = Boolean(a.aux?.lv5);
          const isPrimary = Boolean(a.aux?.isPrimary);
          if (isLv5 && isPrimary) {
            const fx = 3.2;
            const fz = 0;
            this.shockwavePool.spawn(fx, fz, 6.8, 0x7ef9ff, 0.48);
            this.pulseDummies(fx, fz, 6.4, 'freeze');
            const erupt = buildGlacialEruptionMesh(4.6, a.colorHex);
            erupt.position.set(fx, 0, fz);
            this.scene.add(erupt);
            this.actors.push({
              kind: 'glacial_eruption',
              mesh: erupt,
              life: 0,
              maxLife: 1.15,
              x: fx,
              z: fz,
              vx: 0,
              vz: 0,
              radius: 4.6,
              colorHex: a.colorHex,
            });
          } else if (!isLv5) {
            const fx = Math.max(-6, Math.min(9.5, res.headX));
            const fz = Math.max(-5, Math.min(5, res.headZ));
            const erupt = buildGlacialEruptionMesh(3.4, a.colorHex);
            erupt.position.set(fx, 0, fz);
            this.scene.add(erupt);
            this.actors.push({
              kind: 'glacial_eruption',
              mesh: erupt,
              life: 0,
              maxLife: 1.0,
              x: fx,
              z: fz,
              vx: 0,
              vz: 0,
              radius: 3.4,
              colorHex: a.colorHex,
            });
          }
        }
      } else if (a.kind === 'ice_comet_v2') {
        a.x += a.vx * dt;
        a.mesh.position.set(a.x, 1.35, a.z);
        updateIceCometLanceMesh(a.mesh, a.life, dt);
        const ribbon = a.aux?.ribbon as DragonRibbonTrail | undefined;
        ribbon?.update(a.x - 1.4, 1.35, a.z, dt);
        const et = ((a.aux?.eruptTimer as number) ?? 0) - dt;
        if (a.aux) a.aux.eruptTimer = et;
        if (et <= 0 && a.x < 8.5) {
          if (a.aux) a.aux.eruptTimer = 0.26;
          this.elementalField.paintCircle('water', a.x, a.z, 2.5, 0.9);
          this.pulseDummies(a.x, a.z, 3.8, 'freeze');
          const erupt = buildGlacialEruptionMesh(2.6, 0xa5f3fc);
          erupt.position.set(a.x, 0, a.z);
          this.scene.add(erupt);
          this.actors.push({ kind: 'glacial_eruption', mesh: erupt, life: 0, maxLife: 0.9, x: a.x, z: a.z, vx: 0, vz: 0, radius: 2.6, colorHex: 0xa5f3fc });
        }
        if (a.life >= a.maxLife && a.aux?.lv5) {
          const dome = buildAbsoluteZeroDomeMesh(5.2);
          dome.position.set(Math.min(6.5, a.x), 0, 0);
          this.scene.add(dome);
          this.shockwavePool.spawn(Math.min(6.5, a.x), 0, 6.5, 0x7ef9ff, 0.48);
          this.pulseDummies(Math.min(6.5, a.x), 0, 6.2, 'freeze');
          this.actors.push({ kind: 'abs_zero_dome', mesh: dome, life: 0, maxLife: 1.35, x: Math.min(6.5, a.x), z: 0, vx: 0, vz: 0, radius: 5.2, colorHex: 0x7ef9ff });
        }
      } else if (a.kind === 'abs_zero_dome') {
        updateAbsoluteZeroDomeMesh(a.mesh, a.life, a.maxLife);
      } else if (a.kind === 'glacial_eruption') {
        updateGlacialEruptionMesh(a.mesh, a.life, a.maxLife);
      } else if (a.kind === 'sword_myriad') {
        const { swordHeads } = updateMyriadSwordArrayMesh(a.mesh, a.life, dt, true);
        const rIds = (a.aux?.ribbonIds as number[]) ?? [];
        const triggers = (a.aux?.triggers as PreviewTrigger[] | undefined) ?? [];
        swordHeads.forEach((h, idx) => {
          const wx = a.x + h.x;
          const wz = a.z + h.z;
          if (rIds[idx] === undefined) {
            rIds[idx] = this.swordRibbons.startRibbon(wx, h.y, wz, idx % 2 === 0 ? 0xfde047 : a.colorHex, 0.28);
          } else {
            this.swordRibbons.updateRibbonHead(rIds[idx], wx, h.y, wz, dt);
          }
          if (h.reseekNow) {
            // Re-seek star-cross flash!
            this.slashArcs.spawnCrossSlash(wx, h.y, wz, 2.4, 0xfde047);
            this.glowBursts.emitBurst(wx, h.y, wz, 0x38bdf8, 5, { speedMax: 9, sizeMax: 0.9 });
            this.pulseDummies(wx, wz, 2.8);
            if (triggers.includes('on_crit_lightning') && idx % 3 === 0) {
              this.beamPool.spawnSkyBolt(wx, wz, 0xe879f9, 0.34);
            }
          }
        });
      } else if (a.kind === 'hero_sword_showcase') {
        a.mesh.rotation.y += dt * 1.35;
        a.mesh.position.y = 2.35 + Math.sin(a.life * 3.2) * 0.22;
        const sMat = a.aux?.swordMat as THREE.MeshPhysicalMaterial | undefined;
        if (sMat) sMat.emissiveIntensity = 1.25 + Math.sin(a.life * 6.5) * 0.45;
      } else if (a.kind === 'grand_sword') {
        a.x += a.vx * dt;
        a.mesh.position.set(a.x, 1.42, a.z);
        updateGrandSwordMesh(a.mesh, a.life, dt);
        const vt = ((a.aux?.vfxTimer as number) ?? 0) - dt;
        if (a.aux) a.aux.vfxTimer = vt;
        if (vt <= 0) {
          if (a.aux) a.aux.vfxTimer = 0.085;
          this.slashArcs.spawnSlash(a.x, 1.1, a.z, 0, 3.6, 0xfde047, 0.22);
          this.glowBursts.emitDirectionalSparks(a.x, 1.2, a.z, 1, 0, 0xfde047, 6);
          this.pulseDummies(a.x, a.z, 3.4);
        }
      } else if (a.kind === 'sky_sword_rain') {
        const { newlyLanded, detonated } = updateSkySwordRainMesh(a.mesh, a.life, dt);
        for (const pt of newlyLanded) {
          this.glowBursts.emitBurst(pt.x, 0.5, pt.z, a.colorHex, 5, { speedMax: 8 });
          this.pulseDummies(pt.x, pt.z, 2.5);
        }
        if (detonated) {
          this.flipbooks.spawnExplosion(a.x, 1.5, a.z, a.radius * 1.45, a.colorHex, 0.48);
          this.shockwavePool.spawn(a.x, a.z, a.radius * 1.3, a.colorHex, 0.45);
          this.slashArcs.spawnCrossSlash(a.x, 1.3, a.z, a.radius * 0.95, 0xfde047);
          this.pulseDummies(a.x, a.z, a.radius + 1.5);
        }
      } else if (a.kind === 'sword_domain') {
        updateSwordDomainMesh(a.mesh, a.life, a.maxLife, dt);
        if (Math.random() < dt * 22) this.glowBursts.emitRisingQi(a.x, a.z, a.radius * 0.85, 0xfde047, 2);
      } else if (a.kind === 'frost_wave') {
        a.x += a.vx * dt;
        a.mesh.position.set(a.x, 0, a.z);
        updateFrostWaveMesh(a.mesh, a.life);
        if (Math.random() < dt * 16) {
          this.elementalField.paintCircle('water', a.x, a.z, a.radius * 0.72, 0.92);
          this.pulseDummies(a.x, a.z, a.radius * 0.9, 'freeze');
        }
      } else if (a.kind === 'pantian_seal') {
        const slammed = updatePantianSealMesh(a.mesh, a.life, a.maxLife, dt);
        if (slammed) {
          this.shockwavePool.spawn(a.x, a.z, a.radius * 1.38, 0xffe48f, 0.42);
          this.glowBursts.emitBurst(a.x, 1.0, a.z, 0xd99b43, 24, { speedMax: 16, upMax: 11, sizeMax: 1.4 });
          this.elementalField.paintCircle('fire', a.x, a.z, 3.6, 0.65);
          this.pulseDummies(a.x, a.z, a.radius + 2.2, 'burn');
        }
      } else if (a.kind === 'armillary_void') {
        const empowered = Boolean(a.aux?.empowered);
        updateArmillaryVoidMesh(a.mesh, a.life, a.maxLife, dt, empowered);
        if (Math.random() < dt * 20) {
          this.glowBursts.emitInwardSpiral(
            a.x,
            2.05,
            a.z,
            a.radius * 0.92,
            empowered ? 0xe04819 : 0x6366f1,
            2
          );
        }
      } else if (a.kind === 'fusion_sword_fire') {
        updateFusionSwordFireMesh(a.mesh, a.life, dt, a.maxLife);
        const vt = ((a.aux?.volleyTimer as number) ?? 0.5) - dt;
        if (a.aux) a.aux.volleyTimer = vt;
        if (vt <= 0) {
          if (a.aux) a.aux.volleyTimer = 0.75;
          for (let b = 0; b < 6; b++) {
            const ang = (b / 6) * Math.PI * 2 + a.life;
            this.spawnDemoProjectile({
              x: a.x,
              z: a.z,
              angle: ang,
              speed: 19,
              element: 'fire',
              colorHex: 0xe04819,
              trajectory: 'homing',
              useChakram: false,
              scale: 0.95,
              triggers: [],
              isChild: true,
            });
          }
          this.shockwavePool.spawn(a.x, a.z, 4.6, 0xe04819, 0.36);
        }
      } else if (a.kind === 'fusion_ice_thunder') {
        updateFusionIceThunderMesh(a.mesh, a.life, dt, a.maxLife);
        const at = ((a.aux?.arcTimer as number) ?? 0.2) - dt;
        if (a.aux) a.aux.arcTimer = at;
        if (at <= 0) {
          if (a.aux) a.aux.arcTimer = 0.28;
          const r = a.radius * 0.84;
          const k0 = Math.floor(Math.random() * 6);
          const k1 = (k0 + 2) % 6;
          const a0 = (k0 / 6) * Math.PI * 2 + a.life * 0.22;
          const a1 = (k1 / 6) * Math.PI * 2 + a.life * 0.22;
          this.beamPool.spawnTether(
            a.x + Math.cos(a0) * r,
            3.5,
            a.z + Math.sin(a0) * r,
            a.x + Math.cos(a1) * r,
            3.5,
            a.z + Math.sin(a1) * r,
            0x9b5de5,
            0.75,
            0.34,
            0.26
          );
        }
      } else if (a.kind === 'fusion_sword_ice') {
        updateFusionSwordIceMesh(a.mesh, a.life, dt);
        const bt = ((a.aux?.burstTimer as number) ?? 0.6) - dt;
        if (a.aux) a.aux.burstTimer = bt;
        if (bt <= 0) {
          if (a.aux) a.aux.burstTimer = 0.9;
          this.slashArcs.spawnCrossSlash(a.x, 1.4, a.z, 4.2, 0x7ef9ff);
          this.shockwavePool.spawn(a.x, a.z, 5.2, 0x67e8f9, 0.42);
          for (let k = 0; k < 3; k++) {
            const ang = (k - 1) * 0.45;
            this.spawnDemoProjectile({
              x: a.x,
              z: a.z,
              angle: ang,
              speed: 22,
              element: 'water',
              colorHex: 0x7ef9ff,
              trajectory: 'homing',
              useChakram: false,
              scale: 0.9,
              triggers: [],
              isChild: true,
            });
          }
        }
      } else if (a.kind === 'fusion_tower_sword') {
        const vt = ((a.aux?.volleyTimer as number) ?? 0.5) - dt;
        if (a.aux) a.aux.volleyTimer = vt;
        if (vt <= 0) {
          if (a.aux) a.aux.volleyTimer = 0.85;
          const pts = a.aux?.pts as [number, number][];
          pts?.forEach(([px, pz]) => {
            this.beamPool.spawnTether(px, 3.2, pz, 5.5, 1.1, 0, 0xfde047, 1.4, 0.34, 0.32);
            const ang = Math.atan2(-pz, 6.2 - px);
            this.spawnDemoProjectile({
              x: px,
              z: pz,
              angle: ang,
              speed: 23,
              element: 'metal',
              colorHex: 0xfde047,
              trajectory: 'homing',
              useChakram: false,
              scale: 0.95,
              triggers: [],
              isChild: true,
            });
          });
          this.pulseDummies(5.5, 0, 4.0);
        }
      } else if (a.kind === 'reaction_v2') {
        updateReactionBurstV2Mesh(a.mesh, a.life, a.maxLife);
      }

      if (a.life >= a.maxLife) {
        this.scene.remove(a.mesh);
        disposeVfxObject(a.mesh);
        this.actors.splice(i, 1);
      }
    }

    // Update Active Projectiles (Chakram Wheels, Homing, Boomerang, Field Infusions, Triggers!)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life += dt;

      if (p.trajectory === 'boomerang') {
        if (!p.returning && p.life >= 0.58) p.returning = true;
        if (p.returning) {
          const dx = -6.2 - p.x;
          const dz = -p.z;
          const d = Math.hypot(dx, dz) || 1;
          p.vx += ((dx / d) * p.speed * 1.25 - p.vx) * Math.min(1, dt * 8);
          p.vz += ((dz / d) * p.speed * 1.25 - p.vz) * Math.min(1, dt * 8);
        }
      } else if (p.trajectory === 'homing' && p.life > 0.1) {
        const tx = 5.0;
        const tz = 0;
        const desired = Math.atan2(tz - p.z, tx - p.x);
        const cur = Math.atan2(p.vz, p.vx);
        let diff = desired - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const next = cur + Math.max(-dt * 6.5, Math.min(dt * 6.5, diff));
        p.vx = Math.cos(next) * p.speed;
        p.vz = Math.sin(next) * p.speed;
      }

      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);
      if (p.isChakram) {
        updateChakramWheelMesh(p.mesh as THREE.Group, p.life, dt);
      } else {
        p.mesh.rotation.y = -Math.atan2(p.vz, p.vx);
      }

      // Field Infusion Visual Transform (剑过火海 / 玄冰剑气)!
      const fireX = p.mesh.userData.fireInfuseAtX as number | undefined;
      const frostX = p.mesh.userData.frostInfuseAtX as number | undefined;
      if (!p.infused && fireX !== undefined && p.x >= fireX) {
        p.infused = true;
        p.colorHex = 0xff5a26;
        p.mesh.scale.multiplyScalar(1.28);
        if (p.isChakram) setChakramInfusion(p.mesh as THREE.Group, 0xff5a26, 0xfde047);
        else {
          const mat = (p.mesh as THREE.Mesh).material as THREE.MeshPhysicalMaterial;
          mat.color.setHex(0xffc99e);
          mat.emissive.setHex(0xff5a26);
          mat.emissiveIntensity = 2.4;
        }
        this.flipbooks.spawnExplosion(p.x, 1.15, p.z, 2.8, 0xff7833, 0.3);
        this.glowBursts.emitBurst(p.x, 1.1, p.z, 0xff7833, 7);
      } else if (!p.infused && frostX !== undefined && p.x >= frostX) {
        p.infused = true;
        p.colorHex = 0x67e8f9;
        p.mesh.scale.multiplyScalar(1.18);
        if (p.isChakram) setChakramInfusion(p.mesh as THREE.Group, 0x67e8f9, 0xffffff);
        else {
          const mat = (p.mesh as THREE.Mesh).material as THREE.MeshPhysicalMaterial;
          mat.color.setHex(0xd4f6ff);
          mat.emissive.setHex(0x38bdf8);
          mat.emissiveIntensity = 2.2;
        }
        this.glowBursts.emitBurst(p.x, 1.1, p.z, 0x7ef9ff, 7);
      }

      this.swordRibbons.updateRibbonHead(p.ribbonId, p.x, p.y, p.z, dt, p.colorHex, p.infused ? 0.44 : undefined);

      // Simulated dummy hit triggers (`on_hit_split`, `on_crit_lightning`, `on_kill_explode`)!
      if (!p.hitDone && !p.isChild && p.x >= 2.8) {
        p.hitDone = true;
        this.pulseDummies(p.x, p.z, 3.0);
        this.slashArcs.spawnSlash(p.x, 1.15, p.z, -Math.atan2(p.vz, p.vx), 2.5, p.colorHex, 0.22);
        if (p.triggers.includes('on_hit_split')) {
          for (let k = -1; k <= 1; k++) {
            this.spawnDemoProjectile({
              x: p.x,
              z: p.z,
              angle: Math.atan2(p.vz, p.vx) + k * 0.65,
              speed: 20,
              element: p.element,
              colorHex: p.colorHex,
              trajectory: 'homing',
              useChakram: false,
              scale: 0.72,
              triggers: [],
              isChild: true,
            });
          }
        }
        if (p.triggers.includes('on_crit_lightning')) {
          this.beamPool.spawnSkyBolt(p.x + 0.6, p.z, 0xe879f9, 0.34);
        }
        if (p.triggers.includes('on_kill_explode')) {
          const bx = p.x + 1.2;
          const bz = p.z;
          this.schedule(0.14, () => {
            this.flipbooks.spawnExplosion(bx, 1.15, bz, 4.2, p.colorHex, 0.42);
            this.shockwavePool.spawn(bx, bz, 3.8, p.colorHex, 0.38);
          });
        }
      }

      if (p.life >= p.maxLife) {
        this.swordRibbons.detachRibbon(p.ribbonId);
        this.scene.remove(p.mesh);
        disposeVfxObject(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // Update all pooled systems
    this.glowBursts.update(dt);
    this.slashArcs.update(dt);
    this.flipbooks.update(dt, this.camera.quaternion);
    this.swordRibbons.update(dt);
    this.castSeals.update(dt);
    this.beamPool.update(dt);
    this.shockwavePool.update(dt);

    // Auto-loop
    if (this.autoLoop) {
      this.loopTimer += dt;
      if (this.loopTimer >= this.loopInterval) {
        this.triggerCurrentPlayback();
      }
    }
  }

  private updateCamera(rawDt: number): void {
    if (this.camPreset === 'orbit' && this.draggingMode === 'none') {
      this.targetYaw += rawDt * 0.38;
    }
    const lerp = Math.min(1, rawDt * 7.5);
    this.camYaw += (this.targetYaw - this.camYaw) * lerp;
    this.camPitch += (this.targetPitch - this.camPitch) * lerp;
    this.camDist += (this.targetDist - this.camDist) * lerp;
    this.camTarget.lerp(this.targetLook, lerp);

    const cosP = Math.cos(this.camPitch);
    this.camera.position.set(
      this.camTarget.x + Math.sin(this.camYaw) * cosP * this.camDist,
      this.camTarget.y + Math.sin(this.camPitch) * this.camDist,
      this.camTarget.z + Math.cos(this.camYaw) * cosP * this.camDist
    );
    this.camera.lookAt(this.camTarget);
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const now = performance.now();
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;

    this.updateSimulation(rawDt * this.timeScale);
    this.updateCamera(rawDt);

    this.renderer.info.reset();
    if (this.bloomEnabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // Telemetry refresh every 0.35s
    this.fpsFrames++;
    this.fpsAccum += rawDt;
    if (this.fpsAccum >= 0.35) {
      const fps = Math.round(this.fpsFrames / this.fpsAccum);
      const fpsEl = document.getElementById('stat-fps');
      const dcEl = document.getElementById('stat-dc');
      const triEl = document.getElementById('stat-tris');
      if (fpsEl) fpsEl.textContent = String(fps);
      if (dcEl) dcEl.textContent = String(this.renderer.info.render.calls);
      if (triEl) triEl.textContent = `${(this.renderer.info.render.triangles / 1000).toFixed(1)}k`;
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }
  };

  // ==================== CAMERA & VIEWPORT INTERACTIONS ====================

  private applyCameraPreset(preset: CameraPresetId): void {
    this.camPreset = preset;
    if (preset === 'gameplay') {
      this.targetYaw = -0.18;
      this.targetPitch = 0.78;
      this.targetDist = 24.5;
      this.targetLook.set(0.8, 1.0, 0);
    } else if (preset === 'heroic') {
      this.targetYaw = 0.38;
      this.targetPitch = 0.34;
      this.targetDist = 16.5;
      this.targetLook.set(1.6, 2.0, 0);
    } else if (preset === 'topdown') {
      this.targetYaw = 0.0;
      this.targetPitch = 1.44;
      this.targetDist = 25.0;
      this.targetLook.set(1.0, 0.0, 0);
    } else if (preset === 'orbit') {
      this.targetPitch = 0.52;
      this.targetDist = 19.5;
      this.targetLook.set(1.8, 1.6, 0);
    }
  }

  private bindViewportInteractions(): void {
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('pointerdown', (e) => {
      this.draggingMode = e.button === 2 ? 'pan' : 'orbit';
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (this.draggingMode === 'none') return;
      const dx = e.clientX - this.dragLastX;
      const dy = e.clientY - this.dragLastY;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;

      if (this.draggingMode === 'orbit') {
        this.targetYaw -= dx * 0.007;
        this.targetPitch = Math.max(0.14, Math.min(1.48, this.targetPitch + dy * 0.006));
      } else {
        const panScale = this.targetDist * 0.0014;
        const rightX = Math.cos(this.camYaw);
        const rightZ = -Math.sin(this.camYaw);
        this.targetLook.x -= (rightX * dx + Math.sin(this.camYaw) * dy) * panScale;
        this.targetLook.z -= (rightZ * dx + Math.cos(this.camYaw) * dy) * panScale;
      }
    });
    window.addEventListener('pointerup', () => {
      this.draggingMode = 'none';
    });
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.targetDist = Math.max(9.5, Math.min(44, this.targetDist + e.deltaY * 0.015));
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        this.triggerCurrentPlayback();
      }
    });
  }

  private handleResize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
  }

  // ==================== UI WIRING ====================

  private buildUiBindings(): void {
    // Camera preset buttons
    document.querySelectorAll<HTMLButtonElement>('[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-cam]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.applyCameraPreset(btn.dataset.cam as CameraPresetId);
      });
    });

    // Category tabs
    document.querySelectorAll<HTMLButtonElement>('#category-tabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#category-tabs .tab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.activeTab = btn.dataset.tab as PreviewTabId;
        this.renderLeftPanel();
      });
    });

    // Legacy vs Redesign compare switch
    document.querySelectorAll<HTMLButtonElement>('#compare-switch .cmp-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#compare-switch .cmp-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.variant = btn.dataset.variant as 'legacy' | 'redesign';
        this.triggerCurrentPlayback();
      });
    });

    // Lv.1 / Lv.3 / Lv.5 tier switch
    document.querySelectorAll<HTMLButtonElement>('#tier-switch .cmp-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#tier-switch .cmp-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.activeTier = Number(btn.dataset.tier) as 1 | 3 | 5;
        this.triggerCurrentPlayback();
      });
    });

    // Bottom playback dock
    document.getElementById('btn-replay')?.addEventListener('click', () => this.triggerCurrentPlayback());
    document.getElementById('btn-cast-combo')?.addEventListener('click', () => this.triggerCurrentPlayback());

    const loopBtn = document.getElementById('btn-loop');
    loopBtn?.addEventListener('click', () => {
      this.autoLoop = !this.autoLoop;
      loopBtn.classList.toggle('active', this.autoLoop);
    });

    document.querySelectorAll<HTMLButtonElement>('.speed-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.speed-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.timeScale = Number(btn.dataset.speed);
      });
    });

    const dummyBtn = document.getElementById('btn-dummies');
    dummyBtn?.addEventListener('click', () => {
      this.dummiesVisible = !this.dummiesVisible;
      dummyBtn.classList.toggle('active', this.dummiesVisible);
    });

    const bloomBtn = document.getElementById('btn-bloom');
    bloomBtn?.addEventListener('click', () => {
      this.bloomEnabled = !this.bloomEnabled;
      bloomBtn.classList.toggle('active', this.bloomEnabled);
    });

    const inspectorBtn = document.getElementById('btn-toggle-inspector');
    const inspectorPanel = document.getElementById('inspector-panel');
    inspectorBtn?.addEventListener('click', () => {
      const collapsed = inspectorPanel?.classList.toggle('collapsed');
      inspectorBtn.classList.toggle('active', !collapsed);
    });

    this.buildComboLabChips();
    this.renderLeftPanel();
  }

  private buildComboLabChips(): void {
    const elWrap = document.getElementById('combo-elements')!;
    elWrap.innerHTML = '';
    COMBO_ELEMENTS.forEach((opt) => {
      const btn = document.createElement('button');
      btn.className = `combo-chip${opt.id === this.comboElement ? ' active' : ''}`;
      btn.style.setProperty('--chip-accent', opt.accent);
      btn.textContent = `${opt.icon} ${opt.label}`;
      btn.addEventListener('click', () => {
        this.comboElement = opt.id;
        elWrap.querySelectorAll('.combo-chip').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.updateComboInspector();
        this.triggerCurrentPlayback();
      });
      elWrap.appendChild(btn);
    });

    const trWrap = document.getElementById('combo-trajectories')!;
    trWrap.innerHTML = '';
    COMBO_TRAJECTORIES.forEach((opt) => {
      const btn = document.createElement('button');
      btn.className = `combo-chip${opt.id === this.comboTrajectory ? ' active' : ''}`;
      btn.style.setProperty('--chip-accent', opt.accent);
      btn.textContent = `${opt.icon} ${opt.label}`;
      btn.addEventListener('click', () => {
        this.comboTrajectory = opt.id;
        trWrap.querySelectorAll('.combo-chip').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.updateComboInspector();
        this.triggerCurrentPlayback();
      });
      trWrap.appendChild(btn);
    });

    const infWrap = document.getElementById('combo-infusions')!;
    infWrap.innerHTML = '';
    COMBO_INFUSIONS.forEach((opt) => {
      const btn = document.createElement('button');
      btn.className = `combo-chip${opt.id === this.comboInfusion ? ' active' : ''}`;
      btn.style.setProperty('--chip-accent', opt.accent);
      btn.textContent = `${opt.icon} ${opt.label}`;
      btn.addEventListener('click', () => {
        this.comboInfusion = opt.id;
        infWrap.querySelectorAll('.combo-chip').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.updateComboInspector();
        this.triggerCurrentPlayback();
      });
      infWrap.appendChild(btn);
    });

    const trigWrap = document.getElementById('combo-triggers')!;
    trigWrap.innerHTML = '';
    COMBO_TRIGGERS.forEach((opt) => {
      const btn = document.createElement('button');
      btn.className = `combo-chip${this.comboTriggers.has(opt.id) ? ' active' : ''}`;
      btn.style.setProperty('--chip-accent', opt.accent);
      btn.textContent = `${opt.icon} ${opt.label}`;
      btn.addEventListener('click', () => {
        if (this.comboTriggers.has(opt.id)) this.comboTriggers.delete(opt.id);
        else this.comboTriggers.add(opt.id);
        btn.classList.toggle('active', this.comboTriggers.has(opt.id));
        this.updateComboInspector();
        this.triggerCurrentPlayback();
      });
      trigWrap.appendChild(btn);
    });
  }

  private renderLeftPanel(): void {
    const listWrap = document.getElementById('preset-list-wrap')!;
    const comboWrap = document.getElementById('combo-lab-wrap')!;
    const compareSwitch = document.getElementById('compare-switch')!;
    const tierSwitch = document.getElementById('tier-switch')!;

    if (this.activeTab === 'combo') {
      listWrap.classList.add('hidden');
      comboWrap.classList.remove('hidden');
      compareSwitch.classList.add('hidden');
      tierSwitch.classList.add('hidden');
      this.updateComboInspector();
      this.triggerCurrentPlayback();
      return;
    }

    listWrap.classList.remove('hidden');
    comboWrap.classList.add('hidden');

    const items = VFX_CATALOG.filter((item) => item.tab === this.activeTab);
    const listEl = document.getElementById('preset-list')!;
    listEl.innerHTML = '';

    items.forEach((item) => {
      const card = document.createElement('button');
      card.className = `preset-card${item.id === this.activePreset.id ? ' active' : ''}`;
      const tagClass =
        item.status === 'redesign'
          ? 'tag-redesign'
          : item.status === 'new'
            ? 'tag-new'
            : item.status === 'fusion'
              ? 'tag-fusion'
              : 'tag-existing';
      card.innerHTML = `
        <div class="preset-top">
          <div class="preset-name"><span>${item.icon}</span><span>${item.name}</span></div>
          <span class="tag-pill ${tagClass}">${item.statusLabel}</span>
        </div>
        <div class="preset-desc">${item.subtitle}</div>
      `;
      card.addEventListener('click', () => this.selectPreset(item));
      listEl.appendChild(card);
    });

    if (!items.some((it) => it.id === this.activePreset.id) && items.length > 0) {
      this.selectPreset(items[0]);
    }
  }

  private selectPreset(item: VfxPresetItem): void {
    this.activePreset = item;
    this.variant = 'redesign';

    document.querySelectorAll('#compare-switch .cmp-btn').forEach((b) => {
      b.classList.toggle('active', (b as HTMLElement).dataset.variant === 'redesign');
    });

    const compareSwitch = document.getElementById('compare-switch')!;
    const tierSwitch = document.getElementById('tier-switch')!;
    compareSwitch.classList.toggle('hidden', !item.hasLegacyCompare);
    tierSwitch.classList.toggle('hidden', !item.hasTierSwitch);

    document.querySelectorAll('#preset-list .preset-card').forEach((card, idx) => {
      const filtered = VFX_CATALOG.filter((it) => it.tab === this.activeTab);
      card.classList.toggle('active', filtered[idx]?.id === item.id);
    });

    this.renderInspectorForPreset(item);
    this.triggerCurrentPlayback();
  }

  private renderInspectorForPreset(item: VfxPresetItem): void {
    const elMeta = ELEMENT_META[item.element];
    const badgesEl = document.getElementById('spec-badges')!;
    const tagClass =
      item.status === 'redesign'
        ? 'tag-redesign'
        : item.status === 'new'
          ? 'tag-new'
          : item.status === 'fusion'
            ? 'tag-fusion'
            : 'tag-existing';

    badgesEl.innerHTML = `
      <span class="tag-pill ${tagClass}">${item.statusLabel}</span>
      <span class="tag-pill tag-existing">${elMeta.icon} ${elMeta.label}系</span>
      ${item.hasLegacyCompare ? '<span class="tag-pill tag-new">支持新旧 3D 实时切换</span>' : ''}
    `;

    document.getElementById('spec-title')!.textContent = `${item.icon} ${item.name}`;
    document.getElementById('spec-subtitle')!.textContent = item.subtitle;

    const diffBox = document.getElementById('spec-redesign-box')!;
    if (item.oldPain || item.newUpgrade) {
      diffBox.classList.remove('hidden');
      const oldRow = diffBox.querySelector('.old') as HTMLElement;
      oldRow.classList.toggle('hidden', !item.oldPain);
      document.getElementById('spec-old-pain')!.textContent = item.oldPain ?? '';
      document.getElementById('spec-new-upgrade')!.textContent = item.newUpgrade ?? '';
    } else {
      diffBox.classList.add('hidden');
    }

    document.getElementById('spec-silhouette')!.textContent = item.silhouette;
    document.getElementById('spec-palette')!.textContent = item.palette;
    document.getElementById('spec-motion')!.textContent = item.motion;
    document.getElementById('spec-combo')!.textContent = item.comboFeature;
    document.getElementById('spec-dc-budget')!.textContent = item.dcBudget;
    document.getElementById('spec-blend')!.textContent = item.blending;
    document.getElementById('spec-anchor')!.textContent = item.anchor;
  }

  private updateComboInspector(): void {
    const el = COMBO_ELEMENTS.find((e) => e.id === this.comboElement)!;
    const tr = COMBO_TRAJECTORIES.find((t) => t.id === this.comboTrajectory)!;
    const inf = COMBO_INFUSIONS.find((f) => f.id === this.comboInfusion)!;
    const trigs = COMBO_TRIGGERS.filter((t) => this.comboTriggers.has(t.id));

    const summaryText = `【${el.icon}${el.label}】×【${tr.icon}${tr.label}】×【${inf.label}】${
      trigs.length ? ` + 触发词条：${trigs.map((t) => t.label).join(' / ')}` : '（未挂载因果词条）'
    }`;
    document.getElementById('combo-live-summary')!.textContent = summaryText;

    document.getElementById('spec-badges')!.innerHTML = `
      <span class="tag-pill tag-new">实时模块化组合</span>
      <span class="tag-pill tag-fusion">${el.icon} ${el.label} × ${tr.label}</span>
    `;
    document.getElementById('spec-title')!.textContent = '🧪 组合特征实验室';
    document.getElementById('spec-subtitle')!.textContent = summaryText;
    document.getElementById('spec-redesign-box')!.classList.add('hidden');
    document.getElementById('spec-silhouette')!.textContent = `${tr.visualNote}`;
    document.getElementById('spec-palette')!.textContent = `${el.visualNote}`;
    document.getElementById('spec-motion')!.textContent = trigs.length
      ? trigs.map((t) => `${t.icon}${t.label}：${t.visualNote}`).join('；')
      : '纯基础弹道演绎，可在左侧勾选多条因果词条叠加视觉特征。';
    document.getElementById('spec-combo')!.textContent = `${inf.icon} ${inf.label}：${inf.visualNote}`;
    document.getElementById('spec-dc-budget')!.textContent = '全走单 DC 池（Ribbon / Beam / Shockwave / Glow）';
    document.getElementById('spec-blend')!.textContent = '地面场域 Normal + 弹道/丝带/触发 Additive';
    document.getElementById('spec-anchor')!.textContent = 'knowledge/05_skill_vfx_and_combo_design.md';
  }
}

const canvas = document.getElementById('vfx-canvas') as HTMLCanvasElement | null;
if (canvas) {
  new VfxPreviewStudio(canvas);
}
