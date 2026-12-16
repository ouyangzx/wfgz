/** Native zero-DOM stub for Web-only Compendium UI (0 combat impact, saves ~21 KB raw in main bundle). */
export const COMPENDIUM_SECRET_REWARD_STONES = 15;

export const compendium = {
  recordSpellUnlock(_slotKey: string): boolean { return false; },
  recordSecretMantra(_id: string): boolean { return false; },
  recordBranch(_branchId: string): boolean { return false; },
  recordFusionUnlock(_fusionId: string): boolean { return false; },
  recordOath(_oathId: string): boolean { return false; },
  recordCausal(_id: string): boolean { return false; },
  recordEnemyKill(_archId: string): boolean { return false; },
  recordBossKill(_bossId: string): boolean { return false; },
  recordBossSecret(_secretId: string): boolean { return false; },
  flush(): void {},
  getUnclaimedCount(): number { return 0; },
};
