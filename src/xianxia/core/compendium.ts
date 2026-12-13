import { platform } from '../../platform/minigame';
import { sectMeta } from './sectMeta';

export const COMPENDIUM_STORAGE_KEY = 'wanfa_compendium_v1';
export const COMPENDIUM_REWARD_STONES = 10;

/**
 * Generic umbrella IDs that are NOT individual Compendium entries (prevents phantom unclaimed red dots!).
 */
const IGNORED_CAUSAL_IDS = new Set<string>(['elemental_reaction']);

export interface CompendiumData {
  enemyKills: Record<string, number>;
  bossKills: Record<string, number>;
  causalCounts: Record<string, number>;
  discoveredSpells: string[];
  discoveredBranches: string[];
  discoveredOaths: string[];
  discoveredFusions: string[];
  claimedIds: string[];
}

export interface ClaimRewardResult {
  ok: boolean;
  stones: number;
}

function defaultCompendium(): CompendiumData {
  return {
    enemyKills: {},
    bossKills: {},
    causalCounts: {},
    // Starter sword spell is discovered from the first launch so the Compendium has an immediate claimable entry!
    discoveredSpells: ['sword'],
    discoveredBranches: [],
    discoveredOaths: [],
    discoveredFusions: [],
    claimedIds: [],
  };
}

function stripPrefix(id: string): { prefix: string | null; raw: string } {
  const colon = id.indexOf(':');
  if (colon > 0) {
    return { prefix: id.slice(0, colon), raw: id.slice(colon + 1) };
  }
  return { prefix: null, raw: id };
}

function sanitizeCountMap(input: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!input || typeof input !== 'object') return out;
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      out[k] = Math.floor(v);
    }
  }
  return out;
}

function sanitizeStringArray(input: unknown, fallback: string[] = []): string[] {
  if (!Array.isArray(input)) return [...fallback];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of input) {
    if (typeof item === 'string' && item.length > 0 && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

class ShanHaiCompendiumStore {
  private data: CompendiumData;

  constructor() {
    this.data = this.load();
  }

  private load(): CompendiumData {
    const base = defaultCompendium();
    const raw = platform.getStorage<Partial<CompendiumData> | null>(COMPENDIUM_STORAGE_KEY, null);
    if (!raw || typeof raw !== 'object') return base;
    const spells = sanitizeStringArray(raw.discoveredSpells, base.discoveredSpells);
    if (!spells.includes('sword')) spells.unshift('sword');
    const causalCounts = sanitizeCountMap(raw.causalCounts);
    let scrubbed = false;
    for (const bad of IGNORED_CAUSAL_IDS) {
      if (bad in causalCounts) {
        delete causalCounts[bad];
        scrubbed = true;
      }
    }
    const rawClaimed = sanitizeStringArray(raw.claimedIds);
    const claimedIds = rawClaimed.filter((id) => !IGNORED_CAUSAL_IDS.has(stripPrefix(id).raw));
    if (claimedIds.length !== rawClaimed.length) scrubbed = true;

    const loaded: CompendiumData = {
      enemyKills: sanitizeCountMap(raw.enemyKills),
      bossKills: sanitizeCountMap(raw.bossKills),
      causalCounts,
      discoveredSpells: spells,
      discoveredBranches: sanitizeStringArray(raw.discoveredBranches),
      discoveredOaths: sanitizeStringArray(raw.discoveredOaths),
      discoveredFusions: sanitizeStringArray(raw.discoveredFusions),
      claimedIds,
    };
    if (scrubbed) {
      platform.setStorage(COMPENDIUM_STORAGE_KEY, loaded);
    }
    return loaded;
  }

  private save(): void {
    platform.setStorage(COMPENDIUM_STORAGE_KEY, this.data);
  }

  public getData(): CompendiumData {
    return {
      enemyKills: { ...this.data.enemyKills },
      bossKills: { ...this.data.bossKills },
      causalCounts: { ...this.data.causalCounts },
      discoveredSpells: [...this.data.discoveredSpells],
      discoveredBranches: [...this.data.discoveredBranches],
      discoveredOaths: [...this.data.discoveredOaths],
      discoveredFusions: [...this.data.discoveredFusions],
      claimedIds: [...this.data.claimedIds],
    };
  }

  public recordEnemyKill(id: string): void {
    const raw = stripPrefix(id).raw;
    if (!raw) return;
    this.data.enemyKills[raw] = (this.data.enemyKills[raw] ?? 0) + 1;
    // Save immediately on first discovery or every 15 kills to keep localStorage writes light
    if (this.data.enemyKills[raw] === 1 || this.data.enemyKills[raw] % 15 === 0) {
      this.save();
    }
  }

  public recordBossKill(id: string): void {
    const raw = stripPrefix(id).raw;
    if (!raw) return;
    this.data.bossKills[raw] = (this.data.bossKills[raw] ?? 0) + 1;
    this.save();
  }

  public recordCausal(id: string): void {
    const raw = stripPrefix(id).raw;
    if (!raw || IGNORED_CAUSAL_IDS.has(raw)) return;
    this.data.causalCounts[raw] = (this.data.causalCounts[raw] ?? 0) + 1;
    if (this.data.causalCounts[raw] === 1 || this.data.causalCounts[raw] % 10 === 0) {
      this.save();
    }
  }

  public recordSpellUnlock(slotKey: string): void {
    const raw = stripPrefix(slotKey).raw;
    if (!raw) return;
    if (!this.data.discoveredSpells.includes(raw)) {
      this.data.discoveredSpells.push(raw);
      this.save();
    }
  }

  public recordBranch(branchId: string): void {
    const raw = stripPrefix(branchId).raw;
    if (!raw) return;
    if (!this.data.discoveredBranches.includes(raw)) {
      this.data.discoveredBranches.push(raw);
      this.save();
    }
  }

  public recordOath(oathId: string): void {
    const raw = stripPrefix(oathId).raw;
    if (!raw) return;
    if (!this.data.discoveredOaths.includes(raw)) {
      this.data.discoveredOaths.push(raw);
      this.save();
    }
  }

  public recordFusionUnlock(fusionId: string): void {
    const raw = stripPrefix(fusionId).raw;
    if (!raw) return;
    if (!this.data.discoveredFusions.includes(raw)) {
      this.data.discoveredFusions.push(raw);
      this.save();
    }
  }

  public getDiscoveredCounts(): {
    spells: number;
    branches: number;
    oaths: number;
    fusions: number;
    enemies: number;
    bosses: number;
  } {
    return {
      spells: this.data.discoveredSpells.length,
      branches: this.data.discoveredBranches.length,
      oaths: this.data.discoveredOaths.length,
      fusions: this.data.discoveredFusions.length,
      enemies: Object.keys(this.data.enemyKills).length,
      bosses: Object.keys(this.data.bossKills).length,
    };
  }

  /**
   * Resolves either canonical prefixed IDs (`enemy:crimson_imp`, `boss:flame_lord`, `causal:sword_fire`,
   * `spell:sword`, `branch:sword_giant`, `branch:sword_myriad`, `oath:blood_sword`,
   * `fusion:fusion_sword_fire`, `fusion:fusion_myriad_thunder`) OR bare raw IDs
   * into canonical key if discovered.
   */
  private resolveCanonicalDiscoveredId(entryId: string): string | null {
    const { prefix, raw } = stripPrefix(entryId);
    if (!raw) return null;

    if (prefix === 'enemy') return (this.data.enemyKills[raw] ?? 0) > 0 ? `enemy:${raw}` : null;
    if (prefix === 'boss') return (this.data.bossKills[raw] ?? 0) > 0 ? `boss:${raw}` : null;
    if (prefix === 'causal' || prefix === 'reaction') {
      if (IGNORED_CAUSAL_IDS.has(raw)) return null;
      return (this.data.causalCounts[raw] ?? 0) > 0 ? `causal:${raw}` : null;
    }
    if (prefix === 'spell') return this.data.discoveredSpells.includes(raw) ? `spell:${raw}` : null;
    if (prefix === 'branch') return this.data.discoveredBranches.includes(raw) ? `branch:${raw}` : null;
    if (prefix === 'oath') return this.data.discoveredOaths.includes(raw) ? `oath:${raw}` : null;
    if (prefix === 'fusion') return this.data.discoveredFusions.includes(raw) ? `fusion:${raw}` : null;

    // Bare ID lookup across categories
    if ((this.data.enemyKills[raw] ?? 0) > 0) return `enemy:${raw}`;
    if ((this.data.bossKills[raw] ?? 0) > 0) return `boss:${raw}`;
    if (!IGNORED_CAUSAL_IDS.has(raw) && (this.data.causalCounts[raw] ?? 0) > 0) return `causal:${raw}`;
    if (this.data.discoveredSpells.includes(raw)) return `spell:${raw}`;
    if (this.data.discoveredBranches.includes(raw)) return `branch:${raw}`;
    if (this.data.discoveredOaths.includes(raw)) return `oath:${raw}`;
    if (this.data.discoveredFusions.includes(raw)) return `fusion:${raw}`;
    return null;
  }

  public isDiscovered(entryId: string): boolean {
    return this.resolveCanonicalDiscoveredId(entryId) !== null;
  }

  public isClaimed(entryId: string): boolean {
    const canonical = this.resolveCanonicalDiscoveredId(entryId);
    if (canonical && this.data.claimedIds.includes(canonical)) return true;
    const { prefix, raw } = stripPrefix(entryId);
    if (this.data.claimedIds.includes(entryId)) return true;
    if (prefix === 'reaction' && this.data.claimedIds.includes(`causal:${raw}`)) return true;
    return false;
  }

  public getUnclaimedCount(): number {
    const claimed = new Set(this.data.claimedIds);
    let count = 0;

    for (const k of Object.keys(this.data.enemyKills)) {
      if (this.data.enemyKills[k] > 0 && !claimed.has(`enemy:${k}`)) count++;
    }
    for (const k of Object.keys(this.data.bossKills)) {
      if (this.data.bossKills[k] > 0 && !claimed.has(`boss:${k}`)) count++;
    }
    for (const k of Object.keys(this.data.causalCounts)) {
      if (!IGNORED_CAUSAL_IDS.has(k) && this.data.causalCounts[k] > 0 && !claimed.has(`causal:${k}`)) {
        count++;
      }
    }
    for (const k of this.data.discoveredSpells) {
      if (!claimed.has(`spell:${k}`)) count++;
    }
    for (const k of this.data.discoveredBranches) {
      if (!claimed.has(`branch:${k}`)) count++;
    }
    for (const k of this.data.discoveredOaths) {
      if (!claimed.has(`oath:${k}`)) count++;
    }
    for (const k of this.data.discoveredFusions) {
      if (!claimed.has(`fusion:${k}`)) count++;
    }
    return count;
  }

  public claimEntryReward(entryId: string): ClaimRewardResult {
    const canonical = this.resolveCanonicalDiscoveredId(entryId);
    if (!canonical || this.data.claimedIds.includes(canonical)) {
      return { ok: false, stones: 0 };
    }
    this.data.claimedIds.push(canonical);
    this.save();
    sectMeta.grantStones(COMPENDIUM_REWARD_STONES);
    return { ok: true, stones: COMPENDIUM_REWARD_STONES };
  }

  public flush(): void {
    this.save();
  }

  public reset(): void {
    this.data = defaultCompendium();
    this.save();
  }
}

export const compendium = new ShanHaiCompendiumStore();
