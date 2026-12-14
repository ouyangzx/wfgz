import type { GeneratingCycleId } from './elementalField';

export type DantianCircuitId =
  | 'sword_fire_cycle'
  | 'ice_thunder_cycle'
  | 'five_elements_sheng'
  | 'void_earth_collapse';

export type DantianEventKind =
  | 'field_reaction'
  | 'generating_cycle'
  | 'sword_fire'
  | 'ice_thunder'
  | 'void_earth';

export interface DantianCircuitSpec {
  id: DantianCircuitId;
  name: string;
  shortName: string;
  icon: string;
  accentHex: number;
  accentCss: string;
  chainLabel: string;
  passiveSummary: string;
  surgeSummary: string;
}

export interface GeneratingCycleCodexEntry {
  id: GeneratingCycleId;
  name: string;
  icon: string;
  elementsLabel: string;
  clue: string;
  effectDesc: string;
  colorCss: string;
}

export interface DantianCircuitSnapshot {
  activeId: DantianCircuitId;
  spec: DantianCircuitSpec;
  charge: number;
  cyclesCompleted: number;
  surgeReadyFlash: number;
}

const STORAGE_KEY = 'wanfa_dantian_circuit';

export const DANTIAN_CIRCUITS: readonly DantianCircuitSpec[] = [
  {
    id: 'sword_fire_cycle',
    name: '焚天剑火周天',
    shortName: '剑火周天',
    icon: '⚔️🔥',
    accentHex: 0xf97316,
    accentCss: '#fb923c',
    chainLabel: '飞剑破空 → 烈火焚域 → 剑心归元',
    passiveSummary: '剑火反应与附魔增伤 +28%，每次火域共鸣反哺大招灵气',
    surgeSummary: '周天圆满：爆发焚天剑波，全仙法调息缩减并回充 14% 剑心',
  },
  {
    id: 'ice_thunder_cycle',
    name: '冰雷极导周天',
    shortName: '冰雷周天',
    icon: '❄️⚡',
    accentHex: 0x38bdf8,
    accentCss: '#38bdf8',
    chainLabel: '寒冰铺域 → 紫霄导电 → 超导碎甲',
    passiveSummary: '冰雷反应与导电增伤 +25%，延长目标碎甲易伤时长',
    surgeSummary: '周天圆满：全场寒雷震荡，瞬间刷新灵塔并回充 14% 剑心',
  },
  {
    id: 'five_elements_sheng',
    name: '五行相生大周天',
    shortName: '相生周天',
    icon: '☯️🌿',
    accentHex: 0x34d399,
    accentCss: '#34d399',
    chainLabel: '木火土金水循环相生 → 灵脉生息',
    passiveSummary: '触发任意五行相生即全槽调息缩减 12%，并加速周天充能',
    surgeSummary: '周天圆满：引动翠金生息灵潮，恢复护山大阵 4% 气血并充能',
  },
  {
    id: 'void_earth_collapse',
    name: '归墟镇岳周天',
    shortName: '归墟周天',
    icon: '🌌🪨',
    accentHex: 0xa855f7,
    accentCss: '#c084fc',
    chainLabel: '虚空聚怪 → 番天镇岳 → 多跳因果放大',
    passiveSummary: '多跳因果能量保留由 68% 跃升至 84%，重力场域压制更久',
    surgeSummary: '周天圆满：向心坍缩牵引周遭妖魔并触发星渊破甲震爆',
  },
] as const;

export const GENERATING_CYCLE_CODEX: readonly GeneratingCycleCodexEntry[] = [
  {
    id: 'wood_feeds_fire',
    name: '木生火 · 焚灵助燃',
    icon: '🌱🔥',
    elementsLabel: '青木毒瘴 → 离火',
    clue: '以离火焚烧青木灵瘴所覆之地，草木化薪、火势倍炽。',
    effectDesc: '延长火域持续并令附近灼烧妖魔额外承受 22% 焚灵真伤。',
    colorCss: '#f97316',
  },
  {
    id: 'fire_forges_earth',
    name: '火生土 · 熔岩凝石',
    icon: '🔥🪨',
    elementsLabel: '离火焦土 → 厚土',
    clue: '烈火炙烤之地再镇以厚土陨石或番天印，炽岩凝结成枷。',
    effectDesc: '范围内妖魔减速 40% 并陷入易伤 20%，持续三息。',
    colorCss: '#f59e0b',
  },
  {
    id: 'earth_tempers_metal',
    name: '土生金 · 砥砺剑锋',
    icon: '🪨⚔️',
    elementsLabel: '厚土裂岩 → 庚金飞剑',
    clue: '借厚土裂岩淬炼庚金剑意，金石相激则锋芒洞穿妖甲。',
    effectDesc: '触发暴击剑气并额外削减大妖护盾，剑意阵纹留地。',
    colorCss: '#fde047',
  },
  {
    id: 'metal_condenses_water',
    name: '金生水 · 寒泉剑涌',
    icon: '⚔️❄️',
    elementsLabel: '庚金剑域 → 玄冰弱水',
    clue: '金铁剑意所凝之处遇玄冰寒潮，寒泉涌动、灵气回流。',
    effectDesc: '立回 6% 太极剑心灵气并缩减当前全部仙法 10% 调息。',
    colorCss: '#38bdf8',
  },
  {
    id: 'water_nourishes_wood',
    name: '水生木 · 灵泉催生',
    icon: '❄️🌿',
    elementsLabel: '玄冰寒渊 → 青木毒藤',
    clue: '玄冰水脉润泽青木灵气，寒泉之上瞬生碧翠灵丹。',
    effectDesc: '直接于阵地凝结一枚额外「青木灵丹」，供雷火引爆。',
    colorCss: '#34d399',
  },
] as const;

export function getDantianCircuitSpec(id: DantianCircuitId): DantianCircuitSpec {
  for (let i = 0; i < DANTIAN_CIRCUITS.length; i++) {
    if (DANTIAN_CIRCUITS[i].id === id) return DANTIAN_CIRCUITS[i];
  }
  return DANTIAN_CIRCUITS[0];
}

export function loadSelectedDantianCircuit(): DantianCircuitId {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (
      raw === 'sword_fire_cycle' ||
      raw === 'ice_thunder_cycle' ||
      raw === 'five_elements_sheng' ||
      raw === 'void_earth_collapse'
    ) {
      return raw;
    }
  } catch {
    // ignore storage errors in restricted sandboxes
  }
  return 'sword_fire_cycle';
}

export function saveSelectedDantianCircuit(id: DantianCircuitId): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, id);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Zero-GC runtime for「丹田周天 · 轻量因果回路」(DOC-04 §2.4).
 */
export class DantianCircuitRuntime {
  private activeId: DantianCircuitId;
  private charge = 0;
  private cyclesCompleted = 0;
  private surgeReadyFlash = 0;
  private surgeIcd = 0;
  private readonly snapshotOut: DantianCircuitSnapshot;

  constructor(initialId?: DantianCircuitId) {
    this.activeId = initialId ?? loadSelectedDantianCircuit();
    this.snapshotOut = {
      activeId: this.activeId,
      spec: getDantianCircuitSpec(this.activeId),
      charge: 0,
      cyclesCompleted: 0,
      surgeReadyFlash: 0,
    };
  }

  public setCircuit(id: DantianCircuitId): void {
    this.activeId = id;
    saveSelectedDantianCircuit(id);
    this.snapshotOut.activeId = id;
    this.snapshotOut.spec = getDantianCircuitSpec(id);
  }

  public getActiveId(): DantianCircuitId {
    return this.activeId;
  }

  public resetRun(): void {
    this.charge = 0;
    this.cyclesCompleted = 0;
    this.surgeReadyFlash = 0;
    this.surgeIcd = 0;
  }

  public update(dt: number): void {
    if (this.surgeReadyFlash > 0) {
      this.surgeReadyFlash = Math.max(0, this.surgeReadyFlash - dt * 1.4);
    }
    if (this.surgeIcd > 0) {
      this.surgeIcd = Math.max(0, this.surgeIcd - dt);
    }
  }

  /**
   * Feeds a combat causal trigger into the active Dantian circuit.
   * Returns `true` when charge reaches 100% and triggers a Grand Circulation Surge!
   */
  public recordEvent(kind: DantianEventKind, weight = 1): boolean {
    let gain = 7 * weight;
    if (kind === 'generating_cycle') {
      gain = this.activeId === 'five_elements_sheng' ? 28 * weight : 16 * weight;
    } else if (kind === 'sword_fire') {
      gain = this.activeId === 'sword_fire_cycle' ? 22 * weight : 10 * weight;
    } else if (kind === 'ice_thunder') {
      gain = this.activeId === 'ice_thunder_cycle' ? 22 * weight : 10 * weight;
    } else if (kind === 'void_earth') {
      gain = this.activeId === 'void_earth_collapse' ? 24 * weight : 12 * weight;
    } else {
      gain = this.activeId === 'five_elements_sheng' ? 12 * weight : 9 * weight;
    }

    this.charge = Math.min(100, this.charge + gain);
    if (this.charge >= 100 && this.surgeIcd <= 0) {
      this.charge = 0;
      this.cyclesCompleted += 1;
      this.surgeReadyFlash = 1.0;
      this.surgeIcd = 4.2;
      return true;
    }
    return false;
  }

  public getMultiHopDecayFactor(): number {
    return this.activeId === 'void_earth_collapse' ? 0.84 : 0.68;
  }

  public getSwordFireBonusMult(): number {
    return this.activeId === 'sword_fire_cycle' ? 1.28 : 1.0;
  }

  public getIceThunderBonusMult(): number {
    return this.activeId === 'ice_thunder_cycle' ? 1.25 : 1.0;
  }

  public getGeneratingCooldownTrim(): number {
    return this.activeId === 'five_elements_sheng' ? 0.12 : 0;
  }

  public getSnapshot(): DantianCircuitSnapshot {
    const out = this.snapshotOut;
    out.activeId = this.activeId;
    out.spec = getDantianCircuitSpec(this.activeId);
    out.charge = this.charge;
    out.cyclesCompleted = this.cyclesCompleted;
    out.surgeReadyFlash = this.surgeReadyFlash;
    return out;
  }
}
