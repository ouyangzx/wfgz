import { analytics } from '../../platform/analytics';
import { platform } from '../../platform/minigame';
import { ELEMENT_META } from '../content/elements';
import { beastStore } from '../meta/beasts';
import { sectMeta } from './sectMeta';
import {
  ElementType,
  SpellCarrier,
  SpellModifier,
  SpellRank,
  SpellSpec,
  SpellTrigger,
  TRAJECTORY_LABELS,
  TRIGGER_LABELS,
} from './types';

const CODEX_STORAGE_KEY = 'xianxia_spell_codex_v1';
const CODEX_META_STORAGE_KEY = 'xianxia_spell_codex_meta_v2';
const MAX_CODEX_SPELLS = 24;

export const CODEX_MAX_STAR_LEVEL = 5;
export const CODEX_STAR_UP_COSTS: readonly number[] = [3, 6, 10, 16];
export const CODEX_HYBRIDIZE_STONE_COST = 100;
export const PREACH_MERIT_STONES = 100;
export const PREACH_MERIT_TALISMANS = 1;

export interface PendingTrialSpell {
  spell: SpellSpec;
  inviter?: string;
  code?: string;
  addedAt: number;
}

export interface HybridizeSpellResult {
  ok: boolean;
  spell?: CodexSpellEntry;
  reason?: 'same_spell' | 'not_found' | 'insufficient_stones';
  stonesSpent: number;
  isHongmeng: boolean;
}

export interface PreachSuccessResult {
  meritCount: number;
  stonesGained: number;
  talismansGained: number;
  totalTalismans: number;
}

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
  preachMeritCount: number;
  pendingTrialSpell: PendingTrialSpell | null;
}

const HYBRID_PREFIX_BY_ELEMENT: Record<ElementType, readonly string[]> = {
  metal: ['太白', '青锋', '庚金', '天罡'],
  wood: ['青帝', '森罗', '长生', '乙木'],
  water: ['玄霜', '寒渊', '沧溟', '冰魄'],
  fire: ['焚天', '赤莲', '离火', '南明'],
  earth: ['镇岳', '昆仑', '须弥', '厚土'],
  thunder: ['九霄', '紫霄', '神霄', '天劫'],
  void: ['归墟', '太虚', '混元', '鸿蒙'],
};

const HYBRID_BRIDGE_BY_ELEMENT: Record<ElementType, readonly string[]> = {
  metal: ['斩', '剑', '锋'],
  wood: ['藤', '灵', '生'],
  water: ['霜', '寒', '溟'],
  fire: ['炎', '焚', '莲'],
  earth: ['岳', '镇', '碑'],
  thunder: ['雷', '霄', '电'],
  void: ['墟', '冥', '煞'],
};

const HYBRID_SUFFIX_BY_CARRIER: Record<SpellCarrier, readonly string[]> = {
  sword_fan: ['剑诀', '破星斩', '流光剑'],
  sword_rain: ['万剑雨', '天剑录', '回旋阵'],
  ice_dragon: ['游龙诀', '双龙引', '寒蛟阵'],
  sword_domain: ['八卦域', '太极图', '道域印'],
  black_hole: ['归墟涡', '吞天印', '坍缩诀'],
  meteor_slam: ['陨星坠', '镇魔掌', '天倾印'],
  frost_wave: ['破盾潮', '霜涛斩', '玄寒诀'],
  chain_nova: ['九雷网', '天雷引', '奔雷狱'],
  flame_vortex: ['焚世旋', '火龙卷', '赤炎涡'],
  deploy_turret: ['奇门塔', '镇妖坛', '聚灵阵'],
};

const CARRIER_DESC_MAP: Record<SpellCarrier, string> = {
  sword_fan: '飞剑扇阵',
  sword_rain: '万剑天雨',
  ice_dragon: '游龙冰道',
  sword_domain: '八卦剑域',
  black_hole: '虚空黑洞',
  meteor_slam: '镇岳陨星',
  frost_wave: '极寒破盾潮',
  chain_nova: '九霄雷链',
  flame_vortex: '焚天火龙卷',
  deploy_turret: '奇门灵塔',
};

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
        preachMeritCount: 0,
        pendingTrialSpell: null,
      };
    }
    let pendingTrialSpell: PendingTrialSpell | null = null;
    if (
      raw.pendingTrialSpell &&
      typeof raw.pendingTrialSpell === 'object' &&
      raw.pendingTrialSpell.spell &&
      typeof raw.pendingTrialSpell.spell.name === 'string'
    ) {
      pendingTrialSpell = {
        spell: { ...raw.pendingTrialSpell.spell },
        inviter:
          typeof raw.pendingTrialSpell.inviter === 'string' && raw.pendingTrialSpell.inviter.length > 0
            ? raw.pendingTrialSpell.inviter
            : undefined,
        code:
          typeof raw.pendingTrialSpell.code === 'string' && raw.pendingTrialSpell.code.length > 0
            ? raw.pendingTrialSpell.code
            : undefined,
        addedAt: nonNegInt(raw.pendingTrialSpell.addedAt, Date.now()),
      };
    }
    return {
      pinnedId: typeof raw.pinnedId === 'string' && raw.pinnedId.length > 0 ? raw.pinnedId : null,
      starFragments: nonNegInt(raw.starFragments, 0),
      nextSerialSeq: Math.max(101, nonNegInt(raw.nextSerialSeq, 101)),
      preachMeritCount: nonNegInt(raw.preachMeritCount, 0),
      pendingTrialSpell,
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

  /**
   * 🔥 双神通杂交炼丹:
   * Fuses spell A's carrier/trajectory/primary element with spell B's secondary element & causal trigger
   * into a mutated high-tier spell (天阶神通 / 鸿蒙仙法 chance + unique fused Chinese name).
   * Deducts 100 spirit stones via sectMeta.spendStones unless `freeViaAd` is true.
   */
  public hybridizeSpells(idA: string, idB: string, freeViaAd = false): HybridizeSpellResult {
    if (!idA || !idB || idA === idB) {
      return { ok: false, reason: 'same_spell', stonesSpent: 0, isHongmeng: false };
    }
    const spellA = this.spells.find((s) => s.id === idA);
    const spellB = this.spells.find((s) => s.id === idB);
    if (!spellA || !spellB) {
      return { ok: false, reason: 'not_found', stonesSpent: 0, isHongmeng: false };
    }

    let stonesSpent = 0;
    if (!freeViaAd) {
      if (!sectMeta.spendStones(CODEX_HYBRIDIZE_STONE_COST)) {
        return { ok: false, reason: 'insufficient_stones', stonesSpent: 0, isHongmeng: false };
      }
      stonesSpent = CODEX_HYBRIDIZE_STONE_COST;
    }

    const primary: ElementType = spellA.primary;
    const secondary: ElementType =
      spellB.primary !== primary ? spellB.primary : spellB.secondary !== primary ? spellB.secondary : spellA.secondary;

    // Combine modifiers (up to 2 unique)
    const modSet = new Set<SpellModifier>();
    for (const m of spellA.modifiers ?? []) {
      if (modSet.size < 2) modSet.add(m);
    }
    for (const m of spellB.modifiers ?? []) {
      if (modSet.size < 2) modSet.add(m);
    }
    const modifiers = Array.from(modSet);
    if (modifiers.length === 0) modifiers.push('pierce', 'shatter');

    // Combine causal triggers: A's signature trigger + B's causal trigger(s), up to 3
    const trigSet = new Set<SpellTrigger>();
    if (spellA.triggers?.[0]) trigSet.add(spellA.triggers[0]);
    for (const t of spellB.triggers ?? []) {
      if (trigSet.size < 3) trigSet.add(t);
    }
    for (const t of spellA.triggers ?? []) {
      if (trigSet.size < 3) trigSet.add(t);
    }
    const triggers = Array.from(trigSet);
    if (triggers.length === 0) triggers.push('on_kill_explode', 'on_hit_split');

    // Mutation roll: 28% 鸿蒙仙法 (+5% per parent high star), else 天阶神通
    const starBonusChance = Math.min(0.18, ((spellA.starLevel + spellB.starLevel) - 2) * 0.025);
    const isHongmeng = Math.random() < 0.28 + starBonusChance;
    const rank: SpellRank = isHongmeng ? '鸿蒙仙法' : '天阶神通';
    const dmgScale = isHongmeng ? 1.18 : 1.09;

    const baseDamage = Math.min(
      260,
      Math.max(42, Math.round(((spellA.baseDamage * 0.65 + spellB.baseDamage * 0.35) || 64) * dmgScale))
    );
    const baseCooldown = Number(
      Math.max(1.15, Math.min(5.6, (spellA.baseCooldown || 2.4) * (isHongmeng ? 0.92 : 0.96))).toFixed(2)
    );
    const baseRadius = Number(Math.max(3.6, Math.min(8.2, Math.max(spellA.baseRadius, spellB.baseRadius * 0.9))).toFixed(1));
    const baseCount = Math.max(1, Math.min(18, Math.round(spellA.baseCount + (isHongmeng ? 1 : 0))));
    const pierce = Math.max(1, Math.min(7, Math.max(spellA.pierce, spellB.pierce)));

    // Forge unique fused Xianxia spell name (<= 7 chars, never collides with existing codex names)
    const existingNames = new Set(this.spells.map((s) => s.name));
    const pPrefixes = HYBRID_PREFIX_BY_ELEMENT[primary];
    const bBridges = HYBRID_BRIDGE_BY_ELEMENT[secondary];
    const cSuffixes = HYBRID_SUFFIX_BY_CARRIER[spellA.carrier];
    const salt = hashSeed(`${spellA.id}|${spellB.id}|${Date.now()}|${this.meta.nextSerialSeq}`);
    let fusedName = '';
    for (let attempt = 0; attempt < 16; attempt++) {
      const p = pPrefixes[(salt + attempt) % pPrefixes.length];
      const b = bBridges[((salt >>> 4) + attempt) % bBridges.length];
      const s = cSuffixes[((salt >>> 8) + attempt) % cSuffixes.length];
      const candidate = `${p}${b}${s}`.slice(0, 6);
      if (!existingNames.has(candidate)) {
        fusedName = candidate;
        break;
      }
    }
    if (!fusedName) {
      fusedName = `${pPrefixes[0]}${bBridges[0]}${cSuffixes[0]}`.slice(0, 6);
    }

    const pMeta = ELEMENT_META[primary];
    const sMeta = ELEMENT_META[secondary];
    const trigDesc = triggers.map((t) => `${TRIGGER_LABELS[t].icon}${TRIGGER_LABELS[t].name}`).join(' + ');

    const prevStars = this.cachedBonuses.totalStars;
    const fusedSpec: SpellSpec = {
      id: `hybrid_${Date.now().toString(36)}_${(salt % 9999).toString(36)}`,
      name: fusedName,
      icon: pMeta.icon,
      primary,
      secondary,
      carrier: spellA.carrier,
      trajectory: spellA.trajectory,
      modifiers,
      triggers,
      baseCooldown,
      baseDamage,
      baseRadius,
      baseCount,
      pierce,
      icdGroup: spellA.icdGroup,
      gaugeUnits: spellA.gaugeUnits,
      roleTag: spellA.roleTag,
      isCustom: true,
      rank,
      stars: isHongmeng ? 5 : 4,
      starLevel: isHongmeng ? 2 : 1,
      mantra: `双神通炼丹：${spellA.name} × ${spellB.name}`,
      verdict: `炉火融脉：承《${spellA.name}》之势，融《${spellB.name}》${sMeta.label}脉与因果连锁。`,
      logicSummary: {
        stage1: `${pMeta.icon}${pMeta.label}/${sMeta.icon}${sMeta.label} · ${CARRIER_DESC_MAP[spellA.carrier]}`,
        stage2: `轨迹：${TRAJECTORY_LABELS[spellA.trajectory]} · 调息 ${baseCooldown.toFixed(1)}秒`,
        stage3: `因果触发：${trigDesc}`,
      },
      radar: {
        power: Math.min(99, Math.round(72 + (isHongmeng ? 18 : 10))),
        range: Math.min(98, Math.round(54 + baseRadius * 5.2)),
        speed: Math.min(98, Math.round(92 - baseCooldown * 7.5)),
        control: Math.min(98, Math.round(58 + triggers.length * 12)),
        crit: Math.min(98, Math.round(64 + triggers.length * 7 + (isHongmeng ? 8 : 0))),
      },
    };

    const saved = this.saveSpell(fusedSpec);

    analytics.track('meta_upgrade', {
      system: 'codex_star',
      item_id: `hybrid_${saved.id}`,
      cost_currency: stonesSpent,
      power_before: prevStars * 36,
      power_after: this.cachedBonuses.totalStars * 36,
    });

    return {
      ok: true,
      spell: saved,
      stonesSpent,
      isHongmeng,
    };
  }

  // ==================== 📥 玉简偷学试玩 & 传道功德 ====================

  public setPendingTrialSpell(spell: SpellSpec, inviter?: string, code?: string): PendingTrialSpell {
    const pending: PendingTrialSpell = {
      spell: { ...spell, isCustom: true },
      inviter: inviter && inviter.trim().length > 0 ? inviter.trim().slice(0, 24) : undefined,
      code: code && code.trim().length > 0 ? code.trim().slice(0, 24) : undefined,
      addedAt: Date.now(),
    };
    this.meta.pendingTrialSpell = pending;
    this.saveMeta();
    return {
      ...pending,
      spell: { ...pending.spell },
    };
  }

  public getPendingTrialSpell(): PendingTrialSpell | null {
    const p = this.meta.pendingTrialSpell;
    if (!p) return null;
    return {
      ...p,
      spell: { ...p.spell },
    };
  }

  public consumePendingTrialSpell(): PendingTrialSpell | null {
    const p = this.meta.pendingTrialSpell;
    if (!p) return null;
    this.meta.pendingTrialSpell = null;
    this.saveMeta();
    return {
      ...p,
      spell: { ...p.spell },
    };
  }

  public getPreachMeritCount(): number {
    return this.meta.preachMeritCount;
  }

  public recordPreachSuccess(inviterId?: string): PreachSuccessResult {
    this.meta.preachMeritCount += 1;
    this.saveMeta();
    sectMeta.grantStones(PREACH_MERIT_STONES);
    const totalTalismans = beastStore.grantTalismans(PREACH_MERIT_TALISMANS);

    analytics.track('share_scroll_accept', {
      share_type: 'spell',
      inviter_id: inviterId,
    });

    return {
      meritCount: this.meta.preachMeritCount,
      stonesGained: PREACH_MERIT_STONES,
      talismansGained: PREACH_MERIT_TALISMANS,
      totalTalismans,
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
      preachMeritCount: 0,
      pendingTrialSpell: null,
    };
    this.save();
  }
}

export const spellCodex = new SpellCodexStore();
