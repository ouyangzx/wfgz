import { analytics } from '../../platform/analytics';
import { platform } from '../../platform/minigame';
import { SpellSpec } from './types';

const CODEX_STORAGE_KEY = 'xianxia_spell_codex_v1';
const CODEX_META_STORAGE_KEY = 'xianxia_spell_codex_meta_v2';
const MAX_CODEX_SPELLS = 24;

export const CODEX_MAX_STAR_LEVEL = 5;
export const CODEX_STAR_UP_COSTS: readonly number[] = [3, 6, 10, 16];

export interface CodexSpellEntry extends SpellSpec {
  starLevel: number;
  serialCode: string;
  savedAt: number;
}

export interface CodexMetaBonuses {
  codexCount: number;
  totalStars: number;
  collectionDamageBonus: number;
  pinnedSpell: CodexSpellEntry | null;
  pinnedStarLevel: number;
  pinnedDamageMult: number;
  pinnedEchoChance: number;
}

export interface SalvageSpellResult {
  ok: boolean;
  reason?: 'not_found' | 'cannot_salvage_only_pinned';
  removedId: string;
  removedName?: string;
  fragmentsGained: number;
  totalFragments: number;
}

export interface StarUpgradeResult {
  ok: boolean;
  reason?: 'not_found' | 'max_star' | 'insufficient_fragments';
  spellId: string;
  newStarLevel: number;
  fragmentsSpent: number;
  remainingFragments: number;
  damageMult: number;
  echoChance: number;
}

interface CodexMetaPersist {
  pinnedId: string | null;
  starFragments: number;
  nextSerialSeq: number;
}

function clampStarLevel(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : 1;
  return Math.max(1, Math.min(CODEX_MAX_STAR_LEVEL, n));
}

function nonNegInt(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

export function getCodexStarDamageMult(starLevel: number): number {
  const clamped = clampStarLevel(starLevel);
  return Number((1 + (clamped - 1) * 0.14).toFixed(4));
}

export function getCodexStarEchoChance(starLevel: number): number {
  const clamped = clampStarLevel(starLevel);
  if (clamped >= 5) return 0.3;
  if (clamped === 4) return 0.2;
  if (clamped === 3) return 0.12;
  return 0;
}

export function getCodexStarUpCost(currentStarLevel: number): number | null {
  const clamped = clampStarLevel(currentStarLevel);
  if (clamped >= CODEX_MAX_STAR_LEVEL) return null;
  return CODEX_STAR_UP_COSTS[clamped - 1] ?? null;
}

export function getSpellSalvageFragments(spell: Pick<CodexSpellEntry, 'rank' | 'starLevel'>): number {
  let base = 2;
  const rank = spell.rank ?? '';
  if (rank.includes('创世') || rank.includes('鸿蒙')) base = 6;
  else if (rank.includes('天阶')) base = 4;
  else if (rank.includes('地阶')) base = 3;
  const starRefund = Math.max(0, clampStarLevel(spell.starLevel) - 1) * 2;
  return base + starRefund;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * 《宗门藏经阁》 Persistent Spell Codex (v2 Commercial Upgrade, 100% Backward Compatible).
 * Stores player's AI-forged spells across runs with:
 * - pinnedId (设为本命神通，进局优先/自带)
 * - starLevel (1–5★ cultivation star-up + echo inscription)
 * - unique serial code (天字第XXXX号)
 * - salvage-to-star-up loop (悟道残页)
 */
class SpellCodexStore {
  private spells: CodexSpellEntry[] = [];
  private meta: CodexMetaPersist;
  private cachedBonuses: CodexMetaBonuses = {
    codexCount: 0,
    totalStars: 0,
    collectionDamageBonus: 0,
    pinnedSpell: null,
    pinnedStarLevel: 0,
    pinnedDamageMult: 1,
    pinnedEchoChance: 0,
  };

  constructor() {
    this.meta = this.loadMeta();
    this.spells = this.loadSpells();
    this.reconcilePinned();
    this.refreshBonusesCache();
  }

  private loadMeta(): CodexMetaPersist {
    const raw = platform.getStorage<Partial<CodexMetaPersist> | null>(CODEX_META_STORAGE_KEY, null);
    if (!raw || typeof raw !== 'object') {
      return {
        pinnedId: null,
        starFragments: 0,
        nextSerialSeq: 101,
      };
    }
    return {
      pinnedId: typeof raw.pinnedId === 'string' && raw.pinnedId.length > 0 ? raw.pinnedId : null,
      starFragments: nonNegInt(raw.starFragments, 0),
      nextSerialSeq: Math.max(101, nonNegInt(raw.nextSerialSeq, 101)),
    };
  }

  private allocateSerialCode(name: string, existingCodes: Set<string>): string {
    for (let attempt = 0; attempt < 20; attempt++) {
      const seq = this.meta.nextSerialSeq;
      this.meta.nextSerialSeq += 1;
      const mixed = ((seq * 37 + (hashSeed(name) % 73)) % 9999) + 1;
      const code = `天字第${String(mixed).padStart(4, '0')}号`;
      if (!existingCodes.has(code)) {
        existingCodes.add(code);
        return code;
      }
    }
    const fallbackNum = String(((this.meta.nextSerialSeq++) % 9999) + 1).padStart(4, '0');
    return `天字第${fallbackNum}号`;
  }

  private loadSpells(): CodexSpellEntry[] {
    const saved = platform.getStorage<Array<Partial<CodexSpellEntry>>>(CODEX_STORAGE_KEY, []);
    if (!Array.isArray(saved)) return [];

    let mutated = false;
    const usedCodes = new Set<string>();
    const normalized: CodexSpellEntry[] = [];

    for (const raw of saved.slice(0, MAX_CODEX_SPELLS)) {
      if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || typeof raw.name !== 'string') {
        mutated = true;
        continue;
      }
      const starLevel = clampStarLevel(raw.starLevel);
      let serialCode =
        typeof raw.serialCode === 'string' && raw.serialCode.length > 0 && !usedCodes.has(raw.serialCode)
          ? raw.serialCode
          : '';
      if (!serialCode) {
        serialCode = this.allocateSerialCode(raw.name, usedCodes);
        mutated = true;
      } else {
        usedCodes.add(serialCode);
      }
      const savedAt = nonNegInt(raw.savedAt, Date.now());
      if (raw.starLevel !== starLevel || raw.savedAt !== savedAt) {
        mutated = true;
      }
      normalized.push({
        ...(raw as SpellSpec),
        isCustom: true,
        starLevel,
        serialCode,
        savedAt,
      });
    }

    if (mutated) {
      this.spells = normalized;
      this.save();
    }
    return normalized;
  }

  private reconcilePinned(): void {
    if (this.meta.pinnedId && !this.spells.some((s) => s.id === this.meta.pinnedId)) {
      this.meta.pinnedId = this.spells.length > 0 ? this.spells[0].id : null;
      this.saveMeta();
    }
  }

  private saveMeta(): void {
    platform.setStorage(CODEX_META_STORAGE_KEY, this.meta);
  }

  private save(): void {
    platform.setStorage(CODEX_STORAGE_KEY, this.spells);
    this.saveMeta();
    this.refreshBonusesCache();
  }

  private refreshBonusesCache(): void {
    let totalStars = 0;
    let pinned: CodexSpellEntry | null = null;
    for (let i = 0; i < this.spells.length; i++) {
      const s = this.spells[i];
      totalStars += s.starLevel;
      if (this.meta.pinnedId && s.id === this.meta.pinnedId) {
        pinned = s;
      }
    }
    const pinnedStar = pinned ? pinned.starLevel : 0;
    this.cachedBonuses.codexCount = this.spells.length;
    this.cachedBonuses.totalStars = totalStars;
    // Collection passive: +0.8% global damage per total star, capped at +24%
    this.cachedBonuses.collectionDamageBonus = Math.min(0.24, Number((totalStars * 0.008).toFixed(4)));
    this.cachedBonuses.pinnedSpell = pinned;
    this.cachedBonuses.pinnedStarLevel = pinnedStar;
    this.cachedBonuses.pinnedDamageMult = pinned ? getCodexStarDamageMult(pinnedStar) : 1;
    this.cachedBonuses.pinnedEchoChance = pinned ? getCodexStarEchoChance(pinnedStar) : 0;
  }

  /** Backward-compatible list() — returns CodexSpellEntry[] which extends SpellSpec[] */
  public list(): CodexSpellEntry[] {
    return this.spells.map((s) => ({ ...s }));
  }

  public getEntry(id: string): CodexSpellEntry | null {
    const found = this.spells.find((s) => s.id === id);
    return found ? { ...found } : null;
  }

  public getPinnedId(): string | null {
    return this.meta.pinnedId;
  }

  public getPinnedSpell(): CodexSpellEntry | null {
    if (!this.meta.pinnedId) return null;
    const found = this.spells.find((s) => s.id === this.meta.pinnedId);
    return found ? { ...found } : null;
  }

  public setPinnedSpell(id: string | null): boolean {
    if (id === null) {
      this.meta.pinnedId = null;
      this.saveMeta();
      this.refreshBonusesCache();
      return true;
    }
    const exists = this.spells.some((s) => s.id === id);
    if (!exists) return false;
    this.meta.pinnedId = id;
    this.saveMeta();
    this.refreshBonusesCache();
    return true;
  }

  public getStarFragments(): number {
    return this.meta.starFragments;
  }

  public grantStarFragments(amount: number): number {
    const delta = Math.max(0, Math.floor(amount));
    if (delta > 0) {
      this.meta.starFragments += delta;
      this.saveMeta();
    }
    return this.meta.starFragments;
  }

  /**
   * Backward-compatible saveSpell(spell).
   * Preserves starLevel & serialCode if updating an existing entry, assigns unique serialCode for new ones,
   * and auto-pins the player's very first saved spell if none is pinned yet.
   */
  public saveSpell(spell: SpellSpec): CodexSpellEntry {
    const existing = this.spells.find((s) => s.id === spell.id || s.name === spell.name);
    const usedCodes = new Set(this.spells.map((s) => s.serialCode));
    const maybeExtended = spell as Partial<CodexSpellEntry>;

    const serialCode =
      existing?.serialCode ??
      (typeof maybeExtended.serialCode === 'string' &&
      maybeExtended.serialCode.length > 0 &&
      !usedCodes.has(maybeExtended.serialCode)
        ? maybeExtended.serialCode
        : this.allocateSerialCode(spell.name, usedCodes));

    const starLevel = clampStarLevel(
      Math.max(existing?.starLevel ?? 1, clampStarLevel(maybeExtended.starLevel ?? 1))
    );

    const entry: CodexSpellEntry = {
      ...spell,
      id: existing ? existing.id : spell.id,
      isCustom: true,
      starLevel,
      serialCode,
      savedAt: Date.now(),
    };

    const wasPinned = Boolean(existing && this.meta.pinnedId === existing.id);
    this.spells = this.spells.filter((s) => s.id !== entry.id && s.name !== entry.name);
    this.spells.unshift(entry);

    if (this.spells.length > MAX_CODEX_SPELLS) {
      // Never evict the currently pinned signature spell
      if (this.meta.pinnedId) {
        const pinnedIdx = this.spells.findIndex((s) => s.id === this.meta.pinnedId);
        if (pinnedIdx >= MAX_CODEX_SPELLS) {
          const [pinnedEntry] = this.spells.splice(pinnedIdx, 1);
          this.spells = this.spells.slice(0, MAX_CODEX_SPELLS - 1);
          this.spells.push(pinnedEntry);
        } else {
          this.spells = this.spells.slice(0, MAX_CODEX_SPELLS);
        }
      } else {
        this.spells = this.spells.slice(0, MAX_CODEX_SPELLS);
      }
    }

    if (wasPinned || !this.meta.pinnedId) {
      this.meta.pinnedId = entry.id;
    }

    this.save();
    return { ...entry };
  }

  /** Backward-compatible removeSpell(id) */
  public removeSpell(id: string): void {
    this.spells = this.spells.filter((s) => s.id !== id);
    if (this.meta.pinnedId === id) {
      this.meta.pinnedId = this.spells.length > 0 ? this.spells[0].id : null;
    }
    this.save();
  }

  /** Decompose an unwanted codex spell into 悟道残页 (star fragments) */
  public salvageSpell(id: string): SalvageSpellResult {
    const idx = this.spells.findIndex((s) => s.id === id);
    if (idx < 0) {
      return {
        ok: false,
        reason: 'not_found',
        removedId: id,
        fragmentsGained: 0,
        totalFragments: this.meta.starFragments,
      };
    }
    const target = this.spells[idx];
    const gained = getSpellSalvageFragments(target);
    this.spells.splice(idx, 1);
    if (this.meta.pinnedId === id) {
      this.meta.pinnedId = this.spells.length > 0 ? this.spells[0].id : null;
    }
    this.meta.starFragments += gained;
    this.save();
    return {
      ok: true,
      removedId: id,
      removedName: target.name,
      fragmentsGained: gained,
      totalFragments: this.meta.starFragments,
    };
  }

  /**
   * Upgrade target spell's starLevel (1★ -> 5★) using 悟道残页,
   * optionally salvaging listed sacrifice spell IDs in the same atomic action.
   */
  public upgradeSpellStar(targetId: string, sacrificeIds: string[] = []): StarUpgradeResult {
    const target = this.spells.find((s) => s.id === targetId);
    if (!target) {
      return {
        ok: false,
        reason: 'not_found',
        spellId: targetId,
        newStarLevel: 0,
        fragmentsSpent: 0,
        remainingFragments: this.meta.starFragments,
        damageMult: 1,
        echoChance: 0,
      };
    }
    const cost = getCodexStarUpCost(target.starLevel);
    if (cost === null || target.starLevel >= CODEX_MAX_STAR_LEVEL) {
      return {
        ok: false,
        reason: 'max_star',
        spellId: targetId,
        newStarLevel: target.starLevel,
        fragmentsSpent: 0,
        remainingFragments: this.meta.starFragments,
        damageMult: getCodexStarDamageMult(target.starLevel),
        echoChance: getCodexStarEchoChance(target.starLevel),
      };
    }

    // Calculate potential fragments from valid sacrifice spells (excluding target itself)
    const uniqueSacrifices = Array.from(new Set(sacrificeIds)).filter((sid) => sid !== targetId);
    let sacrificeGain = 0;
    const validSacrificeIds: string[] = [];
    for (const sid of uniqueSacrifices) {
      const s = this.spells.find((item) => item.id === sid);
      if (s) {
        sacrificeGain += getSpellSalvageFragments(s);
        validSacrificeIds.push(sid);
      }
    }

    if (this.meta.starFragments + sacrificeGain < cost) {
      return {
        ok: false,
        reason: 'insufficient_fragments',
        spellId: targetId,
        newStarLevel: target.starLevel,
        fragmentsSpent: 0,
        remainingFragments: this.meta.starFragments,
        damageMult: getCodexStarDamageMult(target.starLevel),
        echoChance: getCodexStarEchoChance(target.starLevel),
      };
    }

    // Commit sacrifices & star-up
    if (validSacrificeIds.length > 0) {
      const removeSet = new Set(validSacrificeIds);
      this.spells = this.spells.filter((s) => !removeSet.has(s.id));
      if (this.meta.pinnedId && removeSet.has(this.meta.pinnedId)) {
        this.meta.pinnedId = target.id;
      }
      this.meta.starFragments += sacrificeGain;
    }

    const prevStars = this.cachedBonuses.totalStars;
    this.meta.starFragments -= cost;
    target.starLevel = clampStarLevel(target.starLevel + 1);
    target.stars = Math.max(target.stars ?? 3, target.starLevel);
    this.save();

    analytics.track('meta_upgrade', {
      system: 'codex_star',
      item_id: target.id,
      cost_currency: cost,
      power_before: prevStars * 36,
      power_after: this.cachedBonuses.totalStars * 36,
    });

    return {
      ok: true,
      spellId: target.id,
      newStarLevel: target.starLevel,
      fragmentsSpent: cost,
      remainingFragments: this.meta.starFragments,
      damageMult: getCodexStarDamageMult(target.starLevel),
      echoChance: getCodexStarEchoChance(target.starLevel),
    };
  }

  /** Zero-GC cached read of codex meta bonuses for progression & engine */
  public getCodexMetaBonuses(): Readonly<CodexMetaBonuses> {
    return this.cachedBonuses;
  }

  public resetCodex(): void {
    this.spells = [];
    this.meta = {
      pinnedId: null,
      starFragments: 0,
      nextSerialSeq: 101,
    };
    this.save();
  }
}

export const spellCodex = new SpellCodexStore();
