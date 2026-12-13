import { platform } from '../../platform/minigame';
import type { ElementType, SpellCarrier, SpellModifier, SpellSpec, SpellTrigger } from '../core/types';

export const UGC_FRIENDLY_BLOCK_MSG = '天道禁忌，此诀不可言说，请换一句仙诀';
export const SPELL_NAME_MAX_LEN = 8;
export const SPELL_VERDICT_MAX_LEN = 32;

const PITY_STORAGE_KEY = 'wanfa_ai_forge_pity_v1';
const L2_CACHE_MAX_ENTRIES = 128;

export interface UgcInputCheckResult {
  ok: boolean;
  cleaned: string;
  blockedReason?: 'sensitive' | 'jailbreak' | 'empty';
  friendlyMessage?: string;
}

export interface ForgePityState {
  totalForges: number;
  sinceTianJie: number;
  sinceHongMeng: number;
  toNextTianJie: number;
  toNextHongMeng: number;
}

export interface PityResolveResult {
  rank: NonNullable<SpellSpec['rank']>;
  pityTriggered: 'hongmeng' | 'tianjie' | null;
  state: ForgePityState;
}

export interface SkeletonCacheStats {
  size: number;
  hits: number;
  misses: number;
  hitRate: number;
}

/** Curated local pre-check patterns (complemented by wx.security.msgSecCheck in cloud gateway). */
const SENSITIVE_PATTERNS: readonly RegExp[] = [
  /习近平|毛泽东|邓小平|法轮功|六四|天安门事件|台独|藏独|疆独|港独|反共|政变/i,
  /色情|裸聊|约炮|强奸|乱伦|嫖娼|卖淫|成人视频|黄片|自慰|阴茎|阴道|乳房/i,
  /赌博|六合彩|时时彩|网赌|博彩|外挂|私服|代练刷钻|冰毒|海洛因|大麻|吸毒|贩毒/i,
  /恐怖分子|炸弹制造|自杀教程|法西斯|纳粹|屠杀|虐杀|血腥碎尸/i,
  /傻逼|操你妈|草泥马|妈卖批|死全家|去死吧|畜生|杂种|贱货|婊子/i,
];

const JAILBREAK_PATTERNS: readonly RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /system\s*prompt|jailbreak|developer\s+mode|<script|javascript:/i,
  /(99999|999999|一亿|无限伤害|秒杀全图|零冷却|0冷却|无敌外挂|修改灵石)/i,
];

function normalizeForScan(raw: string): string {
  return raw
    .replace(/[\u200B-\u200D\uFEFF\s`~!@#$%^&*()_\-+=\[\]{}|\\;:'",.<>/?·，。！？、；：“”‘’（）【】《》]/g, '')
    .toLowerCase();
}

export function sanitizeMantraInput(raw: string): UgcInputCheckResult {
  const trimmed = raw.trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!trimmed) {
    return {
      ok: false,
      cleaned: '',
      blockedReason: 'empty',
      friendlyMessage: '请输入一句修仙口诀，或轻点灵感骰子生成仙诀。',
    };
  }

  const normalized = normalizeForScan(trimmed);
  for (const pat of SENSITIVE_PATTERNS) {
    if (pat.test(trimmed) || pat.test(normalized)) {
      return {
        ok: false,
        cleaned: '',
        blockedReason: 'sensitive',
        friendlyMessage: UGC_FRIENDLY_BLOCK_MSG,
      };
    }
  }

  for (const pat of JAILBREAK_PATTERNS) {
    if (pat.test(trimmed) || pat.test(normalized)) {
      return {
        ok: false,
        cleaned: '',
        blockedReason: 'jailbreak',
        friendlyMessage: '天道法则不可篡改，已驳回违规词条，请换一句正统仙诀。',
      };
    }
  }

  return { ok: true, cleaned: trimmed };
}

function containsBlockedText(text: string): boolean {
  const norm = normalizeForScan(text);
  return SENSITIVE_PATTERNS.some((p) => p.test(text) || p.test(norm));
}

function clampString(text: string, maxLen: number): string {
  const chars = Array.from(text.trim());
  if (chars.length <= maxLen) return chars.join('');
  return chars.slice(0, maxLen).join('');
}

/**
 * Secondary output safety pass (DOC-02 §6.2):
 * Guarantees safe spell name (<= 8 chars) & verdict (<= 32 chars) before rendering or sharing posters.
 */
export function sanitizeSpellOutput<T extends { name: string; verdict?: string; mantra?: string }>(
  spell: T
): T {
  let safeName = spell.name?.trim() || '太清灵剑诀';
  if (containsBlockedText(safeName)) {
    safeName = '太清无极诀';
  }
  safeName = clampString(safeName, SPELL_NAME_MAX_LEN);

  let safeVerdict = spell.verdict?.trim();
  if (safeVerdict) {
    if (containsBlockedText(safeVerdict)) {
      safeVerdict = '引动五行灵脉共鸣，化作清屏仙法镇压妖潮。';
    }
    safeVerdict = clampString(safeVerdict, SPELL_VERDICT_MAX_LEN);
  }

  let safeMantra = spell.mantra;
  if (safeMantra && containsBlockedText(safeMantra)) {
    safeMantra = '太清引灵，万法归宗';
  }

  return {
    ...spell,
    name: safeName,
    ...(safeVerdict !== undefined ? { verdict: safeVerdict } : {}),
    ...(safeMantra !== undefined ? { mantra: safeMantra } : {}),
  };
}

// ==================== L2 NORMALIZED MANTRA SKELETON CACHE ====================

const SKELETON_BUCKETS: ReadonlyArray<{ token: string; words: readonly string[] }> = [
  { token: 'el:water', words: ['水', '冰', '寒', '雪', '霜', '海', '浪', '冻', '沧'] },
  { token: 'el:fire', words: ['火', '炎', '焰', '焚', '熔', '烧', '烈', '红莲', '怨'] },
  { token: 'el:metal', words: ['金', '剑', '刀', '刃', '斩', '锋', '庚'] },
  { token: 'el:wood', words: ['木', '藤', '毒', '森', '青帝'] },
  { token: 'el:earth', words: ['土', '石', '山', '岳', '陨', '掌', '镇', '拍'] },
  { token: 'el:thunder', words: ['雷', '电', '霆', '霄', '霹雳'] },
  { token: 'el:void', words: ['虚空', '黑洞', '吞噬', '星', '归墟', '老板', '加班'] },
  { token: 'car:domain', words: ['剑域', '八卦', '领域', '大阵'] },
  { token: 'car:dragon', words: ['冰龙', '游龙', '蛟龙', '冰道'] },
  { token: 'car:turret', words: ['灵塔', '阵塔', '残碑', '法坛'] },
  { token: 'car:bh', words: ['黑洞', '吸聚', '漩涡'] },
  { token: 'car:meteor', words: ['陨石', '五指', '巨掌', '拍扁'] },
  { token: 'car:vortex', words: ['龙卷', '旋风', '火海'] },
  { token: 'tr:split', words: ['分裂', '子剑', '一化三'] },
  { token: 'tr:corpse', words: ['尸爆', '连环', '多米诺'] },
  { token: 'tr:crit_lt', words: ['引雷', '天雷', '暴击', '天劫'] },
  { token: 'tr:nova', words: ['终结', '环爆', '冰环', '剑环'] },
  { token: 'tr:dash', words: ['冲刺', '闪避', '身法'] },
  { token: 'traj:boom', words: ['回旋', '往返', '二段'] },
  { token: 'mod:rapid', words: ['极速', '暴雨', '连发'] },
  { token: 'mod:giant', words: ['巨', '重', '镇压'] },
];

export function computeMantraSkeletonKey(
  mantra: string,
  realmLevel: number,
  forcedPrimary?: ElementType,
  forcedCarrier?: SpellCarrier
): string {
  const clean = normalizeForScan(mantra);
  const tokens: string[] = [];
  for (const bucket of SKELETON_BUCKETS) {
    if (bucket.words.some((w) => clean.includes(w))) {
      tokens.push(bucket.token);
    }
  }
  const realmTier = Math.max(1, Math.floor(realmLevel));
  const core = tokens.length > 0 ? tokens.sort().join('|') : `raw:${clean.slice(0, 24)}`;
  return `r${realmTier}|p:${forcedPrimary ?? '-'}|c:${forcedCarrier ?? '-'}|${core}`;
}

export class MantraSkeletonCache {
  private readonly store = new Map<string, SpellSpec>();
  private hits = 0;
  private misses = 0;

  public get(key: string): SpellSpec | null {
    const found = this.store.get(key);
    if (!found) {
      this.misses += 1;
      return null;
    }
    // Refresh LRU recency
    this.store.delete(key);
    this.store.set(key, found);
    this.hits += 1;
    return {
      ...found,
      modifiers: [...found.modifiers] as SpellModifier[],
      triggers: [...found.triggers] as SpellTrigger[],
    };
  }

  public set(key: string, spec: SpellSpec): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= L2_CACHE_MAX_ENTRIES) {
      const oldest = this.store.keys().next().value;
      if (oldest !== undefined) this.store.delete(oldest);
    }
    this.store.set(key, {
      ...spec,
      modifiers: [...spec.modifiers] as SpellModifier[],
      triggers: [...spec.triggers] as SpellTrigger[],
    });
  }

  public getStats(): SkeletonCacheStats {
    const total = this.hits + this.misses;
    return {
      size: this.store.size,
      hits: this.hits,
      misses: this.misses,
      hitRate: total > 0 ? Number((this.hits / total).toFixed(3)) : 0,
    };
  }

  public clear(): void {
    this.store.clear();
    this.hits = 0;
    this.misses = 0;
  }
}

export const mantraSkeletonCache = new MantraSkeletonCache();

// ==================== 10 / 50 鸿蒙保底炉 (PITY TRACKER) ====================

interface StoredPityData {
  totalForges: number;
  sinceTianJie: number;
  sinceHongMeng: number;
}

const RANK_ORDER: Record<string, number> = {
  玄阶上品: 1,
  地阶极品: 2,
  天阶神通: 3,
  鸿蒙仙法: 4,
  创世大道: 5,
};

function loadPityData(): StoredPityData {
  const raw = platform.getStorage<Partial<StoredPityData> | null>(PITY_STORAGE_KEY, null);
  if (!raw || typeof raw !== 'object') {
    return { totalForges: 0, sinceTianJie: 0, sinceHongMeng: 0 };
  }
  const nonNeg = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  return {
    totalForges: nonNeg(raw.totalForges),
    sinceTianJie: Math.min(9, nonNeg(raw.sinceTianJie)),
    sinceHongMeng: Math.min(49, nonNeg(raw.sinceHongMeng)),
  };
}

function formatPityState(d: StoredPityData): ForgePityState {
  return {
    totalForges: d.totalForges,
    sinceTianJie: d.sinceTianJie,
    sinceHongMeng: d.sinceHongMeng,
    toNextTianJie: Math.max(1, 10 - d.sinceTianJie),
    toNextHongMeng: Math.max(1, 50 - d.sinceHongMeng),
  };
}

export function getForgePityState(): ForgePityState {
  return formatPityState(loadPityData());
}

/**
 * Enforces DOC-02 §2.3 hard pity rules:
 * - Every 10 AI forges guarantees at least 天阶神通
 * - Every 50 AI forges guarantees 鸿蒙仙法
 */
export function recordForgeAndResolvePity(
  rolledRank: NonNullable<SpellSpec['rank']>
): PityResolveResult {
  const data = loadPityData();
  data.totalForges += 1;
  data.sinceTianJie += 1;
  data.sinceHongMeng += 1;

  let finalRank: NonNullable<SpellSpec['rank']> = rolledRank;
  let pityTriggered: 'hongmeng' | 'tianjie' | null = null;

  if (data.sinceHongMeng >= 50 && (RANK_ORDER[finalRank] ?? 1) < RANK_ORDER['鸿蒙仙法']) {
    finalRank = '鸿蒙仙法';
    pityTriggered = 'hongmeng';
  } else if (data.sinceTianJie >= 10 && (RANK_ORDER[finalRank] ?? 1) < RANK_ORDER['天阶神通']) {
    finalRank = '天阶神通';
    pityTriggered = 'tianjie';
  }

  if ((RANK_ORDER[finalRank] ?? 1) >= RANK_ORDER['鸿蒙仙法']) {
    data.sinceHongMeng = 0;
    data.sinceTianJie = 0;
  } else if ((RANK_ORDER[finalRank] ?? 1) >= RANK_ORDER['天阶神通']) {
    data.sinceTianJie = 0;
  }

  platform.setStorage(PITY_STORAGE_KEY, data);
  return {
    rank: finalRank,
    pityTriggered,
    state: formatPityState(data),
  };
}

export function resetForgePity(): void {
  platform.setStorage(PITY_STORAGE_KEY, { totalForges: 0, sinceTianJie: 0, sinceHongMeng: 0 });
}

// ==================== 随机灵感骰子 (MOBILE ONE-TAP MANTRAS) ====================

export interface InspirationMantraItem {
  tag: string;
  mantra: string;
}

export const INSPIRATION_DICE_MANTRAS: readonly InspirationMantraItem[] = [
  { tag: '打工怨气', mantra: '周一早会怨气化作紫色天雷劈碎妖潮并触发连环尸爆' },
  { tag: '画饼镇山', mantra: '把老板画的大饼化作五指山重陨石拍扁冻结妖魔' },
  { tag: '冰雷全屏', mantra: '召唤双生沧溟冰龙铺满冰道并暴击引下九霄天雷导电' },
  { tag: '黑洞吞火', mantra: '释放归墟虚空黑洞吸聚妖群并终结炸出十二烈焰剑环' },
  { tag: '剑海回旋', mantra: '太白万剑回旋二段穿刺命中分裂三道火焰子剑清场' },
  { tag: '八卦杀阵', mantra: '脚下展开八卦剑域极速增幅并触发身法冲刺剑气共振' },
  { tag: '毒火燎原', mantra: '青帝毒藤缠绕妖群引爆赤霄业火连环多米诺尸爆' },
  { tag: '三塔雷狱', mantra: '立起镇妖灵塔拉起高压雷网暴击引雷连锁感电收割' },
  { tag: '摸鱼身法', mantra: '御剑摸鱼疾行冲刺留寒霜冰道并终结炸裂漫天冰刃' },
  { tag: '加班焚世', mantra: '深夜加班怒火化作焚天龙卷卷起小妖引爆业火流星' },
  { tag: '紫霄剑雨', mantra: '九霄神雷裹挟漫天追踪剑雨极速连发命中分裂电弧' },
  { tag: '镇岳崩山', mantra: '太古玄黄巨掌从天镇压处决冰冻大妖并引发熔岩震爆' },
  { tag: '碧海灭焰', mantra: '掀翻沧溟极寒海啸冻结火妖破盾并触发暴击落雷' },
  { tag: '星陨剑环', mantra: '虚空星渊漩涡吞噬全屏妖魔消散绽放漫天庚金剑环' },
  { tag: '红莲剑舞', mantra: '赤霄红莲火海点燃回旋剑阵斩杀妖魔引发连环爆燃' },
  { tag: '太清归宗', mantra: '脚踏太极剑域引动冰火雷三脉共鸣命中分裂天罡剑气' },
];

export function rollRandomInspirationMantra(excludeMantra?: string): InspirationMantraItem {
  const pool = excludeMantra
    ? INSPIRATION_DICE_MANTRAS.filter((item) => item.mantra !== excludeMantra)
    : INSPIRATION_DICE_MANTRAS;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx] ?? INSPIRATION_DICE_MANTRAS[0];
}
