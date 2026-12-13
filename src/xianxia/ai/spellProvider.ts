import { analytics } from '../../platform/analytics';
import { ELEMENT_META } from '../content/elements';
import {
  ElementType,
  SoulCoreInfusion,
  SpellCarrier,
  SpellModifier,
  SpellRank,
  SpellSpec,
  SpellTrigger,
  TRAJECTORY_LABELS,
  TRIGGER_LABELS,
  TowerKind,
  TrajectoryBehavior,
} from '../core/types';
import {
  SECRET_MANTRA_CATALOG,
  SecretMantraSpec,
  buildSecretSpellSpec,
  getSecretMantraClue,
  getSecretMantraSpec,
  matchSecretMantra,
} from './secretMantras';
import {
  ForgePityState,
  UGC_FRIENDLY_BLOCK_MSG,
  computeMantraSkeletonKey,
  getForgePityState,
  mantraSkeletonCache,
  recordForgeAndResolvePity,
  rollRandomInspirationMantra,
  sanitizeMantraInput,
  sanitizeSpellOutput,
} from './ugcGuard';

export {
  SECRET_MANTRA_CATALOG,
  UGC_FRIENDLY_BLOCK_MSG,
  buildSecretSpellSpec,
  getForgePityState,
  getSecretMantraClue,
  getSecretMantraSpec,
  mantraSkeletonCache,
  matchSecretMantra,
  rollRandomInspirationMantra,
  sanitizeMantraInput,
  sanitizeSpellOutput,
};
export type { ForgePityState, SecretMantraSpec };

export const SPELL_RANK_ORDER: readonly SpellRank[] = [
  '玄阶上品',
  '地阶极品',
  '天阶神通',
  '鸿蒙仙法',
  '创世大道',
];

export function promoteSpellRank(rank?: SpellRank): SpellRank {
  const idx = rank ? SPELL_RANK_ORDER.indexOf(rank) : 2;
  const safeIdx = idx < 0 ? 2 : idx;
  return SPELL_RANK_ORDER[Math.min(SPELL_RANK_ORDER.length - 1, safeIdx + 1)];
}

export interface PresetMantra {
  label: string;
  mantra: string;
  hint: string;
}

export const PRESET_MANTRAS: PresetMantra[] = [
  {
    label: '☯️ 八卦剑域 + 尸爆引雷',
    mantra: '脚下展开八卦剑域增幅攻速，斩妖触发连环尸爆并暴击引下九霄天雷',
    hint: '站阵内全法术攻速 +47% + 多米诺尸爆',
  },
  {
    label: '🐉 冰龙游走 + 冲刺联动',
    mantra: '御剑冲刺时召唤冰龙蜿蜒留冰道破炎魔盾，结束炸出十二冰环',
    hint: '专克火焰大妖 + 冰面导电',
  },
  {
    label: '🌀 黑洞吞噬 + 终结环爆',
    mantra: '释放虚空黑洞吸聚满屏小妖，消散时终结剑环分裂收割',
    hint: '靠近火龙卷可吞火变大！',
  },
  {
    label: '🪃 回旋烈焰分裂剑雨',
    mantra: '万剑回旋二段穿刺命中分裂子剑，斩杀触发连环业火尸爆',
    hint: '剑过火海再附魔烈焰！',
  },
  {
    label: '⛰️ 五指山处决拍扁',
    mantra: '天降五指山重陨石把冻结小妖直接处决拍扁并引爆冲击波',
    hint: '对冻结/眩晕目标触发斩杀！',
  },
];

export interface SpellForgeRequest {
  mantra: string;
  realmLevel: number;
  forcedPrimary?: ElementType;
  forcedCarrier?: SpellCarrier;
  inputType?: 'preset' | 'free' | 'dice';
  /** Skip advancing 10/50 pity counters (e.g. temporary boss-counter loan). */
  skipPity?: boolean;
  /** Internal flag to suppress duplicate BI events when RemoteLlm delegates to fallback. */
  suppressAnalytics?: boolean;
}

export class SpellUgcBlockedError extends Error {
  public readonly blockedReason: 'sensitive' | 'jailbreak' | 'empty';
  public readonly friendlyMessage: string;

  constructor(friendlyMessage: string, blockedReason: 'sensitive' | 'jailbreak' | 'empty' = 'sensitive') {
    super(friendlyMessage);
    this.name = 'SpellUgcBlockedError';
    this.blockedReason = blockedReason;
    this.friendlyMessage = friendlyMessage;
  }
}

export type SpellForgeOutcome =
  | {
      ok: true;
      spell: SpellSpec;
      cacheLayer: 'L1' | 'L2' | 'L3';
      pityTriggered: 'hongmeng' | 'tianjie' | null;
      pityState: ForgePityState;
      secretMantraId?: string;
    }
  | {
      ok: false;
      blockedReason: 'sensitive' | 'jailbreak' | 'empty';
      friendlyMessage: string;
    };

export interface SpellAiProvider {
  readonly id: string;
  readonly label: string;
  forgeSpell(req: SpellForgeRequest): Promise<SpellSpec>;
}

const DEFAULT_FALLBACK_MANTRA = '脚下展开八卦剑域触发连环尸爆';

function isPresetMantraText(mantra: string): boolean {
  return PRESET_MANTRAS.some((p) => p.mantra === mantra);
}

function applyRankUpgradeScaling(spell: SpellSpec, newRank: SpellRank, realmLevel: number): SpellSpec {
  if (spell.rank === newRank) return spell;
  const oldMult =
    spell.rank === '创世大道'
      ? 1.55
      : spell.rank === '鸿蒙仙法'
        ? 1.38
        : spell.rank === '天阶神通'
          ? 1.24
          : spell.rank === '地阶极品'
            ? 1.12
            : 1.0;
  const newMult =
    newRank === '创世大道'
      ? 1.55
      : newRank === '鸿蒙仙法'
        ? 1.38
        : newRank === '天阶神通'
          ? 1.24
          : newRank === '地阶极品'
            ? 1.12
            : 1.0;
  const ratio = newMult / oldMult;
  return enforceRealmBudget(
    {
      ...spell,
      rank: newRank,
      stars: newRank === '创世大道' || newRank === '鸿蒙仙法' || newRank === '天阶神通' ? 5 : 4,
      baseDamage: Math.round(spell.baseDamage * ratio),
    },
    realmLevel
  );
}

const ELEMENT_KEYWORDS: Record<ElementType, string[]> = {
  water: ['水', '冰', '寒', '雪', '霜', '海', '浪', '冻', '雨', '沧', '灭'],
  fire: ['火', '炎', '焰', '焚', '爆', '熔', '烧', '阳', '烈', '红', '辣', '怨', '怒'],
  metal: ['金', '剑', '刀', '刃', '斩', '锋', '枪', '铁', '破', '庚', '罡'],
  wood: ['木', '藤', '毒', '草', '花', '森', '缠', '生', '青'],
  earth: ['土', '石', '山', '岳', '陨', '掌', '镇', '压', '拍', '重', '岩', '佛'],
  thunder: ['雷', '电', '霆', '闪', '霹', '雳', '霄', '紫', '麻', '轰'],
  void: ['虚', '空', '黑', '洞', '星', '宇', '吞', '噬', '渊', '老板', '996'],
};

const CARRIER_KEYWORDS: Record<SpellCarrier, string[]> = {
  sword_domain: ['剑域', '八卦', '领域', '脚下', '大阵', '增幅', '阵眼'],
  ice_dragon: ['游龙', '冰龙', '蛟龙', '冰道', '蜿蜒', '蛇'],
  deploy_turret: ['灵塔', '阵塔', '法坛', '残碑', '炮台', '立起', '布置'],
  black_hole: ['黑洞', '吸聚', '吞噬', '漩涡', '虚空', '渊'],
  meteor_slam: ['陨石', '五指', '巨掌', '拍扁', '砸', '镇压', '处决'],
  frost_wave: ['寒潮', '冰浪', '海啸', '冰墙'],
  chain_nova: ['雷链', '电网', '九霄', '雷暴', '核爆'],
  flame_vortex: ['龙卷', '旋风', '火海', '爆炒', '炉'],
  sword_rain: ['剑雨', '万剑', '飞剑', '暴雨', '穿刺'],
  sword_fan: ['扇形', '散射'],
};

const CARRIER_NAMES: Record<SpellCarrier, string> = {
  sword_domain: '地面八卦剑域（站阵内全法术攻速+47%）',
  ice_dragon: '8节游龙蛇行（沿途铺4秒导电冰霜道）',
  deploy_turret: '实体3D阵法灵塔（多塔自动拉激光光栅）',
  black_hole: '虚空黑洞漩涡（可吞噬火龙卷升级膨胀）',
  meteor_slam: '天降巨陨镇压（拍扁小怪+处决冻结目标）',
  frost_wave: '宽幅极寒冰浪（冻结大群+破炎魔护盾）',
  chain_nova: '高压连锁雷网（沿冰面全图导电引爆）',
  flame_vortex: '焚天火龙卷（卷怪浮空+点燃途径飞剑）',
  sword_rain: '漫天追踪剑雨（过火附魔+高频割草）',
  sword_fan: '扇形破甲飞剑',
};

const TRIGGER_KEYWORDS: Record<SpellTrigger, string[]> = {
  on_hit_split: ['分裂', '子剑', '散裂', '一化三', '溅射'],
  on_kill_explode: ['尸爆', '连环', '炸', '多米诺', '死后', '爆破', '怨气'],
  on_crit_lightning: ['引雷', '天雷', '落雷', '暴击', '天劫', '劈'],
  on_expire_nova: ['终结', '环爆', '消散', '冰环', '剑环', '十二'],
  on_dash_cast: ['冲刺', '闪避', '身法', '瞬移', '走位', '踏'],
};

const MODIFIER_KEYWORDS: Record<SpellModifier, string[]> = {
  pierce: ['穿', '透', '贯', '破'],
  split: ['分', '裂', '多', '漫天', '万', '群', '双'],
  vortex: ['吸', '聚', '卷', '拉', '吞'],
  shatter: ['爆', '碎', '炸', '灭', '轰', '处决'],
  giant: ['巨', '大', '山', '重', '五指', '天降'],
  rapid: ['极速', '连', '狂', '暴雨', '疾', '快'],
};

const PREFIX_BY_ELEMENT: Record<ElementType, string[]> = {
  water: ['太阴玄冰', '沧溟游龙', '九幽冰魄', '碧海灭焰'],
  fire: ['焚天业火', '赤霄红莲', '九阳熔世', '离火燎原'],
  metal: ['太白庚金', '万剑归宗', '诛仙回旋', '天罡斩妖'],
  wood: ['青帝万藤', '幽冥毒噬', '枯荣缠岳', '苍木镇魂'],
  earth: ['镇岳五指', '混元崩山', '玄黄坠星', '太古重渊'],
  thunder: ['九霄神雷', '紫府天劫', '太清御电', '奔雷灭世'],
  void: ['鸿蒙黑洞', '太虚吞天', '归墟星陨', '无极湮灭'],
};

const SUFFIX_BY_CARRIER: Record<SpellCarrier, string[]> = {
  sword_domain: ['八卦剑域', '太极杀阵'],
  ice_dragon: ['冰龙诀', '寒潮游龙'],
  sword_fan: ['流光剑', '散星斩'],
  sword_rain: ['剑雨诀', '回旋剑录'],
  black_hole: ['归墟涡', '吞天印'],
  meteor_slam: ['镇魔掌', '陨星坠'],
  frost_wave: ['破盾潮', '玄冰斩'],
  chain_nova: ['感电狱', '九雷网'],
  flame_vortex: ['火龙卷', '焚世旋'],
  deploy_turret: ['镇妖塔', '聚灵坛'],
};

function hashText(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Recommends concrete cross-spell causal synergies based on the forged spell's carrier & elements.
 */
function buildCausalPartnerHint(
  primary: ElementType,
  secondary: ElementType,
  carrier: SpellCarrier
): string {
  if (carrier === 'sword_domain') {
    return '推荐因果搭档：站于剑域阵眼内释法触发【剑域回响】双倍连发，配合双灵塔光栅触发【阵塔协击】！';
  }
  if (carrier === 'black_hole') {
    return '推荐因果搭档：靠近【八卦火域】可触发【黑洞吞火】化作星炎超新星，聚怪接【连环尸爆】满屏清场！';
  }
  if (carrier === 'deploy_turret') {
    return '推荐因果搭档：场上摆出 ≥2 座灵塔拉光栅挂【导电引印】打【阵塔协击】，3 座连通激发【三塔诛仙大阵】！';
  }
  if (primary === 'fire' || carrier === 'flame_vortex') {
    return '推荐因果搭档：让【万剑诀】穿火触发【剑过火海】燃刃，靠近【虚空黑洞】喂养吞火，或接【九霄雷链】引爆【雷火天劫】！';
  }
  if (primary === 'water' || carrier === 'ice_dragon' || carrier === 'frost_wave') {
    return '推荐因果搭档：铺出冰霜道后接【九霄雷链】触发全图【冰面导电】与【极寒超导（易伤+35%）】，并 300% 极速破炎魔盾！';
  }
  if (primary === 'thunder' || carrier === 'chain_nova') {
    return '推荐因果搭档：配合【沧溟冰龙】冰道触发全图【极寒超导（4 分叉+易伤）】，或劈中【八卦火域】灼烧怪引爆【雷火天劫】！';
  }
  if (primary === 'earth' || carrier === 'meteor_slam') {
    return '推荐因果搭档：重陨砸击冻结目标触发 2.5×【碎冰爆击】，砸击灼烧目标引爆大范围【熔岩震爆】！';
  }
  if (primary === 'wood') {
    return '推荐因果搭档：为怪潮挂毒后接【八卦火域】或【九霄雷链】，引爆超大半径【业火毒爆】！';
  }
  if (secondary === 'fire') {
    return '推荐因果搭档：飞剑自带灼烧并可穿过【八卦火域】二次燃刃，配合【九霄雷链】连环引爆【雷火天劫】！';
  }
  return '推荐因果搭档：齐发飞剑穿过【八卦火域】触发【剑过火海】，或斩击【沧溟冰龙】冻结目标触发 2.5×【碎冰爆击】！';
}

export function enforceRealmBudget(raw: SpellSpec, realmLevel: number): SpellSpec {
  const isGenesis = raw.rank === '创世大道';
  const maxDamage = Math.round(140 * (1 + (realmLevel - 1) * 0.28) * (isGenesis ? 1.25 : 1.0));
  const minDamage = 28;
  const minCooldown = raw.carrier === 'deploy_turret' ? 4.0 : isGenesis ? 1.2 : 1.35;
  const maxRadius = isGenesis ? 9.6 : 8.8;
  const maxTriggers = isGenesis || (raw.devourCount ?? 0) > 0 ? 4 : 3;

  return {
    ...raw,
    baseDamage: Math.max(minDamage, Math.min(maxDamage, Math.round(raw.baseDamage))),
    baseCooldown: Number(Math.max(minCooldown, Math.min(8.0, raw.baseCooldown)).toFixed(2)),
    baseRadius: Number(Math.max(2.6, Math.min(maxRadius, raw.baseRadius)).toFixed(1)),
    baseCount: Math.max(1, Math.min(isGenesis ? 20 : 18, Math.round(raw.baseCount))),
    pierce: Math.max(1, Math.min(10, Math.round(raw.pierce))),
    triggers: (raw.triggers ?? []).slice(0, maxTriggers),
  };
}

/**
 * AI 自创神通 · 三向炼化②「吞噬升阶」：
 * 将新推演的口诀神通作为炼法材料喂给当前本命神通——
 * 品阶跃升（最高「创世大道」）、继承 1 条未拥有的因果词条（上限 4 条）与新副元素、同步提升威力与缩减冷却！
 */
export function devourForgeSpell(
  existing: SpellSpec,
  material: SpellSpec,
  realmLevel: number
): SpellSpec {
  const nextRank = promoteSpellRank(existing.rank);
  const devourCount = (existing.devourCount ?? 0) + 1;
  const mergedTriggers: SpellTrigger[] = [...existing.triggers];
  const inheritedTrigger = material.triggers.find((t) => !mergedTriggers.includes(t));
  if (inheritedTrigger && mergedTriggers.length < 4) {
    mergedTriggers.push(inheritedTrigger);
  }

  const mergedMods: SpellModifier[] = [...existing.modifiers];
  const inheritedMod = material.modifiers.find((m) => !mergedMods.includes(m));
  if (inheritedMod && mergedMods.length < 4) {
    mergedMods.push(inheritedMod);
  }

  const nextSecondary: ElementType =
    material.primary !== existing.primary ? material.primary : existing.secondary;
  const pMeta = ELEMENT_META[existing.primary];
  const sMeta = ELEMENT_META[nextSecondary];
  const trigText = mergedTriggers.map((t) => `${TRIGGER_LABELS[t].icon}${TRIGGER_LABELS[t].name}`).join(' + ');
  const partnerHint = buildCausalPartnerHint(existing.primary, nextSecondary, existing.carrier);

  const evolved: SpellSpec = {
    ...existing,
    rank: nextRank,
    stars: 5,
    devourCount,
    secondary: nextSecondary,
    triggers: mergedTriggers,
    modifiers: mergedMods,
    baseDamage: Math.round(existing.baseDamage * 1.18),
    baseCooldown: Number((existing.baseCooldown * 0.94).toFixed(2)),
    baseRadius: Number((existing.baseRadius * 1.06).toFixed(1)),
    pierce: existing.pierce + 1,
    verdict: `吞噬《${material.name}》晋升【${nextRank}】！保留原形态并融合 ${trigText}，副脉化为${sMeta.icon}${sMeta.label}！`,
    logicSummary: {
      stage1: `${pMeta.icon}${pMeta.label}/${sMeta.icon}${sMeta.label} · ${CARRIER_NAMES[existing.carrier]}（吞噬×${devourCount}）`,
      stage2: `轨迹：${TRAJECTORY_LABELS[existing.trajectory]} · 冷却 ${(existing.baseCooldown * 0.94).toFixed(1)}秒`,
      stage3: `${trigText} · ${partnerHint}`,
      partnerHint,
    },
    radar: existing.radar
      ? {
          power: Math.min(99, existing.radar.power + 7),
          range: Math.min(99, existing.radar.range + 4),
          speed: Math.min(99, existing.radar.speed + 4),
          control: Math.min(99, existing.radar.control + 3),
          crit: Math.min(99, existing.radar.crit + 6),
        }
      : undefined,
  };

  return sanitizeSpellOutput(enforceRealmBudget(evolved, Math.max(realmLevel, realmLevel + devourCount)));
}

const CORE_BONUS_BY_RANK: Record<SpellRank, number> = {
  玄阶上品: 0.1,
  地阶极品: 0.14,
  天阶神通: 0.18,
  鸿蒙仙法: 0.22,
  创世大道: 0.28,
};

/**
 * AI 自创神通 · 三向炼化③「炼化魂核」：
 * 将新推演口诀提炼为一枚法术魂核，灌注入 1~4 号核心基础槽位，赋予其副元素转化 + 1 条专属因果词条 + 百分比增伤！
 */
export function extractSoulCore(forged: SpellSpec): SoulCoreInfusion {
  const rank: SpellRank = forged.rank ?? '天阶神通';
  const trigger: SpellTrigger = forged.triggers[0] ?? 'on_hit_split';
  return {
    sourceSpellName: forged.name,
    element: forged.primary,
    trigger,
    icon: ELEMENT_META[forged.primary].icon,
    rank,
    bonusDamagePct: CORE_BONUS_BY_RANK[rank] ?? 0.16,
  };
}

export function formatSoulCoreLabel(core: SoulCoreInfusion): string {
  const el = ELEMENT_META[core.element];
  const tr = TRIGGER_LABELS[core.trigger];
  return `${el.icon}${el.label}魂核（${tr.name} · 伤+${Math.round(core.bonusDamagePct * 100)}%）`;
}

/**
 * 3-Stage Causal Logic AI Semantic Compiler!
 * Compiles natural Chinese player mantras into:
 *   Stage 1: Primary/Secondary Elements + 3D Carrier Form
 *   Stage 2: Flight/Movement Trajectory (Homing / Boomerang / Slither) + Modifiers
 *   Stage 3: 2-3 Composable Causal Triggers (Corpse Explosion / Hit Split / Crit Thunder / Expire Nova / Dash Cast)
 */
export class LocalSemanticSpellProvider implements SpellAiProvider {
  public readonly id = 'local_semantic';
  public readonly label = '本地因果道法编译器 (0ms)';

  public async forgeSpell(req: SpellForgeRequest): Promise<SpellSpec> {
    const startTs = Date.now();
    const rawMantra = req.mantra.trim() || DEFAULT_FALLBACK_MANTRA;
    const inputType = req.inputType ?? (isPresetMantraText(rawMantra) ? 'preset' : 'free');
    const guard = sanitizeMantraInput(rawMantra);
    if (!req.suppressAnalytics) {
      analytics.track('ai_forge_submit', {
        input_type: inputType,
        mantra_len: rawMantra.length,
        sec_check_pass: guard.ok,
      });
    }
    if (!guard.ok) {
      throw new SpellUgcBlockedError(
        guard.friendlyMessage ?? UGC_FRIENDLY_BLOCK_MSG,
        guard.blockedReason ?? 'sensitive'
      );
    }

    const mantra = guard.cleaned;

    // 0. Check 30 Hidden Xianxia / Viral Secret Mantras AFTER UGC safety guard!
    const matchedSecret = matchSecretMantra(mantra);
    if (matchedSecret) {
      const baseSecret = buildSecretSpellSpec(matchedSecret, req.realmLevel, mantra);
      const baseRank: SpellRank = baseSecret.rank ?? '天阶神通';
      const resolvedRank = req.skipPity ? baseRank : recordForgeAndResolvePity(baseRank).rank;
      const upgraded = applyRankUpgradeScaling(baseSecret, resolvedRank, req.realmLevel);
      const secretResult = sanitizeSpellOutput(enforceRealmBudget(upgraded, req.realmLevel));
      (secretResult as SpellSpec & { secretMantraId?: string }).secretMantraId = matchedSecret.id;
      if (!req.suppressAnalytics) {
        analytics.track('ai_forge_result', {
          input_type: inputType,
          cache_layer: 'L1',
          sec_check_pass: true,
          spell_rank: secretResult.rank ?? resolvedRank,
          latency_ms: Math.max(0, Date.now() - startTs),
        });
      }
      return secretResult;
    }

    const skeletonKey = computeMantraSkeletonKey(mantra, req.realmLevel, req.forcedPrimary, req.forcedCarrier);
    const cached = mantraSkeletonCache.get(skeletonKey);
    if (cached) {
      // Roll fresh pre-pity rank on cache hit so pity-boosted spells never poison the cache
      const freshSeed = hashText(`${mantra}_${Date.now()}_${req.realmLevel}`);
      const freshRoll = (freshSeed + mantra.length * 13 + cached.triggers.length * 11) % 100;
      const rolledRank: SpellRank =
        freshRoll > 78
          ? '鸿蒙仙法'
          : freshRoll > 48
            ? '天阶神通'
            : freshRoll > 18
              ? '地阶极品'
              : '玄阶上品';
      const resolvedRank = req.skipPity ? rolledRank : recordForgeAndResolvePity(rolledRank).rank;
      const upgraded = applyRankUpgradeScaling(cached, resolvedRank, req.realmLevel);
      const result = sanitizeSpellOutput({
        ...upgraded,
        id: `forged_l2_${Date.now()}_${hashText(mantra) % 999}`,
        mantra,
      });
      if (!req.suppressAnalytics) {
        analytics.track('ai_forge_result', {
          input_type: inputType,
          cache_layer: inputType === 'preset' ? 'L1' : 'L2',
          sec_check_pass: true,
          spell_rank: result.rank ?? resolvedRank,
          latency_ms: Math.max(0, Date.now() - startTs),
        });
      }
      return result;
    }

    const seed = hashText(mantra + '_' + req.realmLevel);

    // 1. Elements
    const elScores: { el: ElementType; score: number }[] = (
      Object.keys(ELEMENT_KEYWORDS) as ElementType[]
    ).map((el) => {
      let score = 0;
      for (const kw of ELEMENT_KEYWORDS[el]) {
        if (mantra.includes(kw)) score += kw.length >= 2 ? 3 : 2;
      }
      if (req.forcedPrimary === el) score += 12;
      return { el, score };
    });
    elScores.sort((a, b) => b.score - a.score);

    const primary: ElementType =
      elScores[0].score > 0
        ? elScores[0].el
        : (['water', 'thunder', 'fire', 'metal', 'void'] as ElementType[])[seed % 5];

    const secondary: ElementType =
      elScores[1].score > 0
        ? elScores[1].el
        : primary === 'water'
          ? 'thunder'
          : primary === 'fire'
            ? 'void'
            : 'metal';

    // 2. Carrier
    let carrier: SpellCarrier = req.forcedCarrier ?? 'sword_rain';
    if (!req.forcedCarrier) {
      let bestC: SpellCarrier = 'sword_rain';
      let bestScore = 0;
      for (const c of Object.keys(CARRIER_KEYWORDS) as SpellCarrier[]) {
        let s = 0;
        for (const kw of CARRIER_KEYWORDS[c]) {
          if (mantra.includes(kw)) s += kw.length >= 2 ? 4 : 2;
        }
        if (s > bestScore) {
          bestScore = s;
          bestC = c;
        }
      }
      if (bestScore > 0) {
        carrier = bestC;
      } else {
        const fallbackByEl: Record<ElementType, SpellCarrier> = {
          metal: 'sword_domain',
          water: 'ice_dragon',
          fire: 'flame_vortex',
          thunder: 'chain_nova',
          earth: 'meteor_slam',
          wood: 'flame_vortex',
          void: 'black_hole',
        };
        carrier = fallbackByEl[primary];
      }
    }

    // 3. Trajectory Logic
    let trajectory: TrajectoryBehavior = 'homing';
    if (/回旋|往返|二段/.test(mantra)) trajectory = 'boomerang';
    else if (carrier === 'ice_dragon' || /游走|蛇|蜿蜒/.test(mantra)) trajectory = 'slither';
    else if (/追踪|锁敌|拐弯/.test(mantra)) trajectory = 'homing';
    else trajectory = (['homing', 'boomerang', 'straight'] as TrajectoryBehavior[])[seed % 3];

    // 4. Causal Triggers (always guarantee at least 2 exciting triggers!)
    const triggers: SpellTrigger[] = [];
    for (const trig of Object.keys(TRIGGER_KEYWORDS) as SpellTrigger[]) {
      if (TRIGGER_KEYWORDS[trig].some((kw) => mantra.includes(kw))) {
        triggers.push(trig);
      }
    }
    const fallbackTriggers: SpellTrigger[] = [
      'on_kill_explode',
      'on_hit_split',
      'on_crit_lightning',
      'on_expire_nova',
      'on_dash_cast',
    ];
    while (triggers.length < 2) {
      const pick = fallbackTriggers[(seed + triggers.length * 3) % fallbackTriggers.length];
      if (!triggers.includes(pick)) triggers.push(pick);
    }
    const finalTriggers = triggers.slice(0, 3);

    // 5. Modifiers
    const modifiers: SpellModifier[] = [];
    for (const mod of Object.keys(MODIFIER_KEYWORDS) as SpellModifier[]) {
      if (MODIFIER_KEYWORDS[mod].some((kw) => mantra.includes(kw))) {
        modifiers.push(mod);
      }
    }
    const defaultMods: SpellModifier[] = ['shatter', 'pierce', 'split', 'vortex', 'giant', 'rapid'];
    while (modifiers.length < 2) {
      const pick = defaultMods[(seed + modifiers.length * 7) % defaultMods.length];
      if (!modifiers.includes(pick)) modifiers.push(pick);
    }
    const finalMods = modifiers.slice(0, 3);

    // 6. Rank & Realm Budget (+ 10/50 鸿蒙保底炉)
    const rankRoll = (seed + mantra.length * 13 + finalTriggers.length * 11) % 100;
    const rolledRank: SpellRank =
      rankRoll > 70 || finalTriggers.length >= 3
        ? '鸿蒙仙法'
        : rankRoll > 42
          ? '天阶神通'
          : rankRoll > 16
            ? '地阶极品'
            : '玄阶上品';
    const rank: SpellRank = req.skipPity ? rolledRank : recordForgeAndResolvePity(rolledRank).rank;

    const stars = rank === '鸿蒙仙法' || rank === '天阶神通' ? 5 : rank === '地阶极品' ? 4 : 3;
    const rankMult = rank === '鸿蒙仙法' ? 1.38 : rank === '天阶神通' ? 1.24 : rank === '地阶极品' ? 1.12 : 1.0;
    const realmBudget = (1 + (req.realmLevel - 1) * 0.24) * rankMult;

    const isRapid = finalMods.includes('rapid');
    const isGiant = finalMods.includes('giant');
    const isSplit = finalMods.includes('split');

    const baseCooldown =
      (carrier === 'deploy_turret'
        ? 5.2
        : carrier === 'sword_domain'
          ? 5.4
          : carrier === 'black_hole'
            ? 3.8
            : carrier === 'meteor_slam'
              ? 3.0
              : 2.4) * (isRapid ? 0.78 : 1);

    const baseDamage = Math.round(
      (carrier === 'meteor_slam' ? 98 : carrier === 'ice_dragon' ? 68 : 56) *
        realmBudget *
        (isGiant ? 1.2 : 1)
    );
    const baseRadius =
      (carrier === 'sword_domain' ? 6.6 : carrier === 'black_hole' ? 6.2 : 5.0) *
      (isGiant ? 1.2 : 1);
    const baseCount =
      carrier === 'sword_rain'
        ? isSplit
          ? 14
          : 10
        : carrier === 'chain_nova'
          ? isSplit
            ? 18
            : 12
          : carrier === 'meteor_slam'
            ? isSplit
              ? 5
              : 3
            : isSplit
              ? 2
              : 1;

    const towerKind: TowerKind | undefined =
      carrier === 'deploy_turret'
        ? primary === 'water'
          ? 'frost_altar'
          : primary === 'metal'
            ? 'sword_monolith'
            : 'thunder_pagoda'
        : undefined;

    const prefixes = PREFIX_BY_ELEMENT[primary];
    const suffixes = SUFFIX_BY_CARRIER[carrier];
    const prefix = prefixes[seed % prefixes.length];
    const suffix = suffixes[(seed >> 3) % suffixes.length];
    const isMeme = /老板|996|加班|周一|怨气|摸鱼|打工/.test(mantra);
    const name = isMeme ? `怨气${prefix.slice(0, 2)}${suffix}` : `${prefix}${suffix}`;

    const pMeta = ELEMENT_META[primary];
    const sMeta = ELEMENT_META[secondary];
    const trigText = finalTriggers.map((t) => `${TRIGGER_LABELS[t].icon}${TRIGGER_LABELS[t].name}`).join(' + ');
    const partnerHint = buildCausalPartnerHint(primary, secondary, carrier);

    const verdict = `起手「${CARRIER_NAMES[carrier].split('（')[0]}」，演化「${TRAJECTORY_LABELS[trajectory]}」，命中/斩杀连环触发 ${trigText}！⛓️ ${partnerHint}`;

    const compiled: SpellSpec = {
      id: `forged_${Date.now()}_${seed % 999}`,
      name,
      icon: pMeta.icon,
      mantra,
      rank,
      stars,
      primary,
      secondary,
      carrier,
      trajectory,
      modifiers: finalMods,
      triggers: finalTriggers,
      baseCooldown,
      baseDamage,
      baseRadius,
      baseCount,
      pierce: finalMods.includes('pierce') ? 5 : 3,
      towerKind,
      isCustom: true,
      verdict,
      logicSummary: {
        stage1: `${pMeta.icon}${pMeta.label}/${sMeta.icon}${sMeta.label} · ${CARRIER_NAMES[carrier]}`,
        stage2: `轨迹：${TRAJECTORY_LABELS[trajectory]} · 调息 ${baseCooldown.toFixed(1)}秒`,
        stage3: `${trigText} · ${partnerHint}`,
        partnerHint,
      },
      radar: {
        power: Math.min(99, Math.round(64 + (rankMult - 1) * 78 + (isGiant ? 12 : 0))),
        range: Math.min(99, Math.round(56 + baseRadius * 6)),
        speed: Math.min(99, Math.round(98 - baseCooldown * 9)),
        control: Math.min(
          99,
          Math.round(
            primary === 'water' || primary === 'void' || carrier === 'sword_domain' || carrier === 'ice_dragon'
              ? 94
              : 70
          )
        ),
        crit: Math.min(99, Math.round(68 + finalTriggers.length * 9)),
      },
    };

    const finalSpell = sanitizeSpellOutput(enforceRealmBudget(compiled, req.realmLevel));
    // Cache pre-pity baseline (capped at 地阶极品) to prevent pity-boosted cache poisoning
    const cacheBaseRank: SpellRank = rolledRank === '玄阶上品' ? '玄阶上品' : '地阶极品';
    mantraSkeletonCache.set(skeletonKey, applyRankUpgradeScaling(finalSpell, cacheBaseRank, req.realmLevel));
    if (!req.suppressAnalytics) {
      analytics.track('ai_forge_result', {
        input_type: inputType,
        cache_layer: inputType === 'preset' ? 'L1' : 'L2',
        sec_check_pass: true,
        spell_rank: finalSpell.rank ?? rank,
        latency_ms: Math.max(0, Date.now() - startTs),
      });
    }
    return finalSpell;
  }
}

export class RemoteLlmSpellProvider implements SpellAiProvider {
  public readonly id = 'remote_llm';
  public readonly label = '云端大模型因果引擎';
  private endpoint: string;
  private apiKey?: string;
  private fallback = new LocalSemanticSpellProvider();

  constructor(endpoint: string, apiKey?: string) {
    this.endpoint = endpoint;
    this.apiKey = apiKey;
  }

  public async forgeSpell(req: SpellForgeRequest): Promise<SpellSpec> {
    const startTs = Date.now();
    const rawMantra = req.mantra.trim() || DEFAULT_FALLBACK_MANTRA;
    const inputType = req.inputType ?? (isPresetMantraText(rawMantra) ? 'preset' : 'free');
    const guard = sanitizeMantraInput(rawMantra);
    if (!guard.ok) {
      analytics.track('ai_forge_submit', {
        input_type: inputType,
        mantra_len: rawMantra.length,
        sec_check_pass: false,
      });
      throw new SpellUgcBlockedError(
        guard.friendlyMessage ?? UGC_FRIENDLY_BLOCK_MSG,
        guard.blockedReason ?? 'sensitive'
      );
    }

    const cleanMantra = guard.cleaned;

    // 0. Check 30 Hidden Secret Mantras first (guaranteed bespoke result, ¥0 LLM cost)
    const matchedSecret = matchSecretMantra(cleanMantra);
    if (matchedSecret) {
      analytics.track('ai_forge_submit', {
        input_type: inputType,
        mantra_len: cleanMantra.length,
        sec_check_pass: true,
      });
      const baseSecret = buildSecretSpellSpec(matchedSecret, req.realmLevel, cleanMantra);
      const baseRank: SpellRank = baseSecret.rank ?? '天阶神通';
      const resolvedRank = req.skipPity ? baseRank : recordForgeAndResolvePity(baseRank).rank;
      const upgraded = applyRankUpgradeScaling(baseSecret, resolvedRank, req.realmLevel);
      const secretResult = sanitizeSpellOutput(enforceRealmBudget(upgraded, req.realmLevel));
      (secretResult as SpellSpec & { secretMantraId?: string }).secretMantraId = matchedSecret.id;
      analytics.track('ai_forge_result', {
        input_type: inputType,
        cache_layer: 'L1',
        sec_check_pass: true,
        spell_rank: secretResult.rank ?? resolvedRank,
        latency_ms: Math.max(0, Date.now() - startTs),
      });
      return secretResult;
    }

    const skeletonKey = computeMantraSkeletonKey(cleanMantra, req.realmLevel, req.forcedPrimary, req.forcedCarrier);
    const cached = mantraSkeletonCache.get(skeletonKey);
    if (cached) {
      analytics.track('ai_forge_submit', {
        input_type: inputType,
        mantra_len: cleanMantra.length,
        sec_check_pass: true,
      });
      const freshSeed = hashText(`${cleanMantra}_${Date.now()}_${req.realmLevel}`);
      const freshRoll = (freshSeed + cleanMantra.length * 13 + cached.triggers.length * 11) % 100;
      const rolledRank: SpellRank =
        freshRoll > 78
          ? '鸿蒙仙法'
          : freshRoll > 48
            ? '天阶神通'
            : freshRoll > 18
              ? '地阶极品'
              : '玄阶上品';
      const resolvedRank = req.skipPity ? rolledRank : recordForgeAndResolvePity(rolledRank).rank;
      const upgraded = applyRankUpgradeScaling(cached, resolvedRank, req.realmLevel);
      const hitSpell = sanitizeSpellOutput({
        ...upgraded,
        id: `cached_${Date.now()}`,
        mantra: cleanMantra,
      });
      analytics.track('ai_forge_result', {
        input_type: inputType,
        cache_layer: 'L2',
        sec_check_pass: true,
        spell_rank: hitSpell.rank ?? resolvedRank,
        latency_ms: Math.max(0, Date.now() - startTs),
      });
      return hitSpell;
    }

    try {
      analytics.track('ai_forge_submit', {
        input_type: inputType,
        mantra_len: cleanMantra.length,
        sec_check_pass: true,
      });
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;
      const res = await fetch(this.endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({ ...req, mantra: cleanMantra }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as Partial<SpellSpec>;
      const base = await this.fallback.forgeSpell({
        ...req,
        mantra: cleanMantra,
        skipPity: true,
        suppressAnalytics: true,
      });
      const rolledRank: SpellRank = (json.rank ?? base.rank ?? '天阶神通') as SpellRank;
      const finalRank = req.skipPity ? rolledRank : recordForgeAndResolvePity(rolledRank).rank;
      const merged: SpellSpec = sanitizeSpellOutput(
        enforceRealmBudget({ ...base, ...json, rank: finalRank, mantra: cleanMantra, isCustom: true }, req.realmLevel)
      );
      const cacheBaseRank: SpellRank = rolledRank === '玄阶上品' ? '玄阶上品' : '地阶极品';
      mantraSkeletonCache.set(skeletonKey, applyRankUpgradeScaling(merged, cacheBaseRank, req.realmLevel));
      analytics.track('ai_forge_result', {
        input_type: inputType,
        cache_layer: 'L3',
        sec_check_pass: true,
        spell_rank: merged.rank ?? finalRank,
        latency_ms: Math.max(0, Date.now() - startTs),
      });
      return merged;
    } catch (err) {
      if (err instanceof SpellUgcBlockedError) throw err;
      return this.fallback.forgeSpell({ ...req, mantra: cleanMantra });
    }
  }
}

/**
 * Safe wrapper for UI callers: runs UGC pre-check, L2 skeleton cache & 10/50 pity
 * without throwing uncaught exceptions on blocked input.
 */
export async function forgeSpellSafe(req: SpellForgeRequest): Promise<SpellForgeOutcome> {
  const beforeStats = mantraSkeletonCache.getStats();
  const beforePity = getForgePityState();
  try {
    const spell = await activeProvider.forgeSpell(req);
    const afterStats = mantraSkeletonCache.getStats();
    const afterPity = getForgePityState();
    const isPreset = req.inputType === 'preset' || isPresetMantraText(req.mantra.trim());
    const cacheLayer: 'L1' | 'L2' | 'L3' = isPreset
      ? 'L1'
      : afterStats.hits > beforeStats.hits
        ? 'L2'
        : activeProvider.id === 'remote_llm'
          ? 'L3'
          : 'L2';
    const pityTriggered: 'hongmeng' | 'tianjie' | null =
      !req.skipPity && beforePity.toNextHongMeng === 1 && spell.rank === '鸿蒙仙法'
        ? 'hongmeng'
        : !req.skipPity && beforePity.toNextTianJie === 1 && (spell.rank === '天阶神通' || spell.rank === '鸿蒙仙法')
          ? 'tianjie'
          : null;
    const secretMantraId = (spell as SpellSpec & { secretMantraId?: string }).secretMantraId;
    return {
      ok: true,
      spell,
      cacheLayer: secretMantraId ? 'L1' : cacheLayer,
      pityTriggered,
      pityState: afterPity,
      ...(secretMantraId ? { secretMantraId } : {}),
    };
  } catch (err) {
    if (err instanceof SpellUgcBlockedError) {
      return {
        ok: false,
        blockedReason: err.blockedReason,
        friendlyMessage: err.friendlyMessage,
      };
    }
    return {
      ok: false,
      blockedReason: 'sensitive',
      friendlyMessage: UGC_FRIENDLY_BLOCK_MSG,
    };
  }
}

let activeProvider: SpellAiProvider = new LocalSemanticSpellProvider();

export function setSpellAiProvider(provider: SpellAiProvider): void {
  activeProvider = provider;
}

export function getSpellAiProvider(): SpellAiProvider {
  return activeProvider;
}
