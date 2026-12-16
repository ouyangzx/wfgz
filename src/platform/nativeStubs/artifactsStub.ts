/** Native zero-DOM stub for Web-only 6-Slot Artifacts UI (native uses v1.0 3-multiplier meta chassis). */
export const artifactStore = {
  grantBlueprints(_amount: number): void {},
  getRedDotCount(): number { return 0; },
  computeBonuses() {
    return {
      damageMult: 1,
      bonusMaxHp: 0,
      cooldownMult: 1,
      critChanceBonus: 0,
      critDamageBonus: 0,
      towerDamageMult: 1,
      moveSpeedMult: 1,
      artifactPowerScore: 0,
      totalLevels: 0,
    };
  },
};
