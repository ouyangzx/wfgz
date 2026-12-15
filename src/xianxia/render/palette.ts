import type { ElementType } from '../core/types';

/**
 * Dunhuang Mineral 3-Stop Value Ramp (敦煌矿物三段色板 · vfx-art-director Iron Law #1 & #2):
 *  - darkHex    (75-80% area, NormalBlending): Pine-soot black / crow-cyan / charred obsidian underlay
 *  - mineralHex (15-20% area): Authentic mineral pigment (Cinnabar, Azurite, Malachite, Orpiment, Patina, Violet)
 *  - hotHex     (<= 5% area, > 0.85 selective Bloom): Razor-thin white-gold / frost-white / incandescent edge core
 */
export interface DunhuangTriad {
  readonly darkHex: number;
  readonly mineralHex: number;
  readonly hotHex: number;
  readonly accentHex: number;
}

export const DUNHUANG_ELEMENT_PALETTE: Record<ElementType, DunhuangTriad> = {
  metal: {
    darkHex: 0x0e1015, // 松烟玄铁
    mineralHex: 0xe6a23c, // 泥金 / 雄黄
    hotHex: 0xfff7dc, // 剑脊炽白
    accentHex: 0xfde68a,
  },
  wood: {
    darkHex: 0x06130f, // 幽潭鸦黑
    mineralHex: 0x168a70, // 矿物石绿 / 铜锈
    hotHex: 0xa7f3d0, // 磷火青白
    accentHex: 0x34d399,
  },
  water: {
    darkHex: 0x071520, // 深海鸦青
    mineralHex: 0x146c94, // 敦煌石青
    hotHex: 0xe0f4ff, // 月白霜晶
    accentHex: 0x67e8f9,
  },
  fire: {
    darkHex: 0x140907, // 焦炭墨灰
    mineralHex: 0xd9381e, // 辰砂朱红
    hotHex: 0xfef08a, // 丹炉金白
    accentHex: 0xf59e0b,
  },
  earth: {
    darkHex: 0x120f0b, // 玄武炭黑
    mineralHex: 0x9c6628, // 赭石古铜
    hotHex: 0xffd670, // 镇印金裂
    accentHex: 0xd99b43,
  },
  thunder: {
    darkHex: 0x0b0716, // 劫云乌墨
    mineralHex: 0x6d28d9, // 紫檀天雷
    hotHex: 0xf3e8ff, // 裂空电白
    accentHex: 0xc084fc,
  },
  void: {
    darkHex: 0x04040a, // 归墟纯黑
    mineralHex: 0x4338ca, // 螺青星靛
    hotHex: 0xeef2ff, // 星轨月白
    accentHex: 0xa78bfa,
  },
};

export type DaoistNamedVfxPaletteId =
  | 'ice_thunder'
  | 'zixiao_thunder'
  | 'dutian_thunder'
  | 'honglian_furnace'
  | 'sword_fire'
  | 'bronze_seal'
  | 'armillary_void'
  | 'jiuyou_fire';

export const DAOIST_NAMED_PALETTES: Record<DaoistNamedVfxPaletteId, DunhuangTriad> = {
  // 极寒紫霄 · 冰雷合道: 深海墨青底 → 冰晶石青/紫霄主调 → 冰白裂空电芒
  ice_thunder: {
    darkHex: 0x061322,
    mineralHex: 0x1c7ea8,
    hotHex: 0xebfaff,
    accentHex: 0x9b5de5,
  },
  // 紫霄神雷 · 九霄天雷柱: 劫云乌墨 → 紫檀天雷 → 紫金裂空纯白
  zixiao_thunder: {
    darkHex: 0x0b0618,
    mineralHex: 0x7c3aed,
    hotHex: 0xf6efff,
    accentHex: 0xf3c65f,
  },
  // 都天混沌雷: 纯墨混沌 → 暗煞绛紫 → 裂空银白
  dutian_thunder: {
    darkHex: 0x05040a,
    mineralHex: 0x6b21a8,
    hotHex: 0xffffff,
    accentHex: 0x14b88a,
  },
  // 红莲古炉 · 业火阵: 焦炭玄黑 → 血莲辰砂 → 熔金莲芯
  honglian_furnace: {
    darkHex: 0x160706,
    mineralHex: 0xd4341c,
    hotHex: 0xfff1a8,
    accentHex: 0xf59e0b,
  },
  // 焚天诛仙剑阵: 焦墨玄铁 → 炽焰朱砂 → 白金剑锋
  sword_fire: {
    darkHex: 0x130a07,
    mineralHex: 0xe04819,
    hotHex: 0xfff6cf,
    accentHex: 0xf5b942,
  },
  // 不周番天印: 玄武青铜暗底 → 赭石古铜鎏金 → 镇印炽金裂纹
  bronze_seal: {
    darkHex: 0x13110d,
    mineralHex: 0x9b6b2f,
    hotHex: 0xffe48f,
    accentHex: 0xd94e1f,
  },
  // 周天浑天星仪: 归墟纯黑 → 青铜古绿+螺青星靛 → 月白星轨
  armillary_void: {
    darkHex: 0x050610,
    mineralHex: 0x3b4cca,
    hotHex: 0xf1f5ff,
    accentHex: 0xd4a44a,
  },
  // 九幽冥火: 墨青深渊 → 幽碧石绿 → 磷白冷芒
  jiuyou_fire: {
    darkHex: 0x051314,
    mineralHex: 0x14b88a,
    hotHex: 0xd1fae5,
    accentHex: 0x7c3aed,
  },
};

/**
 * Enforces the 75/20/5 dual-element harmony lock (Anti-Neon Guard):
 * Primary element owns the 75-80% dark underlay & 15-20% mineral body;
 * Secondary element only drives the <=5% incandescent core & accents.
 */
export function resolveDualElementTriad(
  primary: ElementType,
  secondary?: ElementType
): DunhuangTriad {
  const p = DUNHUANG_ELEMENT_PALETTE[primary];
  if (!secondary || secondary === primary) return p;
  const s = DUNHUANG_ELEMENT_PALETTE[secondary];
  return {
    darkHex: p.darkHex,
    mineralHex: p.mineralHex,
    hotHex: s.hotHex,
    accentHex: s.mineralHex,
  };
}

/**
 * 4-Stage Commercial VFX Timing Cadence (vfx-art-director Iron Law #5):
 *   1. Anticipation (0 .. antEnd): Ground seal lock & inward pull
 *   2. Punch        (antEnd .. punchEnd): Fast elastic overshoot + 2-frame starburst peak
 *   3. Hold         (punchEnd .. holdEnd): Organic breathing cadence (no flat linear motion)
 *   4. Decay        (holdEnd .. 1.0): Clean noise erosion uDissolve 0 -> 1
 */
export interface VfxCadenceSample {
  /** Normalized progress 0..1 */
  progress: number;
  /** 0..1 anticipation charge */
  anticipation: number;
  /** Scale multiplier with snappy overshoot punch */
  scale: number;
  /** 0..1 peak starburst flash (strictly <= 0.14s razor flash) */
  starburst: number;
  /** 0..1 erosion dissolve value (0 = intact, 1 = fully dissolved) */
  dissolve: number;
  /** Master alpha envelope */
  opacity: number;
  /** Subtle organic breathing wave (-1..1) */
  breath: number;
}

const _cadenceScratch: VfxCadenceSample = {
  progress: 0,
  anticipation: 0,
  scale: 1,
  starburst: 0,
  dissolve: 0,
  opacity: 1,
  breath: 0,
};

export function evalVfxCadence(
  life: number,
  maxLife: number,
  anticipationSec = 0.16,
  punchSec = 0.14,
  dissolveRatio = 0.24,
  out: VfxCadenceSample = _cadenceScratch
): VfxCadenceSample {
  const safeMax = Math.max(0.25, maxLife);
  const progress = Math.max(0, Math.min(1, life / safeMax));
  const antEnd = Math.min(0.28, anticipationSec / safeMax);
  const punchEnd = Math.min(0.45, (anticipationSec + punchSec) / safeMax);
  const holdEnd = Math.max(punchEnd + 0.05, 1 - dissolveRatio);

  let anticipation = 0;
  let scale = 1;
  let starburst = 0;
  let dissolve = 0;
  let opacity = 1;

  if (progress < antEnd) {
    const t = antEnd > 0 ? progress / antEnd : 1;
    anticipation = t;
    // Slight inward tension before snap expansion
    scale = 0.28 + 0.34 * (t * t);
    opacity = Math.min(1, t * 1.45);
  } else if (progress < punchEnd) {
    const t = (progress - antEnd) / Math.max(0.001, punchEnd - antEnd);
    anticipation = 1;
    // Elastic snap overshoot: 0.62 -> 1.16 -> 1.0
    const easeOut = 1 - Math.pow(1 - t, 3);
    const overshoot = Math.sin(t * Math.PI) * 0.18;
    scale = 0.62 + 0.38 * easeOut + overshoot;
    // Razor-sharp 2-frame starburst spike decaying exponentially
    starburst = Math.pow(1 - t, 2.2);
    opacity = 1;
  } else if (progress < holdEnd) {
    const t = (progress - punchEnd) / Math.max(0.001, holdEnd - punchEnd);
    anticipation = 1;
    scale = 1.0 + Math.sin(t * Math.PI * 3.0) * 0.032;
    starburst = 0;
    opacity = 1;
  } else {
    const t = (progress - holdEnd) / Math.max(0.001, 1 - holdEnd);
    anticipation = 1;
    dissolve = t * t;
    scale = 1.0 - t * 0.06;
    opacity = Math.max(0, 1 - Math.pow(t, 1.35));
  }

  out.progress = progress;
  out.anticipation = anticipation;
  out.scale = scale;
  out.starburst = starburst;
  out.dissolve = dissolve;
  out.opacity = opacity;
  out.breath = Math.sin(life * 5.2);
  return out;
}
