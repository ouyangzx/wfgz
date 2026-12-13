import {
  ActiveFusionInfo,
  CausalTierLevel,
  CausalTierSpec,
  FusionRecipeId,
  FusionRecipeSpec,
  UpgradeBuildState,
} from '../core/types';

/**
 * 首批 4 大双法合体 ·「超武飞升」配方（法相共鸣叠加态：不吞槽位，双槽三阶 + 实战因果即可解锁！）
 */
export const FUSION_RECIPES: FusionRecipeSpec[] = [
  {
    id: 'fusion_sword_fire',
    name: '焚天诛仙剑阵',
    subtitle: '剑火合道 · 烈焰剑环',
    icon: '🔥⚔️',
    accent: '#fb923c',
    element: 'fire',
    archetype: 'sword_fire',
    formula: '青云剑诀三阶 + 八卦火域三阶 + 触发 5 次【剑过火海】',
    requiredSlots: ['sword', 'vortex'],
    minSlotLevel: 3,
    requiredSynergy: { id: 'sword_fire', minCount: 5 },
    description:
      '剑火双法共鸣飞升！八卦火域施放与运转间向四周迸射 6 道烈焰飞剑；青云剑诀自带炽焰尾流涂抹火域，自动引燃整片战场！',
    synergyHint: '飞剑无需绕行火龙卷即可直触【剑过火海】，配合九霄雷链高频引爆【雷火天劫】！',
    upgradeId: 'fusion_card_sword_fire',
  },
  {
    id: 'fusion_ice_thunder',
    name: '九霄极导天狱',
    subtitle: '冰雷合道 · 超导雷池',
    icon: '❄️⚡',
    accent: '#38bdf8',
    element: 'thunder',
    archetype: 'ice_thunder',
    formula: '沧溟冰龙三阶 + 九霄雷链三阶 + 触发 5 次【冰面导电】',
    requiredSlots: ['ice', 'lightning'],
    minSlotLevel: 3,
    requiredSynergy: { id: 'frost_conduct', minCount: 5 },
    description:
      '冰雷双法共鸣飞升！沧溟冰龙铺出的冰霜长河升级为「雷冰超导带」，踏入妖魔持续感电并叠加脆弱易伤至最高 +70%！',
    synergyHint: '雷链击中冰域传导范围大幅扩张并追加紫霄震荡环，全图妖潮瞬间融化！',
    upgradeId: 'fusion_card_ice_thunder',
  },
  {
    id: 'fusion_sword_ice',
    name: '太阴碎星剑河',
    subtitle: '冰剑合道 · 碎冰瀑布',
    icon: '❄️⚔️',
    accent: '#67e8f9',
    element: 'water',
    archetype: 'ice_thunder',
    formula: '青云剑诀三阶 + 沧溟冰龙三阶 + 触发 5 次【玄冰剑气】',
    requiredSlots: ['sword', 'ice'],
    minSlotLevel: 3,
    requiredSynergy: { id: 'sword_frost', minCount: 5 },
    description:
      '冰剑双法共鸣飞升！飞剑碎冰不再耗尽冻结态，每次碎冰斩额外迸裂 3 根追踪冰枪穿透后排，形成「冻→碎→再冻」割草瀑布！',
    synergyHint: '搭配【玄冰剑心】或【旋风剑轮】回旋往返切割，对大妖护盾造成毁灭级破盾连击！',
    upgradeId: 'fusion_card_sword_ice',
  },
  {
    id: 'fusion_tower_sword',
    name: '万碑御剑天罗',
    subtitle: '阵剑合道 · 灵塔齐鸣',
    icon: '⛩️⚔️',
    accent: '#c084fc',
    element: 'metal',
    archetype: 'tower_array',
    formula: '青云剑诀三阶 + 曾激活【三塔诛仙大阵】',
    requiredSlots: ['sword'],
    minSlotLevel: 3,
    requiresTriTower: true,
    description:
      '奇门阵法与本命剑意合道！每次施放青云剑诀，场上全部灵塔同步向妖群齐射 1 轮破甲剑气镜像，三塔光栅附加庚金破甲！',
    synergyHint: '配合【剑冢残碑】与【三塔诛仙大阵】闭环阵面，若已择【万剑归宗】则塔剑齐继承强追踪连追！',
    upgradeId: 'fusion_card_tower_sword',
  },
  {
    id: 'fusion_myriad_thunder',
    name: '九霄御剑天雷阵',
    subtitle: '剑雷合道 · 折返织网',
    icon: '⚡⚔️',
    accent: '#a78bfa',
    element: 'thunder',
    archetype: 'ice_thunder',
    formula: '青云剑诀三阶（万剑归宗）+ 九霄雷链三阶 + 累计 5 次因果触发',
    requiredSlots: ['sword', 'lightning'],
    minSlotLevel: 3,
    requiredBranch: 'sword_myriad',
    description:
      '万剑归宗与九霄神雷共鸣飞升！凌霄追踪仙剑每次穿敌折返索敌时，在旧目标与新目标之间拉出高压导电紫雷弧，空中织成剑雷天网！',
    synergyHint: '追踪剑折返越频繁、空中紫霄雷网越密，穿过冰域或火域瞬间引爆全屏极寒超导与雷火天劫！',
    upgradeId: 'fusion_card_myriad_thunder',
  },
];

export const FUSION_BY_ID: Record<FusionRecipeId, FusionRecipeSpec> = {
  fusion_sword_fire: FUSION_RECIPES[0],
  fusion_ice_thunder: FUSION_RECIPES[1],
  fusion_sword_ice: FUSION_RECIPES[2],
  fusion_tower_sword: FUSION_RECIPES[3],
  fusion_myriad_thunder: FUSION_RECIPES[4],
};

export function getFusionSpec(id: FusionRecipeId | string | undefined): FusionRecipeSpec | null {
  if (!id) return null;
  return (FUSION_BY_ID as Record<string, FusionRecipeSpec | undefined>)[id] ?? null;
}

export function toActiveFusionInfo(id: FusionRecipeId): ActiveFusionInfo {
  const spec = FUSION_BY_ID[id];
  return {
    id: spec.id,
    name: spec.name,
    icon: spec.icon,
    accent: spec.accent,
    desc: spec.subtitle,
  };
}

/**
 * Checks whether a Dual-Spell Fusion recipe is ready to be offered as a pinned Mythic upgrade card.
 * Soft-hard gating: dual Lv3+ slots AND >=5 specific synergy triggers (or fallback total causal count
 * if legacy callers haven't passed per-synergy breakdown yet).
 */
export function isFusionEligible(recipe: FusionRecipeSpec, state: UpgradeBuildState): boolean {
  if (state.activeFusions?.includes(recipe.id)) return false;
  if (state.pickedUpgradeIds.includes(recipe.upgradeId)) return false;

  const unlocked = state.unlockedSlots ?? ['sword'];
  for (const slotKey of recipe.requiredSlots) {
    if (!unlocked.includes(slotKey)) return false;
    if ((state.slotLevels[slotKey] ?? 0) < recipe.minSlotLevel) return false;
  }

  if (recipe.requiredBranch) {
    const hasBranch = Object.values(state.branches ?? {}).includes(recipe.requiredBranch);
    if (!hasBranch) return false;
  }

  if (recipe.id === 'fusion_myriad_thunder' && state.causalCount < 5) {
    return false;
  }

  if (recipe.requiresTriTower) {
    if (state.towerSealed) return false;
    const triCount = state.synergyCounts?.tri_tower_array ?? 0;
    const hasTri =
      Boolean(state.triTowerActivated) ||
      triCount >= 1 ||
      state.activeTowerCount >= 3 ||
      state.pickedUpgradeIds.includes('tri_tower_zhuxian');
    if (!hasTri) return false;
  }

  if (recipe.requiredSynergy) {
    const synId = recipe.requiredSynergy.id;
    const needed = recipe.requiredSynergy.minCount;
    if (state.synergyCounts) {
      const got = state.synergyCounts[synId] ?? 0;
      // Allow unlocking slightly earlier if the dedicated resonance card was already picked
      const resonanceShortcut =
        recipe.id === 'fusion_sword_ice' && state.pickedUpgradeIds.includes('sword_frost_resonance');
      if (got < needed && !(resonanceShortcut && got >= 2)) {
        return false;
      }
    } else if (state.causalCount < needed * 2) {
      return false;
    }
  }

  return true;
}

export function getEligibleFusions(state: UpgradeBuildState): FusionRecipeSpec[] {
  return FUSION_RECIPES.filter((r) => isFusionEligible(r, state));
}

export function formatFusionProgress(recipe: FusionRecipeSpec, state: UpgradeBuildState): string {
  const parts: string[] = [];
  for (const s of recipe.requiredSlots) {
    const lv = state.slotLevels[s] ?? 0;
    parts.push(`${s === 'sword' ? '剑' : s === 'ice' ? '冰' : s === 'lightning' ? '雷' : '火'} ${lv}/${recipe.minSlotLevel}阶`);
  }
  if (recipe.requiredBranch) {
    const hasBranch = Object.values(state.branches ?? {}).includes(recipe.requiredBranch);
    parts.push(hasBranch ? '万剑归宗✓' : '需万剑归宗');
  }
  if (recipe.requiredSynergy) {
    const got = state.synergyCounts?.[recipe.requiredSynergy.id] ?? 0;
    parts.push(`因果 ${Math.min(got, recipe.requiredSynergy.minCount)}/${recipe.requiredSynergy.minCount}`);
  } else if (recipe.id === 'fusion_myriad_thunder') {
    parts.push(`因果 ${Math.min(state.causalCount, 5)}/5`);
  }
  if (recipe.requiresTriTower) {
    parts.push(state.triTowerActivated || state.activeTowerCount >= 3 ? '三塔已成' : '需三塔大阵');
  }
  return parts.join(' · ');
}

// ==================== 四档阶梯式「因果连击 × 天道异象」（5 / 15 / 30 / 50） ====================

export const CAUSAL_TIERS: readonly CausalTierSpec[] = [
  {
    tier: 1,
    minCombo: 5,
    name: '灵气涌潮',
    icon: '🌊',
    color: '#38bdf8',
    damageBonusPct: 15,
    phenomenonName: '灵气涌潮',
    phenomenonDesc: '全屏吸聚经验晶核并返还全法术冷却',
  },
  {
    tier: 2,
    minCombo: 15,
    name: '法则共鸣',
    icon: '⚡',
    color: '#c084fc',
    damageBonusPct: 35,
    phenomenonName: '法则光柱',
    phenomenonDesc: '战场中央降下主导元素法则光柱，强力增幅阵地灵脉',
  },
  {
    tier: 3,
    minCombo: 30,
    name: '因果改写',
    icon: '☯️',
    color: '#f472b6',
    damageBonusPct: 60,
    phenomenonName: '万法通明',
    phenomenonDesc: '6 秒内所有法术自动附带另一主导元素，连环触发双反应',
  },
  {
    tier: 4,
    minCombo: 50,
    name: '鸿蒙天劫',
    icon: '🌩️',
    color: '#fde047',
    damageBonusPct: 90,
    phenomenonName: '天道审判',
    phenomenonDesc: '触发全屏天道审判大招：清弹幕、削大妖 25% 护盾并掉灵石',
  },
];

export function getCausalTierForCombo(combo: number): CausalTierSpec | null {
  for (let i = CAUSAL_TIERS.length - 1; i >= 0; i--) {
    if (combo >= CAUSAL_TIERS[i].minCombo) return CAUSAL_TIERS[i];
  }
  return null;
}

export function getCausalTierLevel(combo: number): CausalTierLevel {
  return getCausalTierForCombo(combo)?.tier ?? 0;
}

/**
 * Uncaps the old 8-combo (+48%) ceiling smoothly up to 50+ combo (+90% max):
 *   0-4: +3% per combo (0%..12%)
 *   5-14 (Tier 1 灵气涌潮): 15%..33%
 *   15-29 (Tier 2 法则共鸣): 35%..58%
 *   30-49 (Tier 3 因果改写): 60%..88%
 *   50+ (Tier 4 鸿蒙天劫): 90% cap
 */
export function computeCausalDamageMult(combo: number): number {
  const c = Math.max(0, Math.floor(combo));
  if (c < 5) return 1 + c * 0.03;
  if (c < 15) return 1.15 + ((c - 5) / 10) * 0.18;
  if (c < 30) return 1.35 + ((c - 15) / 15) * 0.23;
  if (c < 50) return 1.6 + ((c - 30) / 20) * 0.28;
  return 1.9;
}
