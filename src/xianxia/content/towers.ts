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
    duration: 26,
    fireInterval: 2.2,
    range: 13.5,
    baseDamage: 66,
    colorHex: 0xc084fc,
    description: '自动向周围妖魔劈下高压紫色感电雷链，触发雷火超载与极寒超导',
  },
  frost_altar: {
    kind: 'frost_altar',
    name: '寒冰聚灵坛',
    icon: '❄️',
    element: 'water',
    duration: 26,
    fireInterval: 2.8,
    range: 10.5,
    baseDamage: 48,
    colorHex: 0x38bdf8,
    description: '周期释放极寒冲击波冻结大群小妖，完美克制火焰大妖',
  },
  sword_monolith: {
    kind: 'sword_monolith',
    name: '剑冢残碑',
    icon: '🗡️',
    element: 'metal',
    duration: 28,
    fireInterval: 1.25,
    range: 24,
    baseDamage: 54,
    colorHex: 0xffcf56,
    description: '稳健向前方齐发穿透飞剑群，自动收割漏网妖潮',
  },
  prism_mirror: {
    kind: 'prism_mirror',
    name: '太极分光镜',
    icon: '🪞',
    element: 'void',
    duration: 28,
    fireInterval: 2.3,
    range: 14.5,
    baseDamage: 50,
    colorHex: 0x38e8d8,
    description: '折射穿镜飞剑与神雷，分裂为冰、火、雷三色分光灵束扫射全场并触发元素因果',
  },
};

export const TOWER_ORDER: TowerKind[] = [
  'thunder_pagoda',
  'frost_altar',
  'sword_monolith',
  'prism_mirror',
];
