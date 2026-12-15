import { analytics } from '../../platform/analytics';
import { platform } from '../../platform/minigame';
import { ELEMENT_META } from '../content/elements';
import {
  ElementType,
  SpellRank,
  SpellSpec,
  TRAJECTORY_LABELS,
  TRIGGER_LABELS,
  TowerKind,
} from '../core/types';
import {
  ForgePityState,
  getForgePityState,
  recordForgeAndResolvePity,
  sanitizeSpellOutput,
} from '../ai/ugcGuard';
import { balanceSpellDpsBudget } from './daoBalance';
import {
  DAO_RECIPES,
  DaoFormSealId,
  DaoIntentSealId,
  DaoRecipeSpec,
  evaluateDaoResonance,
  getDaoFormSeal,
  getDaoIntentSeal,
  getDaoRecipeById,
  matchDaoRecipe,
} from './daoRecipes';

const CLUE_STORAGE_KEY = 'wanfa_dao_clues_v1';

interface DaoCluePersist {
  /** Recipe IDs whose scroll clues the player has obtained in their notebook. */
  ownedClueIds: string[];
  /** Recipe IDs the player has successfully assembled & broken seal on. */
  unlockedRecipeIds: string[];
}

function defaultCluePersist(): DaoCluePersist {
  const starters = DAO_RECIPES.filter((r) => r.starterClue).map((r) => r.id);
  return {
    ownedClueIds: [...starters],
    unlockedRecipeIds: [],
  };
}

class DaoClueStore {
  private data: DaoCluePersist;

  constructor() {
    this.data = this.load();
  }

  private load(): DaoCluePersist {
    const base = defaultCluePersist();
    const raw = platform.getStorage<Partial<DaoCluePersist> | null>(CLUE_STORAGE_KEY, null);
    if (!raw || typeof raw !== 'object') {
      return base;
    }
    const owned = new Set<string>(base.ownedClueIds);
    if (Array.isArray(raw.ownedClueIds)) {
      for (const id of raw.ownedClueIds) {
        if (typeof id === 'string' && getDaoRecipeById(id)) owned.add(id);
      }
    }
    const unlocked = new Set<string>();
    if (Array.isArray(raw.unlockedRecipeIds)) {
      for (const id of raw.unlockedRecipeIds) {
        if (typeof id === 'string' && getDaoRecipeById(id)) {
          unlocked.add(id);
          owned.add(id);
        }
      }
    }
    return {
      ownedClueIds: Array.from(owned),
      unlockedRecipeIds: Array.from(unlocked),
    };
  }

  private save(): void {
    platform.setStorage(CLUE_STORAGE_KEY, this.data);
  }

  public getOwnedClueIds(): string[] {
    return [...this.data.ownedClueIds];
  }

  public getUnlockedRecipeIds(): string[] {
    return [...this.data.unlockedRecipeIds];
  }

  public hasClue(recipeId: string): boolean {
    return this.data.ownedClueIds.includes(recipeId);
  }

  public isUnlocked(recipeId: string): boolean {
    return this.data.unlockedRecipeIds.includes(recipeId);
  }

  public grantClue(recipeId: string): boolean {
    if (!getDaoRecipeById(recipeId)) return false;
    if (this.data.ownedClueIds.includes(recipeId)) return false;
    this.data.ownedClueIds.push(recipeId);
    this.save();
    return true;
  }

  /**
   * Drops 1 unowned scroll clue (preferring matching element or boss affinity when provided).
   * Returns the newly granted recipe spec, or null if all clues are already collected.
   */
  public grantRandomUndiscoveredClue(preferElement?: ElementType): DaoRecipeSpec | null {
    const missing = DAO_RECIPES.filter((r) => !this.data.ownedClueIds.includes(r.id));
    if (missing.length === 0) return null;
    const preferred = preferElement ? missing.filter((r) => r.element === preferElement) : [];
    const pool = preferred.length > 0 ? preferred : missing;
    const pick = pool[Math.floor(Math.random() * pool.length)] ?? missing[0];
    this.grantClue(pick.id);
    return pick;
  }

  public markRecipeUnlocked(recipeId: string): boolean {
    if (!getDaoRecipeById(recipeId)) return false;
    let newlyUnlocked = false;
    if (!this.data.ownedClueIds.includes(recipeId)) {
      this.data.ownedClueIds.push(recipeId);
    }
    if (!this.data.unlockedRecipeIds.includes(recipeId)) {
      this.data.unlockedRecipeIds.push(recipeId);
      newlyUnlocked = true;
    }
    if (newlyUnlocked) this.save();
    return newlyUnlocked;
  }

  public getProgress(): {
    ownedClues: number;
    unlockedRecipes: number;
    totalRecipes: number;
  } {
    return {
      ownedClues: this.data.ownedClueIds.length,
      unlockedRecipes: this.data.unlockedRecipeIds.length,
      totalRecipes: DAO_RECIPES.length,
    };
  }
}

export const daoClueStore = new DaoClueStore();

// ==================== 3-SLOT DETERMINISTIC DAO ASSEMBLY COMPILER ====================

export interface DaoAssemblyRequest {
  form: DaoFormSealId;
  element: ElementType;
  intent: DaoIntentSealId;
  /** Preview mode does not consume pity or unlock clues/recipes. */
  previewOnly?: boolean;
  skipPity?: boolean;
}

export interface DaoAssemblyResult {
  spell: SpellSpec;
  matchedRecipe: DaoRecipeSpec | null;
  newlyUnlockedRecipe: boolean;
  bonusClueGranted: DaoRecipeSpec | null;
  pityTriggered: 'hongmeng' | 'tianjie' | null;
  pityState: ForgePityState;
}

const COMPLEMENT_SECONDARY: Record<ElementType, ElementType> = {
  metal: 'fire',
  water: 'thunder',
  fire: 'earth',
  thunder: 'water',
  earth: 'fire',
  wood: 'fire',
  void: 'thunder',
};

const SECT_PREFIX_BY_ELEMENT: Record<ElementType, string> = {
  metal: '太白庚金',
  water: '沧溟玄霜',
  fire: '赤霄离火',
  thunder: '九霄紫雷',
  earth: '玄黄镇岳',
  wood: '青帝灵藤',
  void: '太虚归墟',
};

const SECT_SUFFIX_BY_FORM: Record<DaoFormSealId, string> = {
  sword_domain: '剑域',
  sword_rain: '剑雨',
  ice_dragon: '真龙',
  frost_wave: '寒潮',
  flame_vortex: '丹炉',
  chain_nova: '雷柱',
  deploy_turret: '奇门塔',
  meteor_slam: '镇山印',
  black_hole: '归墟仪',
};

function buildPartnerHint(primary: ElementType, form: DaoFormSealId): string {
  if (form === 'sword_domain') return '站于剑域阵眼内释法触发【剑域回响】连发，配合双塔光栅威力翻倍';
  if (form === 'black_hole') return '靠近【八卦火域】触发【黑洞吞火】星炎超新星，聚怪后接尸爆清屏';
  if (form === 'deploy_turret') return '场上立起 3 座灵塔拉通【三塔诛仙大阵】，触发高频【阵塔协击】';
  if (primary === 'fire') return '配合【青云剑诀】穿火燃刃，或接【九霄雷链】引爆【雷火天劫】';
  if (primary === 'water') return '铺出寒水灵脉后接【九霄雷链】触发全图【极寒超导】，并 300% 破炎魔盾';
  if (primary === 'thunder') return '劈中【沧溟冰龙】冰河全图导电，劈中【八卦火域】触发过载天爆';
  if (primary === 'earth') return '重击冻结目标触发 2.5× 碎冰，砸中灼烧大地引爆【熔岩震爆】';
  if (primary === 'wood') return '铺毒后接【八卦火域】引爆【业火毒爆】，配水脉可催生青木灵丹';
  return '配合【八卦火域】燃刃或【沧溟冰龙】冻结碎冰，打满双脉元素反应';
}

function buildRecipeSpellSpec(recipe: DaoRecipeSpec, resolvedRank?: SpellRank): SpellSpec {
  const rank: SpellRank = resolvedRank ?? recipe.rank;
  const pMeta = ELEMENT_META[recipe.element];
  const sMeta = ELEMENT_META[recipe.secondary];
  const formSpec = getDaoFormSeal(recipe.form);
  const trigText = recipe.triggers
    .map((t) => `${TRIGGER_LABELS[t].icon}${TRIGGER_LABELS[t].name}`)
    .join(' + ');

  const raw: SpellSpec = {
    id: `dao_${recipe.id}`,
    recipeId: recipe.id,
    secretMantraId: recipe.id,
    name: recipe.title,
    icon: pMeta.icon,
    mantra: `${formSpec.name} · ${pMeta.label}脉 · ${getDaoIntentSeal(recipe.intent).name}`,
    rank,
    stars: rank === '鸿蒙仙法' || rank === '创世大道' ? 5 : 4,
    primary: recipe.element,
    secondary: recipe.secondary,
    carrier: formSpec.carrier,
    trajectory: recipe.trajectory,
    modifiers: [...recipe.modifiers],
    triggers: [...recipe.triggers],
    baseCooldown: recipe.baseCooldown,
    baseDamage: 56, // Solved cleanly by balanceSpellDpsBudget()
    baseRadius: recipe.baseRadius,
    baseCount: recipe.baseCount,
    pierce: recipe.pierce,
    icdGroup: recipe.icdGroup,
    gaugeUnits: recipe.gaugeUnits,
    roleTag: recipe.roleTag,
    towerKind: recipe.towerKind,
    isCustom: true,
    customBranches: recipe.branches,
    verdict: recipe.verdict,
    logicSummary: {
      stage1: `${pMeta.icon}${pMeta.label}/${sMeta.icon}${sMeta.label} · ${formSpec.name}（秘传绝学）`,
      stage2: `轨迹：${TRAJECTORY_LABELS[recipe.trajectory]} · 调息 ${recipe.baseCooldown.toFixed(1)}秒`,
      stage3: `${trigText}`,
      partnerHint: recipe.partnerHint,
    },
  };

  return sanitizeSpellOutput(balanceSpellDpsBudget(raw));
}

function buildStandardSectSpellSpec(
  form: DaoFormSealId,
  element: ElementType,
  intent: DaoIntentSealId,
  rank: SpellRank
): SpellSpec {
  const formSpec = getDaoFormSeal(form);
  const intentSpec = getDaoIntentSeal(intent);
  const secondary = COMPLEMENT_SECONDARY[element];
  const pMeta = ELEMENT_META[element];
  const sMeta = ELEMENT_META[secondary];

  const isRapid = intentSpec.modifiers.includes('rapid');
  const isGiant = intentSpec.modifiers.includes('giant');
  const isSplit = intentSpec.modifiers.includes('split');

  const baseCooldown =
    (form === 'deploy_turret'
      ? 5.0
      : form === 'sword_domain'
        ? 5.2
        : form === 'black_hole'
          ? 3.9
          : form === 'meteor_slam'
            ? 3.1
            : form === 'ice_dragon'
              ? 3.2
              : 2.5) * (isRapid ? 0.86 : 1.0);

  const baseRadius =
    (form === 'sword_domain'
      ? 6.4
      : form === 'black_hole'
        ? 6.0
        : form === 'chain_nova'
          ? 15.0
          : 5.0) * (isGiant ? 1.16 : 1.0);

  const baseCount =
    form === 'sword_rain'
      ? isSplit
        ? 14
        : 10
      : form === 'chain_nova'
        ? isSplit
          ? 14
          : 10
        : form === 'meteor_slam'
          ? isSplit
            ? 4
            : 3
          : isSplit
            ? 2
            : 1;

  const towerKind: TowerKind | undefined =
    form === 'deploy_turret'
      ? element === 'water'
        ? 'frost_altar'
        : element === 'metal'
          ? 'sword_monolith'
          : 'thunder_pagoda'
      : undefined;

  const name = `${SECT_PREFIX_BY_ELEMENT[element].slice(0, 4)}${SECT_SUFFIX_BY_FORM[form]}`;
  const trigText = intentSpec.triggers
    .map((t) => `${TRIGGER_LABELS[t].icon}${TRIGGER_LABELS[t].name}`)
    .join(' + ');
  const partnerHint = buildPartnerHint(element, form);

  const resonance = evaluateDaoResonance(form, element, intent, daoClueStore.getUnlockedRecipeIds());
  const verdict =
    resonance.matchedScore === 2 && resonance.missingSlotLabel
      ? `正统宗门推演！已触及隐世秘卷七分神韵，微调【${resonance.missingSlotLabel}】可破境升华！`
      : `以${pMeta.label}脉催动${formSpec.name}，融「${intentSpec.name}」真意，触发 ${trigText}。`;

  const raw: SpellSpec = {
    id: `sect_${form}_${element}_${intent}`,
    name,
    icon: pMeta.icon,
    mantra: `${formSpec.name} · ${pMeta.label}脉 · ${intentSpec.name}`,
    rank,
    stars: rank === '鸿蒙仙法' || rank === '创世大道' ? 5 : rank === '天阶神通' ? 4 : 3,
    primary: element,
    secondary,
    carrier: formSpec.carrier,
    trajectory: form === 'ice_dragon' ? 'slither' : intentSpec.trajectory,
    modifiers: [...intentSpec.modifiers],
    triggers: [...intentSpec.triggers],
    baseCooldown,
    baseDamage: 52, // Solved cleanly by balanceSpellDpsBudget()
    baseRadius,
    baseCount,
    pierce: intentSpec.modifiers.includes('pierce') ? 5 : 3,
    icdGroup: form === 'meteor_slam' || form === 'chain_nova' || form === 'ice_dragon' ? 'zero_icd' : 'standard_3hit',
    gaugeUnits: form === 'sword_rain' ? 0.45 : 1.0,
    roleTag: formSpec.roleTag,
    towerKind,
    isCustom: true,
    verdict,
    logicSummary: {
      stage1: `${pMeta.icon}${pMeta.label}/${sMeta.icon}${sMeta.label} · ${formSpec.name}（宗门正统）`,
      stage2: `轨迹：${TRAJECTORY_LABELS[form === 'ice_dragon' ? 'slither' : intentSpec.trajectory]} · 调息 ${baseCooldown.toFixed(1)}秒`,
      stage3: `${trigText}`,
      partnerHint,
    },
  };

  return sanitizeSpellOutput(balanceSpellDpsBudget(raw));
}

/**
 * Deterministic 3-Slot Dao Compilation Entrypoint:
 * - Tier 1: Exact match against the 12 handcrafted Secret Dao Recipes (天阶/鸿蒙 +专属Lv.3分道)
 * - Tier 2: Any other 3-seal combination compiles into a strictly DPS-balanced Standard Sect Spell
 *           with 10/50 pity promotion + bonus undiscovered clue awakening!
 */
export function compileDaoAssembly(req: DaoAssemblyRequest): DaoAssemblyResult {
  const matched = matchDaoRecipe(req.form, req.element, req.intent);
  const prevPity = getForgePityState();

  if (req.previewOnly) {
    const previewSpell = matched
      ? buildRecipeSpellSpec(matched)
      : buildStandardSectSpellSpec(req.form, req.element, req.intent, '地阶极品');
    return {
      spell: previewSpell,
      matchedRecipe: matched,
      newlyUnlockedRecipe: false,
      bonusClueGranted: null,
      pityTriggered: null,
      pityState: prevPity,
    };
  }

  let resolvedRank: SpellRank = matched ? matched.rank : '地阶极品';
  let pityTriggered: 'hongmeng' | 'tianjie' | null = null;
  let pityState = prevPity;
  let bonusClueGranted: DaoRecipeSpec | null = null;

  if (!req.skipPity) {
    const pityRes = recordForgeAndResolvePity(resolvedRank);
    resolvedRank = pityRes.rank;
    pityTriggered = pityRes.pityTriggered;
    pityState = pityRes.state;
    // Pity breakthrough also awakens 1 unowned scroll clue to accelerate exploration!
    if (pityTriggered) {
      bonusClueGranted = daoClueStore.grantRandomUndiscoveredClue(req.element);
    }
  }

  let newlyUnlockedRecipe = false;
  let spell: SpellSpec;
  if (matched) {
    newlyUnlockedRecipe = daoClueStore.markRecipeUnlocked(matched.id);
    spell = buildRecipeSpellSpec(matched, resolvedRank);
  } else {
    spell = buildStandardSectSpellSpec(req.form, req.element, req.intent, resolvedRank);
  }

  analytics.track('ai_forge_result', {
    input_type: matched ? 'preset' : 'free',
    cache_layer: 'L1',
    sec_check_pass: true,
    spell_rank: spell.rank ?? resolvedRank,
    latency_ms: 0,
  });

  return {
    spell,
    matchedRecipe: matched,
    newlyUnlockedRecipe,
    bonusClueGranted,
    pityTriggered,
    pityState,
  };
}

/**
 * Exact handcrafted Boss Counter spell for the in-battle ad-loan button (`handleBossCounterLoan`).
 * Matches the Boss's weakness element directly to a premier handcrafted Dao Secret Recipe!
 */
export function getBossCounterDaoSpell(weakness: ElementType): SpellSpec {
  const preferredIdByWeakness: Record<ElementType, string> = {
    water: 'dao_double_ice_dragon',
    fire: 'dao_lotus_furnace',
    thunder: 'dao_zixiao_pillar',
    metal: 'dao_sword_domain',
    earth: 'dao_pantian_seal',
    wood: 'dao_wood_venom_furnace',
    void: 'dao_armillary_void',
  };
  const rec = getDaoRecipeById(preferredIdByWeakness[weakness]) ?? DAO_RECIPES[0];
  return buildRecipeSpellSpec(rec, rec.rank);
}

/**
 * Builds a ready-to-equip SpellSpec for a known Dao Recipe ID (used by Clue Book / quick-equip).
 */
export function buildDaoSpellByRecipeId(recipeId: string): SpellSpec | null {
  const rec = getDaoRecipeById(recipeId);
  return rec ? buildRecipeSpellSpec(rec) : null;
}
