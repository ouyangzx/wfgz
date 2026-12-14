import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { devourForgeSpell, extractSoulCore, formatSoulCoreLabel } from './ai/spellProvider';
import { sfx } from './audio';
import { ELEMENT_META, doesCounter, getWeaknessElement } from './content/elements';
import {
  BOSS_CATALOG,
  BOSS_SEQUENCE,
  STAGE_CATALOG,
  WAVE_TARGET_LEVELS,
  XP_TABLE,
  getNextStageTeaser,
  getStageSpec,
  getStageWaveSpec,
  pickWeightedArchetype,
} from './content/enemies';
import {
  STAGE_FORK_CATALOG,
  TERRAIN_MECHANIC_SPECS,
  getBossSecretById,
  getEncounterSpec,
  rollRunEncounterSequence,
  rollStageForkChoices,
} from './content/encounters';
import {
  computeCausalDamageMult,
  getCausalTierForCombo,
  getCausalTierLevel,
  getFusionSpec,
  toActiveFusionInfo,
} from './content/fusions';
import { ELEMENTAL_REACTIONS } from './content/reactions';
import {
  BUILTIN_SPELLS,
  SKILL_BRANCHES,
  formatNextMilestone,
  getBranchSpec,
  getLv4Imprint,
  getSpellEvolvedTier,
} from './content/spells';
import {
  BOSS_TARGET_IDX,
  MYRIAD_SWORD_CONFIG,
  NO_TARGET_IDX,
  assignMyriadTargets,
} from './content/swordArchetype';
import { TOWER_CATALOG } from './content/towers';
import { rollUpgrades } from './content/upgrades';
import { AutoMoveOutput, autoPilot } from './core/autoPilot';
import { CAUSAL_RULE_BITS, CausalEventSlot, CausalScheduler } from './core/causalScheduler';
import { spellCodex } from './core/codex';
import { compendium } from './core/compendium';
import { createSeededRng } from './core/seedCodec';
import {
  ElementalFieldEngine,
  FIELD_CENTER_X,
  FIELD_CENTER_Z,
  FIELD_DEPTH,
  FIELD_WIDTH,
  FieldReactionId,
  GeneratingCycleId,
} from './core/elementalField';
import {
  DantianCircuitId,
  DantianCircuitRuntime,
  DantianCircuitSnapshot,
  getDantianCircuitSpec,
} from './core/dantianCircuit';
import {
  DualResonanceBonuses,
  ElementalIcdTracker,
  SEED_BLOOM_CONFIG,
  STRONG_GAUGE_UNITS,
  WEAK_GAUGE_UNITS,
  computeBossShieldDamage,
  computeDualResonanceBonuses,
  computeTrackReactionDamage,
  detectDualElementResonances,
  resolveEnchantPriority,
  slotKeyToIcdIndex,
} from './core/elementalGauge';
import { GameEventBus } from './core/eventBus';
import { feelTelemetry } from './core/feelTelemetry';
import { sectMeta } from './core/sectMeta';
import { MinionSpatialGrid } from './core/spatialGrid';
import { computeScaledCooldown, executeSpellSpec } from './core/spellRegistry';
import {
  ActiveBeastHud,
  ActiveBondInfo,
  ActiveEncounterHud,
  BossSecretCounterId,
  BossSpec,
  CausalFeedEntry,
  CausalSynergyId,
  CausalTierLevel,
  CausalTierSpec,
  CombatContext,
  CoreSlotKey,
  CursedOathId,
  DualResonanceInfo,
  DynamicEncounterId,
  ElementType,
  ElementalReactionSpec,
  EquippedSpellSlot,
  FieldEventHud,
  FusionRecipeId,
  GameHudSnapshot,
  IcdGroup,
  QualityPreset,
  REALM_NAMES,
  MinionBehaviorTag,
  RunMode,
  SkillBranchId,
  SkillBranchSpec,
  SoulCoreInfusion,
  SpellSlotHud,
  SpellSpec,
  SpellTrigger,
  StageForkId,
  StageForkOption,
  TerrainMechanicId,
  TowerKind,
  TrajectoryBehavior,
  TranscensionAffixId,
  UpgradeBuildState,
  UpgradeSpec,
  VictorySummaryInfo,
} from './core/types';
import { VfxBudgetDirector } from './core/vfxBudgetDirector';
import { artifactStore } from './meta/artifacts';
import { BEAST_SPECS } from './meta/beasts';
import {
  BOSS_TRIAL_DURATION_SEC,
  MINE_DURATION_SEC,
  WEEKLY_TRIAL_DURATION_SEC,
  WeeklyTrialSpec,
  dungeonStore,
  getTowerFloorSpec,
  getWeeklyTrialSpec,
} from './meta/dungeons';
import { AllMetaBonuses, computeAllMetaBonuses } from './meta/progression';
import { UpgradeJackpotResult, rollUpgradeJackpot } from './meta/retentionHooks';
import {
  ARENA_BOUNDS,
  BossVisual,
  DioramaHandles,
  HeroVisual,
  TowerVisual,
  buildXianxiaDiorama,
  createBossVisual,
  createHeroVisual,
  createShanhaiMinionAtlasMaterial,
  createTowerVisual,
  setSceneTextureRenderer,
} from './scene';
import {
  DragonRibbonTrail,
  DynamicBeamPool,
  GlowBurstSystem,
  InstancedShockwavePool,
  SwordRibbonSystem,
  TowerLaserVisual,
  TriTowerArrayVisual,
  buildBossTelegraphRings,
  buildFlameVortexMesh,
  buildFrostWaveMesh,
  buildGlacialEruptionMesh,
  buildGrandSwordMesh,
  buildIceDragonMesh,
  buildImpactDecalMesh,
  buildQiNodeMesh,
  buildSkySwordRainMesh,
  buildSwordDomainMesh,
  buildTowerLaserFence,
  buildTreasureChestMesh,
  buildTriTowerArrayMesh,
  createFlyingSwordGeometry,
  disposeVfxObject,
  getCachedFrostIceTexture,
  updateBlackHoleMesh,
  updateFlameVortexMesh,
  updateFrostWaveMesh,
  updateGlacialEruptionMesh,
  updateGrandSwordMesh,
  updateIceDragonMesh,
  updateImpactDecalMesh,
  updateMeteorEffectMesh,
  updateQiNodeMesh,
  updateSkySwordRainMesh,
  updateSwordDomainMesh,
  updateTowerLaserFence,
  updateTreasureChestMesh,
  updateTriTowerArrayMesh,
} from './render/vfx';
import {
  DashGhostInstancedPool,
  InstancedCastSealPool,
  InstancedFlipbookExplosionPool,
  InstancedSlashArcPool,
  createFastMinionIceGeometry,
  createFastMinionIceMaterial,
} from './render/instancedPools';
import {
  QiankunPortalVisual,
  SpiritBeastVisual,
  createPrismMirrorVisual,
} from './render/companionsAndPortals';
import {
  createElementalFieldGroundShaderMaterial,
  createFresnelShieldShaderMaterial,
} from './render/shaders';
import {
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
  updateMeteorSlamV2Mesh,
  updateMyriadSwordArrayMesh,
  updatePantianSealMesh,
  updateReactionBurstV2Mesh,
  updateThunderPillarV2Mesh,
} from './render/vfxRedesigned';
import { computeAtlasUvRect, polishSpriteTexture } from './render/texturePolish';
import { loadSpriteTexture } from './render/textures';
import { analytics } from '../platform/analytics';
import { platform } from '../platform/minigame';

export type { VictorySummaryInfo };

export interface EngineEvents {
  onHudUpdate: (hud: GameHudSnapshot) => void;
  onLevelUpChoices: (
    choices: UpgradeSpec[],
    realmName: string,
    buildState: UpgradeBuildState,
    jackpot?: UpgradeJackpotResult
  ) => void;
  onBranchEvolution?: (slotKey: CoreSlotKey, branches: SkillBranchSpec[]) => void;
  onStageForkChoices?: (choices: StageForkOption[]) => void;
  onVictory?: (info: VictorySummaryInfo) => void;
  onBossAppear: (bossName: string, bossElement: ElementType, weakness: ElementType, traitHint: string) => void;
  onGameOver: (
    kills: number,
    wave: number,
    realmName: string,
    bossKills?: number,
    maxCausalCombo?: number,
    earnedStones?: number
  ) => void;
  onToast: (msg: string) => void;
}

interface ActiveFieldEvent {
  kind: 'qi_node' | 'chest';
  encounterId: DynamicEncounterId;
  x: number;
  z: number;
  vx?: number;
  vz?: number;
  radius: number;
  captureSec: number;
  progress: number;
  timeLeft: number;
  maxTime: number;
  engaged: boolean;
  mesh: THREE.Group;
}

interface Minion {
  alive: boolean;
  archetypeId: string;
  isElite: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  hp: number;
  maxHp: number;
  speed: number;
  scale: number;
  xpValue: number;
  gateDamage: number;
  element: ElementType;
  hitFlash: number;
  freezeTimer: number;
  burnTimer: number;
  shockTimer: number;
  poisonTimer: number;
  conductiveTimer: number;
  fragileTimer: number;
  squash: number;
  spinVel: number;
  rotY: number;
  rotX: number;
  dying: boolean;
  dieTimer: number;
  atlasCol: number;
  atlasRow: number;
  behaviorTag: MinionBehaviorTag | null;
  shellBroken: boolean;
  behaviorTimer: number;
  uvOffsetX: number;
  uvOffsetY: number;
  color: THREE.Color;
  hornColor: THREE.Color;
}

interface BossState {
  alive: boolean;
  spec: BossSpec;
  weakness: ElementType;
  phase: 1 | 2;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  hitFlash: number;
  stunTimer: number;
  burnAntiHealTimer: number;
  attackTimer: number;
  recentHpDmg: number;
  recentShieldDmg: number;
  traitTimer: number;
  isDayPhase: boolean;
  inhaleWindowLeft: number;
  secretCounterHits: number;
  visual: BossVisual;
  fresnelShieldMat: THREE.ShaderMaterial | null;
}

interface ActiveTower {
  kind: TowerKind;
  x: number;
  z: number;
  lifeLeft: number;
  fireTimer: number;
  visual: TowerVisual;
}

interface TowerLaserLink {
  aIdx: number;
  bIdx: number;
  visual: TowerLaserVisual;
  tickTimer: number;
}

interface TriTowerArrayInstance {
  aIdx: number;
  bIdx: number;
  cIdx: number;
  visual: TriTowerArrayVisual;
  tickTimer: number;
  sparkTimer: number;
}

const MAX_PROJ_HITS = 12;

interface Projectile {
  alive: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  speed: number;
  damage: number;
  element: ElementType;
  pierceLeft: number;
  life: number;
  age: number;
  scale: number;
  color: THREE.Color;
  /** Zero-GC fixed ring buffer replacing JS Set<number> */
  hitIds: Int16Array;
  hitIdCount: number;
  trajectory: TrajectoryBehavior;
  returning: boolean;
  triggers: SpellTrigger[];
  isChild: boolean;
  isMega: boolean;
  fireInfused: boolean;
  frostInfused: boolean;
  steamBurstDone: boolean;
  ribbonId: number;
  /** Track S: 0-GC seek_chain 3-stage kinematics & ICD/gauge metadata */
  hoverTimer: number;
  hoverAngle: number;
  hoverRadius: number;
  hoverHeight: number;
  targetIdx: number;
  reseekCount: number;
  bossLoopCount: number;
  bossOrbitTimer: number;
  icdGroup: IcdGroup;
  gaugeUnits: number;
  isRingBurst: boolean;
  prismSplitDone: boolean;
  portalWarped: boolean;
}

interface DebrisShard {
  alive: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  vrx: number;
  vry: number;
  scale: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface XpGem {
  alive: boolean;
  kind: 'xp' | 'orb' | 'seed';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  value: number;
  life: number;
  magnetized: boolean;
}

interface ActiveAreaEffect {
  kind:
    | 'vortex'
    | 'black_hole'
    | 'frost_wave'
    | 'ice_dragon'
    | 'sword_domain'
    | 'meteor'
    | 'impact_decal'
    | 'grand_sword'
    | 'sky_sword_rain'
    | 'glacial_eruption'
    | 'thunder_pillar_v2'
    | 'chakram_wheel'
    | 'ice_comet_lance'
    | 'myriad_array'
    | 'reaction_v2';
  vfxVariant?:
    | 'ancient_furnace'
    | 'fusion_sword_fire'
    | 'armillary_void'
    | 'fusion_sword_ice'
    | 'fusion_ice_thunder'
    | 'absolute_zero'
    | 'pantian_seal'
    | 'black_hole_v2'
    | 'meteor_v2';
  chakramInfused?: ElementType | null;
  x: number;
  z: number;
  baseZ?: number;
  vx: number;
  vz: number;
  radius: number;
  damage: number;
  element: ElementType;
  life: number;
  maxLife: number;
  tickTimer: number;
  trailTimer?: number;
  vfxTimer?: number;
  level?: number;
  branch?: SkillBranchId;
  phaseOffset?: number;
  frostDuration?: number;
  meteorTimer?: number;
  angle?: number;
  primaryHex?: number;
  hitSet?: Set<number>;
  bossErupted?: boolean;
  mesh: THREE.Object3D;
  segments?: THREE.Object3D[];
  dragonRibbon?: DragonRibbonTrail;
  triggers: SpellTrigger[];
  triggered?: boolean;
  empowered?: boolean; // e.g., Black Hole devoured a Fire Tornado!
}

interface CorpseBomb {
  x: number;
  z: number;
  delay: number;
  damage: number;
  element: ElementType;
  depth: number;
}

const REACTION_BY_ID = new Map<string, ElementalReactionSpec>(
  ELEMENTAL_REACTIONS.map((spec) => [spec.id, spec])
);

interface BossTelegraph {
  x: number;
  z: number;
  radius: number;
  timer: number;
  duration: number;
  outerRing: THREE.Mesh;
  fillDisc: THREE.Mesh;
}

interface FloatingPop {
  worldX: number;
  worldY: number;
  worldZ: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
  vy: number;
  tier: 'normal' | 'reaction' | 'synergy' | 'boss_counter';
  createdAt: number;
  cachedWidth: number;
  numValue?: number;
  reactionKey?: string;
  reactionCount?: number;
}

interface ProjectedPop {
  pop: FloatingPop;
  sx: number;
  sy: number;
  alpha: number;
  elastic: number;
  fontSize: number;
}

const MAX_MINIONS = 600;
const MAX_DEBRIS = 520;
const MAX_XP = 420;
const MAX_PROJECTILES = 340;
const MAX_ACTIVE_TOWERS = 5;

function distPointToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 0.001) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  return Math.hypot(px - (ax + t * abx), pz - (az + t * abz));
}

function projectileHasHit(p: Projectile, id: number): boolean {
  const n = p.hitIdCount;
  const arr = p.hitIds;
  for (let i = 0; i < n; i++) {
    if (arr[i] === id) return true;
  }
  return false;
}

function projectileMarkHit(p: Projectile, id: number): void {
  if (p.hitIdCount < MAX_PROJ_HITS) {
    p.hitIds[p.hitIdCount++] = id;
  } else {
    p.hitIds[p.hitIdCount - 1] = id;
  }
}

function projectileRemoveHit(p: Projectile, id: number): void {
  for (let i = p.hitIdCount - 1; i >= 0; i--) {
    if (p.hitIds[i] === id) {
      p.hitIdCount--;
      p.hitIds[i] = p.hitIds[p.hitIdCount];
    }
  }
}

function reactionIdToRuleBit(reactionId: string): number {
  switch (reactionId) {
    case 'superconduct_shatter':
      return CAUSAL_RULE_BITS.SUPERCONDUCT;
    case 'ice_shatter':
      return CAUSAL_RULE_BITS.ICE_SHATTER;
    case 'vaporize_melt':
      return CAUSAL_RULE_BITS.VAPORIZE;
    case 'thunder_overload':
      return CAUSAL_RULE_BITS.OVERLOAD;
    case 'magma_quake':
      return CAUSAL_RULE_BITS.MAGMA_QUAKE;
    case 'plague_detonate':
      return CAUSAL_RULE_BITS.PLAGUE_DETONATE;
    case 'wood_water_bloom':
      return CAUSAL_RULE_BITS.WOOD_WATER_BLOOM;
    default:
      return 0;
  }
}

const XP_COLOR_NORMAL = new THREE.Color(0x5ce1e6);
const XP_COLOR_ORB = new THREE.Color(0xfde047);
const XP_COLOR_SEED = new THREE.Color(0x4ade80);

function writeMatrixY(
  arr: Float32Array | ArrayLike<number>,
  slot: number,
  x: number,
  y: number,
  z: number,
  rotY: number,
  sx: number,
  sy: number,
  sz: number
): void {
  const out = arr as Float32Array;
  const o = slot << 4;
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  out[o] = c * sx;
  out[o + 1] = 0;
  out[o + 2] = -s * sx;
  out[o + 3] = 0;
  out[o + 4] = 0;
  out[o + 5] = sy;
  out[o + 6] = 0;
  out[o + 7] = 0;
  out[o + 8] = s * sz;
  out[o + 9] = 0;
  out[o + 10] = c * sz;
  out[o + 11] = 0;
  out[o + 12] = x;
  out[o + 13] = y;
  out[o + 14] = z;
  out[o + 15] = 1;
}

function writeMatrixZ(
  arr: Float32Array | ArrayLike<number>,
  slot: number,
  x: number,
  y: number,
  z: number,
  rotZ: number,
  sx: number,
  sy: number,
  sz: number
): void {
  const out = arr as Float32Array;
  const o = slot << 4;
  const c = Math.cos(rotZ);
  const s = Math.sin(rotZ);
  out[o] = c * sx;
  out[o + 1] = s * sx;
  out[o + 2] = 0;
  out[o + 3] = 0;
  out[o + 4] = -s * sy;
  out[o + 5] = c * sy;
  out[o + 6] = 0;
  out[o + 7] = 0;
  out[o + 8] = 0;
  out[o + 9] = 0;
  out[o + 10] = sz;
  out[o + 11] = 0;
  out[o + 12] = x;
  out[o + 13] = y;
  out[o + 14] = z;
  out[o + 15] = 1;
}

function writeMatrixScaleOnly(
  arr: Float32Array | ArrayLike<number>,
  slot: number,
  x: number,
  y: number,
  z: number,
  s: number
): void {
  const out = arr as Float32Array;
  const o = slot << 4;
  out[o] = s;
  out[o + 1] = 0;
  out[o + 2] = 0;
  out[o + 3] = 0;
  out[o + 4] = 0;
  out[o + 5] = s;
  out[o + 6] = 0;
  out[o + 7] = 0;
  out[o + 8] = 0;
  out[o + 9] = 0;
  out[o + 10] = s;
  out[o + 11] = 0;
  out[o + 12] = x;
  out[o + 13] = y;
  out[o + 14] = z;
  out[o + 15] = 1;
}

function writeMatrixXY(
  arr: Float32Array | ArrayLike<number>,
  slot: number,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  s: number
): void {
  const out = arr as Float32Array;
  const o = slot << 4;
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  out[o] = cy * s;
  out[o + 1] = sx * sy * s;
  out[o + 2] = -cx * sy * s;
  out[o + 3] = 0;
  out[o + 4] = 0;
  out[o + 5] = cx * s;
  out[o + 6] = sx * s;
  out[o + 7] = 0;
  out[o + 8] = sy * s;
  out[o + 9] = -sx * cy * s;
  out[o + 10] = cx * cy * s;
  out[o + 11] = 0;
  out[o + 12] = x;
  out[o + 13] = y;
  out[o + 14] = z;
  out[o + 15] = 1;
}

export class Xianxia3DEngine {
  public readonly bus = new GameEventBus();

  private hudCanvas: HTMLCanvasElement;
  private hudCtx: CanvasRenderingContext2D;
  private events: EngineEvents;

  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private baseCamPos = new THREE.Vector3(-6.2, 41.5, 34.5);
  private camLookAt = new THREE.Vector3(-0.6, 0.2, 0.4);
  private diorama: DioramaHandles;
  private heroVisual: HeroVisual;

  private minionSpriteMesh: THREE.InstancedMesh;
  private minionUvOffsets: Float32Array;
  private minionTints: Float32Array;
  private minionFlashes: Float32Array;
  private minionSquashes: Float32Array;
  private minionUvAttr: THREE.InstancedBufferAttribute;
  private minionTintAttr: THREE.InstancedBufferAttribute;
  private minionFlashAttr: THREE.InstancedBufferAttribute;
  private minionSquashAttr: THREE.InstancedBufferAttribute;
  private minionShadowMesh: THREE.InstancedMesh;
  private minionIceMesh: THREE.InstancedMesh;
  private minionIceMat: THREE.ShaderMaterial;
  private debrisMesh: THREE.InstancedMesh;
  private xpMesh: THREE.InstancedMesh;
  private projMesh: THREE.InstancedMesh;
  private glowBursts: GlowBurstSystem;
  private slashArcs: InstancedSlashArcPool;
  private flipbookExplosions: InstancedFlipbookExplosionPool;
  private swordRibbons: SwordRibbonSystem;
  private castSeals: InstancedCastSealPool;
  private dashGhosts: DashGhostInstancedPool;
  private beamPool: DynamicBeamPool;
  private shockwavePool: InstancedShockwavePool;
  private beastVisual: SpiritBeastVisual;
  private portalVisual: QiankunPortalVisual;
  private elementalField = new ElementalFieldEngine();
  private dantianCircuit = new DantianCircuitRuntime();
  private vfxBudget = new VfxBudgetDirector();
  private icdTracker = new ElementalIcdTracker();
  private causalScheduler = new CausalScheduler();
  private fieldGroundMesh: THREE.Mesh;
  private fieldGroundMat: THREE.ShaderMaterial;
  private heroDomainSparkTimer = 0;

  // Compact packing previous active counts (skip GPU buffer upload when idle!)
  private prevMinionCount = -1;
  private prevIceCount = -1;
  private prevDebrisCount = -1;
  private prevXpCount = -1;
  private prevProjCount = -1;
  private readonly hudNormalItems: ProjectedPop[] = [];
  private readonly hudPillItems: ProjectedPop[] = [];
  private readonly projectedPopPool: ProjectedPop[] = [];

  private minions: Minion[] = [];
  private minionGrid = new MinionSpatialGrid(MAX_MINIONS, 3.5, -24, 34, -16, 16);
  private debris: DebrisShard[] = [];
  private xpGems: XpGem[] = [];
  private projectiles: Projectile[] = [];
  private areaEffects: ActiveAreaEffect[] = [];
  private corpseBombs: CorpseBomb[] = [];
  private telegraphs: BossTelegraph[] = [];
  private fieldEvents: ActiveFieldEvent[] = [];
  private towers: ActiveTower[] = [];
  private towerLinks: TowerLaserLink[] = [];
  private triTowerArrays: TriTowerArrayInstance[] = [];
  private pops: FloatingPop[] = [];

  private projVec = new THREE.Vector3();

  // Hero & Sanctuary State
  private heroX = -11.5;
  private heroZ = 0;
  private heroVx = 0;
  private heroVz = 0;
  private heroFacingX = 1;
  private heroHp = 100;
  private heroMaxHp = 100;
  private gateHp = 100;
  private gateMaxHp = 100;
  private gateFlash = 0;
  private heroInvuln = 0;
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashDirX = 1;
  private dashDirZ = 0;
  private dashStartX = 0;
  private dashStartZ = 0;
  private dashGhostAccum = 0;
  private dashElement: ElementType | null = null;
  private perfectDashBuffLeft = 0;
  private perfectDashTriggeredThisDash = false;
  private inDomainBuff = false;

  // Progression, Stage, Dungeon & Exploration State
  private currentStageId = STAGE_CATALOG[0].id;
  private runMode: RunMode = 'stage';
  private dungeonTimerLeft = 0;
  private towerFloor = 0;
  private towerElitesToSpawn = 0;
  private towerElitesKilled = 0;
  private towerBossSpawned = false;
  private terrainTimer = 6.5;
  private terrainAnnounced = false;
  private activeTerrainMechanic: TerrainMechanicId = 'none';
  private runEncounterQueue: DynamicEncounterId[] = [];
  private stageForkOffered = false;
  private activeForkLabel: string | null = null;
  private forkDensityMult = 1.0;
  private forkStoneMult = 1.0;
  private forkFusionWeightMult = 1.0;
  private thunderPylonHasteLeft = 0;
  private bossSecretTriggeredThisBoss = false;
  private bossPerfectDashCount = 0;
  private bossSuperconductHits = 0;
  private lastBossCtx: { bossId?: string; bossName?: string; bossHpPctLeft?: number } = {};
  private ultKillsAccum = 0;
  private pendingDoubleLevelJackpot = false;
  private pendingChestJackpotBonusCards: UpgradeSpec[] = [];
  private pendingChestJackpotExtraRolls = 0;
  private activeRollForceHighRarity = false;
  // Round 14: Guardian Spirit Beast, Space-Geometry Portals & Competitive Trials
  private beastCooldownLeft = 0;
  private beastReadyFlashLeft = 0;
  private readonly beastPosScratch = { x: 0, y: 2, z: 0 };
  private portalsUnlocked = false;
  private readonly portalEntryX = -3.2;
  private readonly portalEntryZ = 0;
  private readonly portalExitX = 10.5;
  private readonly portalExitZ = -3.8;
  private bossTrialDamage = 0;
  private weeklySpec: WeeklyTrialSpec | null = null;
  private weeklyRng: (() => number) | null = null;
  private weeklyAffixLabels: string[] = [];
  private weeklyBossSpawned = false;
  private unsubFeelTelemetry: (() => void) | null = null;
  private endlessMode = false;
  private onTitleScreen = false;
  private level = 1;
  private xp = 0;
  private xpNext = XP_TABLE[0];
  private kills = 0;
  private wave = 1;
  private waveTimer = 0;
  private spawnAccum = 0;
  private burstTimer = 10.0;
  private boss: BossState | null = null;
  private bossSpawnedForWave = 0;
  private waveEliteSpawned = 0;
  private waveQiNodeSpawned = 0;
  private globalDamageMult = 1.0;

  // Ultimate Charge, Branch Evolution, Fusions & Cursed Oaths
  private ultimateCharge = 0;
  private ultimateActiveLeft = 0;
  private pendingBranchQueue: CoreSlotKey[] = [];
  private activeFusions = new Set<FusionRecipeId>();
  private synergyCounts: Partial<Record<CausalSynergyId, number>> = {};
  private triTowerActivated = false;
  private shieldBreakMult = 1.0;
  private towerSealed = false;
  private activeOaths: CursedOathId[] = [];
  private oathTags: string[] = [];
  private oathRadiusMult = 1.0;
  private oathCdMult = 1.0;
  private oathLastStand = false;
  // Lv.4 Causal Imprints & 4-Tier Heavenly Phenomenon runtime timers
  private lv4SwordCdRefundAt = -10;
  private lv4LightningVolleyCd = 0;
  private lv4VortexBurnCounter = 0;
  private causalTierReached: CausalTierLevel = 0;
  private omniscientElementLeft = 0;
  private omniscientElement: ElementType | null = null;
  private fusionSuperconductTimer = 0;
  private bossGateShieldGrace = 0;
  // Track S 「万剑归宗」 & Track P Dual-Elemental Resonance state
  private myriadEchoEnabled = false;
  private myriadVolleyIndex = 0;
  private readonly myriadTargetScratch = new Int16Array(32);
  private myriadAssignedCursor = 0;
  private myriadAssignedTotal = 0;
  private dualResonances: DualResonanceInfo[] = [];
  private readonly dualResonanceBonuses: DualResonanceBonuses = {
    critBonus: 0,
    armorPenBonus: 0,
    damageMult: 1,
    burnDurationBonus: 0,
    frozenCritDmgBonus: 0,
    iceSlowBonus: 0,
    reactionExtraOrbs: 0,
    reactionCdRefundSec: 0,
    ultChargeMult: 1,
  };

  // Equipped Spells & Towers
  private spellSlots: EquippedSpellSlot[] = [];
  private customSpell: SpellSpec | null = null;
  private freeForgesLeft = 1;
  private orbitSwordCount = 4;
  private orbitAngle = 0;
  private orbitHitCooldown = new Map<number, number>();
  private towerCharges = 2;
  private selectedTowerKind: TowerKind = 'thunder_pagoda';
  private unlockedTowers: TowerKind[] = ['thunder_pagoda'];
  private pickedUpgradeIds: string[] = [];
  private freeRerollsLeft = 2;

  // Causal Combo, Synergies & Build Mastery State
  private causalCombo = 0;
  private causalDecayTimer = 0;
  private totalCausalCount = 0;
  private causalFeed: CausalFeedEntry[] = [];
  private causalFeedSeq = 0;
  private lastCausalPopAt = new Map<CausalSynergyId, number>();
  private lastCausalById = new Map<CausalSynergyId, number>();
  private lastCausalGlobalAt = -10;
  private lastEnlightenmentAt = -10;
  private orbitFireTimer = 0;
  private orbitFireMastery = false;
  private orbitFireVisualLit = false;
  private causalCdRefundSec = 0;
  private domainEchoMastery = false;
  private triTowerMastery = false;
  private swordFrostResonance = false;
  private maxCorpseDepth = 3;
  private reactionDamageMult = 1.0;
  private realmCdMult = 1.0;
  private towerDurationMult = 1.0;
  private towerAssistCooldown = 0;
  private appliedMetaBonuses: AllMetaBonuses = { ...computeAllMetaBonuses() };
  private gateShieldBlocksLeft = 0;
  private autoPilotEnabled = false;
  private readonly autoMoveScratch: AutoMoveOutput = {
    dx: 0,
    dz: 0,
    shouldDash: false,
    active: false,
    intent: 'manual',
  };
  private unsubMemoryWarning: (() => void) | null = null;
  private runStartElapsed = 0;
  private bossSpawnElapsed = 0;
  private bossKillsThisRun = 0;
  private maxCausalComboThisRun = 0;
  private qualityPreset: QualityPreset = 'high';

  // Controls
  private keys = new Set<string>();
  private joystick = {
    active: false,
    pointerId: -1,
    originX: 0,
    originY: 0,
    currX: 0,
    currY: 0,
    dx: 0,
    dz: 0,
  };

  // Loop & Juice
  private rafId = 0;
  private lastTs = 0;
  private elapsed = 0;
  private paused = false;
  private ended = false;
  private speed2x = false;
  private hitStopTimer = 0;
  private shakeTimer = 0;
  private shakeMag = 0;
  private hudSyncTimer = 0;
  private perfSampleTimer = 0;
  private perfFrameCount = 0;
  private perfFrameMsAccum = 0;
  private frameMsRing = new Float32Array(60);
  private frameMsRingIdx = 0;
  private frameMsRingFilled = 0;
  private frameMsSorted = new Float32Array(60);
  private perfStats = { fps: 60, frameMs: 16.6, p99FrameMs: 16.6, drawCalls: 0, triangles: 0, activeFieldCells: 0 };
  private dpr = 1;
  private viewW = 1280;
  private viewH = 720;

  constructor(
    glCanvas: HTMLCanvasElement,
    hudCanvas: HTMLCanvasElement,
    events: EngineEvents,
    autoStart = false
  ) {
    this.hudCanvas = hudCanvas;
    const hctx = hudCanvas.getContext('2d');
    if (!hctx) throw new Error('2D HUD canvas context unavailable');
    this.hudCtx = hctx;
    this.events = events;

    this.renderer = new THREE.WebGLRenderer({
      canvas: glCanvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.info.autoReset = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.5, 180);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.camLookAt);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(1280 * 0.5)), Math.max(1, Math.floor(720 * 0.5))),
      0.36,
      0.34,
      0.85
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    setSceneTextureRenderer(this.renderer);
    this.diorama = buildXianxiaDiorama(this.scene, this.renderer);
    this.heroVisual = createHeroVisual();
    this.heroVisual.root.position.set(this.heroX, 0, this.heroZ);
    this.scene.add(this.heroVisual.root);

    // Single-Drawcall 600-Minion HD-2D Illustrated Billboard Sprite Swarm (4x2 Shan Hai Jing atlas)
    const minionQuadGeo = new THREE.PlaneGeometry(1, 1);
    minionQuadGeo.translate(0, 0.5, 0);
    this.minionUvOffsets = new Float32Array(MAX_MINIONS * 2);
    this.minionTints = new Float32Array(MAX_MINIONS * 3);
    this.minionFlashes = new Float32Array(MAX_MINIONS);
    this.minionSquashes = new Float32Array(MAX_MINIONS * 2);
    this.minionUvAttr = new THREE.InstancedBufferAttribute(this.minionUvOffsets, 2);
    this.minionUvAttr.setUsage(THREE.DynamicDrawUsage);
    this.minionTintAttr = new THREE.InstancedBufferAttribute(this.minionTints, 3);
    this.minionTintAttr.setUsage(THREE.DynamicDrawUsage);
    this.minionFlashAttr = new THREE.InstancedBufferAttribute(this.minionFlashes, 1);
    this.minionFlashAttr.setUsage(THREE.DynamicDrawUsage);
    this.minionSquashAttr = new THREE.InstancedBufferAttribute(this.minionSquashes, 2);
    this.minionSquashAttr.setUsage(THREE.DynamicDrawUsage);
    minionQuadGeo.setAttribute('aUvOffset', this.minionUvAttr);
    minionQuadGeo.setAttribute('aTint', this.minionTintAttr);
    minionQuadGeo.setAttribute('aFlash', this.minionFlashAttr);
    minionQuadGeo.setAttribute('aSquash', this.minionSquashAttr);

    const minionAtlasTex = polishSpriteTexture(
      loadSpriteTexture('./assets/sprites/minions_atlas.png'),
      this.renderer
    );
    const minionSpriteMat = createShanhaiMinionAtlasMaterial(minionAtlasTex);
    this.minionSpriteMesh = new THREE.InstancedMesh(minionQuadGeo, minionSpriteMat, MAX_MINIONS);
    this.minionSpriteMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.minionSpriteMesh.frustumCulled = false;
    this.scene.add(this.minionSpriteMesh);

    const shadowGeo = new THREE.CircleGeometry(0.52, 10);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x050b0e,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    this.minionShadowMesh = new THREE.InstancedMesh(shadowGeo, shadowMat, MAX_MINIONS);
    this.minionShadowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.minionShadowMesh);

    // Lightweight 8-face Minion Ice Cages (-90% vertices, 0 heavy SDF loops -> 60 FPS on mobile!)
    const iceBoxGeo = createFastMinionIceGeometry();
    this.minionIceMat = createFastMinionIceMaterial(0x7ef9ff);
    this.minionIceMat.uniforms.uOpacity.value = 0.78;
    this.minionIceMesh = new THREE.InstancedMesh(iceBoxGeo, this.minionIceMat, MAX_MINIONS);
    this.minionIceMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.minionIceMesh.count = 0;
    this.scene.add(this.minionIceMesh);

    const debrisGeo = new THREE.TetrahedronGeometry(0.24, 0);
    const debrisMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.debrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, MAX_DEBRIS);
    this.debrisMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.debrisMesh.count = 0;
    this.scene.add(this.debrisMesh);

    const xpGeo = new THREE.OctahedronGeometry(0.26, 0);
    const xpMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.xpMesh = new THREE.InstancedMesh(xpGeo, xpMat, MAX_XP);
    this.xpMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.xpMesh.count = 0;
    this.scene.add(this.xpMesh);

    const projGeo = createFlyingSwordGeometry();
    const projMat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
    this.projMesh = new THREE.InstancedMesh(projGeo, projMat, MAX_PROJECTILES);
    this.projMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.projMesh.count = 0;
    this.scene.add(this.projMesh);

    this.glowBursts = new GlowBurstSystem(this.dpr);
    this.scene.add(this.glowBursts.points);
    // Single-DC Instanced VFX Pools (66 DC -> 4 DC!)
    this.slashArcs = new InstancedSlashArcPool(this.scene, 28);
    this.flipbookExplosions = new InstancedFlipbookExplosionPool(this.scene, 26);
    this.swordRibbons = new SwordRibbonSystem();
    this.scene.add(this.swordRibbons.mesh);
    this.castSeals = new InstancedCastSealPool(this.scene, 12);
    this.dashGhosts = new DashGhostInstancedPool(this.scene, 16);
    this.beamPool = new DynamicBeamPool();
    this.scene.add(this.beamPool.mesh);
    this.shockwavePool = new InstancedShockwavePool();
    this.scene.add(this.shockwavePool.mesh);
    this.beastVisual = new SpiritBeastVisual(this.scene);
    this.portalVisual = new QiankunPortalVisual(this.scene);

    // Single-DrawCall 288-cell GPU Seven-Element Spirit Field Ground Overlay 2.0 (Layer A + Layer B = 1 DC!)
    this.fieldGroundMat = createElementalFieldGroundShaderMaterial(
      this.elementalField.texture,
      getCachedFrostIceTexture(),
      this.elementalField.textureB
    );
    const fieldGeo = new THREE.PlaneGeometry(FIELD_WIDTH, FIELD_DEPTH);
    this.fieldGroundMesh = new THREE.Mesh(fieldGeo, this.fieldGroundMat);
    this.fieldGroundMesh.rotation.x = -Math.PI / 2;
    this.fieldGroundMesh.position.set(FIELD_CENTER_X, 0.068, FIELD_CENTER_Z);
    this.fieldGroundMesh.renderOrder = 3;
    this.scene.add(this.fieldGroundMesh);

    this.initPools();
    this.unsubFeelTelemetry = feelTelemetry.attachToBus(this.bus);
    const savedQuality = platform.getStorage<string>('wanfa_quality_preset', 'high');
    this.qualityPreset = savedQuality === 'eco' || savedQuality === 'medium' ? savedQuality : 'high';
    this.applyQualitySettings(false);
    this.resize();
    this.bindInputs();
    this.unsubMemoryWarning = platform.onMemoryWarning(() => {
      if (this.qualityPreset !== 'eco') {
        this.setQualityPreset('eco');
        this.events.onToast('📱 检测到内存偏紧，已自动切至「省电画质」保障流畅运行！');
      }
    });

    if (autoStart) {
      this.startStage(this.currentStageId);
    } else {
      this.onTitleScreen = true;
      this.paused = true;
      this.ended = false;
      this.orbitSwordCount = 2;
      this.syncOrbitSwords();
      this.spellSlots = [
        this.makeSlot('sword', this.cloneSpec(BUILTIN_SPELLS.sword), 0.15, true),
        this.makeSlot('ice', this.cloneSpec(BUILTIN_SPELLS.ice), 0.85, false),
        this.makeSlot('lightning', this.cloneSpec(BUILTIN_SPELLS.lightning), 1.6, false),
        this.makeSlot('vortex', this.cloneSpec(BUILTIN_SPELLS.vortex), 2.4, false),
      ];
      this.pushHud();
    }

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private initPools(): void {
    this.minions = Array.from({ length: MAX_MINIONS }, () => ({
      alive: false,
      archetypeId: 'crimson_imp',
      isElite: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      hp: 0,
      maxHp: 1,
      speed: 2,
      scale: 0.6,
      xpValue: 2,
      gateDamage: 3,
      element: 'fire',
      hitFlash: 0,
      freezeTimer: 0,
      burnTimer: 0,
      shockTimer: 0,
      poisonTimer: 0,
      conductiveTimer: 0,
      fragileTimer: 0,
      squash: 1,
      spinVel: 0,
      rotY: 0,
      rotX: 0,
      dying: false,
      dieTimer: 0,
      atlasCol: 0,
      atlasRow: 0,
      behaviorTag: null,
      shellBroken: false,
      behaviorTimer: 0,
      uvOffsetX: 0.008,
      uvOffsetY: 0.508,
      color: new THREE.Color(0xb91c1c),
      hornColor: new THREE.Color(0xffa94d),
    }));

    this.debris = Array.from({ length: MAX_DEBRIS }, () => ({
      alive: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      vrx: 0,
      vry: 0,
      scale: 1,
      life: 0,
      maxLife: 0.6,
      color: new THREE.Color(0xffffff),
    }));

    this.xpGems = Array.from({ length: MAX_XP }, () => ({
      alive: false,
      kind: 'xp' as const,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      value: 2,
      life: 0,
      magnetized: false,
    }));

    this.projectiles = Array.from({ length: MAX_PROJECTILES }, () => ({
      alive: false,
      x: 0,
      y: 1.0,
      z: 0,
      vx: 0,
      vz: 0,
      speed: 30,
      damage: 20,
      element: 'metal',
      pierceLeft: 2,
      life: 0,
      age: 0,
      scale: 1,
      color: new THREE.Color(0xffdf6b),
      hitIds: new Int16Array(MAX_PROJ_HITS),
      hitIdCount: 0,
      trajectory: 'straight',
      returning: false,
      triggers: [],
      isChild: false,
      isMega: false,
      fireInfused: false,
      frostInfused: false,
      steamBurstDone: false,
      ribbonId: -1,
      hoverTimer: 0,
      hoverAngle: 0,
      hoverRadius: 2.5,
      hoverHeight: 2.0,
      targetIdx: NO_TARGET_IDX,
      reseekCount: 0,
      bossLoopCount: 0,
      bossOrbitTimer: 0,
      icdGroup: 'standard_3hit',
      gaugeUnits: WEAK_GAUGE_UNITS,
      isRingBurst: false,
      prismSplitDone: false,
      portalWarped: false,
    }));
  }

  public getCurrentStageId(): string {
    return this.currentStageId;
  }

  public getRunMode(): RunMode {
    return this.runMode;
  }

  public getTowerFloor(): number {
    return this.towerFloor;
  }

  public getLastBossContext(): { bossId?: string; bossName?: string; bossHpPctLeft?: number } {
    if (this.boss && this.boss.alive) {
      return {
        bossId: this.boss.spec.id,
        bossName: this.boss.spec.name,
        bossHpPctLeft: Math.max(0, this.boss.hp / Math.max(1, this.boss.maxHp)),
      };
    }
    return { ...this.lastBossCtx };
  }

  public startStage(stageId: string): void {
    this.runMode = 'stage';
    this.towerFloor = 0;
    this.dungeonTimerLeft = 0;
    this.currentStageId = getStageSpec(stageId).id;
    this.endlessMode = false;
    this.onTitleScreen = false;
    this.startNewRun();
  }

  public startDungeon(mode: 'mine' | 'tower' | 'boss_trial' | 'weekly_trial', floor?: number): void {
    this.runMode = mode;
    this.endlessMode = false;
    this.onTitleScreen = false;
    if (mode === 'tower') {
      const snap = dungeonStore.getSnapshot();
      this.towerFloor = Math.max(1, Math.floor(floor ?? snap.towerNextFloor));
      const spec = getTowerFloorSpec(this.towerFloor);
      this.dungeonTimerLeft = spec.durationSec;
    } else if (mode === 'boss_trial') {
      this.towerFloor = 0;
      this.dungeonTimerLeft = BOSS_TRIAL_DURATION_SEC;
    } else if (mode === 'weekly_trial') {
      this.towerFloor = 0;
      this.weeklySpec = getWeeklyTrialSpec();
      this.dungeonTimerLeft = WEEKLY_TRIAL_DURATION_SEC;
    } else {
      this.towerFloor = 0;
      this.dungeonTimerLeft = MINE_DURATION_SEC;
    }
    this.startNewRun();
  }

  public applyStageFork(forkId: StageForkId): void {
    const opt = STAGE_FORK_CATALOG[forkId];
    if (!opt) {
      this.paused = false;
      this.pushHud();
      return;
    }
    this.activeForkLabel = `${opt.icon} ${opt.name}`;
    this.forkDensityMult = opt.enemyDensityMult;
    this.forkStoneMult = opt.stoneRewardMult;
    this.forkFusionWeightMult = opt.fusionWeightMult ?? 1.0;
    feelTelemetry.recordForkChoice(Boolean(opt.isMystery));

    sfx.playBreakthrough();
    platform.vibrate('medium');
    this.spawnShockwave(this.heroX, this.heroZ, 8.2, 0xfde047);
    this.addPop(this.heroX, 3.6, this.heroZ, `${opt.icon} 择路【${opt.name}】!`, opt.accent, 1.3, 'synergy');
    this.events.onToast(`${opt.icon} 已踏入【${opt.name}】：${opt.benefit}`);

    if (opt.grantFreeTowers && !this.towerSealed) {
      this.deployTowerAt('thunder_pagoda', this.heroX + 3.2, this.heroZ);
    }
    if (opt.spawnEncounterId) {
      this.spawnEncounter(opt.spawnEncounterId, 4 + Math.random() * 8, (Math.random() - 0.5) * 10);
    }
    this.paused = false;
    this.pushHud();
  }

  public continueEndless(): void {
    if (!this.ended || this.runMode !== 'stage') return;
    this.endlessMode = true;
    this.ended = false;
    this.paused = false;
    this.wave += 1;
    this.waveTimer = 0;
    this.waveEliteSpawned = 0;
    this.waveQiNodeSpawned = 0;
    this.heroHp = Math.min(this.heroMaxHp, this.heroHp + Math.round(this.heroMaxHp * 0.35));
    this.gateHp = Math.min(this.gateMaxHp, this.gateHp + Math.round(this.gateMaxHp * 0.35));
    platform.setKeepScreenOn(true);
    feelTelemetry.resumeEndless();
    sfx.playBreakthrough();
    this.addPop(this.heroX, 3.6, this.heroZ, '🔥 无尽试炼开启 · 妖潮倍增!', '#fb923c', 1.32, 'synergy');
    this.events.onToast('🔥 无尽试炼已开启！全图大妖轮番登场，挑战极限波次！');
    this.pushHud();
  }

  public startNewRun(): void {
    this.onTitleScreen = false;
    this.endlessMode = false;
    this.clearDynamicMeshes();
    this.minions.forEach((m) => (m.alive = false));
    this.debris.forEach((d) => (d.alive = false));
    this.xpGems.forEach((g) => {
      g.alive = false;
      g.kind = 'xp';
      g.magnetized = false;
    });
    this.projectiles.forEach((p) => {
      p.alive = false;
      p.ribbonId = -1;
      p.hitIdCount = 0;
      p.hoverTimer = 0;
      p.bossOrbitTimer = 0;
      p.prismSplitDone = false;
      p.portalWarped = false;
    });
    this.corpseBombs = [];
    this.pops = [];
    this.orbitHitCooldown.clear();
    this.hitStopTimer = 0;
    this.shakeTimer = 0;
    this.shakeMag = 0;

    const mb = { ...computeAllMetaBonuses() };
    this.appliedMetaBonuses = mb;
    this.gateShieldBlocksLeft = mb.gateShieldBlocks;
    this.bossGateShieldGrace = 0;
    this.runStartElapsed = this.elapsed;
    this.bossSpawnElapsed = this.elapsed;
    autoPilot.reset();
    platform.setKeepScreenOn(true);

    this.heroX = -11.5;
    this.heroZ = 0;
    this.heroVx = 0;
    this.heroVz = 0;
    this.heroMaxHp = 100 + mb.bonusMaxHp;
    this.heroHp = this.heroMaxHp;
    this.gateMaxHp = 100 + mb.bonusMaxHp;
    this.gateHp = this.gateMaxHp;
    this.gateFlash = 0;
    this.heroInvuln = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.dashElement = null;
    this.perfectDashBuffLeft = 0;
    this.perfectDashTriggeredThisDash = false;
    this.inDomainBuff = false;

    this.level = 1;
    this.xp = 0;
    this.xpNext = XP_TABLE[0];
    this.kills = 0;
    this.bossKillsThisRun = 0;
    this.maxCausalComboThisRun = 0;
    this.wave = 1;
    this.waveTimer = 0;
    this.spawnAccum = 0;
    this.burstTimer = 11.0;
    this.bossSpawnedForWave = 0;
    this.waveEliteSpawned = 0;
    this.waveQiNodeSpawned = 0;
    this.globalDamageMult = mb.damageMult;

    this.ultimateCharge = Math.min(100, Math.max(0, mb.startingUltCharge));
    this.ultimateActiveLeft = 0;
    this.pendingBranchQueue = [];
    this.activeFusions.clear();
    this.synergyCounts = {};
    this.triTowerActivated = false;
    this.shieldBreakMult = 1.0;
    this.lv4SwordCdRefundAt = -10;
    this.lv4LightningVolleyCd = 0;
    this.lv4VortexBurnCounter = 0;
    this.causalTierReached = 0;
    this.omniscientElementLeft = 0;
    this.omniscientElement = null;
    this.fusionSuperconductTimer = 0;
    this.myriadEchoEnabled = false;
    this.myriadVolleyIndex = 0;
    this.myriadAssignedCursor = 0;
    this.myriadAssignedTotal = 0;
    this.vfxBudget.reset(this.qualityPreset);
    this.icdTracker.reset();
    this.causalScheduler.clear();
    this.dantianCircuit.resetRun();
    this.prevMinionCount = -1;
    this.prevIceCount = -1;
    this.prevDebrisCount = -1;
    this.prevXpCount = -1;
    this.prevProjCount = -1;
    this.towerSealed = false;
    this.activeOaths = [];
    this.oathTags = [];
    this.oathRadiusMult = 1.0;
    this.oathCdMult = 1.0;
    this.oathLastStand = false;
    const stageSpec = getStageSpec(this.currentStageId);
    this.terrainTimer = 6.5;
    this.terrainAnnounced = false;
    this.activeTerrainMechanic = this.runMode === 'stage' ? stageSpec.terrainMechanic : 'none';
    this.runEncounterQueue = rollRunEncounterSequence(4, stageSpec.index, 2);
    this.stageForkOffered = false;
    this.activeForkLabel = null;
    this.forkDensityMult = 1.0;
    this.forkStoneMult = 1.0;
    this.forkFusionWeightMult = 1.0;
    this.thunderPylonHasteLeft = 0;
    this.bossSecretTriggeredThisBoss = false;
    this.bossPerfectDashCount = 0;
    this.bossSuperconductHits = 0;
    this.lastBossCtx = {};
    this.ultKillsAccum = 0;
    this.pendingDoubleLevelJackpot = false;
    this.pendingChestJackpotBonusCards = [];
    this.pendingChestJackpotExtraRolls = 0;
    this.activeRollForceHighRarity = false;
    this.portalsUnlocked = false;
    this.portalVisual.setVisible(false);
    this.bossTrialDamage = 0;
    this.weeklyBossSpawned = false;
    this.weeklyRng = null;
    this.weeklyAffixLabels = [];
    this.beastReadyFlashLeft = 0;
    this.beastVisual.setBeast(mb.primaryBeastId);
    this.beastCooldownLeft = mb.primaryBeastId
      ? Math.max(1.8, BEAST_SPECS[mb.primaryBeastId].activeIntervalSec * 0.45)
      : 0;
    if (this.runMode === 'mine') {
      this.dungeonTimerLeft = MINE_DURATION_SEC;
      this.towerElitesToSpawn = 0;
      this.towerElitesKilled = 0;
      this.towerBossSpawned = false;
    } else if (this.runMode === 'tower') {
      const tSpec = getTowerFloorSpec(Math.max(1, this.towerFloor));
      this.dungeonTimerLeft = tSpec.durationSec;
      this.towerElitesToSpawn = tSpec.eliteCount;
      this.towerElitesKilled = 0;
      this.towerBossSpawned = false;
    } else if (this.runMode === 'boss_trial') {
      this.dungeonTimerLeft = BOSS_TRIAL_DURATION_SEC;
      this.towerElitesToSpawn = 0;
      this.towerElitesKilled = 0;
      this.towerBossSpawned = false;
    } else if (this.runMode === 'weekly_trial') {
      this.weeklySpec = getWeeklyTrialSpec();
      this.weeklyRng = createSeededRng(this.weeklySpec.seed);
      this.weeklyAffixLabels = this.weeklySpec.affixes.map((a) => `${a.icon} ${a.name}`);
      this.dungeonTimerLeft = this.weeklySpec.durationSec;
      this.towerElitesToSpawn = 0;
      this.towerElitesKilled = 0;
      this.towerBossSpawned = false;
    } else {
      this.dungeonTimerLeft = 0;
      this.towerElitesToSpawn = 0;
      this.towerElitesKilled = 0;
      this.towerBossSpawned = false;
    }

    // Humble mortal opening: 2 orbiting swords, 0 base towers (+Sect Talent), Zero-to-Hero unseal!
    this.orbitSwordCount = 2;
    this.syncOrbitSwords();
    this.towerCharges = mb.bonusTowerCharges;
    this.towerDurationMult = mb.towerDurationMult;
    this.selectedTowerKind = 'thunder_pagoda';
    this.unlockedTowers = mb.bonusTowerCharges > 0 ? ['thunder_pagoda'] : [];
    this.pickedUpgradeIds = [];
    this.freeRerollsLeft = 2 + mb.bonusFreeRerolls;
    this.freeForgesLeft = 1 + mb.bonusFreeForges;

    this.causalCombo = 0;
    this.causalDecayTimer = 0;
    this.totalCausalCount = 0;
    this.causalFeed = [];
    this.lastCausalPopAt.clear();
    this.lastCausalById.clear();
    this.lastCausalGlobalAt = -10;
    this.lastEnlightenmentAt = -10;
    this.orbitFireTimer = 0;
    this.orbitFireMastery = false;
    this.orbitFireVisualLit = false;
    this.syncOrbitSwordFireTint(false);
    this.causalCdRefundSec = 0;
    this.domainEchoMastery = false;
    this.triTowerMastery = false;
    this.swordFrostResonance = false;
    this.maxCorpseDepth = 3;
    const weeklyDmgMult = this.runMode === 'weekly_trial' && this.weeklySpec ? this.weeklySpec.combinedPlayerDamageMult : 1.0;
    const weeklyCdMult = this.runMode === 'weekly_trial' && this.weeklySpec ? this.weeklySpec.combinedPlayerCooldownMult : 1.0;
    const weeklyCausalMult = this.runMode === 'weekly_trial' && this.weeklySpec ? this.weeklySpec.combinedCausalBonusMult : 1.0;
    this.globalDamageMult = mb.damageMult * weeklyDmgMult;
    this.reactionDamageMult = mb.reactionDamageMult * weeklyCausalMult;
    this.realmCdMult = mb.cooldownMult * weeklyCdMult;
    this.towerAssistCooldown = 0;
    this.elementalField.clear();

    compendium.recordSpellUnlock('sword');
    if (mb.startWithLightning) {
      compendium.recordSpellUnlock('lightning');
    }

    // Mortal opening: slot 1 unlocked (+ lightning if Rune '先手天雷' equipped); dungeon/trial modes unlock core kit immediately!
    const isDungeon = this.runMode !== 'stage';
    const isHighKit = this.runMode === 'tower' || this.runMode === 'boss_trial' || this.runMode === 'weekly_trial';
    this.spellSlots = [
      this.makeSlot('sword', this.cloneSpec(BUILTIN_SPELLS.sword), 0.15, true),
      this.makeSlot('ice', this.cloneSpec(BUILTIN_SPELLS.ice), 0.85, isDungeon),
      this.makeSlot('lightning', this.cloneSpec(BUILTIN_SPELLS.lightning), 1.6, Boolean(mb.startWithLightning) || isDungeon),
      this.makeSlot('vortex', this.cloneSpec(BUILTIN_SPELLS.vortex), 2.4, isHighKit),
    ];
    if (isDungeon) {
      this.level = this.runMode === 'boss_trial' ? 4 : isHighKit ? 3 : 2;
      this.xpNext = XP_TABLE[Math.min(XP_TABLE.length - 1, this.level - 1)];
      this.orbitSwordCount = this.runMode === 'boss_trial' ? 6 : 4;
      this.syncOrbitSwords();
      if (this.runMode === 'boss_trial') {
        for (const sl of this.spellSlots) {
          sl.level = 3;
        }
        this.recomputeAllSlotCooldowns();
      }
    }

    // Check shared Jade Scroll trial spell FIRST (before pinned Codex spell)!
    const pendingTrial = spellCodex.consumePendingTrialSpell();
    if (pendingTrial) {
      this.customSpell = this.cloneSpec(pendingTrial.spell);
      const trialSlot = this.makeSlot('custom', this.cloneSpec(this.customSpell), 0.3, true);
      trialSlot.level = 2;
      trialSlot.maxCooldown = computeScaledCooldown(trialSlot.spec, 2, false, this.realmCdMult);
      this.spellSlots.push(trialSlot);
      this.events.onToast(`📜 偷学玉简神通《${pendingTrial.spell.name}》已载入本局免费试玩！`);
    } else {
      this.customSpell = mb.pinnedSpell ? this.cloneSpec(mb.pinnedSpell) : null;
      if (this.customSpell) {
        this.spellSlots.push(this.makeSlot('custom', this.cloneSpec(this.customSpell), 0.4, true));
      }
    }
    this.recomputeDualResonances();

    this.paused = false;
    this.ended = false;

    const runStageKey =
      this.runMode === 'stage'
        ? this.currentStageId
        : this.runMode === 'mine'
          ? 'dungeon_mine'
          : this.runMode === 'boss_trial'
            ? 'dungeon_boss_trial'
            : this.runMode === 'weekly_trial'
              ? `dungeon_weekly_${this.weeklySpec?.weekKey ?? 'cur'}`
              : `dungeon_tower_${this.towerFloor}`;
    const feelMode: 'stage' | 'mine' | 'tower' =
      this.runMode === 'stage' || this.runMode === 'mine' || this.runMode === 'tower' ? this.runMode : 'tower';
    feelTelemetry.startRun(runStageKey, feelMode);

    analytics.track('stage_start', {
      stage_id: runStageKey,
      auto_pilot: this.autoPilotEnabled,
    });

    // Opening wave tailored to active RunMode!
    const rng = this.runMode === 'weekly_trial' && this.weeklyRng ? this.weeklyRng : Math.random;
    const initCount =
      this.runMode === 'mine'
        ? 38
        : this.runMode === 'boss_trial'
          ? 8
          : this.runMode === 'tower'
            ? 16
            : 20;
    for (let i = 0; i < initCount; i++) {
      this.spawnMinion(6 + rng() * 22, (rng() - 0.5) * 20);
    }
    if (this.runMode === 'boss_trial') {
      this.spawnBoss('flame_lord');
      if (this.boss) {
        this.boss.maxHp = 999999999;
        this.boss.hp = 999999999;
        this.boss.x = 14.5;
        this.boss.visual.root.position.set(14.5, 0, 0);
      }
      this.addPop(this.heroX, 3.8, this.heroZ, '👹 妖王试炼 · 120 秒倾泻极致伤害冲榜!', '#fb7185', 1.34, 'boss_counter');
    } else if (this.runMode === 'weekly_trial') {
      this.addPop(
        this.heroX,
        3.8,
        this.heroZ,
        `⚡ 天劫周赛 · ${this.weeklyAffixLabels.join(' · ')}`,
        '#c084fc',
        1.32,
        'synergy'
      );
    } else if (this.runMode === 'tower' && this.towerElitesToSpawn > 0) {
      const initialElites = Math.min(2, this.towerElitesToSpawn);
      for (let e = 0; e < initialElites; e++) {
        this.towerElitesToSpawn -= 1;
        this.spawnMinion(18 + e * 3, e === 0 ? -4.5 : 4.5, true);
      }
      this.addPop(this.heroX, 3.6, this.heroZ, `🗼 通天剑塔 · 第 ${this.towerFloor} 层开战!`, '#fde047', 1.32, 'synergy');
    } else if (this.runMode === 'mine') {
      this.addPop(this.heroX, 3.6, this.heroZ, '⛏️ 灵脉矿洞 90 秒狂掘开始 · 护山免伤!', '#facc15', 1.32, 'synergy');
    }
    this.rebuildMinionGrid();

    if (mb.startWithLightning) {
      this.addPop(this.heroX, 3.6, this.heroZ, '⚡ 先手天雷道纹生效 · 雷链已解封!', '#60a5fa', 1.22, 'synergy');
    } else if (mb.gateShieldBlocks > 0) {
      this.addPop(this.heroX, 3.6, this.heroZ, `🛡️ 护山玄盾就绪（免疫×${mb.gateShieldBlocks}）`, '#34d399', 1.16, 'synergy');
    }

    this.pushHud();
  }

  private cloneSpec(spec: SpellSpec): SpellSpec {
    return {
      ...spec,
      modifiers: [...spec.modifiers],
      triggers: [...spec.triggers],
      radar: spec.radar ? { ...spec.radar } : undefined,
      logicSummary: spec.logicSummary ? { ...spec.logicSummary } : undefined,
    };
  }

  private makeSlot(
    slotKey: string,
    spec: SpellSpec,
    initialCd: number,
    unlocked = true
  ): EquippedSpellSlot {
    const maxCd = computeScaledCooldown(spec, 1, false, this.realmCdMult * this.oathCdMult);
    return { slotKey, spec, level: 1, cooldownLeft: initialCd, maxCooldown: maxCd, unlocked };
  }

  private clearDynamicMeshes(): void {
    if (this.boss) {
      this.scene.remove(this.boss.visual.root);
      if (this.boss.fresnelShieldMat) this.boss.fresnelShieldMat.dispose();
      this.boss = null;
    }
    for (const ae of this.areaEffects) {
      this.scene.remove(ae.mesh);
      disposeVfxObject(ae.mesh);
      if (ae.dragonRibbon) {
        this.scene.remove(ae.dragonRibbon.mesh);
        ae.dragonRibbon.dispose();
      }
    }
    this.areaEffects = [];
    for (const tg of this.telegraphs) {
      this.scene.remove(tg.outerRing);
      this.scene.remove(tg.fillDisc);
      disposeVfxObject(tg.outerRing);
      disposeVfxObject(tg.fillDisc);
    }
    this.telegraphs = [];
    for (const fe of this.fieldEvents) {
      this.scene.remove(fe.mesh);
      disposeVfxObject(fe.mesh);
    }
    this.fieldEvents = [];
    for (const tw of this.towers) this.scene.remove(tw.visual.root);
    this.towers = [];
    this.clearTowerLinks();
    this.dashGhosts.clear();
    this.glowBursts.clear();
    this.slashArcs.clear();
    this.flipbookExplosions.clear();
    this.swordRibbons.clear();
    this.castSeals.clear();
    this.beamPool.clear();
    this.shockwavePool.clear();
    this.elementalField.clear();
    this.causalScheduler.clear();
  }

  private clearTowerLinks(): void {
    for (const lnk of this.towerLinks) {
      this.scene.remove(lnk.visual.group);
      disposeVfxObject(lnk.visual.group);
    }
    this.towerLinks = [];
    for (const arr of this.triTowerArrays) {
      this.scene.remove(arr.visual.group);
      disposeVfxObject(arr.visual.group);
    }
    this.triTowerArrays = [];
  }

  /**
   * SYNERGY #4 & #6: Rebuild 3D Glowing Laser Barrier Links (2+ Towers) AND Tri-Tower Immortal-Slaying Arrays (3+ closed loop)!
   */
  private rebuildTowerLinks(): void {
    const hadTriArray = this.triTowerArrays.length > 0;
    this.clearTowerLinks();
    const linkedPairs = new Set<string>();

    for (let i = 0; i < this.towers.length; i++) {
      for (let j = i + 1; j < this.towers.length; j++) {
        const a = this.towers[i];
        const b = this.towers[j];
        const dist = Math.hypot(b.x - a.x, b.z - a.z);
        if (dist > 19.5) continue;

        linkedPairs.add(`${i}_${j}`);
        const visual = buildTowerLaserFence(a.x, a.z, b.x, b.z, 0xe879f9);
        this.scene.add(visual.group);
        this.towerLinks.push({ aIdx: i, bIdx: j, visual, tickTimer: 0 });
        this.glowBursts.emitBurst((a.x + b.x) * 0.5, 1.5, (a.z + b.z) * 0.5, 0xe879f9, 10, {
          speedMin: 3,
          speedMax: 10,
          sizeMin: 0.8,
          sizeMax: 1.4,
        });
      }
    }

    // Detect closed 3-tower triangles for 三塔诛仙大阵!
    for (let i = 0; i < this.towers.length && this.triTowerArrays.length < 2; i++) {
      for (let j = i + 1; j < this.towers.length && this.triTowerArrays.length < 2; j++) {
        if (!linkedPairs.has(`${i}_${j}`)) continue;
        for (let k = j + 1; k < this.towers.length && this.triTowerArrays.length < 2; k++) {
          if (!linkedPairs.has(`${i}_${k}`) || !linkedPairs.has(`${j}_${k}`)) continue;
          const a = this.towers[i];
          const b = this.towers[j];
          const c = this.towers[k];
          const visual = buildTriTowerArrayMesh(a.x, a.z, b.x, b.z, c.x, c.z);
          this.scene.add(visual.group);
          this.triTowerArrays.push({ aIdx: i, bIdx: j, cIdx: k, visual, tickTimer: 0, sparkTimer: 0 });
        }
      }
    }

    if (this.triTowerArrays.length > 0 && !hadTriArray) {
      this.triTowerActivated = true;
      const first = this.triTowerArrays[0];
      this.flipbookExplosions.spawnExplosion(first.visual.centerX, 1.8, first.visual.centerZ, 7.2, 0xe879f9, 0.5);
      this.spawnShockwave(first.visual.centerX, first.visual.centerZ, first.visual.radius, 0xfde047);
      this.recordCausalTrigger(
        'tri_tower_array',
        '三塔诛仙大阵',
        '🔺⛩️',
        '#eab308',
        first.visual.centerX,
        first.visual.centerZ,
        true
      );
      sfx.playBreakthrough();
    } else if (this.towerLinks.length > 0) {
      this.addPop(
        this.heroX,
        3.8,
        this.heroZ,
        `⚡ 多塔共鸣 · ${this.towerLinks.length}条激光光栅!`,
        '#e879f9',
        1.2,
        'synergy'
      );
    }
  }

  // ==================== PUBLIC CONTROLS ====================

  public setPaused(p: boolean): void {
    this.paused = p;
  }

  public setSpeed2x(enabled: boolean): void {
    this.speed2x = enabled;
    this.pushHud();
  }

  public getQualityPreset(): QualityPreset {
    return this.qualityPreset;
  }

  public setQualityPreset(preset: QualityPreset): void {
    if (this.qualityPreset === preset) return;
    this.qualityPreset = preset;
    platform.setStorage('wanfa_quality_preset', preset);
    this.vfxBudget.relaxEmergencyGuard();
    this.vfxBudget.sample(0, 0.016, preset);
    this.applyQualitySettings(true);
    this.resize();
    this.pushHud();
  }

  private applyQualitySettings(refreshMaterials: boolean): void {
    const isEco = this.qualityPreset === 'eco';
    this.renderer.shadowMap.enabled = !isEco;
    this.renderer.shadowMap.needsUpdate = true;

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.DirectionalLight) {
        obj.castShadow = !isEco;
      } else if (obj instanceof THREE.Points && obj !== this.glowBursts.points) {
        obj.visible = !isEco;
      } else if (refreshMaterials && obj instanceof THREE.Mesh) {
        const mat = obj.material;
        if (Array.isArray(mat)) {
          for (const m of mat) m.needsUpdate = true;
        } else if (mat) {
          mat.needsUpdate = true;
        }
      }
    });
  }

  /** Immediately applies Sect Talent / Rune / Codex upgrades purchased mid-run (0-GC cached snapshot)! */
  public applyLiveSectBonuses(): void {
    const next = { ...computeAllMetaBonuses() };
    const prev = this.appliedMetaBonuses;

    const hpDelta = next.bonusMaxHp - prev.bonusMaxHp;
    if (hpDelta > 0) {
      this.heroMaxHp += hpDelta;
      this.heroHp = Math.min(this.heroMaxHp, this.heroHp + hpDelta);
      this.gateMaxHp += hpDelta;
      this.gateHp = Math.min(this.gateMaxHp, this.gateHp + hpDelta);
    }

    if (next.damageMult !== prev.damageMult) {
      this.globalDamageMult *= next.damageMult / Math.max(0.01, prev.damageMult);
    }
    if (next.cooldownMult !== prev.cooldownMult) {
      this.realmCdMult *= next.cooldownMult / Math.max(0.01, prev.cooldownMult);
      this.recomputeAllSlotCooldowns();
    }
    if (next.reactionDamageMult !== prev.reactionDamageMult) {
      this.reactionDamageMult *= next.reactionDamageMult / Math.max(0.01, prev.reactionDamageMult);
    }
    this.towerDurationMult = next.towerDurationMult;
    if (next.bonusTowerCharges > prev.bonusTowerCharges && !this.towerSealed) {
      this.towerCharges += next.bonusTowerCharges - prev.bonusTowerCharges;
      if (!this.unlockedTowers.includes('thunder_pagoda')) {
        this.unlockedTowers.push('thunder_pagoda');
      }
    }
    if (next.bonusFreeForges > prev.bonusFreeForges) {
      this.freeForgesLeft += next.bonusFreeForges - prev.bonusFreeForges;
    }
    if (next.bonusFreeRerolls > prev.bonusFreeRerolls) {
      this.freeRerollsLeft += next.bonusFreeRerolls - prev.bonusFreeRerolls;
    }
    if (next.gateShieldBlocks > prev.gateShieldBlocks) {
      this.gateShieldBlocksLeft += next.gateShieldBlocks - prev.gateShieldBlocks;
    }

    this.appliedMetaBonuses = next;
    this.beastVisual.setBeast(next.primaryBeastId);
    if (next.primaryBeastId && this.beastCooldownLeft <= 0) {
      this.beastCooldownLeft = BEAST_SPECS[next.primaryBeastId].activeIntervalSec * 0.5;
    }
    this.pushHud();
  }

  private recomputeAllSlotCooldowns(): void {
    for (const slot of this.spellSlots) {
      slot.maxCooldown = computeScaledCooldown(
        slot.spec,
        slot.level,
        this.inDomainBuff,
        this.realmCdMult * this.oathCdMult,
        slot.branch,
        slot.ascendStacks ?? 0
      );
      slot.cooldownLeft = Math.min(slot.cooldownLeft, slot.maxCooldown);
    }
  }

  public getFreeForgesLeft(): number {
    return this.freeForgesLeft;
  }

  public consumeFreeForge(): void {
    if (this.freeForgesLeft > 0) this.freeForgesLeft -= 1;
  }

  public getLevel(): number {
    return this.level;
  }

  public getRealmName(): string {
    return REALM_NAMES[Math.min(REALM_NAMES.length - 1, this.level - 1)];
  }

  public getActiveBoss(): BossState | null {
    return this.boss && this.boss.alive ? this.boss : null;
  }

  public equipCustomSpell(spell: SpellSpec, preserveLevel = true): void {
    const existingIdx = this.spellSlots.findIndex((s) => s.slotKey === 'custom');
    const prevSlot = existingIdx >= 0 ? this.spellSlots[existingIdx] : null;
    const keptLevel = preserveLevel && prevSlot ? Math.max(1, prevSlot.level) : 1;
    const keptAscend = preserveLevel && prevSlot ? prevSlot.ascendStacks ?? 0 : 0;

    this.customSpell = this.cloneSpec(spell);
    const newSlot = this.makeSlot('custom', this.cloneSpec(spell), 0, true);
    newSlot.level = keptLevel;
    newSlot.ascendStacks = keptAscend;
    newSlot.maxCooldown = computeScaledCooldown(
      newSlot.spec,
      newSlot.level,
      this.inDomainBuff,
      this.realmCdMult * this.oathCdMult,
      newSlot.branch,
      keptAscend
    );
    if (existingIdx >= 0) {
      this.spellSlots[existingIdx] = newSlot;
    } else {
      this.spellSlots.push(newSlot);
    }
    if (spell.triggers.includes('on_dash_cast') && !this.dashElement) {
      this.dashElement = spell.primary;
    }
    if (spell.secretMantraId) {
      const isNewSecret = compendium.recordSecretMantra(spell.secretMantraId);
      feelTelemetry.recordSecretMantraFound(spell.secretMantraId);
      if (isNewSecret) {
        this.events.onToast(`✨ 隐世真言收录图鉴！可领 +15 灵石彩蛋赏赐！`);
      }
    }
    analytics.track('ai_forge_equip', {
      spell_id: spell.id,
      spell_rank: spell.rank ?? '天阶神通',
      action: prevSlot ? 'replace' : 'equip',
    });
    if (!this.ended && !this.onTitleScreen) {
      this.castSlot(newSlot);
    }
    this.recomputeDualResonances();
    this.pushHud();
  }

  public devourCustomSpell(material: SpellSpec): SpellSpec | null {
    const slot = this.spellSlots.find((s) => s.slotKey === 'custom' && s.unlocked);
    if (!slot) return null;
    const evolved = devourForgeSpell(slot.spec, material, this.level);
    slot.spec = this.cloneSpec(evolved);
    slot.level += 1;
    slot.maxCooldown = computeScaledCooldown(
      slot.spec,
      slot.level,
      this.inDomainBuff,
      this.realmCdMult * this.oathCdMult,
      slot.branch,
      slot.ascendStacks ?? 0
    );
    slot.cooldownLeft = 0;
    this.customSpell = this.cloneSpec(evolved);

    sfx.playBreakthrough();
    platform.vibrate('heavy');
    if (!this.ended && !this.onTitleScreen) {
      this.spawnShockwave(this.heroX, this.heroZ, 9.2, 0xfde047);
      this.castSeals.spawnSeal(this.heroX, this.heroZ, 6.6, 0xfde047, 0.5);
      this.glowBursts.emitRisingQi(this.heroX, this.heroZ, 4.0, 0xfde047, 26);
      this.addPop(
        this.heroX,
        3.8,
        this.heroZ,
        `🔥 吞噬升阶 · 【${evolved.rank ?? '鸿蒙仙法'}】《${evolved.name}》${slot.level}阶!`,
        '#fde047',
        1.32,
        'boss_counter'
      );
      this.castSlot(slot);
    }
    if (material.secretMantraId) {
      const isNewSecret = compendium.recordSecretMantra(material.secretMantraId);
      feelTelemetry.recordSecretMantraFound(material.secretMantraId);
      if (isNewSecret) {
        this.events.onToast(`✨ 隐世真言收录图鉴！可领 +15 灵石彩蛋赏赐！`);
      }
    }
    analytics.track('ai_forge_equip', {
      spell_id: evolved.id,
      spell_rank: evolved.rank ?? '创世大道',
      action: 'devour',
    });
    this.recomputeDualResonances();
    this.pushHud();
    return evolved;
  }

  public infuseSoulCoreToSlot(
    slotKey: 'sword' | 'ice' | 'lightning' | 'vortex',
    material: SpellSpec
  ): SoulCoreInfusion | null {
    const slot = this.spellSlots.find((s) => s.slotKey === slotKey && s.unlocked);
    if (!slot) return null;
    const core = extractSoulCore(material);
    slot.infusedCore = core;

    sfx.playBreakthrough();
    platform.vibrate('medium');
    if (!this.ended && !this.onTitleScreen) {
      const hex = ELEMENT_META[core.element].colorHex;
      this.spawnShockwave(this.heroX, this.heroZ, 7.6, hex);
      this.castSeals.spawnSeal(this.heroX, this.heroZ, 5.2, hex, 0.44);
      this.glowBursts.emitRisingQi(this.heroX, this.heroZ, 3.2, hex, 20);
      this.addPop(
        this.heroX,
        3.6,
        this.heroZ,
        `💎 魂核灌注：${slot.spec.name} ← ${formatSoulCoreLabel(core)}`,
        ELEMENT_META[core.element].cssColor,
        1.26,
        'synergy'
      );
    }
    if (material.secretMantraId) {
      const isNewSecret = compendium.recordSecretMantra(material.secretMantraId);
      feelTelemetry.recordSecretMantraFound(material.secretMantraId);
      if (isNewSecret) {
        this.events.onToast(`✨ 隐世真言收录图鉴！可领 +15 灵石彩蛋赏赐！`);
      }
    }
    analytics.track('ai_forge_equip', {
      spell_id: material.id,
      spell_rank: core.rank,
      action: 'soul_core',
    });
    this.recomputeDualResonances();
    this.pushHud();
    return core;
  }

  public getEquippedCustomSpell(): { spec: SpellSpec; level: number } | null {
    const slot = this.spellSlots.find((s) => s.slotKey === 'custom' && s.unlocked);
    if (!slot) return null;
    return { spec: this.cloneSpec(slot.spec), level: slot.level };
  }

  public getUnlockedCoreSlotKeys(): Array<'sword' | 'ice' | 'lightning' | 'vortex'> {
    const coreKeys: Array<'sword' | 'ice' | 'lightning' | 'vortex'> = ['sword', 'ice', 'lightning', 'vortex'];
    return coreKeys.filter((key) => this.spellSlots.some((s) => s.slotKey === key && s.unlocked));
  }

  public setAutoPilot(enabled: boolean): void {
    this.autoPilotEnabled = Boolean(enabled);
    if (!this.autoPilotEnabled) {
      autoPilot.reset();
    }
    this.pushHud();
  }

  public isAutoPilotEnabled(): boolean {
    return this.autoPilotEnabled;
  }

  public triggerManualSpell(slotKey: string): void {
    sfx.unlock();
    if (this.paused || this.ended) return;
    const slot = this.spellSlots.find((s) => s.slotKey === slotKey);
    if (slot && slot.unlocked && (slot.cooldownLeft <= 0 || slotKey === 'sword')) {
      this.castSlot(slot);
    }
  }

  public applyBranchEvolution(slotKey: string, branchId: SkillBranchId): void {
    const slot = this.spellSlots.find((s) => s.slotKey === slotKey);
    if (!slot) {
      this.paused = false;
      this.pushHud();
      return;
    }
    slot.branch = branchId;
    if (branchId === 'sword_myriad') {
      slot.spec.trajectory = 'seek_chain';
    }
    slot.maxCooldown = computeScaledCooldown(
      slot.spec,
      slot.level,
      this.inDomainBuff,
      this.realmCdMult * this.oathCdMult,
      slot.branch,
      slot.ascendStacks ?? 0
    );
    slot.cooldownLeft = Math.min(slot.cooldownLeft, slot.maxCooldown);
    compendium.recordBranch(branchId);
    feelTelemetry.recordBranchPick(slotKey, branchId);
    analytics.track('branch_evolve_pick', {
      stage_id: this.currentStageId,
      wave: this.wave,
      slot_key: slotKey,
      branch_id: branchId,
    });

    const spec = getBranchSpec(branchId);
    sfx.playBreakthrough();
    platform.vibrate('heavy');
    this.spawnShockwave(this.heroX, this.heroZ, 8.8, 0xfde047);
    this.castSeals.spawnSeal(this.heroX, this.heroZ, 6.4, 0xfde047, 0.48);
    this.glowBursts.emitRisingQi(this.heroX, this.heroZ, 3.6, 0xfde047, 22);
    if (spec) {
      this.addPop(this.heroX, 3.6, this.heroZ, `☯ 大道定型：${spec.icon}${spec.name}!`, spec.accent, 1.32, 'synergy');
      this.events.onToast(`☯ ${slot.spec.name}已不可逆演化为【${spec.name}】！`);
    }
    this.paused = false;
    this.pushHud();
  }

  private addUltimateChargeInternal(delta: number): void {
    if (this.ultimateActiveLeft > 0) return;
    const mult = (this.oathLastStand ? 1.6 : 1.0) * this.dualResonanceBonuses.ultChargeMult;
    const prev = this.ultimateCharge;
    this.ultimateCharge = Math.min(100, this.ultimateCharge + delta * mult);
    if (prev < 100 && this.ultimateCharge >= 100) {
      this.addPop(this.heroX, 3.5, this.heroZ, '☯ 太极剑心满盈 · 按 Q 释大招!', '#fde047', 1.24, 'synergy');
    }
  }

  /** ☯ 太极剑心大招 (Q): 0.18s impact freeze, 3x full-screen Sky Sword Rain, field blast & 6s Sword Immortal Avatar! */
  public triggerUltimate(): void {
    sfx.unlock();
    if (this.paused || this.ended) return;
    if (this.ultimateCharge < 100) {
      this.events.onToast(`☯ 太极剑心蓄能 ${Math.floor(this.ultimateCharge)}%，斩妖/因果/踩聚灵阵眼可快速蓄满！`);
      return;
    }

    this.ultimateCharge = 0;
    this.ultimateActiveLeft = 6.0;
    this.ultKillsAccum = 0;
    this.syncOrbitSwords();
    this.heroInvuln = Math.max(this.heroInvuln, 1.8);
    this.hitStopTimer = 0.18;
    this.triggerShake(0.45, 0.96);
    sfx.playUltimateRelease();
    platform.vibrate('heavy');
    const activeEnemies = this.minions.reduce((acc, m) => acc + (m.alive && !m.dying ? 1 : 0), 0);
    analytics.track('ultimate_cast', {
      stage_id: this.currentStageId,
      wave: this.wave,
      enemy_count: activeEnemies,
    });

    // Epic radial golden-cyan shockwaves & full-screen XP vacuum
    this.spawnShockwave(this.heroX, this.heroZ, 12.0, 0xfde047);
    this.spawnShockwave(this.heroX, this.heroZ, 8.2, 0x7ef9ff);
    this.castSeals.spawnSeal(this.heroX, this.heroZ, 8.2, 0xfde047, 0.56);
    this.slashArcs.spawnCrossSlash(this.heroX, 1.4, this.heroZ, 7.2, 0xfde047);
    this.glowBursts.emitRisingQi(this.heroX, this.heroZ, 5.5, 0xfde047, 30);

    for (let i = 0; i < MAX_XP; i++) {
      if (this.xpGems[i].alive) this.xpGems[i].magnetized = true;
    }

    // Hidden Boss Counter 「晦明断烛龙」: casting 太极剑心 during Zhu Yin's Day Phase breaks its eclipse barrier!
    if (
      this.boss &&
      this.boss.alive &&
      !this.bossSecretTriggeredThisBoss &&
      this.boss.spec.id === 'zhu_yin' &&
      this.boss.isDayPhase
    ) {
      this.triggerBossSecretCounter('zhu_yin_eclipse_break');
    }

    // Full-screen 3-zone Sky Sword Rain barrage
    const ultDmg = Math.round((85 + this.level * 18) * this.getEffectiveDamageMult() * 1.4);
    for (const [rx, rz] of [
      [-1, -3.2],
      [9, 2.8],
      [19, -1.2],
    ]) {
      this.spawnSkySwordRainEffect({
        x: rx,
        z: rz,
        radius: 6.8,
        count: 14,
        damage: ultDmg,
        element: 'metal',
        primaryHex: 0xfde047,
        secondaryHex: 0x7ef9ff,
        triggers: ['on_kill_explode'],
      });
    }

    // Force-detonate up to 3 active pockets of the 288-cell Elemental Spirit Field!
    for (const [fx, fz] of [
      [0, 0],
      [10, -4],
      [16, 4],
    ]) {
      const rx = this.elementalField.tryTriggerFieldReaction(fx, fz, 'void', 7.2);
      if (rx) {
        this.enqueueDeferredCausal(rx, ultDmg, 'void');
      }
    }

    this.addPop(this.heroX, 3.8, this.heroZ, '☯ 太极剑心 · 剑仙真身降临!', '#fde047', 1.42, 'boss_counter');
    this.events.onToast('✨ 剑仙真身开启 6 秒：12 护体剑、攻速 ×2、伤害 +40%！');
    this.pushHud();
  }

  public triggerDeployTower(): void {
    sfx.unlock();
    if (this.paused || this.ended) return;
    if (this.towerSealed) {
      this.events.onToast('⚔️ 已立下【孤峰剑意】禁忌誓约，灵塔永久封印！');
      return;
    }
    if (this.towerCharges <= 0) {
      this.events.onToast('⛩️ 灵塔次数不足！升级选取「🔓 习得引雷灵塔」或宗门心法可获更多灵塔！');
      return;
    }
    if (this.deployTowerAt(this.selectedTowerKind, this.heroX + 1.8, this.heroZ)) {
      this.towerCharges -= 1;
      this.pushHud();
    }
  }

  public cycleTowerKind(): TowerKind {
    sfx.unlock();
    if (this.paused || this.ended) return this.selectedTowerKind;
    if (this.unlockedTowers.length <= 1) {
      this.events.onToast('⛩️ 升级解锁「寒冰封魔坛」或「剑意残碑」后可按 R 自由切塔！');
      return this.selectedTowerKind;
    }
    const idx = this.unlockedTowers.indexOf(this.selectedTowerKind);
    this.selectedTowerKind = this.unlockedTowers[(idx + 1) % this.unlockedTowers.length];
    const spec = TOWER_CATALOG[this.selectedTowerKind];
    this.addPop(
      this.heroX,
      3.0,
      this.heroZ,
      `⇄ 切换：${spec.icon}${spec.name}`,
      ELEMENT_META[spec.element].cssColor,
      1.08,
      'synergy'
    );
    this.pushHud();
    return this.selectedTowerKind;
  }

  public deployTowerAt(kind: TowerKind, x: number, z: number): boolean {
    if (this.towerSealed) return false;
    if (this.towers.length >= MAX_ACTIVE_TOWERS) {
      const oldest = this.towers.shift();
      if (oldest) this.scene.remove(oldest.visual.root);
    }
    const spec = TOWER_CATALOG[kind];
    let tx = Math.max(ARENA_BOUNDS.minX + 1, Math.min(ARENA_BOUNDS.maxX - 2, x));
    let tz = Math.max(ARENA_BOUNDS.minZ + 1, Math.min(ARENA_BOUNDS.maxZ - 1, z));

    // Smart auto-spacing: if player taps E in place, spread towers into a clean laser line (2nd) or equilateral triangle (3rd)!
    for (let pass = 0; pass < 2; pass++) {
      let shifted = false;
      for (const other of this.towers) {
        const dist = Math.hypot(other.x - tx, other.z - tz);
        if (dist < 4.8) {
          if (this.towers.length >= 2 && pass === 0) {
            const t0 = this.towers[0];
            const t1 = this.towers[1];
            const midZ = (t0.z + t1.z) * 0.5;
            tx = Math.max(ARENA_BOUNDS.minX + 1.5, Math.min(ARENA_BOUNDS.maxX - 2, Math.max(t0.x, t1.x) + 4.8));
            tz = Math.max(ARENA_BOUNDS.minZ + 1.8, Math.min(ARENA_BOUNDS.maxZ - 1.8, midZ >= 0 ? -5.8 : 5.8));
          } else {
            const shiftZ = other.z <= 0 ? 6.2 : -6.2;
            tz = Math.max(ARENA_BOUNDS.minZ + 1.5, Math.min(ARENA_BOUNDS.maxZ - 1.5, other.z + shiftZ));
            tx = Math.max(ARENA_BOUNDS.minX + 1.5, Math.min(ARENA_BOUNDS.maxX - 2, other.x + 2.4));
          }
          shifted = true;
        }
      }
      if (!shifted) break;
    }

    const visual = kind === 'prism_mirror' ? createPrismMirrorVisual(spec) : createTowerVisual(spec);
    visual.root.position.set(tx, 0, tz);
    this.scene.add(visual.root);

    this.towers.push({
      kind,
      x: tx,
      z: tz,
      lifeLeft: spec.duration * this.towerDurationMult,
      fireTimer: 0.25,
      visual,
    });
    this.rebuildTowerLinks();

    sfx.playHeavySlam();
    platform.vibrate('medium');
    this.spawnShockwave(tx, tz, 4.4, spec.colorHex);
    this.addPop(tx, 3.2, tz, `${spec.icon} ${spec.name}落阵!`, ELEMENT_META[spec.element].cssColor, 1.12);
    this.bus.emit('tower:deployed', { kind, x: tx, z: tz });
    return true;
  }

  public triggerDash(): void {
    sfx.unlock();
    if (this.paused || this.ended || this.dashCooldown > 0) return;
    const len = Math.hypot(this.heroVx, this.heroVz);
    if (len > 0.2) {
      this.dashDirX = this.heroVx / len;
      this.dashDirZ = this.heroVz / len;
    } else {
      this.dashDirX = this.heroFacingX;
      this.dashDirZ = 0;
    }
    this.dashStartX = this.heroX;
    this.dashStartZ = this.heroZ;
    this.dashTimer = 0.22;
    this.dashCooldown = 1.4;
    this.heroInvuln = 0.36;
    this.perfectDashTriggeredThisDash = false;

    // Check Perfect Dash Counter condition at takeoff (inside/skimming Boss red telegraph OR >=3 adjacent demons!)
    if (this.checkPerfectDashCondition()) {
      this.activatePerfectDashCounter();
    } else {
      sfx.playDash();
      platform.vibrate('light');
      this.addPop(this.heroX, 2.5, this.heroZ, '💨 御剑瞬移!', '#7ef9ff', 0.92);
    }
  }

  private checkPerfectDashCondition(): boolean {
    for (const tg of this.telegraphs) {
      if (Math.hypot(tg.x - this.heroX, tg.z - this.heroZ) <= tg.radius + 2.0) {
        return true;
      }
    }
    let nearbyCount = 0;
    this.minionGrid.queryRadius(this.heroX, this.heroZ, 4.2, (idx) => {
      const m = this.minions[idx];
      if (m.alive && !m.dying && Math.hypot(m.x - this.heroX, m.z - this.heroZ) <= 4.2) {
        nearbyCount++;
        if (nearbyCount >= 2) return true;
      }
    });
    return nearbyCount >= 2;
  }

  /** ⚡「极限身法 · 剑意反斩」: 0.04s hitstop, 8 homing counter blades, 1.2s invuln, 50% dash CD refund & 3s Surge! */
  private activatePerfectDashCounter(): void {
    if (this.perfectDashTriggeredThisDash) return;
    this.perfectDashTriggeredThisDash = true;
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.04);
    this.heroInvuln = Math.max(this.heroInvuln, 1.2);
    this.dashCooldown = Math.min(this.dashCooldown, 0.7);
    this.perfectDashBuffLeft = 3.0;
    this.addUltimateChargeInternal(15);
    feelTelemetry.recordPerfectDash(this.telegraphs.length > 0 ? 'boss' : 'minion');
    if (this.boss && this.boss.alive) {
      if (this.boss.spec.id === 'sword_fiend') {
        this.bossPerfectDashCount += 1;
        if (this.bossPerfectDashCount >= 2) {
          this.triggerBossSecretCounter('sword_fiend_double_perfect_dash');
        }
      } else if (this.boss.spec.id === 'jiu_wei_hu') {
        this.bossPerfectDashCount += 1;
        if (this.bossPerfectDashCount >= 2) {
          this.triggerBossSecretCounter('jiu_wei_mirage_pierce');
        }
      }
    }

    sfx.playBreakthrough();
    platform.vibrate('heavy');
    this.triggerShake(0.22, 0.52);
    this.spawnShockwave(this.heroX, this.heroZ, 7.6, 0x7ef9ff);
    this.spawnShockwave(this.heroX, this.heroZ, 4.8, 0xfde047);
    this.castSeals.spawnSeal(this.heroX, this.heroZ, 6.0, 0x7ef9ff, 0.44);
    this.slashArcs.spawnCrossSlash(this.heroX, 1.35, this.heroZ, 5.2, 0x7ef9ff);
    this.glowBursts.emitBurst(this.heroX, 1.2, this.heroZ, 0x7ef9ff, 18, {
      speedMin: 6,
      speedMax: 16,
      sizeMin: 0.75,
      sizeMax: 1.4,
    });

    const counterElem: ElementType = this.dashElement ?? 'metal';
    const counterDmg = Math.round(
      (58 + this.level * 14) * this.globalDamageMult * this.getCausalDamageMult() * 1.3
    );
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2;
      this.spawnProjectile({
        x: this.heroX + Math.cos(ang) * 0.9,
        z: this.heroZ + Math.sin(ang) * 0.9,
        vx: Math.cos(ang) * 34,
        vz: Math.sin(ang) * 34,
        damage: counterDmg,
        element: counterElem,
        pierce: 4,
        scale: 1.24,
        colorHex: k % 2 === 0 ? 0x7ef9ff : 0xfde047,
        trajectory: 'homing',
        triggers: ['on_kill_explode'],
        isChild: true,
      });
    }

    this.addPop(this.heroX, 3.3, this.heroZ, '⚡ 极限闪避 · 剑意反斩!', '#7ef9ff', 1.32, 'synergy');
    this.pushHud();
  }

  private triggerDashCompletionEffects(): void {
    // 1. Check dash element (from Roguelike upgrade or custom spell 'on_dash_cast')
    const customHasDash = this.customSpell?.triggers.includes('on_dash_cast');
    const el = this.dashElement ?? (customHasDash ? this.customSpell!.primary : null);
    if (!el) return;

    const meta = ELEMENT_META[el];
    const dmg = Math.round((48 + this.level * 12) * this.globalDamageMult);

    // Draw luminous zero-GC 3D elemental beam connecting dash start -> dash end & paint spirit field!
    const midX = (this.dashStartX + this.heroX) * 0.5;
    const midZ = (this.dashStartZ + this.heroZ) * 0.5;
    const linePts = [
      new THREE.Vector3(this.dashStartX, 1.2, this.dashStartZ),
      new THREE.Vector3(midX, 1.65, midZ + (Math.random() - 0.5) * 1.4),
      new THREE.Vector3(this.heroX, 1.2, this.heroZ),
    ];
    this.beamPool.spawnPolyline(linePts, meta.colorHex, 0.56, 0.42, true);
    this.elementalField.paintCircle(el, midX, midZ, 3.0, 0.85);
    this.elementalField.paintCircle(el, this.heroX, this.heroZ, 3.4, 0.95);
    this.spawnShockwave(this.heroX, this.heroZ, 4.5, meta.colorHex);
    this.glowBursts.emitDirectionalSparks(
      this.heroX,
      1.1,
      this.heroZ,
      this.dashDirX,
      this.dashDirZ,
      meta.colorHex,
      16
    );
    this.slashArcs.spawnSlash(
      this.heroX,
      1.15,
      this.heroZ,
      -Math.atan2(this.dashDirZ, this.dashDirX),
      4.2,
      meta.colorHex,
      0.26
    );

    const minX = Math.min(this.dashStartX, this.heroX) - 2.6;
    const maxX = Math.max(this.dashStartX, this.heroX) + 2.6;
    const minZ = Math.min(this.dashStartZ, this.heroZ) - 2.6;
    const maxZ = Math.max(this.dashStartZ, this.heroZ) + 2.6;
    this.minionGrid.queryRect(minX, maxX, minZ, maxZ, (i) => {
      const m = this.minions[i];
      if (!m.alive || m.dying) return;
      if (distPointToSegment(m.x, m.z, this.dashStartX, this.dashStartZ, this.heroX, this.heroZ) <= 2.4) {
        this.damageMinion(i, dmg, el, 6.0, 3.2, ['on_kill_explode']);
      }
    });

    // If custom spell has on_dash_cast, also trigger a bonus cast!
    if (customHasDash && this.customSpell) {
      const slot = this.spellSlots.find((s) => s.slotKey === 'custom');
      if (slot && slot.cooldownLeft < slot.maxCooldown * 0.65) {
        this.castSlot(slot);
      }
    }
  }

  public getUpgradeBuildState(): UpgradeBuildState {
    const slotLevels: Record<string, number> = {};
    const slotTrajectories: Record<string, TrajectoryBehavior> = {};
    const slotTriggers: Record<string, SpellTrigger[]> = {};
    const unlockedSlots: string[] = [];
    const branches: Record<string, SkillBranchId | undefined> = {};
    const ascendStacks: Record<string, number> = {};
    for (const slot of this.spellSlots) {
      slotLevels[slot.slotKey] = slot.level;
      slotTrajectories[slot.slotKey] = slot.spec.trajectory;
      slotTriggers[slot.slotKey] = [...slot.spec.triggers];
      if (slot.unlocked) unlockedSlots.push(slot.slotKey);
      if (slot.branch) branches[slot.slotKey] = slot.branch;
      if ((slot.ascendStacks ?? 0) > 0) ascendStacks[slot.slotKey] = slot.ascendStacks ?? 0;
    }
    return {
      level: this.level,
      slotLevels,
      slotTrajectories,
      slotTriggers,
      pickedUpgradeIds: [...this.pickedUpgradeIds],
      unlockedTowers: [...this.unlockedTowers],
      activeTowerCount: this.towers.length,
      dashElement: this.dashElement,
      hasCustomSpell: Boolean(this.customSpell),
      bossWeakness: this.boss && this.boss.alive ? this.boss.weakness : null,
      causalCount: this.totalCausalCount,
      unlockedSlots,
      branches,
      towerSealed: this.towerSealed,
      activeOaths: [...this.activeOaths],
      activeFusions: [...this.activeFusions],
      synergyCounts: { ...this.synergyCounts },
      triTowerActivated: this.triTowerActivated,
      ascendStacks,
      portalsUnlocked: this.portalsUnlocked,
    };
  }

  private enqueuePendingBranchIfReady(slot: EquippedSpellSlot): void {
    const k = slot.slotKey;
    if (
      (k === 'sword' || k === 'ice' || k === 'lightning' || k === 'vortex') &&
      slot.level >= 3 &&
      !slot.branch &&
      !this.pendingBranchQueue.includes(k)
    ) {
      this.pendingBranchQueue.push(k);
    }
  }

  public getFreeRerollsLeft(): number {
    return this.freeRerollsLeft;
  }

  public rerollUpgrades(excludeIds: string[], consumeFree = true): UpgradeSpec[] {
    if (consumeFree && this.freeRerollsLeft > 0) {
      this.freeRerollsLeft -= 1;
    }
    const choices = rollUpgrades(this.getUpgradeBuildState(), 3, excludeIds, {
      forceHighRarity: this.activeRollForceHighRarity,
      fusionWeightMult: this.forkFusionWeightMult,
    });
    if (this.pendingChestJackpotBonusCards.length > 0) {
      this.pendingChestJackpotBonusCards = choices.filter((c) => !c.isCursed);
    }
    this.pushHud();
    return choices;
  }

  public applyUpgrade(up: UpgradeSpec, isBonusSweep = false): void {
    this.pickedUpgradeIds.push(up.id);
    analytics.track('level_up_pick', {
      stage_id: this.currentStageId,
      wave: this.wave,
      level: this.level,
      upgrade_id: up.id,
    });
    up.apply({
      levelUpSlot: (slotKey, delta = 1) => {
        const slot = this.spellSlots.find((s) => s.slotKey === slotKey);
        if (slot) {
          slot.unlocked = true;
          slot.level += delta;
          slot.maxCooldown = computeScaledCooldown(
            slot.spec,
            slot.level,
            this.inDomainBuff,
            this.realmCdMult * this.oathCdMult,
            slot.branch,
            slot.ascendStacks ?? 0
          );
          // Queue irreversible Lv.3 A/B Branch Evolution modal for core slots (queue supports multi-slot upgrades!)
          this.enqueuePendingBranchIfReady(slot);
        }
      },
      levelUpSlotIfUnlocked: (slotKey, delta = 1) => {
        const slot = this.spellSlots.find((s) => s.slotKey === slotKey);
        if (slot && slot.unlocked) {
          slot.level += delta;
          slot.maxCooldown = computeScaledCooldown(
            slot.spec,
            slot.level,
            this.inDomainBuff,
            this.realmCdMult * this.oathCdMult,
            slot.branch,
            slot.ascendStacks ?? 0
          );
          this.enqueuePendingBranchIfReady(slot);
        }
      },
      activateFusion: (fusionId) => {
        this.activateFusionInternal(fusionId);
      },
      grantTranscensionAffix: (affix) => {
        this.applyTranscensionAffixInternal(affix);
      },
      enableMyriadEcho: () => {
        this.myriadEchoEnabled = true;
      },
      enableQiankunPortals: () => {
        this.portalsUnlocked = true;
        this.portalVisual.setVisible(true, this.portalEntryX, this.portalEntryZ, this.portalExitX, this.portalExitZ);
        this.spawnShockwave(this.portalEntryX, this.portalEntryZ, 5.2, 0x38e8d8);
        this.spawnShockwave(this.portalExitX, this.portalExitZ, 5.2, 0xfde047);
        this.addPop(this.heroX, 3.8, this.heroZ, '🌀 乾坤折跃门开启 · 穿门剑伤+45%!', '#38e8d8', 1.32, 'synergy');
      },
      unlockSlot: (slotKey) => {
        const slot = this.spellSlots.find((s) => s.slotKey === slotKey);
        if (slot && !slot.unlocked) {
          slot.unlocked = true;
          slot.cooldownLeft = 0.08;
          slot.maxCooldown = computeScaledCooldown(
            slot.spec,
            slot.level,
            this.inDomainBuff,
            this.realmCdMult * this.oathCdMult,
            slot.branch,
            slot.ascendStacks ?? 0
          );
          compendium.recordSpellUnlock(slotKey);
          this.recomputeDualResonances();
          this.addPop(
            this.heroX,
            3.5,
            this.heroZ,
            `🔓 习得神通：${slot.spec.icon}${slot.spec.name}!`,
            ELEMENT_META[slot.spec.primary].cssColor,
            1.28,
            'synergy'
          );
        }
      },
      applyCursedOath: (oathId) => {
        this.applyCursedOathInternal(oathId);
      },
      addUltimateCharge: (delta) => {
        this.addUltimateChargeInternal(delta);
      },
      addTriggerToSlot: (slotKey, trigger) => {
        const slot = this.spellSlots.find((s) => s.slotKey === slotKey);
        if (slot && !slot.spec.triggers.includes(trigger)) {
          slot.spec.triggers.push(trigger);
        }
      },
      setSlotTrajectory: (slotKey, traj) => {
        const slot = this.spellSlots.find((s) => s.slotKey === slotKey);
        if (slot) slot.spec.trajectory = traj;
      },
      addOrbitSwords: (delta) => {
        this.orbitSwordCount = Math.min(12, this.orbitSwordCount + delta);
        this.syncOrbitSwords();
      },
      grantTurretCharges: (delta) => {
        if (!this.towerSealed) this.towerCharges += delta;
      },
      unlockTowerKind: (kind) => {
        if (this.towerSealed) return;
        this.selectedTowerKind = kind;
        if (!this.unlockedTowers.includes(kind)) {
          this.unlockedTowers.push(kind);
          this.recomputeDualResonances();
        }
      },
      healSanctuaryAndHero: (amount) => {
        this.gateHp = Math.min(this.gateMaxHp, this.gateHp + amount);
        this.heroHp = Math.min(this.heroMaxHp, this.heroHp + amount);
      },
      grantFreeForge: (delta) => {
        this.freeForgesLeft += delta;
      },
      boostGlobalDamage: (mult) => {
        this.globalDamageMult *= mult;
      },
      enableDashElement: (el) => {
        this.dashElement = el;
      },
      enableCausalCdRefund: (sec) => {
        this.causalCdRefundSec = Math.max(this.causalCdRefundSec, sec);
      },
      enableDomainEcho: () => {
        this.domainEchoMastery = true;
      },
      enableTriTowerArray: () => {
        this.triTowerMastery = true;
      },
      enableSwordFrostResonance: () => {
        this.swordFrostResonance = true;
      },
      enableOrbitFireMastery: () => {
        this.orbitFireMastery = true;
        this.orbitFireTimer = Math.max(this.orbitFireTimer, 6.0);
        this.syncOrbitSwordFireTint(true);
      },
      increaseCorpseDepth: (delta) => {
        this.maxCorpseDepth = Math.min(6, this.maxCorpseDepth + delta);
      },
      levelUpCustomOrRandom: (delta = 1) => {
        const customSlot = this.spellSlots.find((s) => s.slotKey === 'custom' && s.unlocked);
        const unlockedList = this.spellSlots.filter((s) => s.unlocked);
        const target =
          customSlot ?? unlockedList[Math.floor(Math.random() * Math.max(1, unlockedList.length))];
        if (target) {
          target.level += delta;
          target.maxCooldown = computeScaledCooldown(
            target.spec,
            target.level,
            this.inDomainBuff,
            this.realmCdMult * this.oathCdMult,
            target.branch,
            target.ascendStacks ?? 0
          );
          this.enqueuePendingBranchIfReady(target);
        }
      },
      boostReactionDamage: (mult) => {
        this.reactionDamageMult *= mult;
      },
    });
    if (!isBonusSweep) {
      this.activeRollForceHighRarity = false;
      if (this.pendingDoubleLevelJackpot) {
        this.pendingDoubleLevelJackpot = false;
        const unlocked = this.spellSlots.filter((s) => s.unlocked);
        if (unlocked.length > 0) {
          const bonusSlot = unlocked[Math.floor(Math.random() * unlocked.length)];
          bonusSlot.level += 1;
          bonusSlot.maxCooldown = computeScaledCooldown(
            bonusSlot.spec,
            bonusSlot.level,
            this.inDomainBuff,
            this.realmCdMult * this.oathCdMult,
            bonusSlot.branch,
            bonusSlot.ascendStacks ?? 0
          );
          this.enqueuePendingBranchIfReady(bonusSlot);
          this.addPop(this.heroX, 4.0, this.heroZ, `🌟 顿悟双升：${bonusSlot.spec.name} 额外 +1 重!`, '#fde047', 1.24, 'synergy');
        }
      }

      // Honor Chest Roulette Jackpot extraPicks (三花聚顶 3连 / 五气朝元 5连)!
      if (this.pendingChestJackpotBonusCards.length > 0) {
        const bonusCards = this.pendingChestJackpotBonusCards.filter((c) => c.id !== up.id && !c.isCursed);
        const extraRolls = this.pendingChestJackpotExtraRolls;
        this.pendingChestJackpotBonusCards = [];
        this.pendingChestJackpotExtraRolls = 0;

        let sweptCount = 0;
        for (const extraCard of bonusCards) {
          this.applyUpgrade(extraCard, true);
          sweptCount += 1;
        }
        if (extraRolls > 0) {
          const bonusWave = rollUpgrades(
            this.getUpgradeBuildState(),
            extraRolls,
            [up.id, ...bonusCards.map((c) => c.id)],
            { forceHighRarity: true, fusionWeightMult: this.forkFusionWeightMult }
          );
          for (const extraCard of bonusWave) {
            if (!extraCard.isCursed) {
              this.applyUpgrade(extraCard, true);
              sweptCount += 1;
            }
          }
        }
        if (sweptCount > 0) {
          const label = extraRolls > 0 ? `🌈 五气朝元 · 额外连收 ${sweptCount} 项天胡神通!` : `🌟 三花聚顶 · 同批 ${sweptCount + 1} 项仙法全收!`;
          this.addPop(this.heroX, 4.2, this.heroZ, label, '#fde047', 1.32, 'boss_counter');
          this.events.onToast(label);
        }
      }
    }
    this.pushHud();
  }

  public reviveWithTribulationClear(): void {
    this.ended = false;
    this.paused = false;
    this.gateHp = this.gateMaxHp;
    this.heroHp = this.heroMaxHp;
    this.heroInvuln = 2.0;
    if (this.runMode === 'tower') {
      this.dungeonTimerLeft = Math.max(this.dungeonTimerLeft, 30);
      this.waveTimer = 0;
    }
    feelTelemetry.recordRevive();

    sfx.playShieldBreak();
    platform.vibrate('heavy');
    this.triggerShake(0.45, 1.0);
    this.hitStopTimer = 0.045;

    for (let i = 0; i < MAX_MINIONS; i++) {
      const m = this.minions[i];
      if (m.alive && !m.dying) {
        this.damageMinion(i, 9999, 'thunder', 14, 6.2, []);
      }
    }
    if (this.boss && this.boss.alive) {
      this.boss.x = Math.min(ARENA_BOUNDS.maxX - 2, this.boss.x + 10);
      this.damageBoss(this.boss.maxHp * 0.18, this.boss.weakness);
    }
    this.addPop(this.heroX, 3.4, this.heroZ, '⚡ 天劫护山 · 满血复活!', '#ffe066', 1.35);
    this.pushHud();
  }

  private activateFusionInternal(fusionId: FusionRecipeId): void {
    if (this.activeFusions.has(fusionId)) return;
    this.activeFusions.add(fusionId);
    compendium.recordFusionUnlock(fusionId);
    feelTelemetry.recordFusionAwake(fusionId);
    const spec = getFusionSpec(fusionId);
    sfx.playBreakthrough();
    platform.vibrate('heavy');
    const fxHex = spec ? ELEMENT_META[spec.element].colorHex : 0xfde047;
    this.spawnShockwave(this.heroX, this.heroZ, 10.5, fxHex);
    this.castSeals.spawnSeal(this.heroX, this.heroZ, 7.2, 0xfde047, 0.56);
    this.glowBursts.emitRisingQi(this.heroX, this.heroZ, 4.5, fxHex, 28);
    if (spec) {
      this.addPop(
        this.heroX,
        3.9,
        this.heroZ,
        `☯ 合道超武飞升：${spec.icon}${spec.name}!`,
        spec.accent,
        1.38,
        'boss_counter'
      );
      this.events.onToast(`☯ 双法共鸣！已激活合道超武【${spec.name}】！`);
    }
  }

  private applyTranscensionAffixInternal(affix: TranscensionAffixId): void {
    const maxed = this.spellSlots.filter((s) => s.unlocked && s.level >= 5);
    const targets = maxed.length > 0 ? maxed : this.spellSlots.filter((s) => s.unlocked);
    for (const slot of targets) {
      slot.ascendStacks = (slot.ascendStacks ?? 0) + 1;
    }
    if (affix === 'cd_haste') {
      this.realmCdMult = Math.max(0.45, this.realmCdMult * 0.94);
    } else if (affix === 'shield_break') {
      this.shieldBreakMult = Math.min(3.0, this.shieldBreakMult * 1.25);
    }
    this.recomputeAllSlotCooldowns();
    this.addPop(this.heroX, 3.6, this.heroZ, '✦ 化境无极叠层 +1！', '#fde047', 1.26, 'synergy');
  }

  private applyCursedOathInternal(oathId: CursedOathId): void {
    if (this.activeOaths.includes(oathId)) return;
    this.activeOaths.push(oathId);
    compendium.recordOath(oathId);

    if (oathId === 'blood_sword') {
      this.globalDamageMult *= 1.55;
      this.heroMaxHp = Math.max(40, Math.round(this.heroMaxHp * 0.7));
      this.heroHp = Math.min(this.heroHp, this.heroMaxHp);
      this.oathTags.push('🩸 血祭剑心');
      this.addPop(this.heroX, 3.6, this.heroZ, '🩸 誓约【血祭剑心】伤+55% / 血-30%!', '#fb7185', 1.3, 'boss_counter');
    } else if (oathId === 'lone_blade') {
      this.towerSealed = true;
      this.towerCharges = 0;
      for (const tw of this.towers) this.scene.remove(tw.visual.root);
      this.towers = [];
      this.clearTowerLinks();
      // Matches upgrades.ts spec: +45% cast speed (1 / 1.45 ≈ 0.69) and +4 orbiting swords
      this.oathCdMult *= 0.69;
      this.orbitSwordCount = Math.min(12, this.orbitSwordCount + 4);
      this.syncOrbitSwords();
      this.oathTags.push('⚔️ 孤峰剑意');
      this.addPop(this.heroX, 3.6, this.heroZ, '⚔️ 誓约【孤峰剑意】封塔换攻速+45% / 护体剑+4!', '#f59e0b', 1.3, 'boss_counter');
    } else if (oathId === 'heavy_cast') {
      this.oathCdMult *= 1.35;
      this.oathRadiusMult *= 1.45;
      this.reactionDamageMult *= 1.75;
      this.oathTags.push('🌋 重器晚成');
      this.addPop(this.heroX, 3.6, this.heroZ, '🌋 誓约【重器晚成】范围+45% / 因果×1.75!', '#fb923c', 1.3, 'boss_counter');
    } else if (oathId === 'last_stand') {
      this.gateHp = Math.max(15, this.gateHp - Math.round(this.gateMaxHp * 0.2));
      this.gateFlash = 1.0;
      this.oathLastStand = true;
      this.addUltimateChargeInternal(35);
      this.oathTags.push('🔥 背水焚舟');
      this.addPop(this.heroX, 3.6, this.heroZ, '🔥 誓约【背水焚舟】残阵动态增伤 / 蓄能+60%!', '#f43f5e', 1.3, 'boss_counter');
    }

    this.recomputeAllSlotCooldowns();
  }

  private recomputeDualResonances(): void {
    const unlockedEls: ElementType[] = [];
    const customEls: ElementType[] = [];
    for (const slot of this.spellSlots) {
      if (!slot.unlocked) continue;
      if (slot.slotKey === 'custom') {
        customEls.push(slot.spec.primary);
        if (slot.spec.secondary !== slot.spec.primary) {
          customEls.push(slot.spec.secondary);
        }
      } else {
        unlockedEls.push(slot.spec.primary);
      }
      if (slot.infusedCore) {
        customEls.push(slot.infusedCore.element);
      }
    }
    for (const twKind of this.unlockedTowers) {
      unlockedEls.push(TOWER_CATALOG[twKind].element);
    }
    const prevCount = this.dualResonances.length;
    this.dualResonances = detectDualElementResonances(unlockedEls, customEls);
    computeDualResonanceBonuses(this.dualResonances, this.dualResonanceBonuses);
    if (this.dualResonances.length > prevCount && !this.onTitleScreen && !this.ended) {
      const newest = this.dualResonances[this.dualResonances.length - 1];
      this.addPop(this.heroX, 3.8, this.heroZ, `${newest.icon} ${newest.name}激活!`, '#fde047', 1.24, 'synergy');
    }
  }

  private getEffectiveDamageMult(): number {
    const dashMult = this.perfectDashBuffLeft > 0 ? 1.3 : 1.0;
    const ultMult = this.ultimateActiveLeft > 0 ? 1.4 : 1.0;
    const gateRatio = Math.max(0, Math.min(1, this.gateHp / Math.max(1, this.gateMaxHp)));
    const lastStandMult = this.oathLastStand ? 1 + (1 - gateRatio) * 1.2 : 1.0;
    return (
      this.globalDamageMult *
      this.getCausalDamageMult() *
      dashMult *
      ultMult *
      lastStandMult *
      this.dualResonanceBonuses.damageMult
    );
  }

  private syncOrbitSwords(): void {
    const count = this.ultimateActiveLeft > 0 ? 12 : this.orbitSwordCount;
    this.heroVisual.orbitSwords.forEach((sw, idx) => {
      sw.visible = idx < count;
    });
  }

  private syncOrbitSwordFireTint(lit: boolean): void {
    if (this.orbitFireVisualLit === lit) return;
    this.orbitFireVisualLit = lit;
    for (const sw of this.heroVisual.orbitSwords) {
      const mat = sw.material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        if (lit) {
          mat.color.setHex(0xff6b2c);
          mat.emissive.setHex(0xff3d00);
          mat.emissiveIntensity = 1.45;
        } else {
          mat.color.setHex(0xffe67a);
          mat.emissive.setHex(0xf59e0b);
          mat.emissiveIntensity = 1.0;
        }
      }
    }
  }

  private getCausalDamageMult(): number {
    return computeCausalDamageMult(this.causalCombo);
  }

  private spawnCausalTether(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    colorHex: number,
    arcHeight = 1.8,
    duration = 0.34
  ): void {
    this.beamPool.spawnTether(x0, y0, z0, x1, y1, z1, colorHex, arcHeight, 0.42, duration);
  }

  private recordCausalTrigger(
    synergyId: CausalSynergyId,
    label: string,
    icon: string,
    color: string,
    x: number,
    z: number,
    emitPop = true
  ): void {
    // Per-synergy ICD (0.38s) + global minimum cadence (0.16s) prevent AoE multi-hit runaway feedback loops
    const lastIdAt = this.lastCausalById.get(synergyId) ?? -99;
    if (this.elapsed - lastIdAt < 0.38 || this.elapsed - this.lastCausalGlobalAt < 0.16) {
      return;
    }
    this.lastCausalById.set(synergyId, this.elapsed);
    this.lastCausalGlobalAt = this.elapsed;

    this.causalCombo = Math.min(99, this.causalCombo + 1);
    if (this.causalCombo > this.maxCausalComboThisRun) {
      this.maxCausalComboThisRun = this.causalCombo;
    }
    this.causalDecayTimer = 4.8;
    this.totalCausalCount += 1;
    this.synergyCounts[synergyId] = (this.synergyCounts[synergyId] ?? 0) + 1;
    if (synergyId !== 'elemental_reaction') {
      compendium.recordCausal(synergyId);
    }
    this.addUltimateChargeInternal(3.2);

    // Causal CD Refund upgrade: shaves cooldown cleanly while respecting minimum 0.32s floor
    if (this.causalCdRefundSec > 0) {
      for (const slot of this.spellSlots) {
        if (slot.cooldownLeft > 0.32) {
          slot.cooldownLeft = Math.max(0.32, slot.cooldownLeft - this.causalCdRefundSec);
        }
      }
    }

    // Push into live Causal Feed (deduplicating rapid identical spam within 0.4s)
    const lastEntry = this.causalFeed[0];
    if (lastEntry && lastEntry.label === label && lastEntry.timeLeft > 3.7) {
      lastEntry.chainStep = this.causalCombo;
      lastEntry.timeLeft = 4.2;
    } else {
      this.causalFeedSeq += 1;
      this.causalFeed.unshift({
        id: `cf_${this.causalFeedSeq}`,
        label,
        icon,
        color,
        chainStep: this.causalCombo,
        timeLeft: 4.2,
      });
      if (this.causalFeed.length > 3) this.causalFeed.pop();
    }

    this.bus.emit('causal:triggered', {
      synergyId,
      label,
      combo: this.causalCombo,
      x,
      z,
    });
    sfx.playCausalResonance(this.causalCombo);

    if (emitPop) {
      const lastTs = this.lastCausalPopAt.get(synergyId) ?? -99;
      if (this.elapsed - lastTs >= 0.48) {
        this.lastCausalPopAt.set(synergyId, this.elapsed);
        this.addPop(x, 2.7, z, `${icon} ${label}!`, color, 1.06, 'synergy');
      }
    }

    // 4-Tier Heavenly Phenomenon Ladder (5 灵气涌潮 / 15 法则共鸣 / 30 因果改写 / 50 鸿蒙天劫) — 0 new DrawCalls!
    const currentTierSpec = getCausalTierForCombo(this.causalCombo);
    if (currentTierSpec && currentTierSpec.tier > this.causalTierReached) {
      this.causalTierReached = currentTierSpec.tier;
      this.lastEnlightenmentAt = this.elapsed;
      this.triggerCausalTierPhenomenon(currentTierSpec);
    } else if (this.totalCausalCount % 10 === 0 && this.elapsed - this.lastEnlightenmentAt >= 3.8) {
      this.lastEnlightenmentAt = this.elapsed;
      this.triggerEnlightenmentSurge();
    }
  }

  private pickComplementaryOmniscientElement(): ElementType {
    const iceLv = this.getSlotLevel('ice');
    const vortexLv = this.getSlotLevel('vortex');
    const thunderLv = this.getSlotLevel('lightning');
    if (iceLv >= vortexLv && iceLv >= thunderLv) return 'thunder';
    if (vortexLv >= thunderLv) return 'water';
    return 'fire';
  }

  private triggerCausalTierPhenomenon(spec: CausalTierSpec): void {
    if (spec.tier === 1) {
      this.triggerEnlightenmentSurge();
      return;
    }

    const tierHex = spec.tier === 2 ? 0xc084fc : spec.tier === 3 ? 0xf472b6 : 0xfde047;
    this.triggerShake(0.28 + spec.tier * 0.05, 0.52 + spec.tier * 0.12);
    this.spawnShockwave(this.heroX, this.heroZ, 9.0 + spec.tier * 1.4, tierHex);
    this.castSeals.spawnSeal(this.heroX, this.heroZ, 6.2 + spec.tier * 0.8, tierHex, 0.48);
    this.glowBursts.emitRisingQi(this.heroX, this.heroZ, 4.5, tierHex, 24);
    sfx.playBreakthrough();
    platform.vibrate('heavy');

    for (let i = 0; i < MAX_XP; i++) {
      if (this.xpGems[i].alive) this.xpGems[i].magnetized = true;
    }

    if (spec.tier === 2) {
      // 15 连击「法则共鸣」: Central Elemental Law Pillar + paint field + refresh towers!
      const domEl = this.pickComplementaryOmniscientElement();
      const pillarX = 6;
      const pillarZ = 0;
      this.beamPool.spawnSkyBolt(pillarX, pillarZ, ELEMENT_META[domEl].colorHex, 0.55);
      this.castSeals.spawnSeal(pillarX, pillarZ, 7.6, ELEMENT_META[domEl].colorHex, 0.56);
      this.elementalField.paintCircle(domEl, pillarX, pillarZ, 6.5, 1.0);
      for (const tw of this.towers) tw.fireTimer = 0.05;
      this.heroHp = Math.min(this.heroMaxHp, this.heroHp + Math.round(this.heroMaxHp * 0.1));
      this.gateHp = Math.min(this.gateMaxHp, this.gateHp + Math.round(this.gateMaxHp * 0.1));
      this.addPop(pillarX, 4.2, pillarZ, `⚡ 法则共鸣 ×${this.causalCombo} · 灵脉光柱!`, spec.color, 1.32, 'boss_counter');
    } else if (spec.tier === 3) {
      // 30 连击「因果改写」: 6s 万法通明 dual-element infusion!
      this.omniscientElementLeft = 6.0;
      this.omniscientElement = this.pickComplementaryOmniscientElement();
      const elMeta = ELEMENT_META[this.omniscientElement];
      this.addPop(
        this.heroX,
        4.1,
        this.heroZ,
        `☯ 因果改写 ×${this.causalCombo} · 万法通明 (${elMeta.icon}${elMeta.label}附魔 6秒)!`,
        spec.color,
        1.36,
        'boss_counter'
      );
      this.events.onToast(`☯ 30连击触发【因果改写 · 万法通明】：6 秒内全法术附带${elMeta.label}灵脉！`);
    } else if (spec.tier === 4) {
      // 50 连击「鸿蒙天劫」: Full-screen Heavenly Judgment — clear telegraphs, shred 25% Boss shield, grant 5 stones!
      for (const tg of this.telegraphs) {
        this.scene.remove(tg.outerRing);
        this.scene.remove(tg.fillDisc);
        disposeVfxObject(tg.outerRing);
        disposeVfxObject(tg.fillDisc);
      }
      this.telegraphs = [];

      const judgeDmg = Math.round((135 + this.level * 22) * this.getEffectiveDamageMult());
      for (const [bx, bz] of [
        [0, -4],
        [8, 0],
        [16, 4],
        [12, -5],
      ]) {
        this.beamPool.spawnSkyBolt(bx, bz, 0xfde047, 0.55);
        this.spawnShockwave(bx, bz, 8.2, 0xfde047);
      }
      for (let i = 0; i < MAX_MINIONS; i++) {
        const m = this.minions[i];
        if (m.alive && !m.dying) {
          this.damageMinion(i, judgeDmg, 'thunder', 10, 4.8, [], false);
        }
      }
      if (this.boss && this.boss.alive) {
        if (this.boss.shield > 0) {
          this.boss.shield = Math.max(0, this.boss.shield - Math.round(this.boss.maxShield * 0.25));
        }
        this.damageBoss(Math.round(judgeDmg * 1.4), this.boss.weakness, 0.5);
      }
      sectMeta.grantStones(5);
      this.addPop(
        this.heroX,
        4.4,
        this.heroZ,
        `🌩️ 鸿蒙天劫 ×${this.causalCombo} · 天道审判 (+5 灵石)!`,
        spec.color,
        1.45,
        'boss_counter'
      );
      this.events.onToast('🌩️ 50连击降下【鸿蒙天劫 · 天道审判】！清空红圈、重创大妖护盾并落 +5 灵石！');
    }
  }

  private triggerEnlightenmentSurge(): void {
    this.triggerShake(0.22, 0.42);
    this.spawnShockwave(this.heroX, this.heroZ, 7.8, 0xfde047);
    this.flipbookExplosions.spawnExplosion(this.heroX, 1.5, this.heroZ, 5.2, 0xfde047, 0.42);
    this.glowBursts.emitRisingQi(this.heroX, this.heroZ, 3.4, 0xfde047, 16);
    this.slashArcs.spawnCrossSlash(this.heroX, 1.4, this.heroZ, 4.2, 0xfde047);

    // Vacuum all XP gems on screen + shave 0.45s off every spell cooldown (keeping a 0.32s floor so no 0-CD spam!)
    for (let i = 0; i < MAX_XP; i++) {
      if (this.xpGems[i].alive) this.xpGems[i].magnetized = true;
    }
    for (const slot of this.spellSlots) {
      if (slot.cooldownLeft > 0.32) {
        slot.cooldownLeft = Math.max(0.32, slot.cooldownLeft - 0.45);
      }
    }

    this.addPop(
      this.heroX,
      3.8,
      this.heroZ,
      `⚡ 天道顿悟 ×${this.causalCombo} · 灵气涌潮!`,
      '#fde047',
      1.22,
      'synergy'
    );
  }

  private computeActiveBonds(): ActiveBondInfo[] {
    const bonds: ActiveBondInfo[] = [];
    if (this.triTowerArrays.length > 0 || this.triTowerMastery) {
      bonds.push({
        id: 'tri_tower_array',
        icon: '🔺',
        name: '三塔诛仙阵',
        tier: this.triTowerMastery ? 2 : 1,
        desc: this.triTowerArrays.length > 0 ? '紫金三角大阵运转中' : '场立 3 塔成闭环即触发',
      });
    }
    if (this.orbitFireMastery || this.orbitFireTimer > 0) {
      bonds.push({
        id: 'orbit_fire',
        icon: '🔥',
        name: '护体炎剑',
        tier: this.orbitFireMastery ? 2 : 1,
        desc: this.orbitFireMastery ? '炎剑常驻灼烧' : `炎剑燃刃 ${Math.ceil(this.orbitFireTimer)}s`,
      });
    }
    if (this.domainEchoMastery || this.inDomainBuff) {
      bonds.push({
        id: 'domain_echo',
        icon: '☯️',
        name: '剑域回响',
        tier: this.domainEchoMastery ? 2 : 1,
        desc: this.domainEchoMastery ? '阵眼释法必发回响' : '阵眼共鸣 35% 回响',
      });
    }
    if (this.causalCdRefundSec > 0) {
      bonds.push({
        id: 'causal_cd_refund',
        icon: '⏳',
        name: '因果回溯',
        tier: 2,
        desc: `因果返还 -${this.causalCdRefundSec.toFixed(2)}s 冷却`,
      });
    }
    if (this.maxCorpseDepth > 3) {
      bonds.push({
        id: 'domino_corpse',
        icon: '💣',
        name: '多米诺尸爆',
        tier: 2,
        desc: `连环尸爆深度 ×${this.maxCorpseDepth}`,
      });
    }
    if (this.swordFrostResonance) {
      bonds.push({
        id: 'sword_frost',
        icon: '❄️',
        name: '玄冰剑心',
        tier: 2,
        desc: '玄冰剑命中冻结迸发追踪冰棱',
      });
    }
    return bonds;
  }

  private getSlotLevel(slotKey: string): number {
    const slot = this.spellSlots.find((s) => s.slotKey === slotKey && s.unlocked);
    return slot ? slot.level : 0;
  }

  private fireTowerInstantVolley(tw: ActiveTower, targetX: number, targetZ: number, bonusElement?: ElementType): void {
    const spec = TOWER_CATALOG[tw.kind];
    const dmg = Math.round(
      (spec.baseDamage + this.level * 7) * this.getEffectiveDamageMult() * this.appliedMetaBonuses.towerDamageMult
    );
    const el: ElementType = bonusElement ?? spec.element;
    const baseAng = Math.atan2(targetZ - tw.z, targetX - tw.x);
    const swordSlot = this.spellSlots.find((s) => s.slotKey === 'sword');
    const inheritSeekChain =
      bonusElement === 'metal' && swordSlot?.branch === 'sword_myriad' && this.activeFusions.has('fusion_tower_sword');
    this.spawnCausalTether(tw.x, 2.7, tw.z, targetX, 1.0, targetZ, ELEMENT_META[el].colorHex, 1.3, 0.26);
    for (let k = -1; k <= 1; k++) {
      const ang = baseAng + k * 0.16;
      this.spawnProjectile({
        x: tw.x + Math.cos(ang) * 0.7,
        z: tw.z + Math.sin(ang) * 0.7,
        vx: Math.cos(ang) * 33,
        vz: Math.sin(ang) * 33,
        damage: dmg,
        element: el,
        pierce: inheritSeekChain ? 5 : 4,
        scale: 1.08,
        colorHex: inheritSeekChain ? 0x67e8f9 : ELEMENT_META[el].colorHex,
        trajectory: inheritSeekChain ? 'seek_chain' : 'homing',
        isChild: true,
        icdGroup: 'standard_3hit',
        gaugeUnits: WEAK_GAUGE_UNITS,
      });
    }
  }

  private buildCombatContext(slot?: EquippedSpellSlot): CombatContext {
    const isCustom = slot?.slotKey === 'custom';
    const pinnedMult = isCustom ? this.appliedMetaBonuses.pinnedDamageMult : 1.0;
    return {
      heroX: this.heroX,
      heroZ: this.heroZ,
      level: this.level,
      globalDamageMult: this.getEffectiveDamageMult() * pinnedMult,
      inDomainBuff: this.inDomainBuff,
      branch: slot?.branch,
      radiusMult: this.oathRadiusMult,
      isUltimateActive: this.ultimateActiveLeft > 0,
      infusedCore: slot?.infusedCore,
      ascendStacks: slot?.ascendStacks ?? 0,
      activeFusions: [...this.activeFusions],
      omniscientElement: this.omniscientElementLeft > 0 ? this.omniscientElement : null,
      myriadVolleyIndex: this.myriadVolleyIndex,
      findNearestEnemy: (x, z, range) => this.findNearestEnemy(x, z, range),
      findDensestCluster: () => this.findDensestCluster(),
      getBossPosition: () => (this.boss && this.boss.alive ? { x: this.boss.x, z: this.boss.z } : null),
      spawnProjectile: (opts) => this.spawnProjectile(opts),
      onMyriadVolleyHalo: (opts) => {
        // Upright 4.8m/5.8m cyan-gold Bagua Sword Halo behind hero (0 extra DC via InstancedCastSealPool!)
        this.castSeals.spawnVerticalHalo(
          this.heroX - 0.85,
          2.2,
          this.heroZ,
          Math.PI * 0.5,
          opts.radius,
          opts.colorHex,
          opts.isGrandBurst ? 0.56 : 0.45
        );
        if (opts.isGrandBurst) {
          this.addPop(this.heroX, 3.8, this.heroZ, '✨ 万剑归宗 · 诛仙剑海!', '#fde047', 1.32, 'synergy');
        }
        // Pre-assign anti-overkill targets into zero-GC scratch buffer for all swords in this volley
        assignMyriadTargets(
          this.heroX,
          this.heroZ,
          opts.swordCount,
          this.minions,
          this.boss,
          this.myriadTargetScratch
        );
        this.myriadAssignedCursor = 0;
        this.myriadAssignedTotal = Math.min(opts.swordCount, this.myriadTargetScratch.length);
      },
      spawnMyriadHoverSword: (opts) => {
        const assignedTarget =
          opts.targetIdx !== undefined
            ? opts.targetIdx
            : this.myriadAssignedCursor < this.myriadAssignedTotal
              ? this.myriadTargetScratch[this.myriadAssignedCursor++]
              : NO_TARGET_IDX;

        const sx = this.heroX - Math.cos(opts.hoverAngle) * opts.hoverRadius;
        const sz = this.heroZ + Math.sin(opts.hoverAngle) * opts.hoverRadius;

        // Subtle pre-aim cyan-gold lock-on thread for Boss & Elites (0 extra DC via DynamicBeamPool!)
        if (assignedTarget === BOSS_TARGET_IDX && this.boss && this.boss.alive && this.myriadAssignedCursor <= 3) {
          this.beamPool.spawnTether(sx, opts.hoverHeight ?? 2.2, sz, this.boss.x, 1.8, this.boss.z, opts.colorHex, 1.1, 0.18, 0.18);
          this.shockwavePool.spawn(this.boss.x, this.boss.z, 2.8, opts.colorHex, 0.24);
        } else if (assignedTarget >= 0 && assignedTarget < MAX_MINIONS) {
          const tm = this.minions[assignedTarget];
          if (tm.alive && !tm.dying && tm.isElite && this.myriadAssignedCursor <= 4) {
            this.beamPool.spawnTether(sx, opts.hoverHeight ?? 2.2, sz, tm.x, 1.2, tm.z, opts.colorHex, 0.9, 0.16, 0.16);
          }
        }

        const outAng = opts.hoverAngle * 0.45;
        this.spawnProjectile({
          x: sx,
          z: sz,
          vx: Math.cos(outAng) * MYRIAD_SWORD_CONFIG.baseSpeed,
          vz: Math.sin(outAng) * MYRIAD_SWORD_CONFIG.baseSpeed,
          damage: opts.damage,
          element: opts.element,
          pierce: opts.pierce,
          scale: opts.scale,
          colorHex: opts.colorHex,
          trajectory: 'seek_chain',
          triggers: opts.triggers,
          hoverTimer: opts.hoverDelay,
          hoverAngle: opts.hoverAngle,
          hoverRadius: opts.hoverRadius,
          hoverHeight: opts.hoverHeight,
          targetIdx: assignedTarget,
          icdGroup: opts.icdGroup ?? 'standard_3hit',
          gaugeUnits: opts.gaugeUnits ?? WEAK_GAUGE_UNITS,
          isRingBurst: opts.isRingBurst,
        });
      },
      spawnFrostWave: (opts) => this.spawnFrostWaveEffect(opts),
      spawnIceDragon: (opts) => this.spawnIceDragonEffect(opts),
      spawnSwordDomain: (opts) => this.spawnSwordDomainEffect(opts),
      spawnVortex: (opts) => this.spawnVortexEffect(opts),
      spawnMeteorDrop: (opts) => this.spawnMeteorEffect(opts),
      castLightningChain: (opts) => this.execLightningChain(opts),
      deployTower: (kind, x, z) => this.deployTowerAt(kind, x, z),
      spawnShockwave: (x, z, r, hex) => this.spawnShockwave(x, z, r, hex),
      spawnCastSlash: (x, z, angle, colorHex, scale = 3.0) => {
        this.slashArcs.spawnSlash(x, 1.05, z, -angle, scale, colorHex, 0.22);
        this.castSeals.spawnSeal(x, z, scale * 1.15, colorHex, 0.36);
        this.glowBursts.emitDirectionalSparks(x, 1.0, z, Math.cos(angle), Math.sin(angle), colorHex, 6, 0.55);
      },
      spawnGrandSword: (opts) => this.spawnGrandSwordEffect(opts),
      spawnSkySwordRain: (opts) => this.spawnSkySwordRainEffect(opts),
      addPop: (x, y, z, text, color, scale) => this.addPop(x, y, z, text, color, scale),
      triggerShake: (dur, mag) => this.triggerShake(dur, mag),
      paintField: (el, x, z, r, str = 0.85) => this.elementalField.paintCircle(el, x, z, r, str),
      onTowerVolleyCommand: (tx, tz, bonusEl) => {
        for (const tw of this.towers) {
          this.fireTowerInstantVolley(tw, tx, tz, bonusEl);
        }
      },
      castRingBarrage: (opts) => {
        for (let r = 0; r < opts.count; r++) {
          const ang = (r / Math.max(1, opts.count)) * Math.PI * 2;
          this.spawnProjectile({
            x: opts.x + Math.cos(ang) * 1.1,
            z: opts.z + Math.sin(ang) * 1.1,
            vx: Math.cos(ang) * 31,
            vz: Math.sin(ang) * 31,
            damage: opts.damage,
            element: opts.element,
            pierce: 4,
            scale: 0.96,
            colorHex: opts.colorHex,
            trajectory: 'homing',
            triggers: opts.triggers,
            isChild: true,
          });
        }
        this.spawnShockwave(opts.x, opts.z, 5.4, opts.colorHex);
      },
    };
  }

  private castSlot(slot: EquippedSpellSlot, isEcho = false): void {
    if (!slot.unlocked) return;
    if (slot.slotKey === 'sword' && !isEcho && slot.branch === 'sword_myriad') {
      this.myriadVolleyIndex += 1;
      this.spawnMyriadArrayCenterpiece(this.heroX, this.heroZ, slot.level >= 5 ? 16 : 12, ELEMENT_META[slot.spec.primary].colorHex);
    } else if (slot.slotKey === 'sword' && !isEcho && slot.branch === 'sword_tempest') {
      const chakramDmg = Math.round((46 + slot.level * 18) * this.getEffectiveDamageMult());
      const tgt = this.findNearestEnemy(this.heroX, this.heroZ, 30);
      const ang = tgt ? Math.atan2(tgt.z - this.heroZ, tgt.x - this.heroX) : 0;
      this.spawnChakramWheelEffect(this.heroX + 1.0, this.heroZ, ang, chakramDmg, slot.spec.primary, slot.spec.triggers);
    }
    const ctx = this.buildCombatContext(slot);
    if (slot.spec.isCustom && !isEcho) {
      this.addPop(
        this.heroX,
        3.2,
        this.heroZ,
        `✨ ${slot.spec.name}!`,
        ELEMENT_META[slot.spec.primary].cssColor,
        1.18,
        'synergy'
      );
      platform.vibrate('medium');
    }
    executeSpellSpec(slot.spec, slot.level, ctx);

    if (!isEcho) {
      slot.maxCooldown = computeScaledCooldown(
        slot.spec,
        slot.level,
        this.inDomainBuff,
        this.realmCdMult * this.oathCdMult,
        slot.branch,
        slot.ascendStacks ?? 0
      );
      slot.cooldownLeft = slot.maxCooldown;
      this.bus.emit('spell:cast', {
        spellId: slot.spec.id,
        spellName: slot.spec.name,
        element: slot.spec.primary,
      });

      // SYNERGY #7: 剑域回响 (uses getEffectiveDamageMult so Ultimate/Dash/Oaths apply cleanly!)
      if (
        this.inDomainBuff &&
        slot.spec.carrier !== 'sword_domain' &&
        slot.spec.carrier !== 'deploy_turret'
      ) {
        const echoChance = this.domainEchoMastery ? 1.0 : 0.35;
        if (Math.random() < echoChance) {
          const domain = this.areaEffects.find((ae) => ae.kind === 'sword_domain');
          if (domain) {
            this.spawnCausalTether(domain.x, 1.6, domain.z, this.heroX, 1.35, this.heroZ, 0xfde047, 1.5, 0.36);
          }
          const echoDmg = Math.round((28 + this.level * 6 + slot.level * 8) * this.getEffectiveDamageMult());
          if (slot.spec.primary === 'thunder') {
            this.execLightningChain({
              originX: this.heroX,
              originZ: this.heroZ,
              maxTargets: this.domainEchoMastery ? 7 : 5,
              damage: echoDmg,
              element: 'thunder',
              colorHex: 0xfde047,
              range: 18,
              triggers: slot.spec.triggers,
              level: slot.level,
              branchCount: 2,
            });
          } else {
            const target = this.findNearestEnemy(this.heroX, this.heroZ, 30);
            const baseAng = target ? Math.atan2(target.z - this.heroZ, target.x - this.heroX) : 0;
            const echoBlades = this.domainEchoMastery ? 6 : 4;
            for (let b = 0; b < echoBlades; b++) {
              const frac = b / (echoBlades - 1) - 0.5;
              const ang = baseAng + frac * 0.65;
              this.spawnProjectile({
                x: this.heroX + 0.7,
                z: this.heroZ,
                vx: Math.cos(ang) * 33,
                vz: Math.sin(ang) * 33,
                damage: echoDmg,
                element: slot.spec.primary,
                pierce: 4,
                scale: 1.08,
                colorHex: 0xfde047,
                trajectory: 'homing',
                triggers: slot.spec.triggers,
                isChild: true,
              });
            }
          }
          this.recordCausalTrigger('domain_echo', '剑域回响', '☯️✨', '#fde047', this.heroX, this.heroZ, true);
        }
      }

      // Codex Pinned Spell Star Echo Chance + Custom Spell Lv3+ Milestone 「大道连发」
      const pinnedEcho =
        slot.slotKey === 'custom' &&
        this.appliedMetaBonuses.pinnedEchoChance > 0 &&
        Math.random() < this.appliedMetaBonuses.pinnedEchoChance;
      if (slot.slotKey === 'custom' && (slot.level >= 3 || pinnedEcho)) {
        const meta = ELEMENT_META[slot.spec.primary];
        const bonusCount = slot.level >= 5 ? 8 : 5;
        const target = ctx.getBossPosition() ?? this.findDensestCluster();
        const baseAng = Math.atan2(target.z - this.heroZ, target.x - this.heroX);
        const burstDmg = Math.round(
          (34 + slot.level * 12) * this.getEffectiveDamageMult() * this.appliedMetaBonuses.pinnedDamageMult
        );
        for (let b = 0; b < bonusCount; b++) {
          const frac = b / Math.max(1, bonusCount - 1) - 0.5;
          const ang = baseAng + frac * 0.9;
          this.spawnProjectile({
            x: this.heroX + 0.8,
            z: this.heroZ,
            vx: Math.cos(ang) * 32,
            vz: Math.sin(ang) * 32,
            damage: burstDmg,
            element: slot.spec.primary,
            pierce: 4,
            scale: 1.15,
            colorHex: meta.colorHex,
            trajectory: 'homing',
            triggers: slot.spec.triggers,
            isChild: true,
          });
        }
        this.spawnShockwave(target.x, target.z, 4.8, meta.colorHex);
      }
    }
  }

  // ==================== INPUTS & RESIZE ====================

  private resize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.viewW = w;
    this.viewH = h;
    const rawDpr = window.devicePixelRatio || 1;
    const maxDpr = this.qualityPreset === 'eco' ? 1.0 : this.qualityPreset === 'medium' ? 1.35 : 2.0;
    this.dpr = Math.min(rawDpr, maxDpr);

    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.dpr);
    this.composer.setSize(w, h);
    // Keep UnrealBloomPass at half resolution to slash GPU fragment cost while preserving silky glow
    const halfW = Math.max(1, Math.floor(w * 0.5));
    const halfH = Math.max(1, Math.floor(h * 0.5));
    this.bloomPass.setSize(Math.max(1, Math.floor(w * this.dpr * 0.5)), Math.max(1, Math.floor(h * this.dpr * 0.5)));
    this.bloomPass.resolution.set(halfW, halfH);
    this.glowBursts.setPixelRatio(this.dpr);

    this.camera.aspect = w / Math.max(1, h);
    const isPortrait = this.camera.aspect < 1.0;
    this.camera.fov = isPortrait ? 44 : 35;
    const zoomFactor = isPortrait
      ? Math.min(2.18, 1.48 / Math.max(0.56, this.camera.aspect))
      : this.camera.aspect < 1.55
        ? 1.55 / Math.max(0.9, this.camera.aspect)
        : 1;
    this.baseCamPos.set(isPortrait ? -3.5 : -6.2, 41.5 * zoomFactor, 34.5 * zoomFactor);
    this.camLookAt.set(isPortrait ? 1.0 : -0.6, 0.2, 0.4);
    this.camera.updateProjectionMatrix();

    this.hudCanvas.width = Math.floor(w * this.dpr);
    this.hudCanvas.height = Math.floor(h * this.dpr);
    this.hudCanvas.style.width = `${w}px`;
    this.hudCanvas.style.height = `${h}px`;
  };

  private bindInputs(): void {
    window.addEventListener('resize', this.resize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.hudCanvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    platform.setKeepScreenOn(false);
    this.unsubMemoryWarning?.();
    this.unsubMemoryWarning = null;
    this.unsubFeelTelemetry?.();
    this.unsubFeelTelemetry = null;
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.hudCanvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.clearDynamicMeshes();
    this.glowBursts.dispose();
    this.slashArcs.dispose();
    this.flipbookExplosions.dispose();
    this.swordRibbons.dispose();
    this.castSeals.dispose();
    this.dashGhosts.dispose();
    this.beamPool.dispose();
    this.shockwavePool.dispose();
    this.beastVisual.dispose();
    this.portalVisual.dispose();
    this.elementalField.dispose();
    this.fieldGroundMesh.geometry.dispose();
    this.fieldGroundMat.dispose();
    this.minionIceMat.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    sfx.unlock();
    const k = e.key.toLowerCase();
    this.keys.add(k);
    if (k === ' ' || k === 'shift') {
      e.preventDefault();
      this.triggerDash();
    } else if (k === 'e') {
      this.triggerDeployTower();
    } else if (k === 'r') {
      this.cycleTowerKind();
    } else if (k === 'q') {
      this.triggerUltimate();
    } else if (k === '1') this.triggerManualSpell('sword');
    else if (k === '2') this.triggerManualSpell('ice');
    else if (k === '3') this.triggerManualSpell('lightning');
    else if (k === '4') this.triggerManualSpell('vortex');
    else if (k === '5') this.triggerManualSpell('custom');
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
  };

  private onPointerDown = (e: PointerEvent): void => {
    sfx.unlock();
    if (this.paused || this.ended) return;
    const touchRatio = this.viewW < this.viewH ? 0.92 : 0.85;
    if (e.clientX <= this.viewW * touchRatio) {
      this.joystick.active = true;
      this.joystick.pointerId = e.pointerId;
      this.joystick.originX = e.clientX;
      this.joystick.originY = e.clientY;
      this.joystick.currX = e.clientX;
      this.joystick.currY = e.clientY;
      this.joystick.dx = 0;
      this.joystick.dz = 0;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.joystick.active || e.pointerId !== this.joystick.pointerId) return;
    this.joystick.currX = e.clientX;
    this.joystick.currY = e.clientY;
    const dx = e.clientX - this.joystick.originX;
    const dy = e.clientY - this.joystick.originY;
    const maxR = 54;
    const dist = Math.hypot(dx, dy);
    if (dist > 4) {
      const clamped = Math.min(dist, maxR) / maxR;
      this.joystick.dx = (dx / dist) * clamped;
      this.joystick.dz = (dy / dist) * clamped;
    } else {
      this.joystick.dx = 0;
      this.joystick.dz = 0;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.joystick.active || e.pointerId !== this.joystick.pointerId) return;
    this.joystick.active = false;
    this.joystick.dx = 0;
    this.joystick.dz = 0;
  };

  // ==================== SPAWNING ====================

  private spawnMinion(x?: number, z?: number, elite = false): void {
    const slotIdx = this.minions.findIndex((m) => !m.alive);
    if (slotIdx < 0) return;
    const slot = this.minions[slotIdx];
    this.icdTracker.clearEntity(slotIdx);

    const stage = getStageSpec(this.currentStageId);
    const effectiveStageIdx = this.runMode === 'stage' ? stage.index : Math.max(1, stage.index);
    const arch = pickWeightedArchetype(this.wave, effectiveStageIdx);
    let hpMult = stage.enemyHpMult;
    let speedMult = stage.enemySpeedMult;
    if (this.runMode === 'mine') {
      hpMult = 0.55;
      speedMult = 1.15;
    } else if (this.runMode === 'tower') {
      const tSpec = getTowerFloorSpec(Math.max(1, this.towerFloor));
      hpMult = tSpec.enemyHpMult;
      speedMult = tSpec.enemySpeedMult;
    } else if (this.runMode === 'boss_trial') {
      hpMult = 0.85;
      speedMult = 0.95;
    } else if (this.runMode === 'weekly_trial' && this.weeklySpec) {
      hpMult = this.weeklySpec.combinedEnemyHpMult;
      speedMult = this.weeklySpec.combinedEnemySpeedMult;
    }
    const waveScale = (1 + (this.wave - 1) * 0.34) * hpMult;

    slot.alive = true;
    slot.archetypeId = arch.id;
    slot.isElite = elite;
    slot.dying = false;
    slot.dieTimer = 0;
    slot.x = x ?? ARENA_BOUNDS.spawnX + Math.random() * 5.0;
    slot.z = z ?? (Math.random() - 0.5) * 23.8;
    slot.y = 0;
    slot.vx = 0;
    slot.vy = 0;
    slot.vz = 0;
    slot.maxHp = Math.round(arch.baseHp * waveScale * (elite ? 8.2 : 1));
    slot.hp = slot.maxHp;
    slot.speed =
      arch.speed *
      (0.9 + Math.random() * 0.25) *
      (1 + (this.wave - 1) * 0.04) *
      speedMult *
      (elite ? 0.85 : 1);
    slot.scale = arch.scale * (elite ? 2.05 : 0.92 + Math.random() * 0.16);
    slot.xpValue = elite ? arch.xpValue * 6 : arch.xpValue;
    slot.gateDamage = elite ? arch.gateDamage * 3 : arch.gateDamage;
    slot.element = arch.element;
    slot.hitFlash = 0;
    slot.freezeTimer = 0;
    slot.burnTimer = 0;
    slot.shockTimer = 0;
    slot.poisonTimer = 0;
    slot.conductiveTimer = 0;
    slot.fragileTimer = 0;
    slot.squash = 1;
    slot.spinVel = 0;
    slot.rotY = Math.PI + (Math.random() - 0.5) * 0.32;
    slot.rotX = 0;
    slot.color.setHex(arch.colorHex);
    slot.hornColor.setHex(arch.hornColorHex);
    // Map each archetype to its exact 4x2 cell in minions_atlas.png with inset preventing mipmap seam bleed
    slot.atlasCol = arch.atlasCol ?? 0;
    slot.atlasRow = arch.atlasRow ?? 0;
    slot.behaviorTag = arch.behaviorTag ?? null;
    slot.shellBroken = false;
    slot.behaviorTimer = 1.6 + Math.random() * 1.4;
    const uvRect = computeAtlasUvRect(slot.atlasCol, slot.atlasRow);
    slot.uvOffsetX = uvRect.u0;
    slot.uvOffsetY = uvRect.v0;
  }

  private spawnBoss(bossId: string): void {
    if (this.boss && this.boss.alive) return;
    const spec = BOSS_CATALOG[bossId] ?? BOSS_CATALOG.flame_lord;
    const visual = createBossVisual(spec.element, spec.id);
    visual.root.position.set(24.5, 0, 0);
    this.scene.add(visual.root);

    // Upgrade Boss shield dome with our animated hexagonal crystalline Fresnel shield + crack feedback
    const prevMat = visual.shieldMesh.material;
    if (prevMat instanceof THREE.Material) prevMat.dispose();
    const fresnelShieldMat = createFresnelShieldShaderMaterial(ELEMENT_META[spec.element].colorHex);
    fresnelShieldMat.uniforms.uOpacity.value = 0.86;
    visual.shieldMesh.material = fresnelShieldMat;
    visual.shieldMesh.onBeforeRender = () => {};

    const stage = getStageSpec(this.currentStageId);
    const weakness = getWeaknessElement(spec.element);
    const baseMult =
      this.runMode === 'tower'
        ? getTowerFloorSpec(Math.max(1, this.towerFloor)).enemyHpMult * 0.9
        : (1 + Math.max(0, this.wave - 3) * 0.26) * stage.enemyHpMult;
    const maxHp = Math.round(spec.baseHp * baseMult);
    const maxShield = Math.round(spec.baseShield * baseMult);

    this.bossSecretTriggeredThisBoss = false;
    this.bossPerfectDashCount = 0;
    this.bossSuperconductHits = 0;
    this.lastBossCtx = { bossId: spec.id, bossName: spec.name, bossHpPctLeft: 1.0 };

    this.boss = {
      alive: true,
      spec,
      weakness,
      phase: 1,
      x: 24.5,
      z: 0,
      hp: maxHp,
      maxHp,
      shield: maxShield,
      maxShield,
      hitFlash: 0,
      stunTimer: 0,
      burnAntiHealTimer: 0,
      attackTimer: 1.35,
      recentHpDmg: 0,
      recentShieldDmg: 0,
      traitTimer: spec.trait === 'day_night_shift' ? 8.0 : 4.2,
      isDayPhase: true,
      inhaleWindowLeft: 0,
      secretCounterHits: 0,
      visual,
      fresnelShieldMat,
    };

    this.bossSpawnElapsed = this.elapsed;
    sfx.playHeavySlam();
    this.triggerShake(0.38, 0.85);
    this.bus.emit('boss:spawned', { name: spec.name, element: spec.element, weakness });
    analytics.track('boss_spawn', {
      stage_id: this.currentStageId,
      wave: this.wave,
      boss_id: spec.id,
    });
    this.events.onBossAppear(spec.name, spec.element, weakness, spec.traitHint);
  }

  // ==================== ADVANCED 3D SPELL EFFECT BUILDERS ====================

  private spawnProjectile(opts: {
    x: number;
    z: number;
    vx: number;
    vz: number;
    damage: number;
    element: ElementType;
    pierce: number;
    scale: number;
    colorHex: number;
    trajectory?: TrajectoryBehavior;
    triggers?: SpellTrigger[];
    isChild?: boolean;
    isMega?: boolean;
    icdGroup?: IcdGroup;
    gaugeUnits?: number;
    hoverTimer?: number;
    hoverAngle?: number;
    hoverRadius?: number;
    hoverHeight?: number;
    targetIdx?: number;
    isRingBurst?: boolean;
  }): void {
    const slot = this.projectiles.find((p) => !p.alive);
    if (!slot) return;
    const traj = opts.trajectory ?? 'straight';
    slot.alive = true;
    slot.x = opts.x;
    slot.y = opts.hoverHeight ?? (opts.isMega ? 1.15 : 0.95);
    slot.z = opts.z;
    slot.vx = opts.vx;
    slot.vz = opts.vz;
    slot.speed = Math.max(18, Math.hypot(opts.vx, opts.vz));
    slot.damage = opts.damage;
    slot.element = opts.element;
    slot.pierceLeft = opts.pierce;
    slot.life =
      traj === 'seek_chain'
        ? 2.6 + (opts.hoverTimer ?? 0)
        : traj === 'boomerang'
          ? 2.1
          : opts.isMega
            ? 1.95
            : 1.7;
    slot.age = 0;
    slot.scale = opts.scale;
    slot.color.setHex(opts.colorHex);
    slot.hitIdCount = 0;
    slot.trajectory = traj;
    slot.returning = false;
    slot.triggers = opts.triggers ? [...opts.triggers] : [];
    slot.isChild = Boolean(opts.isChild);
    slot.isMega = Boolean(opts.isMega);
    slot.fireInfused = false;
    slot.frostInfused = false;
    slot.steamBurstDone = false;
    slot.hoverTimer = opts.hoverTimer ?? 0;
    slot.hoverAngle = opts.hoverAngle ?? 0;
    slot.hoverRadius = opts.hoverRadius ?? MYRIAD_SWORD_CONFIG.hoverBaseRadius;
    slot.hoverHeight = opts.hoverHeight ?? 2.0;
    slot.targetIdx = opts.targetIdx ?? NO_TARGET_IDX;
    slot.reseekCount = 0;
    slot.bossLoopCount = 0;
    slot.bossOrbitTimer = 0;
    slot.icdGroup = opts.icdGroup ?? (opts.isMega ? 'zero_icd' : 'standard_3hit');
    slot.gaugeUnits = opts.gaugeUnits ?? (opts.isMega ? STRONG_GAUGE_UNITS : WEAK_GAUGE_UNITS);
    slot.isRingBurst = Boolean(opts.isRingBurst);
    slot.prismSplitDone = false;
    slot.portalWarped = false;

    const allowRibbon = !slot.isChild || this.vfxBudget.getState().allowChildRibbons;
    if (allowRibbon) {
      const ribbonW = opts.isMega
        ? 0.68
        : traj === 'seek_chain'
          ? 0.29 * opts.scale
          : (opts.isChild ? 0.16 : 0.24) * opts.scale;
      slot.ribbonId = this.swordRibbons.startRibbon(opts.x, slot.y, opts.z, opts.colorHex, ribbonW);
    } else {
      slot.ribbonId = -1;
    }
  }

  /** 8-Segment Slithering 3D Ice Dragon that leaves a glowing conductive Frost Road! */
  private spawnIceDragonEffect(opts: {
    x: number;
    z: number;
    speed: number;
    radius: number;
    damage: number;
    element: ElementType;
    primaryHex: number;
    secondaryHex: number;
    triggers?: SpellTrigger[];
    level?: number;
    phaseOffset?: number;
    frostDuration?: number;
    branch?: SkillBranchId;
  }): void {
    const { group, segments } = buildIceDragonMesh(opts.primaryHex, opts.secondaryHex);
    group.position.set(opts.x, 0, opts.z);
    this.scene.add(group);
    const dragonRibbon = new DragonRibbonTrail(opts.x, 1.15, opts.z, opts.primaryHex);
    this.scene.add(dragonRibbon.mesh);
    this.glowBursts.emitFrostMist(opts.x, 1.2, opts.z, opts.primaryHex, 8);

    this.areaEffects.push({
      kind: 'ice_dragon',
      x: opts.x,
      z: opts.z,
      baseZ: opts.z,
      vx: opts.speed,
      vz: 0,
      radius: opts.radius,
      damage: opts.damage,
      element: opts.element,
      life: 0,
      maxLife: 2.35,
      tickTimer: 0,
      trailTimer: 0,
      vfxTimer: 0,
      meteorTimer: 0.25,
      level: opts.level ?? 1,
      branch: opts.branch,
      phaseOffset: opts.phaseOffset ?? 0,
      frostDuration: opts.frostDuration ?? 4.5,
      mesh: group,
      segments,
      dragonRibbon,
      triggers: opts.triggers ?? [],
    });
  }

  /** Rotating 3D Golden Bagua Sword Domain (hero standing inside gets +47% Cast Speed + 30% Damage!) */
  private spawnSwordDomainEffect(opts: {
    x: number;
    z: number;
    radius: number;
    damage: number;
    duration: number;
    element: ElementType;
    primaryHex: number;
    triggers?: SpellTrigger[];
    level?: number;
  }): void {
    // Keep at most 1 active Sword Domain at a time (cleanly refreshing position & duration without additive stacking)
    for (let i = this.areaEffects.length - 1; i >= 0; i--) {
      const existing = this.areaEffects[i];
      if (existing.kind === 'sword_domain') {
        this.scene.remove(existing.mesh);
        disposeVfxObject(existing.mesh);
        this.areaEffects.splice(i, 1);
      }
    }

    let group: THREE.Group;
    let vfxVariant: ActiveAreaEffect['vfxVariant'];
    if (this.activeFusions.has('fusion_sword_ice')) {
      group = buildFusionSwordIceMesh(opts.radius);
      vfxVariant = 'fusion_sword_ice';
    } else if (opts.element === 'void' || this.activeFusions.has('fusion_tower_sword')) {
      group = buildArmillaryVoidMesh(opts.radius);
      vfxVariant = 'armillary_void';
    } else {
      group = buildSwordDomainMesh(opts.radius, opts.primaryHex);
    }
    group.position.set(opts.x, 0, opts.z);
    this.scene.add(group);
    this.elementalField.paintElement(opts.element === 'void' ? 'void' : 'metal', opts.x, opts.z, opts.radius * 0.9, 0.95);
    this.glowBursts.emitRisingQi(opts.x, opts.z, opts.radius * 0.9, opts.primaryHex, 18);
    this.slashArcs.spawnCrossSlash(opts.x, 1.3, opts.z, opts.radius * 0.72, opts.primaryHex);

    this.areaEffects.push({
      kind: 'sword_domain',
      vfxVariant,
      x: opts.x,
      z: opts.z,
      vx: 0,
      vz: 0,
      radius: opts.radius,
      damage: opts.damage,
      element: opts.element,
      life: 0,
      maxLife: opts.duration,
      tickTimer: 0,
      vfxTimer: 0,
      level: opts.level ?? 1,
      mesh: group,
      triggers: opts.triggers ?? [],
    });
  }

  private spawnFrostWaveEffect(opts: {
    x: number;
    z: number;
    speed: number;
    radius: number;
    damage: number;
    element: ElementType;
    colorHex: number;
    triggers?: SpellTrigger[];
  }): void {
    const group = buildFrostWaveMesh(opts.radius, opts.colorHex);
    group.position.set(opts.x, 0, opts.z);
    this.scene.add(group);
    this.glowBursts.emitFrostMist(opts.x, 1.0, opts.z, opts.colorHex, 7);

    this.areaEffects.push({
      kind: 'frost_wave',
      x: opts.x,
      z: opts.z,
      vx: opts.speed,
      vz: 0,
      radius: opts.radius,
      damage: opts.damage,
      element: opts.element,
      life: 0,
      maxLife: 1.9,
      tickTimer: 0,
      vfxTimer: 0,
      mesh: group,
      triggers: opts.triggers ?? [],
    });
  }

  private spawnVortexEffect(opts: {
    kind: 'vortex' | 'black_hole';
    x: number;
    z: number;
    vx: number;
    vz: number;
    radius: number;
    damage: number;
    duration: number;
    element: ElementType;
    primaryHex: number;
    secondaryHex: number;
    triggers?: SpellTrigger[];
    level?: number;
    branch?: SkillBranchId;
  }): void {
    let group: THREE.Group;
    let vfxVariant: ActiveAreaEffect['vfxVariant'];
    if (opts.kind === 'black_hole') {
      group = buildBlackHoleV2Mesh(opts.radius, opts.primaryHex, opts.secondaryHex);
      vfxVariant = 'black_hole_v2';
    } else if (opts.element === 'void') {
      group = buildArmillaryVoidMesh(opts.radius);
      vfxVariant = 'armillary_void';
    } else if (opts.element === 'fire' && this.activeFusions.has('fusion_sword_fire')) {
      group = buildFusionSwordFireMesh(opts.radius);
      vfxVariant = 'fusion_sword_fire';
    } else if (opts.branch === 'vortex_furnace' || (opts.level ?? 1) >= 3) {
      group = buildAncientFurnaceMesh(opts.radius, (opts.level ?? 1) >= 5, opts.primaryHex, opts.secondaryHex);
      vfxVariant = 'ancient_furnace';
    } else {
      group = buildFlameVortexMesh(opts.radius, opts.primaryHex, opts.secondaryHex);
    }

    group.position.set(opts.x, 0, opts.z);
    this.scene.add(group);

    if (opts.kind === 'black_hole' || opts.element === 'void') {
      this.glowBursts.emitInwardSpiral(opts.x, 1.85, opts.z, opts.radius * 1.45, opts.primaryHex, 20);
      this.elementalField.paintElement('void', opts.x, opts.z, opts.radius * 0.92, 0.95);
    } else {
      this.glowBursts.emitRisingQi(opts.x, opts.z, opts.radius * 0.75, opts.primaryHex, 18);
      if (opts.element === 'fire' || opts.element === 'wood' || opts.element === 'water') {
        this.elementalField.paintElement(opts.element, opts.x, opts.z, opts.radius * 0.9, 1.0);
      }
    }

    this.areaEffects.push({
      kind: opts.kind,
      vfxVariant,
      x: opts.x,
      z: opts.z,
      vx: opts.vx,
      vz: opts.vz,
      radius: opts.radius,
      damage: opts.damage,
      element: opts.element,
      life: 0,
      maxLife: opts.duration,
      tickTimer: 0,
      vfxTimer: 0,
      level: opts.level ?? 1,
      branch: opts.branch,
      mesh: group,
      triggers: opts.triggers ?? [],
    });
  }

  private spawnMeteorEffect(opts: {
    x: number;
    z: number;
    delay: number;
    radius: number;
    damage: number;
    element: ElementType;
    primaryHex: number;
    secondaryHex: number;
    triggers?: SpellTrigger[];
  }): void {
    if (opts.element === 'water') {
      const lanceGroup = buildIceCometLanceMesh(0xa5f3fc, 0x0284c7);
      lanceGroup.position.set(opts.x - 10, 14, opts.z);
      lanceGroup.rotation.z = -0.85;
      this.scene.add(lanceGroup);
      this.areaEffects.push({
        kind: 'ice_comet_lance',
        x: opts.x,
        z: opts.z,
        vx: 0,
        vz: 0,
        radius: opts.radius,
        damage: opts.damage,
        element: 'water',
        life: 0,
        maxLife: Math.max(0.45, opts.delay),
        tickTimer: 0,
        vfxTimer: 0,
        mesh: lanceGroup,
        triggers: opts.triggers ?? [],
        triggered: false,
      });
      return;
    }

    const isPantian = opts.element === 'earth';
    const meteorGroup = isPantian
      ? buildPantianSealMesh(opts.radius)
      : buildMeteorSlamV2Mesh(opts.radius, opts.primaryHex, opts.secondaryHex);
    meteorGroup.position.set(opts.x, 0, opts.z);
    this.scene.add(meteorGroup);

    this.areaEffects.push({
      kind: 'meteor',
      vfxVariant: isPantian ? 'pantian_seal' : 'meteor_v2',
      x: opts.x,
      z: opts.z,
      vx: 0,
      vz: 0,
      radius: opts.radius,
      damage: opts.damage,
      element: opts.element,
      life: 0,
      maxLife: isPantian ? Math.max(1.35, opts.delay + 0.85) : opts.delay,
      tickTimer: 0,
      vfxTimer: 0,
      mesh: meteorGroup,
      triggers: opts.triggers ?? [],
      triggered: false,
    });
  }

  private spawnImpactDecal(x: number, z: number, radius: number, colorHex: number): void {
    const decal = buildImpactDecalMesh(radius, colorHex);
    decal.position.set(x, 0, z);
    this.scene.add(decal);

    this.areaEffects.push({
      kind: 'impact_decal',
      x,
      z,
      vx: 0,
      vz: 0,
      radius,
      damage: 0,
      element: 'earth',
      life: 0,
      maxLife: 1.55,
      tickTimer: 0,
      mesh: decal,
      triggers: [],
    });
  }

  /** Lv3+ 「破空巨剑」: monumental 3D flying spirit blade cleaving a glowing furrow across the battlefield! */
  private spawnGrandSwordEffect(opts: {
    x: number;
    z: number;
    angle: number;
    speed: number;
    damage: number;
    element: ElementType;
    primaryHex: number;
    triggers?: SpellTrigger[];
  }): void {
    const group = buildGrandSwordMesh(opts.primaryHex);
    group.position.set(opts.x, 1.42, opts.z);
    group.rotation.y = -opts.angle;
    this.scene.add(group);
    this.castSeals.spawnSeal(opts.x, opts.z, 5.2, opts.primaryHex, 0.42);
    this.glowBursts.emitDirectionalSparks(
      opts.x,
      1.35,
      opts.z,
      Math.cos(opts.angle),
      Math.sin(opts.angle),
      opts.primaryHex,
      14,
      0.7
    );

    this.areaEffects.push({
      kind: 'grand_sword',
      x: opts.x,
      z: opts.z,
      vx: Math.cos(opts.angle) * opts.speed,
      vz: Math.sin(opts.angle) * opts.speed,
      radius: 2.65,
      damage: opts.damage,
      element: opts.element,
      life: 0,
      maxLife: 1.75,
      tickTimer: 0,
      vfxTimer: 0,
      angle: opts.angle,
      primaryHex: opts.primaryHex,
      hitSet: new Set<number>(),
      mesh: group,
      triggers: opts.triggers ?? [],
    });
  }

  /** 「万剑天雨 · 剑阵归墟」: 12-16 swords plunging steeply from the sky, sticking in stone, then detonating! */
  private spawnSkySwordRainEffect(opts: {
    x: number;
    z: number;
    radius: number;
    count: number;
    damage: number;
    element: ElementType;
    primaryHex: number;
    secondaryHex: number;
    triggers?: SpellTrigger[];
  }): void {
    const tx = Math.max(-14, Math.min(22, opts.x));
    const tz = Math.max(-10, Math.min(10, opts.z));
    const group = buildSkySwordRainMesh(opts.radius, opts.count, opts.primaryHex, opts.secondaryHex);
    group.position.set(tx, 0, tz);
    this.scene.add(group);
    this.glowBursts.emitRisingQi(tx, tz, opts.radius * 0.85, opts.primaryHex, 12);

    this.areaEffects.push({
      kind: 'sky_sword_rain',
      x: tx,
      z: tz,
      vx: 0,
      vz: 0,
      radius: opts.radius,
      damage: opts.damage,
      element: opts.element,
      life: 0,
      maxLife: 1.4,
      tickTimer: 0,
      primaryHex: opts.primaryHex,
      mesh: group,
      triggers: opts.triggers ?? [],
    });
  }

  /** 「玄冰龙吟爆」: translucent glacial crystal spires bursting out of the ground on Ice Dragon climax! */
  private spawnGlacialEruptionEffect(
    x: number,
    z: number,
    radius: number,
    primaryHex: number,
    damage: number,
    triggers: SpellTrigger[]
  ): void {
    const gx = Math.max(-14, Math.min(24, x));
    const gz = Math.max(-11, Math.min(11, z));
    let group: THREE.Group;
    let vfxVariant: ActiveAreaEffect['vfxVariant'];
    let maxLife = 1.05;
    if (this.activeFusions.has('fusion_ice_thunder')) {
      group = buildFusionIceThunderMesh(Math.max(4.4, radius));
      vfxVariant = 'fusion_ice_thunder';
      maxLife = 1.65;
    } else if (radius >= 3.4) {
      group = buildAbsoluteZeroDomeMesh(radius);
      vfxVariant = 'absolute_zero';
      maxLife = 1.35;
    } else {
      group = buildGlacialEruptionMesh(radius, primaryHex);
    }
    group.position.set(gx, 0, gz);
    this.scene.add(group);

    sfx.playIceShatter(true);
    this.elementalField.paintCircle('water', gx, gz, radius * 0.95, 1.0);
    this.spawnShockwave(gx, gz, radius * 1.15, 0x7ef9ff);
    this.glowBursts.emitFrostMist(gx, 1.3, gz, 0x7ef9ff, 12);
    this.glowBursts.emitBurst(gx, 1.1, gz, 0xa5f3fc, 14, {
      speedMin: 4,
      speedMax: 13,
      upMin: 4,
      upMax: 10,
      sizeMin: 0.7,
      sizeMax: 1.35,
    });

    this.minionGrid.queryRadius(gx, gz, radius, (mIdx) => {
      const m = this.minions[mIdx];
      if (m.alive && !m.dying && Math.hypot(m.x - gx, m.z - gz) <= radius) {
        m.freezeTimer = Math.max(m.freezeTimer, 2.2);
        this.damageMinion(mIdx, damage, 'water', 5.8, 3.4, triggers);
      }
    });
    if (this.boss && this.boss.alive && Math.hypot(this.boss.x - gx, this.boss.z - gz) <= radius + 2.4) {
      this.damageBoss(damage * 1.4, 'water');
    }

    this.areaEffects.push({
      kind: 'glacial_eruption',
      vfxVariant,
      x: gx,
      z: gz,
      vx: 0,
      vz: 0,
      radius,
      damage: 0,
      element: 'water',
      life: 0,
      maxLife,
      tickTimer: 0,
      mesh: group,
      triggers: [],
    });
  }

  private spawnThunderPillarV2(x: number, z: number, radius = 3.2): void {
    if (this.vfxBudget.getState().tier >= 3) return;
    let activePillars = 0;
    for (let i = 0; i < this.areaEffects.length; i++) {
      if (this.areaEffects[i].kind === 'thunder_pillar_v2') activePillars++;
    }
    if (activePillars >= 3) return;
    const group = buildThunderPillarV2Mesh(radius, 0x7c3aed, 0xf6efff);
    group.position.set(x, 0, z);
    this.scene.add(group);
    this.areaEffects.push({
      kind: 'thunder_pillar_v2',
      x,
      z,
      vx: 0,
      vz: 0,
      radius,
      damage: 0,
      element: 'thunder',
      life: 0,
      maxLife: 0.95,
      tickTimer: 0,
      mesh: group,
      triggers: [],
    });
  }

  private spawnChakramWheelEffect(
    x: number,
    z: number,
    angle: number,
    damage: number,
    element: ElementType,
    triggers: SpellTrigger[]
  ): void {
    let activeWheels = 0;
    for (let i = 0; i < this.areaEffects.length; i++) {
      if (this.areaEffects[i].kind === 'chakram_wheel') activeWheels++;
    }
    if (activeWheels >= 2) return;
    const group = buildChakramWheelMesh(0x38bdf8, 0xfde047, 1.15);
    group.position.set(x, 1.15, z);
    this.scene.add(group);
    this.elementalField.paintElement('metal', x, z, 2.8, 0.85);
    this.areaEffects.push({
      kind: 'chakram_wheel',
      x,
      z,
      vx: Math.cos(angle) * 16.5,
      vz: Math.sin(angle) * 16.5,
      radius: 3.1,
      damage,
      element,
      life: 0,
      maxLife: 2.1,
      tickTimer: 0,
      mesh: group,
      triggers,
      chakramInfused: null,
    });
  }

  private spawnMyriadArrayCenterpiece(x: number, z: number, count: number, primaryHex: number): void {
    if (this.vfxBudget.getState().tier >= 3) return;
    for (let i = this.areaEffects.length - 1; i >= 0; i--) {
      const existing = this.areaEffects[i];
      if (existing.kind === 'myriad_array') {
        this.scene.remove(existing.mesh);
        disposeVfxObject(existing.mesh);
        this.areaEffects.splice(i, 1);
      }
    }
    const group = buildMyriadSwordArrayMesh(count, primaryHex, 0xfde047);
    group.position.set(x, 0, z);
    this.scene.add(group);
    this.elementalField.paintElement('metal', x, z, 3.8, 0.85);
    this.areaEffects.push({
      kind: 'myriad_array',
      x,
      z,
      vx: 0,
      vz: 0,
      radius: 4.5,
      damage: 0,
      element: 'metal',
      life: 0,
      maxLife: 1.55,
      tickTimer: 0,
      mesh: group,
      triggers: [],
    });
  }

  private spawnReactionBurstV2(ruleId: string, x: number, z: number, radius: number): void {
    if (this.vfxBudget.getState().tier >= 2) return;
    let activeRx = 0;
    for (let i = 0; i < this.areaEffects.length; i++) {
      if (this.areaEffects[i].kind === 'reaction_v2') activeRx++;
    }
    if (activeRx >= 2) return;
    const validKind: ReactionVisualKind | null =
      ruleId === 'superconduct_shatter' ||
      ruleId === 'ice_shatter' ||
      ruleId === 'vaporize_melt' ||
      ruleId === 'thunder_overload' ||
      ruleId === 'magma_quake' ||
      ruleId === 'plague_detonate'
        ? ruleId
        : null;
    if (!validKind) return;
    const group = buildReactionBurstV2Mesh(validKind, Math.min(5.2, Math.max(3.2, radius * 0.78)));
    group.position.set(x, 0, z);
    this.scene.add(group);
    this.areaEffects.push({
      kind: 'reaction_v2',
      x,
      z,
      vx: 0,
      vz: 0,
      radius,
      damage: 0,
      element: 'void',
      life: 0,
      maxLife: 0.78,
      tickTimer: 0,
      mesh: group,
      triggers: [],
    });
  }

  public getDantianCircuitSnapshot(): DantianCircuitSnapshot {
    return this.dantianCircuit.getSnapshot();
  }

  public selectDantianCircuit(id: DantianCircuitId): void {
    this.dantianCircuit.setCircuit(id);
    const spec = getDantianCircuitSpec(id);
    this.events.onToast(`${spec.icon} 已切换丹田周天：「${spec.name}」`);
    this.pushHud();
  }

  private triggerDantianSurge(x: number, z: number): void {
    const snap = this.dantianCircuit.getSnapshot();
    const spec = snap.spec;
    this.spawnShockwave(x, z, 8.8, spec.accentHex);
    this.castSeals.spawnSeal(x, z, 6.2, spec.accentHex, 0.55);
    this.glowBursts.emitBurst(x, 1.4, z, spec.accentHex, 16, {
      speedMin: 5,
      speedMax: 15,
      sizeMin: 0.85,
      sizeMax: 1.55,
    });
    this.addPop(x, 3.3, z, `☯ ${spec.shortName} · 大周天圆满!`, spec.accentCss, 1.24, 'synergy');
    sfx.playShieldBreak();

    this.ultimateCharge = Math.min(100, this.ultimateCharge + 14);
    for (const sl of this.spellSlots) {
      if (sl.unlocked && sl.cooldownLeft > 0.25) {
        sl.cooldownLeft = Math.max(0.25, sl.cooldownLeft * 0.72);
      }
    }

    if (snap.activeId === 'five_elements_sheng') {
      this.gateHp = Math.min(this.gateMaxHp, this.gateHp + Math.max(2, Math.round(this.gateMaxHp * 0.04)));
    } else if (snap.activeId === 'void_earth_collapse') {
      this.minionGrid.queryRadius(x, z, 8.5, (j) => {
        const m = this.minions[j];
        if (!m.alive || m.dying) return;
        const dx = x - m.x;
        const dz = z - m.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.4 && d <= 8.5) {
          m.x += (dx / d) * 2.4;
          m.z += (dz / d) * 2.4;
          m.fragileTimer = Math.max(m.fragileTimer, 4.0);
        }
      });
    } else if (snap.activeId === 'ice_thunder_cycle') {
      for (const tw of this.towers) {
        tw.fireTimer = 0;
      }
    }
  }

  private triggerGeneratingCycleEffects(wx: number, wz: number, incoming: ElementType, baseDmg: number): void {
    const res = this.elementalField.tryTriggerGeneratingCycle(wx, wz, incoming);
    if (!res) return;
    const cycleId: GeneratingCycleId = res.cycleId;
    const cx = res.cx;
    const cz = res.cz;
    const label = res.label;
    const colorHex = res.colorHex;
    const cssColor = '#' + colorHex.toString(16).padStart(6, '0');

    compendium.recordCausal(cycleId);
    this.spawnShockwave(cx, cz, 4.6, colorHex);
    this.addPop(cx, 2.35, cz, label, cssColor, 1.08, 'synergy');

    const cdTrim = this.dantianCircuit.getGeneratingCooldownTrim();
    if (cdTrim > 0) {
      for (const sl of this.spellSlots) {
        if (sl.unlocked && sl.cooldownLeft > 0.25) {
          sl.cooldownLeft = Math.max(0.25, sl.cooldownLeft * (1 - cdTrim));
        }
      }
    }

    if (cycleId === 'wood_feeds_fire') {
      const bonus = Math.max(12, Math.round(baseDmg * 0.22));
      this.minionGrid.queryRadius(cx, cz, 4.5, (j) => {
        const m = this.minions[j];
        if (m.alive && !m.dying && m.burnTimer > 0) {
          m.burnTimer = Math.min(8, m.burnTimer + 1.5);
          m.hp -= bonus;
        }
      });
    } else if (cycleId === 'fire_forges_earth') {
      this.minionGrid.queryRadius(cx, cz, 4.8, (j) => {
        const m = this.minions[j];
        if (m.alive && !m.dying) {
          m.fragileTimer = Math.max(m.fragileTimer, 3.0);
          m.freezeTimer = Math.max(m.freezeTimer, 1.1);
        }
      });
    } else if (cycleId === 'earth_tempers_metal') {
      if (this.boss && this.boss.alive && Math.hypot(this.boss.x - cx, this.boss.z - cz) <= 7.5) {
        this.damageBoss(Math.max(24, Math.round(baseDmg * 0.45)), 'metal', 0, STRONG_GAUGE_UNITS);
      }
    } else if (cycleId === 'metal_condenses_water') {
      this.ultimateCharge = Math.min(100, this.ultimateCharge + 6);
      for (const sl of this.spellSlots) {
        if (sl.unlocked && sl.cooldownLeft > 0.25) {
          sl.cooldownLeft = Math.max(0.25, sl.cooldownLeft * 0.9);
        }
      }
    } else if (cycleId === 'water_nourishes_wood') {
      this.spawnBloomSeed(cx, cz);
    }

    if (this.dantianCircuit.recordEvent('generating_cycle', 1)) {
      this.triggerDantianSurge(cx, cz);
    }
  }

  private execLightningChain(opts: {
    originX: number;
    originZ: number;
    maxTargets: number;
    damage: number;
    element: ElementType;
    colorHex: number;
    range: number;
    triggers?: SpellTrigger[];
    level?: number;
    branchCount?: number;
    branch?: SkillBranchId;
  }): number {
    const visited = new Set<number>();
    let currX = opts.originX;
    let currZ = opts.originZ;
    const points: THREE.Vector3[] = [new THREE.Vector3(currX, 1.6, currZ)];
    const hitIndices: number[] = [];

    for (let step = 0; step < opts.maxTargets; step++) {
      let bestIdx = -1;
      let bestDist = step === 0 ? opts.range : 12.5;
      this.minionGrid.queryRadius(currX, currZ, bestDist, (i) => {
        if (visited.has(i)) return;
        const m = this.minions[i];
        if (!m.alive || m.dying) return;
        const d = Math.hypot(m.x - currX, m.z - currZ);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      });
      if (bestIdx === -1) break;
      visited.add(bestIdx);
      hitIndices.push(bestIdx);
      const m = this.minions[bestIdx];
      points.push(
        new THREE.Vector3(
          (currX + m.x) / 2 + (Math.random() - 0.5) * 1.1,
          1.6 + Math.random() * 0.9,
          (currZ + m.z) / 2 + (Math.random() - 0.5) * 1.1
        ),
        new THREE.Vector3(m.x, 0.9, m.z)
      );
      currX = m.x;
      currZ = m.z;
    }

    if (this.boss && this.boss.alive && Math.hypot(this.boss.x - currX, this.boss.z - currZ) < 18) {
      points.push(new THREE.Vector3(this.boss.x, 2.6, this.boss.z));
      this.damageBoss(opts.damage * 1.45, opts.element);
    }

    if (points.length >= 2) {
      this.beamPool.spawnPolyline(points, opts.colorHex, 0.58, 0.32, true);

      // Side branch lightning forks off main chain nodes + crisp hit thunder rings
      const branchesWanted = opts.branchCount ?? 2;
      let branchesSpawned = 0;
      let skyPillarsLeft = (opts.level ?? 1) >= 3 ? 2 : 0;
      let iceConductX = 0;
      let iceConductZ = 0;
      let hitOnIce = false;
      let sparksEmitted = 0;

      for (const idx of hitIndices) {
        const m = this.minions[idx];
        this.elementalField.paintCircle('thunder', m.x, m.z, 2.2, 0.85);
        if (!hitOnIce && this.elementalField.isOnIce(m.x, m.z)) {
          hitOnIce = true;
          iceConductX = m.x;
          iceConductZ = m.z;
        }

        // Lv3 Milestone 「九霄天雷柱」: striking burning or frozen targets drops a pooled Sky Lightning Pillar!
        if (skyPillarsLeft > 0 && (m.burnTimer > 0 || m.freezeTimer > 0)) {
          skyPillarsLeft -= 1;
          this.strikeSkyLightning(m.x, m.z, Math.round(opts.damage * 0.95));
        }

        // Forked branch lightning arcs to secondary nearby demons (zero-GC pooled!)
        if (branchesSpawned < branchesWanted) {
          this.minionGrid.queryRadius(m.x, m.z, 6.8, (j) => {
            if (visited.has(j)) return;
            const other = this.minions[j];
            if (other.alive && !other.dying && Math.hypot(other.x - m.x, other.z - m.z) <= 6.8) {
              visited.add(j);
              branchesSpawned++;
              const branchPts = [
                new THREE.Vector3(m.x, 1.0, m.z),
                new THREE.Vector3(
                  (m.x + other.x) * 0.5 + (Math.random() - 0.5) * 0.9,
                  1.5,
                  (m.z + other.z) * 0.5 + (Math.random() - 0.5) * 0.9
                ),
                new THREE.Vector3(other.x, 0.85, other.z),
              ];
              this.beamPool.spawnPolyline(branchPts, opts.colorHex, 0.36, 0.26, false);
              this.damageMinion(j, Math.round(opts.damage * 0.72), opts.element, 2.2, 1.6, []);
              return true;
            }
          });
        }

        if (sparksEmitted < 3) {
          this.spawnShockwave(m.x, m.z, 2.2, opts.colorHex);
          this.glowBursts.emitBurst(m.x, 1.0, m.z, opts.colorHex, 4, {
            speedMin: 4,
            speedMax: 11,
            sizeMin: 0.65,
            sizeMax: 1.2,
          });
          sparksEmitted++;
        }
        this.damageMinion(idx, opts.damage, opts.element, 2.8, 1.9, opts.triggers ?? []);
      }

      // Branch A 「九霄天雷柱」 -> Lv.5 Capstone 「太虚紫霄劫」(4 pillars + 50% Boss shield-reduction ignore!)
      if (opts.branch === 'thunder_pillar') {
        const isCapstone = (opts.level ?? 1) >= 5;
        const maxPillars = isCapstone ? 4 : 3;
        const pillarTargets: { x: number; z: number }[] = [];
        if (this.boss && this.boss.alive) {
          pillarTargets.push({ x: this.boss.x, z: this.boss.z });
        }
        for (const idx of hitIndices) {
          if (pillarTargets.length >= maxPillars) break;
          const m = this.minions[idx];
          if (m.alive && !m.dying && (m.isElite || m.hp > 60)) {
            pillarTargets.push({ x: m.x, z: m.z });
          }
        }
        for (const idx of hitIndices) {
          if (pillarTargets.length >= maxPillars) break;
          const m = this.minions[idx];
          if (m.alive && !m.dying) pillarTargets.push({ x: m.x, z: m.z });
        }
        for (const pt of pillarTargets) {
          this.spawnThunderPillarV2(pt.x, pt.z, isCapstone ? 3.8 : 3.2);
          this.strikeSkyLightning(
            pt.x,
            pt.z,
            Math.round(opts.damage * (isCapstone ? 1.85 : 1.55)),
            isCapstone ? 0.5 : 0
          );
        }
      }

      // SYNERGY #2: Lightning hitting Ice River (or Lv5 / Branch B thunder_grid) triggers wide connected BFS conduction!
      if (hitOnIce || opts.branch === 'thunder_grid' || ((opts.level ?? 1) >= 5 && hitIndices.length > 0)) {
        const cx = hitOnIce ? iceConductX : hitIndices.length > 0 ? this.minions[hitIndices[0]].x : opts.originX;
        const cz = hitOnIce ? iceConductZ : hitIndices.length > 0 ? this.minions[hitIndices[0]].z : opts.originZ;
        const searchR = opts.branch === 'thunder_grid' ? 8.8 : 5.2;
        const fieldRx = this.elementalField.tryTriggerFieldReaction(cx, cz, 'thunder', searchR);
        if (fieldRx) {
          this.enqueueDeferredCausal(fieldRx, Math.round(opts.damage * 1.15), 'thunder');
        }
      }

      sfx.playThunder();
    }
    return hitIndices.length;
  }

  /** Trigger: on_crit_lightning -> strikes target from the heavens using zero-GC DynamicBeamPool! */
  private strikeSkyLightning(x: number, z: number, damage: number, shieldIgnoreRatio = 0): void {
    this.beamPool.spawnSkyBolt(x, z, 0xe879f9, 0.34);
    this.elementalField.paintCircle('thunder', x, z, 3.0, 0.95);
    this.castSeals.spawnSeal(x, z, 4.0, 0xe879f9, 0.32);
    this.spawnShockwave(x, z, 3.4, 0xc084fc);
    this.glowBursts.emitBurst(x, 0.8, z, 0xe879f9, 14, {
      speedMin: 5,
      speedMax: 14,
      upMin: 3,
      upMax: 9,
      sizeMin: 1.0,
      sizeMax: 1.8,
    });
    this.slashArcs.spawnSlash(x, 1.1, z, Math.random() * Math.PI * 2, 3.4, 0xe879f9, 0.22);
    sfx.playThunder();

    this.minionGrid.queryRadius(x, z, 3.2, (i) => {
      const m = this.minions[i];
      if (m.alive && !m.dying && Math.hypot(m.x - x, m.z - z) <= 3.2) {
        this.damageMinion(i, damage, 'thunder', 4.0, 2.6, [], false);
      }
    });
    if (this.boss && this.boss.alive && Math.hypot(this.boss.x - x, this.boss.z - z) <= 4.5) {
      this.damageBoss(damage * 1.3, 'thunder', shieldIgnoreRatio);
    }
  }

  /** Trigger: on_expire_nova -> releases 12 radial piercing elemental blades! */
  private fireExpireNova(x: number, z: number, damage: number, element: ElementType): void {
    const meta = ELEMENT_META[element];
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      this.spawnProjectile({
        x,
        z,
        vx: Math.cos(ang) * 28,
        vz: Math.sin(ang) * 28,
        damage: Math.round(damage * 0.9),
        element,
        pierce: 3,
        scale: 1.05,
        colorHex: meta.colorHex,
        trajectory: 'straight',
        isChild: true,
      });
    }
    this.spawnShockwave(x, z, 5.2, meta.colorHex);
    sfx.playSliceHit(true);
    this.addPop(x, 3.0, z, `🌟 终结剑环!`, meta.cssColor, 1.08);
  }

  private spawnShockwave(x: number, z: number, radius: number, colorHex: number): void {
    this.shockwavePool.spawn(x, z, radius, colorHex, 0.4);
  }

  private enqueueDeferredCausal(
    fieldRx: {
      reactionId: FieldReactionId;
      cx: number;
      cz: number;
      affectedRadius: number;
      affectedCells: number;
      arcPointCount: number;
      arcPoints: { x: number; z: number }[];
    },
    damage: number,
    element: ElementType
  ): void {
    // Emit immediate visual conduction arc if BFS produced multi-point arc path
    if (fieldRx.arcPointCount >= 2) {
      const spec = REACTION_BY_ID.get(fieldRx.reactionId);
      if (spec) {
        this.beamPool.spawnFlatArcChain(
          fieldRx.arcPoints,
          1.05,
          spec.colorHex,
          0.56,
          0.34,
          fieldRx.arcPointCount
        );
      }
    }
    // Route into 64-slot zero-GC CausalScheduler (288-cell Spatial Bucket Coalescing + 2-4 hop chain!)
    this.causalScheduler.enqueue({
      phase: fieldRx.reactionId === 'wood_water_bloom' ? 1 : 2,
      ruleBit: reactionIdToRuleBit(fieldRx.reactionId),
      ruleId: fieldRx.reactionId,
      element,
      x: fieldRx.cx,
      z: fieldRx.cz,
      baseDamage: damage,
      radius: fieldRx.affectedRadius,
      extraParam: fieldRx.affectedCells,
    });
  }

  /** Settles queued CausalScheduler events within VfxBudgetDirector's per-frame cap (multi-hop + coalesced!). */
  private flushDeferredCausalQueue(): void {
    const budget = this.vfxBudget.getState();
    const pScale = budget.particleScale;
    this.causalScheduler.settleFrame(
      {
        phase1Cap: 4,
        phase2Cap: budget.causalPerFrameCap,
        phase3Cap: 5,
      },
      (ev: Readonly<CausalEventSlot>, coalescedDmg: number, coalescedRadius: number) => {
        if (ev.ruleId === 'wood_water_bloom') {
          this.spawnBloomSeed(ev.x, ev.z);
          compendium.recordCausal('wood_water_bloom');
          this.recordCausalTrigger('elemental_reaction', '青木灵丹', '🌱', '#4ade80', ev.x, ev.z, true);
          return;
        }

        const spec = REACTION_BY_ID.get(ev.ruleId);
        if (!spec) return;

        // 3-Track Reaction Damage (Amplifying vs Transformative vs Seed Bloom) + Dantian Circuit bonus
        const track = spec.track ?? 'amplifying';
        let dantianRxMult = 1.0;
        if (ev.ruleId === 'vaporize_melt' || ev.ruleId === 'magma_quake') {
          dantianRxMult = this.dantianCircuit.getSwordFireBonusMult();
        } else if (ev.ruleId === 'superconduct_shatter' || ev.ruleId === 'ice_shatter' || ev.ruleId === 'thunder_overload') {
          dantianRxMult = this.dantianCircuit.getIceThunderBonusMult();
        }
        const rxDmg = Math.round(
          computeTrackReactionDamage({
            track,
            rawHitDamage: coalescedDmg,
            reactionMult: spec.damageMultiplier,
            realmLevel: this.level,
            causalCombo: this.causalCombo,
            sectReactionMult: this.reactionDamageMult,
          }) * dantianRxMult
        );
        const splashDmg = Math.round(rxDmg * spec.aoeDamageRatio);

        // ONE coalesced high-impact VFX for the entire region (0 per-minion VFX storms!)
        this.spawnReactionBurstV2(ev.ruleId, ev.x, ev.z, coalescedRadius);
        const circuitEvKind =
          ev.ruleId === 'superconduct_shatter' || ev.ruleId === 'ice_shatter' || ev.ruleId === 'thunder_overload'
            ? 'ice_thunder'
            : ev.ruleId === 'vaporize_melt'
              ? 'sword_fire'
              : ev.ruleId === 'magma_quake'
                ? 'void_earth'
                : 'field_reaction';
        if (this.dantianCircuit.recordEvent(circuitEvKind, 1)) {
          this.triggerDantianSurge(ev.x, ev.z);
        }
        this.shockwavePool.spawn(ev.x, ev.z, Math.min(9.8, coalescedRadius * 0.92), spec.colorHex, 0.42);
        this.flipbookExplosions.spawnExplosion(
          ev.x,
          1.15,
          ev.z,
          Math.min(6.6, coalescedRadius * 0.85),
          spec.colorHex,
          0.4
        );
        const burstCount = Math.max(2, Math.round(9 * pScale));
        this.glowBursts.emitBurst(ev.x, 0.95, ev.z, spec.colorHex, burstCount, {
          speedMin: 4,
          speedMax: 12,
          sizeMin: 0.7,
          sizeMax: 1.35,
        });

        if (ev.ruleId === 'thunder_overload') {
          this.beamPool.spawnSkyBolt(ev.x, ev.z, 0xe879f9, 0.34);
        } else if (ev.ruleId === 'magma_quake') {
          this.spawnImpactDecal(ev.x, ev.z, Math.min(5.6, coalescedRadius * 0.85), 0xf97316);
          this.triggerShake(0.18, 0.4);
        }

        let hitCount = 0;
        const instakillChance = this.appliedMetaBonuses.causalInstakillChance;
        let instakillPopped = false;
        const radSq = coalescedRadius * coalescedRadius;
        this.minionGrid.queryRadius(ev.x, ev.z, coalescedRadius, (j) => {
          const other = this.minions[j];
          if (!other.alive || other.dying) return;
          const dx = other.x - ev.x;
          const dz = other.z - ev.z;
          if (dx * dx + dz * dz <= radSq) {
            if (spec.applyStatus === 'fragile') other.fragileTimer = Math.max(other.fragileTimer, 5.2);
            else if (spec.applyStatus === 'conductive') other.conductiveTimer = Math.max(other.conductiveTimer, 4.5);
            const doInstakill = !other.isElite && instakillChance > 0 && Math.random() < instakillChance;
            const appliedDmg = doInstakill ? Math.max(splashDmg, other.hp + 999) : splashDmg;
            if (doInstakill && !instakillPopped) {
              instakillPopped = true;
              this.addPop(other.x, 2.6, other.z, '☠️ 天道斩杀!', '#f472b6', 1.15, 'reaction');
            }
            this.damageMinion(
              j,
              appliedDmg,
              ev.element,
              spec.knockback * 0.65,
              spec.launchY * 0.65,
              [],
              false,
              0,
              false
            );
            hitCount++;
          }
        });

        if (this.boss && this.boss.alive) {
          const bdx = this.boss.x - ev.x;
          const bdz = this.boss.z - ev.z;
          const br = coalescedRadius + 2.6;
          if (bdx * bdx + bdz * bdz <= br * br) {
            this.damageBoss(
              Math.round(splashDmg * 1.2),
              ev.element,
              0,
              Math.max(STRONG_GAUGE_UNITS, (spec.bossShieldGaugeShred ?? 0.14) * 8),
              true
            );
            // Check Boss Hidden Easter-Egg Counters (DOC-06 §4.4)!
            if (this.boss && this.boss.alive && !this.bossSecretTriggeredThisBoss) {
              const bId = this.boss.spec.id;
              if (
                bId === 'flame_lord' &&
                this.boss.phase === 2 &&
                (ev.ruleId === 'vaporize_melt' || ev.ruleId === 'superconduct_shatter')
              ) {
                this.triggerBossSecretCounter('flame_lord_ice_thunder');
              } else if (
                bId === 'ancient_treant' &&
                this.boss.burnAntiHealTimer > 0 &&
                (ev.element === 'fire' || ev.ruleId === 'plague_detonate' || ev.ruleId === 'thunder_overload')
              ) {
                this.triggerBossSecretCounter('ancient_treant_fire_bloom');
              } else if (
                bId === 'iron_golem' &&
                (ev.ruleId === 'thunder_overload' || ev.ruleId === 'magma_quake')
              ) {
                this.triggerBossSecretCounter('iron_golem_overload_shatter');
              } else if (bId === 'abyss_dragon' && ev.ruleId === 'superconduct_shatter') {
                this.bossSuperconductHits += 1;
                if (this.bossSuperconductHits >= 2 || this.boss.shield > 0) {
                  this.triggerBossSecretCounter('abyss_dragon_superconduct_surge');
                }
              } else if (
                bId === 'xiang_liu' &&
                (ev.ruleId === 'plague_detonate' ||
                  ev.ruleId === 'wood_water_bloom' ||
                  ev.ruleId === 'thunder_overload' ||
                  ev.ruleId === 'vaporize_melt')
              ) {
                this.boss.secretCounterHits += 1;
                if (this.boss.secretCounterHits >= 3) {
                  this.triggerBossSecretCounter('xiang_liu_yu_purge');
                }
              } else if (
                bId === 'zhu_yin' &&
                this.boss.isDayPhase &&
                (ev.ruleId === 'vaporize_melt' || ev.ruleId === 'superconduct_shatter')
              ) {
                this.triggerBossSecretCounter('zhu_yin_eclipse_break');
              } else if (
                bId === 'tao_tie' &&
                (this.boss.inhaleWindowLeft > 0 || this.boss.traitTimer < 2.2) &&
                (ev.ruleId === 'thunder_overload' ||
                  ev.ruleId === 'plague_detonate' ||
                  ev.ruleId === 'magma_quake')
              ) {
                this.triggerBossSecretCounter('tao_tie_glutton_burst');
              } else if (bId === 'jiu_wei_hu' && ev.ruleId === 'superconduct_shatter') {
                this.bossSuperconductHits += 1;
                if (this.bossSuperconductHits >= 2) {
                  this.triggerBossSecretCounter('jiu_wei_mirage_pierce');
                }
              }
            }
          }
        }

        // Reaction Energy Funneling: eject golden 「天道灵珠」 homing orbs (+双雷共鸣 bonus orbs & CD trim!)
        const orbCount =
          (ev.hop === 0 ? SEED_BLOOM_CONFIG.reactionOrbCount : 1) +
          this.dualResonanceBonuses.reactionExtraOrbs;
        this.spawnReactionOrbs(ev.x, ev.z, orbCount);
        if (this.dualResonanceBonuses.reactionCdRefundSec > 0) {
          for (const sl of this.spellSlots) {
            if (sl.unlocked && sl.cooldownLeft > 0.25) {
              sl.cooldownLeft = Math.max(0.25, sl.cooldownLeft - this.dualResonanceBonuses.reactionCdRefundSec);
            }
          }
        }

        // Multi-Hop Child Chain (2-4 hops with gamma=0.68 decay & visitedRuleMask cycle guard!)
        if (ev.hop < 3) {
          const hopEl: ElementType =
            ev.ruleId === 'superconduct_shatter'
              ? 'thunder'
              : ev.ruleId === 'thunder_overload'
                ? 'fire'
                : ev.element;
          const nextRx = this.elementalField.tryTriggerFieldReaction(ev.x, ev.z, hopEl, coalescedRadius * 0.9);
          if (nextRx) {
            this.causalScheduler.enqueueChildHop(ev, {
              phase: nextRx.reactionId === 'wood_water_bloom' ? 1 : 2,
              ruleBit: reactionIdToRuleBit(nextRx.reactionId),
              ruleId: nextRx.reactionId,
              element: hopEl,
              x: nextRx.cx,
              z: nextRx.cz,
              baseDamage: Math.round(rxDmg * this.dantianCircuit.getMultiHopDecayFactor()),
              radius: nextRx.affectedRadius,
              extraParam: nextRx.affectedCells,
            });
          }
        }

        // Detonate nearby 青木灵丹 Seeds if Thunder or Fire reaction erupts!
        if (ev.element === 'thunder' || ev.element === 'fire') {
          this.detonateBloomSeedsNear(ev.x, ev.z, ev.element, rxDmg);
        }

        // Lv.4 Lightning Imprint 「引雷共鸣」: elemental reactions trigger nearest Spirit Tower instant volley!
        if (this.getSlotLevel('lightning') >= 4 && this.towers.length > 0 && this.lv4LightningVolleyCd <= 0) {
          this.lv4LightningVolleyCd = 0.8;
          let nearestTw = this.towers[0];
          let bestDSq = Infinity;
          for (const tw of this.towers) {
            const dSq = (tw.x - ev.x) * (tw.x - ev.x) + (tw.z - ev.z) * (tw.z - ev.z);
            if (dSq < bestDSq) {
              bestDSq = dSq;
              nearestTw = tw;
            }
          }
          this.fireTowerInstantVolley(nearestTw, ev.x, ev.z);
        }

        if (ev.ruleId === 'ice_shatter') sfx.playIceShatter(false);
        else if (ev.ruleId === 'magma_quake') sfx.playHeavySlam();
        else sfx.playThunder();

        compendium.recordCausal(ev.ruleId);
        feelTelemetry.recordCausalBurst(
          this.causalCombo,
          getCausalTierLevel(this.causalCombo),
          ev.hop + 1,
          ev.hitCount
        );
        const coalescedTag = ev.hitCount > 1 ? ` 聚变×${ev.hitCount}` : ev.hop > 0 ? ` 连跳${ev.hop + 1}` : '';
        if (ev.ruleId === 'superconduct_shatter' && ev.extraParam >= 4) {
          this.recordCausalTrigger(
            'frost_conduct',
            `冰面导电 ×${Math.max(hitCount, ev.extraParam)}${coalescedTag}`,
            '❄️⚡',
            '#38bdf8',
            ev.x,
            ev.z,
            true
          );
        } else {
          this.recordCausalTrigger(
            'elemental_reaction',
            `${spec.name}${coalescedTag}`,
            spec.icon,
            spec.cssColor,
            ev.x,
            ev.z,
            true
          );
        }

        this.bus.emit('reaction:triggered', {
          reactionId: spec.id,
          name: spec.name,
          x: ev.x,
          z: ev.z,
          damage: rxDmg,
        });
      }
    );
  }

  private spawnDebrisBurst(x: number, y: number, z: number, colorHex: number, count: number): void {
    let spawned = 0;
    for (let i = 0; i < MAX_DEBRIS && spawned < count; i++) {
      const d = this.debris[i];
      if (d.alive) continue;
      d.alive = true;
      d.x = x;
      d.y = y + 0.35;
      d.z = z;
      const ang = Math.random() * Math.PI * 2;
      const spd = 3.5 + Math.random() * 8;
      d.vx = Math.cos(ang) * spd + 1.5;
      d.vz = Math.sin(ang) * spd;
      d.vy = 3.8 + Math.random() * 5.5;
      d.rx = Math.random() * 6;
      d.ry = Math.random() * 6;
      d.vrx = (Math.random() - 0.5) * 14;
      d.vry = (Math.random() - 0.5) * 14;
      d.scale = 0.65 + Math.random() * 0.85;
      d.life = 0;
      d.maxLife = 0.45 + Math.random() * 0.28;
      d.color.setHex(colorHex);
      spawned++;
    }
  }

  private spawnXpGem(x: number, z: number, value: number): void {
    const g = this.xpGems.find((item) => !item.alive);
    if (!g) return;
    g.alive = true;
    g.kind = 'xp';
    g.x = x;
    g.y = 0.45;
    g.z = z;
    const ang = Math.random() * Math.PI * 2;
    g.vx = Math.cos(ang) * (2.0 + Math.random() * 2.5);
    g.vz = Math.sin(ang) * (2.0 + Math.random() * 2.5);
    g.vy = 4.2 + Math.random() * 2.5;
    g.value = value;
    g.life = 0;
    g.magnetized = false;
  }

  /** Reaction Energy Funneling (DOC-05 §6.5): golden homing 「天道灵珠」 reusing xpMesh (0 new DC!). */
  private spawnReactionOrbs(x: number, z: number, count: number): void {
    const capped = Math.min(4, Math.max(1, count));
    let spawned = 0;
    for (let i = 0; i < MAX_XP && spawned < capped; i++) {
      const g = this.xpGems[i];
      if (g.alive) continue;
      g.alive = true;
      g.kind = 'orb';
      g.x = x + (Math.random() - 0.5) * 1.4;
      g.y = 0.9;
      g.z = z + (Math.random() - 0.5) * 1.4;
      const ang = Math.random() * Math.PI * 2;
      g.vx = Math.cos(ang) * 4.5;
      g.vz = Math.sin(ang) * 4.5;
      g.vy = 5.5;
      g.value = 2;
      g.life = 0;
      g.magnetized = true;
      spawned++;
    }
  }

  /** Track 3 Seed Entity (DOC-05 §6.3): Water+Wood condenses a glowing 「青木灵丹」 (max 6, 0 new DC!). */
  private spawnBloomSeed(x: number, z: number): void {
    let activeSeeds = 0;
    let freeSlot: XpGem | null = null;
    for (let i = 0; i < MAX_XP; i++) {
      const g = this.xpGems[i];
      if (g.alive && g.kind === 'seed') {
        activeSeeds++;
      } else if (!g.alive && !freeSlot) {
        freeSlot = g;
      }
    }
    if (activeSeeds >= SEED_BLOOM_CONFIG.maxActiveSeeds || !freeSlot) return;
    freeSlot.alive = true;
    freeSlot.kind = 'seed';
    freeSlot.x = Math.max(-15, Math.min(22, x));
    freeSlot.y = 0.65;
    freeSlot.z = Math.max(-10, Math.min(10, z));
    freeSlot.vx = 0;
    freeSlot.vz = 0;
    freeSlot.vy = 0;
    freeSlot.value = 0;
    freeSlot.life = 0;
    freeSlot.magnetized = false;
    this.spawnShockwave(freeSlot.x, freeSlot.z, 2.4, 0x4ade80);
  }

  /** Detonates nearby 「青木灵丹」: Thunder -> 3 homing purple bolts (超绽放); Fire -> mega lotus blast (烈绽放)! */
  private detonateBloomSeedsNear(x: number, z: number, triggerEl: 'thunder' | 'fire', baseDmg: number): void {
    const checkRadSq = 5.8 * 5.8;
    for (let i = 0; i < MAX_XP; i++) {
      const g = this.xpGems[i];
      if (!g.alive || g.kind !== 'seed') continue;
      const dx = g.x - x;
      const dz = g.z - z;
      if (dx * dx + dz * dz > checkRadSq) continue;
      g.alive = false;

      if (triggerEl === 'thunder') {
        // 仙侠版超绽放：3 枚强追踪紫霄灵雷爆弹！
        const boltDmg = Math.round(
          computeTrackReactionDamage({
            track: 'seed_bloom',
            rawHitDamage: baseDmg,
            reactionMult: SEED_BLOOM_CONFIG.hyperbloomDamageRatio,
            realmLevel: this.level,
            causalCombo: this.causalCombo,
            sectReactionMult: this.reactionDamageMult,
          })
        );
        for (let b = 0; b < SEED_BLOOM_CONFIG.hyperbloomBoltCount; b++) {
          const ang = (b / SEED_BLOOM_CONFIG.hyperbloomBoltCount) * Math.PI * 2;
          this.spawnProjectile({
            x: g.x,
            z: g.z,
            vx: Math.cos(ang) * 29,
            vz: Math.sin(ang) * 29,
            damage: boltDmg,
            element: 'thunder',
            pierce: 2,
            scale: 1.05,
            colorHex: 0xc084fc,
            trajectory: 'seek_chain',
            isChild: true,
            icdGroup: 'zero_icd',
            gaugeUnits: STRONG_GAUGE_UNITS,
          });
        }
        this.spawnShockwave(g.x, g.z, 3.6, 0xc084fc);
        this.spawnReactionOrbs(g.x, g.z, 2);
        this.addPop(g.x, 2.8, g.z, '🌱⚡ 青木超绽放 · 紫雷爆弹!', '#c084fc', 1.18, 'reaction');
      } else {
        // 仙侠版烈绽放：6.2m 超大半径业火莲华核爆！
        const burgeonDmg = Math.round(
          computeTrackReactionDamage({
            track: 'seed_bloom',
            rawHitDamage: baseDmg,
            reactionMult: SEED_BLOOM_CONFIG.burgeonDamageRatio,
            realmLevel: this.level,
            causalCombo: this.causalCombo,
            sectReactionMult: this.reactionDamageMult,
          })
        );
        const r = SEED_BLOOM_CONFIG.burgeonRadius;
        const rSq = r * r;
        this.spawnShockwave(g.x, g.z, r, 0xf97316);
        this.flipbookExplosions.spawnExplosion(g.x, 1.3, g.z, r * 0.9, 0x4ade80, 0.46);
        this.minionGrid.queryRadius(g.x, g.z, r, (mIdx) => {
          const m = this.minions[mIdx];
          if (!m.alive || m.dying) return;
          const mdx = m.x - g.x;
          const mdz = m.z - g.z;
          if (mdx * mdx + mdz * mdz <= rSq) {
            this.damageMinion(mIdx, burgeonDmg, 'fire', 8.2, 4.2, [], false, 0, false);
          }
        });
        if (this.boss && this.boss.alive) {
          const bdx = this.boss.x - g.x;
          const bdz = this.boss.z - g.z;
          if (bdx * bdx + bdz * bdz <= (r + 2.5) * (r + 2.5)) {
            this.damageBoss(burgeonDmg, 'fire', 0, STRONG_GAUGE_UNITS * 1.4, true);
            if (
              this.boss &&
              this.boss.alive &&
              !this.bossSecretTriggeredThisBoss &&
              this.boss.spec.id === 'ancient_treant' &&
              this.boss.burnAntiHealTimer > 0
            ) {
              this.triggerBossSecretCounter('ancient_treant_fire_bloom');
            } else if (
              this.boss &&
              this.boss.alive &&
              !this.bossSecretTriggeredThisBoss &&
              this.boss.spec.id === 'xiang_liu'
            ) {
              this.boss.secretCounterHits += 1;
              if (this.boss.secretCounterHits >= 3) {
                this.triggerBossSecretCounter('xiang_liu_yu_purge');
              }
            }
          }
        }
        this.spawnReactionOrbs(g.x, g.z, 2);
        this.addPop(g.x, 3.0, g.z, '🌱🔥 青木烈绽放 · 业火莲华!', '#fb923c', 1.24, 'reaction');
      }
    }
  }

  // ==================== DAMAGE, FIELD REACTIONS & CAUSAL TRIGGERS ====================

  private damageMinion(
    idx: number,
    baseDamage: number,
    element: ElementType,
    knockX: number,
    launchY: number,
    triggers: SpellTrigger[] = [],
    allowReaction = true,
    corpseDepth = 0,
    allowTowerAssist = true,
    icdGroup: IcdGroup = 'zero_icd',
    icdSlot = 0,
    gaugeUnits = STRONG_GAUGE_UNITS
  ): void {
    const m = this.minions[idx];
    if (!m.alive || m.dying) return;

    // Fragile status (+35% or +70% with Fusion) + Dual-Resonance & 本命法宝 Crit Chance / Crit Damage!
    const fragileMult = this.activeFusions.has('fusion_ice_thunder') ? 1.7 : 1.35;
    let dmg = m.fragileTimer > 0 ? Math.round(baseDamage * fragileMult) : baseDamage;
    const totalCritChance = this.dualResonanceBonuses.critBonus + this.appliedMetaBonuses.critChanceBonus;
    if (totalCritChance > 0 && Math.random() < totalCritChance) {
      const critMult =
        1.5 +
        this.appliedMetaBonuses.critDamageBonus +
        (m.freezeTimer > 0 ? this.dualResonanceBonuses.frozenCritDmgBonus : 0);
      dmg = Math.round(dmg * critMult);
    }
    let reactionTriggered = false;
    let popPrefix = '';
    let popColor = '#ffe066';

    // SYNERGY #5: 阵塔协击 — Hero hitting a Conductive-marked enemy prompts nearest Spirit Tower to fire an assist beam!
    if (allowTowerAssist && m.conductiveTimer > 0 && this.towers.length > 0 && this.towerAssistCooldown <= 0) {
      m.conductiveTimer = 0;
      this.towerAssistCooldown = 0.14;
      let nearestTw = this.towers[0];
      let bestDSq = Infinity;
      for (const tw of this.towers) {
        const dSq = (tw.x - m.x) * (tw.x - m.x) + (tw.z - m.z) * (tw.z - m.z);
        if (dSq < bestDSq) {
          bestDSq = dSq;
          nearestTw = tw;
        }
      }
      this.spawnCausalTether(nearestTw.x, 2.75, nearestTw.z, m.x, 0.95, m.z, 0xe879f9, 1.4, 0.28);
      this.spawnShockwave(m.x, m.z, 2.8, 0xe879f9);
      this.glowBursts.emitBurst(m.x, 1.0, m.z, 0xe879f9, Math.max(2, Math.round(8 * this.vfxBudget.getState().particleScale)), {
        speedMin: 4,
        speedMax: 11,
        sizeMin: 0.65,
        sizeMax: 1.25,
      });
      const assistBonus = Math.round((40 + this.level * 10) * this.getEffectiveDamageMult());
      dmg += assistBonus;
      this.recordCausalTrigger('tower_assist', '阵塔协击', '⛩️⚡', '#a855f7', m.x, m.z, true);
    }

    // 2-Tier ICD Gate (standard_3hit vs zero_icd): protects heavy nukes from rapid-hit aura stripping!
    const icdPass = allowReaction && this.icdTracker.canApplyAura(idx, icdSlot, icdGroup, this.elapsed);
    if (icdPass) {
      if (element === 'thunder' || element === 'fire') {
        this.detonateBloomSeedsNear(m.x, m.z, element, dmg);
      }
      if (element === 'water' || element === 'wood') {
        const bloomPt = this.elementalField.detectBloomAt(m.x, m.z, element, 3.6);
        if (bloomPt) {
          this.causalScheduler.enqueue({
            phase: 1,
            ruleBit: CAUSAL_RULE_BITS.WOOD_WATER_BLOOM,
            ruleId: 'wood_water_bloom',
            element,
            x: bloomPt.x,
            z: bloomPt.z,
            baseDamage: dmg,
            radius: 3.4,
          });
        }
      }
      const fieldRx = this.elementalField.tryTriggerFieldReaction(m.x, m.z, element, 3.8);
      if (fieldRx) {
        const spec = REACTION_BY_ID.get(fieldRx.reactionId);
        if (spec) {
          reactionTriggered = true;
          dmg = computeTrackReactionDamage({
            track: spec.track ?? 'amplifying',
            rawHitDamage: dmg,
            reactionMult: spec.damageMultiplier,
            realmLevel: this.level,
            causalCombo: this.causalCombo,
            sectReactionMult: this.reactionDamageMult,
          });
          popPrefix = `${spec.icon}${spec.name}! `;
          popColor = spec.cssColor;
          knockX = Math.max(knockX, spec.knockback);
          launchY = Math.max(launchY, spec.launchY);
          if (spec.applyStatus === 'fragile') m.fragileTimer = Math.max(m.fragileTimer, 5.2);
          else if (spec.applyStatus === 'conductive') m.conductiveTimer = Math.max(m.conductiveTimer, 4.5);

          this.enqueueDeferredCausal(fieldRx, baseDamage, element);

          if (triggers.includes('on_crit_lightning') && Math.random() < 0.35) {
            this.strikeSkyLightning(m.x, m.z, Math.round(dmg * 0.85));
          }
        }
      } else if (
        element === 'water' ||
        element === 'fire' ||
        element === 'wood' ||
        element === 'metal' ||
        element === 'earth' ||
        element === 'void'
      ) {
        this.elementalField.paintElement(element, m.x, m.z, 1.85, Math.min(1.0, gaugeUnits * 0.85));
      }
      this.triggerGeneratingCycleEffects(m.x, m.z, element, baseDamage);
    }

    if (element === 'water') m.freezeTimer = Math.max(m.freezeTimer, 2.8);
    else if (element === 'fire') m.burnTimer = Math.max(m.burnTimer, 2.8 + this.dualResonanceBonuses.burnDurationBonus);
    else if (element === 'thunder') m.shockTimer = Math.max(m.shockTimer, 0.55);
    else if (element === 'wood') m.poisonTimer = Math.max(m.poisonTimer, 3.2);
    else if (element === 'earth') m.squash = 0.22;

    // Shan Hai Jing Tactical Minion 「旋龟岩甲」: intact rock shell resists -45% raw dmg; reaction shatters shell -> +25% dmg!
    if (m.behaviorTag === 'rock_shell') {
      if (!m.shellBroken) {
        if (reactionTriggered || corpseDepth > 0) {
          m.shellBroken = true;
          m.fragileTimer = Math.max(m.fragileTimer, 5.0);
          dmg = Math.round(dmg * 1.25);
          this.spawnDebrisBurst(m.x, m.y + 0.65, m.z, 0xfbbf24, 5);
          this.addPop(m.x, m.y + 1.85, m.z, '💥 碎甲!', '#fde047', 1.12, 'reaction');
        } else {
          dmg = Math.max(1, Math.round(dmg * 0.55));
        }
      } else {
        dmg = Math.round(dmg * 1.25);
      }
    }

    m.hp -= dmg;
    m.hitFlash = 0.06;
    m.vx = Math.min(16, m.vx + knockX);
    m.vy = Math.max(m.vy, launchY);

    if (m.hp <= 0) {
      this.icdTracker.clearEntity(idx);
      m.dying = true;
      m.dieTimer = 0.16;
      m.vx = Math.max(6, knockX * 1.4);
      m.vy = Math.max(4.5, launchY + 2.4);
      m.spinVel = (Math.random() > 0.5 ? 1 : -1) * 16;
      this.kills += 1;
      if (this.ultimateActiveLeft > 0) this.ultKillsAccum += 1;
      compendium.recordEnemyKill(m.archetypeId);
      this.addUltimateChargeInternal(m.isElite ? 22 : 1.35);

      // Shan Hai Jing Tactical Minion 「毕方火雀」: explodes in a 2.8u flame burst & paints fire patch onto Spirit Field!
      if (m.behaviorTag === 'ember_dive') {
        this.elementalField.paintCircle('fire', m.x, m.z, 2.8, 0.9);
        this.spawnShockwave(m.x, m.z, 2.8, 0xf97316);
        this.glowBursts.emitBurst(m.x, 0.9, m.z, 0xf97316, 6, {
          speedMin: 3,
          speedMax: 9,
          sizeMin: 0.5,
          sizeMax: 1.0,
        });
        const emberDmg = Math.max(12, Math.round((16 + this.level * 4) * this.globalDamageMult));
        this.minionGrid.queryRadius(m.x, m.z, 2.8, (nIdx) => {
          if (nIdx === idx) return;
          const nm = this.minions[nIdx];
          if (nm.alive && !nm.dying && Math.hypot(nm.x - m.x, nm.z - m.z) <= 2.8) {
            this.damageMinion(nIdx, emberDmg, 'fire', 2.4, 1.4, [], false, corpseDepth + 1, false);
          }
        });
        if (this.heroInvuln <= 0 && Math.hypot(this.heroX - m.x, this.heroZ - m.z) <= 2.2) {
          this.heroHp = Math.max(1, this.heroHp - 3);
          this.heroInvuln = 0.35;
        }
      }

      // Ch.4 「万毒灵森」 Terrain Mechanic: dying minions leave poison mist on 288-cell field (O(1) cached check!)
      if (this.activeTerrainMechanic === 'venom_mist') {
        this.elementalField.paintCircle('wood', m.x, m.z, 2.2, 0.72);
      }

      if (m.isElite) {
        m.isElite = false;
        if (this.runMode === 'tower') {
          this.towerElitesKilled += 1;
          this.addPop(m.x, 3.4, m.z, '🗼 斩杀镇塔精英!', '#fde047', 1.24, 'boss_counter');
          this.checkTowerFloorCompletion();
        } else {
          this.spawnTreasureChest(m.x, m.z);
          this.addPop(m.x, 3.4, m.z, '👑 斩杀精英妖将！掉落仙宝灵匣!', '#fde047', 1.32, 'boss_counter');
          this.events.onToast('🎁 精英妖将掉落【仙宝灵匣】，走近拾取免费获一次悟道突破！');
        }
      }

      const meta = ELEMENT_META[element];
      const burstHex = reactionTriggered ? 0x7ef9ff : meta.colorHex;
      this.spawnDebrisBurst(m.x, m.y, m.z, burstHex, reactionTriggered ? 6 : 3);
      this.glowBursts.emitDirectionalSparks(
        m.x,
        m.y + 0.65,
        m.z,
        Math.max(0.5, knockX),
        (Math.random() - 0.5) * 1.4,
        burstHex,
        reactionTriggered ? 6 : 3
      );
      if (reactionTriggered || dmg >= 85 || Math.random() < 0.14) {
        this.slashArcs.spawnSlash(
          m.x,
          m.y + 0.85,
          m.z,
          Math.random() * Math.PI * 2,
          reactionTriggered ? 3.2 : 2.3,
          burstHex,
          0.2
        );
      }
      if (Math.random() < 0.36) this.spawnXpGem(m.x, m.z, m.xpValue);
      sfx.playSliceHit(reactionTriggered);
      this.bus.emit('enemy:killed', { x: m.x, z: m.z, element, totalKills: this.kills });

      // Trigger: on_kill_explode (Domino Corpse Explosion up to maxCorpseDepth!)
      if (triggers.includes('on_kill_explode') && corpseDepth < this.maxCorpseDepth && this.corpseBombs.length < 30) {
        this.corpseBombs.push({
          x: m.x,
          z: m.z,
          delay: 0.13,
          damage: Math.round(baseDamage * 0.95),
          element,
          depth: corpseDepth + 1,
        });
      }

      if (reactionTriggered || Math.random() < 0.13) {
        this.addPop(
          m.x,
          m.y + 1.4,
          m.z,
          `${popPrefix}${dmg}!`,
          popColor,
          reactionTriggered ? 1.06 : 0.78,
          reactionTriggered ? 'reaction' : 'normal'
        );
      }
    } else {
      if (Math.random() < 0.34) {
        this.glowBursts.emitDirectionalSparks(
          m.x,
          m.y + 0.6,
          m.z,
          Math.max(0.5, knockX),
          (Math.random() - 0.5) * 1.2,
          ELEMENT_META[element].colorHex,
          2,
          0.6
        );
      }
      sfx.playElementalHit(element);
    }
  }

  private damageBoss(
    baseDamage: number,
    element: ElementType,
    shieldIgnoreRatio = 0,
    gaugeUnits = STRONG_GAUGE_UNITS,
    isReaction = false
  ): void {
    const b = this.boss;
    if (!b || !b.alive) return;

    const isCounter = doesCounter(element, b.spec.element);
    let finalDmg = baseDamage;

    // Tactical Trait: Fire applies Anti-Heal to Wood Boss!
    if (element === 'fire' && b.spec.trait === 'regen_roots') {
      if (b.burnAntiHealTimer <= 0) {
        this.addPop(b.x, 6.2, b.z, '🔥 灼烧禁疗生效!', '#ff7833', 1.2);
      }
      b.burnAntiHealTimer = 4.5;
    }

    // Tactical Trait: Iron Golem resists raw Metal until Wood/Thunder breaks armor (+双金共鸣 armor pen)!
    if (b.spec.trait === 'iron_armor' && element === 'metal' && b.stunTimer <= 0) {
      finalDmg = Math.round(finalDmg * Math.min(0.95, 0.55 + this.dualResonanceBonuses.armorPenBonus));
    }

    // Tactical Trait: 烛阴 (day_night_shift) — Day Phase takes +20% damage; Night Phase resists -35% damage!
    if (b.spec.trait === 'day_night_shift' && b.stunTimer <= 0) {
      finalDmg = Math.round(finalDmg * (b.isDayPhase ? 1.2 : 0.65));
    }

    if (b.shield > 0) {
      // Dual-Weight Boss Shield (DOC-05 §6.4): 70% Gauge/Reaction mechanism shred + 30% raw dmg (+ Beast Aura!)
      const sbMult =
        this.shieldBreakMult *
        (1 + this.dualResonanceBonuses.armorPenBonus + this.appliedMetaBonuses.beastShieldBreakBonus);
      let shieldDmg = computeBossShieldDamage(
        baseDamage,
        gaugeUnits,
        isCounter,
        isReaction,
        b.maxShield,
        sbMult
      );
      if (b.recentShieldDmg > b.maxShield * 0.24) {
        shieldDmg = Math.max(6, Math.round(shieldDmg * 0.16));
      }
      b.recentShieldDmg += shieldDmg;
      b.shield = Math.max(0, b.shield - shieldDmg);

      if (isCounter) {
        const hpPassThrough = Math.min(0.95, 0.35 + shieldIgnoreRatio * 0.65);
        finalDmg = Math.round(baseDamage * hpPassThrough);
        if (b.shield <= 0 || Math.random() < 0.35) {
          this.addPop(
            b.x + (Math.random() - 0.5) * 2.5,
            5.6,
            b.z,
            `${ELEMENT_META[element].icon}克制破盾! ${shieldDmg}`,
            '#7ef9ff',
            1.2,
            'boss_counter'
          );
        }
        this.glowBursts.emitDirectionalSparks(b.x - 1.2, 2.8, b.z, 1, (Math.random() - 0.5) * 0.9, ELEMENT_META[element].colorHex, 10);
        if (Math.random() < 0.55) {
          this.slashArcs.spawnSlash(
            b.x - 0.8,
            2.9,
            b.z + (Math.random() - 0.5) * 1.6,
            Math.random() * Math.PI * 2,
            4.2,
            ELEMENT_META[element].colorHex,
            0.22
          );
        }
        if (b.shield <= 0) {
          b.visual.shieldMesh.visible = false;
          b.stunTimer = 4.2;
          this.hitStopTimer = 0.048;
          this.triggerShake(0.42, 0.95);
          sfx.playShieldBreak();
          platform.vibrate('heavy');
          this.spawnReactionOrbs(b.x, b.z, 3);
          this.spawnDebrisBurst(b.x, 2.8, b.z, 0x7ef9ff, 32);
          this.spawnShockwave(b.x, b.z, 8.6, 0x7ef9ff);
          this.spawnShockwave(b.x, b.z, 5.6, 0xffe066);
          this.spawnImpactDecal(b.x, b.z, 6.4, 0x7ef9ff);
          this.slashArcs.spawnCrossSlash(b.x, 2.9, b.z, 6.4, 0x7ef9ff);
          this.flipbookExplosions.spawnExplosion(b.x, 2.8, b.z, 8.6, 0x7ef9ff, 0.54);
          this.flipbookExplosions.spawnExplosion(b.x, 2.9, b.z, 6.2, 0xffe066, 0.44);
          this.glowBursts.emitBurst(b.x, 2.8, b.z, 0x7ef9ff, 34, {
            speedMin: 7,
            speedMax: 20,
            upMin: 3,
            upMax: 12,
            sizeMin: 0.9,
            sizeMax: 1.85,
            lifeMin: 0.34,
            lifeMax: 0.72,
          });
          this.glowBursts.emitBurst(b.x, 2.8, b.z, 0xffe066, 18, {
            speedMin: 5,
            speedMax: 15,
            sizeMin: 0.8,
            sizeMax: 1.5,
          });
          this.addPop(b.x, 6.8, b.z, '💥 护盾碎裂 · 虚弱易伤!', '#ffe066', 1.4, 'boss_counter');
          this.bus.emit('boss:shield_broken', { name: b.spec.name, byElement: element });
        }
      } else {
        const hpPassThrough = Math.min(0.85, 0.14 + shieldIgnoreRatio * 0.86);
        finalDmg = Math.round(baseDamage * hpPassThrough);
        if (b.shield <= 0) {
          b.visual.shieldMesh.visible = false;
          b.stunTimer = 3.6;
          sfx.playShieldBreak();
          this.spawnReactionOrbs(b.x, b.z, 3);
          this.addPop(b.x, 6.8, b.z, '💥 护盾碎裂 · 虚弱易伤!', '#ffe066', 1.4, 'boss_counter');
          this.bus.emit('boss:shield_broken', { name: b.spec.name, byElement: element });
        } else if (Math.random() < 0.18) {
          this.addPop(
            b.x,
            5.2,
            b.z,
            `护盾减伤(${ELEMENT_META[b.weakness].icon}${ELEMENT_META[b.weakness].label}克制!)`,
            '#fda4af',
            0.85
          );
        }
      }
    } else if (b.stunTimer > 0 || isCounter) {
      finalDmg = Math.round(finalDmg * (b.stunTimer > 0 ? 1.85 : 1.45));
      this.glowBursts.emitDirectionalSparks(b.x - 1.0, 2.8, b.z, 1, (Math.random() - 0.5) * 0.9, 0xffd166, 7);
      if (Math.random() < 0.35) {
        this.slashArcs.spawnSlash(b.x - 0.6, 2.8, b.z, Math.random() * Math.PI * 2, 3.8, 0xffd166, 0.2);
      }
      if (Math.random() < 0.45) {
        this.addPop(b.x + (Math.random() - 0.5) * 2, 5.4, b.z, `${finalDmg}!`, '#ffd166', 1.15);
      }
    }

    // Apply 本命法宝「太极玉佩」 + Dual-Elemental Resonance Crit Chance / Crit Damage against Bosses!
    const bossCritChance = this.dualResonanceBonuses.critBonus + this.appliedMetaBonuses.critChanceBonus;
    let isBossCrit = false;
    if (bossCritChance > 0 && Math.random() < bossCritChance) {
      isBossCrit = true;
      const critMult = 1.5 + this.appliedMetaBonuses.critDamageBonus;
      finalDmg = Math.round(finalDmg * critMult);
    }

    // Per-hit burst cap (<=4% maxHp in regular fights; uncapped raw DPS tracking in 妖王试炼!)
    if (this.runMode === 'boss_trial') {
      this.bossTrialDamage += finalDmg;
      b.hitFlash = 0.06;
      b.hp = Math.max(b.maxHp * 0.5, b.hp - finalDmg);
      feelTelemetry.recordBossDamageSource(isCounter || isReaction, finalDmg);
      this.lastBossCtx = { bossId: b.spec.id, bossName: b.spec.name, bossHpPctLeft: 1.0 };
      if (isBossCrit && Math.random() < 0.35) {
        this.addPop(b.x + (Math.random() - 0.5) * 2.2, 5.7, b.z, `⚡会心 ${finalDmg}!`, '#fde047', 1.18);
      }
      return;
    }

    finalDmg = Math.min(finalDmg, Math.round(b.maxHp * 0.04));
    if (b.recentHpDmg > b.maxHp * 0.085) {
      finalDmg = Math.max(6, Math.round(finalDmg * 0.14));
    }
    if (isBossCrit && Math.random() < 0.4) {
      this.addPop(b.x + (Math.random() - 0.5) * 2.2, 5.7, b.z, `⚡会心 ${finalDmg}!`, '#fde047', 1.18);
    }
    b.recentHpDmg += finalDmg;
    b.hp -= finalDmg;
    b.hitFlash = 0.07;
    feelTelemetry.recordBossDamageSource(isCounter || isReaction, finalDmg);
    this.lastBossCtx = {
      bossId: b.spec.id,
      bossName: b.spec.name,
      bossHpPctLeft: Math.max(0, b.hp / Math.max(1, b.maxHp)),
    };

    // Boss 50% HP Enraged Phase 2: reignite 45% Shield + 4 staggered red-ring telegraphs + faster attacks!
    if (b.hp > 0 && b.phase === 1 && b.hp <= b.maxHp * 0.5) {
      b.phase = 2;
      b.shield = Math.round(b.maxShield * 0.45);
      b.visual.shieldMesh.visible = true;
      b.stunTimer = 0;
      b.recentShieldDmg = 0;
      b.recentHpDmg = 0;
      b.attackTimer = Math.min(b.attackTimer, 1.15);

      this.hitStopTimer = Math.max(this.hitStopTimer, 0.045);
      this.triggerShake(0.42, 0.92);
      sfx.playBossPhase2Roar();
      platform.vibrate('heavy');

      this.spawnShockwave(b.x, b.z, 9.5, 0xff4500);
      this.spawnShockwave(b.x, b.z, 6.2, 0xfde047);
      this.flipbookExplosions.spawnExplosion(b.x, 2.8, b.z, 8.8, 0xff5a26, 0.52);
      this.glowBursts.emitBurst(b.x, 2.8, b.z, 0xff5a26, 26, {
        speedMin: 6,
        speedMax: 18,
        upMin: 3,
        upMax: 11,
        sizeMin: 0.85,
        sizeMax: 1.7,
      });

      this.spawnBossTelegraph(this.heroX, this.heroZ, 3.0);
      const offsets: [number, number][] = [
        [4.2, -4.6],
        [4.2, 4.6],
        [-3.5, this.heroZ >= 0 ? -5.8 : 5.8],
      ];
      for (const [ox, oz] of offsets) {
        this.spawnBossTelegraph(
          Math.max(-16, Math.min(20, this.heroX + ox)),
          Math.max(-10, Math.min(10, this.heroZ + oz)),
          2.65
        );
      }

      this.addPop(b.x, 6.8, b.z, `🔥 ${b.spec.name} · 狂暴二阶段！护盾重燃！`, '#ff6b35', 1.38, 'boss_counter');
      this.events.onToast(`🔥 ${b.spec.name}进入狂暴二阶段！护盾重燃并降下红圈，按 Space 极限反斩！`);
      this.pushHud();
    }

    if (b.hp <= 0) {
      b.alive = false;
      this.scene.remove(b.visual.root);
      if (b.fresnelShieldMat) b.fresnelShieldMat.dispose();
      this.kills += 25;
      this.bossKillsThisRun += 1;
      compendium.recordBossKill(b.spec.id);
      this.addUltimateChargeInternal(35);
      this.hitStopTimer = 0.055;
      this.triggerShake(0.5, 1.1);
      sfx.playBreakthrough();
      platform.vibrate('heavy');
      this.spawnDebrisBurst(b.x, 2.6, b.z, ELEMENT_META[b.spec.element].colorHex, 40);
      this.spawnShockwave(b.x, b.z, 10.5, 0xffe066);
      this.spawnImpactDecal(b.x, b.z, 7.2, 0xffe066);
      this.slashArcs.spawnCrossSlash(b.x, 2.8, b.z, 7.0, 0xffe066);
      this.flipbookExplosions.spawnExplosion(b.x, 2.8, b.z, 10.5, 0xffe066, 0.62);
      this.flipbookExplosions.spawnExplosion(b.x, 2.6, b.z, 8.0, ELEMENT_META[b.spec.element].colorHex, 0.52);
      this.glowBursts.emitBurst(b.x, 2.6, b.z, 0xffe066, 48, {
        speedMin: 6,
        speedMax: 22,
        upMin: 4,
        upMax: 14,
        sizeMin: 1.4,
        sizeMax: 3.0,
        lifeMin: 0.45,
        lifeMax: 0.9,
      });
      this.glowBursts.emitBurst(b.x, 2.6, b.z, ELEMENT_META[b.spec.element].colorHex, 30, {
        speedMin: 5,
        speedMax: 17,
        sizeMin: 1.2,
        sizeMax: 2.4,
      });
      for (let i = 0; i < 22; i++) {
        this.spawnXpGem(b.x + (Math.random() - 0.5) * 6, b.z + (Math.random() - 0.5) * 6, 5);
      }
      this.addPop(b.x, 6.0, b.z, `🏆 斩杀 ${b.spec.name}！灵气大爆！`, '#ffe066', 1.45, 'boss_counter');
      if (!this.towerSealed) {
        this.towerCharges += 1;
      }
      this.bus.emit('boss:killed', { name: b.spec.name, wave: this.wave });
      analytics.track('boss_kill', {
        stage_id: this.currentStageId,
        wave: this.wave,
        boss_id: b.spec.id,
        duration_sec: Number(Math.max(0.1, this.elapsed - this.bossSpawnElapsed).toFixed(1)),
      });

      const stage = getStageSpec(this.currentStageId);
      const defeatedWave = this.wave;
      this.boss = null;
      this.lastBossCtx = { bossId: b.spec.id, bossName: b.spec.name, bossHpPctLeft: 0 };

      if (this.runMode === 'tower') {
        this.checkTowerFloorCompletion();
      } else if (this.runMode === 'weekly_trial') {
        this.completeDungeonVictory();
      } else if (!this.endlessMode && defeatedWave >= stage.totalWaves) {
        const gateRatio = this.gateHp / Math.max(1, this.gateMaxHp);
        const stars = gateRatio >= 0.8 ? 3 : gateRatio >= 0.45 ? 2 : 1;
        const stoneMult = stage.rewardMult * this.forkStoneMult * (1 + this.appliedMetaBonuses.stoneGainBonus);
        const vRes = sectMeta.recordVictory(
          stage.id,
          stage.index,
          stars,
          this.kills,
          defeatedWave,
          this.bossKillsThisRun,
          this.maxCausalComboThisRun,
          stage.firstClearStones,
          stoneMult
        );
        const blueprintsEarned = vRes.isFirstClear
          ? stage.firstClearBlueprints ?? 3
          : Math.max(2, Math.floor(2 + stage.index * 0.6));
        artifactStore.grantBlueprints(blueprintsEarned);
        compendium.flush();
        platform.setKeepScreenOn(false);
        // Single-source stage_end BI emission inside feelTelemetry.finishRun (prevents duplicate stage_end!)
        feelTelemetry.finishRun('win', {
          wave: defeatedWave,
          bossHpPctLeft: 0,
          avgFps: this.perfStats.fps,
          p99Ms: this.perfStats.p99FrameMs,
          kills: this.kills,
          maxCausalCombo: this.maxCausalComboThisRun,
          stageIdOverride: stage.id,
        });
        this.ended = true;
        this.paused = true;
        this.pushHud();
        this.events.onVictory?.({
          stageId: stage.id,
          stageName: stage.name,
          stars,
          kills: this.kills,
          wave: defeatedWave,
          realmName: this.getRealmName(),
          bossKills: this.bossKillsThisRun,
          maxCausalCombo: this.maxCausalComboThisRun,
          earnedStones: vRes.earnedStones,
          firstClearBonus: vRes.firstClearBonus,
          nextStageId: STAGE_CATALOG[stage.index + 1]?.id ?? null,
          nextStageTeaser: getNextStageTeaser(stage.id),
          runMode: 'stage',
          blueprintsEarned,
        });
      } else {
        this.events.onToast(`🏆 成功斩杀 ${b.spec.name}！迎来第 ${this.wave + 1} 波狂暴妖潮！`);
        this.wave += 1;
        this.waveTimer = 0;
        this.waveEliteSpawned = 0;
        this.waveQiNodeSpawned = 0;
        analytics.track('wave_reach', {
          stage_id: this.currentStageId,
          wave: this.wave,
          duration_sec: Number(Math.max(1, this.elapsed - this.runStartElapsed).toFixed(1)),
          avg_fps: this.perfStats.fps,
        });
      }
    }
  }

  /** DOC-06 §4.4: 5 Boss Hidden Easter-Egg Counters — huge shield/HP burst + Compendium +15 stones! */
  private triggerBossSecretCounter(secretId: BossSecretCounterId): void {
    const b = this.boss;
    if (!b || !b.alive || this.bossSecretTriggeredThisBoss) return;
    const spec = getBossSecretById(secretId);
    if (!spec) return;
    this.bossSecretTriggeredThisBoss = true;

    const shieldShred = Math.round(b.maxShield * spec.bonusShieldShredPct);
    if (b.shield > 0) {
      b.shield = Math.max(0, b.shield - shieldShred);
      if (b.shield <= 0) {
        b.visual.shieldMesh.visible = false;
        b.stunTimer = Math.max(b.stunTimer, 4.5);
        this.bus.emit('boss:shield_broken', { name: b.spec.name, byElement: b.weakness });
      }
    }
    const trueDmg = Math.round(b.maxHp * spec.bonusHpTrueDmgPct);
    b.hp = Math.max(1, b.hp - trueDmg);
    b.hitFlash = 0.14;
    this.lastBossCtx = {
      bossId: b.spec.id,
      bossName: b.spec.name,
      bossHpPctLeft: Math.max(0, b.hp / Math.max(1, b.maxHp)),
    };

    const isNew = compendium.recordBossSecret(secretId);
    feelTelemetry.recordBossSecretCounter(b.spec.id, secretId);

    sfx.playShieldBreak();
    sfx.playBreakthrough();
    platform.vibrate('heavy');
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.055);
    this.triggerShake(0.45, 1.0);
    this.spawnShockwave(b.x, b.z, 11.0, 0xfde047);
    this.slashArcs.spawnCrossSlash(b.x, 2.8, b.z, 7.2, 0xfde047);
    this.castSeals.spawnSeal(b.x, b.z, 7.6, 0xfde047, 0.54);
    this.glowBursts.emitBurst(b.x, 2.8, b.z, 0xfde047, 26, {
      speedMin: 6,
      speedMax: 20,
      sizeMin: 0.9,
      sizeMax: 1.8,
    });
    this.addPop(
      b.x,
      7.1,
      b.z,
      `${spec.icon} 隐藏破局【${spec.title}】真伤 -${trueDmg}!`,
      '#fde047',
      1.44,
      'boss_counter'
    );
    this.events.onToast(
      `${spec.icon} 触发大妖隐藏破局【${spec.title}】！重创护盾并造成巨额真伤${isNew ? '（图鉴可领 +15 灵石）' : ''}！`
    );
  }

  /** Settles ⛏️ 灵脉矿洞 or 🗼 通天剑塔 Victory cleanly via dungeonStore! */
  private completeDungeonVictory(): void {
    if (this.ended) return;
    this.ended = true;
    this.paused = true;
    compendium.flush();
    platform.setKeepScreenOn(false);

    if (this.runMode === 'mine') {
      const res = dungeonStore.recordMineCompletion(this.kills);
      feelTelemetry.finishRun('win', {
        wave: this.wave,
        avgFps: this.perfStats.fps,
        p99Ms: this.perfStats.p99FrameMs,
        kills: this.kills,
        maxCausalCombo: this.maxCausalComboThisRun,
        stageIdOverride: 'dungeon_mine',
      });
      this.pushHud();
      this.events.onVictory?.({
        stageId: 'dungeon_mine',
        stageName: '⛏️ 灵脉矿洞 · 满载而归',
        stars: this.kills >= 120 ? 3 : this.kills >= 60 ? 2 : 1,
        kills: this.kills,
        wave: this.wave,
        realmName: this.getRealmName(),
        bossKills: this.bossKillsThisRun,
        maxCausalCombo: this.maxCausalComboThisRun,
        earnedStones: res.stonesGained,
        firstClearBonus: 0,
        nextStageId: null,
        nextStageTeaser: null,
        runMode: 'mine',
        blueprintsEarned: res.blueprintsGained,
      });
    } else if (this.runMode === 'tower') {
      const res = dungeonStore.recordTowerFloorClear(this.towerFloor);
      feelTelemetry.finishRun('win', {
        wave: this.wave,
        bossHpPctLeft: 0,
        avgFps: this.perfStats.fps,
        p99Ms: this.perfStats.p99FrameMs,
        kills: this.kills,
        maxCausalCombo: this.maxCausalComboThisRun,
        stageIdOverride: `dungeon_tower_${this.towerFloor}`,
      });
      this.pushHud();
      this.events.onVictory?.({
        stageId: `dungeon_tower_${this.towerFloor}`,
        stageName: `🗼 通天剑塔 · 第 ${this.towerFloor} 层破关`,
        stars: 3,
        kills: this.kills,
        wave: this.wave,
        realmName: this.getRealmName(),
        bossKills: this.bossKillsThisRun,
        maxCausalCombo: this.maxCausalComboThisRun,
        earnedStones: res.stonesGained,
        firstClearBonus: 0,
        nextStageId: null,
        nextStageTeaser: null,
        runMode: 'tower',
        towerFloorCleared: this.towerFloor,
        blueprintsEarned: res.blueprintsGained,
      });
    } else if (this.runMode === 'boss_trial') {
      const res = dungeonStore.recordBossTrialCompletion(this.bossTrialDamage);
      feelTelemetry.finishRun('win', {
        wave: this.wave,
        avgFps: this.perfStats.fps,
        p99Ms: this.perfStats.p99FrameMs,
        kills: this.kills,
        maxCausalCombo: this.maxCausalComboThisRun,
        stageIdOverride: 'dungeon_boss_trial',
      });
      this.pushHud();
      this.events.onVictory?.({
        stageId: 'dungeon_boss_trial',
        stageName: `👹 妖王试炼 · ${res.rankTier}`,
        stars: res.rankTier === '天尊榜' || res.rankTier === '天阶' ? 3 : res.rankTier === '地阶' ? 2 : 1,
        kills: this.kills,
        wave: this.wave,
        realmName: this.getRealmName(),
        bossKills: this.bossKillsThisRun,
        maxCausalCombo: this.maxCausalComboThisRun,
        earnedStones: res.stonesGained,
        firstClearBonus: 0,
        nextStageId: null,
        nextStageTeaser: null,
        runMode: 'boss_trial',
        blueprintsEarned: res.blueprintsGained,
        bossTrialDamage: res.totalDamage,
        bossTrialRank: res.rankTier,
        talismansEarned: res.talismansGained,
      });
    } else if (this.runMode === 'weekly_trial') {
      const elapsedSec = Math.max(1, this.elapsed - this.runStartElapsed);
      const res = dungeonStore.recordWeeklyTrialCompletion(elapsedSec, this.maxCausalComboThisRun, true);
      feelTelemetry.finishRun('win', {
        wave: this.wave,
        avgFps: this.perfStats.fps,
        p99Ms: this.perfStats.p99FrameMs,
        kills: this.kills,
        maxCausalCombo: this.maxCausalComboThisRun,
        stageIdOverride: `dungeon_weekly_${res.weekKey}`,
      });
      this.pushHud();
      this.events.onVictory?.({
        stageId: `dungeon_weekly_${res.weekKey}`,
        stageName: `⚡ 天劫周赛 · 破劫通关`,
        stars: 3,
        kills: this.kills,
        wave: this.wave,
        realmName: this.getRealmName(),
        bossKills: this.bossKillsThisRun,
        maxCausalCombo: this.maxCausalComboThisRun,
        earnedStones: res.stonesGained,
        firstClearBonus: 0,
        nextStageId: null,
        nextStageTeaser: null,
        runMode: 'weekly_trial',
        weeklyScore: res.score,
        talismansEarned: res.talismansGained,
      });
    }
  }

  private checkTowerFloorCompletion(): void {
    if (this.runMode !== 'tower' || this.ended) return;
    const tSpec = getTowerFloorSpec(Math.max(1, this.towerFloor));
    const allElitesDone = this.towerElitesToSpawn <= 0 && this.towerElitesKilled >= tSpec.eliteCount;
    if (tSpec.bossId) {
      if (allElitesDone && !this.towerBossSpawned) {
        this.towerBossSpawned = true;
        this.spawnBoss(tSpec.bossId);
        return;
      }
      if (allElitesDone && this.towerBossSpawned && (!this.boss || !this.boss.alive)) {
        this.completeDungeonVictory();
      }
    } else if (allElitesDone) {
      this.completeDungeonVictory();
    }
  }

  private gainXp(amount: number): void {
    // Precise wave target level soft-control (Zero-to-Hero curve!)
    const baseTarget =
      WAVE_TARGET_LEVELS[Math.min(WAVE_TARGET_LEVELS.length - 1, Math.max(0, this.wave - 1))];
    const targetLv = baseTarget + (this.endlessMode ? (this.wave - 5) * 2 : 0);
    const effectiveAmount = this.level >= targetLv ? Math.max(1, Math.round(amount * 0.48)) : amount;
    this.xp += effectiveAmount;
    if (this.xp >= this.xpNext) {
      this.xp -= this.xpNext;
      this.level += 1;
      this.xpNext =
        XP_TABLE[this.level - 1] ?? Math.round(440 * Math.pow(1.25, Math.max(1, this.level - XP_TABLE.length)));
      this.heroHp = Math.min(this.heroMaxHp, this.heroHp + 20);

      sfx.playBreakthrough();
      platform.vibrate('medium');
      this.triggerShake(0.26, 0.5);
      this.spawnShockwave(this.heroX, this.heroZ, 8.2, 0xffe066);
      this.glowBursts.emitRisingQi(this.heroX, this.heroZ, 3.2, 0xfde047, 28);
      this.slashArcs.spawnCrossSlash(this.heroX, 1.4, this.heroZ, 4.8, 0xfde047);
      this.minionGrid.queryRadius(this.heroX, this.heroZ, 8.5, (i) => {
        const m = this.minions[i];
        if (m.alive && !m.dying && Math.hypot(m.x - this.heroX, m.z - this.heroZ) < 8.5) {
          this.damageMinion(i, 70 + this.level * 16, 'thunder', 11, 4.5, []);
        }
      });

      const realm = this.getRealmName();
      // Major Realm Breakthrough Milestones: Lv4 筑基 +1 Tower, Lv6 金丹 +1 Free Forge, Lv8 元婴 -10% Global CD!
      if (this.level === 4 && !this.towerSealed) {
        this.towerCharges += 1;
        this.events.onToast('⛩️ 筑基突破红利：额外获赠 +1 灵塔部署！');
      } else if (this.level === 6) {
        this.freeForgesLeft += 1;
        this.events.onToast('☯️ 金丹突破红利：额外获赠 +1 次免费 AI 悟道！');
      } else if (this.level === 8) {
        this.realmCdMult *= 0.9;
        for (const slot of this.spellSlots) {
          slot.maxCooldown = computeScaledCooldown(
            slot.spec,
            slot.level,
            this.inDomainBuff,
            this.realmCdMult * this.oathCdMult,
            slot.branch
          );
        }
        this.events.onToast('⚡ 元婴突破红利：全法术冷却永久 -10%！');
      }

      this.addPop(this.heroX, 3.4, this.heroZ, `⚡ 境界突破：${realm}！`, '#ffe066', 1.32, 'synergy');
      this.bus.emit('realm:breakthrough', { level: this.level, realmName: realm });
      this.openLevelUpWithJackpot(realm, false);
    }
  }

  private openLevelUpWithJackpot(realmLabel: string, isChest: boolean): void {
    this.paused = true;
    const buildState = this.getUpgradeBuildState();
    const jackpot = rollUpgradeJackpot(this.level, this.wave, isChest);
    const forceHighRarity = jackpot.triggered && jackpot.bonusKind === 'rarity_up';
    this.activeRollForceHighRarity = forceHighRarity;
    const choices = rollUpgrades(buildState, 3, [], {
      forceHighRarity,
      fusionWeightMult: this.forkFusionWeightMult,
    });
    this.pendingChestJackpotBonusCards = [];
    this.pendingChestJackpotExtraRolls = 0;
    if (jackpot.triggered) {
      feelTelemetry.recordJackpotUpgrade();
      if (jackpot.bonusKind === 'ult_surge') {
        this.addUltimateChargeInternal(45);
      } else if (jackpot.bonusKind === 'double_level') {
        this.pendingDoubleLevelJackpot = true;
      }
      if (isChest && jackpot.extraPicks >= 3) {
        this.pendingChestJackpotBonusCards = choices.filter((c) => !c.isCursed);
        this.pendingChestJackpotExtraRolls = Math.max(0, jackpot.extraPicks - 3);
      }
    }
    this.events.onLevelUpChoices(choices, realmLabel, buildState, jackpot);
  }

  // ==================== HELPERS ====================

  private findNearestEnemy(x: number, z: number, maxRange: number): { x: number; z: number } | null {
    if (this.boss && this.boss.alive && Math.hypot(this.boss.x - x, this.boss.z - z) < maxRange) {
      return { x: this.boss.x, z: this.boss.z };
    }
    let best: { x: number; z: number } | null = null;
    let bestD = maxRange;
    this.minionGrid.queryRadius(x, z, maxRange, (i) => {
      const m = this.minions[i];
      if (!m.alive || m.dying) return;
      const d = Math.hypot(m.x - x, m.z - z);
      if (d < bestD) {
        bestD = d;
        best = { x: m.x, z: m.z };
      }
    });
    return best;
  }

  private rebuildMinionGrid(): void {
    this.minionGrid.clear();
    for (let i = 0; i < MAX_MINIONS; i++) {
      const m = this.minions[i];
      if (m.alive && !m.dying) {
        this.minionGrid.insert(i, m.x, m.z);
      }
    }
  }

  private findDensestCluster(): { x: number; z: number } {
    let sx = 0;
    let sz = 0;
    let count = 0;
    for (let i = 0; i < MAX_MINIONS; i++) {
      const m = this.minions[i];
      if (m.alive && !m.dying && m.x < 24) {
        sx += m.x;
        sz += m.z;
        count++;
      }
    }
    if (count === 0) return { x: 8, z: 0 };
    return { x: sx / count, z: sz / count };
  }

  private triggerShake(duration: number, mag: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeMag = Math.max(this.shakeMag, mag);
  }

  /** Zero-GC re-seek target picker for 「万剑归宗 · 凌霄追踪剑阵」 (`seek_chain` swords). */
  private findNextReseekTarget(p: Projectile, originX = p.x, originZ = p.z): number {
    let bestIdx = NO_TARGET_IDX;
    let bestDistSq = MYRIAD_SWORD_CONFIG.reseekRange * MYRIAD_SWORD_CONFIG.reseekRange;
    this.minionGrid.queryRadius(originX, originZ, MYRIAD_SWORD_CONFIG.reseekRange, (i) => {
      if (projectileHasHit(p, i)) return;
      const m = this.minions[i];
      if (!m.alive || m.dying) return;
      const dx = m.x - originX;
      const dz = m.z - originZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    });
    if (bestIdx !== NO_TARGET_IDX) return bestIdx;
    if (this.boss && this.boss.alive) {
      if (!projectileHasHit(p, BOSS_TARGET_IDX)) {
        const bdx = this.boss.x - originX;
        const bdz = this.boss.z - originZ;
        if (bdx * bdx + bdz * bdz <= (MYRIAD_SWORD_CONFIG.reseekRange + 10) * (MYRIAD_SWORD_CONFIG.reseekRange + 10)) {
          return BOSS_TARGET_IDX;
        }
      } else if (p.bossLoopCount < MYRIAD_SWORD_CONFIG.bossMaxOrbitLoops) {
        return BOSS_TARGET_IDX;
      }
    }
    return NO_TARGET_IDX;
  }

  private measurePopWidth(text: string, tier: 'normal' | 'reaction' | 'synergy' | 'boss_counter'): number {
    if (tier === 'normal') return 0;
    const fontSize = tier === 'boss_counter' ? 19 : 17;
    this.hudCtx.font = `900 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    return this.hudCtx.measureText(text).width;
  }

  private addPop(
    x: number,
    y: number,
    z: number,
    text: string,
    color: string,
    scale = 1,
    tier: 'normal' | 'reaction' | 'synergy' | 'boss_counter' = 'normal'
  ): void {
    const budgetCap = this.vfxBudget.getState().popPerFrameCap;
    const maxNormal = Math.min(20, Math.max(6, Math.floor(budgetCap * 0.6)));
    const maxPills = Math.min(16, Math.max(5, Math.floor(budgetCap * 0.45)));
    let numValue: number | undefined;
    let reactionKey: string | undefined;
    let reactionCount: number | undefined;

    if (tier === 'normal') {
      const m = /^(\d+)!?$/.exec(text.trim());
      if (m) {
        numValue = parseInt(m[1], 10);
        // Aggregate same-color numeric damage pops within 1.8 units & 0.12s to prevent visual clutter
        for (let i = this.pops.length - 1; i >= 0; i--) {
          const existing = this.pops[i];
          if (
            existing.tier === 'normal' &&
            existing.numValue !== undefined &&
            existing.color === color &&
            this.elapsed - existing.createdAt <= 0.12 &&
            Math.hypot(existing.worldX - x, existing.worldZ - z) <= 1.8
          ) {
            existing.numValue += numValue;
            existing.text = `${existing.numValue}!`;
            existing.life = Math.min(existing.life, 0.06);
            existing.scale = Math.min(1.12, Math.max(existing.scale, scale) + 0.04);
            return;
          }
        }
      }
      // Cap simultaneous normal numeric pops to VfxBudgetDirector's cap (evicting oldest normal pop)
      let normalCount = 0;
      let oldestNormalIdx = -1;
      for (let i = 0; i < this.pops.length; i++) {
        if (this.pops[i].tier === 'normal') {
          normalCount++;
          if (oldestNormalIdx === -1) oldestNormalIdx = i;
        }
      }
      if (normalCount >= maxNormal && oldestNormalIdx >= 0) {
        this.pops.splice(oldestNormalIdx, 1);
      }
    } else {
      // Merge identical reaction pops within 0.45s into a crisp stacked counter (e.g. "❄️碎冰爆击! ×3 · 1840!")
      if (tier === 'reaction') {
        const trimmed = text.trim();
        const rxMatch = /^(.+?!)\s*(\d+)!?$/.exec(trimmed);
        reactionKey = rxMatch ? rxMatch[1] : trimmed;
        numValue = rxMatch ? parseInt(rxMatch[2], 10) : undefined;
        reactionCount = 1;
        for (let i = this.pops.length - 1; i >= 0; i--) {
          const existing = this.pops[i];
          if (
            existing.tier === 'reaction' &&
            existing.reactionKey === reactionKey &&
            this.elapsed - existing.createdAt <= 0.45
          ) {
            existing.reactionCount = (existing.reactionCount ?? 1) + 1;
            if (numValue !== undefined) {
              existing.numValue = (existing.numValue ?? 0) + numValue;
              existing.text = `${reactionKey} ×${existing.reactionCount} · ${existing.numValue}!`;
            } else {
              existing.text = `${reactionKey} ×${existing.reactionCount}`;
            }
            existing.cachedWidth = this.measurePopWidth(existing.text, existing.tier);
            existing.life = Math.min(existing.life, 0.12);
            existing.scale = Math.min(1.24, Math.max(existing.scale, scale) + 0.04);
            return;
          }
        }
      }

      // Cap special pill pops cleanly to VfxBudgetDirector's cap
      let pillCount = 0;
      let oldestPillIdx = -1;
      for (let i = 0; i < this.pops.length; i++) {
        if (this.pops[i].tier !== 'normal') {
          pillCount++;
          if (oldestPillIdx === -1) oldestPillIdx = i;
        }
      }
      if (pillCount >= maxPills && oldestPillIdx >= 0) {
        this.pops.splice(oldestPillIdx, 1);
      }
    }

    this.pops.push({
      worldX: x,
      worldY: y,
      worldZ: z,
      text,
      color,
      scale,
      life: 0,
      maxLife: tier === 'normal' ? 0.68 : 0.96,
      vy: tier === 'normal' ? 3.2 : 2.35,
      tier,
      createdAt: this.elapsed,
      cachedWidth: this.measurePopWidth(text, tier),
      numValue,
      reactionKey,
      reactionCount,
    });
  }

  // ==================== MAIN SIMULATION LOOP ====================

  private loop = (ts: number): void => {
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    const frameStart = performance.now();

    // Fire queued irreversible Lv.3 Branch Evolution modals cleanly one after another!
    if (!this.paused && !this.ended && this.pendingBranchQueue.length > 0) {
      const slotKey = this.pendingBranchQueue.shift()!;
      const slot = this.spellSlots.find((s) => s.slotKey === slotKey);
      if (slot && !slot.branch) {
        this.paused = true;
        this.events.onBranchEvolution?.(slotKey, SKILL_BRANCHES[slotKey]);
      }
    }

    if (this.onTitleScreen) {
      this.elapsed += rawDt;
      this.diorama.baguaDisc.rotation.z += rawDt * 0.45;
      this.diorama.floatingCrystals.forEach((c, idx) => {
        c.rotation.y += rawDt * 1.1;
        c.position.y = 1.8 + Math.sin(this.elapsed * 2.2 + idx) * 0.22;
      });
      this.heroVisual.bodyGroup.position.y = Math.sin(this.elapsed * 3.6) * 0.16;
      this.heroVisual.auraRing.rotation.z += rawDt * 1.8;
      this.orbitAngle += rawDt * 2.4;
      for (let s = 0; s < this.orbitSwordCount; s++) {
        const ang = this.orbitAngle + (s / Math.max(1, this.orbitSwordCount)) * Math.PI * 2;
        const sw = this.heroVisual.orbitSwords[s];
        sw.position.set(Math.cos(ang) * 2.8, 0, Math.sin(ang) * 2.8);
        sw.rotation.y = -ang + Math.PI / 2;
      }
    } else if (!this.paused && !this.ended) {
      if (this.hitStopTimer > 0) {
        this.hitStopTimer -= rawDt;
      } else {
        const dt = rawDt * (this.speed2x ? 1.65 : 1.0);
        this.elapsed += dt;
        this.updateSimulation(dt);
      }
    }

    const sampledP99 =
      this.frameMsRingFilled >= 10 && !this.onTitleScreen && !this.paused ? this.perfStats.p99FrameMs : 0;
    const budget = this.vfxBudget.sample(sampledP99, rawDt, this.qualityPreset);

    this.syncInstancedVisuals();
    this.updateCamera(rawDt);
    this.renderer.info.reset();
    if (this.qualityPreset === 'eco' || !budget.allowBloom || budget.forceEcoRenderer) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }
    this.renderHudOverlay();

    const frameWorkMs = performance.now() - frameStart;
    this.frameMsRing[this.frameMsRingIdx] = frameWorkMs;
    this.frameMsRingIdx = (this.frameMsRingIdx + 1) % 60;
    if (this.frameMsRingFilled < 60) this.frameMsRingFilled += 1;

    this.perfSampleTimer += rawDt;
    this.perfFrameCount += 1;
    this.perfFrameMsAccum += frameWorkMs;
    if (this.perfSampleTimer >= 0.5) {
      const fps = Math.round(this.perfFrameCount / Math.max(0.05, this.perfSampleTimer));
      const frameMs = Math.round((this.perfFrameMsAccum / Math.max(1, this.perfFrameCount)) * 10) / 10;
      const n = this.frameMsRingFilled;
      for (let i = 0; i < n; i++) this.frameMsSorted[i] = this.frameMsRing[i];
      this.frameMsSorted.subarray(0, n).sort();
      const p99FrameMs =
        n > 0 ? Math.round(this.frameMsSorted[Math.min(n - 1, Math.floor(n * 0.99))] * 10) / 10 : frameMs;
      const drawCalls = this.renderer.info.render.calls;
      const triangles = this.renderer.info.render.triangles;
      const activeFieldCells = this.elementalField.getActiveCellCount();
      this.perfStats = { fps, frameMs, p99FrameMs, drawCalls, triangles, activeFieldCells };
      (window as unknown as Record<string, unknown>).__XIANXIA_PERF__ = {
        ...this.perfStats,
        qualityPreset: this.qualityPreset,
        vfxBudgetTier: budget.tier,
        vfxBudgetLabel: budget.label,
        geometries: this.renderer.info.memory.geometries,
        textures: this.renderer.info.memory.textures,
      };
      this.perfSampleTimer = 0;
      this.perfFrameCount = 0;
      this.perfFrameMsAccum = 0;
    }

    this.hudSyncTimer += rawDt;
    if (this.hudSyncTimer >= 0.1) {
      this.hudSyncTimer = 0;
      this.pushHud();
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private updateSimulation(dt: number): void {
    // Rebuild zero-GC spatial hash grid (~0.04ms) & step 288-cell Seven-Element Spirit Field!
    this.rebuildMinionGrid();
    this.elementalField.step(dt);
    this.dantianCircuit.update(dt);
    this.fieldGroundMat.uniforms.uTime.value = this.elapsed;

    // 0. Feel Telemetry, Causal Combo Decay, Ultimate Timer, Perfect Dash Buff & Assist Cooldowns
    feelTelemetry.step(dt, this.wave, this.perfStats.fps);
    feelTelemetry.sampleGateHealth(this.gateHp / Math.max(1, this.gateMaxHp));
    if (this.thunderPylonHasteLeft > 0) {
      this.thunderPylonHasteLeft = Math.max(0, this.thunderPylonHasteLeft - dt);
    }
    if (this.ultimateActiveLeft > 0) {
      this.ultimateActiveLeft = Math.max(0, this.ultimateActiveLeft - dt);
      if (this.ultimateActiveLeft <= 0) {
        feelTelemetry.recordUltPayoff(this.ultKillsAccum);
        this.ultKillsAccum = 0;
        this.syncOrbitSwords();
      }
    }
    if (this.perfectDashBuffLeft > 0) {
      this.perfectDashBuffLeft = Math.max(0, this.perfectDashBuffLeft - dt);
    }
    if (this.omniscientElementLeft > 0) {
      this.omniscientElementLeft = Math.max(0, this.omniscientElementLeft - dt);
      if (this.omniscientElementLeft <= 0) {
        this.omniscientElement = null;
      }
    }
    if (this.lv4LightningVolleyCd > 0) this.lv4LightningVolleyCd = Math.max(0, this.lv4LightningVolleyCd - dt);
    if (this.bossGateShieldGrace > 0) this.bossGateShieldGrace = Math.max(0, this.bossGateShieldGrace - dt);
    if (this.towerAssistCooldown > 0) this.towerAssistCooldown = Math.max(0, this.towerAssistCooldown - dt);
    if (this.causalDecayTimer > 0) {
      this.causalDecayTimer -= dt;
      if (this.causalDecayTimer <= 0) {
        this.causalCombo = 0;
        this.causalTierReached = 0;
      }
    }
    for (let i = this.causalFeed.length - 1; i >= 0; i--) {
      this.causalFeed[i].timeLeft -= dt;
      if (this.causalFeed[i].timeLeft <= 0) {
        this.causalFeed.splice(i, 1);
      }
    }

    // 1. Diorama Ambience
    this.diorama.baguaDisc.rotation.z += dt * 0.55;
    this.diorama.floatingCrystals.forEach((c, idx) => {
      c.rotation.y += dt * 1.4;
      c.position.y = 1.8 + Math.sin(this.elapsed * 2.4 + idx) * 0.25;
    });
    if (this.gateFlash > 0) this.gateFlash = Math.max(0, this.gateFlash - dt * 3);
    const barMat = this.diorama.gateBarrier.material as THREE.MeshBasicMaterial;
    barMat.color.setHex(this.gateFlash > 0.1 ? 0xff4d4d : 0x38e8d8);
    barMat.opacity = 0.2 + this.gateFlash * 0.45 + Math.sin(this.elapsed * 3) * 0.04;

    // 2. Stage / Daily Dungeon Script, 6-Realm Terrain Mechanics, 8 Encounters & Mid-Run Fork
    if (this.runMode === 'mine') {
      this.dungeonTimerLeft = Math.max(0, this.dungeonTimerLeft - dt);
      if (this.dungeonTimerLeft <= 0) {
        this.completeDungeonVictory();
        return;
      }
      this.updateFieldEvents(dt);
      const activeCount = this.minions.reduce((acc, m) => acc + (m.alive ? 1 : 0), 0);
      this.spawnAccum += dt * (activeCount < 140 ? 38 : 12);
      while (this.spawnAccum >= 1) {
        this.spawnAccum -= 1;
        this.spawnMinion();
      }
    } else if (this.runMode === 'tower') {
      this.dungeonTimerLeft = Math.max(0, this.dungeonTimerLeft - dt);
      if (this.dungeonTimerLeft <= 0) {
        this.triggerDefeat();
        return;
      }
      this.waveTimer += dt;
      if (this.towerElitesToSpawn > 0 && this.waveTimer >= 5.0) {
        this.waveTimer = 0;
        this.towerElitesToSpawn -= 1;
        this.spawnMinion(ARENA_BOUNDS.spawnX - 1.5, (Math.random() - 0.5) * 14, true);
      }
      this.updateFieldEvents(dt);
      const activeCount = this.minions.reduce((acc, m) => acc + (m.alive ? 1 : 0), 0);
      this.spawnAccum += dt * (activeCount < 55 ? 14 : 3);
      while (this.spawnAccum >= 1) {
        this.spawnAccum -= 1;
        this.spawnMinion();
      }
      this.checkTowerFloorCompletion();
    } else if (this.runMode === 'boss_trial') {
      this.dungeonTimerLeft = Math.max(0, this.dungeonTimerLeft - dt);
      if (this.dungeonTimerLeft <= 0) {
        this.completeDungeonVictory();
        return;
      }
      // Keep immortal training Boss centered & cycling shields cleanly for 120s DPS race
      if (this.boss && this.boss.alive) {
        this.boss.x = Math.max(10.5, this.boss.x);
        if (this.boss.shield <= 0 && this.boss.stunTimer <= 0) {
          this.boss.shield = this.boss.maxShield;
          this.boss.visual.shieldMesh.visible = true;
          this.spawnShockwave(this.boss.x, this.boss.z, 6.2, 0xfde047);
        }
      }
      this.updateFieldEvents(dt);
      const activeCount = this.minions.reduce((acc, m) => acc + (m.alive ? 1 : 0), 0);
      this.spawnAccum += dt * (activeCount < 28 ? 6.5 : 1.5);
      while (this.spawnAccum >= 1) {
        this.spawnAccum -= 1;
        this.spawnMinion();
      }
    } else if (this.runMode === 'weekly_trial') {
      this.dungeonTimerLeft = Math.max(0, this.dungeonTimerLeft - dt);
      if (this.dungeonTimerLeft <= 0) {
        this.completeDungeonVictory();
        return;
      }
      this.waveTimer += dt;
      const rng = this.weeklyRng ?? Math.random;
      if (!this.weeklyBossSpawned && this.dungeonTimerLeft <= 65) {
        this.weeklyBossSpawned = true;
        const pick = BOSS_SEQUENCE[Math.floor(rng() * BOSS_SEQUENCE.length) % BOSS_SEQUENCE.length];
        this.spawnBoss(pick);
      }
      this.updateFieldEvents(dt);
      const activeCount = this.minions.reduce((acc, m) => acc + (m.alive ? 1 : 0), 0);
      this.spawnAccum += dt * (activeCount < 110 ? 24 : 5);
      while (this.spawnAccum >= 1) {
        this.spawnAccum -= 1;
        this.spawnMinion(ARENA_BOUNDS.spawnX + rng() * 4.5, (rng() - 0.5) * 22);
      }
    } else {
      const stageSpec = getStageSpec(this.currentStageId);
      const waveSpec = getStageWaveSpec(this.currentStageId, this.wave);
      this.waveTimer += dt;
      this.updateStageTerrainMechanic(dt, stageSpec.terrainMechanic);

      if (!waveSpec.bossId && this.waveTimer >= waveSpec.durationSec) {
        const finishingWave = this.wave;
        this.wave += 1;
        this.waveTimer = 0;
        this.waveEliteSpawned = 0;
        this.waveQiNodeSpawned = 0;
        analytics.track('wave_reach', {
          stage_id: this.currentStageId,
          wave: this.wave,
          duration_sec: Number(Math.max(1, this.elapsed - this.runStartElapsed).toFixed(1)),
          avg_fps: this.perfStats.fps,
        });
        this.addPop(this.heroX, 3.6, this.heroZ, `⚔️ 第 ${this.wave} 波妖潮来袭!`, '#fde047', 1.24, 'synergy');

        // DOC-06 §4.3: Wave 2 -> Wave 3 Mid-Run Stage Fork (once per run!)
        if (finishingWave === 2 && !this.stageForkOffered && this.events.onStageForkChoices) {
          this.stageForkOffered = true;
          this.paused = true;
          this.events.onStageForkChoices(rollStageForkChoices(stageSpec.index));
          return;
        }
      }
      if (waveSpec.bossId && this.bossSpawnedForWave < this.wave && this.waveTimer >= 2.2) {
        this.bossSpawnedForWave = this.wave;
        this.spawnBoss(waveSpec.bossId);
      }

      // Spawn 👑 Elite Demon Generals (Wave 2 @ 12s; Wave 4 @ 10s & 32s; Endless @ 14s) -> drop 🎁 Treasure Chests!
      const eliteQuota = this.wave === 2 ? 1 : this.wave === 4 ? 2 : this.wave >= 6 ? 1 : 0;
      const nextEliteTime = this.waveEliteSpawned === 0 ? 10.5 : 31.0;
      if (this.waveEliteSpawned < eliteQuota && this.waveTimer >= nextEliteTime) {
        this.waveEliteSpawned += 1;
        const ez = (Math.random() - 0.5) * 14;
        this.spawnMinion(ARENA_BOUNDS.spawnX - 1.5, ez, true);
        this.addPop(21, 3.8, ez, '👑 精英妖将现身！击杀掉仙宝灵匣!', '#fde047', 1.24, 'boss_counter');
      }

      // Spawn 8 Dynamic Battlefield Encounters (Wave 1 @ 24s; Wave 2 @ 18s; Wave 4 @ 16s; Endless @ 20s)
      const encQuota = this.wave === 1 || this.wave === 2 || this.wave === 4 || this.wave >= 6 ? 1 : 0;
      const encAt = this.wave === 1 ? 24.0 : this.wave === 4 ? 16.0 : 18.0;
      if (this.waveQiNodeSpawned < encQuota && this.waveTimer >= encAt) {
        this.waveQiNodeSpawned += 1;
        const nextKind: DynamicEncounterId =
          this.wave === 1
            ? 'qi_node'
            : this.runEncounterQueue.shift() ?? rollRunEncounterSequence(1, stageSpec.index, this.wave)[0];
        this.spawnEncounter(nextKind, -2 + Math.random() * 12, (Math.random() - 0.5) * 12);
      }

      this.updateFieldEvents(dt);

      const targetDens = Math.round(waveSpec.targetDensity * this.forkDensityMult);
      const activeCount = this.minions.reduce((acc, m) => acc + (m.alive ? 1 : 0), 0);
      const effectiveRate =
        activeCount < targetDens * 0.55
          ? waveSpec.spawnRate * this.forkDensityMult * 1.35
          : activeCount < targetDens
            ? waveSpec.spawnRate * this.forkDensityMult
            : 1.5;
      this.spawnAccum += dt * effectiveRate;
      while (this.spawnAccum >= 1) {
        this.spawnAccum -= 1;
        this.spawnMinion();
      }

      this.burstTimer -= dt;
      if (this.burstTimer <= 0) {
        this.burstTimer = waveSpec.burstInterval ?? 9;
        const surgeZ = (Math.random() - 0.5) * 14;
        const count = Math.round((waveSpec.burstSize ?? 36) * this.forkDensityMult);
        for (let i = 0; i < count; i++) {
          this.spawnMinion(
            ARENA_BOUNDS.spawnX + Math.random() * 6,
            Math.max(-11.8, Math.min(11.8, surgeZ + (Math.random() - 0.5) * 9))
          );
        }
        this.addPop(22, 3.5, surgeZ, '👹 妖潮冲锋!', '#fb7185', 1.15);
      }
    }

    // 3. Movable Hero Control + 0-GC AutoPilot Solver (yields immediately to manual keyboard/joystick input!)
    let inX = this.joystick.dx;
    let inZ = this.joystick.dz;
    if (this.keys.has('a') || this.keys.has('arrowleft')) inX -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) inX += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) inZ -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) inZ += 1;
    if (this.autoPilotEnabled) {
      const autoRes = autoPilot.solve(
        {
          heroX: this.heroX,
          heroZ: this.heroZ,
          manualDx: inX,
          manualDz: inZ,
          dt,
          dashCooldown: this.dashCooldown,
          bounds: ARENA_BOUNDS,
          telegraphs: this.telegraphs,
          fieldEvents: this.fieldEvents,
          enemies: this.minions,
          boss: this.boss,
        },
        this.autoMoveScratch
      );
      if (autoRes.active) {
        inX = autoRes.dx;
        inZ = autoRes.dz;
        if (autoRes.shouldDash && this.dashCooldown <= 0 && this.dashTimer <= 0) {
          this.heroFacingX = Math.abs(inX) > 0.15 ? Math.sign(inX) : this.heroFacingX;
          this.triggerDash();
        }
      }
    }
    const inLen = Math.hypot(inX, inZ);
    if (inLen > 1) {
      inX /= inLen;
      inZ /= inLen;
    }

    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.heroInvuln > 0) this.heroInvuln = Math.max(0, this.heroInvuln - dt);

    const moveSpeed = 14.5 * this.appliedMetaBonuses.moveSpeedMult;
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.heroVx = this.dashDirX * 36;
      this.heroVz = this.dashDirZ * 36;
      this.dashGhostAccum += dt;
      if (this.dashGhostAccum >= 0.032) {
        this.dashGhostAccum = 0;
        this.spawnDashGhost();
      }
      // Mid-dash pass-through Boss red telegraph also triggers Perfect Dash Counter!
      if (!this.perfectDashTriggeredThisDash) {
        for (const tg of this.telegraphs) {
          if (Math.hypot(tg.x - this.heroX, tg.z - this.heroZ) <= tg.radius + 2.0) {
            this.activatePerfectDashCounter();
            break;
          }
        }
      }
      if (this.dashTimer <= 0) {
        this.triggerDashCompletionEffects();
      }
    } else {
      const accel = 1 - Math.exp(-16 * dt);
      this.heroVx += (inX * moveSpeed - this.heroVx) * accel;
      this.heroVz += (inZ * moveSpeed - this.heroVz) * accel;
    }

    this.heroX = Math.max(ARENA_BOUNDS.minX, Math.min(ARENA_BOUNDS.maxX, this.heroX + this.heroVx * dt));
    this.heroZ = Math.max(ARENA_BOUNDS.minZ, Math.min(ARENA_BOUNDS.maxZ, this.heroZ + this.heroVz * dt));
    if (Math.abs(this.heroVx) > 0.3) this.heroFacingX = Math.sign(this.heroVx);

    // Check if Hero is standing inside a Bagua Sword Domain!
    this.inDomainBuff = this.areaEffects.some(
      (ae) => ae.kind === 'sword_domain' && Math.hypot(ae.x - this.heroX, ae.z - this.heroZ) <= ae.radius
    );
    const auraMat = this.heroVisual.auraRing.material as THREE.MeshBasicMaterial;
    auraMat.color.setHex(this.ultimateActiveLeft > 0 || this.inDomainBuff ? 0xfde047 : 0x5ce1e6);

    if (this.inDomainBuff) {
      this.heroDomainSparkTimer -= dt;
      if (this.heroDomainSparkTimer <= 0) {
        this.heroDomainSparkTimer = 0.065;
        this.glowBursts.emitRisingQi(this.heroX, this.heroZ, 1.35, 0xfde047, 3);
      }
    }

    this.heroVisual.root.position.set(this.heroX, 0, this.heroZ);
    this.heroVisual.bodyGroup.position.y = Math.sin(this.elapsed * 5.2) * 0.14;
    this.heroVisual.bodyGroup.rotation.z = -this.heroVx * 0.022;
    this.heroVisual.bodyGroup.rotation.x = this.heroVz * 0.02;
    this.heroVisual.auraRing.rotation.z += dt * (this.inDomainBuff ? 5.0 : 2.2);

    // 4. Orbital Bodyguard Swords + SYNERGY #2 (护体炎剑: ignite orbiting swords near Fire Vortex or Mastery!)
    const wasOrbitFire = this.orbitFireMastery || this.orbitFireTimer > 0;
    if (this.orbitFireTimer > 0) {
      this.orbitFireTimer = Math.max(0, this.orbitFireTimer - dt);
    }
    for (const ae of this.areaEffects) {
      if (
        ae.kind === 'vortex' &&
        ae.element === 'fire' &&
        Math.hypot(ae.x - this.heroX, ae.z - this.heroZ) <= ae.radius + 2.2
      ) {
        if (!wasOrbitFire) {
          sfx.playFireIgnite();
          this.glowBursts.emitBurst(this.heroX, 1.2, this.heroZ, 0xff5a26, 14, {
            speedMin: 4,
            speedMax: 11,
            sizeMin: 0.7,
            sizeMax: 1.35,
          });
          this.recordCausalTrigger('orbit_fire', '护体炎剑', '🔥🌀', '#f97316', this.heroX, this.heroZ, true);
        }
        this.orbitFireTimer = Math.max(this.orbitFireTimer, 6.0);
        break;
      }
    }
    const orbitFireActive = this.orbitFireMastery || this.orbitFireTimer > 0;
    this.syncOrbitSwordFireTint(orbitFireActive);
    if (orbitFireActive && Math.random() < dt * 4.5) {
      this.elementalField.paintCircle('fire', this.heroX, this.heroZ, 2.8, 0.72);
    }

    const swordSlot = this.spellSlots.find((s) => s.slotKey === 'sword');
    const swordLv = swordSlot?.level ?? 1;
    this.orbitAngle += dt * (3.8 + swordLv * 0.25) * (this.inDomainBuff ? 1.35 : 1) * (orbitFireActive ? 1.15 : 1);
    const orbitRadius = 3.15 + swordLv * 0.12;
    for (const [k, v] of this.orbitHitCooldown.entries()) {
      if (v - dt <= 0) this.orbitHitCooldown.delete(k);
      else this.orbitHitCooldown.set(k, v - dt);
    }

    const orbitElem: ElementType = orbitFireActive ? 'fire' : 'metal';
    const orbitDmgMult = (orbitFireActive ? 1.35 : 1.0) * this.getEffectiveDamageMult();
    const activeOrbitCount = this.ultimateActiveLeft > 0 ? 12 : this.orbitSwordCount;
    this.syncOrbitSwords();
    for (let s = 0; s < activeOrbitCount; s++) {
      const ang = this.orbitAngle + (s / activeOrbitCount) * Math.PI * 2;
      const sw = this.heroVisual.orbitSwords[s];
      const lx = Math.cos(ang) * orbitRadius;
      const lz = Math.sin(ang) * orbitRadius;
      sw.position.set(lx, 0, lz);
      sw.rotation.y = -ang + Math.PI / 2;

      const wx = this.heroX + lx * 0.8;
      const wz = this.heroZ + lz * 0.8;
      if (orbitFireActive && Math.random() < 0.08) {
        this.glowBursts.emitTrail(wx, 1.0, wz, 0xff5a26, 0.8);
      }
      this.minionGrid.queryRadius(wx, wz, 1.35, (i) => {
        if (this.orbitHitCooldown.has(i)) return;
        const m = this.minions[i];
        if (!m.alive || m.dying) return;
        if (Math.hypot(m.x - wx, m.z - wz) < 1.25) {
          this.orbitHitCooldown.set(i, 0.2);
          if (Math.random() < 0.22) {
            this.slashArcs.spawnSlash(wx, 1.05, wz, -ang, 2.2, orbitFireActive ? 0xff5a26 : 0xffe066, 0.18);
          }
          this.damageMinion(
            i,
            Math.round((26 + swordLv * 10) * orbitDmgMult),
            orbitElem,
            orbitFireActive ? 8.5 : 6.2,
            orbitFireActive ? 3.2 : 2.4,
            swordSlot?.spec.triggers ?? []
          );
        }
      });
      if (this.boss && this.boss.alive && !this.orbitHitCooldown.has(-99)) {
        if (Math.hypot(this.boss.x - wx, this.boss.z - wz) < 3.1) {
          this.orbitHitCooldown.set(-99, 0.24);
          this.damageBoss(Math.round((24 + swordLv * 9) * orbitDmgMult), orbitElem);
        }
      }
    }

    // 4b. Guardian Spirit Beast Companion 3D Follow & Active Skill Cooldown!
    this.updateSpiritBeast(dt);

    // 5. Auto-Cast All Unlocked Equipped Spells (Domain +45%, Perfect Dash +35%, Thunder Pylon +35%, Ultimate ×2.0!)
    const cdTickRate =
      (this.inDomainBuff ? 1.45 : 1.0) *
      (this.perfectDashBuffLeft > 0 ? 1.35 : 1.0) *
      (this.thunderPylonHasteLeft > 0 ? 1.35 : 1.0) *
      (this.ultimateActiveLeft > 0 ? 2.0 : 1.0);
    for (const slot of this.spellSlots) {
      if (!slot.unlocked) continue;
      slot.cooldownLeft -= dt * cdTickRate;
      if (slot.cooldownLeft <= 0) {
        this.castSlot(slot);
      }
    }

    // 6. Deployed 3D Spirit Towers + Multi-Tower Laser Grid!
    let towersChanged = false;
    for (let t = this.towers.length - 1; t >= 0; t--) {
      const tw = this.towers[t];
      const spec = TOWER_CATALOG[tw.kind];
      tw.lifeLeft -= dt;
      tw.visual.topCrystal.rotation.y += dt * 3.2;
      tw.visual.topCrystal.position.y = 2.65 + Math.sin(this.elapsed * 4 + t) * 0.22;
      tw.visual.rangeRing.rotation.z += dt * 0.6;

      // Lv.4 Ice Imprint 「寒脉聚塔」(+30%) vs nearby 肥遗寒蛇 frost mist chill (-15% within 3.5u)!
      const iceTowerHaste =
        this.getSlotLevel('ice') >= 4 && this.elementalField.isOnIce(tw.x, tw.z) ? 1.3 : 1.0;
      let frostMistChilled = false;
      this.minionGrid.queryRadius(tw.x, tw.z, 3.5, (mIdx) => {
        if (frostMistChilled) return;
        const fm = this.minions[mIdx];
        if (fm.alive && !fm.dying && fm.behaviorTag === 'frost_mist') {
          const fdx = fm.x - tw.x;
          const fdz = fm.z - tw.z;
          if (fdx * fdx + fdz * fdz <= 3.5 * 3.5) {
            frostMistChilled = true;
          }
        }
      });
      const towerSpeedMult = iceTowerHaste * (frostMistChilled ? 0.85 : 1.0);
      tw.fireTimer -= dt * towerSpeedMult;
      if (tw.fireTimer <= 0) {
        tw.fireTimer = spec.fireInterval;
        const dmg = Math.round(
          (spec.baseDamage + this.level * 6) * this.globalDamageMult * this.appliedMetaBonuses.towerDamageMult
        );
        if (tw.kind === 'thunder_pagoda') {
          this.execLightningChain({
            originX: tw.x,
            originZ: tw.z,
            maxTargets: 10,
            damage: dmg,
            element: 'thunder',
            colorHex: spec.colorHex,
            range: spec.range,
          });
        } else if (tw.kind === 'frost_altar') {
          this.elementalField.paintCircle('water', tw.x, tw.z, spec.range * 0.65, 1.0);
          this.spawnShockwave(tw.x, tw.z, spec.range * 0.72, spec.colorHex);
          sfx.playIceShatter(false);
          const frostR = spec.range * 0.72;
          this.minionGrid.queryRadius(tw.x, tw.z, frostR, (i) => {
            const m = this.minions[i];
            if (m.alive && !m.dying && Math.hypot(m.x - tw.x, m.z - tw.z) <= frostR) {
              this.damageMinion(i, dmg, 'water', 2.5, 1.4, []);
            }
          });
          if (this.boss && this.boss.alive && Math.hypot(this.boss.x - tw.x, this.boss.z - tw.z) <= spec.range) {
            this.damageBoss(dmg * 1.5, 'water');
          }
        } else if (tw.kind === 'prism_mirror') {
          const target = this.findNearestEnemy(tw.x, tw.z, spec.range);
          const baseAng = target ? Math.atan2(target.z - tw.z, target.x - tw.x) : 0;
          const prismEls: readonly [ElementType, number, number][] = [
            ['water', 0x38bdf8, -0.26],
            ['fire', 0xf97316, 0],
            ['thunder', 0xc084fc, 0.26],
          ];
          this.spawnShockwave(tw.x, tw.z, 3.6, 0x38e8d8);
          for (const [pEl, pHex, off] of prismEls) {
            const ang = baseAng + off;
            this.spawnProjectile({
              x: tw.x + Math.cos(ang) * 0.8,
              z: tw.z + Math.sin(ang) * 0.8,
              vx: Math.cos(ang) * 34,
              vz: Math.sin(ang) * 34,
              damage: Math.round(dmg * 0.88),
              element: pEl,
              pierce: 4,
              scale: 1.04,
              colorHex: pHex,
              trajectory: 'homing',
              isChild: true,
            });
          }
        } else {
          const target = this.findNearestEnemy(tw.x, tw.z, spec.range);
          const baseAng = target ? Math.atan2(target.z - tw.z, target.x - tw.x) : 0;
          for (let k = -2; k <= 2; k++) {
            const ang = baseAng + k * 0.14;
            this.spawnProjectile({
              x: tw.x + 0.6,
              z: tw.z,
              vx: Math.cos(ang) * 32,
              vz: Math.sin(ang) * 32,
              damage: dmg,
              element: 'metal',
              pierce: 4,
              scale: 1.05,
              colorHex: spec.colorHex,
              trajectory: 'homing',
            });
          }
        }
      }

      if (tw.lifeLeft <= 0) {
        this.scene.remove(tw.visual.root);
        this.towers.splice(t, 1);
        towersChanged = true;
      }
    }
    if (towersChanged) this.rebuildTowerLinks();

    // Update Multi-Tower Laser Barrier Grid Cutting (marks enemies Conductive for 阵塔协击!)
    for (const lnk of this.towerLinks) {
      const a = this.towers[lnk.aIdx];
      const b = this.towers[lnk.bIdx];
      if (!a || !b) continue;
      updateTowerLaserFence(lnk.visual, this.elapsed);
      lnk.tickTimer -= dt;
      if (lnk.tickTimer <= 0) {
        lnk.tickTimer = 0.22;
        const laserDmg = Math.round(
          (34 + this.level * 7) *
            this.globalDamageMult *
            this.getCausalDamageMult() *
            this.appliedMetaBonuses.towerDamageMult
        );
        let zappedSpark = 0;
        const lMinX = Math.min(a.x, b.x) - 1.3;
        const lMaxX = Math.max(a.x, b.x) + 1.3;
        const lMinZ = Math.min(a.z, b.z) - 1.3;
        const lMaxZ = Math.max(a.z, b.z) + 1.3;
        this.minionGrid.queryRect(lMinX, lMaxX, lMinZ, lMaxZ, (i) => {
          const m = this.minions[i];
          if (m.alive && !m.dying && distPointToSegment(m.x, m.z, a.x, a.z, b.x, b.z) <= 1.15) {
            m.conductiveTimer = Math.max(m.conductiveTimer, 4.8);
            if (this.activeFusions.has('fusion_tower_sword')) {
              m.fragileTimer = Math.max(m.fragileTimer, 4.0);
            }
            this.elementalField.paintCircle('thunder', m.x, m.z, 1.9, 0.8);
            if (zappedSpark < 4) {
              this.glowBursts.emitBurst(m.x, 1.15, m.z, 0xe879f9, 4, {
                speedMin: 3,
                speedMax: 9,
                sizeMin: 0.65,
                sizeMax: 1.2,
              });
              zappedSpark++;
            }
            this.damageMinion(i, laserDmg, 'thunder', 4.5, 2.0, [], true, 0, false);
          }
        });
        if (this.boss && this.boss.alive && distPointToSegment(this.boss.x, this.boss.z, a.x, a.z, b.x, b.z) <= 2.4) {
          this.damageBoss(laserDmg * 1.2, 'thunder');
        }
      }
    }

    // Update SYNERGY #6: 三塔诛仙大阵 (Tri-Tower Immortal-Slaying Array)
    for (const arr of this.triTowerArrays) {
      updateTriTowerArrayMesh(arr.visual, this.elapsed, dt);
      arr.sparkTimer -= dt;
      if (arr.sparkTimer <= 0) {
        arr.sparkTimer = 0.11;
        this.glowBursts.emitRisingQi(arr.visual.centerX, arr.visual.centerZ, arr.visual.radius * 0.72, 0xe879f9, 3);
        this.glowBursts.emitRisingQi(arr.visual.centerX, arr.visual.centerZ, arr.visual.radius * 0.45, 0xfde047, 2);
      }
      arr.tickTimer -= dt;
      if (arr.tickTimer <= 0) {
        arr.tickTimer = 0.28;
        this.elementalField.paintCircle('fire', arr.visual.centerX, arr.visual.centerZ, arr.visual.radius * 0.68, 0.72);
        const arrayMult = this.triTowerMastery ? 1.65 : 1.0;
        const arrayDmg = Math.round(
          (36 + this.level * 9) *
            arrayMult *
            this.globalDamageMult *
            this.getCausalDamageMult() *
            this.appliedMetaBonuses.towerDamageMult
        );
        this.minionGrid.queryRadius(arr.visual.centerX, arr.visual.centerZ, arr.visual.radius, (i) => {
          const m = this.minions[i];
          if (m.alive && !m.dying && Math.hypot(m.x - arr.visual.centerX, m.z - arr.visual.centerZ) <= arr.visual.radius) {
            m.conductiveTimer = Math.max(m.conductiveTimer, 4.5);
            this.damageMinion(i, arrayDmg, 'fire', 2.4, 1.4, [], true, 0, false);
          }
        });
        if (
          this.boss &&
          this.boss.alive &&
          Math.hypot(this.boss.x - arr.visual.centerX, this.boss.z - arr.visual.centerZ) <= arr.visual.radius + 3.4
        ) {
          // Shreds Boss shields inside the Immortal-Slaying Triangle (capped cleanly per tick)
          if (this.boss.shield > 0) {
            const triShred = Math.min(Math.round(arrayDmg * 1.4), Math.round(this.boss.maxShield * 0.06));
            this.boss.shield = Math.max(0, this.boss.shield - triShred);
          }
          this.damageBoss(arrayDmg * 1.4, this.boss.weakness);
        }
      }
    }

    // 7. Update Projectiles (Seek-Chain 3-Stage Kinematics, Homing, Boomerang, Deterministic Field Enchant!)
    const budgetPScale = this.vfxBudget.getState().particleScale;
    const swordSlotLv = this.getSlotLevel('sword');
    const swordIsMyriadLv5 =
      swordSlotLv >= 5 && this.spellSlots.some((s) => s.slotKey === 'sword' && s.branch === 'sword_myriad');
    const hasMyriadThunderFusion = this.activeFusions.has('fusion_myriad_thunder');
    const icdSwordSlot = slotKeyToIcdIndex('sword');
    const icdChildSlot = slotKeyToIcdIndex('custom');

    for (let pIdx = 0; pIdx < MAX_PROJECTILES; pIdx++) {
      const p = this.projectiles[pIdx];
      if (!p.alive) continue;
      p.age += dt;
      p.life -= dt;

      // Stage 1: 「万剑归宗」 Hover Suspension behind Hero on upright lotus arc (0 collision until launch!)
      if (p.trajectory === 'seek_chain' && p.hoverTimer > 0) {
        p.hoverTimer -= dt;
        p.x = this.heroX - Math.cos(p.hoverAngle) * p.hoverRadius;
        p.z = this.heroZ + Math.sin(p.hoverAngle) * p.hoverRadius;
        p.y = p.hoverHeight + Math.sin(this.elapsed * 18 + pIdx) * 0.08;

        // Point suspended sword tip toward locked target (Boss or minion) while hovering!
        let aimX = p.x + 8;
        let aimZ = p.z;
        if (p.targetIdx === BOSS_TARGET_IDX && this.boss && this.boss.alive) {
          aimX = this.boss.x;
          aimZ = this.boss.z;
        } else if (p.targetIdx >= 0 && p.targetIdx < MAX_MINIONS) {
          const tm = this.minions[p.targetIdx];
          if (tm.alive && !tm.dying) {
            aimX = tm.x;
            aimZ = tm.z;
          }
        }
        const aimAng = Math.atan2(aimZ - p.z, aimX - p.x);
        if (p.hoverTimer <= 0) {
          // Smooth outward Bezier launch burst!
          const curveAng = aimAng + p.hoverAngle * 0.16;
          p.speed = Math.max(p.speed, MYRIAD_SWORD_CONFIG.baseSpeed);
          p.vx = Math.cos(curveAng) * p.speed;
          p.vz = Math.sin(curveAng) * p.speed;
        } else {
          p.vx = Math.cos(aimAng) * p.speed;
          p.vz = Math.sin(aimAng) * p.speed;
          if (p.ribbonId >= 0) {
            this.swordRibbons.updateRibbonHead(p.ribbonId, p.x, p.y, p.z, dt);
          }
          continue;
        }
      }

      // Trajectory Stage 2 & 3: Seek-Chain Tracking, Boomerang Return, or Standard Homing!
      if (p.trajectory === 'seek_chain') {
        p.y += (1.05 - p.y) * Math.min(1, dt * 8);
        if (p.bossOrbitTimer > 0) {
          p.bossOrbitTimer -= dt;
          if (p.bossOrbitTimer <= 0) {
            projectileRemoveHit(p, BOSS_TARGET_IDX);
            p.targetIdx = BOSS_TARGET_IDX;
          }
        } else {
          let tx = 0;
          let tz = 0;
          let hasTarget = false;
          if (p.targetIdx === BOSS_TARGET_IDX && this.boss && this.boss.alive && !projectileHasHit(p, BOSS_TARGET_IDX)) {
            tx = this.boss.x;
            tz = this.boss.z;
            hasTarget = true;
          } else if (p.targetIdx >= 0 && p.targetIdx < MAX_MINIONS) {
            const tm = this.minions[p.targetIdx];
            if (tm.alive && !tm.dying && !projectileHasHit(p, p.targetIdx)) {
              tx = tm.x;
              tz = tm.z;
              hasTarget = true;
            }
          }
          if (!hasTarget) {
            const nextIdx = this.findNextReseekTarget(p, p.x, p.z);
            p.targetIdx = nextIdx;
            if (nextIdx === BOSS_TARGET_IDX && this.boss && this.boss.alive) {
              tx = this.boss.x;
              tz = this.boss.z;
              hasTarget = true;
            } else if (nextIdx >= 0 && nextIdx < MAX_MINIONS) {
              tx = this.minions[nextIdx].x;
              tz = this.minions[nextIdx].z;
              hasTarget = true;
            }
          }
          if (hasTarget) {
            const desiredAng = Math.atan2(tz - p.z, tx - p.x);
            const currAng = Math.atan2(p.vz, p.vx);
            let diff = desiredAng - currAng;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const maxTurn = dt * MYRIAD_SWORD_CONFIG.turnRateRadPerSec;
            const nextAng = currAng + Math.max(-maxTurn, Math.min(maxTurn, diff));
            p.vx = Math.cos(nextAng) * p.speed;
            p.vz = Math.sin(nextAng) * p.speed;
          }
        }
      } else if (p.trajectory === 'boomerang') {
        if (!p.returning && p.age >= 0.55) {
          p.returning = true;
          p.hitIdCount = 0; // Double-mow everything on the way back!
          p.pierceLeft = Math.max(4, p.pierceLeft + 3);
        }
        if (p.returning) {
          const dx = this.heroX - p.x;
          const dz = this.heroZ - p.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 1.3) {
            p.alive = false;
            this.swordRibbons.detachRibbon(p.ribbonId);
            p.ribbonId = -1;
            continue;
          }
          p.vx += ((dx / dist) * p.speed * 1.25 - p.vx) * Math.min(1, dt * 8);
          p.vz += ((dz / dist) * p.speed * 1.25 - p.vz) * Math.min(1, dt * 8);
        }
      } else if (p.trajectory === 'homing' && p.age > 0.08) {
        const nearest = this.findNearestEnemy(p.x, p.z, 13);
        if (nearest) {
          const desiredAng = Math.atan2(nearest.z - p.z, nearest.x - p.x);
          const currAng = Math.atan2(p.vz, p.vx);
          let diff = desiredAng - currAng;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const nextAng = currAng + Math.max(-dt * 6.5, Math.min(dt * 6.5, diff));
          p.vx = Math.cos(nextAng) * p.speed;
          p.vz = Math.sin(nextAng) * p.speed;
        }
      }

      p.x += p.vx * dt;
      p.z += p.vz * dt;

      // Space-Geometry #1: 「🪞 太极分光镜」 Prism Mirror Refraction (splits passing sword into 3 chromatic beams!)
      if (!p.prismSplitDone && !p.isChild && this.towers.length > 0) {
        for (let t = 0; t < this.towers.length; t++) {
          const tw = this.towers[t];
          if (tw.kind !== 'prism_mirror') continue;
          const tdx = p.x - tw.x;
          const tdz = p.z - tw.z;
          if (tdx * tdx + tdz * tdz <= 2.15 * 2.15) {
            p.prismSplitDone = true;
            const curAng = Math.atan2(p.vz, p.vx);
            const splitSpecs: readonly [ElementType, number, number][] = [
              ['water', 0x38bdf8, -0.34],
              ['fire', 0xf97316, 0],
              ['thunder', 0xc084fc, 0.34],
            ];
            this.spawnShockwave(tw.x, tw.z, 3.0, 0x38e8d8);
            for (const [sEl, sHex, off] of splitSpecs) {
              const ang = curAng + off;
              this.beamPool.spawnTether(
                tw.x,
                1.4,
                tw.z,
                tw.x + Math.cos(ang) * 4.5,
                1.1,
                tw.z + Math.sin(ang) * 4.5,
                sHex,
                0.5,
                0.24,
                0.22
              );
              this.spawnProjectile({
                x: tw.x + Math.cos(ang) * 0.9,
                z: tw.z + Math.sin(ang) * 0.9,
                vx: Math.cos(ang) * Math.max(30, p.speed),
                vz: Math.sin(ang) * Math.max(30, p.speed),
                damage: Math.round(p.damage * 0.65),
                element: sEl,
                pierce: Math.max(2, p.pierceLeft),
                scale: Math.max(0.85, p.scale * 0.92),
                colorHex: sHex,
                trajectory: 'homing',
                isChild: true,
              });
            }
            break;
          }
        }
      }

      // Space-Geometry #2: 「🌀 乾坤折跃门」 Spatial Warp Amplification (+45% dmg, +2 pierce, double enchant!)
      if (this.portalsUnlocked && !p.portalWarped && !p.isChild) {
        const pdx = p.x - this.portalEntryX;
        const pdz = p.z - this.portalEntryZ;
        if (pdx * pdx + pdz * pdz <= 2.35 * 2.35) {
          p.portalWarped = true;
          this.swordRibbons.detachRibbon(p.ribbonId);
          p.x = this.portalExitX;
          p.z = this.portalExitZ;
          p.damage = Math.round(p.damage * 1.45);
          p.pierceLeft += 2;
          p.scale *= 1.18;
          p.fireInfused = true;
          p.frostInfused = true;
          p.color.setHex(0xfde047);
          const nearT = this.findNearestEnemy(p.x, p.z, 26);
          if (nearT) {
            const wAng = Math.atan2(nearT.z - p.z, nearT.x - p.x);
            p.vx = Math.cos(wAng) * Math.max(32, p.speed);
            p.vz = Math.sin(wAng) * Math.max(32, p.speed);
          }
          p.ribbonId = this.swordRibbons.startRibbon(p.x, p.y, p.z, 0xfde047, 0.34 * p.scale);
          this.portalVisual.pulseWarp();
          this.spawnShockwave(this.portalExitX, this.portalExitZ, 3.4, 0xfde047);
        }
      }

      // Deterministic Elemental Priority Enchant (Fire > Ice > Thunder > Poison; Fire+Ice -> Vaporize Pair!)
      const fs = this.elementalField.sampleAt(p.x, p.z);
      const enchantDecision = resolveEnchantPriority(fs, 0.14);
      let newlyInfusedMyriad = false;
      if (enchantDecision === 'vaporize_pair' && !p.steamBurstDone) {
        p.steamBurstDone = true;
        if (!p.fireInfused) {
          p.fireInfused = true;
          p.element = 'fire';
          p.damage = Math.round(p.damage * 1.75);
          p.scale *= 1.32;
          p.color.setHex(0xff5a26);
          newlyInfusedMyriad = true;
        }
        this.glowBursts.emitFrostMist(p.x, 1.1, p.z, 0xe0f2fe, Math.max(2, Math.round(5 * budgetPScale)));
        this.flipbookExplosions.spawnExplosion(p.x, 1.15, p.z, 3.2, 0xff7833, 0.32);
        this.recordCausalTrigger('sword_fire', '剑过水火 · 极温附魔', '🔥❄️⚔️', '#fb923c', p.x, p.z, true);
      } else if (enchantDecision === 'fire' && !p.fireInfused && p.element !== 'fire') {
        p.fireInfused = true;
        p.element = 'fire';
        p.damage = Math.round(p.damage * 1.6);
        p.scale *= 1.35;
        p.color.setHex(0xff5a26);
        newlyInfusedMyriad = true;
        sfx.playFireIgnite();
        this.flipbookExplosions.spawnExplosion(p.x, 1.1, p.z, 2.8, 0xff7833, 0.3);
        this.glowBursts.emitBurst(p.x, 1.0, p.z, 0xff7833, Math.max(2, Math.round(6 * budgetPScale)), {
          speedMin: 3,
          speedMax: 9,
          sizeMin: 0.7,
          sizeMax: 1.3,
        });
        this.recordCausalTrigger('sword_fire', '剑过火海', '🔥⚔️', '#fb923c', p.x, p.z, true);
      } else if (enchantDecision === 'water' && !p.frostInfused && !p.fireInfused && p.element !== 'water') {
        p.frostInfused = true;
        p.element = 'water';
        p.pierceLeft += 1;
        const frostSwordMult = this.getSlotLevel('ice') >= 4 ? 1.65 : 1.45;
        p.damage = Math.round(p.damage * frostSwordMult);
        p.scale *= 1.18;
        p.color.setHex(0x67e8f9);
        newlyInfusedMyriad = true;
        sfx.playIceShatter(false);
        this.glowBursts.emitBurst(p.x, 1.0, p.z, 0x7ef9ff, Math.max(2, Math.round(6 * budgetPScale)), {
          speedMin: 3,
          speedMax: 8,
          sizeMin: 0.65,
          sizeMax: 1.15,
        });
        this.recordCausalTrigger('sword_frost', '玄冰剑气', '❄️⚔️', '#67e8f9', p.x, p.z, true);
      } else if (enchantDecision === 'thunder' && !p.fireInfused && !p.frostInfused && p.element === 'metal') {
        p.element = 'thunder';
        p.damage = Math.round(p.damage * 1.25);
        p.color.setHex(0xc084fc);
      } else if (enchantDecision === 'wood' && !p.fireInfused && !p.frostInfused && p.element === 'metal') {
        p.element = 'wood';
        p.damage = Math.round(p.damage * 1.2);
        p.color.setHex(0x4ade80);
      }

      // Lv.5 「万剑归宗 · 诛仙剑海」: elemental-enchanted seek_chain swords split 1 tracking shadow clone!
      if (newlyInfusedMyriad && swordIsMyriadLv5 && p.trajectory === 'seek_chain' && !p.isChild) {
        const cloneAng = Math.atan2(p.vz, p.vx) + (pIdx % 2 === 0 ? 0.38 : -0.38);
        this.spawnProjectile({
          x: p.x,
          z: p.z,
          vx: Math.cos(cloneAng) * p.speed,
          vz: Math.sin(cloneAng) * p.speed,
          damage: Math.round(p.damage * 0.45),
          element: p.element,
          pierce: 3,
          scale: Math.max(0.75, p.scale * 0.78),
          colorHex: p.color.getHex(),
          trajectory: 'seek_chain',
          triggers: [],
          isChild: true,
          targetIdx: this.findNextReseekTarget(p, p.x, p.z),
          icdGroup: 'standard_3hit',
          gaugeUnits: WEAK_GAUGE_UNITS,
        });
      }

      if (p.ribbonId >= 0) {
        const ribbonTint = p.frostInfused ? 0x7ef9ff : p.fireInfused ? 0xff5a26 : undefined;
        const ribbonW = p.fireInfused || p.frostInfused ? (p.isMega ? 0.82 : 0.3 * p.scale) : undefined;
        this.swordRibbons.updateRibbonHead(p.ribbonId, p.x, p.y, p.z, dt, ribbonTint, ribbonW);
      }

      if (p.life <= 0 || p.x > 34 || p.x < -25 || Math.abs(p.z) > 17) {
        p.alive = false;
        this.swordRibbons.detachRibbon(p.ribbonId);
        p.ribbonId = -1;
        continue;
      }

      const hitRadius = p.isMega ? 1.55 * p.scale * 0.75 : 0.95 * p.scale;
      const isSeekChain = p.trajectory === 'seek_chain';
      this.minionGrid.queryRadius(p.x, p.z, hitRadius, (i) => {
        if (!p.alive || projectileHasHit(p, i)) return;
        const m = this.minions[i];
        if (!m.alive || m.dying) return;
        if (Math.hypot(m.x - p.x, m.z - p.z) < hitRadius) {
          projectileMarkHit(p, i);
          const wasFrozen = m.freezeTimer > 0;
          const hadStatus =
            wasFrozen || m.burnTimer > 0 || m.shockTimer > 0 || m.poisonTimer > 0 || m.fragileTimer > 0;
          const baseKnock = p.isMega ? 7.2 : isSeekChain ? 4.4 * MYRIAD_SWORD_CONFIG.knockbackScale : 4.4;
          const baseLaunch = p.isMega ? 2.8 : isSeekChain ? 1.15 : 1.6;
          this.damageMinion(
            i,
            p.damage,
            p.element,
            baseKnock,
            baseLaunch,
            p.triggers,
            true,
            0,
            true,
            p.icdGroup,
            p.isChild ? icdChildSlot : icdSwordSlot,
            p.gaugeUnits
          );

          // Lv.4 Sword Imprint 「剑意回流」: hitting a status-afflicted enemy or re-seeking refunds 0.06s CD!
          if ((hadStatus || (isSeekChain && p.reseekCount > 0)) && swordSlotLv >= 4 && this.elapsed - this.lv4SwordCdRefundAt >= 0.08) {
            this.lv4SwordCdRefundAt = this.elapsed;
            for (const sl of this.spellSlots) {
              if (sl.unlocked && sl.cooldownLeft > 0.25) {
                sl.cooldownLeft = Math.max(0.25, sl.cooldownLeft - 0.06);
              }
            }
          }

          // SYNERGY #9 Bonus + Fusion 「太阴碎星剑河」: preserve freeze & erupt 3 piercing ice lances!
          if (p.frostInfused && wasFrozen) {
            const fusionSwordIce = this.activeFusions.has('fusion_sword_ice');
            if (fusionSwordIce && m.alive && !m.dying) {
              m.freezeTimer = Math.max(m.freezeTimer, 1.45);
            }
            this.slashArcs.spawnSlash(m.x, 1.08, m.z, -Math.atan2(p.vz, p.vx), 2.5, 0x7ef9ff, 0.2);
            this.glowBursts.emitBurst(m.x, 1.0, m.z, 0xa5f3fc, Math.max(2, Math.round(6 * budgetPScale)), {
              speedMin: 4,
              speedMax: 11,
              sizeMin: 0.65,
              sizeMax: 1.2,
            });
            const splashDmg = Math.round(p.damage * (fusionSwordIce ? 0.95 : this.swordFrostResonance ? 0.85 : 0.5));
            let splashed = 0;
            this.minionGrid.queryRadius(m.x, m.z, 3.2, (j) => {
              if (j === i) return;
              const other = this.minions[j];
              if (other.alive && !other.dying && Math.hypot(other.x - m.x, other.z - m.z) <= 3.2) {
                other.freezeTimer = Math.max(other.freezeTimer, 1.2);
                this.damageMinion(j, splashDmg, 'water', 3.5, 1.8, [], false);
                splashed++;
                if (splashed >= 5) return true;
              }
            });
            if ((this.swordFrostResonance || fusionSwordIce) && !p.isChild) {
              const offsets = fusionSwordIce ? [-0.5, 0, 0.5] : [-0.55, 0.55];
              for (const off of offsets) {
                const ang = Math.atan2(p.vz, p.vx) + off;
                this.spawnProjectile({
                  x: m.x,
                  z: m.z,
                  vx: Math.cos(ang) * 30,
                  vz: Math.sin(ang) * 30,
                  damage: Math.round(p.damage * (fusionSwordIce ? 0.8 : 0.65)),
                  element: 'water',
                  pierce: fusionSwordIce ? 4 : 2,
                  scale: fusionSwordIce ? 0.84 : 0.72,
                  colorHex: 0x7ef9ff,
                  trajectory: 'homing',
                  triggers: [],
                  isChild: true,
                });
              }
            }
          }

          // Trigger: on_hit_split -> spawn 3 mini seeking shards!
          if (!p.isChild && p.triggers.includes('on_hit_split')) {
            for (let k = 0; k < 3; k++) {
              const ang = Math.atan2(p.vz, p.vx) + (k - 1) * 0.72;
              this.spawnProjectile({
                x: p.x,
                z: p.z,
                vx: Math.cos(ang) * 26,
                vz: Math.sin(ang) * 26,
                damage: Math.round(p.damage * 0.55),
                element: p.element,
                pierce: 2,
                scale: 0.68,
                colorHex: p.color.getHex(),
                trajectory: 'homing',
                triggers: p.triggers.filter((t) => t !== 'on_hit_split'),
                isChild: true,
              });
            }
          }

          // Stage 3: 「万剑归宗」 Pierce-and-Reseek Chain! (+12% dmg, +10% spd, CrossSlash, Fusion Arc & Echo Split!)
          if (isSeekChain && p.pierceLeft > 1) {
            this.slashArcs.spawnCrossSlash(m.x, 1.0, m.z, 2.2, p.color.getHex());
            p.reseekCount += 1;
            if (p.reseekCount <= MYRIAD_SWORD_CONFIG.maxReseekDamageStacks) {
              p.damage = Math.round(p.damage * (1 + MYRIAD_SWORD_CONFIG.reseekDamageBonusPerChain));
            }
            p.speed = Math.min(MYRIAD_SWORD_CONFIG.maxSpeed, p.speed * (1 + MYRIAD_SWORD_CONFIG.reseekSpeedBonusPerChain));

            const nextIdx = this.findNextReseekTarget(p, m.x, m.z);
            p.targetIdx = nextIdx;

            let nextX = m.x + p.vx * 0.1;
            let nextZ = m.z + p.vz * 0.1;
            let hasNextPos = false;
            if (nextIdx === BOSS_TARGET_IDX && this.boss && this.boss.alive) {
              nextX = this.boss.x;
              nextZ = this.boss.z;
              hasNextPos = true;
            } else if (nextIdx >= 0 && nextIdx < MAX_MINIONS) {
              nextX = this.minions[nextIdx].x;
              nextZ = this.minions[nextIdx].z;
              hasNextPos = true;
            }

            if (hasNextPos) {
              const snapAng = Math.atan2(nextZ - m.z, nextX - m.x);
              p.vx = Math.cos(snapAng) * p.speed;
              p.vz = Math.sin(snapAng) * p.speed;

              // Fusion #5 「⚡⚔️ 九霄御剑天雷阵」: conductive purple lightning arc between every re-seek jump!
              if (hasMyriadThunderFusion) {
                this.beamPool.spawnTether(m.x, 1.1, m.z, nextX, 1.1, nextZ, 0xc084fc, 1.25, 0.34, 0.26);
                const arcDmg = Math.round(p.damage * 0.55);
                if (nextIdx === BOSS_TARGET_IDX && this.boss && this.boss.alive) {
                  this.damageBoss(arcDmg, 'thunder', 0, WEAK_GAUGE_UNITS, false);
                } else if (nextIdx >= 0 && nextIdx < MAX_MINIONS) {
                  this.minions[nextIdx].conductiveTimer = Math.max(this.minions[nextIdx].conductiveTimer, 4.5);
                  this.damageMinion(nextIdx, arcDmg, 'thunder', 2.0, 0.9, [], true, 0, true, 'standard_3hit', icdChildSlot, WEAK_GAUGE_UNITS);
                }
              }
            }

            // Mythic Card 「✨ 万剑回响 · 游剑分影」: 2nd re-seek splits 1 tracking phantom & extends life +0.5s!
            if (this.myriadEchoEnabled && p.reseekCount === 2 && !p.isChild) {
              p.life += 0.5;
              const splitAng = Math.atan2(p.vz, p.vx) + 0.55;
              this.spawnProjectile({
                x: m.x,
                z: m.z,
                vx: Math.cos(splitAng) * p.speed,
                vz: Math.sin(splitAng) * p.speed,
                damage: Math.round(p.damage * 0.5),
                element: p.element,
                pierce: 3,
                scale: Math.max(0.75, p.scale * 0.8),
                colorHex: 0xfde047,
                trajectory: 'seek_chain',
                triggers: [],
                isChild: true,
                targetIdx: nextIdx,
                icdGroup: 'standard_3hit',
                gaugeUnits: WEAK_GAUGE_UNITS,
              });
            }
          }

          p.pierceLeft -= 1;
          if (p.pierceLeft <= 0) {
            p.alive = false;
            this.swordRibbons.detachRibbon(p.ribbonId);
            p.ribbonId = -1;
            return true;
          }
        }
      });

      if (p.alive && this.boss && this.boss.alive && !projectileHasHit(p, BOSS_TARGET_IDX)) {
        if (Math.hypot(this.boss.x - p.x, this.boss.z - p.z) < 3.0) {
          projectileMarkHit(p, BOSS_TARGET_IDX);
          this.damageBoss(p.damage, p.element, 0, p.gaugeUnits, false);

          // Hidden Boss Counter 「明心破青丘」: Myriad Sword tracking chain pierces Nine-Tail Fox mirage!
          if (
            isSeekChain &&
            this.boss &&
            this.boss.alive &&
            !this.bossSecretTriggeredThisBoss &&
            this.boss.spec.id === 'jiu_wei_hu'
          ) {
            this.boss.secretCounterHits += 1;
            if (this.boss.secretCounterHits >= 6) {
              this.triggerBossSecretCounter('jiu_wei_mirage_pierce');
            }
          }

          // Solo-Boss Orbit Slash (「游剑绕斩」): seek_chain loops around Boss up to 3 times (inward Z bias near walls)!
          if (isSeekChain && p.pierceLeft > 1 && p.bossLoopCount < MYRIAD_SWORD_CONFIG.bossMaxOrbitLoops) {
            p.bossLoopCount += 1;
            p.bossOrbitTimer = 0.22;
            p.targetIdx = BOSS_TARGET_IDX;
            this.slashArcs.spawnCrossSlash(this.boss.x, 2.2, this.boss.z, 3.2, p.color.getHex());
            const toBossAng = Math.atan2(this.boss.z - p.z, this.boss.x - p.x);
            const orbitSign =
              Math.abs(this.boss.z) > 6 ? (this.boss.z > 0 ? -1 : 1) : pIdx % 2 === 0 ? 1 : -1;
            const tangentAng = toBossAng + orbitSign * Math.PI * 0.56;
            p.speed = Math.min(MYRIAD_SWORD_CONFIG.maxSpeed, p.speed * 1.08);
            p.vx = Math.cos(tangentAng) * p.speed;
            p.vz = Math.sin(tangentAng) * p.speed;
          }

          p.pierceLeft -= 1;
          if (p.pierceLeft <= 0) {
            p.alive = false;
            this.swordRibbons.detachRibbon(p.ribbonId);
            p.ribbonId = -1;
          }
        }
      }
    }

    // 8. Frame-Budgeted Delayed Domino Corpse Explosions (max 5 detonations/frame to guarantee flat P99!)
    let bombsSettled = 0;
    for (let i = this.corpseBombs.length - 1; i >= 0; i--) {
      const cb = this.corpseBombs[i];
      cb.delay -= dt;
      if (cb.delay <= 0 && bombsSettled < 5) {
        bombsSettled++;
        this.corpseBombs.splice(i, 1);
        const meta = ELEMENT_META[cb.element];
        this.spawnShockwave(cb.x, cb.z, 3.8, meta.colorHex);
        this.spawnDebrisBurst(cb.x, 0.5, cb.z, meta.colorHex, 6);
        this.flipbookExplosions.spawnExplosion(cb.x, 1.1, cb.z, 4.8, meta.colorHex, 0.42);
        this.glowBursts.emitBurst(cb.x, 0.7, cb.z, meta.colorHex, 8, {
          speedMin: 4,
          speedMax: 12,
          sizeMin: 0.7,
          sizeMax: 1.35,
        });
        sfx.playSliceHit(true);
        this.recordCausalTrigger('domino_corpse', `连环尸爆 ×${cb.depth}`, '💣⛓️', '#f43f5e', cb.x, cb.z, true);
        this.minionGrid.queryRadius(cb.x, cb.z, 3.8, (mIdx) => {
          const m = this.minions[mIdx];
          if (m.alive && !m.dying && Math.hypot(m.x - cb.x, m.z - cb.z) <= 3.8) {
            this.damageMinion(mIdx, cb.damage, cb.element, 6.5, 3.8, ['on_kill_explode'], true, cb.depth);
          }
        });
      }
    }

    // 8b. Settle Frame-Budgeted Aggregated Field Reactions (max 6/frame!)
    this.flushDeferredCausalQueue();

    // 9. Update 3D Area Effects (Ice Dragon, Sword Domain, Black Hole Devour Fire, Meteors, Grand Sword, Sky Rain)
    for (let i = this.areaEffects.length - 1; i >= 0; i--) {
      const ae = this.areaEffects[i];
      ae.life += dt;

      if (ae.kind === 'impact_decal') {
        const prog = Math.min(1, ae.life / ae.maxLife);
        updateImpactDecalMesh(ae.mesh as THREE.Group, prog);
      } else if (ae.kind === 'ice_dragon') {
        const phaseOffset = ae.phaseOffset ?? 0;
        ae.x += ae.vx * dt;
        ae.z = (ae.baseZ ?? 0) + Math.sin(ae.life * 6.5 + phaseOffset) * 3.6;
        ae.mesh.position.set(ae.x, 0, ae.z);
        updateIceDragonMesh(ae.mesh as THREE.Group, ae.life);
        if (ae.segments) {
          ae.segments.forEach((seg, sIdx) => {
            const phase = ae.life * 6.5 + phaseOffset - sIdx * 0.34;
            seg.position.z = Math.sin(phase) * 1.08;
            seg.position.y = 1.18 + Math.cos(ae.life * 7 + phaseOffset - sIdx * 0.34) * 0.22;
            seg.rotation.y = -Math.cos(phase) * 0.32;
          });
        }
        if (ae.dragonRibbon) {
          ae.dragonRibbon.update(ae.x, 1.18, ae.z, dt);
        }

        // Subtle crisp frost mist trail particles off the slithering dragon (avoiding additive whiteout)
        ae.vfxTimer = (ae.vfxTimer ?? 0) - dt;
        if (ae.vfxTimer <= 0) {
          ae.vfxTimer = 0.11;
          this.glowBursts.emitFrostMist(ae.x - 0.5, 1.2, ae.z, 0x38bdf8, 1);
        }

        // Paint continuous zero-GC Glacial Frost River directly into the 288-cell GPU Spirit Field!
        ae.trailTimer = (ae.trailTimer ?? 0) - dt;
        if (ae.trailTimer <= 0 && ae.x < 28) {
          const isMeteor = ae.branch === 'ice_meteor';
          const isTwin = ae.branch === 'ice_twin';
          ae.trailTimer = isMeteor ? 0.26 : 0.1;
          const frostRadius = isMeteor ? 1.7 : isTwin ? 4.0 : (ae.level ?? 1) >= 2 ? 3.5 : 2.95;
          this.elementalField.paintCircle('water', ae.x, ae.z, frostRadius, isMeteor ? 0.68 : 1.0);
        }

        // Branch B 「玄冰陨笋」: erupt glacial spires along flight path!
        if (ae.branch === 'ice_meteor') {
          ae.meteorTimer = (ae.meteorTimer ?? 0.35) - dt;
          if (ae.meteorTimer <= 0 && ae.x < 25) {
            ae.meteorTimer = 0.36;
            this.spawnGlacialEruptionEffect(ae.x, ae.z, 2.8, 0xa5f3fc, Math.round(ae.damage * 0.9), ae.triggers);
          }
        }

        ae.tickTimer -= dt;
        if (ae.tickTimer <= 0) {
          ae.tickTimer = 0.08;
          this.minionGrid.queryRadius(ae.x, ae.z, ae.radius, (mIdx) => {
            const m = this.minions[mIdx];
            if (m.alive && !m.dying && Math.hypot(m.x - ae.x, m.z - ae.z) < ae.radius) {
              // Lv.5 Branch B Capstone 「绝对零度」: execute non-elite minions below 18% HP!
              const doAbsoluteZero =
                ae.branch === 'ice_meteor' &&
                (ae.level ?? 1) >= 5 &&
                !m.isElite &&
                m.hp <= m.maxHp * 0.18;
              const hitDmg = doAbsoluteZero
                ? m.hp + 999
                : ae.branch === 'ice_meteor' && m.freezeTimer > 0
                  ? Math.round(ae.damage * 2.2)
                  : ae.damage;
              this.damageMinion(mIdx, hitDmg, ae.element, 5.2, 2.4, ae.triggers);
            }
          });
          if (this.boss && this.boss.alive && Math.hypot(this.boss.x - ae.x, this.boss.z - ae.z) < ae.radius + 2.4) {
            this.damageBoss(ae.damage * 1.7, ae.element);
            if (!ae.bossErupted) {
              ae.bossErupted = true;
              this.spawnGlacialEruptionEffect(
                this.boss.x,
                this.boss.z,
                ae.radius * 0.95,
                0x38bdf8,
                Math.round(ae.damage * 1.45),
                ae.triggers
              );
            }
          }
        }
      } else if (ae.kind === 'grand_sword') {
        ae.x += ae.vx * dt;
        ae.z += ae.vz * dt;
        ae.mesh.position.x = ae.x;
        ae.mesh.position.z = ae.z;
        updateGrandSwordMesh(ae.mesh as THREE.Group, ae.life, dt);

        ae.vfxTimer = (ae.vfxTimer ?? 0) - dt;
        if (ae.vfxTimer <= 0) {
          ae.vfxTimer = 0.09;
          const hex = ae.primaryHex ?? 0xfde047;
          this.glowBursts.emitDirectionalSparks(ae.x, 1.15, ae.z, Math.cos(ae.angle ?? 0), Math.sin(ae.angle ?? 0), hex, 5, 0.65);
          this.slashArcs.spawnSlash(ae.x, 1.05, ae.z, -(ae.angle ?? 0), 3.6, hex, 0.2);
        }

        // O(1) Spirit Field Ice Synergy check for Grand Sword!
        if (!ae.empowered && this.elementalField.isOnIce(ae.x, ae.z)) {
          ae.empowered = true;
          this.recordCausalTrigger('sword_frost', '玄冰巨剑', '❄️⚔️', '#67e8f9', ae.x, ae.z, true);
          this.spawnGlacialEruptionEffect(ae.x, ae.z, 3.8, 0x67e8f9, Math.round(ae.damage * 0.65), ae.triggers);
        }

        const hitSet = ae.hitSet ?? (ae.hitSet = new Set<number>());
        this.minionGrid.queryRadius(ae.x, ae.z, ae.radius, (mIdx) => {
          if (hitSet.has(mIdx)) return;
          const m = this.minions[mIdx];
          if (m.alive && !m.dying && Math.hypot(m.x - ae.x, m.z - ae.z) <= ae.radius) {
            hitSet.add(mIdx);
            this.damageMinion(mIdx, ae.damage, ae.element, 8.8, 3.6, ae.triggers);
          }
        });
        if (this.boss && this.boss.alive && !hitSet.has(-99) && Math.hypot(this.boss.x - ae.x, this.boss.z - ae.z) <= 3.8) {
          hitSet.add(-99);
          this.damageBoss(ae.damage * 1.45, ae.element);
          this.slashArcs.spawnCrossSlash(this.boss.x, 2.0, this.boss.z, 4.4, ae.primaryHex ?? 0xfde047);
        }
        if (ae.x > 34 || ae.x < -25 || Math.abs(ae.z) > 18) {
          ae.life = ae.maxLife;
        }
      } else if (ae.kind === 'sky_sword_rain') {
        const { newlyLanded, detonated } = updateSkySwordRainMesh(ae.mesh as THREE.Group, ae.life, dt);
        const hex = ae.primaryHex ?? 0xfde047;
        for (const pt of newlyLanded) {
          this.glowBursts.emitBurst(pt.x, 0.55, pt.z, hex, 5, { speedMin: 3, speedMax: 9, sizeMin: 0.55, sizeMax: 1.05 });
          sfx.playSliceHit(false);
          const pierceDmg = Math.round(ae.damage * 0.28);
          this.minionGrid.queryRadius(pt.x, pt.z, 2.4, (mIdx) => {
            const m = this.minions[mIdx];
            if (m.alive && !m.dying && Math.hypot(m.x - pt.x, m.z - pt.z) <= 2.4) {
              this.damageMinion(mIdx, pierceDmg, ae.element, 3.0, 1.4, [], false);
            }
          });
        }
        if (detonated) {
          sfx.playHeavySlam();
          this.triggerShake(0.32, 0.78);
          this.flipbookExplosions.spawnExplosion(ae.x, 1.5, ae.z, ae.radius * 1.5, hex, 0.5);
          this.spawnImpactDecal(ae.x, ae.z, ae.radius * 1.05, hex);
          this.spawnShockwave(ae.x, ae.z, ae.radius * 1.3, hex);
          this.slashArcs.spawnCrossSlash(ae.x, 1.35, ae.z, ae.radius * 1.0, 0xffe066);
          this.glowBursts.emitBurst(ae.x, 1.0, ae.z, hex, 22, {
            speedMin: 6,
            speedMax: 17,
            upMin: 4,
            upMax: 11,
            sizeMin: 0.8,
            sizeMax: 1.55,
          });
          const detR = ae.radius * 1.08;
          this.minionGrid.queryRadius(ae.x, ae.z, detR, (mIdx) => {
            const m = this.minions[mIdx];
            if (m.alive && !m.dying && Math.hypot(m.x - ae.x, m.z - ae.z) <= detR) {
              this.damageMinion(mIdx, ae.damage, ae.element, 7.5, 4.4, ae.triggers);
            }
          });
          if (this.boss && this.boss.alive && Math.hypot(this.boss.x - ae.x, this.boss.z - ae.z) <= ae.radius + 2.6) {
            this.damageBoss(ae.damage * 1.5, ae.element);
          }
          if (ae.triggers.includes('on_expire_nova')) {
            this.fireExpireNova(ae.x, ae.z, ae.damage, ae.element);
          }
        }
      } else if (ae.kind === 'thunder_pillar_v2') {
        updateThunderPillarV2Mesh(ae.mesh as THREE.Group, ae.life, ae.maxLife, dt);
      } else if (ae.kind === 'reaction_v2') {
        updateReactionBurstV2Mesh(ae.mesh as THREE.Group, ae.life, ae.maxLife);
      } else if (ae.kind === 'myriad_array') {
        ae.x = this.heroX;
        ae.z = this.heroZ;
        ae.mesh.position.set(ae.x, 0, ae.z);
        updateMyriadSwordArrayMesh(ae.mesh as THREE.Group, ae.life, dt);
      } else if (ae.kind === 'chakram_wheel') {
        ae.x += ae.vx * dt;
        ae.z += ae.vz * dt;
        if (ae.x > 25 || ae.x < -15) ae.vx = -ae.vx;
        if (ae.z > 10.5 || ae.z < -10.5) ae.vz = -ae.vz;
        ae.mesh.position.set(ae.x, 1.15, ae.z);
        updateChakramWheelMesh(ae.mesh as THREE.Group, ae.life, dt);
        const sample = this.elementalField.sampleAt(ae.x, ae.z);
        if (sample.fire > 0.2 && ae.chakramInfused !== 'fire') {
          ae.chakramInfused = 'fire';
          setChakramInfusion(ae.mesh as THREE.Group, 0xf97316, 0xfde047);
          if (this.dantianCircuit.recordEvent('sword_fire', 1)) {
            this.triggerDantianSurge(ae.x, ae.z);
          }
        } else if (sample.ice > 0.2 && ae.chakramInfused !== 'water') {
          ae.chakramInfused = 'water';
          setChakramInfusion(ae.mesh as THREE.Group, 0x38bdf8, 0xe0f2fe);
        }
        ae.tickTimer -= dt;
        if (ae.tickTimer <= 0) {
          ae.tickTimer = 0.16;
          this.elementalField.paintElement('metal', ae.x, ae.z, 2.2, 0.72);
          const wheelEl: ElementType = ae.chakramInfused ?? ae.element;
          const mult = wheelEl === 'fire' ? this.dantianCircuit.getSwordFireBonusMult() : 1.0;
          this.minionGrid.queryRadius(ae.x, ae.z, ae.radius, (mIdx) => {
            const m = this.minions[mIdx];
            if (m.alive && !m.dying && Math.hypot(m.x - ae.x, m.z - ae.z) <= ae.radius) {
              this.damageMinion(mIdx, Math.round(ae.damage * mult), wheelEl, 3.2, 1.6, ae.triggers);
            }
          });
          if (this.boss && this.boss.alive && Math.hypot(this.boss.x - ae.x, this.boss.z - ae.z) <= ae.radius + 2.2) {
            this.damageBoss(Math.round(ae.damage * mult), wheelEl);
          }
        }
      } else if (ae.kind === 'ice_comet_lance') {
        const prog = Math.min(1, ae.life / ae.maxLife);
        const ease = prog * prog;
        ae.mesh.position.set(ae.x - (1 - ease) * 10, 0.6 + (1 - ease) * 14, ae.z);
        updateIceCometLanceMesh(ae.mesh as THREE.Group, ae.life, dt);
        if (prog >= 1 && !ae.triggered) {
          ae.triggered = true;
          this.spawnGlacialEruptionEffect(ae.x, ae.z, Math.max(3.8, ae.radius), 0x38bdf8, ae.damage, ae.triggers);
        }
      } else if (ae.kind === 'glacial_eruption') {
        if (ae.vfxVariant === 'fusion_ice_thunder') {
          updateFusionIceThunderMesh(ae.mesh as THREE.Group, ae.life, dt, ae.maxLife);
        } else if (ae.vfxVariant === 'absolute_zero') {
          updateAbsoluteZeroDomeMesh(ae.mesh as THREE.Group, ae.life, ae.maxLife);
        } else {
          updateGlacialEruptionMesh(ae.mesh as THREE.Group, ae.life, ae.maxLife);
        }
      } else if (ae.kind === 'sword_domain') {
        if (ae.vfxVariant === 'fusion_sword_ice') {
          updateFusionSwordIceMesh(ae.mesh as THREE.Group, ae.life, dt);
        } else if (ae.vfxVariant === 'armillary_void') {
          updateArmillaryVoidMesh(ae.mesh as THREE.Group, ae.life, ae.maxLife, dt, true);
        } else {
          updateSwordDomainMesh(ae.mesh as THREE.Group, ae.life, ae.maxLife, dt);
        }
        ae.vfxTimer = (ae.vfxTimer ?? 0) - dt;
        if (ae.vfxTimer <= 0) {
          ae.vfxTimer = 0.09;
          this.glowBursts.emitRisingQi(ae.x, ae.z, ae.radius * 0.92, ELEMENT_META[ae.element].colorHex, 3);
        }
        ae.tickTimer -= dt;
        if (ae.tickTimer <= 0) {
          ae.tickTimer = 0.34;
          this.minionGrid.queryRadius(ae.x, ae.z, ae.radius, (mIdx) => {
            const m = this.minions[mIdx];
            if (m.alive && !m.dying && Math.hypot(m.x - ae.x, m.z - ae.z) <= ae.radius) {
              this.damageMinion(mIdx, ae.damage, ae.element, 2.2, 1.5, ae.triggers);
            }
          });
          if (this.boss && this.boss.alive && Math.hypot(this.boss.x - ae.x, this.boss.z - ae.z) <= ae.radius + 2.2) {
            this.damageBoss(ae.damage, ae.element);
          }
        }
      } else if (ae.kind === 'meteor') {
        const prog = Math.min(1, ae.life / ae.maxLife);
        let shouldImpact = false;
        if (ae.vfxVariant === 'pantian_seal') {
          const slammed = updatePantianSealMesh(ae.mesh as THREE.Group, ae.life, ae.maxLife, dt);
          shouldImpact = slammed && !ae.triggered;
        } else {
          const { worldOffsetX, worldOffsetY } =
            ae.vfxVariant === 'meteor_v2'
              ? updateMeteorSlamV2Mesh(ae.mesh as THREE.Group, ae.radius, prog, this.elapsed, dt)
              : updateMeteorEffectMesh(ae.mesh as THREE.Group, ae.radius, prog, dt);
          ae.vfxTimer = (ae.vfxTimer ?? 0) - dt;
          if (ae.vfxTimer <= 0 && prog < 0.98) {
            ae.vfxTimer = 0.035;
            this.glowBursts.emitTrail(ae.x + worldOffsetX, worldOffsetY, ae.z, 0xff7833, 2.1);
            this.glowBursts.emitTrail(ae.x + worldOffsetX, worldOffsetY + 0.5, ae.z, 0xffe066, 1.35);
          }
          shouldImpact = prog >= 1 && !ae.triggered;
        }
        if (shouldImpact) {
          ae.triggered = true;
          const impactHex = ELEMENT_META[ae.element].colorHex;
          sfx.playHeavySlam();
          this.triggerShake(0.32, 0.82);
          this.elementalField.paintElement('earth', ae.x, ae.z, ae.radius * 0.9, 1.0);
          this.triggerGeneratingCycleEffects(ae.x, ae.z, 'earth', ae.damage);
          if (this.dantianCircuit.recordEvent('void_earth', 1)) {
            this.triggerDantianSurge(ae.x, ae.z);
          }
          this.spawnShockwave(ae.x, ae.z, ae.radius * 1.32, impactHex);
          this.spawnShockwave(ae.x, ae.z, ae.radius * 0.85, 0xffe066);
          this.spawnImpactDecal(ae.x, ae.z, ae.radius * 1.05, impactHex);
          this.spawnDebrisBurst(ae.x, 0.5, ae.z, impactHex, 16);
          this.slashArcs.spawnCrossSlash(ae.x, 1.3, ae.z, ae.radius * 1.05, 0xffe066);
          this.flipbookExplosions.spawnExplosion(ae.x, 1.5, ae.z, ae.radius * 1.55, impactHex, 0.5);
          this.glowBursts.emitBurst(ae.x, 0.9, ae.z, impactHex, 24, {
            speedMin: 6,
            speedMax: 18,
            upMin: 4,
            upMax: 12,
            sizeMin: 0.85,
            sizeMax: 1.7,
            lifeMin: 0.32,
            lifeMax: 0.65,
          });
          this.minionGrid.queryRadius(ae.x, ae.z, ae.radius, (mIdx) => {
            const m = this.minions[mIdx];
            if (m.alive && !m.dying && Math.hypot(m.x - ae.x, m.z - ae.z) <= ae.radius) {
              // Execute mechanic: frozen enemies take instant lethal crushing blow!
              const execDmg = m.freezeTimer > 0 ? m.hp + 999 : ae.damage;
              this.damageMinion(mIdx, execDmg, 'earth', 6.5, 4.8, ae.triggers);
            }
          });
          if (this.boss && this.boss.alive && Math.hypot(this.boss.x - ae.x, this.boss.z - ae.z) <= ae.radius + 2.5) {
            this.damageBoss(ae.damage * 1.4, ae.element);
          }
        }
      } else if (ae.kind === 'frost_wave') {
        ae.x += ae.vx * dt;
        ae.mesh.position.set(ae.x, 0, ae.z);
        updateFrostWaveMesh(ae.mesh as THREE.Group, ae.life);
        ae.vfxTimer = (ae.vfxTimer ?? 0) - dt;
        if (ae.vfxTimer <= 0) {
          ae.vfxTimer = 0.085;
          this.glowBursts.emitFrostMist(ae.x - 0.5, 1.15, ae.z + (Math.random() - 0.5) * ae.radius * 1.2, 0x38bdf8, 1);
          this.elementalField.paintCircle('water', ae.x, ae.z, ae.radius * 0.72, 0.9);
        }
        ae.tickTimer -= dt;
        if (ae.tickTimer <= 0) {
          ae.tickTimer = 0.09;
          this.minionGrid.queryRect(ae.x - 2.3, ae.x + 2.3, ae.z - ae.radius, ae.z + ae.radius, (mIdx) => {
            const m = this.minions[mIdx];
            if (m.alive && !m.dying && Math.abs(m.x - ae.x) < 2.2 && Math.abs(m.z - ae.z) < ae.radius) {
              this.damageMinion(mIdx, ae.damage, ae.element, 4.0, 1.5, ae.triggers);
            }
          });
          if (this.boss && this.boss.alive && Math.abs(this.boss.x - ae.x) < 3.0 && Math.abs(this.boss.z - ae.z) < ae.radius + 2.0) {
            this.damageBoss(ae.damage * 1.6, ae.element);
          }
        }
      } else if (ae.kind === 'vortex' || ae.kind === 'black_hole') {
        ae.x += ae.vx * dt;
        ae.z += ae.vz * dt;
        ae.mesh.position.set(ae.x, 0, ae.z);
        if (ae.kind === 'black_hole') {
          if (ae.vfxVariant === 'black_hole_v2') {
            updateBlackHoleV2Mesh(ae.mesh as THREE.Group, ae.life, dt, Boolean(ae.empowered));
          } else {
            updateBlackHoleMesh(ae.mesh as THREE.Group, ae.life, dt, Boolean(ae.empowered));
          }
        } else if (ae.vfxVariant === 'fusion_sword_fire') {
          updateFusionSwordFireMesh(ae.mesh as THREE.Group, ae.life, dt, ae.maxLife);
        } else if (ae.vfxVariant === 'ancient_furnace') {
          updateAncientFurnaceMesh(ae.mesh as THREE.Group, ae.life, ae.maxLife, dt);
        } else if (ae.vfxVariant === 'armillary_void') {
          updateArmillaryVoidMesh(ae.mesh as THREE.Group, ae.life, ae.maxLife, dt, Boolean(ae.empowered));
        } else {
          updateFlameVortexMesh(ae.mesh as THREE.Group, ae.life, dt);
        }

        ae.vfxTimer = (ae.vfxTimer ?? 0) - dt;
        if (ae.vfxTimer <= 0) {
          ae.vfxTimer = 0.055;
          if (ae.kind === 'black_hole') {
            this.glowBursts.emitInwardSpiral(
              ae.x,
              1.85,
              ae.z,
              ae.radius * 1.45,
              ae.empowered ? 0xff7833 : 0xa855f7,
              3
            );
          } else {
            this.glowBursts.emitRisingQi(ae.x, ae.z, ae.radius * 0.72, ELEMENT_META[ae.element].colorHex, 3);
            if (ae.element === 'fire') {
              this.elementalField.paintCircle('fire', ae.x, ae.z, ae.radius * 0.88, 0.92);
            }
          }
        }

        // SYNERGY #3: Black Hole Devours Nearby Fire Vortex -> 3D Orange-Violet Devour Tether + Supernova Boost!
        if (ae.kind === 'black_hole' && !ae.empowered) {
          for (const other of this.areaEffects) {
            if (other.kind === 'vortex' && other.life < other.maxLife && Math.hypot(other.x - ae.x, other.z - ae.z) < 7.8) {
              this.spawnCausalTether(other.x, 2.0, other.z, ae.x, 1.9, ae.z, 0xff7833, 2.1, 0.45);
              this.spawnCausalTether(other.x, 1.4, other.z, ae.x, 1.9, ae.z, 0xc084fc, 1.2, 0.45);
              other.life = other.maxLife; // Devour tornado!
              ae.empowered = true;
              ae.radius *= 1.45;
              ae.damage = Math.round(ae.damage * 1.8);
              ae.mesh.scale.setScalar(1.45);
              this.spawnShockwave(ae.x, ae.z, ae.radius, 0xff5a26);
              this.flipbookExplosions.spawnExplosion(ae.x, 2.0, ae.z, ae.radius * 1.4, 0xff7833, 0.5);
              this.glowBursts.emitBurst(ae.x, 1.9, ae.z, 0xff7833, 24, { speedMin: 5, speedMax: 16, sizeMin: 0.9, sizeMax: 1.7 });
              this.slashArcs.spawnCrossSlash(ae.x, 1.9, ae.z, ae.radius * 0.85, 0xff7833);
              this.recordCausalTrigger('blackhole_fire', '黑洞吞火 · 星炎超新星', '🌀🔥', '#c084fc', ae.x, ae.z, true);
              sfx.playShieldBreak();
              break;
            }
          }
        }

        const pullRadius = ae.radius * (ae.kind === 'black_hole' ? 1.75 : 1.45);
        this.minionGrid.queryRadius(ae.x, ae.z, pullRadius, (mIdx) => {
          const m = this.minions[mIdx];
          if (!m.alive || m.dying) return;
          const dx = ae.x - m.x;
          const dz = ae.z - m.z;
          const dist = Math.hypot(dx, dz);
          if (dist < pullRadius && dist > 0.1) {
            const pullStrength = ae.kind === 'black_hole' ? 15 : 10;
            m.x += (dx / dist) * pullStrength * dt;
            m.z += (dz / dist) * pullStrength * dt;
            if (ae.kind === 'vortex' && dist < ae.radius * 0.78) {
              m.y = Math.min(3.8, m.y + dt * 7.2);
              m.rotY += dt * 12;
            }
          }
        });

        // Fusion 「焚天诛仙剑阵」: active Fire Vortex periodically fires 6 fiery radial blades every 0.6s!
        if (ae.kind === 'vortex' && ae.element === 'fire' && this.activeFusions.has('fusion_sword_fire')) {
          ae.meteorTimer = (ae.meteorTimer ?? 0.6) - dt;
          if (ae.meteorTimer <= 0) {
            ae.meteorTimer = 0.6;
            for (let b = 0; b < 6; b++) {
              const ang = (b / 6) * Math.PI * 2 + ae.life * 1.4;
              this.spawnProjectile({
                x: ae.x,
                z: ae.z,
                vx: Math.cos(ang) * 28,
                vz: Math.sin(ang) * 28,
                damage: Math.round(ae.damage * 1.15),
                element: 'fire',
                pierce: 4,
                scale: 1.15,
                colorHex: 0xfb923c,
                trajectory: 'homing',
                triggers: ae.triggers,
                isChild: true,
              });
            }
          }
        }

        ae.tickTimer -= dt;
        if (ae.tickTimer <= 0) {
          ae.tickTimer = 0.24;
          const hasLv4Vortex = ae.kind === 'vortex' && ae.element === 'fire' && this.getSlotLevel('vortex') >= 4;
          this.minionGrid.queryRadius(ae.x, ae.z, ae.radius, (mIdx) => {
            const m = this.minions[mIdx];
            if (m.alive && !m.dying && Math.hypot(m.x - ae.x, m.z - ae.z) < ae.radius) {
              this.damageMinion(mIdx, ae.damage, ae.element, 1.4, ae.kind === 'vortex' ? 3.8 : 0.8, ae.triggers);
              // Lv.4 Vortex Imprint 「真火炼丹」: every 5 demons burned heals 3% Gate HP & lights Orbit Fire!
              if (hasLv4Vortex) {
                this.lv4VortexBurnCounter += 1;
                if (this.lv4VortexBurnCounter >= 5) {
                  this.lv4VortexBurnCounter = 0;
                  this.gateHp = Math.min(this.gateMaxHp, this.gateHp + Math.max(1, Math.round(this.gateMaxHp * 0.03)));
                  this.orbitFireTimer = Math.max(this.orbitFireTimer, 6.0);
                }
              }
            }
          });
          if (this.boss && this.boss.alive && Math.hypot(this.boss.x - ae.x, this.boss.z - ae.z) < ae.radius + 2.5) {
            this.damageBoss(ae.damage, ae.element);
            // Hidden Boss Counter 「以毒喂凶兽」: feeding Flame Vortex into Taotie during its Devour inhale!
            if (
              ae.kind === 'vortex' &&
              this.boss &&
              this.boss.alive &&
              !this.bossSecretTriggeredThisBoss &&
              this.boss.spec.id === 'tao_tie' &&
              this.boss.inhaleWindowLeft > 0
            ) {
              this.triggerBossSecretCounter('tao_tie_glutton_burst');
            }
          }
        }

        if (ae.kind === 'black_hole' && ae.life >= ae.maxLife) {
          const novaHex = ae.empowered ? 0xff5a26 : 0xa855f7;
          sfx.playHeavySlam();
          this.triggerShake(0.32, 0.82);
          this.spawnShockwave(ae.x, ae.z, ae.radius * 1.45, novaHex);
          this.spawnImpactDecal(ae.x, ae.z, ae.radius * 0.95, novaHex);
          this.flipbookExplosions.spawnExplosion(ae.x, 1.8, ae.z, ae.radius * 1.5, novaHex, 0.52);
          this.glowBursts.emitBurst(ae.x, 1.8, ae.z, novaHex, 24, {
            speedMin: 6,
            speedMax: 18,
            sizeMin: 0.9,
            sizeMax: 1.7,
          });
          const bhBlastR = ae.radius * 1.35;
          this.minionGrid.queryRadius(ae.x, ae.z, bhBlastR, (mIdx) => {
            const m = this.minions[mIdx];
            if (m.alive && !m.dying && Math.hypot(m.x - ae.x, m.z - ae.z) < bhBlastR) {
              this.damageMinion(mIdx, ae.damage * 2.2, ae.element, 9, 6.8, ae.triggers);
            }
          });
        }
      }

      if (ae.life >= ae.maxLife) {
        // Ice Dragon expiry climax -> 「玄冰龙吟爆」 translucent glacial spires burst!
        if (ae.kind === 'ice_dragon') {
          this.spawnGlacialEruptionEffect(
            Math.min(24, ae.x),
            ae.z,
            ae.radius * 1.05,
            0x38bdf8,
            Math.round(ae.damage * 1.35),
            ae.triggers
          );
        }
        // Fire Vortex expiry burst + Lv3/Lv5 Branch A 「太古炎炉 -> 红莲业火阵」 & Lv5 Branch B 「焚天火海」
        if (ae.kind === 'vortex') {
          this.flipbookExplosions.spawnExplosion(ae.x, 1.5, ae.z, ae.radius * 1.2, 0xff5a26, 0.44);
          this.spawnShockwave(ae.x, ae.z, ae.radius * 1.15, 0xff7833);
          const isFurnaceLv5 = ae.branch === 'vortex_furnace' && (ae.level ?? 1) >= 5;
          if ((ae.level ?? 1) >= 5 || ae.branch === 'vortex_furnace') {
            const meteorCount = isFurnaceLv5 ? 5 : 3;
            for (let k = 0; k < meteorCount; k++) {
              const ang = (k / meteorCount) * Math.PI * 2 + Math.random() * 0.5;
              this.spawnMeteorEffect({
                x: Math.max(-14, Math.min(22, ae.x + Math.cos(ang) * 3.8)),
                z: Math.max(-10, Math.min(10, ae.z + Math.sin(ang) * 3.8)),
                delay: 0.34 + k * 0.1,
                radius: 4.2,
                damage: Math.round(ae.damage * 2.1),
                element: 'fire',
                primaryHex: 0xff5a26,
                secondaryHex: 0xfde047,
                triggers: ae.triggers,
              });
            }
          }
          // Lv.5 Branch A Capstone 「红莲业火阵」: implode burning demons inside furnace for 280% burst true damage!
          if (isFurnaceLv5) {
            const detR = ae.radius * 1.25;
            this.minionGrid.queryRadius(ae.x, ae.z, detR, (mIdx) => {
              const m = this.minions[mIdx];
              if (m.alive && !m.dying && m.burnTimer > 0 && Math.hypot(m.x - ae.x, m.z - ae.z) <= detR) {
                const burnBurst = Math.round(ae.damage * 2.8);
                m.burnTimer = 0;
                this.damageMinion(mIdx, burnBurst, 'fire', 8.0, 4.5, ae.triggers, false);
              }
            });
            this.addPop(ae.x, 3.2, ae.z, '🌋 红莲业火阵 · 业火坍缩!', '#f97316', 1.25, 'synergy');
          }
        }
        // Trigger: on_expire_nova!
        if (
          ae.triggers.includes('on_expire_nova') &&
          (ae.kind === 'vortex' || ae.kind === 'black_hole' || ae.kind === 'ice_dragon' || ae.kind === 'sword_domain')
        ) {
          this.fireExpireNova(ae.x, ae.z, ae.damage, ae.element);
        }
        this.scene.remove(ae.mesh);
        disposeVfxObject(ae.mesh);
        if (ae.dragonRibbon) {
          this.scene.remove(ae.dragonRibbon.mesh);
          ae.dragonRibbon.dispose();
        }
        this.areaEffects.splice(i, 1);
      }
    }

    // 10. Instanced Dash Ghosts (0-GC single DrawCall!)
    this.dashGhosts.update(dt);

    // 11. Minions (+ Fusion 「九霄极导天狱」 superconductive ice river aura!)
    const hasIceThunderFusion = this.activeFusions.has('fusion_ice_thunder');
    let fusionZapTick = false;
    if (hasIceThunderFusion) {
      this.fusionSuperconductTimer -= dt;
      if (this.fusionSuperconductTimer <= 0) {
        this.fusionSuperconductTimer = 0.45;
        fusionZapTick = true;
      }
    }
    for (let i = 0; i < MAX_MINIONS; i++) {
      const m = this.minions[i];
      if (!m.alive) continue;

      if (m.hitFlash > 0) m.hitFlash -= dt;
      if (m.squash < 1) m.squash = Math.min(1, m.squash + dt * 3.2);
      if (m.shockTimer > 0) m.shockTimer -= dt;
      if (m.conductiveTimer > 0) m.conductiveTimer = Math.max(0, m.conductiveTimer - dt);
      if (m.fragileTimer > 0) m.fragileTimer = Math.max(0, m.fragileTimer - dt);

      if (m.dying) {
        m.dieTimer -= dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.vy -= 22 * dt;
        m.rotX += m.spinVel * dt;
        if (m.dieTimer <= 0 || m.y < -1) m.alive = false;
        continue;
      }

      if (m.burnTimer > 0) {
        m.burnTimer -= dt;
        m.hp -= 12 * dt;
        if (m.hp <= 0) {
          this.damageMinion(i, 10, 'fire', 3, 2, [], false);
          continue;
        }
      }
      if (m.poisonTimer > 0) {
        m.poisonTimer -= dt;
        m.hp -= 10 * dt;
        if (m.hp <= 0) {
          this.damageMinion(i, 10, 'wood', 2, 1.5, [], false);
          continue;
        }
      }

      if (m.freezeTimer > 0) {
        m.freezeTimer -= dt;
        if (fusionZapTick && this.elementalField.isOnIce(m.x, m.z)) {
          m.fragileTimer = Math.max(m.fragileTimer, 5.2);
          m.shockTimer = Math.max(m.shockTimer, 0.35);
          this.damageMinion(i, Math.round((22 + this.level * 5) * this.getEffectiveDamageMult()), 'thunder', 1.2, 0.8, [], false);
          continue;
        }
      } else {
        // Walking across frozen Ice Spirit Field cells chills & freezes demons in O(1)!
        if (this.elementalField.isOnIce(m.x, m.z)) {
          m.freezeTimer = 1.25;
          if (hasIceThunderFusion) {
            m.fragileTimer = Math.max(m.fragileTimer, 5.2);
          }
        } else {
          const driftZ = Math.sin(this.elapsed * 2 + i) * 0.5;
          m.x += (-m.speed + m.vx) * dt;
          m.z += (driftZ + m.vz) * dt;

          // Shan Hai Jing Tactical Minions: 肥遗寒蛇 frost mist trail & 穷奇雷翼 micro-blink dash!
          if (m.behaviorTag === 'frost_mist') {
            m.behaviorTimer -= dt;
            if (m.behaviorTimer <= 0) {
              m.behaviorTimer = 2.4;
              this.elementalField.paintCircle('water', m.x, m.z, 2.1, 0.72);
            }
          } else if (m.behaviorTag === 'thunder_blink') {
            m.behaviorTimer -= dt;
            if (m.behaviorTimer <= 0) {
              m.behaviorTimer = 3.2;
              const stepZ = (Math.random() > 0.5 ? 1 : -1) * 1.4;
              m.x = Math.max(ARENA_BOUNDS.gateX + 2.2, m.x - 2.4);
              m.z = Math.max(ARENA_BOUNDS.minZ + 1.2, Math.min(ARENA_BOUNDS.maxZ - 1.2, m.z + stepZ));
              this.glowBursts.emitBurst(m.x, 0.9, m.z, 0xc084fc, 4, {
                speedMin: 3,
                speedMax: 8,
                sizeMin: 0.45,
                sizeMax: 0.85,
              });
            }
          }
        }
      }

      if (m.y > 0 || m.vy !== 0) {
        m.y += m.vy * dt;
        m.vy -= 20 * dt;
        if (m.y <= 0) {
          m.y = 0;
          m.vy = 0;
        }
      }

      m.vx *= Math.exp(-8 * dt);
      m.vz *= Math.exp(-8 * dt);
      m.z = Math.max(ARENA_BOUNDS.minZ, Math.min(ARENA_BOUNDS.maxZ, m.z));

      if (this.heroInvuln <= 0 && Math.hypot(m.x - this.heroX, m.z - this.heroZ) < 0.85) {
        this.heroHp = Math.max(0, this.heroHp - 5);
        this.heroInvuln = 0.55;
        this.triggerShake(0.14, 0.35);
        platform.vibrate('light');
        if (this.heroHp <= 0) {
          this.triggerDefeat();
          return;
        }
      }

      if (m.x <= ARENA_BOUNDS.gateX + 0.5) {
        if (this.runMode === 'mine') {
          m.alive = false;
          continue;
        }
        const isTowerElite = this.runMode === 'tower' && m.isElite;
        if (!isTowerElite) {
          m.alive = false;
        }
        if (this.tryAbsorbGateHitWithShield(m.z)) {
          if (isTowerElite) {
            m.x = ARENA_BOUNDS.gateX + 4.5;
            m.vx = 9;
          }
          continue;
        }
        const gateDmgScale =
          Math.max(0.25, 1 - this.appliedMetaBonuses.beastGateDmgReduction) *
          (this.runMode === 'boss_trial' ? 0.3 : 1.0);
        const appliedGateDmg = Math.max(1, Math.round(m.gateDamage * gateDmgScale));
        this.gateHp = Math.max(this.runMode === 'boss_trial' ? 1 : 0, this.gateHp - appliedGateDmg);
        this.gateFlash = 1.0;
        this.triggerShake(0.15, 0.38);
        this.spawnDebrisBurst(ARENA_BOUNDS.gateX + 0.5, 1.1, m.z, 0xff5a5a, 4);
        this.glowBursts.emitBurst(ARENA_BOUNDS.gateX + 0.6, 1.1, m.z, 0xff5a5a, 6, {
          speedMin: 3,
          speedMax: 9,
          sizeMin: 0.9,
          sizeMax: 1.6,
        });
        if (this.gateHp <= 0) {
          this.triggerDefeat();
          return;
        }
        if (isTowerElite) {
          // Bounce Tower Elite back into arena so floor completion can never soft-lock!
          m.x = ARENA_BOUNDS.gateX + 4.5;
          m.vx = 9;
          this.addPop(m.x, 3.0, m.z, '🗼 护山阵震退镇塔精英！', '#fde047', 1.12, 'synergy');
        }
      }
    }

    // 12. Boss AI + Tactical Trait (Wood Boss Regen vs Fire Anti-Heal + Phase 2 Tension Telemetry!)
    if (this.boss && this.boss.alive) {
      const b = this.boss;
      if (b.phase === 2) {
        feelTelemetry.recordPhase2Tension(dt);
      }
      if (b.hitFlash > 0) b.hitFlash -= dt;
      if (b.burnAntiHealTimer > 0) b.burnAntiHealTimer -= dt;
      const tenacityDecay = Math.exp(-2.2 * dt);
      b.recentHpDmg *= tenacityDecay;
      b.recentShieldDmg *= tenacityDecay;

      if (b.spec.trait === 'regen_roots' && b.burnAntiHealTimer <= 0 && b.stunTimer <= 0) {
        b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.022 * dt);
      }

      if (b.stunTimer > 0) {
        b.stunTimer -= dt;
        b.visual.root.position.set(b.x + Math.sin(this.elapsed * 32) * 0.16, 0, b.z);
      } else {
        const moveSpeed =
          b.spec.trait === 'day_night_shift' && !b.isDayPhase ? b.spec.speed * 1.42 : b.spec.speed;
        b.x = Math.max(ARENA_BOUNDS.gateX + 3.6, b.x - moveSpeed * dt);
        b.z += (this.heroZ - b.z) * 0.45 * dt;
        b.visual.root.position.set(b.x, Math.abs(Math.sin(this.elapsed * 3.5)) * 0.28, b.z);
        b.visual.leftArm.rotation.z = Math.sin(this.elapsed * 4) * 0.45;
        b.visual.rightArm.rotation.z = -Math.sin(this.elapsed * 4) * 0.45;

        // 4 Brand-New Shan Hai Jing Mythic Boss Tactical Signatures!
        if (b.inhaleWindowLeft > 0) b.inhaleWindowLeft = Math.max(0, b.inhaleWindowLeft - dt);
        b.traitTimer -= dt;
        if (b.spec.trait === 'venom_hydra' && b.traitTimer <= 0) {
          b.traitTimer = b.phase === 2 ? 3.2 : 4.8;
          const swampX = Math.max(-12, b.x - 3.8);
          const swampZ = Math.max(-9, Math.min(9, b.z + (Math.random() - 0.5) * 6));
          this.elementalField.paintCircle('wood', swampX, swampZ, 4.2, 0.95);
          this.spawnShockwave(swampX, swampZ, 4.2, 0x4ade80);
          if (b.phase === 2) {
            this.elementalField.paintCircle('wood', this.heroX, this.heroZ, 3.2, 0.88);
            this.spawnBossTelegraph(this.heroX, this.heroZ, 2.6);
            this.addPop(b.x, 6.4, b.z, '🐍 相柳九首喷毒泽!', '#4ade80', 1.15);
          }
        } else if (b.spec.trait === 'day_night_shift' && b.traitTimer <= 0) {
          b.traitTimer = 8.0;
          b.isDayPhase = !b.isDayPhase;
          if (b.isDayPhase) {
            this.elementalField.paintCircle('fire', b.x - 2.5, b.z, 5.0, 0.92);
            this.spawnShockwave(b.x, b.z, 7.5, 0xfacc15);
            this.spawnBossTelegraph(this.heroX, this.heroZ, 3.0);
            this.spawnBossTelegraph(Math.max(-15, b.x - 6), -b.z * 0.5, 2.8);
            this.addPop(b.x, 6.6, b.z, '☀️ 烛阴睁目 · 昼态易伤+20%!', '#facc15', 1.24, 'boss_counter');
          } else {
            this.spawnShockwave(b.x, b.z, 6.8, 0x6366f1);
            this.addPop(b.x, 6.6, b.z, '🌙 烛阴瞑目 · 夜态减伤疾冲!', '#a5b4fc', 1.22, 'boss_counter');
          }
        } else if (b.spec.trait === 'devour_vortex' && b.traitTimer <= 0) {
          b.traitTimer = 6.5;
          b.inhaleWindowLeft = 3.2;
          let devoured = 0;
          for (let gIdx = 0; gIdx < MAX_XP; gIdx++) {
            const g = this.xpGems[gIdx];
            if (!g.alive) continue;
            const gdx = b.x - g.x;
            const gdz = b.z - g.z;
            if (gdx * gdx + gdz * gdz <= 14 * 14) {
              g.alive = false;
              devoured++;
              if (devoured >= 6) break;
            }
          }
          this.spawnShockwave(b.x, b.z, 6.4, 0xf59e0b);
          if (devoured > 0) {
            b.shield = Math.min(b.maxShield, b.shield + Math.round(b.maxShield * 0.06));
            b.visual.shieldMesh.visible = b.shield > 0;
            this.addPop(b.x, 6.5, b.z, '👹 饕餮吞天噬灵 · 护盾回复!', '#fbbf24', 1.2, 'boss_counter');
          } else {
            this.addPop(b.x, 6.5, b.z, '👹 饕餮张口蓄力 · 速以雷火反噬!', '#fbbf24', 1.16);
          }
        } else if (b.spec.trait === 'nine_tail_mirage' && b.traitTimer <= 0) {
          b.traitTimer = b.phase === 2 ? 4.4 : 5.5;
          const wallX = Math.max(-14, b.x - 5.5);
          for (const laneZ of [-6.0, 0.0, 6.0]) {
            this.spawnBossTelegraph(wallX, laneZ, 2.5);
            this.elementalField.paintCircle('thunder', wallX, laneZ, 2.6, 0.8);
          }
          this.spawnShockwave(wallX, 0, 6.2, 0xe879f9);
          this.addPop(b.x, 6.5, b.z, '🦊 九尾青丘幻雷障!', '#e879f9', 1.18);
        }

        b.attackTimer -= dt;
        if (b.attackTimer <= 0) {
          b.attackTimer = b.spec.telegraphInterval * (b.phase === 2 ? 0.78 : 1.0);
          this.spawnBossTelegraph(this.heroX, this.heroZ, 2.8);
          for (let k = 1; k < b.spec.telegraphCount; k++) {
            this.spawnBossTelegraph(
              Math.max(-17, Math.min(20, this.heroX + (Math.random() - 0.5) * 14)),
              (Math.random() - 0.5) * 18,
              2.5
            );
          }
        }

        if (b.x <= ARENA_BOUNDS.gateX + 3.8) {
          if (this.bossGateShieldGrace > 0) {
            // Brief invuln grace right after Rune Gate Shield blocked a Boss siege strike
          } else if (this.tryAbsorbGateHitWithShield(b.z)) {
            this.bossGateShieldGrace = 1.25;
            b.x = Math.min(ARENA_BOUNDS.maxX - 2, b.x + 3.2);
          } else {
            const bossGateScale =
              Math.max(0.25, 1 - this.appliedMetaBonuses.beastGateDmgReduction) *
              (this.runMode === 'boss_trial' ? 0.25 : 1.0);
            this.gateHp = Math.max(this.runMode === 'boss_trial' ? 1 : 0, this.gateHp - 8 * bossGateScale * dt);
            this.gateFlash = 0.7;
            if (this.gateHp <= 0) {
              this.triggerDefeat();
              return;
            }
          }
        }
      }

      if (b.visual.shieldMesh.visible) {
        b.visual.shieldMesh.rotation.y += dt * 1.1;
        if (b.fresnelShieldMat) {
          b.fresnelShieldMat.uniforms.uTime.value = this.elapsed;
          b.fresnelShieldMat.uniforms.uCrack.value = 1 - b.shield / Math.max(1, b.maxShield);
        }
      }

      for (const bm of b.visual.bodyMeshes) {
        const mat = bm.material;
        if (mat instanceof THREE.MeshStandardMaterial) {
          if (b.hitFlash > 0) {
            mat.emissive.setHex(0xffffff);
            mat.emissiveIntensity = 1.4;
          } else {
            mat.emissive.setHex(ELEMENT_META[b.spec.element].colorHex);
            mat.emissiveIntensity = b.stunTimer > 0 ? 0.1 : 0.4;
          }
        } else if (mat instanceof THREE.MeshBasicMaterial) {
          if (b.hitFlash > 0) {
            mat.color.setRGB(1.85, 1.85, 1.85);
          } else if (b.stunTimer > 0) {
            mat.color.setHex(0x94a3b8);
          } else {
            mat.color.setHex(0xffffff);
          }
        } else if (mat instanceof THREE.ShaderMaterial && mat.uniforms?.uFlash) {
          mat.uniforms.uFlash.value = b.hitFlash > 0 ? 1.0 : 0.0;
        }
      }
    }

    // 13. Boss Telegraphs
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      tg.timer += dt;
      const prog = Math.min(1, tg.timer / tg.duration);
      tg.outerRing.rotation.z += dt * 2.2;
      const fillRadius = Math.max(0.02, prog * tg.radius);
      tg.fillDisc.scale.set(fillRadius, fillRadius, 1);
      if (prog >= 1) {
        this.scene.remove(tg.outerRing);
        this.scene.remove(tg.fillDisc);
        disposeVfxObject(tg.outerRing);
        disposeVfxObject(tg.fillDisc);
        this.telegraphs.splice(i, 1);

        sfx.playHeavySlam();
        this.spawnShockwave(tg.x, tg.z, tg.radius * 1.25, 0xff4422);
        this.spawnImpactDecal(tg.x, tg.z, tg.radius * 0.95, 0xff4422);
        this.spawnDebrisBurst(tg.x, 0.6, tg.z, 0xff5a26, 10);
        this.flipbookExplosions.spawnExplosion(tg.x, 1.2, tg.z, tg.radius * 1.45, 0xff5a26, 0.44);
        this.glowBursts.emitBurst(tg.x, 0.8, tg.z, 0xff5a26, 14, {
          speedMin: 4,
          speedMax: 13,
          sizeMin: 0.75,
          sizeMax: 1.45,
        });
        if (this.heroInvuln <= 0 && Math.hypot(this.heroX - tg.x, this.heroZ - tg.z) <= tg.radius) {
          this.heroHp = Math.max(0, this.heroHp - 18);
          this.heroInvuln = 0.7;
          this.triggerShake(0.28, 0.7);
          this.addPop(this.heroX, 2.8, this.heroZ, '-18 闪避!', '#ff6b6b', 1.1);
          if (this.heroHp <= 0) {
            this.triggerDefeat();
            return;
          }
        }
      }
    }

    // 14. Debris & XP Crystals
    for (let i = 0; i < MAX_DEBRIS; i++) {
      const d = this.debris[i];
      if (!d.alive) continue;
      d.life += dt;
      if (d.life >= d.maxLife) {
        d.alive = false;
        continue;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      d.vy -= 24 * dt;
      if (d.y < 0.12) {
        d.y = 0.12;
        d.vy = Math.abs(d.vy) * 0.35;
        d.vx *= 0.7;
        d.vz *= 0.7;
      }
      d.rx += d.vrx * dt;
      d.ry += d.vry * dt;
    }

    const magnetRadius = (9.5 + this.level * 0.45) * (1 + this.appliedMetaBonuses.xpPickupBonus);
    for (let i = 0; i < MAX_XP; i++) {
      const g = this.xpGems[i];
      if (!g.alive) continue;
      g.life += dt;

      if (g.kind === 'seed') {
        // 「青木灵丹」 stays pulsing in place waiting for Thunder/Fire detonation!
        if (g.life > SEED_BLOOM_CONFIG.seedDurationSec) {
          g.alive = false;
        }
        continue;
      }

      if (g.life > 16) {
        g.alive = false;
        continue;
      }

      const dx = this.heroX - g.x;
      const dz = this.heroZ - g.z;
      const dist = Math.hypot(dx, dz);
      if (g.kind === 'orb') {
        g.magnetized = true;
      } else if (dist < magnetRadius) {
        g.magnetized = true;
      }

      if (g.magnetized) {
        const speed = g.kind === 'orb' ? 30 : 26;
        g.x += (dx / Math.max(0.1, dist)) * speed * dt;
        g.z += (dz / Math.max(0.1, dist)) * speed * dt;
        g.y += (1.0 - g.y) * 10 * dt;
        if (dist < (g.kind === 'orb' ? 1.25 : 1.1)) {
          g.alive = false;
          sfx.playXpPickup();
          if (g.kind === 'orb') {
            this.addUltimateChargeInternal(3.5);
            for (const sl of this.spellSlots) {
              if (sl.unlocked && sl.cooldownLeft > 0.25) {
                sl.cooldownLeft = Math.max(0.25, sl.cooldownLeft - 0.12);
              }
            }
          }
          if (g.value > 0) this.gainXp(g.value);
        }
      } else {
        g.x += g.vx * dt;
        g.z += g.vz * dt;
        g.vx *= Math.exp(-5 * dt);
        g.vz *= Math.exp(-5 * dt);
        g.y += g.vy * dt;
        g.vy -= 22 * dt;
        if (g.y < 0.28) {
          g.y = 0.28;
          g.vy = 0;
        }
      }
    }

    for (let i = this.pops.length - 1; i >= 0; i--) {
      const pop = this.pops[i];
      pop.life += dt;
      pop.worldY += pop.vy * dt;
      if (pop.life >= pop.maxLife) this.pops.splice(i, 1);
    }

    // 15. Zero-GC Pooled Glow Particles, Slash Arcs, Flipbook Explosions, Sword Ribbons, Beams & Shockwaves
    this.minionIceMat.uniforms.uTime.value = this.elapsed;
    this.glowBursts.update(dt);
    this.slashArcs.update(dt);
    this.flipbookExplosions.update(dt, this.camera.quaternion);
    this.swordRibbons.update(dt);
    this.castSeals.update(dt);
    this.beamPool.update(dt);
    this.shockwavePool.update(dt);
    this.portalVisual.update(dt);
  }

  /** Round 14: Guardian Spirit Beast 3D Companion follow & signature active skill cadence! */
  private updateSpiritBeast(dt: number): void {
    this.beastVisual.update(dt, this.heroX, this.heroZ);
    const beastId = this.appliedMetaBonuses.primaryBeastId;
    if (!beastId) return;

    if (this.beastReadyFlashLeft > 0) {
      this.beastReadyFlashLeft = Math.max(0, this.beastReadyFlashLeft - dt);
    }
    this.beastCooldownLeft -= dt;
    if (this.beastCooldownLeft > 0) return;

    const spec = BEAST_SPECS[beastId];
    const star = Math.max(1, this.appliedMetaBonuses.primaryBeastStar);
    const starScale = 1 + (star - 1) * 0.22;
    this.beastCooldownLeft = Math.max(3.5, spec.activeIntervalSec * (1 - (star - 1) * 0.06));
    this.beastReadyFlashLeft = 0.75;
    this.beastVisual.triggerCastPulse();
    this.beastVisual.getWorldPosition(this.beastPosScratch);

    const bx = this.beastPosScratch.x;
    const bz = this.beastPosScratch.z;
    const baseDmg = Math.round((62 + this.level * 15) * this.getEffectiveDamageMult() * starScale);
    const nearest = this.findNearestEnemy(this.heroX, this.heroZ, 26);
    const tx = nearest ? nearest.x : Math.min(20, this.heroX + 10);
    const tz = nearest ? nearest.z : this.heroZ;

    if (beastId === 'ice_tiger') {
      this.elementalField.paintCircle('water', tx, tz, 5.6, 1.0);
      this.spawnShockwave(tx, tz, 6.2, 0x38bdf8);
      this.beamPool.spawnTether(bx, 2.0, bz, tx, 1.2, tz, 0x67e8f9, 1.2, 0.36, 0.32);
      this.minionGrid.queryRadius(tx, tz, 6.2, (i) => {
        const m = this.minions[i];
        if (m.alive && !m.dying && Math.hypot(m.x - tx, m.z - tz) <= 6.2) {
          this.damageMinion(i, baseDmg, 'water', 4.5, 2.0, []);
        }
      });
      if (this.boss && this.boss.alive && Math.hypot(this.boss.x - tx, this.boss.z - tz) <= 8.5) {
        this.damageBoss(Math.round(baseDmg * 1.45), 'water', 0, STRONG_GAUGE_UNITS * 1.6, true);
      }
      this.addPop(bx, 3.2, bz, `${spec.icon} ${spec.name} · ${spec.activeName}!`, spec.accent, 1.15, 'synergy');
    } else if (beastId === 'thunder_roc') {
      this.execLightningChain({
        originX: bx,
        originZ: bz,
        maxTargets: 4 + Math.min(3, star - 1),
        damage: Math.round(baseDmg * 1.15),
        element: 'thunder',
        colorHex: 0xc084fc,
        range: 24,
        level: Math.max(2, star),
        branchCount: 2,
      });
      this.addPop(bx, 3.2, bz, `${spec.icon} ${spec.name} · ${spec.activeName}!`, spec.accent, 1.15, 'synergy');
    } else if (beastId === 'flame_phoenix') {
      this.elementalField.paintCircle('fire', tx, tz, 5.2, 1.0);
      this.spawnShockwave(tx, tz, 6.6, 0xf97316);
      this.flipbookExplosions.spawnExplosion(tx, 1.3, tz, 5.8, 0xff6b2c, 0.42);
      this.gateHp = Math.min(this.gateMaxHp, this.gateHp + Math.max(1, Math.round(this.gateMaxHp * 0.04)));
      this.minionGrid.queryRadius(tx, tz, 6.4, (i) => {
        const m = this.minions[i];
        if (m.alive && !m.dying && Math.hypot(m.x - tx, m.z - tz) <= 6.4) {
          this.damageMinion(i, Math.round(baseDmg * 1.1), 'fire', 5.2, 2.4, []);
        }
      });
      if (this.boss && this.boss.alive && Math.hypot(this.boss.x - tx, this.boss.z - tz) <= 8.5) {
        this.damageBoss(Math.round(baseDmg * 1.3), 'fire', 0, STRONG_GAUGE_UNITS, true);
      }
      this.addPop(bx, 3.2, bz, `${spec.icon} ${spec.name} · 护阵回春 +4%!`, spec.accent, 1.15, 'synergy');
    } else if (beastId === 'wood_tortoise') {
      this.elementalField.paintCircle('wood', tx, tz, 5.2, 0.95);
      this.spawnShockwave(tx, tz, 5.6, 0x4ade80);
      this.spawnBloomSeed(tx - 1.4, tz + 1.1);
      this.spawnBloomSeed(tx + 1.4, tz - 1.1);
      this.minionGrid.queryRadius(tx, tz, 5.6, (i) => {
        const m = this.minions[i];
        if (m.alive && !m.dying && Math.hypot(m.x - tx, m.z - tz) <= 5.6) {
          this.damageMinion(i, Math.round(baseDmg * 0.85), 'wood', 3.0, 1.4, []);
        }
      });
      this.addPop(bx, 3.2, bz, `${spec.icon} ${spec.name} · 催生双灵丹!`, spec.accent, 1.15, 'synergy');
    }
  }

  private getActiveBeastHud(): ActiveBeastHud | null {
    const beastId = this.appliedMetaBonuses.primaryBeastId;
    if (!beastId) return null;
    const spec = BEAST_SPECS[beastId];
    const star = Math.max(1, this.appliedMetaBonuses.primaryBeastStar);
    const maxCd = Math.max(3.5, spec.activeIntervalSec * (1 - (star - 1) * 0.06));
    return {
      id: beastId,
      name: spec.name,
      icon: spec.icon,
      star,
      cooldownRatio: Math.max(0, Math.min(1, this.beastCooldownLeft / maxCd)),
      readyFlash: this.beastReadyFlashLeft > 0,
    };
  }

  /** DOC-06 §2.2: 6-Realm Double-Edged Terrain Causal Mechanics (0 extra DrawCalls!). */
  private updateStageTerrainMechanic(
    dt: number,
    mechanic: 'none' | 'lava_fissures' | 'glacier_surge' | 'venom_mist' | 'ancient_swords' | 'tribulation_bolts'
  ): void {
    if (mechanic === 'none') return;
    this.terrainTimer -= dt;
    if (this.terrainTimer > 0) return;

    const spec = TERRAIN_MECHANIC_SPECS[mechanic];
    this.terrainTimer = spec.intervalSec;
    if (!this.terrainAnnounced) {
      this.terrainAnnounced = true;
      this.events.onToast(spec.announceText);
    }

    if (mechanic === 'lava_fissures') {
      for (let k = 0; k < 2; k++) {
        const fx = -2 + k * 9 + (Math.random() - 0.5) * 4;
        const fz = (Math.random() - 0.5) * 12;
        this.elementalField.paintCircle('fire', fx, fz, spec.fieldRadius, spec.fieldStrength);
        this.spawnShockwave(fx, fz, spec.fieldRadius * 1.15, spec.accentHex);
        this.flipbookExplosions.spawnExplosion(fx, 1.0, fz, 3.6, spec.accentHex, 0.36);
      }
      this.addPop(3, 3.4, 0, '🌋 地火裂隙喷涌 · 飞剑穿火附魔!', spec.accentCss, 1.14, 'synergy');
    } else if (mechanic === 'glacier_surge') {
      const zBand = (Math.random() - 0.5) * 10;
      for (let k = 0; k < 3; k++) {
        const ix = -4 + k * 8;
        this.elementalField.paintCircle('water', ix, zBand, spec.fieldRadius, spec.fieldStrength);
        this.spawnShockwave(ix, zBand, spec.fieldRadius, spec.accentHex);
      }
      this.addPop(4, 3.4, zBand, '🧊 极寒罡风铺冰 · 引雷超导!', spec.accentCss, 1.14, 'synergy');
    } else if (mechanic === 'venom_mist') {
      for (let k = 0; k < 2; k++) {
        const vx = 2 + k * 8 + (Math.random() - 0.5) * 4;
        const vz = (Math.random() - 0.5) * 11;
        this.elementalField.paintCircle('wood', vx, vz, spec.fieldRadius, spec.fieldStrength);
        this.spawnShockwave(vx, vz, spec.fieldRadius, spec.accentHex);
      }
      this.addPop(6, 3.4, 0, '🌿 万毒灵瘴涌动 · 水凝灵丹 / 火焚毒林!', spec.accentCss, 1.14, 'synergy');
    } else if (mechanic === 'ancient_swords') {
      const cx = 4;
      const cz = 0;
      this.castSeals.spawnVerticalHalo(cx, 2.2, cz, Math.PI * 0.5, 4.6, spec.accentHex, 0.52);
      this.spawnShockwave(cx, cz, 5.4, spec.accentHex);
      const swDmg = Math.round((48 + this.level * 12) * this.getEffectiveDamageMult());
      for (let k = 0; k < 5; k++) {
        const ang = (k / 5) * Math.PI * 2;
        this.spawnProjectile({
          x: cx + Math.cos(ang) * 1.2,
          z: cz + Math.sin(ang) * 1.2,
          vx: Math.cos(ang) * 32,
          vz: Math.sin(ang) * 32,
          damage: swDmg,
          element: 'metal',
          pierce: 4,
          scale: 1.12,
          colorHex: spec.accentHex,
          trajectory: 'seek_chain',
          isChild: true,
        });
      }
      this.addPop(cx, 3.8, cz, '🗡️ 古剑碑共鸣 · 召唤 5 柄追踪灵剑!', spec.accentCss, 1.18, 'synergy');
    } else if (mechanic === 'tribulation_bolts') {
      const boltDmg = Math.round((72 + this.level * 16) * this.getEffectiveDamageMult());
      for (let k = 0; k < 3; k++) {
        const bx = -2 + k * 8 + (Math.random() - 0.5) * 4;
        const bz = (Math.random() - 0.5) * 12;
        this.elementalField.paintCircle('thunder', bx, bz, spec.fieldRadius, spec.fieldStrength);
        this.strikeSkyLightning(bx, bz, boltDmg);
        const rx = this.elementalField.tryTriggerFieldReaction(bx, bz, 'thunder', spec.fieldRadius);
        if (rx) this.enqueueDeferredCausal(rx, boltDmg, 'thunder');
      }
      this.addPop(6, 3.8, 0, '🌩️ 归墟天劫紫雷劈落 · 引爆全场灵脉!', spec.accentCss, 1.2, 'synergy');
    }
  }

  /** Spawns any of the 8 DOC-06 Dynamic Battlefield Encounters reusing pooled visuals (0 new DC!). */
  private spawnEncounter(encounterId: DynamicEncounterId, x: number, z: number): void {
    const spec = getEncounterSpec(encounterId);
    const ex = Math.max(-14, Math.min(19, x));
    const ez = Math.max(-9, Math.min(9, z));
    const isInstantPickup = encounterId === 'elite_chest' || encounterId === 'golden_bounty_imp';
    const mesh = isInstantPickup ? buildTreasureChestMesh() : buildQiNodeMesh(spec.captureRadius);
    mesh.position.set(ex, 0, ez);
    this.scene.add(mesh);

    this.castSeals.spawnSeal(ex, ez, spec.captureRadius * 1.25, spec.colorHex, 0.45);
    this.spawnShockwave(ex, ez, spec.captureRadius * 1.35, spec.colorHex);
    feelTelemetry.recordEncounter(encounterId, 'spawn');

    this.fieldEvents.push({
      kind: isInstantPickup ? 'chest' : 'qi_node',
      encounterId,
      x: encounterId === 'golden_bounty_imp' ? 18.5 : ex,
      z: ez,
      vx: encounterId === 'golden_bounty_imp' ? -2.7 : 0,
      vz: 0,
      radius: spec.captureRadius,
      captureSec: spec.captureSec,
      progress: 0,
      timeLeft: spec.durationSec,
      maxTime: spec.durationSec,
      engaged: false,
      mesh,
    });
    this.addPop(ex, 3.6, ez, `${spec.icon} ${spec.name}降临!`, spec.accent, 1.22, 'synergy');
    this.events.onToast(spec.promptText);
  }

  private spawnTreasureChest(x: number, z: number): void {
    this.spawnEncounter('elite_chest', x, z);
  }

  private updateFieldEvents(dt: number): void {
    for (let i = this.fieldEvents.length - 1; i >= 0; i--) {
      const fe = this.fieldEvents[i];
      fe.timeLeft -= dt;

      if (fe.encounterId === 'golden_bounty_imp') {
        fe.x += (fe.vx ?? -2.7) * dt;
        fe.z = Math.max(-9.5, Math.min(9.5, fe.z + Math.sin(this.elapsed * 3.2 + i) * 3.4 * dt));
        fe.mesh.position.set(fe.x, 0, fe.z);
        if (fe.x < -17) fe.timeLeft = 0;
      }

      const dist = Math.hypot(this.heroX - fe.x, this.heroZ - fe.z);
      const spec = getEncounterSpec(fe.encounterId);
      const isPickup = fe.kind === 'chest';

      if (!isPickup) {
        if (dist <= fe.radius + 0.4) {
          if (!fe.engaged) {
            fe.engaged = true;
            feelTelemetry.recordEncounter(fe.encounterId, 'engage');
          }
          fe.progress = Math.min(1, fe.progress + dt / Math.max(0.15, fe.captureSec));
          if (Math.random() < dt * 8) {
            this.glowBursts.emitRisingQi(fe.x, fe.z, fe.radius * 0.7, spec.colorHex, 2);
          }
        }
        updateQiNodeMesh(fe.mesh, fe.radius, fe.progress, this.elapsed, dt);

        if (fe.progress >= 1) {
          this.scene.remove(fe.mesh);
          disposeVfxObject(fe.mesh);
          this.fieldEvents.splice(i, 1);
          this.resolveEncounterCompletion(fe);
          continue;
        }
      } else {
        updateTreasureChestMesh(fe.mesh, this.elapsed, dt);
        if (dist <= fe.radius + 0.3) {
          if (!fe.engaged) {
            fe.engaged = true;
            feelTelemetry.recordEncounter(fe.encounterId, 'engage');
          }
          this.scene.remove(fe.mesh);
          disposeVfxObject(fe.mesh);
          this.fieldEvents.splice(i, 1);
          this.resolveEncounterCompletion(fe);
          if (this.paused) return;
          continue;
        }
      }

      if (fe.timeLeft <= 0) {
        this.scene.remove(fe.mesh);
        disposeVfxObject(fe.mesh);
        this.fieldEvents.splice(i, 1);
      }
    }
  }

  private resolveEncounterCompletion(fe: ActiveFieldEvent): void {
    const spec = getEncounterSpec(fe.encounterId);
    feelTelemetry.recordEncounter(fe.encounterId, 'complete');
    sfx.playChestPickup();
    sfx.playBreakthrough();
    platform.vibrate('medium');
    this.spawnShockwave(fe.x, fe.z, 7.6, spec.colorHex);
    this.glowBursts.emitRisingQi(fe.x, fe.z, 3.6, spec.colorHex, 20);

    switch (fe.encounterId) {
      case 'qi_node': {
        this.addUltimateChargeInternal(45);
        this.heroHp = Math.min(this.heroMaxHp, this.heroHp + 20);
        this.gateHp = Math.min(this.gateMaxHp, this.gateHp + 15);
        for (let k = 0; k < 12; k++) {
          this.spawnXpGem(fe.x + (Math.random() - 0.5) * 3.5, fe.z + (Math.random() - 0.5) * 3.5, 3);
        }
        this.addPop(fe.x, 3.6, fe.z, '⛩️ 聚灵圆满！剑心+45% · 气血+20!', '#fde047', 1.32, 'boss_counter');
        break;
      }
      case 'elite_chest': {
        this.addUltimateChargeInternal(18);
        this.addPop(fe.x, 3.4, fe.z, '🎁 启封仙宝灵匣 · 免费悟道突破!', '#fde047', 1.3, 'boss_counter');
        this.openLevelUpWithJackpot('🎁 仙宝灵匣奇遇', true);
        break;
      }
      case 'ancient_sword_stele': {
        if (!this.towerSealed) {
          this.deployTowerAt('sword_monolith', fe.x, fe.z);
        }
        this.spawnSkySwordRainEffect({
          x: Math.min(18, fe.x + 6),
          z: fe.z,
          radius: 6.2,
          count: 10,
          damage: Math.round((68 + this.level * 15) * this.getEffectiveDamageMult()),
          element: 'metal',
          primaryHex: 0x67e8f9,
          secondaryHex: 0xfde047,
          triggers: ['on_kill_explode'],
        });
        this.addPop(fe.x, 3.6, fe.z, '🗡️ 唤醒上古剑碑 · 剑塔助阵 + 剑雨!', '#67e8f9', 1.3, 'boss_counter');
        break;
      }
      case 'demon_altar': {
        sectMeta.grantStones(20);
        this.spawnMinion(Math.min(20, fe.x + 3.0), fe.z, true);
        this.addPop(fe.x, 3.6, fe.z, '🗿 解封古妖将 (+20 灵石 · 斩杀掉灵匣!)', '#fb7185', 1.3, 'boss_counter');
        break;
      }
      case 'spirit_spring': {
        this.heroHp = Math.min(this.heroMaxHp, this.heroHp + Math.round(this.heroMaxHp * 0.25));
        this.gateHp = Math.min(this.gateMaxHp, this.gateHp + Math.round(this.gateMaxHp * 0.25));
        this.elementalField.paintCircle('water', fe.x, fe.z, 6.5, 1.0);
        this.addPop(fe.x, 3.6, fe.z, '💧 护山灵泉回元 +25% · 铺开冰水脉!', '#34d399', 1.3, 'boss_counter');
        break;
      }
      case 'thunder_pylon': {
        this.thunderPylonHasteLeft = 12.0;
        const tDmg = Math.round((75 + this.level * 16) * this.getEffectiveDamageMult());
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2;
          this.strikeSkyLightning(fe.x + Math.cos(ang) * 4.5, fe.z + Math.sin(ang) * 4.5, tDmg);
        }
        this.addPop(fe.x, 3.6, fe.z, '⚡ 九霄雷桩引雷 · 12 秒施法急速!', '#c084fc', 1.3, 'boss_counter');
        break;
      }
      case 'golden_bounty_imp': {
        sectMeta.grantStones(35);
        this.spawnReactionOrbs(fe.x, fe.z, 4);
        this.addPop(fe.x, 3.6, fe.z, '🦝 截杀金光运宝妖！+35 灵石 + 灵珠!', '#facc15', 1.34, 'boss_counter');
        break;
      }
      case 'realm_rift': {
        artifactStore.grantBlueprints(1);
        this.addUltimateChargeInternal(100);
        for (let k = 0; k < 18; k++) {
          this.spawnXpGem(fe.x + (Math.random() - 0.5) * 4.5, fe.z + (Math.random() - 0.5) * 4.5, 4);
        }
        this.addPop(fe.x, 3.8, fe.z, '🌀 黄金财宝裂隙！法宝图纸 +1 · 剑心满盈!', '#e879f9', 1.38, 'boss_counter');
        this.events.onToast('🌀 收获罕见【黄金财宝裂隙】：法宝图纸 +1、太极剑心直接满盈！');
        break;
      }
    }
  }

  private getActiveEncounterHud(): ActiveEncounterHud | null {
    if (this.fieldEvents.length === 0) return null;
    const pickup = this.fieldEvents.find((f) => f.kind === 'chest');
    const target = pickup ?? this.fieldEvents[0];
    const spec = getEncounterSpec(target.encounterId);
    return {
      id: target.encounterId,
      name: spec.name,
      icon: spec.icon,
      label: target.progress > 0.02 ? `${spec.icon} 正在引动${spec.name}...` : spec.promptText,
      progress: target.kind === 'chest' ? 1 : target.progress,
      timeLeft: Math.ceil(target.timeLeft),
      accent: spec.accent,
    };
  }

  private getActiveFieldEventHud(): FieldEventHud | null {
    const enc = this.getActiveEncounterHud();
    if (!enc) return null;
    return {
      kind: enc.id === 'elite_chest' || enc.id === 'golden_bounty_imp' ? 'chest' : 'qi_node',
      label: enc.label,
      progress: enc.progress,
      timeLeft: enc.timeLeft,
    };
  }

  private spawnBossTelegraph(x: number, z: number, radius: number): void {
    const { outerRing, fillDisc } = buildBossTelegraphRings(radius);
    outerRing.position.set(x, 0.09, z);
    fillDisc.position.set(x, 0.07, z);
    this.scene.add(outerRing);
    this.scene.add(fillDisc);

    this.telegraphs.push({ x, z, radius, timer: 0, duration: 1.35, outerRing, fillDisc });
  }

  private spawnDashGhost(): void {
    const dashHex = this.dashElement ? ELEMENT_META[this.dashElement].colorHex : 0x7ef9ff;
    this.dashGhosts.spawn(
      this.heroX,
      1.0,
      this.heroZ,
      dashHex,
      0.28,
      Math.atan2(this.dashDirZ, this.dashDirX),
      1.0
    );
    this.glowBursts.emitTrail(this.heroX, 1.0, this.heroZ, dashHex, 1.45);
  }

  /** Rune Affix 「护山玄盾」: completely absorbs the first N gate hits with golden shockwave & knockback! */
  private tryAbsorbGateHitWithShield(z: number): boolean {
    if (this.gateShieldBlocksLeft <= 0) return false;
    this.gateShieldBlocksLeft -= 1;
    this.gateFlash = 0.4;
    sfx.playShieldBreak();
    this.spawnShockwave(ARENA_BOUNDS.gateX + 1.2, z, 6.2, 0x34d399);
    this.glowBursts.emitBurst(ARENA_BOUNDS.gateX + 1.0, 1.4, z, 0x34d399, 14, {
      speedMin: 4,
      speedMax: 12,
      sizeMin: 0.8,
      sizeMax: 1.5,
    });
    this.addPop(
      ARENA_BOUNDS.gateX + 2.2,
      3.4,
      z,
      `🛡️ 护山玄盾免疫！（余 ${this.gateShieldBlocksLeft} 次）`,
      '#34d399',
      1.22,
      'synergy'
    );
    return true;
  }

  private triggerDefeat(): void {
    if (this.ended) return;
    this.ended = true;
    this.paused = true;
    // Free-entry Sword Tower defeat does not award main-stage consolation stones or pollute bestWave
    let totalEarned = 0;
    if (this.runMode === 'weekly_trial') {
      const elapsedSec = Math.max(1, this.elapsed - this.runStartElapsed);
      const wRes = dungeonStore.recordWeeklyTrialCompletion(elapsedSec, this.maxCausalComboThisRun, false);
      totalEarned = wRes.stonesGained;
    } else if (this.runMode === 'stage') {
      const runRes = sectMeta.recordRun(
        this.kills,
        this.wave,
        this.bossKillsThisRun,
        this.maxCausalComboThisRun
      );
      const bonusStones = Math.round(runRes.earnedStones * this.appliedMetaBonuses.stoneGainBonus);
      if (bonusStones > 0) {
        sectMeta.grantStones(bonusStones);
      }
      totalEarned = runRes.earnedStones + bonusStones;
    }
    compendium.flush();
    platform.setKeepScreenOn(false);
    const bossPct =
      this.boss && this.boss.alive
        ? Math.round((this.boss.hp / Math.max(1, this.boss.maxHp)) * 1000) / 10
        : this.lastBossCtx.bossHpPctLeft !== undefined
          ? Math.round(this.lastBossCtx.bossHpPctLeft * 1000) / 10
          : null;
    // Single-source stage_end BI emission inside feelTelemetry.finishRun (prevents duplicate stage_end!)
    feelTelemetry.finishRun('lose', {
      wave: this.wave,
      bossHpPctLeft: bossPct,
      avgFps: this.perfStats.fps,
      p99Ms: this.perfStats.p99FrameMs,
      kills: this.kills,
      maxCausalCombo: this.maxCausalComboThisRun,
      stageIdOverride:
        this.runMode === 'tower'
          ? `dungeon_tower_${this.towerFloor}`
          : this.runMode === 'mine'
            ? 'dungeon_mine'
            : this.runMode === 'boss_trial'
              ? 'dungeon_boss_trial'
              : this.runMode === 'weekly_trial'
                ? `dungeon_weekly_${this.weeklySpec?.weekKey ?? 'cur'}`
                : this.currentStageId,
    });
    this.pushHud();
    this.events.onGameOver(
      this.kills,
      this.wave,
      this.getRealmName(),
      this.bossKillsThisRun,
      this.maxCausalComboThisRun,
      totalEarned
    );
  }

  private syncInstancedVisuals(): void {
    // 1. Minions, Shadows & Fast 8-Face Ice Cages — Compact Packing + Inline 16-Float Matrices (0 Object3D overhead!)
    const uvArr = this.minionUvOffsets;
    const tintArr = this.minionTints;
    const flashArr = this.minionFlashes;
    const squashArr = this.minionSquashes;
    const spriteMatArr = this.minionSpriteMesh.instanceMatrix.array;
    const shadowMatArr = this.minionShadowMesh.instanceMatrix.array;
    const iceMatArr = this.minionIceMesh.instanceMatrix.array;
    const burnBlink = Math.floor(this.elapsed * 12) % 2 === 0;
    const poisonBlink = Math.floor(this.elapsed * 8) % 2 === 0;

    let activeMinions = 0;
    let activeIce = 0;
    for (let i = 0; i < MAX_MINIONS; i++) {
      const m = this.minions[i];
      if (!m.alive) continue;

      const slot = activeMinions++;
      const s2 = slot * 2;
      const s3 = slot * 3;
      const jitterX = m.shockTimer > 0 ? (Math.random() - 0.5) * 0.28 : 0;
      const bounceY = m.y === 0 && m.freezeTimer <= 0 ? Math.abs(Math.sin(this.elapsed * 9.5 + i)) * 0.16 : 0;
      const baseSize = m.scale * 2.55;
      const wScale = baseSize * (m.squash < 0.8 ? 1.45 : 1.0);
      const hScale = baseSize * m.squash;
      const rollAngle = m.dying
        ? m.rotX
        : m.freezeTimer > 0
          ? 0
          : Math.sin(this.elapsed * 9.5 + i) * 0.085;

      writeMatrixZ(spriteMatArr, slot, m.x + jitterX, m.y + bounceY, m.z, rollAngle, 1, 1, 1);

      uvArr[s2] = m.uvOffsetX;
      uvArr[s2 + 1] = m.uvOffsetY;
      squashArr[s2] = wScale;
      squashArr[s2 + 1] = hScale;

      flashArr[slot] = m.hitFlash > 0 ? 1.0 : m.freezeTimer > 0 ? -1.0 : 0.0;

      if (m.burnTimer > 0 && burnBlink) {
        tintArr[s3] = 1.28;
        tintArr[s3 + 1] = 0.65;
        tintArr[s3 + 2] = 0.34;
      } else if (m.poisonTimer > 0 && poisonBlink) {
        tintArr[s3] = 0.55;
        tintArr[s3 + 1] = 1.24;
        tintArr[s3 + 2] = 0.62;
      } else if (m.isElite) {
        tintArr[s3] = 1.32;
        tintArr[s3 + 1] = 1.12;
        tintArr[s3 + 2] = 0.55;
      } else {
        tintArr[s3] = 1.0;
        tintArr[s3 + 1] = 1.0;
        tintArr[s3 + 2] = 1.0;
      }

      const shScale = m.scale * Math.max(0.35, 1 - m.y * 0.12) * 1.15;
      writeMatrixScaleOnly(shadowMatArr, slot, m.x, 0.04, m.z, shScale);

      if (m.freezeTimer > 0 && !m.dying) {
        writeMatrixY(
          iceMatArr,
          activeIce++,
          m.x,
          m.y + 0.68 * m.scale,
          m.z,
          i + this.elapsed * 0.6,
          m.scale * 1.12,
          m.scale * 1.35,
          m.scale * 1.12
        );
      }
    }

    this.minionSpriteMesh.count = activeMinions;
    this.minionShadowMesh.count = activeMinions;
    if (activeMinions > 0 || this.prevMinionCount !== 0) {
      this.minionSpriteMesh.instanceMatrix.needsUpdate = true;
      this.minionUvAttr.needsUpdate = true;
      this.minionTintAttr.needsUpdate = true;
      this.minionFlashAttr.needsUpdate = true;
      this.minionSquashAttr.needsUpdate = true;
      this.minionShadowMesh.instanceMatrix.needsUpdate = true;
    }
    this.prevMinionCount = activeMinions;

    this.minionIceMesh.count = activeIce;
    if (activeIce > 0 || this.prevIceCount !== 0) {
      this.minionIceMesh.instanceMatrix.needsUpdate = true;
    }
    this.prevIceCount = activeIce;

    // 2. Debris Shards — Compact Packing
    const debrisMatArr = this.debrisMesh.instanceMatrix.array;
    let activeDebris = 0;
    for (let i = 0; i < MAX_DEBRIS; i++) {
      const d = this.debris[i];
      if (!d.alive) continue;
      const slot = activeDebris++;
      const s = d.scale * (1 - d.life / d.maxLife);
      writeMatrixXY(debrisMatArr, slot, d.x, d.y, d.z, d.rx, d.ry, s);
      this.debrisMesh.setColorAt(slot, d.color);
    }
    this.debrisMesh.count = activeDebris;
    if (activeDebris > 0 || this.prevDebrisCount !== 0) {
      this.debrisMesh.instanceMatrix.needsUpdate = true;
      if (this.debrisMesh.instanceColor) this.debrisMesh.instanceColor.needsUpdate = true;
    }
    this.prevDebrisCount = activeDebris;

    // 3. XP Gems, Golden 「天道灵珠」 Orbs & Emerald 「青木灵丹」 Seeds — Compact Packing (0 new DC!)
    const xpMatArr = this.xpMesh.instanceMatrix.array;
    let activeXp = 0;
    for (let i = 0; i < MAX_XP; i++) {
      const g = this.xpGems[i];
      if (!g.alive) continue;
      const slot = activeXp++;
      if (g.kind === 'seed') {
        const pulse = 1.32 + Math.sin(this.elapsed * 7.5 + i) * 0.14;
        writeMatrixY(
          xpMatArr,
          slot,
          g.x,
          g.y + Math.sin(this.elapsed * 4.5 + i) * 0.12,
          g.z,
          this.elapsed * 2.2 + i,
          pulse,
          pulse * 1.15,
          pulse
        );
        this.xpMesh.setColorAt(slot, XP_COLOR_SEED);
      } else if (g.kind === 'orb') {
        writeMatrixY(
          xpMatArr,
          slot,
          g.x,
          g.y + Math.sin(this.elapsed * 9 + i) * 0.1,
          g.z,
          this.elapsed * 6 + i,
          1.15,
          1.35,
          1.15
        );
        this.xpMesh.setColorAt(slot, XP_COLOR_ORB);
      } else {
        writeMatrixY(
          xpMatArr,
          slot,
          g.x,
          g.y + Math.sin(this.elapsed * 6 + i) * 0.1,
          g.z,
          this.elapsed * 3 + i,
          0.88,
          1.25,
          0.88
        );
        this.xpMesh.setColorAt(slot, XP_COLOR_NORMAL);
      }
    }
    this.xpMesh.count = activeXp;
    if (activeXp > 0 || this.prevXpCount !== 0) {
      this.xpMesh.instanceMatrix.needsUpdate = true;
      if (this.xpMesh.instanceColor) this.xpMesh.instanceColor.needsUpdate = true;
    }
    this.prevXpCount = activeXp;

    // 4. Flying Swords & Seek-Chain Projectiles — Compact Packing
    const projMatArr = this.projMesh.instanceMatrix.array;
    let activeProj = 0;
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const p = this.projectiles[i];
      if (!p.alive) continue;
      const slot = activeProj++;
      const rotY = p.trajectory === 'boomerang' && p.returning ? this.elapsed * 22 + i : -Math.atan2(p.vz, p.vx);
      const swordVisScale = p.scale * 1.32;
      writeMatrixY(projMatArr, slot, p.x, p.y, p.z, rotY, swordVisScale, swordVisScale, swordVisScale);
      this.projMesh.setColorAt(slot, p.color);
    }
    this.projMesh.count = activeProj;
    if (activeProj > 0 || this.prevProjCount !== 0) {
      this.projMesh.instanceMatrix.needsUpdate = true;
      if (this.projMesh.instanceColor) this.projMesh.instanceColor.needsUpdate = true;
    }
    this.prevProjCount = activeProj;
  }

  private updateCamera(dt: number): void {
    const targetX = this.baseCamPos.x + (this.heroX + 8) * 0.18;
    const targetZ = this.baseCamPos.z + this.heroZ * 0.14;
    this.camera.position.x += (targetX - this.camera.position.x) * Math.min(1, dt * 4);
    this.camera.position.y += (this.baseCamPos.y - this.camera.position.y) * Math.min(1, dt * 4);
    this.camera.position.z += (targetZ - this.camera.position.z) * Math.min(1, dt * 4);

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeTimer * 2.5;
      this.camera.position.x += (Math.random() - 0.5) * this.shakeMag * Math.min(1, decay);
      this.camera.position.z += (Math.random() - 0.5) * this.shakeMag * Math.min(1, decay);
    }

    this.camera.lookAt(this.camLookAt.x + (this.heroX + 8) * 0.12, 0.2, this.heroZ * 0.08);
  }

  private renderHudOverlay(): void {
    const ctx = this.hudCtx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.viewW, this.viewH);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    const normalItems = this.hudNormalItems;
    const pillItems = this.hudPillItems;
    normalItems.length = 0;
    pillItems.length = 0;

    const popCap = this.vfxBudget.getState().popPerFrameCap;
    const popCount = this.pops.length;
    let poolCursor = 0;
    for (let i = 0; i < popCount; i++) {
      const pop = this.pops[i];
      this.projVec.set(pop.worldX, pop.worldY, pop.worldZ).project(this.camera);
      if (this.projVec.z > 1) continue;
      const sx = (this.projVec.x * 0.5 + 0.5) * this.viewW;
      const sy = (-this.projVec.y * 0.5 + 0.5) * this.viewH;
      const prog = pop.life / pop.maxLife;
      const alpha = Math.max(0, prog < 0.68 ? 1 : 1 - (prog - 0.68) / 0.32);
      const elastic = prog < 0.14 ? 0.6 + (prog / 0.14) * 0.58 : prog < 0.24 ? 1.18 - ((prog - 0.14) / 0.1) * 0.14 : 1.04;
      const fontSize =
        pop.tier === 'boss_counter' ? 19 : pop.tier === 'synergy' ? 17 : pop.tier === 'reaction' ? 17 : 15;
      // 0-GC preallocated ProjectedPop slot pool reuse!
      let entry = this.projectedPopPool[poolCursor];
      if (!entry) {
        entry = { pop, sx, sy, alpha, elastic, fontSize };
        this.projectedPopPool[poolCursor] = entry;
      } else {
        entry.pop = pop;
        entry.sx = sx;
        entry.sy = sy;
        entry.alpha = alpha;
        entry.elastic = elastic;
        entry.fontSize = fontSize;
      }
      poolCursor++;
      if (pop.tier === 'normal') normalItems.push(entry);
      else pillItems.push(entry);
    }

    // Lightweight vertical anti-overlap relaxation for special pills (>= 28px spacing when horizontally close!)
    if (pillItems.length > 1) {
      pillItems.sort((a, b) => a.sy - b.sy);
      for (let i = 1; i < pillItems.length; i++) {
        const curr = pillItems[i];
        for (let j = i - 1; j >= 0; j--) {
          const prev = pillItems[j];
          if (Math.abs(curr.sx - prev.sx) < 185 && curr.sy - prev.sy < 28) {
            curr.sy = prev.sy + 28;
          }
        }
      }
      // Font-size bucketing minimizes Canvas2D ctx.font switches (<= 2 pill font sizes!)
      pillItems.sort((a, b) => a.fontSize - b.fontSize);
    }

    let drawn = 0;

    // Pass 1: Normal damage numbers (single ctx.font switch, 0 measureText!)
    if (normalItems.length > 0 && drawn < popCap) {
      ctx.font = '900 15px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.lineWidth = 3.8;
      ctx.strokeStyle = 'rgba(5, 12, 16, 0.92)';
      for (let i = 0; i < normalItems.length && drawn < popCap; i++) {
        const item = normalItems[i];
        const effScale = item.pop.scale * item.elastic;
        ctx.save();
        ctx.globalAlpha = item.alpha;
        ctx.translate(item.sx, item.sy);
        ctx.scale(effScale, effScale);
        ctx.strokeText(item.pop.text, 0, 0);
        ctx.fillStyle = item.pop.color;
        ctx.fillText(item.pop.text, 0, 0);
        ctx.restore();
        drawn++;
      }
    }

    // Pass 2: Special Pills (0 measureText — uses cached pop.cachedWidth, bucketed by fontSize!)
    let activePillFont = 0;
    for (let i = 0; i < pillItems.length && drawn < popCap; i++) {
      const item = pillItems[i];
      const { pop, sx, sy, alpha, elastic, fontSize } = item;
      if (fontSize !== activePillFont) {
        activePillFont = fontSize;
        ctx.font = `900 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      }
      const effScale = pop.scale * elastic;
      const tw = pop.cachedWidth > 0 ? pop.cachedWidth : pop.text.length * fontSize * 0.72;
      const halfPillScreenW = (tw * 0.5 + 10) * effScale;
      const drawX = Math.max(halfPillScreenW + 10, Math.min(this.viewW - halfPillScreenW - 10, sx));

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(drawX, sy);
      ctx.scale(effScale, effScale);

      const padX = 9;
      const pillH = fontSize + 8;
      const r = pillH * 0.5;
      const x0 = -tw * 0.5 - padX;
      const y0 = -pillH * 0.5;
      const w = tw + padX * 2;
      ctx.beginPath();
      ctx.moveTo(x0 + r, y0);
      ctx.lineTo(x0 + w - r, y0);
      ctx.arcTo(x0 + w, y0, x0 + w, y0 + r, r);
      ctx.arcTo(x0 + w, y0 + pillH, x0 + w - r, y0 + pillH, r);
      ctx.lineTo(x0 + r, y0 + pillH);
      ctx.arcTo(x0, y0 + pillH, x0, y0 + r, r);
      ctx.arcTo(x0, y0, x0 + r, y0, r);
      ctx.closePath();
      ctx.fillStyle =
        pop.tier === 'boss_counter'
          ? 'rgba(12, 22, 34, 0.82)'
          : pop.tier === 'synergy'
            ? 'rgba(18, 16, 30, 0.78)'
            : 'rgba(8, 22, 26, 0.74)';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = pop.color;
      ctx.stroke();

      ctx.lineWidth = 4.2;
      ctx.strokeStyle = 'rgba(5, 12, 16, 0.92)';
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);
      ctx.restore();
      drawn++;
    }

    if (!this.onTitleScreen) {
      const jx = this.joystick.active ? this.joystick.originX : 78;
      const jy = this.joystick.active ? this.joystick.originY : this.viewH - 78;
      const kx = this.joystick.active ? jx + this.joystick.dx * 46 : jx;
      const ky = this.joystick.active ? jy + this.joystick.dz * 46 : jy;

      ctx.save();
      ctx.globalAlpha = this.joystick.active ? 0.85 : 0.32;
      ctx.beginPath();
      ctx.arc(jx, jy, 46, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(12, 30, 38, 0.55)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#5ce1e6';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(kx, ky, 19, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(126, 249, 255, 0.78)';
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  private pushHud(): void {
    const enemyCount = this.minions.reduce((s, m) => s + (m.alive && !m.dying ? 1 : 0), 0);

    const hudSlots: SpellSlotHud[] = this.spellSlots.map((slot) => {
      const brSpec = getBranchSpec(slot.branch);
      const lv4 = slot.level >= 4 ? getLv4Imprint(slot.slotKey) : null;
      return {
        slotKey: slot.slotKey,
        name: slot.spec.isCustom ? slot.spec.name.slice(0, 4) : slot.spec.name,
        icon: slot.spec.icon,
        element: slot.spec.primary,
        level: slot.level,
        cooldownRatio: slot.unlocked ? Math.max(0, slot.cooldownLeft / Math.max(0.1, slot.maxCooldown)) : 0,
        active: slot.unlocked,
        unlocked: slot.unlocked,
        branchName: brSpec?.name,
        isCustom: slot.spec.isCustom,
        triggerCount: slot.spec.triggers.length + (slot.infusedCore ? 1 : 0),
        nextMilestone: formatNextMilestone(slot.slotKey, slot.level, slot.branch),
        evolvedTier: getSpellEvolvedTier(slot.level),
        trajectory: slot.spec.trajectory,
        infusedCoreName: slot.infusedCore ? formatSoulCoreLabel(slot.infusedCore) : undefined,
        infusedCoreElement: slot.infusedCore?.element,
        ascendStacks: slot.ascendStacks,
        lv4ImprintTitle: lv4?.title,
      };
    });

    if (!this.customSpell) {
      hudSlots.push({
        slotKey: 'custom',
        name: 'AI创法',
        icon: '☯️',
        element: 'void',
        level: 0,
        cooldownRatio: 0,
        active: false,
        unlocked: false,
        isCustom: true,
        triggerCount: 0,
        nextMilestone: formatNextMilestone('custom', 0),
        evolvedTier: 0,
        trajectory: 'homing',
      });
    }

    const stage = getStageSpec(this.currentStageId);
    const budget = this.vfxBudget.getState();
    this.events.onHudUpdate({
      realmName: this.getRealmName(),
      level: this.level,
      xp: this.xp,
      xpNext: this.xpNext,
      gateHp: Math.ceil(this.gateHp),
      gateMaxHp: this.gateMaxHp,
      heroHp: Math.ceil(this.heroHp),
      heroMaxHp: this.heroMaxHp,
      wave: this.wave,
      kills: this.kills,
      enemyCount,
      activeTowerCount: this.towers.length,
      towerLinkCount: this.towerLinks.length,
      maxTowers: MAX_ACTIVE_TOWERS,
      towerCharges: this.towerCharges,
      selectedTowerKind: this.selectedTowerKind,
      inDomainBuff: this.inDomainBuff,
      dashElement: this.dashElement,
      speed2x: this.speed2x,
      dashCooldownRatio: Math.max(0, this.dashCooldown / 1.4),
      boss:
        this.boss && this.boss.alive
          ? {
              id: this.boss.spec.id,
              phase: this.boss.phase,
              name: this.boss.spec.name,
              element: this.boss.spec.element,
              weakness: this.boss.weakness,
              traitHint: this.boss.spec.traitHint,
              antiHealActive: this.boss.burnAntiHealTimer > 0,
              hp: Math.max(0, Math.ceil(this.boss.hp)),
              maxHp: this.boss.maxHp,
              shield: Math.max(0, Math.ceil(this.boss.shield)),
              maxShield: this.boss.maxShield,
              stunned: this.boss.stunTimer > 0,
            }
          : null,
      slots: hudSlots,
      customSpell: this.customSpell,
      freeForgesLeft: this.freeForgesLeft,
      causalCombo: this.causalCombo,
      causalBonusPct: Math.round((this.getCausalDamageMult() - 1) * 100),
      causalTier: getCausalTierLevel(this.causalCombo),
      causalTierName: getCausalTierForCombo(this.causalCombo)?.name,
      omniscientElementLeft: this.omniscientElementLeft,
      activeFusions: [...this.activeFusions].map(toActiveFusionInfo),
      causalFeed: this.causalFeed.map((f) => ({ ...f })),
      activeBonds: this.computeActiveBonds(),
      triTowerActive: this.triTowerArrays.length > 0,
      orbitFireActive: this.orbitFireMastery || this.orbitFireTimer > 0,
      freeRerollsLeft: this.freeRerollsLeft,
      unlockedTowers: [...this.unlockedTowers],
      perfectDashBuffLeft: this.perfectDashBuffLeft,
      perfStats: { ...this.perfStats },
      qualityPreset: this.qualityPreset,
      vfxBudgetTier: budget.tier,
      vfxBudgetLabel: budget.label,
      vfxBudgetNotice: budget.noticeText,
      dualResonances: this.dualResonances.map((r) => ({ ...r })),
      runMode: this.runMode,
      terrainTitle:
        this.runMode === 'mine'
          ? '⛏️ 灵脉矿洞 · 护山免伤狂掘'
          : this.runMode === 'tower'
            ? `🗼 通天剑塔 · 第 ${this.towerFloor} 层`
            : this.runMode === 'boss_trial'
              ? '👹 妖王试炼 · 120 秒极致伤害冲榜'
              : this.runMode === 'weekly_trial'
                ? `⚡ 天劫周赛 · ${this.weeklySpec?.label ?? '本周同种试炼'}`
                : stage.terrainTitle,
      activeEncounter: this.getActiveEncounterHud(),
      activeForkLabel: this.activeForkLabel,
      dungeonTimerLeft: this.runMode !== 'stage' ? Math.ceil(this.dungeonTimerLeft) : undefined,
      towerFloor: this.runMode === 'tower' ? this.towerFloor : undefined,
      activeBeast: this.getActiveBeastHud(),
      bossTrialDamage: this.runMode === 'boss_trial' ? Math.round(this.bossTrialDamage) : undefined,
      weeklyAffixLabels: this.runMode === 'weekly_trial' ? [...this.weeklyAffixLabels] : undefined,
      portalActive: this.portalsUnlocked,
      dantianCircuit: (() => {
        const dc = this.dantianCircuit.getSnapshot();
        return {
          activeId: dc.activeId,
          name: dc.spec.name,
          shortName: dc.spec.shortName,
          icon: dc.spec.icon,
          accentCss: dc.spec.accentCss,
          chainLabel: dc.spec.chainLabel,
          charge: Math.round(dc.charge),
          cyclesCompleted: dc.cyclesCompleted,
          surgeReadyFlash: dc.surgeReadyFlash,
        };
      })(),
      spiritStones: sectMeta.getProfile().spiritStones,
      bossKillsThisRun: this.bossKillsThisRun,
      stageId: stage.id,
      stageName: stage.name,
      totalWaves: stage.totalWaves,
      endlessMode: this.endlessMode,
      ultimateCharge: Math.floor(this.ultimateCharge),
      ultimateActiveLeft: this.ultimateActiveLeft,
      activeFieldEvent: this.getActiveFieldEventHud(),
      oathTags: [...this.oathTags],
      towerSealed: this.towerSealed,
      unclaimedCodexCount: compendium.getUnclaimedCount(),
    });
  }
}
