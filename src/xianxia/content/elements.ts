import { ElementMeta, ElementType } from '../core/types';

/**
 * Full 7×7 Elemental Counter & Resistance Matrix (Level & Numerical Architecture §4.1):
 * - Traditional Wu-Xing cycle: Metal > Wood > Earth > Water > Fire > Metal
 * - Xianxia Hetero-Roots:
 *   - Thunder: primary counter to Water (1.35) & Void (1.35); resisted by Earth (0.80)
 *   - Earth: primary counter to Water (1.35) & Thunder (1.35, insulation)
 *   - Void: secondary counter to Metal (1.25) & Fire (1.25); mutual counter to Void (1.30); weak to Thunder (0.85)
 * - Fixes the legacy dead-zone where Nine-Tailed Fox (thunder) & Zhu Yin (void) had no working counter!
 */
export const ELEMENT_COUNTER_MATRIX: Record<ElementType, Record<ElementType, number>> = {
  metal: {
    metal: 0.85,
    wood: 1.35,
    water: 1.0,
    fire: 0.8,
    earth: 1.0,
    thunder: 1.0,
    void: 1.25,
  },
  wood: {
    metal: 0.8,
    wood: 0.85,
    water: 1.0,
    fire: 1.0,
    earth: 1.35,
    thunder: 1.25,
    void: 1.0,
  },
  water: {
    metal: 1.0,
    wood: 1.0,
    water: 0.85,
    fire: 1.35,
    earth: 0.8,
    thunder: 1.0,
    void: 1.0,
  },
  fire: {
    metal: 1.35,
    wood: 1.25,
    water: 0.8,
    fire: 0.85,
    earth: 1.0,
    thunder: 1.0,
    void: 1.0,
  },
  earth: {
    metal: 1.0,
    wood: 0.8,
    water: 1.35,
    fire: 1.0,
    earth: 0.85,
    thunder: 1.35,
    void: 1.0,
  },
  thunder: {
    metal: 1.0,
    wood: 1.0,
    water: 1.35,
    fire: 1.0,
    earth: 0.8,
    thunder: 0.85,
    void: 1.35,
  },
  void: {
    metal: 1.25,
    wood: 1.0,
    water: 1.0,
    fire: 1.25,
    earth: 1.0,
    thunder: 0.85,
    void: 1.3,
  },
};

export const ELEMENT_META: Record<ElementType, ElementMeta> = {
  metal: {
    id: 'metal',
    label: '金',
    icon: '⚔️',
    colorHex: 0xffcf56,
    cssColor: '#ffcf56',
    counters: ['wood', 'void'],
    effectDesc: '破甲击退 · 破木克虚 · 高暴击',
  },
  wood: {
    id: 'wood',
    label: '木',
    icon: '🌿',
    colorHex: 0x4ade80,
    cssColor: '#4ade80',
    counters: ['earth', 'thunder'],
    effectDesc: '寄生剧毒 · 破重甲克雷 · 绽放底座',
  },
  water: {
    id: 'water',
    label: '水',
    icon: '💧',
    colorHex: 0x38bdf8,
    cssColor: '#38bdf8',
    counters: ['fire'],
    effectDesc: '寒潮冻结 · 灭炎破盾 · 碎冰核心',
  },
  fire: {
    id: 'fire',
    label: '火',
    icon: '🔥',
    colorHex: 0xff5a26,
    cssColor: '#ff5a26',
    counters: ['metal', 'wood'],
    effectDesc: '业火灼烧 · 熔金禁疗 · 附魔飞剑',
  },
  earth: {
    id: 'earth',
    label: '土',
    icon: '⛰️',
    colorHex: 0xd99b43,
    cssColor: '#d99b43',
    counters: ['water', 'thunder'],
    effectDesc: '绝缘克雷 · 震水眩晕 · 重岳镇压',
  },
  thunder: {
    id: 'thunder',
    label: '雷',
    icon: '⚡',
    colorHex: 0xc084fc,
    cssColor: '#c084fc',
    counters: ['water', 'void'],
    effectDesc: '水面导电 · 正法克虚 · 高频引爆',
  },
  void: {
    id: 'void',
    label: '虚空',
    icon: '🌀',
    colorHex: 0x818cf8,
    cssColor: '#818cf8',
    counters: ['metal', 'fire', 'void'],
    effectDesc: '黑洞吸怪 · 归墟互克 · 空间坍缩',
  },
};

export function getElementCounterMultiplier(attacker: ElementType, defender: ElementType): number {
  return ELEMENT_COUNTER_MATRIX[attacker]?.[defender] ?? 1.0;
}

export function doesCounter(attacker: ElementType, targetElement: ElementType): boolean {
  return getElementCounterMultiplier(attacker, targetElement) > 1.05;
}

/**
 * Primary canonical weakness for every Boss element (zero dead-zones!).
 */
export function getWeaknessElement(bossElement: ElementType): ElementType {
  switch (bossElement) {
    case 'fire':
      return 'water';
    case 'wood':
      return 'metal';
    case 'earth':
      return 'wood';
    case 'water':
      return 'thunder';
    case 'metal':
      return 'fire';
    case 'thunder':
      return 'earth';
    case 'void':
      return 'thunder';
    default:
      return 'thunder';
  }
}

export interface TieredElementResult {
  mult: number;
  relation: 'primary_counter' | 'secondary_counter' | 'neutral' | 'resisted';
}

/**
 * 3-Tier Elemental Counter Weighting (§4.2):
 * - Normal Minion: +25% primary / +15% secondary; Ch.1-5 exempt from resistance (1.0x), Ch.6-15 0.90x, Ch.16+ 0.82x.
 *   Any elemental reaction ignores minion resistance!
 * - Elite Demon: +35% primary / +20% secondary; Ch.1-5 0.92x, Ch.6+ 0.80x (offset to 1.0x by reaction or Fragile!).
 * - Boss: raw matrix handled inside damageBoss shield/HP logic; this returns Boss post-shield affinity mult.
 */
export function getTieredElementMultiplier(
  attacker: ElementType,
  defender: ElementType,
  tier: 'minion' | 'elite' | 'boss',
  chapterIndex0: number,
  isReaction = false,
  isFragile = false,
  extraCounterAmp = 0
): TieredElementResult {
  const raw = getElementCounterMultiplier(attacker, defender);
  const amp = Math.max(0, extraCounterAmp);

  if (raw >= 1.3) {
    const base = tier === 'minion' ? 1.25 : tier === 'elite' ? 1.35 : 1.45;
    return { mult: Number((base + amp).toFixed(4)), relation: 'primary_counter' };
  }
  if (raw >= 1.2) {
    const base = tier === 'minion' ? 1.15 : tier === 'elite' ? 1.2 : 1.28;
    return { mult: Number((base + amp * 0.75).toFixed(4)), relation: 'secondary_counter' };
  }
  if (raw < 0.99) {
    if (isReaction) {
      return { mult: 1.0, relation: 'neutral' };
    }
    if (tier === 'minion') {
      if (chapterIndex0 < 5) return { mult: 1.0, relation: 'neutral' };
      if (chapterIndex0 < 15) return { mult: 0.9, relation: 'resisted' };
      return { mult: 0.82, relation: 'resisted' };
    }
    if (tier === 'elite') {
      if (isFragile) return { mult: 1.0, relation: 'neutral' };
      return { mult: chapterIndex0 < 5 ? 0.92 : 0.8, relation: 'resisted' };
    }
    return { mult: raw, relation: 'resisted' };
  }
  return { mult: 1.0, relation: 'neutral' };
}
