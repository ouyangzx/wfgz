import { TowerKind, TowerSpec } from '../core/types';

/**
 * Data-driven Deployable Defensive Formations / Spirit Towers!
 * Bridges movable hero kiting with tactical Tower Defense placement.
 */
export const TOWER_CATALOG: Record<TowerKind, TowerSpec> = {
  thunder_pagoda: {
    kind: 'thunder_pagoda',
    name: '八卦引雷塔',
    icon: '⛩️',
    element: 'thunder',
    duration: 24,
    fireInterval: 1.45,
    range: 13.5,
    baseDamage: 44,
    colorHex: 0xc084fc,
    description: '自动向周围 10 只妖魔劈下紫色感电雷链，触发雷火超载',
  },
  frost_altar: {
    kind: 'frost_altar',
    name: '寒冰聚灵坛',
    icon: '❄️',
    element: 'water',
    duration: 24,
    fireInterval: 1.8,
    range: 10.5,
    baseDamage: 32,
    colorHex: 0x38bdf8,
    description: '周期释放极寒冲击波冻结大群小妖，完美克制火焰大妖',
  },
  sword_monolith: {
    kind: 'sword_monolith',
    name: '剑冢残碑',
    icon: '🗡️',
    element: 'metal',
    duration: 26,
    fireInterval: 0.78,
    range: 24,
    baseDamage: 36,
    colorHex: 0xffcf56,
    description: '高速向前方齐发穿透飞剑群，自动收割漏网妖潮',
  },
  prism_mirror: {
    kind: 'prism_mirror',
    name: '太极分光镜',
    icon: '🪞',
    element: 'void',
    duration: 28,
    fireInterval: 1.55,
    range: 14.5,
    baseDamage: 34,
    colorHex: 0x38e8d8,
    description: '折射穿镜飞剑与神雷，分裂为冰、火、雷三色分光灵束扫射全场并高频触发元素因果',
  },
};

export const TOWER_ORDER: TowerKind[] = [
  'thunder_pagoda',
  'frost_altar',
  'sword_monolith',
  'prism_mirror',
];
