import { ElementMeta, ElementType } from '../core/types';

export const ELEMENT_META: Record<ElementType, ElementMeta> = {
  metal: {
    id: 'metal',
    label: '金',
    icon: '⚔️',
    colorHex: 0xffcf56,
    cssColor: '#ffcf56',
    counters: ['wood'],
    effectDesc: '破甲击退 · 高暴击',
  },
  wood: {
    id: 'wood',
    label: '木',
    icon: '🌿',
    colorHex: 0x4ade80,
    cssColor: '#4ade80',
    counters: ['earth'],
    effectDesc: '寄生剧毒 · 无视护甲',
  },
  water: {
    id: 'water',
    label: '水',
    icon: '💧',
    colorHex: 0x38bdf8,
    cssColor: '#38bdf8',
    counters: ['fire'],
    effectDesc: '寒潮冻结 · 碎冰暴击',
  },
  fire: {
    id: 'fire',
    label: '火',
    icon: '🔥',
    colorHex: 0xff5a26,
    cssColor: '#ff5a26',
    counters: ['metal', 'wood'],
    effectDesc: '业火灼烧 · 爆燃浮空',
  },
  earth: {
    id: 'earth',
    label: '土',
    icon: '⛰️',
    colorHex: 0xd99b43,
    cssColor: '#d99b43',
    counters: ['water'],
    effectDesc: '巨掌拍扁 · 震飞眩晕',
  },
  thunder: {
    id: 'thunder',
    label: '雷',
    icon: '⚡',
    colorHex: 0xc084fc,
    cssColor: '#c084fc',
    counters: ['water', 'earth'],
    effectDesc: '九霄雷链 · 感电抽搐',
  },
  void: {
    id: 'void',
    label: '虚空',
    icon: '🌀',
    colorHex: 0x818cf8,
    cssColor: '#818cf8',
    counters: ['metal', 'fire'],
    effectDesc: '黑洞吸怪 · 空间坍缩',
  },
};

export function doesCounter(attacker: ElementType, targetElement: ElementType): boolean {
  return ELEMENT_META[attacker].counters.includes(targetElement);
}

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
    default:
      return 'water';
  }
}
