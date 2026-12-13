/**
 * Zero-GC Spatial Hash Grid for high-density 3D Xianxia minion hordes (up to 600+ entities).
 * Backed solely by pre-allocated Int16Array linked-list buckets (0 runtime heap allocations).
 * Default arena coverage: x ∈ [-24, 34], z ∈ [-16, 16], cellSize = 3.5 (17 × 10 = 170 buckets).
 */
export class MinionSpatialGrid {
  private readonly minX: number;
  private readonly minZ: number;
  private readonly invCellSize: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly cellHead: Int16Array;
  private readonly nextIdx: Int16Array;

  constructor(
    maxEntities = 600,
    cellSize = 3.5,
    minX = -24,
    maxX = 34,
    minZ = -16,
    maxZ = 16
  ) {
    this.minX = minX;
    this.minZ = minZ;
    this.invCellSize = 1 / cellSize;
    this.cols = Math.max(1, Math.ceil((maxX - minX) / cellSize));
    this.rows = Math.max(1, Math.ceil((maxZ - minZ) / cellSize));
    this.cellHead = new Int16Array(this.cols * this.rows);
    this.nextIdx = new Int16Array(maxEntities);
    this.cellHead.fill(-1);
    this.nextIdx.fill(-1);
  }

  /** Resets all buckets in O(buckets) with zero allocations. Call once per frame before inserting alive minions. */
  public clear(): void {
    this.cellHead.fill(-1);
  }

  /** Inserts an entity index at world position (x, z) into its clamped grid cell in O(1). */
  public insert(idx: number, x: number, z: number): void {
    if (idx < 0 || idx >= this.nextIdx.length) return;
    let cx = Math.floor((x - this.minX) * this.invCellSize);
    let cz = Math.floor((z - this.minZ) * this.invCellSize);
    if (cx < 0) cx = 0;
    else if (cx >= this.cols) cx = this.cols - 1;
    if (cz < 0) cz = 0;
    else if (cz >= this.rows) cz = this.rows - 1;

    const cell = cz * this.cols + cx;
    this.nextIdx[idx] = this.cellHead[cell];
    this.cellHead[cell] = idx;
  }

  /**
   * Visits every entity index whose cell overlaps the circle (x, z, radius).
   * Callers perform exact squared-distance checks as needed; returning `true` stops iteration early.
   */
  public queryRadius(
    x: number,
    z: number,
    radius: number,
    cb: (idx: number) => boolean | void
  ): void {
    let cx0 = Math.floor((x - radius - this.minX) * this.invCellSize);
    let cx1 = Math.floor((x + radius - this.minX) * this.invCellSize);
    let cz0 = Math.floor((z - radius - this.minZ) * this.invCellSize);
    let cz1 = Math.floor((z + radius - this.minZ) * this.invCellSize);

    if (cx1 < 0 || cx0 >= this.cols || cz1 < 0 || cz0 >= this.rows) return;
    if (cx0 < 0) cx0 = 0;
    if (cx1 >= this.cols) cx1 = this.cols - 1;
    if (cz0 < 0) cz0 = 0;
    if (cz1 >= this.rows) cz1 = this.rows - 1;

    for (let cz = cz0; cz <= cz1; cz++) {
      const rowOffset = cz * this.cols;
      for (let cx = cx0; cx <= cx1; cx++) {
        let idx = this.cellHead[rowOffset + cx];
        while (idx !== -1) {
          const next = this.nextIdx[idx];
          if (cb(idx) === true) return;
          idx = next;
        }
      }
    }
  }

  /**
   * Visits every entity index whose cell overlaps the world-space axis-aligned box [minX..maxX] × [minZ..maxZ].
   * Returning `true` from `cb` stops iteration early.
   */
  public queryRect(
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    cb: (idx: number) => boolean | void
  ): void {
    let cx0 = Math.floor((minX - this.minX) * this.invCellSize);
    let cx1 = Math.floor((maxX - this.minX) * this.invCellSize);
    let cz0 = Math.floor((minZ - this.minZ) * this.invCellSize);
    let cz1 = Math.floor((maxZ - this.minZ) * this.invCellSize);

    if (cx1 < 0 || cx0 >= this.cols || cz1 < 0 || cz0 >= this.rows) return;
    if (cx0 < 0) cx0 = 0;
    if (cx1 >= this.cols) cx1 = this.cols - 1;
    if (cz0 < 0) cz0 = 0;
    if (cz1 >= this.rows) cz1 = this.rows - 1;

    for (let cz = cz0; cz <= cz1; cz++) {
      const rowOffset = cz * this.cols;
      for (let cx = cx0; cx <= cx1; cx++) {
        let idx = this.cellHead[rowOffset + cx];
        while (idx !== -1) {
          const next = this.nextIdx[idx];
          if (cb(idx) === true) return;
          idx = next;
        }
      }
    }
  }
}
