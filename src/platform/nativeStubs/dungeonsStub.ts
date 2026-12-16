/** Native zero-DOM stub for Web-only Daily Dungeons UI (native runs mainline Stage progression). */
export const TOWER_MAX_FLOOR = 100;
export const MINE_DURATION_SEC = 90;
export const BOSS_TRIAL_DURATION_SEC = 120;
export const WEEKLY_TRIAL_DURATION_SEC = 180;

export function getTowerFloorSpec(floor: number) {
  return {
    floor,
    enemyHpMult: 1,
    targetElites: 3,
    bossId: 'flame_lord',
    bossName: '焚天炎魔',
    rewardStones: 50,
    rewardBlueprints: 1,
  };
}

export function getWeeklyTrialSpec() {
  return {
    weekKey: '2026-W01',
    seed: 1,
    label: '周赛',
    combinedEnemyHpMult: 1,
    combinedPlayerDamageMult: 1,
    combinedPlayerCooldownMult: 1,
    combinedCausalBonusMult: 1,
    affixes: [] as Array<{ id: string; name: string; icon: string; desc: string }>,
  };
}

export const dungeonStore = {
  getSnapshot() {
    return { towerHighestCleared: 0, towerCurrentFloor: 1 };
  },
  getRedDotCount(_nowMs?: number): number { return 0; },
  recordMineCompletion(_kills: number) {
    return { stonesGained: 0, blueprintsGained: 0, isNewRecord: false };
  },
  recordTowerFloorClear(_floor: number) {
    return { stonesGained: 0, blueprintsGained: 0, nextFloor: 1, firstClear: false };
  },
  recordBossTrialCompletion(_dmg: number) {
    return { stonesGained: 0, blueprintsGained: 0, tierLabel: '', isNewRecord: false };
  },
  recordWeeklyTrialCompletion(_sec: number, _combo: number, _cleared: boolean) {
    return { score: 0, stonesGained: 0, isNewRecord: false, rankTier: '' };
  },
};
