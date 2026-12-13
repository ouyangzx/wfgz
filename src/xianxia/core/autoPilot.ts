/**
 * Pure-TS, 0-GC Autonomous Movement Solver ("自动走位 / 智能护山托管").
 *
 * Priorities:
 * 1. Immediate yield to any manual keyboard/joystick input.
 * 2. Emergency dodge away from Boss red-circle telegraphs (+ Perfect Dash hint).
 * 3. Seek active field events (elite treasure chests & qi nodes) when safe.
 * 4. Kite dense demon packs & Boss while staying comfortably inside courtyard bounds.
 */

export type AutoPilotIntent =
  | 'manual'
  | 'dodge_telegraph'
  | 'seek_chest'
  | 'seek_qi_node'
  | 'kite_pack'
  | 'hold_formation';

export interface AutoMoveBounds {
  readonly gateX: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface AutoPilotTelegraph {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly timer: number;
  readonly duration: number;
}

export interface AutoPilotFieldEvent {
  readonly kind: 'qi_node' | 'chest';
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly progress: number;
  readonly timeLeft: number;
}

export interface AutoPilotEnemy {
  readonly alive: boolean;
  readonly dying: boolean;
  readonly x: number;
  readonly z: number;
  readonly isElite?: boolean;
}

export interface AutoPilotBoss {
  readonly alive: boolean;
  readonly x: number;
  readonly z: number;
}

export interface AutoMoveInput {
  readonly heroX: number;
  readonly heroZ: number;
  readonly manualDx: number;
  readonly manualDz: number;
  readonly dt: number;
  readonly dashCooldown: number;
  readonly bounds: AutoMoveBounds;
  readonly telegraphs: readonly AutoPilotTelegraph[];
  readonly fieldEvents: readonly AutoPilotFieldEvent[];
  readonly enemies: readonly AutoPilotEnemy[];
  readonly boss: AutoPilotBoss | null;
  readonly preferredAnchorX?: number;
  readonly preferredAnchorZ?: number;
}

export interface AutoMoveOutput {
  dx: number;
  dz: number;
  shouldDash: boolean;
  active: boolean;
  intent: AutoPilotIntent;
}

const MANUAL_DEADZONE_SQ = 0.0025; // |input| > 0.05 yields immediately to human player
const TELEGRAPH_SAFETY_PAD = 2.25;
const KITE_RADIUS = 7.8;
const KITE_RADIUS_SQ = KITE_RADIUS * KITE_RADIUS;
const DANGER_CLOSE_SQ = 12.25; // 3.5^2
const BOSS_KITE_RADIUS = 8.8;
const BOSS_KITE_RADIUS_SQ = BOSS_KITE_RADIUS * BOSS_KITE_RADIUS;
const WALL_MARGIN = 2.6;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function isPointThreatenedByTelegraph(
  px: number,
  pz: number,
  telegraphs: readonly AutoPilotTelegraph[]
): boolean {
  for (let i = 0; i < telegraphs.length; i++) {
    const tg = telegraphs[i];
    const r = tg.radius + 1.1;
    const dx = px - tg.x;
    const dz = pz - tg.z;
    if (dx * dx + dz * dz < r * r) {
      return true;
    }
  }
  return false;
}

export class AutoPilotSolver {
  private smoothDx = 0;
  private smoothDz = 0;
  private readonly scratchOut: AutoMoveOutput = {
    dx: 0,
    dz: 0,
    shouldDash: false,
    active: false,
    intent: 'manual',
  };

  public reset(): void {
    this.smoothDx = 0;
    this.smoothDz = 0;
    this.scratchOut.dx = 0;
    this.scratchOut.dz = 0;
    this.scratchOut.shouldDash = false;
    this.scratchOut.active = false;
    this.scratchOut.intent = 'manual';
  }

  /**
   * Computes normalized movement vector (dx, dz) into `out` (or internal reusable scratch).
   * Strictly 0 heap allocations during tick!
   */
  public solve(input: AutoMoveInput, out: AutoMoveOutput = this.scratchOut): AutoMoveOutput {
    const manualSq = input.manualDx * input.manualDx + input.manualDz * input.manualDz;
    if (manualSq > MANUAL_DEADZONE_SQ) {
      let mdx = input.manualDx;
      let mdz = input.manualDz;
      if (manualSq > 1) {
        const inv = 1 / Math.sqrt(manualSq);
        mdx *= inv;
        mdz *= inv;
      }
      this.smoothDx = mdx;
      this.smoothDz = mdz;
      out.dx = mdx;
      out.dz = mdz;
      out.shouldDash = false;
      out.active = false;
      out.intent = 'manual';
      return out;
    }

    const hx = input.heroX;
    const hz = input.heroZ;
    const bounds = input.bounds;
    const safeMinX = bounds.minX + 1.2;
    const safeMaxX = bounds.maxX - 2.0;
    const safeMinZ = bounds.minZ + 1.2;
    const safeMaxZ = bounds.maxZ - 1.2;
    const anchorX =
      input.preferredAnchorX !== undefined
        ? clamp(input.preferredAnchorX, safeMinX + 1.5, safeMaxX - 4)
        : clamp(bounds.gateX + 10.5, safeMinX + 2.5, -4.0);
    const anchorZ = input.preferredAnchorZ !== undefined ? clamp(input.preferredAnchorZ, safeMinZ, safeMaxZ) : 0;

    let fx = 0;
    let fz = 0;
    let shouldDash = false;
    let intent: AutoPilotIntent = 'hold_formation';

    // 1. Emergency Boss Red-Circle Telegraph Avoidance
    let dodgeX = 0;
    let dodgeZ = 0;
    let inTelegraphDanger = false;
    const telegraphs = input.telegraphs;
    for (let i = 0; i < telegraphs.length; i++) {
      const tg = telegraphs[i];
      const safeR = tg.radius + TELEGRAPH_SAFETY_PAD;
      const dx = hx - tg.x;
      const dz = hz - tg.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < safeR * safeR) {
        inTelegraphDanger = true;
        const dist = Math.sqrt(distSq);
        const progress = tg.duration > 0.05 ? clamp(tg.timer / tg.duration, 0, 1) : 1;
        const urgency = 3.2 + (1 - dist / safeR) * 4.2 + progress * 2.8;

        let nx: number;
        let nz: number;
        if (dist > 0.08) {
          nx = dx / dist;
          nz = dz / dist;
        } else {
          // Centered inside telegraph: dodge back toward safe courtyard interior
          const toAnchorX = anchorX - hx;
          const toAnchorZ = anchorZ - hz;
          const toAnchorLen = Math.hypot(toAnchorX, toAnchorZ);
          if (toAnchorLen > 0.1) {
            nx = toAnchorX / toAnchorLen;
            nz = toAnchorZ / toAnchorLen;
          } else {
            nx = -0.6;
            nz = hz >= 0 ? -0.8 : 0.8;
          }
        }

        dodgeX += nx * urgency;
        dodgeZ += nz * urgency;

        // If deep inside an imminent telegraph blast and dash is ready, dash out (can trigger Perfect Counter!)
        if (input.dashCooldown <= 0 && progress >= 0.5 && dist < tg.radius * 0.92) {
          shouldDash = true;
        }
      }
    }

    // 2. Enemy Pack & Boss Kiting Repulsion + Frontline Tracking
    let repelX = 0;
    let repelZ = 0;
    let threatCount = 0;
    let closeCount = 0;
    let frontWeightedZ = 0;
    let frontWeightSum = 0;
    let nearestEnemyX = bounds.maxX;

    const enemies = input.enemies;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive || e.dying) continue;

      if (e.x < nearestEnemyX) nearestEnemyX = e.x;

      // Track approaching wave Z centroid for smart lane alignment
      if (e.x < 16) {
        const w = e.isElite ? 2.5 : 1.0;
        frontWeightedZ += e.z * w;
        frontWeightSum += w;
      }

      const dx = hx - e.x;
      const dz = hz - e.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < KITE_RADIUS_SQ) {
        threatCount += 1;
        if (distSq < DANGER_CLOSE_SQ) closeCount += 1;
        const dist = distSq > 0.0025 ? Math.sqrt(distSq) : 0.05;
        const closeness = 1 - dist / KITE_RADIUS;
        const weight = (e.isElite ? 2.2 : 1.15) * (0.45 + closeness * closeness * 2.8);
        repelX += (dx / dist) * weight;
        repelZ += (dz / dist) * weight;
      }
    }

    const boss = input.boss;
    if (boss && boss.alive) {
      const bdx = hx - boss.x;
      const bdz = hz - boss.z;
      const bDistSq = bdx * bdx + bdz * bdz;
      if (bDistSq < BOSS_KITE_RADIUS_SQ) {
        threatCount += 3;
        if (bDistSq < 20.25) closeCount += 2; // < 4.5 units
        const bDist = bDistSq > 0.01 ? Math.sqrt(bDistSq) : 0.1;
        const bUrg = (1 - bDist / BOSS_KITE_RADIUS) * 5.2 + 1.4;
        repelX += (bdx / bDist) * bUrg;
        repelZ += (bdz / bDist) * bUrg;
      }
    }

    if (closeCount >= 4 && input.dashCooldown <= 0) {
      shouldDash = true;
    }

    // 3. Field Event Seeking (Elite Chest > Qi Node)
    let targetEventIdx = -1;
    let targetEventScore = -1;
    const events = input.fieldEvents;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (isPointThreatenedByTelegraph(ev.x, ev.z, telegraphs)) continue;
      const dist = Math.hypot(ev.x - hx, ev.z - hz);
      const basePriority = ev.kind === 'chest' ? 120 : 95;
      const score = basePriority - dist * 1.8 + (ev.timeLeft < 6 ? 18 : 0);
      if (score > targetEventScore) {
        targetEventScore = score;
        targetEventIdx = i;
      }
    }

    // 4. Blend Forces by Priority
    if (inTelegraphDanger) {
      intent = 'dodge_telegraph';
      fx = dodgeX + repelX * 0.25;
      fz = dodgeZ + repelZ * 0.25;
    } else if (targetEventIdx >= 0) {
      const ev = events[targetEventIdx];
      const toX = ev.x - hx;
      const toZ = ev.z - hz;
      const dist = Math.hypot(toX, toZ);
      intent = ev.kind === 'chest' ? 'seek_chest' : 'seek_qi_node';

      if (ev.kind === 'qi_node' && dist < Math.max(0.8, ev.radius * 0.58)) {
        // Already charging inside Qi Node: stay inside radius while gently kiting nearby enemies
        fx = toX * 0.65 + repelX * 0.55;
        fz = toZ * 0.65 + repelZ * 0.55;
      } else if (dist > 0.25) {
        const pull = ev.kind === 'chest' ? 3.2 : 2.8;
        fx = (toX / dist) * pull + repelX * 0.45;
        fz = (toZ / dist) * pull + repelZ * 0.45;
      } else {
        fx = repelX * 0.5;
        fz = repelZ * 0.5;
      }
    } else if (threatCount > 0) {
      intent = 'kite_pack';
      // Kite smoothly around the enemy pack while drifting gently back toward tactical lane
      const desiredX = clamp(nearestEnemyX - 9.5, safeMinX + 1.5, -2.5);
      const desiredZ = frontWeightSum > 0 ? clamp(frontWeightedZ / frontWeightSum, safeMinZ + 2, safeMaxZ - 2) : anchorZ;
      fx = repelX * 1.15 + (desiredX - hx) * 0.22;
      fz = repelZ * 1.15 + (desiredZ - hz) * 0.16;
    } else {
      intent = 'hold_formation';
      const desiredX = anchorX;
      const desiredZ =
        frontWeightSum > 0
          ? clamp((frontWeightedZ / frontWeightSum) * 0.65, safeMinZ + 2.5, safeMaxZ - 2.5)
          : anchorZ;
      const dx = desiredX - hx;
      const dz = desiredZ - hz;
      const dist = Math.hypot(dx, dz);
      if (dist > 1.1) {
        const pull = Math.min(1.6, dist * 0.42);
        fx = (dx / dist) * pull;
        fz = (dz / dist) * pull;
      }
    }

    // 5. Soft Courtyard Boundary Containment (prevents corner pinning)
    if (hx < safeMinX + WALL_MARGIN) {
      const push = (safeMinX + WALL_MARGIN - hx) / WALL_MARGIN;
      fx += push * 3.6;
    } else if (hx > safeMaxX - WALL_MARGIN) {
      const push = (hx - (safeMaxX - WALL_MARGIN)) / WALL_MARGIN;
      fx -= push * 3.6;
    }
    if (hz < safeMinZ + WALL_MARGIN) {
      const push = (safeMinZ + WALL_MARGIN - hz) / WALL_MARGIN;
      fz += push * 3.6;
    } else if (hz > safeMaxZ - WALL_MARGIN) {
      const push = (hz - (safeMaxZ - WALL_MARGIN)) / WALL_MARGIN;
      fz -= push * 3.6;
    }

    // Normalize raw steering vector
    const mag = Math.hypot(fx, fz);
    let targetDx = 0;
    let targetDz = 0;
    if (mag > 0.14) {
      const speedScale = mag < 1.0 ? mag : 1.0;
      targetDx = (fx / mag) * speedScale;
      targetDz = (fz / mag) * speedScale;
    }

    // Smooth steering (fast snap for telegraph dodges, silky glide otherwise)
    const clampedDt = clamp(input.dt, 0.001, 0.1);
    const rate = inTelegraphDanger ? 22 : 11;
    const alpha = 1 - Math.exp(-rate * clampedDt);
    this.smoothDx += (targetDx - this.smoothDx) * alpha;
    this.smoothDz += (targetDz - this.smoothDz) * alpha;

    const smoothMag = Math.hypot(this.smoothDx, this.smoothDz);
    if (smoothMag < 0.06 && mag <= 0.14) {
      this.smoothDx = 0;
      this.smoothDz = 0;
    } else if (smoothMag > 1) {
      this.smoothDx /= smoothMag;
      this.smoothDz /= smoothMag;
    }

    out.dx = this.smoothDx;
    out.dz = this.smoothDz;
    out.shouldDash = shouldDash;
    out.active = true;
    out.intent = intent;
    return out;
  }
}

export const autoPilot = new AutoPilotSolver();

export function computeAutoMove(input: AutoMoveInput, out?: AutoMoveOutput): AutoMoveOutput {
  return autoPilot.solve(input, out);
}
