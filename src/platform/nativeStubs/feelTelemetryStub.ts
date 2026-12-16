/**
 * Native zero-DOM lightweight stub for Web-only 18-metric Feel Dashboard (`feelTelemetry.ts`, 55 KB).
 * Keeps zero per-frame CPU/GC overhead on mobile mini-games; Web build uses the full dashboard untouched.
 */
const noop = (..._args: unknown[]) => {};

export const feelTelemetry = {
  attachToBus: (_bus: unknown) => noop,
  startRun: noop,
  step: noop,
  finishRun: noop,
  resumeEndless: noop,
  onWaveAdvance: noop,
  recordMinionSpawn: noop,
  recordMinionKilled: noop,
  recordWaveDamage: noop,
  recordCausalBurst: noop,
  recordGateHit: noop,
  recordPerfectDash: noop,
  recordUltPayoff: noop,
  recordBossDamageSource: noop,
  recordBossSecretCounter: noop,
  recordBranchPick: noop,
  recordEncounter: noop,
  recordForkChoice: noop,
  recordFusionAwake: noop,
  recordJackpotUpgrade: noop,
  recordPhase2Tension: noop,
  recordRevive: noop,
  recordSecretMantraFound: noop,
  recordMetaUpgradeBetweenRuns: noop,
  sampleGateHealth: noop,
  sampleWaveCombatState: noop,
};
