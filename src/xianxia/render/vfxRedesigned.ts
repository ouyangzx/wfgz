import * as THREE from 'three';
import {
  attachOptionalGlbOverride,
  createBronzeRelicPbrMaterial,
  createDragonCrystalPbrMaterial,
  createSwordPbrMaterial,
} from './assets';
import { DAOIST_NAMED_PALETTES, DUNHUANG_ELEMENT_PALETTE, evalVfxCadence } from './palette';
import {
  createBlackHoleAccretionShaderMaterial,
  createChakramDiscShaderMaterial,
  createFlameVortexShaderMaterial,
  createFresnelShieldShaderMaterial,
  createFrostGroundShaderMaterial,
  createGroundScorchGlyphShaderMaterial,
  createInkSmokeUnderlayShaderMaterial,
  createMagmaRockShaderMaterial,
  createPainterlyErosionRibbonMaterial,
  createSculptedMineralArtifactMaterial,
  createWaterCrystalShaderMaterial,
} from './shaders';
import {
  ContinuousIceDragonBody,
  createArmillaryRingsGeometry,
  createBronzeCauldronGeometry,
  createBronzeSealGeometry,
  createCrossedLightningBoltGeometry,
  createCrystalClusterRingGeometry,
  createDragonEyesGeometry,
  createDragonHeadGeometry,
  createDragonHornAndCrestGeometry,
  createDragonWhiskersGeometry,
  createHeroHanJianGeometry,
  createSculptedLotusCrownGeometry,
  createStarburstQuadMesh,
  createSwordRingMergedGeometry,
  createTwistedRibbonSpiralGeometry,
} from './vfxGeometry';
import {
  createFlyingSwordGeometry,
  getCachedBaguaTexture,
  getCachedFrostIceTexture,
  getCachedRuneCircleTexture,
  getCachedSwordSealTexture,
  hexToCss,
} from './vfx';

// ==================== SHARED UNIT PRIMITIVES ====================

let sharedPlane: THREE.PlaneGeometry | null = null;
let sharedCylOpen: THREE.CylinderGeometry | null = null;
let sharedOcta: THREE.OctahedronGeometry | null = null;

function unitPlane(): THREE.PlaneGeometry {
  if (!sharedPlane) {
    sharedPlane = new THREE.PlaneGeometry(1, 1);
    sharedPlane.userData.shared = true;
  }
  return sharedPlane;
}

function unitCylOpen(): THREE.CylinderGeometry {
  if (!sharedCylOpen) {
    sharedCylOpen = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true);
    sharedCylOpen.userData.shared = true;
  }
  return sharedCylOpen;
}

function unitOcta(): THREE.OctahedronGeometry {
  if (!sharedOcta) {
    sharedOcta = new THREE.OctahedronGeometry(1, 0);
    sharedOcta.userData.shared = true;
  }
  return sharedOcta;
}

// ==================== 1. ROUND-2 REBUILD: 太古炎炉 / 红莲业火阵 (vortex_furnace · 6 DC) ====================

export interface AncientFurnaceUserData {
  scorchMat: THREE.ShaderMaterial;
  inkUnderlayMat: THREE.ShaderMaterial;
  inkUnderlayMesh: THREE.Mesh;
  cauldronMesh: THREE.Mesh;
  cauldronMat: THREE.MeshStandardMaterial;
  lotusCrownMesh: THREE.Mesh;
  lotusMat: THREE.ShaderMaterial;
  emberRibbonsMesh: THREE.Mesh;
  emberRibbonsMat: THREE.ShaderMaterial;
  starburst: THREE.Mesh;
  lv5: boolean;
}

/**
 * ROUND-2 ANTI-PRIMITIVE 「太古炎炉 / 红莲业火阵」 (`vortex_furnace`, strictly 6 DrawCalls!):
 * Matches `concepts/vfx_refs/vortex_furnace_ref.jpg`:
 *  1. Dark obsidian scorch & Han seal ground (NormalBlending)
 *  2. Billowing pine-soot volcanic smoke underlay (NormalBlending)
 *  3. 1-DC Sculpted Shang-Zhou bronze tripod cauldron with glowing Yunlei fretwork
 *  4. 1-DC Merged blooming 8/16-petal painterly crimson lotus crown (dark ink rim -> cinnabar -> gold)
 *  5. 1-DC S-curved twisted molten-gold fire ribbons (zero Cylinder/Torus primitives!)
 *  6. 2-frame ignition & final collapse starburst flare
 */
export function buildAncientFurnaceMesh(
  radius = 5.4,
  lv5 = false,
  primaryHex = 0xd4341c,
  secondaryHex = 0xfff1a8
): THREE.Group {
  const group = new THREE.Group();
  const plane = unitPlane();
  const isDefaultFire = primaryHex === 0xd4341c;
  const fireTriad = isDefaultFire
    ? DAOIST_NAMED_PALETTES.honglian_furnace
    : {
        darkHex: 0x0a1116,
        mineralHex: primaryHex,
        hotHex: 0xfffaf0,
        accentHex: secondaryHex ?? primaryHex,
      };

  // DC 1: Ground obsidian scorch + carved nine-fold seal cracks (NormalBlending)
  const scorchMat = createGroundScorchGlyphShaderMaterial(fireTriad, {
    glyphQuad: [1, 0],
    glyphIntensity: lv5 ? 1.12 : 0.85,
    crackIntensity: 1.05,
    opacity: 0.94,
  });
  const scorchFloor = new THREE.Mesh(plane, scorchMat);
  scorchFloor.rotation.x = -Math.PI / 2;
  scorchFloor.position.y = 0.08;
  scorchFloor.scale.set(radius * 2.28, radius * 2.28, 1);
  scorchFloor.renderOrder = 10;
  group.add(scorchFloor);

  // DC 2: Swirling dark volcanic charcoal ink-smoke underlay (NormalBlending)
  const inkUnderlayMat = createInkSmokeUnderlayShaderMaterial(fireTriad.darkHex, fireTriad.mineralHex, 'radial');
  inkUnderlayMat.uniforms.uOpacity.value = 0.82;
  inkUnderlayMat.uniforms.uScrollSpeed.value = 0.72;
  const inkUnderlayMesh = new THREE.Mesh(plane, inkUnderlayMat);
  inkUnderlayMesh.rotation.x = -Math.PI / 2;
  inkUnderlayMesh.position.y = 0.24;
  inkUnderlayMesh.scale.set(radius * 2.18, radius * 2.18, 1);
  inkUnderlayMesh.renderOrder = 12;
  group.add(inkUnderlayMesh);

  // DC 3: 1-DC Sculpted Shang-Zhou Octagonal Bronze Cauldron with real PBR Taotie/Yunlei Normal Map + HDR IBL!
  const cauldronMat = createBronzeRelicPbrMaterial({
    tintHex: 0xd9c2a3,
    emissiveHex: isDefaultFire ? 0xff6e26 : primaryHex,
    emissiveIntensity: lv5 ? 1.7 : 1.25,
  });
  const cauldronMesh = new THREE.Mesh(createBronzeCauldronGeometry(radius * 0.34), cauldronMat);
  cauldronMesh.renderOrder = 14;
  group.add(cauldronMesh);
  attachOptionalGlbOverride('furnace_bronze', group, cauldronMesh, { scale: radius * 0.34 });

  // DC 4: 1-DC Merged 8 (or 16 at Lv.5) Sculpted Painterly Crimson Lotus Petals (NormalBlending dark-rimmed!)
  const lotusMat = createPainterlyErosionRibbonMaterial(fireTriad, {
    additive: false,
    scrollSpeed: 1.15,
    opacity: 0.96,
    noiseScale: 1.45,
    coreBoost: 1.38,
  });
  const lotusCrownMesh = new THREE.Mesh(
    createSculptedLotusCrownGeometry(radius * 0.84, 8, lv5),
    lotusMat
  );
  lotusCrownMesh.renderOrder = 16;
  group.add(lotusCrownMesh);

  // DC 5: 1-DC S-Curved Twisted Molten-Gold Fire Ribbons swirling up from the cauldron heart
  const emberRibbonsMat = createPainterlyErosionRibbonMaterial(fireTriad, {
    additive: true,
    scrollSpeed: 2.1,
    opacity: 0.74,
    noiseScale: 1.85,
    coreBoost: 1.35,
  });
  const emberRibbonsMesh = new THREE.Mesh(
    createTwistedRibbonSpiralGeometry({
      stripCount: lv5 ? 5 : 4,
      segments: 26,
      bottomRadius: radius * 0.22,
      topRadius: radius * 0.78,
      height: lv5 ? 5.6 : 4.6,
      turns: 1.4,
      ribbonWidth: 0.92,
      sWaveAmp: 0.34,
      seed: 1091,
    }),
    emberRibbonsMat
  );
  emberRibbonsMesh.renderOrder = 19;
  group.add(emberRibbonsMesh);

  // DC 6: 2-frame Razor Starburst Ignition / Implosion Flare
  const starburst = createStarburstQuadMesh(fireTriad.hotHex, radius * 1.05);
  starburst.position.y = 2.05;
  group.add(starburst);

  group.renderOrder = 16;
  group.userData.vfx = {
    scorchMat,
    inkUnderlayMat,
    inkUnderlayMesh,
    cauldronMesh,
    cauldronMat,
    lotusCrownMesh,
    lotusMat,
    emberRibbonsMesh,
    emberRibbonsMat,
    starburst,
    lv5,
  } satisfies AncientFurnaceUserData;

  return group;
}

export function updateAncientFurnaceMesh(
  group: THREE.Group,
  life: number,
  maxLife: number,
  dt: number
): void {
  const data = group.userData.vfx as AncientFurnaceUserData | undefined;
  if (!data) return;

  const cad = evalVfxCadence(life, maxLife, 0.14, 0.16, 0.24);
  const remain = Math.max(0, maxLife - life);
  const collapse = remain < 0.72 ? 1 - remain / 0.72 : 0;

  group.scale.setScalar(cad.scale);

  data.scorchMat.uniforms.uTime.value = life;
  data.scorchMat.uniforms.uDissolve.value = cad.dissolve * 0.85;
  data.inkUnderlayMat.uniforms.uTime.value = life;
  data.inkUnderlayMat.uniforms.uDissolve.value = cad.dissolve;

  data.cauldronMat.emissiveIntensity = (data.lv5 ? 1.65 : 1.2) + cad.starburst * 1.4 + collapse * 1.85;
  data.cauldronMesh.scale.setScalar(Math.max(0.05, 1.0 - cad.dissolve * 0.85));

  data.lotusMat.uniforms.uTime.value = life;
  data.lotusMat.uniforms.uDissolve.value = cad.dissolve;
  data.emberRibbonsMat.uniforms.uTime.value = life;
  data.emberRibbonsMat.uniforms.uDissolve.value = cad.dissolve;

  data.inkUnderlayMesh.rotation.z -= dt * (1.2 + collapse * 2.8);
  data.lotusCrownMesh.rotation.y += dt * (0.55 + collapse * 2.8);
  data.emberRibbonsMesh.rotation.y -= dt * (1.85 + collapse * 4.2);

  // Organic breathing lotus petals -> sharp inward snap implosion before collapse
  const petalSpread = 1.0 + cad.breath * 0.055 - collapse * 0.34;
  data.lotusCrownMesh.scale.set(petalSpread, 1.0 + collapse * 0.42, petalSpread);
  data.emberRibbonsMesh.scale.set(1.0 - collapse * 0.35, 1.0 + collapse * 0.3, 1.0 - collapse * 0.35);

  // 2-frame starburst on ignition punch AND final Lv.5 collapse peak!
  const burstAmp = Math.max(cad.starburst, collapse > 0.78 ? Math.sin(((collapse - 0.78) / 0.22) * Math.PI) : 0);
  data.starburst.visible = burstAmp > 0.03;
  if (data.starburst.visible) {
    data.starburst.scale.setScalar(0.55 + burstAmp * 1.15);
    data.starburst.rotation.y += dt * 4.2;
    (data.starburst.material as THREE.MeshBasicMaterial).opacity = burstAmp * 0.96;
  }
}

// ==================== 2. REDESIGNED: 虚空黑洞 V2 / 星炎超新星 (black_hole) ====================

export interface BlackHoleV2UserData {
  accretionMat: THREE.ShaderMaterial;
  fresnelShellMat: THREE.ShaderMaterial;
  accretionMesh: THREE.Mesh;
  lensingArch: THREE.Mesh;
  groundRune: THREE.Mesh;
  coronaRing: THREE.Mesh;
  empowerCurrent: number;
}

/**
 * REDESIGNED 「虚空黑洞 V2 / 星炎超新星」 (`black_hole`):
 * Upgraded with custom Relativistic Logarithmic-Spiral Accretion Disk shader,
 * Fresnel Event-Horizon Shell, Einstein Gravitational Lensing Arch, and smooth
 * Void -> Solar Supernova (`empowered`) shader morphing!
 */
export function buildBlackHoleV2Mesh(
  radius = 5.8,
  primaryHex = 0x818cf8,
  secondaryHex = 0xc084fc
): THREE.Group {
  const group = new THREE.Group();
  const coreY = 2.15;

  // 1. Pitch-black Event Horizon singularity orb (high contrast dark center!)
  const singularity = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.42, 3),
    new THREE.MeshBasicMaterial({ color: 0x010005 })
  );
  singularity.position.y = coreY;
  singularity.renderOrder = 22;
  group.add(singularity);

  // 2. Custom Hex-Fresnel Event Horizon Photon Shell (subtle rim without washing out core!)
  const fresnelShellMat = createFresnelShieldShaderMaterial(secondaryHex);
  fresnelShellMat.uniforms.uOpacity.value = 0.56;
  const fresnelShell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6, 2), fresnelShellMat);
  fresnelShell.position.y = coreY;
  group.add(fresnelShell);

  // 3. Relativistic Logarithmic-Spiral Accretion Disk (Custom GLSL Shader!)
  const accretionMat = createBlackHoleAccretionShaderMaterial(primaryHex, secondaryHex);
  const accretionMesh = new THREE.Mesh(unitPlane(), accretionMat);
  accretionMesh.position.y = coreY;
  accretionMesh.rotation.set(-Math.PI / 2 + 0.32, 0.14, 0);
  accretionMesh.scale.set(radius * 2.15, radius * 2.15, 1);
  group.add(accretionMesh);

  // 4. Vertical Einstein Gravitational Lensing Arch (warped upper/lower light halo)
  const lensingArch = new THREE.Mesh(
    new THREE.TorusGeometry(1.88, 0.14, 8, 36),
    new THREE.MeshBasicMaterial({
      color: 0xe9d5ff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  lensingArch.position.y = coreY;
  lensingArch.rotation.set(0.18, 0.45, 0);
  group.add(lensingArch);

  // 5. Outer Solar/Void Corona Flare Ring (amplifies dramatically when Empowered by Fire!)
  const coronaRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.62, 0.12, 6, 36),
    new THREE.MeshBasicMaterial({
      color: secondaryHex,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  coronaRing.position.y = coreY;
  coronaRing.rotation.set(Math.PI / 2 - 0.36, -0.22, 0);
  group.add(coronaRing);

  // 6. Ground gravitational pull Daoist rune decal
  const groundRune = new THREE.Mesh(
    unitPlane(),
    new THREE.MeshBasicMaterial({
      map: getCachedRuneCircleTexture('#818cf8'),
      color: 0xffffff,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  groundRune.rotation.x = -Math.PI / 2;
  groundRune.position.y = 0.08;
  groundRune.scale.set(radius * 2.1, radius * 2.1, 1);
  group.add(groundRune);

  group.renderOrder = 16;
  group.userData.vfx = {
    accretionMat,
    fresnelShellMat,
    accretionMesh,
    lensingArch,
    groundRune,
    coronaRing,
    empowerCurrent: 0,
  } satisfies BlackHoleV2UserData;

  return group;
}

const _bhEmpowerShellCol = new THREE.Color(0xff6b26);
const _bhEmpowerArchCol = new THREE.Color(0xfde047);
const _bhEmpowerCoronaCol = new THREE.Color(0xff5a26);

export function updateBlackHoleV2Mesh(
  group: THREE.Group,
  life: number,
  dt: number,
  empowered = false
): void {
  const data = group.userData.vfx as BlackHoleV2UserData | undefined;
  if (!data) return;

  const targetEmp = empowered ? 1 : 0;
  data.empowerCurrent += (targetEmp - data.empowerCurrent) * Math.min(1, dt * 4.5);

  data.accretionMat.uniforms.uTime.value = life;
  data.accretionMat.uniforms.uEmpower.value = data.empowerCurrent;
  data.fresnelShellMat.uniforms.uTime.value = life;
  data.fresnelShellMat.uniforms.uCrack.value = data.empowerCurrent * 0.8;

  const shellCol = data.fresnelShellMat.uniforms.uColor.value as THREE.Color;
  shellCol.setHex(0xc084fc).lerp(_bhEmpowerShellCol, data.empowerCurrent);

  const archMat = data.lensingArch.material as THREE.MeshBasicMaterial;
  archMat.color.setHex(0xe9d5ff).lerp(_bhEmpowerArchCol, data.empowerCurrent);
  const coronaMat = data.coronaRing.material as THREE.MeshBasicMaterial;
  coronaMat.color.setHex(0xc084fc).lerp(_bhEmpowerCoronaCol, data.empowerCurrent);
  coronaMat.opacity = 0.42 + data.empowerCurrent * 0.42;

  data.lensingArch.rotation.y += dt * (1.2 + data.empowerCurrent * 1.8);
  data.coronaRing.rotation.z -= dt * (3.2 + data.empowerCurrent * 3.5);
  data.groundRune.rotation.z -= dt * (2.2 + data.empowerCurrent * 2.4);

  const targetScale = 1.0 + data.empowerCurrent * 0.28 + Math.sin(life * 8) * 0.03;
  group.scale.setScalar(targetScale);
}

// ==================== 3. ROUND-2 REBUILD: 九霄天雷柱 / 太虚紫霄劫 (thunder_pillar · 6 DC) ====================

export interface ThunderPillarV2UserData {
  scorchMat: THREE.ShaderMaterial;
  cloudVortex: THREE.Mesh;
  cloudMat: THREE.ShaderMaterial;
  shroudMesh: THREE.Mesh;
  shroudMat: THREE.ShaderMaterial;
  boltMesh: THREE.Mesh;
  boltMat: THREE.ShaderMaterial;
  sealBand: THREE.Mesh;
  sealBandMat: THREE.ShaderMaterial;
  starburst: THREE.Mesh;
}

/**
 * ROUND-2 ANTI-PRIMITIVE 「九霄天雷柱 / 太虚紫霄劫」 (`thunder_pillar`, strictly 6 DrawCalls!):
 * Matches `concepts/vfx_refs/thunder_pillar_ref.jpg`:
 *  1. Dark obsidian ground scorch + Maoshan thunder talisman fracture stamp (NormalBlending)
 *  2. Overhead dark storm-ink tribulation cloud vortex (NormalBlending)
 *  3. Dark violet-ink twisted vortex ribbons wrapping the strike (NormalBlending)
 *  4. 1-DC Jagged 3-plane crossed lightning core + 5 ground-grabbing forked roots (zero laser tube!)
 *  5. 1-DC Sculpted bronze Daoist sealing band crashing down (zero neon Torus rings!)
 *  6. 2-frame blazing 8-point starburst strike impact
 */
export function buildThunderPillarV2Mesh(
  radius = 3.2,
  primaryHex = 0x7c3aed,
  coreHex = 0xf6efff
): THREE.Group {
  const group = new THREE.Group();
  const plane = unitPlane();
  const isGoldTribulation = primaryHex === 0xfde047;
  const triad = isGoldTribulation
    ? { darkHex: 0x140d05, mineralHex: 0xe6a23c, hotHex: 0xfffce8, accentHex: 0xfde047 }
    : { ...DAOIST_NAMED_PALETTES.zixiao_thunder, mineralHex: primaryHex, hotHex: coreHex };
  const height = 14.5;

  // DC 1: Ground obsidian scorch + carved Maoshan thunder talisman cracks (NormalBlending)
  const scorchMat = createGroundScorchGlyphShaderMaterial(triad, {
    glyphQuad: [0, 0],
    glyphIntensity: 1.05,
    crackIntensity: 1.15,
    opacity: 0.94,
  });
  const groundScorch = new THREE.Mesh(plane, scorchMat);
  groundScorch.rotation.x = -Math.PI / 2;
  groundScorch.position.y = 0.09;
  groundScorch.scale.set(radius * 2.45, radius * 2.45, 1);
  groundScorch.renderOrder = 10;
  group.add(groundScorch);

  // DC 2: Overhead dark ink tribulation storm cloud vortex (NormalBlending)
  const cloudMat = createInkSmokeUnderlayShaderMaterial(triad.darkHex, triad.mineralHex, 'radial');
  cloudMat.uniforms.uOpacity.value = 0.88;
  cloudMat.uniforms.uScrollSpeed.value = 1.15;
  const cloudVortex = new THREE.Mesh(plane, cloudMat);
  cloudVortex.rotation.x = -Math.PI / 2;
  cloudVortex.position.y = height - 2.6;
  cloudVortex.scale.set(radius * 2.85, radius * 2.85, 1);
  cloudVortex.renderOrder = 15;
  group.add(cloudVortex);

  // DC 3: Dark violet-ink twisted vortex ribbons shrouding the bolt for high contrast
  const shroudMat = createPainterlyErosionRibbonMaterial(triad, {
    additive: false,
    scrollSpeed: 2.8,
    opacity: 0.86,
    noiseScale: 1.9,
    coreBoost: 1.15,
  });
  const shroudMesh = new THREE.Mesh(
    createTwistedRibbonSpiralGeometry({
      stripCount: 3,
      segments: 24,
      bottomRadius: radius * 0.52,
      topRadius: radius * 0.92,
      height: height - 2.2,
      turns: 1.65,
      ribbonWidth: 0.95,
      sWaveAmp: 0.42,
      seed: 3371,
    }),
    shroudMat
  );
  shroudMesh.renderOrder = 16;
  group.add(shroudMesh);

  // DC 4: 1-DC Jagged 3-Plane Crossed Lightning Shaft + 5 Ground-Grabbing Forked Roots
  const boltMat = createPainterlyErosionRibbonMaterial(triad, {
    additive: true,
    scrollSpeed: 4.5,
    opacity: 0.98,
    noiseScale: 2.2,
    coreBoost: 1.5,
  });
  const boltMesh = new THREE.Mesh(
    createCrossedLightningBoltGeometry({
      height: height - 1.5,
      segments: 14,
      width: radius * 0.42,
      jitter: radius * 0.28,
      forkCount: 5,
      groundSpread: radius * 1.05,
      seed: 7789,
    }),
    boltMat
  );
  boltMesh.renderOrder = 20;
  group.add(boltMesh);

  // DC 5: 1-DC Sculpted Flat Bronze Daoist Sealing Band crashing downward (zero Torus!)
  const sealBandMat = createSculptedMineralArtifactMaterial(DAOIST_NAMED_PALETTES.bronze_seal, {
    ornamentMode: 0,
    grooveGlow: 1.45,
    uvRepeatX: 3.0,
    opacity: 0.94,
  });
  const sealBand = new THREE.Mesh(createArmillaryRingsGeometry(radius * 0.56), sealBandMat);
  sealBand.scale.set(1.0, 0.36, 1.0);
  sealBand.position.y = 4.2;
  sealBand.renderOrder = 18;
  group.add(sealBand);

  // DC 6: Razor 2-frame impact starburst at ground strike center
  const starburst = createStarburstQuadMesh(triad.hotHex, radius * 1.75);
  starburst.position.y = 0.85;
  group.add(starburst);

  group.renderOrder = 17;
  group.userData.vfx = {
    scorchMat,
    cloudVortex,
    cloudMat,
    shroudMesh,
    shroudMat,
    boltMesh,
    boltMat,
    sealBand,
    sealBandMat,
    starburst,
  } satisfies ThunderPillarV2UserData;

  return group;
}

export function updateThunderPillarV2Mesh(
  group: THREE.Group,
  life: number,
  maxLife: number,
  dt: number
): void {
  const data = group.userData.vfx as ThunderPillarV2UserData | undefined;
  if (!data) return;

  const cad = evalVfxCadence(life, maxLife, 0.06, 0.14, 0.32);
  const flicker = 0.78 + 0.22 * Math.sin(life * 54);

  data.scorchMat.uniforms.uTime.value = life;
  data.scorchMat.uniforms.uDissolve.value = cad.dissolve * 0.78;
  data.cloudMat.uniforms.uTime.value = life;
  data.cloudMat.uniforms.uDissolve.value = cad.dissolve;
  data.shroudMat.uniforms.uTime.value = life;
  data.shroudMat.uniforms.uDissolve.value = cad.dissolve;
  data.boltMat.uniforms.uTime.value = life;
  data.boltMat.uniforms.uDissolve.value = cad.dissolve;
  data.boltMat.uniforms.uOpacity.value = 0.98 * cad.opacity * flicker;

  // High-frequency lightning bolt jitter snap (true jagged arc energy, not smooth linear rotation)
  const snapStep = Math.floor(life * 22);
  data.boltMesh.rotation.y = (snapStep * 1.73) % (Math.PI * 2);
  const boltScaleXZ = (0.85 + cad.starburst * 0.45) * (1.0 - cad.dissolve * 0.4);
  data.boltMesh.scale.set(boltScaleXZ, Math.min(1, life / 0.06), boltScaleXZ);

  data.cloudVortex.rotation.z += dt * 3.8;
  data.shroudMesh.rotation.y -= dt * 4.2;

  // Bronze sealing band slams downward rapidly onto the strike point
  const ringProg = Math.min(1, life / Math.max(0.25, maxLife * 0.42));
  const ringEase = 1 - Math.pow(1 - ringProg, 3);
  data.sealBand.position.y = THREE.MathUtils.lerp(9.5, 0.72, ringEase);
  data.sealBand.rotation.y += dt * 5.2;
  data.sealBand.scale.set(0.8 + ringEase * 0.42, 0.36, 0.8 + ringEase * 0.42);
  data.sealBandMat.uniforms.uTime.value = life;
  data.sealBandMat.uniforms.uDissolve.value = cad.dissolve;
  data.sealBandMat.uniforms.uPulse.value = cad.starburst * 1.4;

  // Blazing 2-frame strike starburst
  const burstAmp = Math.max(cad.starburst, life < 0.16 ? (1 - life / 0.16) : 0);
  data.starburst.visible = burstAmp > 0.03;
  if (data.starburst.visible) {
    data.starburst.scale.setScalar(0.6 + burstAmp * 1.15);
    data.starburst.rotation.y += dt * 6.0;
    (data.starburst.material as THREE.MeshBasicMaterial).opacity = burstAmp * 0.98;
  }
}

// ==================== 4. REDESIGNED: 五指镇压 / 天降陨星 V2 (meteor_slam) ====================

export interface MeteorSlamV2UserData {
  meteorBody: THREE.Group;
  magmaMat: THREE.ShaderMaterial;
  flameWakeMat: THREE.ShaderMaterial;
  sealRingA: THREE.Mesh;
  sealRingB: THREE.Mesh;
  warningRune: THREE.Mesh;
  warningPulse: THREE.Mesh;
  skyBeam: THREE.Mesh;
}

/**
 * REDESIGNED 「五指镇压 / 天降陨星 V2」 (`meteor_slam`):
 * Replaces the bare dodecahedron with a custom GLSL molten-fissure obsidian boulder
 * bound by twin golden Daoist suppression rings, atmospheric Mach shock-cone, and FBM plasma wake!
 */
export function buildMeteorSlamV2Mesh(
  radius = 5.0,
  primaryHex = 0xd99b43,
  secondaryHex = 0xff5a26
): THREE.Group {
  const group = new THREE.Group();
  const plane = unitPlane();

  // 1. Ground Bagua target lock-on seal + filling countdown disc
  const warningRune = new THREE.Mesh(
    plane,
    new THREE.MeshBasicMaterial({
      map: getCachedBaguaTexture(hexToCss(primaryHex)),
      color: primaryHex,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  warningRune.rotation.x = -Math.PI / 2;
  warningRune.position.y = 0.09;
  warningRune.scale.set(radius * 2.08, radius * 2.08, 1);
  group.add(warningRune);

  const warningPulse = new THREE.Mesh(
    new THREE.CircleGeometry(1, 28),
    new THREE.MeshBasicMaterial({
      color: secondaryHex,
      transparent: true,
      opacity: 0.24,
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

  // 2. Tightening golden sky guide beam
  const skyBeam = new THREE.Mesh(
    unitCylOpen(),
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  skyBeam.position.y = 11.0;
  skyBeam.scale.set(radius * 0.36, 22, radius * 0.36);
  group.add(skyBeam);

  // 3. Sculpted Cracked Magma Boulder + Twin Daoist Seal Rings + Mach Shock Cone
  const meteorBody = new THREE.Group();
  const rockGeo = new THREE.IcosahedronGeometry(1.75, 2);
  // Subtle organic craggy displacement for silhouette interest
  const pos = rockGeo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const crag = 0.88 + 0.22 * Math.sin(vx * 3.1 + vy * 2.4) * Math.cos(vz * 2.9);
    pos.setXYZ(i, vx * crag, vy * crag, vz * crag);
  }
  rockGeo.computeVertexNormals();

  const magmaMat = createMagmaRockShaderMaterial(0x281712, secondaryHex);
  const rock = new THREE.Mesh(rockGeo, magmaMat);
  meteorBody.add(rock);

  // Twin golden Daoist Suppression Talisman Rings orbiting the meteorite
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sealRingA = new THREE.Mesh(new THREE.TorusGeometry(2.28, 0.08, 6, 32), ringMat);
  sealRingA.rotation.set(0.6, 0.3, 0);
  meteorBody.add(sealRingA);

  const sealRingB = new THREE.Mesh(new THREE.TorusGeometry(2.58, 0.06, 6, 32), ringMat);
  sealRingB.rotation.set(-0.7, 0.5, 0.4);
  meteorBody.add(sealRingB);

  // Translucent atmospheric re-entry Mach Shock-Cone wrapping the nose
  const machCone = new THREE.Mesh(
    new THREE.ConeGeometry(2.35, 3.6, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  machCone.rotation.z = Math.PI + 0.26;
  machCone.position.set(0.25, -0.55, 0);
  meteorBody.add(machCone);

  // Animated FBM Flame Wake trailing behind the plunging boulder
  const flameWakeMat = createFlameVortexShaderMaterial(secondaryHex, 0xfde047);
  flameWakeMat.uniforms.uOpacity.value = 0.88;
  const flameWake = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 2.0, 6.8, 14, 6, true),
    flameWakeMat
  );
  flameWake.position.set(-0.95, 3.55, 0);
  flameWake.rotation.z = 0.26;
  meteorBody.add(flameWake);

  meteorBody.position.set(-5.2, 20.0, 0);
  group.add(meteorBody);

  group.renderOrder = 17;
  group.userData.vfx = {
    meteorBody,
    magmaMat,
    flameWakeMat,
    sealRingA,
    sealRingB,
    warningRune,
    warningPulse,
    skyBeam,
  } satisfies MeteorSlamV2UserData;

  return group;
}

export function updateMeteorSlamV2Mesh(
  group: THREE.Group,
  radius: number,
  prog: number,
  elapsed: number,
  dt: number
): { worldOffsetX: number; worldOffsetY: number } {
  const data = group.userData.vfx as MeteorSlamV2UserData | undefined;
  const ease = prog * prog * (0.4 + 0.6 * prog);
  const offX = -(1 - ease) * 5.2;
  const offY = 1.0 + (1 - ease) * 19.0;

  if (data) {
    data.meteorBody.position.set(offX, offY, 0);
    data.magmaMat.uniforms.uTime.value = elapsed;
    data.flameWakeMat.uniforms.uTime.value = elapsed * 1.4;
    data.meteorBody.children[0].rotation.x += dt * 4.5;
    data.meteorBody.children[0].rotation.y += dt * 3.8;
    data.sealRingA.rotation.z += dt * 7.5;
    data.sealRingB.rotation.x -= dt * 6.2;
    data.warningRune.rotation.z += dt * (2.6 + prog * 6.0);
    data.warningPulse.scale.setScalar(Math.max(0.08, prog * radius));
    const beamR = radius * (0.44 - prog * 0.3);
    data.skyBeam.scale.set(beamR, 22, beamR);
    (data.skyBeam.material as THREE.MeshBasicMaterial).opacity = 0.2 + prog * 0.45;
  }

  return { worldOffsetX: offX, worldOffsetY: offY };
}

// ==================== 5. REDESIGNED: 旋风剑轮 / 风火轮 / 霜轮 (sword_tempest) ====================

export interface ChakramWheelUserData {
  bladesGroup: THREE.Group;
  discShader: THREE.ShaderMaterial;
  hubCore: THREE.Mesh;
  bladeMats: THREE.MeshBasicMaterial[];
}

/**
 * REDESIGNED 「旋风剑轮 / 天罗剑狱」 (`sword_tempest` boomerang projectile):
 * Replaces generic straight flying swords with a high-RPM 3-blade sculpted Xianxia
 * Sword-Chakram surrounded by a custom GLSL wind-blade motion-blur disc!
 * Dynamically transforms colors for Fire-Infusion (烈焰风火轮) & Frost-Infusion (玄冰霜轮).
 */
export function buildChakramWheelMesh(
  primaryHex = 0x38bdf8,
  secondaryHex = 0xfde047,
  scale = 1.0
): THREE.Group {
  const group = new THREE.Group();
  const swordGeo = createFlyingSwordGeometry();

  // 1. Custom GLSL Radial Wind-Blade Motion-Blur Disc
  const discShader = createChakramDiscShaderMaterial(primaryHex, secondaryHex);
  const blurDisc = new THREE.Mesh(unitPlane(), discShader);
  blurDisc.rotation.x = -Math.PI / 2;
  blurDisc.scale.set(3.4 * scale, 3.4 * scale, 1);
  group.add(blurDisc);

  // 2. Three sculpted flying swords mounted tangentially at 120 deg intervals
  const bladesGroup = new THREE.Group();
  const bladeMats: THREE.MeshBasicMaterial[] = [];
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    const mat = new THREE.MeshBasicMaterial({
      color: i === 0 ? secondaryHex : primaryHex,
      vertexColors: true,
    });
    bladeMats.push(mat);
    const blade = new THREE.Mesh(swordGeo, mat);
    blade.scale.setScalar(0.88 * scale);
    blade.position.set(Math.cos(ang) * 0.72 * scale, 0.04, Math.sin(ang) * 0.72 * scale);
    blade.rotation.y = -ang + Math.PI * 0.42;
    bladesGroup.add(blade);
  }
  group.add(bladesGroup);

  // 3. Incandescent central Taiji hub orb
  const hubCore = new THREE.Mesh(
    unitOcta(),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  hubCore.scale.set(0.34 * scale, 0.16 * scale, 0.34 * scale);
  group.add(hubCore);

  group.renderOrder = 17;
  group.userData.vfx = {
    bladesGroup,
    discShader,
    hubCore,
    bladeMats,
  } satisfies ChakramWheelUserData;

  return group;
}

export function setChakramInfusion(
  group: THREE.Group,
  primaryHex: number,
  secondaryHex: number
): void {
  const data = group.userData.vfx as ChakramWheelUserData | undefined;
  if (!data) return;
  (data.discShader.uniforms.uPrimary.value as THREE.Color).setHex(primaryHex);
  (data.discShader.uniforms.uSecondary.value as THREE.Color).setHex(secondaryHex);
  data.bladeMats.forEach((m, i) => m.color.setHex(i === 0 ? secondaryHex : primaryHex));
}

export function updateChakramWheelMesh(group: THREE.Group, life: number, dt: number): void {
  const data = group.userData.vfx as ChakramWheelUserData | undefined;
  if (!data) return;
  data.discShader.uniforms.uTime.value = life;
  data.bladesGroup.rotation.y += dt * 19.0;
  data.hubCore.rotation.y -= dt * 8.0;
}

// ==================== 6. REDESIGNED: 玄冰陨笋 / 绝对零度 (ice_meteor) ====================

export interface IceCometLanceUserData {
  crystalShader: THREE.ShaderMaterial;
  machRings: THREE.Mesh[];
  tailGroup: THREE.Group;
}

/**
 * REDESIGNED 「玄冰陨笋 · 破盾冰枪」 (`ice_meteor` Branch B):
 * Distinct aerodynamic glacial comet spear replacing the duplicate Ice Dragon mesh,
 * with razor diamond lance nose, swept ice fins, and trailing Mach pressure rings!
 */
export function buildIceCometLanceMesh(
  primaryHex = 0xa5f3fc,
  secondaryHex = 0x0284c7
): THREE.Group {
  const group = new THREE.Group();
  const crystalShader = createWaterCrystalShaderMaterial(primaryHex, secondaryHex);
  crystalShader.uniforms.uOpacity.value = 0.94;

  // 1. Razor forward crystal lance spire pointing along +X
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.68, 4.4, 6), crystalShader);
  nose.rotation.z = -Math.PI / 2;
  nose.position.x = 1.4;
  group.add(nose);

  const coreShaft = new THREE.Mesh(new THREE.ConeGeometry(0.42, 3.2, 6), crystalShader);
  coreShaft.rotation.z = Math.PI / 2;
  coreShaft.position.x = -1.8;
  group.add(coreShaft);

  // 2. Swept diamond frost-fins
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.4, 4), crystalShader);
    fin.position.set(-0.6, 0.08, side * 0.85);
    fin.rotation.x = side * 1.15;
    fin.rotation.z = 0.72;
    group.add(fin);
  }

  // 3. Trailing supersonic frost Mach rings
  const machRings: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const r = new THREE.Mesh(
      new THREE.TorusGeometry(0.95 + i * 0.34, 0.055, 6, 20),
      new THREE.MeshBasicMaterial({
        color: i === 0 ? 0xffffff : primaryHex,
        transparent: true,
        opacity: 0.78 - i * 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    r.rotation.y = Math.PI / 2;
    r.position.x = 0.45 - i * 1.15;
    group.add(r);
    machRings.push(r);
  }

  // 4. Orbiting frost crystal shards behind tail
  const tailGroup = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2;
    const shard = new THREE.Mesh(unitOcta(), crystalShader);
    shard.scale.set(0.45, 0.18, 0.18);
    shard.position.set(-2.4 - (i % 2) * 0.6, Math.sin(ang) * 0.55, Math.cos(ang) * 0.55);
    tailGroup.add(shard);
  }
  group.add(tailGroup);

  group.renderOrder = 17;
  group.userData.vfx = {
    crystalShader,
    machRings,
    tailGroup,
  } satisfies IceCometLanceUserData;

  return group;
}

export function updateIceCometLanceMesh(group: THREE.Group, life: number, dt: number): void {
  const data = group.userData.vfx as IceCometLanceUserData | undefined;
  if (!data) return;
  data.crystalShader.uniforms.uTime.value = life;
  data.tailGroup.rotation.x += dt * 7.5;
  data.machRings.forEach((r, idx) => {
    const pulse = 1 + Math.sin(life * 16 - idx * 1.2) * 0.12;
    r.scale.setScalar(pulse);
    r.rotation.x += dt * (idx % 2 === 0 ? 4 : -4);
  });
}

export interface AbsoluteZeroDomeUserData {
  domeMat: THREE.ShaderMaterial;
  frostMat: THREE.ShaderMaterial;
  domeMesh: THREE.Mesh;
  shatterRing: THREE.Mesh;
}

/**
 * Lv.5 Branch B Capstone 「绝对零度」 Hex-Fresnel Glacial Shatter Dome:
 * Snaps out an icy crystalline hemisphere that cracks and bursts into razor frost shards!
 */
export function buildAbsoluteZeroDomeMesh(radius = 5.0): THREE.Group {
  const group = new THREE.Group();

  const frostMat = createFrostGroundShaderMaterial(getCachedFrostIceTexture());
  const floor = new THREE.Mesh(unitPlane(), frostMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.08;
  floor.scale.set(radius * 2.2, radius * 2.2, 1);
  group.add(floor);

  const domeMat = createFresnelShieldShaderMaterial(0x7ef9ff);
  domeMat.uniforms.uOpacity.value = 0.9;
  const domeMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(radius * 0.86, 2),
    domeMat
  );
  domeMesh.scale.set(1.0, 0.56, 1.0);
  domeMesh.position.y = 0.15;
  group.add(domeMesh);

  const shatterRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.88, 0.12, 6, 32),
    new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  shatterRing.rotation.x = Math.PI / 2;
  shatterRing.position.y = 0.25;
  group.add(shatterRing);

  group.renderOrder = 16;
  group.userData.vfx = {
    domeMat,
    frostMat,
    domeMesh,
    shatterRing,
  } satisfies AbsoluteZeroDomeUserData;

  return group;
}

export function updateAbsoluteZeroDomeMesh(
  group: THREE.Group,
  life: number,
  maxLife: number
): void {
  const data = group.userData.vfx as AbsoluteZeroDomeUserData | undefined;
  if (!data) return;
  const prog = Math.min(1, life / Math.max(0.1, maxLife));
  const expand = Math.min(1, prog / 0.22);
  const crack = prog > 0.45 ? (prog - 0.45) / 0.55 : 0;
  const fade = prog > 0.72 ? Math.max(0, 1 - (prog - 0.72) / 0.28) : 1;

  data.domeMat.uniforms.uTime.value = life;
  data.domeMat.uniforms.uCrack.value = crack;
  data.domeMat.uniforms.uOpacity.value = 0.9 * fade;
  data.frostMat.uniforms.uTime.value = life;
  data.frostMat.uniforms.uLifeRemain.value = Math.max(0, 1 - prog);

  const s = 0.2 + 0.8 * (1 - Math.pow(1 - expand, 3)) + crack * 0.12;
  data.domeMesh.scale.set(s, s * 0.56, s);
  data.shatterRing.scale.setScalar(0.35 + prog * 1.15);
  (data.shatterRing.material as THREE.MeshBasicMaterial).opacity = 0.88 * fade;
}

// ==================== 7. NEW: 万剑归宗 · 凌霄追踪剑阵 (sword_myriad) ====================

export interface MyriadSwordSlot {
  pos: THREE.Vector3;
  baseScale: number;
  hoverPos: THREE.Vector3;
  launchDelay: number;
  targetA: THREE.Vector3;
  targetB: THREE.Vector3;
  launched: boolean;
  reseeked: boolean;
}

export interface MyriadSwordArrayUserData {
  inkBackdropMat: THREE.ShaderMaterial;
  haloSeal: THREE.Mesh;
  outerRing: THREE.Mesh;
  swordInstanced: THREE.InstancedMesh;
  swords: MyriadSwordSlot[];
}

const _myriadPrevPos = new THREE.Vector3();
const _myriadNextPos = new THREE.Vector3();
const _myriadEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _myriadQuat = new THREE.Quaternion();
const _myriadScale = new THREE.Vector3();
const _myriadMat4 = new THREE.Matrix4();
const _myriadZeroScale = new THREE.Vector3(0, 0, 0);
const _myriadColorScratch = new THREE.Color();
const _myriadEmptyHeads: { x: number; y: number; z: number; reseekNow: boolean }[] = [];
const _myriadSharedSwordMatCache = new Map<string, THREE.MeshStandardMaterial>();

function getSharedMyriadSwordPbrMat(primaryHex: number): THREE.MeshStandardMaterial {
  const key = `myriad_${primaryHex}`;
  let mat = _myriadSharedSwordMatCache.get(key);
  if (!mat) {
    mat = createSwordPbrMaterial({
      tintHex: 0xffffff,
      emissiveHex: primaryHex,
      emissiveIntensity: 1.15,
      repeatX: 1,
      repeatY: 1.35,
    });
    mat.userData.shared = true;
    _myriadSharedSwordMatCache.set(key, mat);
  }
  return mat;
}

/**
 * NEW 「万剑归宗 · 凌霄追踪剑阵」 (`sword_myriad` Branch C per DOC-05):
 * Batched 4-DC version: Upright 160° Lotus Sword-Seal Halo + 1 InstancedMesh for all 12/18 spirit swords!
 */
export function buildMyriadSwordArrayMesh(
  count = 12,
  primaryHex = 0x38bdf8,
  secondaryHex = 0xfde047
): THREE.Group {
  const group = new THREE.Group();
  const plane = unitPlane();

  // 1. Dark Ink-Smoke Backing + Vertical Upright Guochao Sword-Seal Halo behind hero
  const inkBackdropMat = createInkSmokeUnderlayShaderMaterial(0x07121b, primaryHex, 'radial');
  inkBackdropMat.uniforms.uOpacity.value = 0.72;
  const inkBackdrop = new THREE.Mesh(plane, inkBackdropMat);
  inkBackdrop.rotation.y = Math.PI / 2;
  inkBackdrop.position.set(-1.38, 2.55, 0);
  inkBackdrop.scale.set(6.8, 6.8, 1);
  inkBackdrop.renderOrder = 14;
  group.add(inkBackdrop);

  const haloSeal = new THREE.Mesh(
    plane,
    new THREE.MeshBasicMaterial({
      map: getCachedSwordSealTexture(hexToCss(secondaryHex)),
      color: secondaryHex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  haloSeal.rotation.y = Math.PI / 2;
  haloSeal.position.set(-1.1, 2.55, 0);
  haloSeal.scale.set(5.4, 5.4, 1);
  group.add(haloSeal);

  const outerRing = new THREE.Mesh(
    plane,
    new THREE.MeshBasicMaterial({
      map: getCachedRuneCircleTexture(hexToCss(primaryHex)),
      color: 0xffffff,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  outerRing.rotation.y = Math.PI / 2;
  outerRing.position.set(-1.25, 2.55, 0);
  outerRing.scale.set(6.4, 6.4, 1);
  group.add(outerRing);

  // 2. Single InstancedMesh for 12 or 18 sculpted PBR Han-Jian spirit swords (21 DC -> 4 DC!)
  const swordGeo = createHeroHanJianGeometry();
  const sharedBladeMat = getSharedMyriadSwordPbrMat(primaryHex);
  const swordInstanced = new THREE.InstancedMesh(swordGeo, sharedBladeMat, count);
  swordInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  swordInstanced.frustumCulled = false;
  const swords: MyriadSwordSlot[] = [];

  for (let i = 0; i < count; i++) {
    const outerTier = count > 12 && i >= 12;
    const tierIdx = outerTier ? i - 12 : i;
    const tierTotal = outerTier ? count - 12 : Math.min(count, 12);
    const frac = tierTotal === 1 ? 0 : tierIdx / (tierTotal - 1) - 0.5;
    const fanAng = frac * Math.PI * 0.88; // -80° .. +80°
    const rad = outerTier ? 3.45 : 2.55;
    const baseScale = outerTier ? 1.22 : 1.08;

    const hoverPos = new THREE.Vector3(
      -0.95 - (outerTier ? 0.35 : 0),
      2.35 + Math.cos(fanAng) * rad * 0.72,
      Math.sin(fanAng) * rad
    );
    const pos = hoverPos.clone();

    _myriadScale.setScalar(baseScale);
    _myriadQuat.identity();
    _myriadMat4.compose(pos, _myriadQuat, _myriadScale);
    swordInstanced.setMatrixAt(i, _myriadMat4);
    _myriadColorScratch.setHex(i % 2 === 0 ? 0xfff3d4 : 0xdbf4ff);
    swordInstanced.setColorAt(i, _myriadColorScratch);

    const tA = new THREE.Vector3(
      7.2 + (i % 3) * 2.2,
      1.1,
      Math.sin(fanAng * 1.15) * 4.4
    );
    const tB = new THREE.Vector3(
      11.5 - (i % 2) * 3.0,
      1.2,
      -Math.sin(fanAng * 1.1) * 3.8
    );

    swords.push({
      pos,
      baseScale,
      hoverPos,
      launchDelay: 0.28 + i * 0.042,
      targetA: tA,
      targetB: tB,
      launched: false,
      reseeked: false,
    });
  }
  swordInstanced.instanceMatrix.needsUpdate = true;
  if (swordInstanced.instanceColor) swordInstanced.instanceColor.needsUpdate = true;
  group.add(swordInstanced);

  group.renderOrder = 17;
  group.userData.vfx = {
    inkBackdropMat,
    haloSeal,
    outerRing,
    swordInstanced,
    swords,
  } satisfies MyriadSwordArrayUserData;
  return group;
}

export function updateMyriadSwordArrayMesh(
  group: THREE.Group,
  life: number,
  dt: number,
  collectHeads = false
): { swordHeads: { x: number; y: number; z: number; reseekNow: boolean }[] } {
  const data = group.userData.vfx as MyriadSwordArrayUserData | undefined;
  const swordHeads = collectHeads ? [] as { x: number; y: number; z: number; reseekNow: boolean }[] : _myriadEmptyHeads;
  if (!data) return { swordHeads };

  data.haloSeal.rotation.z += dt * 2.6;
  data.outerRing.rotation.z -= dt * 1.9;
  const haloFade = life < 1.1 ? 1 : Math.max(0, 1 - (life - 1.1) / 0.55);
  (data.haloSeal.material as THREE.MeshBasicMaterial).opacity = 0.85 * haloFade;
  (data.outerRing.material as THREE.MeshBasicMaterial).opacity = 0.62 * haloFade;
  data.inkBackdropMat.uniforms.uTime.value = life;
  data.inkBackdropMat.uniforms.uOpacity.value = 0.72 * haloFade;
  data.inkBackdropMat.uniforms.uDissolve.value = Math.max(0, 1 - haloFade);

  for (let i = 0; i < data.swords.length; i++) {
    const sw = data.swords[i];
    if (life < sw.launchDelay) {
      const vib = Math.sin(life * 45 + i) * 0.06;
      sw.pos.set(sw.hoverPos.x, sw.hoverPos.y + vib, sw.hoverPos.z);
      const yaw = Math.atan2(sw.targetA.z - sw.hoverPos.z, sw.targetA.x - sw.hoverPos.x);
      _myriadEuler.set(0, -yaw, 0);
      _myriadQuat.setFromEuler(_myriadEuler);
      _myriadScale.setScalar(sw.baseScale);
      _myriadMat4.compose(sw.pos, _myriadQuat, _myriadScale);
      data.swordInstanced.setMatrixAt(i, _myriadMat4);
      continue;
    }

    const flyT = life - sw.launchDelay;
    const leg1Dur = 0.48;
    const leg2Dur = 0.52;
    let reseekNow = false;

    if (flyT <= leg1Dur) {
      const t = flyT / leg1Dur;
      const arcOut = Math.sin(t * Math.PI) * (sw.hoverPos.z >= 0 ? 2.4 : -2.4);
      const arcY = Math.sin(t * Math.PI) * 1.8;
      _myriadPrevPos.copy(sw.pos);
      _myriadNextPos.set(
        THREE.MathUtils.lerp(sw.hoverPos.x, sw.targetA.x, t),
        THREE.MathUtils.lerp(sw.hoverPos.y, sw.targetA.y, t) + arcY,
        THREE.MathUtils.lerp(sw.hoverPos.z, sw.targetA.z, t) + arcOut
      );
      sw.pos.copy(_myriadNextPos);
      const dx = _myriadNextPos.x - _myriadPrevPos.x;
      const dy = _myriadNextPos.y - _myriadPrevPos.y;
      const dz = _myriadNextPos.z - _myriadPrevPos.z;
      _myriadEuler.set(0, -Math.atan2(dz, dx), Math.atan2(dy, Math.hypot(dx, dz)));
      _myriadQuat.setFromEuler(_myriadEuler);
      _myriadScale.setScalar(sw.baseScale);
      _myriadMat4.compose(sw.pos, _myriadQuat, _myriadScale);
      data.swordInstanced.setMatrixAt(i, _myriadMat4);
      if (collectHeads) {
        swordHeads.push({ x: _myriadNextPos.x, y: _myriadNextPos.y, z: _myriadNextPos.z, reseekNow: false });
      }
    } else if (flyT <= leg1Dur + leg2Dur) {
      if (!sw.reseeked) {
        sw.reseeked = true;
        reseekNow = true;
      }
      const t = (flyT - leg1Dur) / leg2Dur;
      const swing = Math.sin(t * Math.PI) * (i % 2 === 0 ? 2.2 : -2.2);
      _myriadPrevPos.copy(sw.pos);
      _myriadNextPos.set(
        THREE.MathUtils.lerp(sw.targetA.x, sw.targetB.x, t) + Math.sin(t * Math.PI) * 1.2,
        1.15 + Math.sin(t * Math.PI) * 0.9,
        THREE.MathUtils.lerp(sw.targetA.z, sw.targetB.z, t) + swing
      );
      sw.pos.copy(_myriadNextPos);
      const dx = _myriadNextPos.x - _myriadPrevPos.x;
      const dy = _myriadNextPos.y - _myriadPrevPos.y;
      const dz = _myriadNextPos.z - _myriadPrevPos.z;
      _myriadEuler.set(0, -Math.atan2(dz, dx), Math.atan2(dy, Math.hypot(dx, dz)));
      _myriadQuat.setFromEuler(_myriadEuler);
      _myriadScale.setScalar(sw.baseScale);
      _myriadMat4.compose(sw.pos, _myriadQuat, _myriadScale);
      data.swordInstanced.setMatrixAt(i, _myriadMat4);
      if (collectHeads) {
        swordHeads.push({ x: _myriadNextPos.x, y: _myriadNextPos.y, z: _myriadNextPos.z, reseekNow });
      }
    } else {
      _myriadMat4.compose(sw.pos, _myriadQuat, _myriadZeroScale);
      data.swordInstanced.setMatrixAt(i, _myriadMat4);
    }
  }
  data.swordInstanced.instanceMatrix.needsUpdate = true;

  return { swordHeads };
}

// ==================== 8. ROUND-2 REBUILD: FUSION COMPOSITE VISUALS (≤ 6 DC EACH) ====================

export interface FusionSwordFireUserData {
  scorchMat: THREE.ShaderMaterial;
  inkUnderlayMat: THREE.ShaderMaterial;
  inkUnderlayMesh: THREE.Mesh;
  darkFlameRibbons: THREE.Mesh;
  darkFlameMat: THREE.ShaderMaterial;
  hotFlameRibbons: THREE.Mesh;
  hotFlameMat: THREE.ShaderMaterial;
  orbitSwordsMesh: THREE.Mesh;
  orbitSwordsMat: THREE.ShaderMaterial;
  starburst: THREE.Mesh;
}

/**
 * ROUND-2 ANTI-PRIMITIVE 合道超武 ① 「🔥⚔️ 焚天诛仙剑阵」 (`fusion_sword_fire`, 15 DC -> 6 DC!):
 * Matches `concepts/vfx_refs/fusion_sword_fire_ref.jpg`:
 *  1. Dark obsidian scorch & wild-cursive seal floor (NormalBlending)
 *  2. Billowing charcoal ink-smoke tornado underlay (NormalBlending)
 *  3. 1-DC Dark-rimmed S-curved crimson flame ribbons (NormalBlending)
 *  4. 1-DC Molten-gold inner flame wisps (AdditiveBlending 5% core)
 *  5. 1-DC Merged ring of 6 dark-meteoric-iron flying swords with glowing molten carved runes
 *  6. 2-frame ignition & volley starburst flare
 */
export function buildFusionSwordFireMesh(radius = 5.2): THREE.Group {
  const group = new THREE.Group();
  const plane = unitPlane();
  const triad = DAOIST_NAMED_PALETTES.sword_fire;

  // DC 1: Dark volcanic scorch floor + cursive seal cracks (NormalBlending)
  const scorchMat = createGroundScorchGlyphShaderMaterial(triad, {
    glyphQuad: [1, 1],
    glyphIntensity: 0.96,
    crackIntensity: 1.08,
    opacity: 0.94,
  });
  const scorchFloor = new THREE.Mesh(plane, scorchMat);
  scorchFloor.rotation.x = -Math.PI / 2;
  scorchFloor.position.y = 0.08;
  scorchFloor.scale.set(radius * 2.32, radius * 2.32, 1);
  scorchFloor.renderOrder = 10;
  group.add(scorchFloor);

  // DC 2: Dark volcanic ink-smoke underlay swirl (NormalBlending)
  const inkUnderlayMat = createInkSmokeUnderlayShaderMaterial(triad.darkHex, triad.mineralHex, 'radial');
  inkUnderlayMat.uniforms.uOpacity.value = 0.84;
  inkUnderlayMat.uniforms.uScrollSpeed.value = 0.85;
  const inkUnderlayMesh = new THREE.Mesh(plane, inkUnderlayMat);
  inkUnderlayMesh.rotation.x = -Math.PI / 2;
  inkUnderlayMesh.position.y = 0.24;
  inkUnderlayMesh.scale.set(radius * 2.15, radius * 2.15, 1);
  inkUnderlayMesh.renderOrder = 12;
  group.add(inkUnderlayMesh);

  // DC 3: 1-DC Dark-rimmed painterly crimson flame vortex ribbons (NormalBlending)
  const darkFlameMat = createPainterlyErosionRibbonMaterial(triad, {
    additive: false,
    scrollSpeed: 1.9,
    opacity: 0.94,
    noiseScale: 1.65,
    coreBoost: 1.25,
  });
  const darkFlameRibbons = new THREE.Mesh(
    createTwistedRibbonSpiralGeometry({
      stripCount: 5,
      segments: 28,
      bottomRadius: radius * 0.24,
      topRadius: radius * 0.78,
      height: 5.5,
      turns: 1.55,
      ribbonWidth: 1.18,
      sWaveAmp: 0.42,
      seed: 4412,
    }),
    darkFlameMat
  );
  darkFlameRibbons.renderOrder = 15;
  group.add(darkFlameRibbons);

  // DC 4: 1-DC Incandescent molten-gold inner ember wisps (5% Bloom core)
  const hotFlameMat = createPainterlyErosionRibbonMaterial(triad, {
    additive: true,
    scrollSpeed: 2.6,
    opacity: 0.68,
    noiseScale: 2.0,
    coreBoost: 1.42,
  });
  const hotFlameRibbons = new THREE.Mesh(
    createTwistedRibbonSpiralGeometry({
      stripCount: 3,
      segments: 24,
      bottomRadius: radius * 0.16,
      topRadius: radius * 0.62,
      height: 5.8,
      turns: 1.85,
      ribbonWidth: 0.64,
      sWaveAmp: 0.28,
      seed: 4499,
    }),
    hotFlameMat
  );
  hotFlameRibbons.renderOrder = 18;
  group.add(hotFlameRibbons);

  // DC 5: 1-DC Merged Ring of 6 Dark-Meteoric-Iron Sculpted Flying Swords (12 DC -> 1 DC!)
  const orbitSwordsMat = createSculptedMineralArtifactMaterial(triad, {
    ornamentMode: 0,
    grooveGlow: 1.5,
    fresnelPower: 2.2,
    uvRepeatX: 1.5,
  });
  const orbitSwordsMesh = new THREE.Mesh(
    createSwordRingMergedGeometry(createFlyingSwordGeometry(), 6, radius * 0.74, 1.95, 1.48),
    orbitSwordsMat
  );
  orbitSwordsMesh.renderOrder = 19;
  group.add(orbitSwordsMesh);

  // DC 6: 2-frame ignition starburst flash
  const starburst = createStarburstQuadMesh(triad.hotHex, radius * 1.15);
  starburst.position.y = 2.1;
  group.add(starburst);

  group.renderOrder = 16;
  group.userData.vfx = {
    scorchMat,
    inkUnderlayMat,
    inkUnderlayMesh,
    darkFlameRibbons,
    darkFlameMat,
    hotFlameRibbons,
    hotFlameMat,
    orbitSwordsMesh,
    orbitSwordsMat,
    starburst,
  } satisfies FusionSwordFireUserData;
  return group;
}

export function updateFusionSwordFireMesh(
  group: THREE.Group,
  life: number,
  dt: number,
  maxLife = 3.6
): void {
  const data = group.userData.vfx as FusionSwordFireUserData | undefined;
  if (!data) return;

  const cad = evalVfxCadence(life, maxLife, 0.14, 0.16, 0.22);
  group.scale.setScalar(cad.scale);

  data.scorchMat.uniforms.uTime.value = life;
  data.scorchMat.uniforms.uDissolve.value = cad.dissolve * 0.8;
  data.inkUnderlayMat.uniforms.uTime.value = life;
  data.inkUnderlayMat.uniforms.uDissolve.value = cad.dissolve;
  data.darkFlameMat.uniforms.uTime.value = life;
  data.darkFlameMat.uniforms.uDissolve.value = cad.dissolve;
  data.hotFlameMat.uniforms.uTime.value = life;
  data.hotFlameMat.uniforms.uDissolve.value = cad.dissolve;
  data.orbitSwordsMat.uniforms.uTime.value = life;
  data.orbitSwordsMat.uniforms.uDissolve.value = cad.dissolve;

  // Dynamic surge cadence (beats every 0.6s when flaming swords launch!)
  const surge = Math.pow(Math.max(0, Math.sin(life * 10.4)), 4);
  data.orbitSwordsMat.uniforms.uPulse.value = cad.starburst + surge * 0.9;

  data.inkUnderlayMesh.rotation.z -= dt * 1.9;
  data.darkFlameRibbons.rotation.y += dt * (2.2 + surge * 2.0);
  data.hotFlameRibbons.rotation.y -= dt * (3.1 + surge * 2.4);
  data.orbitSwordsMesh.rotation.y += dt * (3.2 + surge * 3.4);
  data.orbitSwordsMesh.position.y = cad.breath * 0.18;

  const burstAmp = Math.max(cad.starburst, surge * 0.52);
  data.starburst.visible = burstAmp > 0.04;
  if (data.starburst.visible) {
    data.starburst.scale.setScalar(0.45 + burstAmp * 0.95);
    data.starburst.rotation.y -= dt * 5.0;
    (data.starburst.material as THREE.MeshBasicMaterial).opacity = burstAmp * 0.92;
  }
}

export interface FusionIceThunderUserData {
  scorchMat: THREE.ShaderMaterial;
  mistUnderlayMat: THREE.ShaderMaterial;
  mistUnderlayMesh: THREE.Mesh;
  crystalRingMesh: THREE.Mesh;
  crystalMat: THREE.MeshStandardMaterial;
  vortexRibbonsMesh: THREE.Mesh;
  vortexRibbonsMat: THREE.ShaderMaterial;
  thunderBoltMesh: THREE.Mesh;
  thunderBoltMat: THREE.ShaderMaterial;
  starburst: THREE.Mesh;
}

/**
 * ROUND-2 ANTI-PRIMITIVE 合道超武 ② 「❄️⚡ 九霄极导天狱」 (`fusion_ice_thunder`, 26 DC -> 6 DC!):
 * Matches `concepts/vfx_refs/fusion_ice_thunder_ref.jpg` — ZERO naked cones, ZERO sci-fi hex plastic lampshade:
 *  1. Abyssal crow-blue frost cracks & Chuci ritual glyph floor (NormalBlending)
 *  2. Low-hugging deep-indigo freezing ink-mist underlay (NormalBlending, open clear center!)
 *  3. 1-DC Ring of 6 asymmetric multi-spike dark-rooted sculpted ice crystal clusters
 *  4. 1-DC Swirling frost-violet painterly wind ribbons weaving between clusters (NormalBlending)
 *  5. 1-DC Jagged 3-plane central thunderbolt + 6 forked sky-to-crystal arcs
 *  6. 2-frame blazing frost-white starburst impact flare
 */
export function buildFusionIceThunderMesh(radius = 5.2): THREE.Group {
  const group = new THREE.Group();
  const plane = unitPlane();
  const iceTriad = DAOIST_NAMED_PALETTES.ice_thunder;
  const thunderTriad = DAOIST_NAMED_PALETTES.zixiao_thunder;

  // DC 1: Abyssal frost-crack & ritual glyph floor (NormalBlending — zero whiteout!)
  const scorchMat = createGroundScorchGlyphShaderMaterial(iceTriad, {
    glyphQuad: [0, 1],
    glyphIntensity: 0.95,
    crackIntensity: 1.15,
    opacity: 0.94,
  });
  const scorchFloor = new THREE.Mesh(plane, scorchMat);
  scorchFloor.rotation.x = -Math.PI / 2;
  scorchFloor.position.y = 0.08;
  scorchFloor.scale.set(radius * 2.38, radius * 2.38, 1);
  scorchFloor.renderOrder = 10;
  group.add(scorchFloor);

  // DC 2: Swirling deep-indigo frost-ink mist underlay grounding the outer ring (NormalBlending)
  const mistUnderlayMat = createInkSmokeUnderlayShaderMaterial(iceTriad.darkHex, iceTriad.accentHex, 'radial');
  mistUnderlayMat.uniforms.uOpacity.value = 0.78;
  mistUnderlayMat.uniforms.uScrollSpeed.value = 0.65;
  const mistUnderlayMesh = new THREE.Mesh(plane, mistUnderlayMat);
  mistUnderlayMesh.rotation.x = -Math.PI / 2;
  mistUnderlayMesh.position.y = 0.22;
  mistUnderlayMesh.scale.set(radius * 2.22, radius * 2.22, 1);
  mistUnderlayMesh.renderOrder = 12;
  group.add(mistUnderlayMesh);

  // DC 3: 1-DC Ring of 6 Asymmetric Multi-Spike Sapphire-Jade Ice Crystal Clusters (Real PBR Normal + Iridescence!)
  // Sample strictly inside the sapphire crystal-scale flank band (v in [0.08, 0.36]) so belly scutes never appear on crystal spires!
  const crystalMat = createDragonCrystalPbrMaterial({
    tintHex: 0xdff8ff,
    emissiveHex: 0x38bdf8,
    emissiveIntensity: 0.9,
    repeatX: 1.8,
    repeatY: 0.28,
    offsetY: 0.08,
  });
  const crystalRingMesh = new THREE.Mesh(
    createCrystalClusterRingGeometry(6, radius * 0.84, 4.35, 91827),
    crystalMat
  );
  crystalRingMesh.renderOrder = 15;
  group.add(crystalRingMesh);

  // DC 4: 1-DC Painterly Frost-Violet Vortex Ribbons weaving around the crystal ring (replaces plastic lampshade!)
  const vortexRibbonsMat = createPainterlyErosionRibbonMaterial(
    { darkHex: iceTriad.darkHex, mineralHex: iceTriad.accentHex, hotHex: iceTriad.hotHex, accentHex: iceTriad.mineralHex },
    {
      additive: false,
      scrollSpeed: 1.95,
      opacity: 0.84,
      noiseScale: 1.75,
      coreBoost: 1.25,
    }
  );
  const vortexRibbonsMesh = new THREE.Mesh(
    createTwistedRibbonSpiralGeometry({
      stripCount: 4,
      segments: 26,
      bottomRadius: radius * 0.72,
      topRadius: radius * 0.94,
      height: 3.6,
      turns: 1.35,
      ribbonWidth: 0.88,
      sWaveAmp: 0.36,
      seed: 6621,
    }),
    vortexRibbonsMat
  );
  vortexRibbonsMesh.renderOrder = 17;
  group.add(vortexRibbonsMesh);

  // DC 5: 1-DC Jagged Central Tribulation Bolt + 6 Forked Crystal-Binding Lightning Arcs
  const thunderBoltMat = createPainterlyErosionRibbonMaterial(thunderTriad, {
    additive: true,
    scrollSpeed: 4.8,
    opacity: 0.95,
    noiseScale: 2.1,
    coreBoost: 1.48,
  });
  const thunderBoltMesh = new THREE.Mesh(
    createCrossedLightningBoltGeometry({
      height: 11.2,
      segments: 12,
      width: 0.96,
      jitter: 0.72,
      forkCount: 6,
      groundSpread: radius * 0.84,
      seed: 8823,
    }),
    thunderBoltMat
  );
  thunderBoltMesh.renderOrder = 20;
  group.add(thunderBoltMesh);

  // DC 6: 2-frame Razor Frost-White Starburst Impact Flare
  const starburst = createStarburstQuadMesh(iceTriad.hotHex, radius * 1.28);
  starburst.position.y = 1.45;
  group.add(starburst);

  group.renderOrder = 16;
  group.userData.vfx = {
    scorchMat,
    mistUnderlayMat,
    mistUnderlayMesh,
    crystalRingMesh,
    crystalMat,
    vortexRibbonsMesh,
    vortexRibbonsMat,
    thunderBoltMesh,
    thunderBoltMat,
    starburst,
  } satisfies FusionIceThunderUserData;
  return group;
}

export function updateFusionIceThunderMesh(
  group: THREE.Group,
  life: number,
  dt: number,
  maxLife = 3.6
): void {
  const data = group.userData.vfx as FusionIceThunderUserData | undefined;
  if (!data) return;

  const cad = evalVfxCadence(life, maxLife, 0.14, 0.16, 0.22);
  const pulseBolt = Math.pow(Math.max(0, Math.sin(life * 9.0)), 6);

  data.scorchMat.uniforms.uTime.value = life;
  data.scorchMat.uniforms.uDissolve.value = cad.dissolve * 0.8;
  data.mistUnderlayMat.uniforms.uTime.value = life;
  data.mistUnderlayMat.uniforms.uDissolve.value = cad.dissolve;

  data.crystalMat.emissiveIntensity = 0.85 + (cad.starburst + pulseBolt) * 1.35;

  // Ice crystals violently erupt upward out of the bluestone floor on punch!
  const eruptY = Math.min(1, cad.scale) * Math.max(0.05, 1.0 - cad.dissolve);
  data.crystalRingMesh.scale.set(1.0, Math.max(0.08, eruptY), 1.0);
  data.crystalRingMesh.rotation.y += dt * 0.22;

  data.mistUnderlayMesh.rotation.z += dt * 1.1;
  data.vortexRibbonsMat.uniforms.uTime.value = life;
  data.vortexRibbonsMat.uniforms.uDissolve.value = cad.dissolve;
  data.vortexRibbonsMesh.rotation.y -= dt * (1.75 + pulseBolt * 1.8);

  // Jagged lightning snaps at high cadence rather than turning smoothly
  const snapStep = Math.floor(life * 18);
  data.thunderBoltMesh.rotation.y = (snapStep * 2.11) % (Math.PI * 2);
  const boltActive = Math.max(cad.starburst, pulseBolt * 0.85, 0.35 * cad.opacity);
  data.thunderBoltMat.uniforms.uTime.value = life;
  data.thunderBoltMat.uniforms.uDissolve.value = cad.dissolve;
  data.thunderBoltMat.uniforms.uOpacity.value = Math.min(1, boltActive * 1.15) * cad.opacity;

  const burstAmp = Math.max(cad.starburst, pulseBolt * 0.72);
  data.starburst.visible = burstAmp > 0.04;
  if (data.starburst.visible) {
    data.starburst.scale.setScalar(0.5 + burstAmp * 1.05);
    data.starburst.rotation.y += dt * 5.2;
    (data.starburst.material as THREE.MeshBasicMaterial).opacity = burstAmp * 0.96;
  }
}

export interface FusionSwordIceUserData {
  crystalShader: THREE.ShaderMaterial;
  lancesGroup: THREE.Group;
  starSeal: THREE.Mesh;
}

/**
 * 合道超武 ③ 「❄️⚔️ 太阴碎星剑河」 (`fusion_sword_ice`):
 * Shattered star-frost core radiating 6 faceted crystal ice-sword lances with gleaming diamond trails!
 */
export function buildFusionSwordIceMesh(radius = 4.6): THREE.Group {
  const group = new THREE.Group();
  const crystalShader = createWaterCrystalShaderMaterial(0xa5f3fc, 0x0284c7);

  const starSeal = new THREE.Mesh(
    unitPlane(),
    new THREE.MeshBasicMaterial({
      map: getCachedSwordSealTexture('#67e8f9'),
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  starSeal.rotation.x = -Math.PI / 2;
  starSeal.position.y = 0.11;
  starSeal.scale.set(radius * 2.15, radius * 2.15, 1);
  group.add(starSeal);

  const centerCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), crystalShader);
  centerCrystal.scale.set(0.85, 2.2, 0.85);
  centerCrystal.position.y = 1.9;
  group.add(centerCrystal);

  const lancesGroup = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const lance = new THREE.Mesh(new THREE.ConeGeometry(0.28, 3.1, 4), crystalShader);
    lance.position.set(Math.cos(ang) * 2.1, 1.75, Math.sin(ang) * 2.1);
    lance.rotation.order = 'YXZ';
    lance.rotation.set(0, -ang, -Math.PI / 2);
    lancesGroup.add(lance);
  }
  group.add(lancesGroup);

  group.renderOrder = 16;
  group.userData.vfx = {
    crystalShader,
    lancesGroup,
    starSeal,
  } satisfies FusionSwordIceUserData;
  return group;
}

export function updateFusionSwordIceMesh(group: THREE.Group, life: number, dt: number): void {
  const data = group.userData.vfx as FusionSwordIceUserData | undefined;
  if (!data) return;
  data.crystalShader.uniforms.uTime.value = life;
  data.starSeal.rotation.z -= dt * 2.4;
  data.lancesGroup.rotation.y += dt * 1.9;
  const wave = 1.0 + Math.sin(life * 7.5) * 0.14;
  data.lancesGroup.scale.set(wave, 1, wave);
}

// ==================== 9. DIFFERENTIATED 6 ELEMENTAL REACTIONS (六大元素反应差异化视觉) ====================

export type ReactionVisualKind =
  | 'superconduct_shatter'
  | 'ice_shatter'
  | 'vaporize_melt'
  | 'thunder_overload'
  | 'magma_quake'
  | 'plague_detonate';

export interface ReactionBurstUserData {
  kind: ReactionVisualKind;
  parts: THREE.Object3D[];
  mats: THREE.Material[];
}

/**
 * VFX-10 Anti-Primitive 3D Reaction Climax Meshes (<= 3 DrawCalls each, zero naked cones/tori/icosahedrons!):
 * Every elemental reaction pairs a dark-ink Daoist scorch/seal ground underlay (NormalBlending)
 * with a crisp painterly shader burst / sculpted shard cluster for unmistakable silhouette contrast.
 */
export function buildReactionBurstV2Mesh(kind: ReactionVisualKind, radius = 4.2): THREE.Group {
  const group = new THREE.Group();
  const parts: THREE.Object3D[] = [];
  const mats: THREE.Material[] = [];
  const plane = unitPlane();

  const palMap: Record<ReactionVisualKind, { darkHex: number; mineralHex: number; hotHex: number; accentHex: number; glyph: [0 | 1, 0 | 1] }> = {
    ice_shatter: { darkHex: 0x061a26, mineralHex: 0x38bdf8, hotHex: 0xe0f8ff, accentHex: 0x7ef9ff, glyph: [0, 1] },
    vaporize_melt: { darkHex: 0x241008, mineralHex: 0xfb923c, hotHex: 0xfff8dc, accentHex: 0xffd166, glyph: [1, 1] },
    superconduct_shatter: { darkHex: 0x100826, mineralHex: 0x8b5cf6, hotHex: 0xe6f8ff, accentHex: 0x67e8f9, glyph: [0, 0] },
    thunder_overload: { darkHex: 0x22081c, mineralHex: 0xf43f5e, hotHex: 0xfff0f6, accentHex: 0xf472b6, glyph: [0, 0] },
    magma_quake: { darkHex: 0x1e0c06, mineralHex: 0xf97316, hotHex: 0xffe8a3, accentHex: 0xfbbf24, glyph: [1, 0] },
    plague_detonate: { darkHex: 0x061e12, mineralHex: 0x22c55e, hotHex: 0xdcfce7, accentHex: 0x4ade80, glyph: [1, 1] },
  };
  const pal = palMap[kind];

  // DC 1: Dark-Ink Ground Scorch + Carved Daoist Seal Underlay (NormalBlending — high contrast without Bloom!)
  const scorchMat = createGroundScorchGlyphShaderMaterial(pal, {
    glyphQuad: pal.glyph,
    glyphIntensity: 1.15,
    crackIntensity: 1.05,
    opacity: 0.92,
  });
  mats.push(scorchMat);
  const groundDisc = new THREE.Mesh(plane, scorchMat);
  groundDisc.rotation.x = -Math.PI * 0.5;
  groundDisc.position.y = 0.08;
  groundDisc.scale.set(radius * 2.1, radius * 2.1, 1);
  group.add(groundDisc);
  parts.push(groundDisc);

  // DC 2: 1-DC Sculpted Crystal Crown / Twisted Ink-Energy Spiral (zero primitive cones/tori/icosahedrons!)
  const ribbonMat = createPainterlyErosionRibbonMaterial(pal, {
    additive: kind !== 'vaporize_melt',
    scrollSpeed: kind === 'thunder_overload' || kind === 'superconduct_shatter' ? 3.2 : 2.1,
    opacity: kind === 'vaporize_melt' ? 0.78 : 0.94,
    noiseScale: 1.8,
    coreBoost: 1.45,
  });
  mats.push(ribbonMat);
  const plumeGeo =
    kind === 'ice_shatter' || kind === 'magma_quake'
      ? createCrystalClusterRingGeometry(6, radius * 0.48, 1.9, kind === 'ice_shatter' ? 71021 : 51903)
      : createTwistedRibbonSpiralGeometry({
          bottomRadius: radius * 0.32,
          topRadius: radius * 0.72,
          height: 2.8,
          stripCount: 4,
          turns: 1.35,
          ribbonWidth: 0.45,
        });
  const plumeMesh = new THREE.Mesh(plumeGeo, ribbonMat);
  plumeMesh.position.y = 0.2;
  group.add(plumeMesh);
  parts.push(plumeMesh);

  // DC 3: Blazing Starburst Climax Core Flare
  const flare = createStarburstQuadMesh(pal.hotHex, radius * 0.95);
  flare.position.y = 1.1;
  group.add(flare);
  parts.push(flare);

  group.renderOrder = 18;
  group.userData.vfx = { kind, parts, mats } satisfies ReactionBurstUserData;
  return group;
}

export function updateReactionBurstV2Mesh(group: THREE.Group, life: number, maxLife: number): void {
  const data = group.userData.vfx as ReactionBurstUserData | undefined;
  if (!data) return;
  const prog = Math.min(1, life / Math.max(0.08, maxLife));
  const ease = 1 - Math.pow(1 - prog, 2.4);
  const fade = Math.max(0, 1 - Math.pow(prog, 1.75));

  const groundMat = data.mats[0] as THREE.ShaderMaterial | undefined;
  if (groundMat?.uniforms?.uTime) {
    groundMat.uniforms.uTime.value = life;
    groundMat.uniforms.uOpacity.value = 0.92 * fade;
  }
  const groundDisc = data.parts[0];
  if (groundDisc) {
    const gs = 0.55 + ease * 0.65;
    groundDisc.scale.setScalar(gs * (groundDisc.userData.baseScale ?? (groundDisc.userData.baseScale = groundDisc.scale.x)));
    groundDisc.rotation.z = life * (data.kind === 'superconduct_shatter' ? 2.4 : -1.2);
  }

  const ribbonMat = data.mats[1] as THREE.ShaderMaterial | undefined;
  if (ribbonMat?.uniforms?.uTime) {
    ribbonMat.uniforms.uTime.value = life;
    ribbonMat.uniforms.uOpacity.value = (data.kind === 'vaporize_melt' ? 0.78 : 0.94) * fade;
  }
  const plume = data.parts[1];
  if (plume) {
    const implode = data.kind === 'thunder_overload' && prog < 0.2 ? 1.25 - prog * 3.0 : 0.6 + ease * 1.15;
    plume.scale.set(implode, 0.7 + ease * 0.9, implode);
    plume.position.y = ease * (data.kind === 'vaporize_melt' || data.kind === 'plague_detonate' ? 1.45 : 0.65);
    plume.rotation.y = life * 3.6;
  }

  const flare = data.parts[2] as THREE.Mesh | undefined;
  if (flare) {
    const flareVis = prog < 0.38;
    flare.visible = flareVis;
    if (flareVis) {
      const ft = prog / 0.38;
      flare.scale.setScalar(1.35 - ft * 0.65);
      const fMat = flare.material as THREE.MeshBasicMaterial | undefined;
      if (fMat && typeof fMat.opacity === 'number') {
        fMat.opacity = Math.max(0, 1 - ft * ft);
      }
    }
  }
}

// ==================== 10. NEW P0 S-TIER #2: 不周番天印 (pantian_seal · 5 DC) ====================

export interface PantianSealUserData {
  scorchFloor: THREE.Mesh;
  scorchMat: THREE.ShaderMaterial;
  dustUnderlay: THREE.Mesh;
  dustMat: THREE.ShaderMaterial;
  sealMesh: THREE.Mesh;
  sealMat: THREE.MeshStandardMaterial;
  rockShatterMesh: THREE.Mesh;
  rockShatterMat: THREE.ShaderMaterial;
  starburst: THREE.Mesh;
  radius: number;
  slammed: boolean;
}

/**
 * NEW P0 S-TIER #2 「⛰️ 不周番天印」 (`pantian_seal`, strictly 5 DrawCalls · Target 94/100!):
 * Replaces generic boulder meteors with a monumental Shang-Zhou sculpted bronze imperial seal:
 *  1. Obsidian square warning shadow & persistent Han nine-fold seal burn imprint (NormalBlending)
 *  2. Ground dust-ink radial blast underlay (NormalBlending)
 *  3. 1-DC Descending sculpted 覆斗龙钮 bronze square seal with Yunlei molten grooves + 12% squash slam
 *  4. 1-DC 4-corner obsidian rock shatter cluster erupting on impact
 *  5. 2-frame blazing white-gold impact starburst
 */
export function buildPantianSealMesh(radius = 4.6, primaryHex?: number, secondaryHex?: number): THREE.Group {
  const group = new THREE.Group();
  const plane = unitPlane();
  const triad = primaryHex
    ? {
        darkHex: DAOIST_NAMED_PALETTES.bronze_seal.darkHex,
        mineralHex: primaryHex,
        hotHex: 0xfff8dc,
        accentHex: secondaryHex ?? primaryHex,
      }
    : DAOIST_NAMED_PALETTES.bronze_seal;

  // DC 1: Obsidian crater & Han Nine-Fold Square Seal ground imprint (NormalBlending)
  const scorchMat = createGroundScorchGlyphShaderMaterial(triad, {
    glyphQuad: [1, 0],
    glyphIntensity: 1.2,
    crackIntensity: 1.12,
    opacity: 0.96,
  });
  const scorchFloor = new THREE.Mesh(plane, scorchMat);
  scorchFloor.rotation.x = -Math.PI / 2;
  scorchFloor.position.y = 0.08;
  scorchFloor.scale.set(radius * 2.25, radius * 2.25, 1);
  scorchFloor.renderOrder = 10;
  group.add(scorchFloor);

  // DC 2: Dark dust & charcoal shockwave underlay (NormalBlending)
  const dustMat = createInkSmokeUnderlayShaderMaterial(triad.darkHex, triad.mineralHex, 'radial');
  dustMat.uniforms.uOpacity.value = 0.82;
  dustMat.uniforms.uScrollSpeed.value = 0.52;
  const dustUnderlay = new THREE.Mesh(plane, dustMat);
  dustUnderlay.rotation.x = -Math.PI / 2;
  dustUnderlay.position.y = 0.18;
  dustUnderlay.scale.set(radius * 2.4, radius * 2.4, 1);
  dustUnderlay.renderOrder = 12;
  group.add(dustUnderlay);

  // DC 3: 1-DC Sculpted Shang-Zhou Bronze Square Seal with Real PBR Taotie/Yunlei Normal Map + HDR IBL!
  const sealMat = createBronzeRelicPbrMaterial({
    tintHex: 0xdec8a4,
    emissiveHex: secondaryHex ?? primaryHex ?? 0xffb84d,
    emissiveIntensity: 1.35,
  });
  const sealMesh = new THREE.Mesh(createBronzeSealGeometry(radius * 0.96, radius * 0.84), sealMat);
  sealMesh.position.y = 13.5;
  sealMesh.renderOrder = 18;
  group.add(sealMesh);
  attachOptionalGlbOverride('pantian_seal', group, sealMesh, { scale: radius * 0.45 });

  // DC 4: 1-DC Obsidian Rock Shatter Spires erupting from the 4 seal corners on impact (element-tinted!)
  const rockShatterMat = createSculptedMineralArtifactMaterial(
    { darkHex: triad.darkHex, mineralHex: triad.mineralHex, hotHex: triad.hotHex, accentHex: triad.accentHex },
    { ornamentMode: 2, fresnelPower: 3.0 }
  );
  const rockShatterMesh = new THREE.Mesh(
    createCrystalClusterRingGeometry(4, radius * 0.72, 2.25, 51501),
    rockShatterMat
  );
  rockShatterMesh.scale.set(1, 0.01, 1);
  rockShatterMesh.visible = false;
  rockShatterMesh.renderOrder = 16;
  group.add(rockShatterMesh);

  // DC 5: 2-frame blazing impact starburst
  const starburst = createStarburstQuadMesh(triad.hotHex, radius * 1.48);
  starburst.position.y = 0.9;
  starburst.visible = false;
  group.add(starburst);

  group.renderOrder = 17;
  group.userData.vfx = {
    scorchFloor,
    scorchMat,
    dustUnderlay,
    dustMat,
    sealMesh,
    sealMat,
    rockShatterMesh,
    rockShatterMat,
    starburst,
    radius,
    slammed: false,
  } satisfies PantianSealUserData;
  return group;
}

export function updatePantianSealMesh(
  group: THREE.Group,
  life: number,
  maxLife: number,
  dt: number
): boolean {
  const data = group.userData.vfx as PantianSealUserData | undefined;
  if (!data) return false;

  const slamTime = 0.28;
  const prog = Math.min(1, life / Math.max(0.4, maxLife));
  const sealDissolve = prog > 0.56 ? Math.min(1, (prog - 0.56) / 0.26) : 0;
  const floorDissolve = prog > 0.74 ? Math.min(1, (prog - 0.74) / 0.26) : 0;

  let justSlammed = false;

  data.scorchMat.uniforms.uTime.value = life;
  data.dustMat.uniforms.uTime.value = life;
  data.rockShatterMat.uniforms.uTime.value = life;

  if (life < slamTime) {
    // Stage 1: Anticipation warning lock + dramatic cubic gravity slam from sky
    const t = life / slamTime;
    const fallCurve = t * t * t;
    data.sealMesh.position.y = THREE.MathUtils.lerp(13.5, 0.02, fallCurve);
    const grow = 0.45 + 0.55 * (1 - Math.pow(1 - t, 2));
    data.sealMesh.scale.set(grow, grow * (1.0 + t * 0.16), grow);
    data.scorchFloor.scale.setScalar(data.radius * (2.55 - t * 0.3));
    data.scorchMat.uniforms.uOpacity.value = 0.42 + t * 0.52;
    data.scorchMat.uniforms.uCrackIntensity.value = 0.25;
    data.dustUnderlay.visible = false;
    data.rockShatterMesh.visible = false;
    data.starburst.visible = false;
  } else {
    if (!data.slammed) {
      data.slammed = true;
      justSlammed = true;
    }
    const postT = life - slamTime;
    // Stage 2: 12% elastic squash-and-rebound impact punch!
    const squash = postT < 0.16 ? Math.sin((postT / 0.16) * Math.PI) * 0.16 : 0;
    const shrinkFade = 1.0 - sealDissolve * 0.88;
    data.sealMesh.position.y = 0.02;
    data.sealMesh.scale.set((1.0 + squash * 0.75) * shrinkFade, (1.0 - squash) * shrinkFade, (1.0 + squash * 0.75) * shrinkFade);
    data.sealMat.emissiveIntensity = 1.35 + (postT < 0.24 ? (1.0 - postT / 0.24) * 2.1 : 0);
    data.sealMesh.visible = sealDissolve < 0.98;

    // Ground scorch & nine-fold seal blazes molten gold then embers out cleanly
    data.scorchFloor.scale.setScalar(data.radius * 2.28);
    data.scorchMat.uniforms.uOpacity.value = 0.96;
    data.scorchMat.uniforms.uCrackIntensity.value = 1.25;
    data.scorchMat.uniforms.uDissolve.value = floorDissolve;

    // Dark dust blast expands rapidly outward
    data.dustUnderlay.visible = true;
    const dustT = Math.min(1, postT / 0.42);
    data.dustUnderlay.scale.setScalar(data.radius * (1.1 + dustT * 1.65));
    data.dustUnderlay.rotation.z += dt * 0.7;
    data.dustMat.uniforms.uDissolve.value = Math.min(1, postT / 1.25);

    // 4-corner rock shatter erupts sharply then sinks & dissolves
    const rockUp = Math.min(1, postT / 0.1);
    data.rockShatterMesh.visible = floorDissolve < 0.95;
    data.rockShatterMesh.scale.set(1.0 + rockUp * 0.12, Math.max(0.05, rockUp * (1 - floorDissolve)), 1.0 + rockUp * 0.12);
    data.rockShatterMat.uniforms.uDissolve.value = floorDissolve;

    // 2-frame blazing impact starburst (strictly <= 0.15s)
    const burstAmp = postT < 0.15 ? Math.pow(1 - postT / 0.15, 1.8) : 0;
    data.starburst.visible = burstAmp > 0.03;
    if (data.starburst.visible) {
      data.starburst.scale.setScalar(0.75 + burstAmp * 1.15);
      data.starburst.rotation.y += dt * 6.5;
      (data.starburst.material as THREE.MeshBasicMaterial).opacity = burstAmp * 0.98;
    }
  }

  return justSlammed;
}

// ==================== 11. NEW P0 S-TIER #5: 周天浑天星仪 (armillary_void · 5 DC) ====================

export interface ArmillaryVoidUserData {
  singularity: THREE.Mesh;
  abyssUnderlay: THREE.Mesh;
  abyssMat: THREE.ShaderMaterial;
  armillaryMesh: THREE.Mesh;
  armillaryMat: THREE.MeshStandardMaterial;
  starTracksMesh: THREE.Mesh;
  starTracksMat: THREE.ShaderMaterial;
  starburst: THREE.Mesh;
}

/**
 * NEW P0 S-TIER #5 「🌌 周天浑天星仪」 (`armillary_void`, strictly 5 DrawCalls · Target 93/100!):
 * Sinicizes Western sci-fi black holes into an authentic Han Dynasty Bronze Armillary Sphere:
 *  1. Pitch-black Singularity Core (opaque renderOrder 22, never Bloom-washed!)
 *  2. Deep cosmic indigo-ink swirling vortex floor (NormalBlending)
 *  3. 1-DC 3-axis Nested Flat Beveled Bronze Astronomical Rings with glowing 28-Mansion ticks (zero Torus!)
 *  4. 1-DC Logarithmic inward-pulling indigo-gold star-track ribbons (zero straight sci-fi lasers!)
 *  5. 2-frame celestial moon-white constellation starburst flash
 */
export function buildArmillaryVoidMesh(radius = 5.2): THREE.Group {
  const group = new THREE.Group();
  const plane = unitPlane();
  const triad = DAOIST_NAMED_PALETTES.armillary_void;

  // DC 1: Pitch-black Void Singularity Heart (never washed out by Bloom!)
  const singularity = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.21, 18, 14),
    new THREE.MeshBasicMaterial({ color: 0x020206, depthWrite: true })
  );
  singularity.position.y = 2.05;
  singularity.renderOrder = 22;
  group.add(singularity);

  // DC 2: Deep cosmic indigo-ink ground abyss vortex (NormalBlending)
  const abyssMat = createInkSmokeUnderlayShaderMaterial(triad.darkHex, triad.mineralHex, 'radial');
  abyssMat.uniforms.uOpacity.value = 0.88;
  abyssMat.uniforms.uScrollSpeed.value = 0.78;
  const abyssUnderlay = new THREE.Mesh(plane, abyssMat);
  abyssUnderlay.rotation.x = -Math.PI / 2;
  abyssUnderlay.position.y = 0.1;
  abyssUnderlay.scale.set(radius * 2.38, radius * 2.38, 1);
  abyssUnderlay.renderOrder = 10;
  group.add(abyssUnderlay);

  // DC 3: 1-DC Flat Beveled Nested Bronze Armillary Rings with Real PBR Metallic Normal Relief + HDR IBL!
  const armillaryMat = createBronzeRelicPbrMaterial({
    tintHex: 0xdccaa4,
    emissiveHex: 0x818cf8,
    emissiveIntensity: 1.35,
  });
  const armillaryMesh = new THREE.Mesh(createArmillaryRingsGeometry(radius * 0.56), armillaryMat);
  armillaryMesh.position.y = 2.05;
  armillaryMesh.renderOrder = 16;
  group.add(armillaryMesh);
  attachOptionalGlbOverride('armillary_sphere', group, armillaryMesh, { scale: radius * 0.56, offsetY: 2.05 });

  // DC 4: 1-DC Logarithmic Inward-Spiral Indigo-Gold Star-Track Ribbons
  const starTracksMat = createPainterlyErosionRibbonMaterial(
    { darkHex: triad.darkHex, mineralHex: triad.mineralHex, hotHex: triad.hotHex, accentHex: triad.accentHex },
    {
      additive: true,
      scrollSpeed: -1.85, // Negative scroll pulls starlight INWARD toward the void core!
      opacity: 0.76,
      noiseScale: 1.8,
      coreBoost: 1.35,
    }
  );
  const starTracksMesh = new THREE.Mesh(
    createTwistedRibbonSpiralGeometry({
      stripCount: 5,
      segments: 28,
      bottomRadius: radius * 0.16,
      topRadius: radius * 0.96,
      height: 2.55,
      turns: 1.65,
      ribbonWidth: 0.56,
      sWaveAmp: 0.22,
      seed: 2828,
    }),
    starTracksMat
  );
  starTracksMesh.position.y = 0.35;
  starTracksMesh.renderOrder = 18;
  group.add(starTracksMesh);

  // DC 5: 2-frame celestial constellation starburst flash
  const starburst = createStarburstQuadMesh(triad.hotHex, radius * 1.1);
  starburst.position.y = 2.05;
  group.add(starburst);

  group.renderOrder = 16;
  group.userData.vfx = {
    singularity,
    abyssUnderlay,
    abyssMat,
    armillaryMesh,
    armillaryMat,
    starTracksMesh,
    starTracksMat,
    starburst,
  } satisfies ArmillaryVoidUserData;
  return group;
}

export function updateArmillaryVoidMesh(
  group: THREE.Group,
  life: number,
  maxLife: number,
  dt: number,
  empowered = false
): void {
  const data = group.userData.vfx as ArmillaryVoidUserData | undefined;
  if (!data) return;

  const cad = evalVfxCadence(life, maxLife, 0.16, 0.16, 0.24);
  group.scale.setScalar(cad.scale * (empowered ? 1.45 : 1.0));

  data.abyssMat.uniforms.uTime.value = life;
  data.abyssMat.uniforms.uDissolve.value = cad.dissolve;
  data.armillaryMat.emissiveIntensity = 1.25 + cad.starburst * 1.5 + (empowered ? 1.1 : 0);
  data.armillaryMesh.scale.setScalar(Math.max(0.05, 1.0 - cad.dissolve * 0.88));

  // Smoothly shift bronze relic inlay glow toward molten cinnabar-gold when empowered (Supernova synergy)
  if (empowered) {
    data.armillaryMat.emissive.setHex(0xff5a1f);
    data.starTracksMat.uniforms.uMineralColor.value.setHex(0xe6a23c);
  }

  data.starTracksMat.uniforms.uTime.value = life;
  data.starTracksMat.uniforms.uDissolve.value = cad.dissolve;

  data.abyssUnderlay.rotation.z -= dt * 1.4;
  data.armillaryMesh.rotation.y += dt * (1.35 + (empowered ? 1.2 : 0));
  data.armillaryMesh.rotation.x += dt * 0.48;
  data.starTracksMesh.rotation.y -= dt * (2.4 + (empowered ? 1.6 : 0));

  data.singularity.scale.setScalar(1.0 + cad.breath * 0.08);
  data.singularity.visible = cad.dissolve < 0.85;

  const pulse = Math.pow(Math.max(0, Math.sin(life * 5.6)), 8) * 0.55;
  const burstAmp = Math.max(cad.starburst, pulse);
  data.starburst.visible = burstAmp > 0.04;
  if (data.starburst.visible) {
    data.starburst.scale.setScalar(0.45 + burstAmp * 0.92);
    data.starburst.rotation.y += dt * 4.5;
    (data.starburst.material as THREE.MeshBasicMaterial).opacity = burstAmp * 0.92;
  }
}

// ==================== 12. UPGRADED V2: 沧溟冰龙 · 连续雕塑龙躯 + 真 3D 盘旋俯冲轨迹 (5 DC!) ====================

export type IceDragonFlightMode = 'leap_dive' | 'twin_helix' | 'coiling_sea';

export interface IceDragonV2UserData {
  headGroup: THREE.Group;
  bodyController: ContinuousIceDragonBody;
  bodyMesh: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
  hornsMat: THREE.MeshStandardMaterial;
  bodyAuraMat: THREE.ShaderMaterial;
  mouthPearl: THREE.Mesh;
  whiskersMesh: THREE.Mesh;
  whiskersMat: THREE.ShaderMaterial;
  starburst: THREE.Mesh;
  mode: IceDragonFlightMode;
  phaseOffset: number;
  startX: number;
  startZ: number;
  lastSplashTime: number;
  headPos: THREE.Vector3;
  aheadPos: THREE.Vector3;
  dirVec: THREE.Vector3;
  rightVec: THREE.Vector3;
  upVec: THREE.Vector3;
  rotMat: THREE.Matrix4;
  worldUp: THREE.Vector3;
}

export interface IceDragonV2StepResult {
  headX: number;
  headY: number;
  headZ: number;
  diveSplashNow: boolean;
  finished: boolean;
}

function evalIceDragonPathPoint(
  mode: IceDragonFlightMode,
  t: number,
  phaseOffset: number,
  startX: number,
  startZ: number,
  out: THREE.Vector3
): number {
  const clampedT = Math.max(0, Math.min(1.04, t));
  if (mode === 'leap_dive') {
    // Stage 1: Skyward leap (0..0.26) -> Stage 2: Dramatic nose-down plunge to ground (0.26..0.52)
    // -> Stage 3: Low sweeping glacial S-river (0.52..0.78) -> Stage 4: Dragon-Head Ascent (0.78..1.0)
    const x = startX + clampedT * 17.8;
    const z = startZ + Math.sin(clampedT * Math.PI * 2.4 + phaseOffset) * 3.15 * Math.sin(Math.min(1, clampedT * 1.15) * Math.PI);
    let y: number;
    if (clampedT < 0.28) {
      const f = clampedT / 0.28;
      y = 1.45 + Math.sin(f * Math.PI * 0.5) * 2.55; // Soars to y=4.0
    } else if (clampedT < 0.52) {
      const f = (clampedT - 0.28) / 0.24;
      const diveEase = f * f * (3 - 2 * f);
      y = 4.0 - diveEase * 3.38; // Plunges into bluestone plaza y=0.62!
    } else if (clampedT < 0.78) {
      const f = (clampedT - 0.52) / 0.26;
      y = 0.68 + Math.sin(f * Math.PI) * 0.65; // Low skimming glacier sweep
    } else {
      const f = (clampedT - 0.78) / 0.22;
      y = 0.75 + f * f * 3.75; // Soaring Dragon-Head Ascent (龙抬头)
    }
    out.set(x, y, z);
    return -Math.cos(clampedT * Math.PI * 2.4 + phaseOffset) * 0.62;
  }

  if (mode === 'twin_helix') {
    // True 3D DNA anti-phase corkscrew double-helix braiding over & under each other!
    const x = startX + clampedT * 18.2;
    const theta = clampedT * Math.PI * 3.15 + phaseOffset;
    const env = Math.sin(Math.min(1, clampedT * 1.05) * Math.PI) * 0.82 + 0.28;
    const z = Math.cos(theta) * 3.15 * env;
    const y = 2.08 + Math.sin(theta) * 1.52 * (0.72 + 0.28 * env);
    out.set(x, Math.max(0.55, y), z);
    return -Math.sin(theta) * 0.72;
  }

  // 'coiling_sea' (Lv.5 沧溟冰海 · 盘龙镇海大回旋):
  // Charge forward in diving braid (0..0.42) -> 270° tightening circular orbit around enemy core (3.2, 0)!
  const centerX = 3.2;
  const centerZ = 0.0;
  if (clampedT < 0.42) {
    const f = clampedT / 0.42;
    const theta = f * Math.PI * 1.45 + phaseOffset;
    const x = THREE.MathUtils.lerp(startX, centerX - Math.cos(phaseOffset) * 4.9, f);
    const z = THREE.MathUtils.lerp(startZ, -Math.sin(phaseOffset) * 4.9, f) + Math.sin(theta) * 1.45;
    const y = 2.15 + Math.sin(theta) * 1.45;
    out.set(x, Math.max(0.58, y), z);
    return -Math.cos(theta) * 0.68;
  } else {
    const f = (clampedT - 0.42) / 0.58;
    const orbitAng = phaseOffset + Math.PI + f * Math.PI * 1.85;
    const orbitRad = THREE.MathUtils.lerp(4.95, 2.25, Math.pow(f, 0.85));
    const x = centerX + Math.cos(orbitAng) * orbitRad;
    const z = centerZ + Math.sin(orbitAng) * orbitRad;
    // Dramatic dive midway through coil then skyward ascent at finale!
    const y = f < 0.72
      ? 1.95 - Math.sin((f / 0.72) * Math.PI) * 1.32 + Math.cos(f * Math.PI * 3 + phaseOffset) * 0.45
      : 1.95 + Math.pow((f - 0.72) / 0.28, 1.5) * 2.85;
    out.set(x, Math.max(0.55, y), z);
    return 0.58; // Steep inward bank toward the encircled demons!
  }
}

/**
 * UPGRADED V2 「🐉 沧溟冰龙 · 连续肌肉龙躯 + 真 3D 腾跃盘龙」 (`ice_dragon_v2`, strictly 5 DrawCalls!):
 * Replaces 14-DC disconnected octahedron beads & flat plane whiskers with:
 *  1. 1-DC Continuous real-time Frenet-deformed 22-ring dragon body + 19 dorsal ice fins + claws + swallowtail
 *  2. 1-DC Sculpted Eastern Dragon Head with 3-prong branched deer-antler horns, brow ridge, fangs & mane
 *  3. 1-DC Flowing 3D S-curved Painterly Ice-Silk Whiskers (zero flat airplane-wing planes!)
 *  4. 1-DC Blazing Golden-Amber Slit Dragon Eyes
 *  5. 1-DC 2-Frame Frost Starburst Flare on spawn & ground-dive splash
 */
export function buildIceDragonV2Mesh(options?: {
  mode?: IceDragonFlightMode;
  phaseOffset?: number;
  startX?: number;
  startZ?: number;
  primaryHex?: number;
  accentHex?: number;
}): THREE.Group {
  const mode = options?.mode ?? 'leap_dive';
  const phaseOffset = options?.phaseOffset ?? 0;
  const startX = options?.startX ?? -6.8;
  const startZ = options?.startZ ?? 0;

  const waterBase = DUNHUANG_ELEMENT_PALETTE.water;
  // VFX-07: Warm/flame dragons (e.g., 「南明焚世炎龙」) use blazing crimson-gold scales instead of icy cyan!
  const pHex = options?.primaryHex ?? waterBase.mineralHex;
  const pR = (pHex >> 16) & 0xff;
  const pB = pHex & 0xff;
  const isWarmDragon = pR > pB + 48;
  const triad = {
    darkHex: isWarmDragon ? 0x260904 : waterBase.darkHex,
    mineralHex: pHex,
    hotHex: isWarmDragon ? 0xfff0b8 : 0xe6f8ff,
    accentHex: options?.accentHex ?? (isWarmDragon ? 0xff7722 : 0x67e8f9),
  };

  // Root stays at world origin (0,0,0) so ContinuousIceDragonBody writes directly in world space!
  const group = new THREE.Group();

  // Fine Pointed AI-Painted Eastern Dragon Scales PBR (zero fat fish belly!)
  const bodyMat = isWarmDragon
    ? createBronzeRelicPbrMaterial({
        tintHex: pHex,
        emissiveHex: triad.accentHex,
        emissiveIntensity: 1.05,
      })
    : createDragonCrystalPbrMaterial({
        tintHex: 0xffffff,
        emissiveHex: triad.accentHex,
        emissiveIntensity: 0.78,
        repeatX: 7.5,
        repeatY: 1.0,
      });
  const headMat = isWarmDragon
    ? createBronzeRelicPbrMaterial({
        tintHex: pHex,
        emissiveHex: triad.accentHex,
        emissiveIntensity: 1.1,
      })
    : createDragonCrystalPbrMaterial({
        tintHex: 0xffffff,
        emissiveHex: triad.accentHex,
        emissiveIntensity: 0.82,
        repeatX: 1.8,
        repeatY: 1.0,
      });

  // High-contrast Frost-Jade / Gilded-Ivory material for Antlers, Fangs, Brow Ridges & Royal Mane
  const hornsMat = new THREE.MeshStandardMaterial({
    color: isWarmDragon ? 0xfff0c4 : 0xeefbff,
    emissive: new THREE.Color(isWarmDragon ? 0xffa62b : 0x7ef9ff),
    emissiveIntensity: isWarmDragon ? 0.78 : 0.68,
    roughness: 0.24,
    metalness: isWarmDragon ? 0.42 : 0.16,
  });

  // DC 1: Lithe 20:1 Serpentine 44×14 Dragon Spine Body + 28 Blade Fins + 4 Full 3D Claws + 6 Phoenix Tail Plumes
  const bodyController = new ContinuousIceDragonBody();
  const initialPos = new THREE.Vector3();
  evalIceDragonPathPoint(mode, 0, phaseOffset, startX, startZ, initialPos);
  bodyController.seedInitialPath(initialPos.x, initialPos.y, initialPos.z, 1, 0);
  const bodyMesh = new THREE.Mesh(bodyController.geometry, bodyMat);
  bodyMesh.frustumCulled = false; // Vertices deform across the whole battlefield
  bodyMesh.renderOrder = 16;
  group.add(bodyMesh);

  // DC 2: Coiled Billowing Calligraphy Frost-Wind / Flame-Gale Aura Ribbons wrapping the serpentine body!
  const bodyAuraMat = createPainterlyErosionRibbonMaterial(triad, {
    additive: true,
    scrollSpeed: 1.9,
    opacity: 0.64,
    noiseScale: 1.8,
    coreBoost: 1.25,
  });
  const bodyAuraMesh = new THREE.Mesh(bodyController.auraGeometry, bodyAuraMat);
  bodyAuraMesh.frustumCulled = false;
  bodyAuraMesh.renderOrder = 17;
  group.add(bodyAuraMesh);

  // Sculpted Dragon Head Assembly (moves & rotates via exact 3D Quaternion along Frenet tangent)
  const headGroup = new THREE.Group();

  // DC 3: Slender Angular Eastern Dragon Skull + Wide-Open Roaring Lower Jaw
  const headMesh = new THREE.Mesh(createDragonHeadGeometry(), headMat);
  headMesh.renderOrder = 18;
  headGroup.add(headMesh);
  attachOptionalGlbOverride('dragon_head', headGroup, headMesh, { scale: 1.0 });

  // DC 4: Dedicated High-Contrast Jade-Ivory 4-Prong Deer Antlers, 8 Curved Fangs, Brow Fins & Swept Royal Mane!
  const hornsMesh = new THREE.Mesh(createDragonHornAndCrestGeometry(), hornsMat);
  hornsMesh.renderOrder = 18;
  headGroup.add(hornsMesh);

  // DC 5: Glowing Dragon Breath Pearl suspended cleanly inside the 30° roaring jaws!
  const mouthPearl = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 1),
    new THREE.MeshBasicMaterial({
      color: isWarmDragon ? 0xfff2a8 : 0xd8fbff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  mouthPearl.position.set(1.16, -0.24, 0);
  mouthPearl.renderOrder = 20;
  headGroup.add(mouthPearl);

  // DC 6: Flowing 5.4m 3D S-Curved AI-Painted Calligraphy Ice-Silk Whiskers
  const whiskersMat = createPainterlyErosionRibbonMaterial(triad, {
    additive: true,
    scrollSpeed: 2.4,
    opacity: 0.92,
    noiseScale: 1.6,
    coreBoost: 1.45,
  });
  const whiskersMesh = new THREE.Mesh(createDragonWhiskersGeometry(), whiskersMat);
  whiskersMesh.renderOrder = 19;
  headGroup.add(whiskersMesh);

  // DC 7: Blazing Golden-Amber Almond Dragon Eyes inset inside skull sockets
  const eyesMat = new THREE.MeshBasicMaterial({ color: 0xffe484 });
  const eyesMesh = new THREE.Mesh(createDragonEyesGeometry(), eyesMat);
  eyesMesh.renderOrder = 20;
  headGroup.add(eyesMesh);

  headGroup.position.copy(initialPos);
  group.add(headGroup);

  // DC 8: 2-Frame Dive-Splash / Roar Starburst Flare
  const starburst = createStarburstQuadMesh(triad.hotHex, 4.4);
  starburst.position.copy(initialPos);
  starburst.visible = false;
  group.add(starburst);

  group.renderOrder = 17;
  group.userData.vfx = {
    headGroup,
    bodyController,
    bodyMesh,
    bodyMat,
    headMat,
    hornsMat,
    bodyAuraMat,
    mouthPearl,
    whiskersMesh,
    whiskersMat,
    starburst,
    mode,
    phaseOffset,
    startX,
    startZ,
    lastSplashTime: -1,
    headPos: new THREE.Vector3(),
    aheadPos: new THREE.Vector3(),
    dirVec: new THREE.Vector3(),
    rightVec: new THREE.Vector3(),
    upVec: new THREE.Vector3(),
    rotMat: new THREE.Matrix4(),
    worldUp: new THREE.Vector3(0, 1, 0),
  } satisfies IceDragonV2UserData;

  return group;
}

export function updateIceDragonV2Mesh(
  group: THREE.Group,
  life: number,
  maxLife: number,
  dt: number
): IceDragonV2StepResult {
  const data = group.userData.vfx as IceDragonV2UserData | undefined;
  if (!data) {
    return { headX: 0, headY: 1, headZ: 0, diveSplashNow: false, finished: true };
  }

  const prog = Math.min(1, life / Math.max(0.2, maxLife));
  const dissolve = prog > 0.82 ? (prog - 0.82) / 0.18 : 0;

  // Evaluate exact 3D trajectory point & forward look-ahead tangent
  const bankRoll = evalIceDragonPathPoint(
    data.mode,
    prog,
    data.phaseOffset,
    data.startX,
    data.startZ,
    data.headPos
  );
  evalIceDragonPathPoint(
    data.mode,
    prog + 0.016,
    data.phaseOffset,
    data.startX,
    data.startZ,
    data.aheadPos
  );

  // Compute exact gimbal-lock-free 3D Quaternion orientation (X = forward nose, Y = up crest, Z = right)
  data.dirVec.subVectors(data.aheadPos, data.headPos);
  if (data.dirVec.lengthSq() < 1e-6) data.dirVec.set(1, 0, 0);
  else data.dirVec.normalize();

  data.rightVec.crossVectors(data.dirVec, data.worldUp);
  if (data.rightVec.lengthSq() < 1e-5) data.rightVec.set(0, 0, 1);
  else data.rightVec.normalize();
  data.upVec.crossVectors(data.rightVec, data.dirVec).normalize();

  // Apply graceful aerodynamic banking roll around nose forward axis
  const cr = Math.cos(bankRoll);
  const sr = Math.sin(bankRoll);
  const rx = data.rightVec.x * cr + data.upVec.x * sr;
  const ry = data.rightVec.y * cr + data.upVec.y * sr;
  const rz = data.rightVec.z * cr + data.upVec.z * sr;
  const ux = -data.rightVec.x * sr + data.upVec.x * cr;
  const uy = -data.rightVec.y * sr + data.upVec.y * cr;
  const uz = -data.rightVec.z * sr + data.upVec.z * cr;

  data.rightVec.set(rx, ry, rz);
  data.upVec.set(ux, uy, uz);
  data.rotMat.makeBasis(data.dirVec, data.upVec, data.rightVec);

  data.headGroup.position.copy(data.headPos);
  data.headGroup.quaternion.setFromRotationMatrix(data.rotMat);

  // Deform the continuous 1-DC ribbed dragon spine smoothly along the head's real 3D history!
  data.bodyController.updateFromHead(
    data.headPos.x,
    data.headPos.y,
    data.headPos.z,
    bankRoll,
    life
  );

  // Whiskers ripple energetically in the frost wind
  data.whiskersMesh.rotation.y = Math.sin(life * 13 + data.phaseOffset) * 0.14;
  data.whiskersMesh.rotation.z = Math.cos(life * 10 + data.phaseOffset) * 0.08;

  // Detect dramatic ground-graze dive splash (y dips < 0.88m with 0.48s cooldown)
  let diveSplashNow = false;
  if (data.headPos.y < 0.88 && life - data.lastSplashTime > 0.48 && prog > 0.12 && prog < 0.88) {
    data.lastSplashTime = life;
    diveSplashNow = true;
  }

  // Update PBR crystal scale emissive surge, jade horn gleam, coiled aura & smooth end-of-life fade
  const splashPulse = Math.max(0, 1 - (life - data.lastSplashTime) / 0.22);
  data.bodyMat.emissiveIntensity = 0.78 + splashPulse * 1.45;
  data.headMat.emissiveIntensity = 0.85 + splashPulse * 1.65;
  data.hornsMat.emissiveIntensity = 0.7 + splashPulse * 1.1;
  data.mouthPearl.rotation.y += dt * 7.5;
  data.mouthPearl.rotation.x += dt * 4.8;
  data.mouthPearl.scale.setScalar(0.88 + Math.sin(life * 16) * 0.16 + splashPulse * 0.45);
  data.bodyAuraMat.uniforms.uTime.value = life;
  data.bodyAuraMat.uniforms.uDissolve.value = dissolve;
  if (dissolve > 0.05) {
    const sc = Math.max(0.05, 1.0 - dissolve * 0.85);
    data.headGroup.scale.setScalar(sc);
    if (!data.bodyMat.transparent) {
      data.bodyMat.transparent = true;
      data.bodyMat.forceSinglePass = true;
      data.bodyMat.needsUpdate = true;
    }
    data.bodyMat.opacity = Math.max(0.02, 1.0 - dissolve);
  } else {
    data.headGroup.scale.setScalar(1.0);
    if (data.bodyMat.transparent) {
      data.bodyMat.transparent = false;
      data.bodyMat.opacity = 1.0;
      data.bodyMat.needsUpdate = true;
    }
  }
  data.whiskersMat.uniforms.uTime.value = life;
  data.whiskersMat.uniforms.uDissolve.value = dissolve;

  // 2-frame starburst on initial summon or ground-dive splash!
  const burstAmp = Math.max(life < 0.15 ? 1 - life / 0.15 : 0, splashPulse);
  data.starburst.visible = burstAmp > 0.04;
  if (data.starburst.visible) {
    data.starburst.position.copy(data.headPos);
    data.starburst.scale.setScalar(0.55 + burstAmp * 0.95);
    data.starburst.rotation.y += dt * 6.5;
    (data.starburst.material as THREE.MeshBasicMaterial).opacity = burstAmp * 0.94;
  }

  return {
    headX: data.headPos.x,
    headY: data.headPos.y,
    headZ: data.headPos.z,
    diveSplashNow,
    finished: prog >= 1,
  };
}

/**
 * Real-combat driver for our 5-DC Sculpted Continuous 38×14 Ice Dragon V2 inside `Xianxia3DEngine`:
 * Accepts live gameplay `(headX, headY, headZ)` & forward velocity `(dirX, dirY, dirZ)` so
 * collision hitboxes stay 100% locked to gameplay physics while the dragon leaps, dives, banks,
 * and snakes its smooth normal-mapped body in true 3D!
 */
export function updateCombatIceDragonV2Mesh(
  group: THREE.Group,
  headX: number,
  headY: number,
  headZ: number,
  dirX: number,
  dirY: number,
  dirZ: number,
  bankRoll: number,
  life: number,
  maxLife: number,
  dt: number
): boolean {
  const data = group.userData.vfx as IceDragonV2UserData | undefined;
  if (!data) return false;

  const prog = Math.min(1, life / Math.max(0.2, maxLife));
  const dissolve = prog > 0.84 ? (prog - 0.84) / 0.16 : 0;

  data.headPos.set(headX, headY, headZ);
  data.dirVec.set(dirX, dirY, dirZ);
  if (data.dirVec.lengthSq() < 1e-6) data.dirVec.set(1, 0, 0);
  else data.dirVec.normalize();

  data.rightVec.crossVectors(data.dirVec, data.worldUp);
  if (data.rightVec.lengthSq() < 1e-5) data.rightVec.set(0, 0, 1);
  else data.rightVec.normalize();
  data.upVec.crossVectors(data.rightVec, data.dirVec).normalize();

  const cr = Math.cos(bankRoll);
  const sr = Math.sin(bankRoll);
  const rx = data.rightVec.x * cr + data.upVec.x * sr;
  const ry = data.rightVec.y * cr + data.upVec.y * sr;
  const rz = data.rightVec.z * cr + data.upVec.z * sr;
  const ux = -data.rightVec.x * sr + data.upVec.x * cr;
  const uy = -data.rightVec.y * sr + data.upVec.y * cr;
  const uz = -data.rightVec.z * sr + data.upVec.z * cr;

  data.rightVec.set(rx, ry, rz);
  data.upVec.set(ux, uy, uz);
  data.rotMat.makeBasis(data.dirVec, data.upVec, data.rightVec);

  data.headGroup.position.copy(data.headPos);
  data.headGroup.quaternion.setFromRotationMatrix(data.rotMat);

  data.bodyController.updateFromHead(headX, headY, headZ, bankRoll, life);
  data.whiskersMesh.rotation.y = Math.sin(life * 13 + data.phaseOffset) * 0.14;
  data.whiskersMesh.rotation.z = Math.cos(life * 10 + data.phaseOffset) * 0.08;

  let diveSplashNow = false;
  if (headY < 0.88 && life - data.lastSplashTime > 0.52 && prog > 0.1 && prog < 0.88) {
    data.lastSplashTime = life;
    diveSplashNow = true;
  }

  const splashPulse = Math.max(0, 1 - (life - data.lastSplashTime) / 0.22);
  data.bodyMat.emissiveIntensity = 0.78 + splashPulse * 1.45;
  data.headMat.emissiveIntensity = 0.85 + splashPulse * 1.65;
  data.hornsMat.emissiveIntensity = 0.7 + splashPulse * 1.1;
  data.mouthPearl.rotation.y += dt * 7.5;
  data.mouthPearl.rotation.x += dt * 4.8;
  data.mouthPearl.scale.setScalar(0.88 + Math.sin(life * 16) * 0.16 + splashPulse * 0.45);
  data.bodyAuraMat.uniforms.uTime.value = life;
  data.bodyAuraMat.uniforms.uDissolve.value = dissolve;
  if (dissolve > 0.05) {
    data.headGroup.scale.setScalar(Math.max(0.05, 1.0 - dissolve * 0.85));
    if (!data.bodyMat.transparent) {
      data.bodyMat.transparent = true;
      data.bodyMat.forceSinglePass = true;
      data.bodyMat.needsUpdate = true;
    }
    data.bodyMat.opacity = Math.max(0.02, 1.0 - dissolve);
  } else {
    data.headGroup.scale.setScalar(1.0);
    if (data.bodyMat.transparent) {
      data.bodyMat.transparent = false;
      data.bodyMat.opacity = 1.0;
      data.bodyMat.needsUpdate = true;
    }
  }
  data.whiskersMat.uniforms.uTime.value = life;
  data.whiskersMat.uniforms.uDissolve.value = dissolve;

  const burstAmp = Math.max(life < 0.14 ? 1 - life / 0.14 : 0, splashPulse);
  data.starburst.visible = burstAmp > 0.04;
  if (data.starburst.visible) {
    data.starburst.position.copy(data.headPos);
    data.starburst.scale.setScalar(0.55 + burstAmp * 0.95);
    data.starburst.rotation.y += dt * 6.5;
    (data.starburst.material as THREE.MeshBasicMaterial).opacity = burstAmp * 0.94;
  }

  return diveSplashNow;
}
