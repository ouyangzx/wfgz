import { ELEMENT_META } from '../content/elements';
import { enforceRealmBudget } from '../ai/spellProvider';
import { sanitizeSpellOutput } from '../ai/ugcGuard';
import {
  ElementType,
  SpellCarrier,
  SpellModifier,
  SpellRank,
  SpellSpec,
  SpellTrigger,
  TRAJECTORY_LABELS,
  TRIGGER_LABELS,
  TrajectoryBehavior,
} from './types';

// ==================== DETERMINISTIC PRNG (天劫周赛 & 确定性推演) ====================

/**
 * Unsigned 32-bit FNV-1a string hash for deterministic weekly/share seeds.
 */
export function hashStringSeed(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Fast, zero-GC Mulberry32 deterministic PRNG yielding floats in [0, 1).
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ==================== 12-CHAR SPELL JADE SCROLL CODEC (WF-XXXX-XXXX-XXXX) ====================

const CODEC_VERSION = 1;
const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CHAR_TO_VAL: Record<string, number> = (() => {
  const map: Record<string, number> = {};
  for (let i = 0; i < CROCKFORD_ALPHABET.length; i++) {
    map[CROCKFORD_ALPHABET[i]] = i;
  }
  // Common visual look-alikes accepted during player manual entry
  map['O'] = 0;
  map['I'] = 1;
  map['L'] = 1;
  return map;
})();

const ELEMENTS_TABLE: readonly ElementType[] = [
  'metal',
  'wood',
  'water',
  'fire',
  'earth',
  'thunder',
  'void',
];

const CARRIERS_TABLE: readonly SpellCarrier[] = [
  'sword_fan',
  'sword_rain',
  'ice_dragon',
  'sword_domain',
  'black_hole',
  'meteor_slam',
  'frost_wave',
  'chain_nova',
  'flame_vortex',
  'deploy_turret',
];

const TRAJECTORIES_TABLE: readonly TrajectoryBehavior[] = [
  'straight',
  'homing',
  'boomerang',
  'slither',
  'seek_chain',
];

const MODIFIERS_TABLE: readonly SpellModifier[] = [
  'pierce',
  'split',
  'vortex',
  'shatter',
  'giant',
  'rapid',
];

const TRIGGERS_TABLE: readonly SpellTrigger[] = [
  'on_hit_split',
  'on_kill_explode',
  'on_crit_lightning',
  'on_expire_nova',
  'on_dash_cast',
];

const RANKS_TABLE: readonly SpellRank[] = [
  '玄阶上品',
  '地阶极品',
  '天阶神通',
  '鸿蒙仙法',
  '创世大道',
];

const CARRIER_CN_NAMES: Record<SpellCarrier, string> = {
  sword_domain: '八卦剑域',
  ice_dragon: '游龙冰道',
  sword_fan: '飞剑扇阵',
  sword_rain: '万剑天雨',
  black_hole: '虚空黑洞',
  meteor_slam: '镇岳陨星',
  frost_wave: '极寒破盾潮',
  chain_nova: '九霄雷链',
  flame_vortex: '焚天火龙卷',
  deploy_turret: '奇门灵塔',
};

const NAME_PREFIXES: Record<ElementType, readonly string[]> = {
  metal: ['太白', '青锋', '庚金', '斩星', '天罡', '无极'],
  wood: ['青帝', '森罗', '乙木', '灵藤', '枯荣', '长生'],
  water: ['沧溟', '玄霜', '寒渊', '冰魄', '弱水', '玄冥'],
  fire: ['焚天', '赤莲', '南明', '真阳', '离火', '炽穹'],
  earth: ['镇岳', '昆仑', '戊土', '须弥', '厚土', '撼山'],
  thunder: ['九霄', '紫霄', '天劫', '太清', '神霄', '震泽'],
  void: ['归墟', '鸿蒙', '太虚', '星渊', '混元', '无相'],
};

const NAME_SUFFIXES: Record<SpellCarrier, readonly string[]> = {
  sword_fan: ['流光剑', '散星斩', '落虹剑'],
  sword_rain: ['剑雨诀', '回旋剑录', '天剑阵'],
  ice_dragon: ['冰龙阵', '霜龙引', '寒蛟诀'],
  sword_domain: ['八卦域', '剑阵图', '太极印'],
  black_hole: ['归墟涡', '吞天印', '噬星诀'],
  meteor_slam: ['镇魔掌', '陨星坠', '镇岳印'],
  frost_wave: ['破盾潮', '玄冰斩', '霜涛诀'],
  chain_nova: ['感电狱', '九雷网', '天雷引'],
  flame_vortex: ['火龙卷', '焚世旋', '炎涡诀'],
  deploy_turret: ['镇妖塔', '聚灵坛', '奇门阵'],
};

function computeChecksum8(hi30: number, payloadLo22: number): number {
  let h = 0x5a;
  const bytes = [
    (hi30 >>> 24) & 0xff,
    (hi30 >>> 16) & 0xff,
    (hi30 >>> 8) & 0xff,
    hi30 & 0xff,
    (payloadLo22 >>> 16) & 0xff,
    (payloadLo22 >>> 8) & 0xff,
    payloadLo22 & 0xff,
  ];
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193) & 0xff;
    h = ((h << 3) | (h >>> 5)) & 0xff;
  }
  return h & 0xff;
}

function encode30To6Chars(val30: number): string {
  let out = '';
  for (let shift = 25; shift >= 0; shift -= 5) {
    out += CROCKFORD_ALPHABET[(val30 >>> shift) & 31];
  }
  return out;
}

function decode6CharsTo30(chunk: string): number | null {
  let val = 0;
  for (let i = 0; i < 6; i++) {
    const digit = CHAR_TO_VAL[chunk[i]];
    if (digit === undefined) return null;
    val = ((val << 5) | digit) >>> 0;
  }
  return val;
}

function normalizeRawCode(rawCode: string): string | null {
  if (typeof rawCode !== 'string') return null;
  let cleaned = rawCode.trim().toUpperCase().replace(/[\s\-_]+/g, '');
  if (cleaned.startsWith('WF') && cleaned.length === 14) {
    cleaned = cleaned.slice(2);
  }
  if (cleaned.length !== 12) return null;
  for (let i = 0; i < 12; i++) {
    if (CHAR_TO_VAL[cleaned[i]] === undefined) return null;
  }
  return cleaned;
}

function formatCode12(raw12: string): string {
  return `WF-${raw12.slice(0, 4)}-${raw12.slice(4, 8)}-${raw12.slice(8, 12)}`;
}

/**
 * Encodes a SpellSpec into a compact checksummed 12-character jade scroll code (`WF-XXXX-XXXX-XXXX`).
 * Bit layout (60 bits = 12 × 5-bit Crockford Base32):
 * - hi30: version(2) | primary(3) | secondary(3) | carrier(4) | trajectory(3) | modMask(6) | trigMask(5) | rank(3) | nameSeed[15](1)
 * - lo30: nameSeed[14..0](15) | flavorSalt(7) | checksum8(8)
 */
export function encodeSpellSeed(spell: SpellSpec): string {
  const primaryIdx = Math.max(0, ELEMENTS_TABLE.indexOf(spell.primary));
  const secondaryIdx = Math.max(0, ELEMENTS_TABLE.indexOf(spell.secondary));
  const carrierIdx = Math.max(0, CARRIERS_TABLE.indexOf(spell.carrier));
  const trajIdx = Math.max(0, TRAJECTORIES_TABLE.indexOf(spell.trajectory));

  let modMask = 0;
  const mods = (spell.modifiers ?? []).slice(0, 2);
  for (let i = 0; i < mods.length; i++) {
    const idx = MODIFIERS_TABLE.indexOf(mods[i]);
    if (idx >= 0) modMask |= 1 << idx;
  }

  let trigMask = 0;
  const trigs = (spell.triggers ?? []).slice(0, 3);
  for (let i = 0; i < trigs.length; i++) {
    const idx = TRIGGERS_TABLE.indexOf(trigs[i]);
    if (idx >= 0) trigMask |= 1 << idx;
  }

  const rankIdx = Math.max(0, Math.min(4, RANKS_TABLE.indexOf(spell.rank ?? '天阶神通')));
  let nameSeed16: number;
  let flavorSalt7: number;
  const existingJade = spell.id?.startsWith('jade_') ? normalizeRawCode(spell.id.slice(5)) : null;
  const existingHi = existingJade ? decode6CharsTo30(existingJade.slice(0, 6)) : null;
  const existingLo = existingJade ? decode6CharsTo30(existingJade.slice(6, 12)) : null;
  if (existingHi !== null && existingLo !== null) {
    const prevLo22 = (existingLo >>> 8) & 0x3fffff;
    nameSeed16 = (((existingHi & 0x1) << 15) | ((prevLo22 >>> 7) & 0x7fff)) >>> 0;
    flavorSalt7 = prevLo22 & 0x7f;
  } else {
    const nameHash = hashStringSeed(`${spell.name || ''}|${spell.mantra || ''}|${spell.carrier}`);
    nameSeed16 = nameHash & 0xffff;
    flavorSalt7 = (nameHash >>> 16) & 0x7f;
  }

  const hi30 =
    (((CODEC_VERSION & 0x3) << 28) |
      ((primaryIdx & 0x7) << 25) |
      ((secondaryIdx & 0x7) << 22) |
      ((carrierIdx & 0xf) << 18) |
      ((trajIdx & 0x7) << 15) |
      ((modMask & 0x3f) << 9) |
      ((trigMask & 0x1f) << 4) |
      ((rankIdx & 0x7) << 1) |
      ((nameSeed16 >>> 15) & 0x1)) >>>
    0;

  const payloadLo22 = (((nameSeed16 & 0x7fff) << 7) | (flavorSalt7 & 0x7f)) >>> 0;
  const checksum8 = computeChecksum8(hi30, payloadLo22);
  const lo30 = ((payloadLo22 << 8) | (checksum8 & 0xff)) >>> 0;

  const raw12 = encode30To6Chars(hi30) + encode30To6Chars(lo30);
  return formatCode12(raw12);
}

export type DecodeSpellSeedResult =
  | { ok: true; spell: SpellSpec; code: string }
  | { ok: false; error: string };

/**
 * Decodes and validates a `WF-XXXX-XXXX-XXXX` jade scroll code into a balanced, UGC-safe `SpellSpec`.
 * Tampered checksums, invalid enum indices, or out-of-budget stats are strictly rejected/clamped.
 */
export function decodeSpellSeed(rawCode: string, realmLevel = 1): DecodeSpellSeedResult {
  const normalized = normalizeRawCode(rawCode);
  if (!normalized) {
    return {
      ok: false,
      error: '玉简真言码格式有误，请输入完整的 12 位仙码（如 WF-XXXX-XXXX-XXXX）',
    };
  }

  const hi30 = decode6CharsTo30(normalized.slice(0, 6));
  const lo30 = decode6CharsTo30(normalized.slice(6, 12));
  if (hi30 === null || lo30 === null) {
    return { ok: false, error: '玉简真言码包含无效符文，请核对后重试' };
  }

  const version = (hi30 >>> 28) & 0x3;
  if (version !== CODEC_VERSION) {
    return { ok: false, error: '该玉简版本与当前天道法则不符，无法参悟' };
  }

  const payloadLo22 = (lo30 >>> 8) & 0x3fffff;
  const checksum8 = lo30 & 0xff;
  if (computeChecksum8(hi30, payloadLo22) !== checksum8) {
    return { ok: false, error: '玉简校验符文损毁，疑似传抄有误，请重新核对' };
  }

  const primaryIdx = (hi30 >>> 25) & 0x7;
  const secondaryIdx = (hi30 >>> 22) & 0x7;
  const carrierIdx = (hi30 >>> 18) & 0xf;
  const trajIdx = (hi30 >>> 15) & 0x7;
  const modMask = (hi30 >>> 9) & 0x3f;
  const trigMask = (hi30 >>> 4) & 0x1f;
  const rankIdx = (hi30 >>> 1) & 0x7;
  const nameSeed16 = (((hi30 & 0x1) << 15) | ((payloadLo22 >>> 7) & 0x7fff)) >>> 0;

  if (
    primaryIdx >= ELEMENTS_TABLE.length ||
    secondaryIdx >= ELEMENTS_TABLE.length ||
    carrierIdx >= CARRIERS_TABLE.length ||
    trajIdx >= TRAJECTORIES_TABLE.length ||
    rankIdx >= RANKS_TABLE.length
  ) {
    return { ok: false, error: '玉简内灵脉参数越界，天道已自动拦截' };
  }

  const primary = ELEMENTS_TABLE[primaryIdx];
  const secondary = ELEMENTS_TABLE[secondaryIdx];
  const carrier = CARRIERS_TABLE[carrierIdx];
  const trajectory = TRAJECTORIES_TABLE[trajIdx];
  const rank = RANKS_TABLE[rankIdx];

  const modifiers: SpellModifier[] = [];
  for (let i = 0; i < MODIFIERS_TABLE.length; i++) {
    if ((modMask & (1 << i)) !== 0) {
      modifiers.push(MODIFIERS_TABLE[i]);
      if (modifiers.length >= 2) break;
    }
  }
  if (modifiers.length === 0) {
    modifiers.push('pierce', 'shatter');
  }

  const triggers: SpellTrigger[] = [];
  for (let i = 0; i < TRIGGERS_TABLE.length; i++) {
    if ((trigMask & (1 << i)) !== 0) {
      triggers.push(TRIGGERS_TABLE[i]);
      if (triggers.length >= 3) break;
    }
  }
  if (triggers.length === 0) {
    triggers.push('on_kill_explode', 'on_hit_split');
  }

  const safeRealm = Math.max(1, Math.min(30, Math.floor(realmLevel || 1)));
  const rankMult =
    rank === '创世大道'
      ? 1.46
      : rank === '鸿蒙仙法'
        ? 1.35
        : rank === '天阶神通'
          ? 1.24
          : rank === '地阶极品'
            ? 1.12
            : 1.0;
  const realmBudget = (1 + (safeRealm - 1) * 0.24) * rankMult;

  const isRapid = modifiers.includes('rapid');
  const isGiant = modifiers.includes('giant');
  const isSplit = modifiers.includes('split');

  const baseCooldown =
    (carrier === 'deploy_turret'
      ? 5.2
      : carrier === 'sword_domain'
        ? 5.4
        : carrier === 'black_hole'
          ? 3.8
          : carrier === 'meteor_slam'
            ? 3.0
            : 2.4) * (isRapid ? 0.78 : 1);

  const baseDamage = Math.round(
    (carrier === 'meteor_slam' ? 98 : carrier === 'ice_dragon' ? 68 : 56) *
      realmBudget *
      (isGiant ? 1.2 : 1)
  );
  const baseRadius =
    (carrier === 'sword_domain' ? 6.6 : carrier === 'black_hole' ? 6.2 : 5.0) *
    (isGiant ? 1.2 : 1);
  const baseCount =
    carrier === 'sword_rain'
      ? isSplit
        ? 14
        : 10
      : carrier === 'chain_nova'
        ? isSplit
          ? 18
          : 12
        : carrier === 'meteor_slam'
          ? isSplit
            ? 5
            : 3
          : isSplit
            ? 7
            : 5;

  const prefixes = NAME_PREFIXES[primary];
  const suffixes = NAME_SUFFIXES[carrier];
  const spellName = `${prefixes[nameSeed16 % prefixes.length]}${suffixes[(nameSeed16 >>> 4) % suffixes.length]}`;
  const pMeta = ELEMENT_META[primary];
  const sMeta = ELEMENT_META[secondary];
  const trigDesc = triggers.map((t) => `${TRIGGER_LABELS[t].icon}${TRIGGER_LABELS[t].name}`).join(' + ');
  const formattedCode = formatCode12(normalized);

  const rawSpec: SpellSpec = {
    id: `jade_${normalized.toLowerCase()}`,
    name: spellName,
    icon: pMeta.icon,
    primary,
    secondary,
    carrier,
    trajectory,
    triggers,
    modifiers,
    baseDamage,
    baseCooldown: Number(baseCooldown.toFixed(2)),
    baseRadius: Number(baseRadius.toFixed(1)),
    baseCount,
    pierce: modifiers.includes('pierce') ? 4 : 2,
    rank,
    stars: rank === '创世大道' || rank === '鸿蒙仙法' || rank === '天阶神通' ? 5 : rank === '地阶极品' ? 4 : 3,
    verdict: `玉简参悟传承：${pMeta.label}${sMeta.label}双脉共鸣，兼修${trigDesc}。`,
    mantra: `玉简真言 ${formattedCode}`,
    logicSummary: {
      stage1: `${pMeta.icon}${pMeta.label}/${sMeta.icon}${sMeta.label} · ${CARRIER_CN_NAMES[carrier]}`,
      stage2: `轨迹：${TRAJECTORY_LABELS[trajectory]} · 冷却 ${baseCooldown.toFixed(1)}秒`,
      stage3: `因果触发：${trigDesc}`,
    },
    radar: {
      power: Math.min(98, Math.round(58 + rankMult * 22 + (isGiant ? 8 : 0))),
      range: Math.min(98, Math.round(52 + baseRadius * 5.2)),
      speed: Math.min(98, Math.round(92 - baseCooldown * 7.5 + (isRapid ? 10 : 0))),
      control: Math.min(98, Math.round(55 + triggers.length * 12)),
      crit: Math.min(98, Math.round(58 + (modifiers.includes('shatter') ? 16 : 6) + triggers.length * 5)),
    },
  };

  const balanced = enforceRealmBudget(rawSpec, safeRealm);
  const safeSpell = sanitizeSpellOutput(balanced);

  return {
    ok: true,
    spell: safeSpell,
    code: formattedCode,
  };
}

/**
 * Generates shareable jade scroll code + query string for WeChat/Douyin share cards & web links.
 */
export function buildShareUrl(
  spell: SpellSpec,
  inviterTag?: string
): { code: string; query: string } {
  const code = encodeSpellSeed(spell);
  const safeInviter = inviterTag
    ? inviterTag.trim().replace(/[^a-zA-Z0-9_\u4e00-\u9fa5]/g, '').slice(0, 16)
    : '';
  const params: string[] = [`spell=${encodeURIComponent(code)}`];
  if (safeInviter) {
    params.push(`inviter=${encodeURIComponent(safeInviter)}`);
  }
  return {
    code,
    query: params.join('&'),
  };
}

/**
 * Parses WeChat `onShow` / launch query or browser URL query for a shared spell jade scroll (`?spell=WF-...`).
 */
export function parseLaunchSpellShare(
  query: Record<string, string | undefined>
): { code: string; inviter?: string } | null {
  if (!query || typeof query !== 'object') return null;
  const rawSpell = query.spell ?? query.spellCode ?? query.s;
  if (!rawSpell) return null;
  const normalized = normalizeRawCode(rawSpell);
  if (!normalized) return null;
  const inviterRaw = query.inviter ?? query.inviterOpenId ?? query.from;
  const inviter = inviterRaw
    ? String(inviterRaw)
        .trim()
        .replace(/[^a-zA-Z0-9_\u4e00-\u9fa5-]/g, '')
        .slice(0, 16)
    : undefined;
  return {
    code: formatCode12(normalized),
    ...(inviter ? { inviter } : {}),
  };
}
