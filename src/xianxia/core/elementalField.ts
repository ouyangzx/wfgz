import * as THREE from 'three';
import { ElementType } from './types';

export const FIELD_MIN_X = -18;
export const FIELD_MAX_X = 30;
export const FIELD_MIN_Z = -12;
export const FIELD_MAX_Z = 12;
export const FIELD_WIDTH = FIELD_MAX_X - FIELD_MIN_X; // 48
export const FIELD_DEPTH = FIELD_MAX_Z - FIELD_MIN_Z; // 24
export const FIELD_CENTER_X = (FIELD_MIN_X + FIELD_MAX_X) * 0.5; // 6
export const FIELD_CENTER_Z = (FIELD_MIN_Z + FIELD_MAX_Z) * 0.5; // 0
export const FIELD_COLS = 24;
export const FIELD_ROWS = 12;
export const FIELD_CELL_COUNT = FIELD_COLS * FIELD_ROWS; // 288
export const FIELD_CELL_SIZE = 2.0;

export type FieldReactionId =
  | 'superconduct_shatter'
  | 'vaporize_melt'
  | 'thunder_overload'
  | 'magma_quake'
  | 'plague_detonate'
  | 'ice_shatter'
  | 'wood_water_bloom';

export interface FieldSample {
  ice: number;
  fire: number;
  thunder: number;
  poison: number;
}

export interface FieldPoint {
  x: number;
  z: number;
}

export interface FieldReactionResult {
  reactionId: FieldReactionId;
  cx: number;
  cz: number;
  affectedRadius: number;
  affectedCells: number;
  arcPointCount: number;
  /** Zero-GC reused array whose `.length === arcPointCount` (up to 6 world points). Do not retain across calls! */
  arcPoints: FieldPoint[];
}

const NEIGHBOR_DX = [-1, 1, 0, 0, -1, 1, -1, 1];
const NEIGHBOR_DZ = [0, 0, -1, 1, -1, -1, 1, 1];
const REACTION_COOLDOWN_SEC = 0.5;

/**
 * Zero-GC 288-cell (24×12, 2×2 units/cell) Five-Element Spirit Field Engine.
 * Covers x ∈ [-18, 30], z ∈ [-12, 12] with pre-allocated TypedArrays + a single 1.15 KB RGBA DataTexture:
 *   R = fire, G = ice, B = thunder, A = max(poison * 0.7, flash)
 *
 * Plane alignment: mount `PlaneGeometry(FIELD_WIDTH, FIELD_DEPTH)` rotated `-Math.PI / 2` around X
 * at `(FIELD_CENTER_X, 0.068, FIELD_CENTER_Z)`. `packGpuBytes()` writes `texRow = FIELD_ROWS - 1 - row`
 * with `texture.flipY = false`, so default plane UVs map 1:1 to world `(x, z)` with zero shader flip!
 */
export class ElementalFieldEngine {
  private readonly ice = new Float32Array(FIELD_CELL_COUNT);
  private readonly fire = new Float32Array(FIELD_CELL_COUNT);
  private readonly thunder = new Float32Array(FIELD_CELL_COUNT);
  private readonly poison = new Float32Array(FIELD_CELL_COUNT);
  private readonly flash = new Float32Array(FIELD_CELL_COUNT);
  private readonly reactCd = new Float32Array(FIELD_CELL_COUNT);

  private readonly bfsQueue = new Int16Array(FIELD_CELL_COUNT);
  private readonly bfsStamp = new Uint16Array(FIELD_CELL_COUNT);
  private bfsGen = 1;

  public readonly gpuBytes = new Uint8Array(FIELD_CELL_COUNT * 4);
  public readonly texture: THREE.DataTexture;

  private activeCells = 0;
  private dirty = true;
  private hadActiveLastFrame = true;

  // Reusable zero-GC scratch outputs
  private readonly sampleOut: FieldSample = { ice: 0, fire: 0, thunder: 0, poison: 0 };
  private readonly arcPointPool: FieldPoint[] = Array.from({ length: 6 }, () => ({ x: 0, z: 0 }));
  private readonly arcPointsView: FieldPoint[] = [];
  private readonly reactionOut: FieldReactionResult = {
    reactionId: 'superconduct_shatter',
    cx: 0,
    cz: 0,
    affectedRadius: 4,
    affectedCells: 0,
    arcPointCount: 0,
    arcPoints: this.arcPointsView,
  };

  constructor() {
    this.texture = new THREE.DataTexture(
      this.gpuBytes,
      FIELD_COLS,
      FIELD_ROWS,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.wrapS = THREE.ClampToEdgeWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.texture.generateMipmaps = false;
    this.texture.flipY = false;
    this.texture.needsUpdate = true;
  }

  public clear(): void {
    this.ice.fill(0);
    this.fire.fill(0);
    this.thunder.fill(0);
    this.poison.fill(0);
    this.flash.fill(0);
    this.reactCd.fill(0);
    this.gpuBytes.fill(0);
    this.activeCells = 0;
    this.dirty = false;
    this.hadActiveLastFrame = false;
    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }

  public getActiveCellCount(): number {
    return this.activeCells;
  }

  private worldToCol(wx: number): number {
    const c = Math.floor((wx - FIELD_MIN_X) / FIELD_CELL_SIZE);
    return c < 0 ? 0 : c >= FIELD_COLS ? FIELD_COLS - 1 : c;
  }

  private worldToRow(wz: number): number {
    const r = Math.floor((wz - FIELD_MIN_Z) / FIELD_CELL_SIZE);
    return r < 0 ? 0 : r >= FIELD_ROWS ? FIELD_ROWS - 1 : r;
  }

  private colToWorldX(col: number): number {
    return FIELD_MIN_X + (col + 0.5) * FIELD_CELL_SIZE;
  }

  private rowToWorldZ(row: number): number {
    return FIELD_MIN_Z + (row + 0.5) * FIELD_CELL_SIZE;
  }

  private nextBfsGen(): number {
    this.bfsGen = (this.bfsGen + 1) & 0xffff;
    if (this.bfsGen === 0) {
      this.bfsStamp.fill(0);
      this.bfsGen = 1;
    }
    return this.bfsGen;
  }

  /**
   * Paints an elemental circle into the 288-cell spirit field in O(r^2) with zero allocations.
   */
  public paintCircle(
    element: ElementType,
    wx: number,
    wz: number,
    radius: number,
    strength = 1.0
  ): void {
    let target: Float32Array | null = null;
    if (element === 'water') target = this.ice;
    else if (element === 'fire') target = this.fire;
    else if (element === 'thunder') target = this.thunder;
    else if (element === 'wood') target = this.poison;
    if (!target || radius <= 0 || strength <= 0) return;

    const rEff = radius + FIELD_CELL_SIZE * 0.45;
    const rSq = rEff * rEff;
    const minC = Math.max(0, Math.floor((wx - rEff - FIELD_MIN_X) / FIELD_CELL_SIZE));
    const maxC = Math.min(FIELD_COLS - 1, Math.floor((wx + rEff - FIELD_MIN_X) / FIELD_CELL_SIZE));
    const minR = Math.max(0, Math.floor((wz - rEff - FIELD_MIN_Z) / FIELD_CELL_SIZE));
    const maxR = Math.min(FIELD_ROWS - 1, Math.floor((wz + rEff - FIELD_MIN_Z) / FIELD_CELL_SIZE));

    if (minC > maxC || minR > maxR) return;

    const invR = 1 / Math.max(0.5, rEff);
    let painted = false;
    for (let row = minR; row <= maxR; row++) {
      const cz = this.rowToWorldZ(row);
      const dz = cz - wz;
      const dzSq = dz * dz;
      const rowOff = row * FIELD_COLS;
      for (let col = minC; col <= maxC; col++) {
        const cx = this.colToWorldX(col);
        const dx = cx - wx;
        const dSq = dx * dx + dzSq;
        if (dSq > rSq) continue;
        const falloff = 1.0 - Math.sqrt(dSq) * invR;
        const val = Math.min(1.0, strength * (0.34 + 0.66 * falloff));
        const idx = rowOff + col;
        if (val > target[idx]) {
          target[idx] = val;
          painted = true;
        }
      }
    }
    if (painted) this.dirty = true;
  }

  /**
   * O(1) zero-GC field sample at world (wx, wz). Returns a reused scratch object — read immediately!
   */
  public sampleAt(wx: number, wz: number): FieldSample {
    const out = this.sampleOut;
    if (wx < FIELD_MIN_X || wx > FIELD_MAX_X || wz < FIELD_MIN_Z || wz > FIELD_MAX_Z) {
      out.ice = 0;
      out.fire = 0;
      out.thunder = 0;
      out.poison = 0;
      return out;
    }
    const idx = this.worldToRow(wz) * FIELD_COLS + this.worldToCol(wx);
    out.ice = this.ice[idx];
    out.fire = this.fire[idx];
    out.thunder = this.thunder[idx];
    out.poison = this.poison[idx];
    return out;
  }

  public isOnIce(wx: number, wz: number): boolean {
    if (wx < FIELD_MIN_X || wx > FIELD_MAX_X || wz < FIELD_MIN_Z || wz > FIELD_MAX_Z) return false;
    return this.ice[this.worldToRow(wz) * FIELD_COLS + this.worldToCol(wx)] > 0.14;
  }

  public isOnFire(wx: number, wz: number): boolean {
    if (wx < FIELD_MIN_X || wx > FIELD_MAX_X || wz < FIELD_MIN_Z || wz > FIELD_MAX_Z) return false;
    return this.fire[this.worldToRow(wz) * FIELD_COLS + this.worldToCol(wx)] > 0.14;
  }

  /**
   * Asymmetric gauge-unit consumption (DOC-05 §6.2):
   * Subtracts `units` (e.g. 0.40U reverse / 0.85U forward) from the chosen element channel
   * in O(r^2) with zero allocations, preserving lingering strong 1.0U fields for multi-reactions!
   */
  public consumeChannelAt(
    wx: number,
    wz: number,
    element: ElementType,
    units: number,
    radius = FIELD_CELL_SIZE * 1.15
  ): number {
    let target: Float32Array | null = null;
    if (element === 'water') target = this.ice;
    else if (element === 'fire') target = this.fire;
    else if (element === 'thunder') target = this.thunder;
    else if (element === 'wood') target = this.poison;
    if (!target || units <= 0 || radius <= 0) return 0;

    const rSq = radius * radius;
    const minC = Math.max(0, Math.floor((wx - radius - FIELD_MIN_X) / FIELD_CELL_SIZE));
    const maxC = Math.min(FIELD_COLS - 1, Math.floor((wx + radius - FIELD_MIN_X) / FIELD_CELL_SIZE));
    const minR = Math.max(0, Math.floor((wz - radius - FIELD_MIN_Z) / FIELD_CELL_SIZE));
    const maxR = Math.min(FIELD_ROWS - 1, Math.floor((wz + radius - FIELD_MIN_Z) / FIELD_CELL_SIZE));
    if (minC > maxC || minR > maxR) return 0;

    let mutated = 0;
    for (let row = minR; row <= maxR; row++) {
      const cz = this.rowToWorldZ(row);
      const dz = cz - wz;
      const dzSq = dz * dz;
      const rowOff = row * FIELD_COLS;
      for (let col = minC; col <= maxC; col++) {
        const idx = rowOff + col;
        const cur = target[idx];
        if (cur <= 0.01) continue;
        const dx = this.colToWorldX(col) - wx;
        if (dx * dx + dzSq > rSq) continue;
        const next = cur - units;
        target[idx] = next > 0.015 ? next : 0;
        mutated++;
      }
    }
    if (mutated > 0) this.dirty = true;
    return mutated;
  }

  /**
   * Zero-GC Water + Wood bloom detector for Track 3「青木灵丹」seed condensation.
   * Returns a reused scratch FieldPoint if eligible cells exist (consumes 0.40U cleanly).
   */
  public detectBloomAt(
    wx: number,
    wz: number,
    incoming: ElementType,
    radius = FIELD_CELL_SIZE * 1.4
  ): FieldPoint | null {
    if (incoming !== 'water' && incoming !== 'wood') return null;
    const targetArr = incoming === 'water' ? this.poison : this.ice;
    const rSq = radius * radius;
    const minC = Math.max(0, Math.floor((wx - radius - FIELD_MIN_X) / FIELD_CELL_SIZE));
    const maxC = Math.min(FIELD_COLS - 1, Math.floor((wx + radius - FIELD_MIN_X) / FIELD_CELL_SIZE));
    const minR = Math.max(0, Math.floor((wz - radius - FIELD_MIN_Z) / FIELD_CELL_SIZE));
    const maxR = Math.min(FIELD_ROWS - 1, Math.floor((wz + radius - FIELD_MIN_Z) / FIELD_CELL_SIZE));
    if (minC > maxC || minR > maxR) return null;

    let bestIdx = -1;
    let bestVal = 0.16;
    for (let row = minR; row <= maxR; row++) {
      const cz = this.rowToWorldZ(row);
      const dz = cz - wz;
      const dzSq = dz * dz;
      const rowOff = row * FIELD_COLS;
      for (let col = minC; col <= maxC; col++) {
        const idx = rowOff + col;
        if (this.reactCd[idx] > 0) continue;
        const v = targetArr[idx];
        if (v <= bestVal) continue;
        const dx = this.colToWorldX(col) - wx;
        if (dx * dx + dzSq > rSq) continue;
        bestVal = v;
        bestIdx = idx;
      }
    }
    if (bestIdx === -1) return null;

    const row = (bestIdx / FIELD_COLS) | 0;
    const col = bestIdx - row * FIELD_COLS;
    const cx = this.colToWorldX(col);
    const cz = this.rowToWorldZ(row);
    const nextVal = targetArr[bestIdx] - 0.4;
    targetArr[bestIdx] = nextVal > 0.015 ? nextVal : 0;
    this.flash[bestIdx] = 0.9;
    this.reactCd[bestIdx] = REACTION_COOLDOWN_SEC;
    this.dirty = true;

    const pt = this.arcPointPool[0];
    pt.x = cx;
    pt.z = cz;
    return pt;
  }

  /**
   * Advances element decay & reaction cooldowns across all 288 cells and uploads the 1.15 KB RGBA
   * DataTexture ONLY when at least one cell is active or newly cleared. Returns active cell count.
   */
  public step(dt: number): number {
    const iceDecay = 0.21 * dt;
    const fireDecay = 0.29 * dt;
    const thunderDecay = 1.25 * dt;
    const poisonDecay = 0.23 * dt;
    const flashDecay = 2.75 * dt;

    let active = 0;
    for (let i = 0; i < FIELD_CELL_COUNT; i++) {
      let ic = this.ice[i];
      let fi = this.fire[i];
      let th = this.thunder[i];
      let po = this.poison[i];
      let fl = this.flash[i];
      let cd = this.reactCd[i];

      if (ic > 0) {
        ic -= iceDecay;
        this.ice[i] = ic > 0.008 ? ic : 0;
      }
      if (fi > 0) {
        fi -= fireDecay;
        this.fire[i] = fi > 0.008 ? fi : 0;
      }
      if (th > 0) {
        th -= thunderDecay;
        this.thunder[i] = th > 0.008 ? th : 0;
      }
      if (po > 0) {
        po -= poisonDecay;
        this.poison[i] = po > 0.008 ? po : 0;
      }
      if (fl > 0) {
        fl -= flashDecay;
        this.flash[i] = fl > 0.008 ? fl : 0;
      }
      if (cd > 0) {
        cd -= dt;
        this.reactCd[i] = cd > 0 ? cd : 0;
      }

      if (
        this.ice[i] > 0.015 ||
        this.fire[i] > 0.015 ||
        this.thunder[i] > 0.015 ||
        this.poison[i] > 0.015 ||
        this.flash[i] > 0.015
      ) {
        active++;
      }
    }

    this.activeCells = active;

    if (active > 0 || this.dirty || this.hadActiveLastFrame) {
      this.packGpuBytes();
      this.texture.needsUpdate = true;
      this.dirty = false;
      this.hadActiveLastFrame = active > 0;
    }

    return active;
  }

  private packGpuBytes(): void {
    const bytes = this.gpuBytes;
    for (let row = 0; row < FIELD_ROWS; row++) {
      const srcRowOff = row * FIELD_COLS;
      // Flip row order into DataTexture (flipY=false) so default PlaneGeometry(-PI/2) UVs align 1:1 with world Z!
      const dstRowOff = (FIELD_ROWS - 1 - row) * FIELD_COLS;
      for (let col = 0; col < FIELD_COLS; col++) {
        const si = srcRowOff + col;
        const di = (dstRowOff + col) << 2;
        const fi = this.fire[si];
        const ic = this.ice[si];
        const th = this.thunder[si];
        const po = this.poison[si] * 0.7;
        const fl = this.flash[si];
        const a = po > fl ? po : fl;

        bytes[di] = fi >= 1 ? 255 : (fi * 255) | 0;
        bytes[di + 1] = ic >= 1 ? 255 : (ic * 255) | 0;
        bytes[di + 2] = th >= 1 ? 255 : (th * 255) | 0;
        bytes[di + 3] = a >= 1 ? 255 : (a * 255) | 0;
      }
    }
  }

  /**
   * Attempts to trigger at most ONE spatially aggregated elemental reaction in the field around (wx, wz).
   * Respects per-cell 0.5s reaction cooldown (`reactCd`) so 40 hits in one frame yield 1 crisp region reaction!
   * Returns a reused zero-GC `FieldReactionResult` (read immediately) or `null`.
   */
  public tryTriggerFieldReaction(
    wx: number,
    wz: number,
    incoming: ElementType,
    radius: number
  ): FieldReactionResult | null {
    const rEff = Math.max(FIELD_CELL_SIZE * 0.85, radius);
    const rSq = rEff * rEff;
    const minC = Math.max(0, Math.floor((wx - rEff - FIELD_MIN_X) / FIELD_CELL_SIZE));
    const maxC = Math.min(FIELD_COLS - 1, Math.floor((wx + rEff - FIELD_MIN_X) / FIELD_CELL_SIZE));
    const minR = Math.max(0, Math.floor((wz - rEff - FIELD_MIN_Z) / FIELD_CELL_SIZE));
    const maxR = Math.min(FIELD_ROWS - 1, Math.floor((wz + rEff - FIELD_MIN_Z) / FIELD_CELL_SIZE));

    if (minC > maxC || minR > maxR) return null;

    // Locate strongest non-cooldown seed cell for each candidate existing element
    let bestIceIdx = -1;
    let bestIceVal = 0.16;
    let bestFireIdx = -1;
    let bestFireVal = 0.16;
    let bestPoisonIdx = -1;
    let bestPoisonVal = 0.16;

    for (let row = minR; row <= maxR; row++) {
      const cz = this.rowToWorldZ(row);
      const dz = cz - wz;
      const dzSq = dz * dz;
      const rowOff = row * FIELD_COLS;
      for (let col = minC; col <= maxC; col++) {
        const idx = rowOff + col;
        if (this.reactCd[idx] > 0) continue;
        const dx = this.colToWorldX(col) - wx;
        if (dx * dx + dzSq > rSq) continue;

        const ic = this.ice[idx];
        if (ic > bestIceVal) {
          bestIceVal = ic;
          bestIceIdx = idx;
        }
        const fi = this.fire[idx];
        if (fi > bestFireVal) {
          bestFireVal = fi;
          bestFireIdx = idx;
        }
        const po = this.poison[idx];
        if (po > bestPoisonVal) {
          bestPoisonVal = po;
          bestPoisonIdx = idx;
        }
      }
    }

    // Priority 1: Ice + Thunder -> Superconduct Shatter (asymmetric 0.40U consume so strong ice supports 2-3 waves!)
    if (incoming === 'thunder' && bestIceIdx !== -1) {
      return this.runConnectedBfsReaction(
        'superconduct_shatter',
        bestIceIdx,
        this.ice,
        0.12,
        22,
        0.4,
        true,
        4.2,
        12.5,
        6
      );
    }

    // Priority 2: Ice + Fire -> Vaporize Melt (forward 0.85U heavy consume)
    if (incoming === 'fire' && bestIceIdx !== -1) {
      return this.runLocalCircleReaction(
        'vaporize_melt',
        wx,
        wz,
        rEff,
        this.ice,
        0.14,
        0.85,
        false,
        4.2,
        7.4
      );
    }

    // Priority 3: Fire + Thunder -> Thunder Overload (asymmetric 0.40U consume)
    if (incoming === 'thunder' && bestFireIdx !== -1) {
      return this.runConnectedBfsReaction(
        'thunder_overload',
        bestFireIdx,
        this.fire,
        0.14,
        12,
        0.4,
        true,
        4.8,
        8.2,
        4
      );
    }

    // Priority 4: Fire + Earth/Void -> Magma Quake (forward 0.85U consume)
    if ((incoming === 'earth' || incoming === 'void') && bestFireIdx !== -1) {
      return this.runLocalCircleReaction(
        'magma_quake',
        wx,
        wz,
        rEff * 1.15,
        this.fire,
        0.14,
        0.85,
        false,
        5.0,
        8.6
      );
    }

    // Priority 5: Poison + Fire/Thunder/Void -> Plague Detonate (connected poison patch)
    if (
      (incoming === 'fire' || incoming === 'thunder' || incoming === 'void') &&
      bestPoisonIdx !== -1
    ) {
      return this.runConnectedBfsReaction(
        'plague_detonate',
        bestPoisonIdx,
        this.poison,
        0.14,
        14,
        0.85,
        incoming === 'thunder',
        5.0,
        8.8,
        incoming === 'thunder' ? 4 : 0
      );
    }

    // Priority 6: Water + Wood -> Track 3「青木灵丹」Seed Bloom (asymmetric 0.40U consume)
    if (
      (incoming === 'water' && bestPoisonIdx !== -1) ||
      (incoming === 'wood' && bestIceIdx !== -1)
    ) {
      return this.runLocalCircleReaction(
        'wood_water_bloom',
        wx,
        wz,
        rEff,
        incoming === 'water' ? this.poison : this.ice,
        0.14,
        0.4,
        false,
        3.8,
        5.8
      );
    }

    // Priority 7: Ice + Metal/Earth/Void -> Ice Shatter (asymmetric 0.40U consume)
    if (
      (incoming === 'metal' || incoming === 'earth' || incoming === 'void') &&
      bestIceIdx !== -1
    ) {
      return this.runLocalCircleReaction(
        'ice_shatter',
        wx,
        wz,
        rEff,
        this.ice,
        0.14,
        0.4,
        false,
        3.6,
        6.6
      );
    }

    return null;
  }

  private runConnectedBfsReaction(
    reactionId: FieldReactionId,
    seedIdx: number,
    sourceArr: Float32Array,
    threshold: number,
    maxCells: number,
    consumeUnits: number,
    electrify: boolean,
    minOutRadius: number,
    maxOutRadius: number,
    maxArcPoints: number
  ): FieldReactionResult {
    const gen = this.nextBfsGen();
    const queue = this.bfsQueue;
    const stamp = this.bfsStamp;

    let head = 0;
    let tail = 0;
    queue[tail++] = seedIdx;
    stamp[seedIdx] = gen;

    let sumX = 0;
    let sumZ = 0;
    let minX = 1e9;
    let maxX = -1e9;
    let minZ = 1e9;
    let maxZ = -1e9;

    while (head < tail && tail < maxCells) {
      const idx = queue[head++];
      const row = (idx / FIELD_COLS) | 0;
      const col = idx - row * FIELD_COLS;

      for (let d = 0; d < 8; d++) {
        const nc = col + NEIGHBOR_DX[d];
        const nr = row + NEIGHBOR_DZ[d];
        if (nc < 0 || nc >= FIELD_COLS || nr < 0 || nr >= FIELD_ROWS) continue;
        const nIdx = nr * FIELD_COLS + nc;
        if (stamp[nIdx] === gen) continue;
        if (this.reactCd[nIdx] > 0 || sourceArr[nIdx] < threshold) continue;
        stamp[nIdx] = gen;
        queue[tail++] = nIdx;
        if (tail >= maxCells) break;
      }
    }

    // Apply field mutation & compute aggregated centroid + radius across all visited cells (queue[0..tail-1])
    for (let i = 0; i < tail; i++) {
      const idx = queue[i];
      const row = (idx / FIELD_COLS) | 0;
      const col = idx - row * FIELD_COLS;
      const wx = this.colToWorldX(col);
      const wz = this.rowToWorldZ(row);

      sumX += wx;
      sumZ += wz;
      if (wx < minX) minX = wx;
      if (wx > maxX) maxX = wx;
      if (wz < minZ) minZ = wz;
      if (wz > maxZ) maxZ = wz;

      const remain = sourceArr[idx] - consumeUnits;
      sourceArr[idx] = remain > 0.015 ? remain : 0;
      if (electrify) {
        this.thunder[idx] = 1.0;
      }
      this.flash[idx] = 1.0;
      this.reactCd[idx] = REACTION_COOLDOWN_SEC;
    }

    const cx = sumX / tail;
    const cz = sumZ / tail;
    const spanRadius = Math.hypot((maxX - minX) * 0.5, (maxZ - minZ) * 0.5) + FIELD_CELL_SIZE * 0.9;
    const affectedRadius = Math.max(minOutRadius, Math.min(maxOutRadius, spanRadius));

    // Populate up to maxArcPoints evenly sampled along BFS propagation path (zero allocations!)
    const arcView = this.arcPointsView;
    let arcCount = 0;
    if (maxArcPoints > 0 && tail > 0) {
      const want = tail < maxArcPoints ? tail : maxArcPoints;
      for (let k = 0; k < want; k++) {
        const qPos = want === 1 ? 0 : Math.min(tail - 1, Math.round((k * (tail - 1)) / (want - 1)));
        const idx = queue[qPos];
        const row = (idx / FIELD_COLS) | 0;
        const col = idx - row * FIELD_COLS;
        const pt = this.arcPointPool[arcCount];
        pt.x = this.colToWorldX(col);
        pt.z = this.rowToWorldZ(row);
        arcView[arcCount] = pt;
        arcCount++;
      }
    }
    arcView.length = arcCount;

    this.dirty = true;
    const out = this.reactionOut;
    out.reactionId = reactionId;
    out.cx = cx;
    out.cz = cz;
    out.affectedRadius = affectedRadius;
    out.affectedCells = tail;
    out.arcPointCount = arcCount;
    return out;
  }

  private runLocalCircleReaction(
    reactionId: FieldReactionId,
    wx: number,
    wz: number,
    radius: number,
    sourceArr: Float32Array,
    threshold: number,
    consumeUnits: number,
    electrify: boolean,
    minOutRadius: number,
    maxOutRadius: number
  ): FieldReactionResult {
    const rSq = radius * radius;
    const minC = Math.max(0, Math.floor((wx - radius - FIELD_MIN_X) / FIELD_CELL_SIZE));
    const maxC = Math.min(FIELD_COLS - 1, Math.floor((wx + radius - FIELD_MIN_X) / FIELD_CELL_SIZE));
    const minR = Math.max(0, Math.floor((wz - radius - FIELD_MIN_Z) / FIELD_CELL_SIZE));
    const maxR = Math.min(FIELD_ROWS - 1, Math.floor((wz + radius - FIELD_MIN_Z) / FIELD_CELL_SIZE));

    let count = 0;
    let sumX = 0;
    let sumZ = 0;
    let minX = 1e9;
    let maxX = -1e9;
    let minZ = 1e9;
    let maxZ = -1e9;

    for (let row = minR; row <= maxR; row++) {
      const cz = this.rowToWorldZ(row);
      const dz = cz - wz;
      const dzSq = dz * dz;
      const rowOff = row * FIELD_COLS;
      for (let col = minC; col <= maxC; col++) {
        const idx = rowOff + col;
        if (this.reactCd[idx] > 0 || sourceArr[idx] < threshold) continue;
        const cx = this.colToWorldX(col);
        const dx = cx - wx;
        if (dx * dx + dzSq > rSq) continue;

        count++;
        sumX += cx;
        sumZ += cz;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cz < minZ) minZ = cz;
        if (cz > maxZ) maxZ = cz;

        const remain = sourceArr[idx] - consumeUnits;
        sourceArr[idx] = remain > 0.015 ? remain : 0;
        if (electrify) this.thunder[idx] = 1.0;
        this.flash[idx] = 1.0;
        this.reactCd[idx] = REACTION_COOLDOWN_SEC;
      }
    }

    const cx = count > 0 ? sumX / count : wx;
    const cz = count > 0 ? sumZ / count : wz;
    const spanRadius =
      count > 0
        ? Math.hypot((maxX - minX) * 0.5, (maxZ - minZ) * 0.5) + FIELD_CELL_SIZE * 0.85
        : minOutRadius;
    const affectedRadius = Math.max(minOutRadius, Math.min(maxOutRadius, spanRadius));

    this.arcPointsView.length = 0;
    this.dirty = true;
    const out = this.reactionOut;
    out.reactionId = reactionId;
    out.cx = cx;
    out.cz = cz;
    out.affectedRadius = affectedRadius;
    out.affectedCells = count;
    out.arcPointCount = 0;
    return out;
  }
}
