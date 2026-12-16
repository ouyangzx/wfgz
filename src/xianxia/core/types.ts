export type ElementType = 'metal' | 'wood' | 'water' | 'fire' | 'earth' | 'thunder' | 'void';

export type SpellCarrier =
  | 'sword_fan'
  | 'sword_rain'
  | 'ice_dragon'
  | 'sword_domain'
  | 'black_hole'
  | 'meteor_slam'
  | 'frost_wave'
  | 'chain_nova'
  | 'flame_vortex'
  | 'deploy_turret';

/** Stage 2: Movement / flight logic of projectiles & entities */
export type TrajectoryBehavior = 'straight' | 'homing' | 'boomerang' | 'slither' | 'seek_chain';

/** Genshin-inspired 2-tier Internal Cooldown (ICD) group: protects heavy nukes from rapid-hit aura stripping! */
export type IcdGroup = 'standard_3hit' | 'zero_icd';

/** 3-Track Elemental Reaction specialization: Amplifying × Transformative × Seed Bloom (青木灵丹) */
export type ReactionTrack = 'amplifying' | 'transformative' | 'seed_bloom';

/** Concise player-facing combat role tag surfaced on cards & Codex */
export type SkillRoleTag = 'on_field' | 'off_field' | 'primer' | 'detonator';

export interface VfxBudgetSnapshot {
  tier: 0 | 1 | 2 | 3;
  label: string;
  noticeText: string | null;
  particleScale: number;
  causalPerFrameCap: number;
}

export interface DualResonanceInfo {
  id: string;
  element: ElementType;
  icon: string;
  name: string;
  desc: string;
}

/** Stage 3: Composable causal triggers ("Path of Exile / Noita" style depth!) */
export type SpellTrigger =
  | 'on_hit_split'      // Splits into 3 mini seeking shards on hit
  | 'on_kill_explode'   // Dead enemy chain-explodes (domino corpse explosion!)
  | 'on_crit_lightning' // Crits or elemental reactions call down heavenly lightning
  | 'on_expire_nova'    // Area spells release a 12-projectile ring burst on expiry
  | 'on_dash_cast';     // Hero Sword Dash triggers an elemental trail/arc!

export type SpellModifier = 'pierce' | 'split' | 'vortex' | 'shatter' | 'giant' | 'rapid';

export type StatusEffectType =
  | 'frozen'
  | 'burning'
  | 'shocked'
  | 'poisoned'
  | 'conductive'
  | 'fragile';

export type TowerKind = 'thunder_pagoda' | 'frost_altar' | 'sword_monolith' | 'prism_mirror';

export type BeastId =
  | 'ice_tiger'
  | 'thunder_roc'
  | 'flame_phoenix'
  | 'wood_tortoise'
  | 'gold_qilin'
  | 'void_kunpeng'
  | 'earth_xuanwu'
  | 'azure_dragon';

export type RealmId = 'qingyun' | 'magma' | 'glacier' | 'venom' | 'swordtomb' | 'chaos';

export interface ActiveBeastHud {
  id: BeastId;
  name: string;
  icon: string;
  star: number;
  cooldownRatio: number;
  readyFlash: boolean;
}

export type QualityPreset = 'high' | 'medium' | 'eco';

export type CoreSlotKey = 'sword' | 'ice' | 'lightning' | 'vortex';
export type BranchSlotKey = CoreSlotKey | 'custom';

export type SkillBranchId =
  | 'sword_giant'
  | 'sword_tempest'
  | 'sword_myriad'
  | 'ice_twin'
  | 'ice_meteor'
  | 'thunder_pillar'
  | 'thunder_grid'
  | 'vortex_furnace'
  | 'vortex_twin';

export type DaoBranchId = `dao_${string}`;
export type AnySkillBranchId = SkillBranchId | DaoBranchId;

export type CursedOathId = 'blood_sword' | 'lone_blade' | 'heavy_cast' | 'last_stand';

export type SpellRank = '玄阶上品' | '地阶极品' | '天阶神通' | '鸿蒙仙法' | '创世大道';

export type FusionRecipeId =
  | 'fusion_sword_fire'
  | 'fusion_ice_thunder'
  | 'fusion_sword_ice'
  | 'fusion_tower_sword'
  | 'fusion_myriad_thunder';

export type Lv4ImprintId =
  | 'sword_cd_refund'
  | 'ice_tower_haste'
  | 'lightning_tower_volley'
  | 'vortex_fire_pill'
  | 'custom_field_paint';

export type TranscensionAffixId = 'cd_haste' | 'extra_count' | 'causal_amp' | 'shield_break';

export type AiRefineAction = 'replace_keep_level' | 'devour_ascend' | 'infuse_core';

export type CausalTierLevel = 0 | 1 | 2 | 3 | 4;

export interface FusionRecipeSpec {
  id: FusionRecipeId;
  name: string;
  subtitle: string;
  icon: string;
  accent: string;
  element: ElementType;
  archetype: UpgradeArchetype;
  formula: string;
  requiredSlots: CoreSlotKey[];
  minSlotLevel: number;
  requiredBranch?: SkillBranchId;
  requiredSynergy?: { id: Exclude<CausalSynergyId, 'elemental_reaction'>; minCount: number };
  requiresTriTower?: boolean;
  description: string;
  synergyHint: string;
  upgradeId: string;
}

export interface ActiveFusionInfo {
  id: FusionRecipeId;
  name: string;
  icon: string;
  accent: string;
  desc: string;
}

export interface SpellLv4ImprintSpec {
  id: Lv4ImprintId;
  slotKey: CoreSlotKey | 'custom';
  title: string;
  icon: string;
  desc: string;
}

export interface BranchCapstoneSpec {
  branchId: SkillBranchId;
  title: string;
  icon: string;
  desc: string;
}

export interface SoulCoreInfusion {
  sourceSpellName: string;
  element: ElementType;
  trigger: SpellTrigger;
  icon: string;
  rank: SpellRank;
  bonusDamagePct: number;
}

export interface CausalTierSpec {
  tier: Exclude<CausalTierLevel, 0>;
  minCombo: number;
  name: string;
  icon: string;
  color: string;
  damageBonusPct: number;
  phenomenonName: string;
  phenomenonDesc: string;
}

export interface SkillBranchSpec {
  id: AnySkillBranchId;
  slotKey: BranchSlotKey;
  side: 'A' | 'B' | 'C';
  name: string;
  subtitle: string;
  icon: string;
  accent: string;
  pros: string;
  cons: string;
  summary: string;
}

export interface CursedOathSpec {
  id: CursedOathId;
  name: string;
  icon: string;
  accent: string;
  benefit: string;
  cost: string;
  summary: string;
}

export type TerrainMechanicId =
  | 'none'
  | 'lava_fissures'
  | 'glacier_surge'
  | 'venom_mist'
  | 'ancient_swords'
  | 'tribulation_bolts';

export type DynamicEncounterId =
  | 'qi_node'
  | 'elite_chest'
  | 'ancient_sword_stele'
  | 'demon_altar'
  | 'spirit_spring'
  | 'thunder_pylon'
  | 'golden_bounty_imp'
  | 'realm_rift';

export interface DynamicEncounterSpec {
  id: DynamicEncounterId;
  name: string;
  icon: string;
  accent: string;
  colorHex: number;
  weight: number;
  minWave: number;
  durationSec: number;
  captureRadius: number;
  captureSec: number;
  riskTag: string;
  rewardTag: string;
  desc: string;
  promptText: string;
}

export type StageForkId =
  | 'blood_canyon'
  | 'dao_spring'
  | 'treasure_abyss'
  | 'ancient_array'
  | 'flame_nest'
  | 'void_mist';

export interface StageForkOption {
  id: StageForkId;
  side: 'risk' | 'safe' | 'mystery';
  name: string;
  icon: string;
  accent: string;
  tag: string;
  benefit: string;
  risk: string;
  enemyDensityMult: number;
  stoneRewardMult: number;
  spawnEncounterId?: DynamicEncounterId;
  grantFreeTowers?: number;
  fusionWeightMult?: number;
  isMystery?: boolean;
}

export type BossSecretCounterId =
  | 'flame_lord_ice_thunder'
  | 'ancient_treant_fire_bloom'
  | 'iron_golem_overload_shatter'
  | 'abyss_dragon_superconduct_surge'
  | 'sword_fiend_double_perfect_dash'
  | 'xiang_liu_yu_purge'
  | 'zhu_yin_eclipse_break'
  | 'tao_tie_glutton_burst'
  | 'jiu_wei_mirage_pierce';

export interface BossSecretCounterSpec {
  id: BossSecretCounterId;
  bossId: string;
  title: string;
  icon: string;
  accent: string;
  clue: string;
  triggerDesc: string;
  bonusShieldShredPct: number;
  bonusHpTrueDmgPct: number;
  rewardStones: number;
}

export type RunMode = 'stage' | 'mine' | 'tower' | 'boss_trial' | 'weekly_trial';

export interface ActiveEncounterHud {
  id: DynamicEncounterId;
  name: string;
  icon: string;
  label: string;
  progress: number;
  timeLeft: number;
  accent?: string;
}

export interface StageTeaserInfo {
  stageId: string;
  index: number;
  name: string;
  subtitle: string;
  terrainTitle: string;
  terrainDesc: string;
  teaserText: string;
  finalBossName: string;
  firstClearStones: number;
  firstClearBlueprints: number;
}

export interface VictorySummaryInfo {
  stageId: string;
  stageName: string;
  stars: number;
  kills: number;
  wave: number;
  realmName: string;
  bossKills: number;
  maxCausalCombo: number;
  earnedStones: number;
  firstClearBonus: number;
  nextStageId: string | null;
  nextStageTeaser?: StageTeaserInfo | null;
  runMode?: RunMode;
  towerFloorCleared?: number;
  blueprintsEarned?: number;
  bossTrialDamage?: number;
  bossTrialRank?: string;
  weeklyScore?: number;
  talismansEarned?: number;
}

export interface StageSpec {
  id: string;
  index: number;
  /** 1-based Mainline Chapter number (1..30) */
  chapter: number;
  realmId: RealmId;
  /** 0-based Realm region index (0..5) */
  realmIndex: number;
  realmName: string;
  name: string;
  subtitle: string;
  themeTag: string;
  totalWaves: number;
  enemyHpMult: number;
  enemySpeedMult: number;
  /** Scales minion & Boss gate damage alongside player gateMaxHp (100 -> 2400) */
  gateDamageMult: number;
  /** Recommended combat power = round(100 * enemyHpMult^1.45) */
  recCombatPower: number;
  rewardMult: number;
  firstClearStones: number;
  firstClearBlueprints?: number;
  midBossId: string;
  finalBossId: string;
  envDesc: string;
  terrainMechanic: TerrainMechanicId;
  terrainTitle: string;
  terrainDesc: string;
  teaserText?: string;
  /** True for key checkpoint / milestone chapters (Ch.4/6/10/14/18/20/22/25/30) */
  isMilestone?: boolean;
  /** Dual-Boss pressure in Wave 5 (Ch.10 / Ch.30) */
  dualBossWave5?: boolean;
  /** Optional secondary Boss spawned in dual-Boss Wave 5 */
  vanguardBossId?: string;
  /** Biome ecosystem affix label */
  biomeAffix?: string;
  /** Per-archetype weight multipliers for 6-realm ecological identity */
  archetypeWeightOverride?: Partial<Record<string, number>>;
}

export interface FieldEventHud {
  kind: 'qi_node' | 'chest';
  label: string;
  progress: number;
  timeLeft: number;
}

export type UpgradeArchetype =
  | 'sword_fire'
  | 'ice_thunder'
  | 'causal_chain'
  | 'tower_array'
  | 'universal';

export type CausalSynergyId =
  | 'sword_fire'
  | 'sword_frost'
  | 'orbit_fire'
  | 'frost_conduct'
  | 'blackhole_fire'
  | 'tower_assist'
  | 'tri_tower_array'
  | 'domain_echo'
  | 'domino_corpse'
  | 'elemental_reaction';

export interface CausalFeedEntry {
  id: string;
  label: string;
  icon: string;
  color: string;
  chainStep: number;
  timeLeft: number;
}

export interface ActiveBondInfo {
  id: string;
  icon: string;
  name: string;
  tier: number;
  desc: string;
}

export interface CausalSynergyCodexEntry {
  id: Exclude<CausalSynergyId, 'elemental_reaction'>;
  name: string;
  icon: string;
  formula: string;
  archetype: UpgradeArchetype;
  color: string;
  effect: string;
  tip: string;
}

export interface SpellMilestoneSpec {
  level: number;
  title: string;
  desc: string;
}

export interface ElementMeta {
  id: ElementType;
  label: string;
  icon: string;
  colorHex: number;
  cssColor: string;
  counters: ElementType[];
  effectDesc: string;
}

export interface ElementalReactionSpec {
  id: string;
  name: string;
  icon: string;
  formula: string;
  desc: string;
  existingStatus: StatusEffectType;
  triggerElements: ElementType[];
  damageMultiplier: number;
  aoeRadius: number;
  aoeDamageRatio: number;
  knockback: number;
  launchY: number;
  colorHex: number;
  cssColor: string;
  consumeStatus: boolean;
  applyStatus?: StatusEffectType;
  chainTargets?: number;
  /** Genshin-inspired lightweight causality 2.0 metadata (optional for backward compatibility). */
  track?: ReactionTrack;
  fieldConsumeUnits?: number;
  bossShieldGaugeShred?: number;
}

/**
 * Unified 3-Stage Causal Spell Spec (Built-in + AI-Forged + Codex).
 * Stage 1 (Cast Form): carrier + primary/secondary elements
 * Stage 2 (Evolution): trajectory + modifiers
 * Stage 3 (Causal Chain): triggers + cross-spell synergies
 */
export interface SpellSpec {
  id: string;
  name: string;
  icon: string;
  primary: ElementType;
  secondary: ElementType;
  carrier: SpellCarrier;
  trajectory: TrajectoryBehavior;
  modifiers: SpellModifier[];
  triggers: SpellTrigger[];
  baseCooldown: number;
  baseDamage: number;
  baseRadius: number;
  baseCount: number;
  pierce: number;
  icdGroup?: IcdGroup;
  gaugeUnits?: number;
  roleTag?: SkillRoleTag;
  towerKind?: TowerKind;
  isCustom?: boolean;
  mantra?: string;
  secretMantraId?: string;
  /** Handcrafted Dao BD recipe ID (from src/xianxia/dao/daoRecipes.ts). */
  recipeId?: string;
  /** Optional Lv.3 evolution branches for custom/secret Dao spells. */
  customBranches?: [SkillBranchSpec, SkillBranchSpec];
  /** Tracks whether baseDamage is normalized to Lv.1 scale (prevents cross-run inflation). */
  budgetVersion?: number;
  /** Optional battle inscription recorded in Codex after high-performing runs. */
  bestRunDamage?: number;
  bestRunKills?: number;
  rank?: SpellRank;
  stars?: number;
  devourCount?: number;
  /** Optional cross-run Codex metadata (used by codex.ts). */
  starLevel?: number;
  serialCode?: string;
  pinned?: boolean;
  verdict?: string;
  logicSummary?: {
    stage1: string;
    stage2: string;
    stage3: string;
    partnerHint?: string;
  };
  radar?: {
    power: number;
    range: number;
    speed: number;
    control: number;
    crit: number;
  };
}

export interface EquippedSpellSlot {
  slotKey: string;
  spec: SpellSpec;
  level: number;
  cooldownLeft: number;
  maxCooldown: number;
  unlocked: boolean;
  branch?: AnySkillBranchId;
  infusedCore?: SoulCoreInfusion;
  ascendStacks?: number;
  /** Number of non-echo casts completed for periodic Lv.5 grand bursts. */
  castCount?: number;
  /** Cooldown seconds already refunded during the current cast cycle (capped at 25% of maxCooldown). */
  refundedThisCycle?: number;
}

export interface TowerSpec {
  kind: TowerKind;
  name: string;
  icon: string;
  element: ElementType;
  duration: number;
  fireInterval: number;
  range: number;
  baseDamage: number;
  colorHex: number;
  description: string;
}

export type MinionBehaviorTag =
  | 'ember_dive'
  | 'frost_mist'
  | 'thunder_blink'
  | 'rock_shell'
  | 'heal_pulse'
  | 'void_phase';

export type MinionRole = 'fodder' | 'rusher' | 'heavy' | 'tactical';

export interface EnemyArchetype {
  id: string;
  name: string;
  baseHp: number;
  speed: number;
  scale: number;
  colorHex: number;
  hornColorHex: number;
  xpValue: number;
  gateDamage: number;
  element: ElementType;
  weight: number;
  /** Tactical role used by Wave 1-5 composition curves */
  role?: MinionRole;
  /** Minimum 1-based chapter required before spawning */
  minChapter?: number;
  /** 4x2 minions_atlas.png column (0..3) and row (0..1) */
  atlasCol?: number;
  atlasRow?: number;
  /** Optional tactical combat behavior for Shan Hai Jing elites/minions */
  behaviorTag?: MinionBehaviorTag;
  /** Canonical Shan Hai Jing book origin & title */
  shanhaiOrigin?: string;
  /** Concise player-facing combat trait note */
  traitNote?: string;
}

export type BossTraitId =
  | 'flame_aura'
  | 'regen_roots'
  | 'iron_armor'
  | 'frost_surge'
  | 'blade_reflect'
  | 'venom_hydra'
  | 'day_night_shift'
  | 'devour_vortex'
  | 'nine_tail_mirage';

export interface BossSpec {
  id: string;
  name: string;
  element: ElementType;
  baseHp: number;
  baseShield: number;
  speed: number;
  telegraphInterval: number;
  telegraphCount: number;
  /** Tactical trait making counter-logic meaningful beyond raw damage! */
  trait: BossTraitId;
  traitHint: string;
  /** Canonical Shan Hai Jing book origin & mythic title */
  shanhaiOrigin?: string;
  /** Sprite filename inside public/assets/sprites/ */
  spriteFile?: string;
}

export interface WaveSpec {
  wave: number;
  durationSec: number;
  targetDensity: number;
  spawnRate: number;
  bossId?: string;
  burstInterval?: number;
  burstSize?: number;
}

export interface UpgradeBuildState {
  level: number;
  slotLevels: Record<string, number>;
  slotTrajectories: Record<string, TrajectoryBehavior>;
  slotTriggers: Record<string, SpellTrigger[]>;
  pickedUpgradeIds: string[];
  unlockedTowers: TowerKind[];
  activeTowerCount: number;
  dashElement: ElementType | null;
  hasCustomSpell: boolean;
  bossWeakness: ElementType | null;
  causalCount: number;
  unlockedSlots: string[];
  branches: Record<string, AnySkillBranchId | undefined>;
  towerSealed: boolean;
  activeOaths: string[];
  /** Optional v1.0 progression state (backward compatible with pre-Wave-2 callers). */
  activeFusions?: FusionRecipeId[];
  synergyCounts?: Partial<Record<CausalSynergyId, number>>;
  triTowerActivated?: boolean;
  ascendStacks?: Record<string, number>;
  portalsUnlocked?: boolean;
}

export interface UpgradeSpec {
  id: string;
  title: string;
  tag: string;
  icon: string;
  rarity: 'rare' | 'epic' | 'mythic';
  archetype: UpgradeArchetype;
  element: ElementType;
  description: string;
  synergyHint: string;
  unique?: boolean;
  targetSlot?: string;
  unlocksSlot?: string;
  isCursed?: boolean;
  tradeoffText?: string;
  requires?: (s: UpgradeBuildState) => boolean;
  previewDelta?: (s: UpgradeBuildState) => string;
  apply: (ctx: UpgradeApplyContext) => void;
}

export interface UpgradeApplyContext {
  levelUpSlot: (slotKey: string, delta?: number) => void;
  addTriggerToSlot: (slotKey: string, trigger: SpellTrigger) => void;
  setSlotTrajectory: (slotKey: string, traj: TrajectoryBehavior) => void;
  addOrbitSwords: (delta: number) => void;
  grantTurretCharges: (delta: number) => void;
  unlockTowerKind: (kind: TowerKind) => void;
  healSanctuaryAndHero: (amount: number) => void;
  grantFreeForge: (delta: number) => void;
  boostGlobalDamage: (multiplier: number) => void;
  enableDashElement: (element: ElementType) => void;
  enableCausalCdRefund: (sec: number) => void;
  enableDomainEcho: () => void;
  enableTriTowerArray: () => void;
  enableOrbitFireMastery: () => void;
  enableSwordFrostResonance?: () => void;
  increaseCorpseDepth: (delta: number) => void;
  levelUpCustomOrRandom: (delta?: number) => void;
  boostReactionDamage: (mult: number) => void;
  unlockSlot: (slotKey: string) => void;
  applyCursedOath: (oathId: CursedOathId) => void;
  addUltimateCharge: (delta: number) => void;
  /** Wave 2 hooks (optional for backward compatibility until engine.ts wires them). */
  levelUpSlotIfUnlocked?: (slotKey: string, delta?: number) => void;
  activateFusion?: (fusionId: FusionRecipeId) => void;
  grantTranscensionAffix?: (affix: TranscensionAffixId) => void;
  enableMyriadEcho?: () => void;
  enableQiankunPortals?: () => void;
}

export interface BossHudInfo {
  id: string;
  name: string;
  element: ElementType;
  weakness: ElementType;
  traitHint: string;
  antiHealActive: boolean;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  stunned: boolean;
  phase: 1 | 2;
}

export interface SpellSlotHud {
  slotKey: string;
  name: string;
  icon: string;
  element: ElementType;
  level: number;
  cooldownRatio: number;
  active: boolean;
  unlocked: boolean;
  branchName?: string;
  isCustom?: boolean;
  triggerCount: number;
  nextMilestone?: string;
  evolvedTier: number;
  trajectory: TrajectoryBehavior;
  infusedCoreName?: string;
  infusedCoreElement?: ElementType;
  ascendStacks?: number;
  lv4ImprintTitle?: string;
}

export interface FocusTargetHud {
  mode: 'boss' | 'minion' | 'point';
  name: string;
  hpRatio: number;
  timeLeft: number;
  isBoss: boolean;
  isElite: boolean;
  element?: ElementType;
}

export interface GameHudSnapshot {
  stageId: string;
  stageName: string;
  chapter?: number;
  recCombatPower?: number;
  playerCombatPower?: number;
  totalWaves: number;
  endlessMode: boolean;
  realmName: string;
  level: number;
  xp: number;
  xpNext: number;
  gateHp: number;
  gateMaxHp: number;
  heroHp: number;
  heroMaxHp: number;
  wave: number;
  kills: number;
  enemyCount: number;
  activeTowerCount: number;
  towerLinkCount: number;
  maxTowers: number;
  towerCharges: number;
  towerMaxCharges?: number;
  towerRechargeRatio?: number;
  towerRechargeSecLeft?: number;
  selectedTowerKind: TowerKind;
  inDomainBuff: boolean;
  dashElement: ElementType | null;
  speed2x: boolean;
  dashCooldownRatio: number;
  parryDangerActive?: boolean;
  focusTarget?: FocusTargetHud | null;
  boss: BossHudInfo | null;
  slots: SpellSlotHud[];
  customSpell: SpellSpec | null;
  freeForgesLeft: number;
  causalCombo: number;
  causalBonusPct: number;
  causalFeed: CausalFeedEntry[];
  activeBonds: ActiveBondInfo[];
  triTowerActive: boolean;
  orbitFireActive: boolean;
  freeRerollsLeft: number;
  unlockedTowers: TowerKind[];
  perfectDashBuffLeft: number;
  qualityPreset: QualityPreset;
  spiritStones: number;
  bossKillsThisRun: number;
  ultimateCharge: number;
  ultimateActiveLeft: number;
  activeFieldEvent: FieldEventHud | null;
  oathTags: string[];
  towerSealed: boolean;
  unclaimedCodexCount: number;
  activeFusions?: ActiveFusionInfo[];
  causalTier?: CausalTierLevel;
  causalTierName?: string;
  omniscientElementLeft?: number;
  vfxBudgetTier?: number;
  vfxBudgetLabel?: string;
  vfxBudgetNotice?: string | null;
  dualResonances?: DualResonanceInfo[];
  runMode?: RunMode;
  terrainTitle?: string;
  activeEncounter?: ActiveEncounterHud | null;
  activeForkLabel?: string | null;
  dungeonTimerLeft?: number;
  towerFloor?: number;
  activeBeast?: ActiveBeastHud | null;
  bossTrialDamage?: number;
  weeklyAffixLabels?: string[];
  portalActive?: boolean;
  dantianCircuit?: {
    activeId: string;
    name: string;
    shortName: string;
    icon: string;
    accentCss: string;
    chainLabel: string;
    charge: number;
    cyclesCompleted: number;
    surgeReadyFlash: number;
  };
  perfStats?: {
    fps: number;
    frameMs: number;
    p99FrameMs?: number;
    drawCalls: number;
    triangles: number;
    activeFieldCells?: number;
  };
}

export interface CombatContext {
  heroX: number;
  heroZ: number;
  level: number;
  globalDamageMult: number;
  inDomainBuff: boolean;
  branch?: AnySkillBranchId;
  radiusMult?: number;
  isUltimateActive?: boolean;
  infusedCore?: SoulCoreInfusion;
  ascendStacks?: number;
  activeFusions?: FusionRecipeId[];
  omniscientElement?: ElementType | null;
  myriadVolleyIndex?: number;
  /** 1-based cast index of the currently executing slot (drives periodic Lv.5 grand bursts). */
  slotCastIndex?: number;
  /** True when the current cast triggers the slot's periodic Lv.5 Capstone climax. */
  isLv5CapstoneCast?: boolean;
  findNearestEnemy: (x: number, z: number, maxRange: number) => { x: number; z: number } | null;
  findDensestCluster: () => { x: number; z: number };
  getBossPosition: () => { x: number; z: number } | null;
  spawnProjectile: (opts: {
    x: number;
    z: number;
    vx: number;
    vz: number;
    damage: number;
    element: ElementType;
    secondaryElement?: ElementType;
    pierce: number;
    scale: number;
    colorHex: number;
    trajectory?: TrajectoryBehavior;
    modifiers?: SpellModifier[];
    triggers?: SpellTrigger[];
    isChild?: boolean;
    isMega?: boolean;
    icdGroup?: IcdGroup;
    gaugeUnits?: number;
    hoverTimer?: number;
    hoverAngle?: number;
    hoverRadius?: number;
    targetIdx?: number;
  }) => void;
  /** Track S: spawns a staggered lotus-arc hover sword behind the hero with seek_chain tracking. */
  spawnMyriadHoverSword?: (opts: {
    hoverAngle: number;
    hoverRadius: number;
    hoverDelay: number;
    hoverHeight?: number;
    damage: number;
    element: ElementType;
    pierce: number;
    scale: number;
    colorHex: number;
    triggers?: SpellTrigger[];
    targetIdx?: number;
    isRingBurst?: boolean;
    icdGroup?: IcdGroup;
    gaugeUnits?: number;
  }) => void;
  /** Track S: triggers the upright 4.8m cyan-gold Bagua Sword Halo behind hero (0 extra DrawCall). */
  onMyriadVolleyHalo?: (opts: {
    radius: number;
    colorHex: number;
    isGrandBurst: boolean;
    swordCount: number;
  }) => void;
  spawnFrostWave: (opts: {
    x: number;
    z: number;
    speed: number;
    radius: number;
    damage: number;
    element: ElementType;
    secondaryElement?: ElementType;
    colorHex: number;
    secondaryHex?: number;
    trajectory?: TrajectoryBehavior;
    modifiers?: SpellModifier[];
    triggers?: SpellTrigger[];
  }) => void;
  spawnIceDragon: (opts: {
    x: number;
    z: number;
    speed: number;
    radius: number;
    damage: number;
    element: ElementType;
    secondaryElement?: ElementType;
    primaryHex: number;
    secondaryHex: number;
    modifiers?: SpellModifier[];
    triggers?: SpellTrigger[];
    level?: number;
    phaseOffset?: number;
    frostDuration?: number;
    branch?: AnySkillBranchId;
    isCapstoneCast?: boolean;
  }) => void;
  spawnSwordDomain: (opts: {
    x: number;
    z: number;
    radius: number;
    damage: number;
    duration: number;
    element: ElementType;
    secondaryElement?: ElementType;
    primaryHex: number;
    secondaryHex?: number;
    modifiers?: SpellModifier[];
    triggers?: SpellTrigger[];
    level?: number;
    branch?: AnySkillBranchId;
    isCapstoneCast?: boolean;
  }) => void;
  spawnVortex: (opts: {
    kind: 'vortex' | 'black_hole';
    x: number;
    z: number;
    vx: number;
    vz: number;
    radius: number;
    damage: number;
    duration: number;
    element: ElementType;
    secondaryElement?: ElementType;
    primaryHex: number;
    secondaryHex: number;
    modifiers?: SpellModifier[];
    triggers?: SpellTrigger[];
    level?: number;
    branch?: AnySkillBranchId;
    isCapstoneCast?: boolean;
  }) => void;
  spawnMeteorDrop: (opts: {
    x: number;
    z: number;
    delay: number;
    radius: number;
    damage: number;
    element: ElementType;
    secondaryElement?: ElementType;
    primaryHex: number;
    secondaryHex: number;
    modifiers?: SpellModifier[];
    triggers?: SpellTrigger[];
  }) => void;
  castLightningChain: (opts: {
    originX: number;
    originZ: number;
    maxTargets: number;
    damage: number;
    element: ElementType;
    secondaryElement?: ElementType;
    colorHex: number;
    range: number;
    modifiers?: SpellModifier[];
    triggers?: SpellTrigger[];
    level?: number;
    branchCount?: number;
    branch?: AnySkillBranchId;
    isCapstoneCast?: boolean;
  }) => number;
  deployTower: (
    kind: TowerKind,
    x: number,
    z: number,
    customMeta?: {
      damage: number;
      element: ElementType;
      secondaryElement: ElementType;
      triggers: SpellTrigger[];
      modifiers: SpellModifier[];
      rangeMult?: number;
      durationMult?: number;
    }
  ) => boolean;
  spawnShockwave: (x: number, z: number, radius: number, colorHex: number) => void;
  spawnCastSlash?: (x: number, z: number, angle: number, colorHex: number, scale?: number) => void;
  /** L2/L4 zero-GC VFX signature: casts secondary-element Daoist seal + Hongmeng/Genesis twin aura rings. */
  spawnDaoRankSignature?: (x: number, z: number, radius: number, primaryHex: number, secondaryHex: number, rank?: SpellRank) => void;
  spawnGrandSword?: (opts: {
    x: number;
    z: number;
    angle: number;
    speed: number;
    damage: number;
    element: ElementType;
    secondaryElement?: ElementType;
    primaryHex: number;
    modifiers?: SpellModifier[];
    triggers?: SpellTrigger[];
  }) => void;
  spawnSkySwordRain?: (opts: {
    x: number;
    z: number;
    radius: number;
    count: number;
    damage: number;
    element: ElementType;
    secondaryElement?: ElementType;
    primaryHex: number;
    secondaryHex: number;
    trajectory?: TrajectoryBehavior;
    modifiers?: SpellModifier[];
    triggers?: SpellTrigger[];
  }) => void;
  addPop: (x: number, y: number, z: number, text: string, color: string, scale?: number) => void;
  triggerShake: (duration: number, mag: number) => void;
  /** Optional v1.0 causal/fusion/capstone callbacks wired by Wave 2 engine.ts. */
  paintField?: (element: ElementType, x: number, z: number, radius: number, strength?: number) => void;
  onTowerVolleyCommand?: (targetX: number, targetZ: number, bonusElement?: ElementType) => void;
  castRingBarrage?: (opts: {
    x: number;
    z: number;
    count: number;
    damage: number;
    element: ElementType;
    colorHex: number;
    triggers?: SpellTrigger[];
  }) => void;
}

export const TRIGGER_LABELS: Record<SpellTrigger, { icon: string; name: string; desc: string }> = {
  on_hit_split: { icon: '✨', name: '命中分裂', desc: '命中后向四周分裂 3 枚追踪子刃' },
  on_kill_explode: { icon: '💣', name: '连环尸爆', desc: '斩杀目标原地引爆并连锁溅射周围妖潮' },
  on_crit_lightning: { icon: '⚡', name: '暴击引雷', desc: '触发暴击或元素反应时降下天雷补刀' },
  on_expire_nova: { icon: '🌟', name: '终结剑环', desc: '阵法/黑洞/龙卷消散时向四周齐发 12 道剑气' },
  on_dash_cast: { icon: '💨', name: '身法共鸣', desc: '每次御剑闪避自动留元素轨迹并额外释法' },
};

export const TRAJECTORY_LABELS: Record<TrajectoryBehavior, string> = {
  straight: '疾行直刺',
  homing: '御剑追踪',
  boomerang: '回旋二段割草',
  slither: '游龙蛇行留痕',
  seek_chain: '凌霄追踪连追',
};

export const SKILL_ROLE_LABELS: Record<SkillRoleTag, { label: string; icon: string; color: string }> = {
  on_field: { label: '驻场主C', icon: '⚔️', color: '#fbbf24' },
  off_field: { label: '脱手后台', icon: '🔥', color: '#fb923c' },
  primer: { label: '先手挂元素', icon: '❄️', color: '#38bdf8' },
  detonator: { label: '高频引爆', icon: '⚡', color: '#c084fc' },
};

export const ARCHETYPE_LABELS: Record<
  UpgradeArchetype,
  { label: string; icon: string; color: string }
> = {
  sword_fire: { label: '剑火焚天', icon: '🔥', color: '#fb923c' },
  ice_thunder: { label: '冰雷极导', icon: '⚡', color: '#38bdf8' },
  causal_chain: { label: '因果连锁', icon: '⛓️', color: '#f472b6' },
  tower_array: { label: '灵塔奇门', icon: '⛩️', color: '#c084fc' },
  universal: { label: '大道升华', icon: '☯️', color: '#facc15' },
};

export type DamageSourceKey =
  | 'sword'
  | 'ice'
  | 'lightning'
  | 'vortex'
  | 'custom'
  | 'tower'
  | 'reaction'
  | 'beast';

export interface DamageBreakdownEntry {
  key: DamageSourceKey;
  label: string;
  icon: string;
  color: string;
  damage: number;
  pct: number;
}

export const REALM_NAMES = [
  '炼气一层',
  '炼气三层',
  '炼气圆满',
  '筑基初期',
  '筑基后期',
  '金丹大道',
  '元婴真君',
  '化神老祖',
  '渡劫飞升',
  '大罗金仙',
];
