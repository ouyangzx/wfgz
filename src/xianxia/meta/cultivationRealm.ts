/**
 * 9-Tier Out-of-Run Cultivation Realm Breakthrough System (Level & Numerical Architecture §7.1 #6).
 * Bound directly to Mainline Chapter clearance (Ch.0 -> Ch.30):
 * Each breakthrough grants +8% independent chassis multiplier (cumulative 1.72x) + Gate durability ceremony!
 */

export interface CultivationRealmSpec {
  tier: number;
  id: string;
  name: string;
  title: string;
  icon: string;
  color: string;
  requiredClearedChapters: number;
  damageMult: number;
  bonusGateHp: number;
}

export const CULTIVATION_REALMS: readonly CultivationRealmSpec[] = [
  {
    tier: 0,
    id: 'qi_refining',
    name: '炼气期',
    title: '青云初修',
    icon: '🌱',
    color: '#cbd5e1',
    requiredClearedChapters: 0,
    damageMult: 1.0,
    bonusGateHp: 0,
  },
  {
    tier: 1,
    id: 'foundation',
    name: '筑基期',
    title: '灵脉初筑',
    icon: '💠',
    color: '#4ade80',
    requiredClearedChapters: 3,
    damageMult: 1.08,
    bonusGateHp: 15,
  },
  {
    tier: 2,
    id: 'golden_core',
    name: '金丹期',
    title: '大道结丹',
    icon: '🟡',
    color: '#38bdf8',
    requiredClearedChapters: 6,
    damageMult: 1.17,
    bonusGateHp: 35,
  },
  {
    tier: 3,
    id: 'nascent_soul',
    name: '元婴期',
    title: '碎丹成婴',
    icon: '🔮',
    color: '#c084fc',
    requiredClearedChapters: 10,
    damageMult: 1.26,
    bonusGateHp: 60,
  },
  {
    tier: 4,
    id: 'spirit_severing',
    name: '化神期',
    title: '元神化道',
    icon: '🔥',
    color: '#fb923c',
    requiredClearedChapters: 14,
    damageMult: 1.36,
    bonusGateHp: 90,
  },
  {
    tier: 5,
    id: 'void_refining',
    name: '炼虚期',
    title: '御虚破界',
    icon: '🌀',
    color: '#818cf8',
    requiredClearedChapters: 18,
    damageMult: 1.47,
    bonusGateHp: 125,
  },
  {
    tier: 6,
    id: 'body_integration',
    name: '合体期',
    title: '法相合一',
    icon: '⚔️',
    color: '#f472b6',
    requiredClearedChapters: 22,
    damageMult: 1.59,
    bonusGateHp: 165,
  },
  {
    tier: 7,
    id: 'mahayana',
    name: '大乘期',
    title: '万法归宗',
    icon: '👑',
    color: '#facc15',
    requiredClearedChapters: 26,
    damageMult: 1.72,
    bonusGateHp: 210,
  },
  {
    tier: 8,
    id: 'ascension',
    name: '渡劫飞升',
    title: '太初仙尊',
    icon: '☯️',
    color: '#fde047',
    requiredClearedChapters: 30,
    damageMult: 1.85,
    bonusGateHp: 260,
  },
];

export interface CultivationRealmState {
  current: CultivationRealmSpec;
  next: CultivationRealmSpec | null;
  clearedChapters: number;
  chaptersToNext: number;
}

export function resolveCultivationRealm(clearedChapters: number): CultivationRealmState {
  const safeCleared = Math.max(0, Math.floor(clearedChapters));
  let current = CULTIVATION_REALMS[0];
  for (let i = 0; i < CULTIVATION_REALMS.length; i++) {
    if (safeCleared >= CULTIVATION_REALMS[i].requiredClearedChapters) {
      current = CULTIVATION_REALMS[i];
    }
  }
  const next = CULTIVATION_REALMS[current.tier + 1] ?? null;
  return {
    current,
    next,
    clearedChapters: safeCleared,
    chaptersToNext: next ? Math.max(0, next.requiredClearedChapters - safeCleared) : 0,
  };
}
