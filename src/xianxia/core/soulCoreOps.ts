import { ELEMENT_META } from '../content/elements';
import {
  ElementType,
  SoulCoreInfusion,
  SpellCarrier,
  SpellModifier,
  SpellRank,
  SpellSpec,
  SpellTrigger,
  TrajectoryBehavior,
} from './types';

const TRIGGER_LABELS_LITE: Record<SpellTrigger, { name: string; icon: string }> = {
  on_kill_explode: { name: '连环尸爆', icon: '💣' },
  on_hit_split: { name: '命中分裂', icon: '✴️' },
  on_crit_lightning: { name: '暴击引雷', icon: '🌩️' },
  on_expire_nova: { name: '终结剑环', icon: '💥' },
  on_dash_cast: { name: '破招借法', icon: '⚡' },
};

const CARRIER_NAMES_LITE: Record<SpellCarrier, string> = {
  sword_fan: '万剑扇射',
  sword_rain: '天降万剑雨',
  ice_dragon: '沧溟冰龙',
  frost_wave: '极寒冰潮',
  flame_vortex: '八卦火域',
  chain_nova: '九霄雷链',
  meteor_slam: '九天陨星',
  black_hole: '虚空黑洞',
  sword_domain: '八卦剑域',
  deploy_turret: '奇门灵塔',
};

const TRAJECTORY_LABELS_LITE: Record<TrajectoryBehavior, string> = {
  straight: '极速直刺',
  homing: '灵识追踪',
  boomerang: '回旋折返',
  slither: '游龙摆尾',
  seek_chain: '凌霄追索',
};

const CORE_BONUS_BY_RANK: Record<SpellRank, number> = {
  玄阶上品: 0.1,
  地阶极品: 0.14,
  天阶神通: 0.18,
  鸿蒙仙法: 0.22,
  创世大道: 0.28,
};

function promoteSpellRankLite(rank?: SpellRank): SpellRank {
  if (rank === '玄阶上品') return '地阶极品';
  if (rank === '地阶极品') return '天阶神通';
  if (rank === '天阶神通') return '鸿蒙仙法';
  return '创世大道';
}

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
  const tr = TRIGGER_LABELS_LITE[core.trigger];
  return `${el.icon}${el.label}魂核（${tr.name} · 伤+${Math.round(core.bonusDamagePct * 100)}%）`;
}

export function devourForgeSpell(
  existing: SpellSpec,
  material: SpellSpec,
  _realmLevel: number
): SpellSpec {
  const nextRank = promoteSpellRankLite(existing.rank);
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
  const trigText = mergedTriggers
    .map((t) => `${TRIGGER_LABELS_LITE[t].icon}${TRIGGER_LABELS_LITE[t].name}`)
    .join(' + ');
  const nextCd = Math.max(0.85, Number((existing.baseCooldown * 0.94).toFixed(2)));
  const nextDmg = Math.min(280, Math.round(existing.baseDamage * 1.18));
  const nextRad = Math.min(8.5, Number((existing.baseRadius * 1.06).toFixed(1)));
  const partnerHint = `推荐因果搭档：${pMeta.label}与${sMeta.label}双脉共鸣，配合核心槽位高频触发灵脉因果！`;

  return {
    ...existing,
    rank: nextRank,
    stars: 5,
    devourCount,
    secondary: nextSecondary,
    triggers: mergedTriggers,
    modifiers: mergedMods,
    baseDamage: nextDmg,
    baseCooldown: nextCd,
    baseRadius: nextRad,
    pierce: Math.min(12, existing.pierce + 1),
    verdict: `吞噬《${material.name}》晋升【${nextRank}】！保留原形态并融合 ${trigText}，副脉化为${sMeta.icon}${sMeta.label}！`,
    logicSummary: {
      stage1: `${pMeta.icon}${pMeta.label}/${sMeta.icon}${sMeta.label} · ${CARRIER_NAMES_LITE[existing.carrier]}（吞噬×${devourCount}）`,
      stage2: `轨迹：${TRAJECTORY_LABELS_LITE[existing.trajectory]} · 冷却 ${nextCd.toFixed(1)}秒`,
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
}
