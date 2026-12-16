/**
 * Web-Only Lightweight Bilingual Localization (ZH / EN) for 《万法归宗》 Web & itch.io builds.
 *
 * IMPORTANT: Never import this file from `src/main-minigame.ts` or `src/xianxia/uiCanvas/*`
 * so the WeChat/Douyin 9:16 native zero-DOM build stays 100% pure Chinese (+0 KB overhead).
 */

import type {
  ElementType,
  SkillBranchSpec,
  TowerKind,
  UpgradeArchetype,
  UpgradeSpec,
} from './core/types';

export type UiLang = 'zh' | 'en';

const LANG_STORAGE_KEY = 'wanfa_ui_lang_v1';

function detectInitialLang(): UiLang {
  try {
    if (typeof window !== 'undefined') {
      const qs = new URLSearchParams(window.location.search).get('lang');
      if (qs === 'en' || qs === 'zh') return qs;

      const saved = window.localStorage?.getItem(LANG_STORAGE_KEY);
      if (saved === 'en' || saved === 'zh') return saved;

      const host = (window.location.hostname || '').toLowerCase();
      const isOverseasPortal =
        host.includes('itch.zone') ||
        host.includes('itch.io') ||
        host.includes('hwcdn.net') ||
        host.includes('crazygames') ||
        host.includes('poki');
      const navLang = (navigator.language || 'zh-CN').toLowerCase();
      if (isOverseasPortal && !navLang.startsWith('zh')) {
        return 'en';
      }
    }
  } catch {
    // ignore storage/location errors
  }
  return 'zh';
}

let currentLang: UiLang = detectInitialLang();
const listeners = new Set<(lang: UiLang) => void>();

export function getUiLang(): UiLang {
  return currentLang;
}

export function isEn(): boolean {
  return currentLang === 'en';
}

export function setUiLang(lang: UiLang): void {
  if (currentLang === lang) return;
  currentLang = lang;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage?.setItem(LANG_STORAGE_KEY, lang);
      document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    }
  } catch {
    // ignore
  }
  listeners.forEach((fn) => fn(lang));
}

export function toggleUiLang(): UiLang {
  const next: UiLang = currentLang === 'zh' ? 'en' : 'zh';
  setUiLang(next);
  return next;
}

export function onUiLangChange(fn: (lang: UiLang) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Concise inline bilingual helper: returns `en` when English is active, else `zh`. */
export function bi(zh: string, en: string): string {
  return currentLang === 'en' ? en : zh;
}

const ELEMENT_EN: Record<ElementType, string> = {
  metal: 'Metal',
  wood: 'Wood',
  water: 'Frost',
  fire: 'Fire',
  earth: 'Earth',
  thunder: 'Thunder',
  void: 'Void',
};

const ARCHETYPE_EN: Record<UpgradeArchetype, string> = {
  sword_fire: 'Sword-Fire',
  ice_thunder: 'Frost-Storm',
  causal_chain: 'Causal Chain',
  tower_array: 'Tower Array',
  universal: 'Universal',
};

const TOWER_SHORT_EN: Record<TowerKind, string> = {
  thunder_pagoda: 'Thunder',
  frost_altar: 'Frost',
  sword_monolith: 'Sword',
  prism_mirror: 'Prism',
};

const TOWER_NAME_EN: Record<TowerKind, string> = {
  thunder_pagoda: 'Bagua Thunder Pagoda',
  frost_altar: 'Frost Spirit Altar',
  sword_monolith: 'Immortal Sword Monolith',
  prism_mirror: 'Taiji Prism Mirror',
};

const CORE_SPELL_EN: Record<string, string> = {
  sword: 'Flying Sword',
  ice: 'Ice Dragon',
  lightning: 'Lightning',
  vortex: 'Fire Vortex',
  custom: 'Dao Art',
};

const BOSS_EN: Record<string, { name: string; trait: string }> = {
  flame_lord: { name: 'Blazing Demon Lord', trait: 'Heavy Fire Shield · Frost shreds shield ×300%' },
  ancient_treant: { name: 'Nether Ancient Treant', trait: 'Regen Roots · Fire & Reactions block heal' },
  iron_golem: { name: 'Obsidian Iron Golem', trait: 'Stone Armor · Thunder & Reactions shatter' },
  abyss_dragon: { name: 'Abyssal Flood Dragon', trait: 'Tidal Barrier · Wood & Thunder overwhelm' },
  sword_fiend: { name: 'Sword-Tomb Fiend', trait: 'Relentless Slashes · Double Perfect Parry breaks' },
  xiang_liu: { name: 'Xiangliu · Nine-Head Hydra', trait: 'Venom Pools · Fire purifies & shreds shield' },
  tao_tie: { name: 'Taotie · Devouring Beast', trait: 'Inhale Vortex · Parry during inhale to stun' },
  jiu_wei_hu: { name: 'Nine-Tail Celestial Fox', trait: 'Illusion Strikes · Perfect Parry pierces mirage' },
  zhu_yin: { name: 'Zhuyin · Day-Night Deity', trait: 'Solar/Lunar Shift · Adapt element reactions' },
};

const REALM_TAB_EN: Record<string, string> = {
  qingyun: 'Azure Peak',
  magma: 'Crimson Rift',
  glacier: 'Frost Abyss',
  venom: 'Venom Woods',
  swordtomb: 'Sword Tomb',
  chaos: 'Void Chaos',
};

const DANTIAN_EN: Record<string, string> = {
  sword_fire_cycle: 'Sword-Fire',
  ice_thunder_cycle: 'Frost-Storm',
  five_elements_sheng: 'Five Elements',
  void_earth_collapse: 'Void Collapse',
};

const CULTIVATION_EN: Record<string, string> = {
  炼气期: 'Qi Refining',
  筑基期: 'Foundation',
  金丹期: 'Golden Core',
  元婴期: 'Nascent Soul',
  化神期: 'Soul Forming',
  渡劫期: 'Tribulation',
  大乘期: 'Mahayana',
  太初仙尊: 'Primordial Immortal',
};

const FUSION_EN: Record<string, { name: string; desc: string }> = {
  fusion_sword_fire: {
    name: 'Blazing Sword Array',
    desc: 'Flame Vortex fires 6 burning swords & swords ignite fields',
  },
  fusion_ice_thunder: {
    name: 'Superconduct Thunder Prison',
    desc: 'Ice Dragon trail turns into superconductive zone (+70% vuln)',
  },
  fusion_sword_ice: {
    name: 'Lunar Shatter Sword River',
    desc: 'Shattering frozen foes launches 3 homing ice lances',
  },
  fusion_tower_sword: {
    name: 'Ten-Thousand Monolith Net',
    desc: 'Every Sword cast fires armor-piercing sword volleys from all Towers',
  },
  fusion_myriad_thunder: {
    name: 'Sky-Weaving Thunder Blades',
    desc: 'Seeking swords arc high-voltage purple lightning on each bounce',
  },
};

const UPGRADE_EN: Record<string, { title: string; desc: string; tag?: string; tradeoff?: string; synergy?: string }> = {
  unlock_ice_dragon: {
    title: 'Unlock: Abyssal Ice Dragon',
    desc: 'Summons a winding Frost Dragon that freezes enemies and leaves an icy trail.',
    tag: 'New Spell',
    synergy: 'Combos with Lightning (Superconduct) and Swords (Ice Shatter)',
  },
  unlock_thunder_chain: {
    title: 'Unlock: Nine-Heavens Lightning',
    desc: 'Calls down chaining purple lightning bolts that leap across dense hordes.',
    tag: 'New Spell',
    synergy: 'Shreds Frost fields via Superconduct & triggers Overload with Fire',
  },
  unlock_flame_vortex: {
    title: 'Unlock: Bagua Flame Vortex',
    desc: 'Conjures a pulling Fire Tornado that burns demons and ignites passing swords.',
    tag: 'New Spell',
    synergy: 'Ignites orbiting & flying swords and fuels Overload explosions',
  },
  unlock_thunder_tower: {
    title: 'Unlock: Bagua Thunder Pagoda',
    desc: 'Deployable Spirit Tower (auto-recharges every 18s, max 3). Two towers form a laser grid!',
    tag: 'Spirit Tower',
    synergy: 'Place 3 towers to trigger the Tri-Tower Zhuxian Array',
  },
  oath_blood_sword: {
    title: 'Cursed Oath: Blood-Forged Blade',
    desc: 'All spell damage +40% and +18% crit rate permanently.',
    tag: 'Cursed Oath',
    tradeoff: 'Gate Max HP permanently reduced by 30%',
  },
  oath_lone_blade: {
    title: 'Cursed Oath: Lone Peak Sword',
    desc: 'Flying Sword damage +65% and cast speed +28%.',
    tag: 'Cursed Oath',
    tradeoff: 'Permanently seals Spirit Tower deployment',
  },
  oath_heavy_cast: {
    title: 'Cursed Oath: Colossal Art',
    desc: 'All spell damage +55% and AoE radius +35%.',
    tag: 'Cursed Oath',
    tradeoff: 'All spell cooldowns slowed by +22%',
  },
  oath_last_stand: {
    title: 'Cursed Oath: Desperate Resolve',
    desc: 'Below 50% Gate HP, gain +55% damage & +25% cast haste.',
    tag: 'Cursed Oath',
    tradeoff: 'Gate HP regeneration disabled during waves',
  },
  sword_myriad_echo: {
    title: 'Myriad Swords · Echo Split',
    desc: 'Flying Swords split on return and gain extra seeking bounces.',
    synergy: 'Massive multiplier with Sword-Thunder Fusion',
  },
  sword_boomerang_evo: {
    title: 'Boomerang Blades · Double Reap',
    desc: 'Flying Swords sweep back across the battlefield for double hits.',
  },
  orbit_fire_mastery: {
    title: 'Blazing Orbiting Swords',
    desc: 'Orbiting blades ignite into flame saws, burning and knocking back rushers.',
  },
  dash_flame_step: {
    title: 'Blazing Parry Wave',
    desc: 'Parry Wave unleashes a scorching fire fissure ahead, burning & applying Fire.',
  },
  flame_vortex_expand: {
    title: 'Bagua Vortex · Inferno Expand',
    desc: 'Flame Vortex +1 level, wider pull radius, and stronger burning AoE.',
  },
  sword_frost_resonance: {
    title: 'Frost-Blade Resonance',
    desc: 'Flying Swords shatter frozen enemies for explosive Frost burst damage.',
  },
  ice_dragon_evolve: {
    title: 'Twin Ice Dragons · Frost Ring',
    desc: 'Ice Dragon +1 level; erupts an icy nova at the end of its path.',
  },
  superconduct_amp: {
    title: 'Superconduct Storm Amp',
    desc: 'Lightning +1 level; Superconduct chains further and amplifies vulnerability.',
  },
  dash_thunder_step: {
    title: 'Thunder Parry Arc',
    desc: 'Parry Wave cleaves forward with conductive purple lightning arcs.',
  },
  ice_shatter_frost: {
    title: 'Glacial Shatter · Shield Break',
    desc: 'Ice Dragon +1 level; Frost & Shatter deal bonus Boss shield damage.',
  },
  corpse_domino_chain: {
    title: 'Karma Corpse Domino',
    desc: 'Burning or shocked enemies explode on death, triggering chain clear.',
  },
  crit_heavenly_thunder: {
    title: 'Crit Calls Tribulation Lightning',
    desc: 'Critical hits summon bonus heavenly lightning strikes onto nearby foes.',
  },
  causal_cd_refund: {
    title: 'Causal Rewind · Haste',
    desc: 'Elemental reactions refund spell cooldowns for relentless spam.',
  },
  domain_echo_mastery: {
    title: 'Sanctuary Terrace Resonance',
    desc: 'Standing on the Mountain Gate Terrace empowers all casts with +25% haste & echo.',
  },
  tower_laser_grid: {
    title: 'Laser Grid · Thunder Tower +2',
    desc: 'Gain +2 Tower charges and boost Laser Grid beam damage between towers.',
  },
  deploy_frost_altar: {
    title: 'Frost Spirit Altar +2',
    desc: 'Unlocks Frost Altar (slows & chills hordes) and grants +2 Tower charges.',
  },
  unlock_sword_monolith: {
    title: 'Sword Monolith +2',
    desc: 'Unlocks Sword Monolith (fires homing blades) and grants +2 Tower charges.',
  },
  tri_tower_zhuxian: {
    title: 'Tri-Tower Zhuxian Array',
    desc: 'Three active towers lock into a scorching triangular super-formation.',
  },
  deploy_prism_mirror: {
    title: 'Taiji Prism Mirror',
    desc: 'Unlocks Prism Mirror tower that refracts projectiles into triple beams.',
  },
  qiankun_portals: {
    title: 'Qiankun Warp Portals',
    desc: 'Opens paired spatial portals that amplify & warp flying projectiles.',
  },
  sword_qi_sharpen: {
    title: 'Azure Sword Qi · Ascend',
    desc: 'Flying Swords +1 level with higher damage, count, and pierce.',
  },
  custom_spell_ascend: {
    title: 'Dao Comprehension · Ascend',
    desc: 'Empowers your equipped Dao Secret Spell with +1 level & stronger triggers.',
  },
  dao_insight_boost: {
    title: 'Grand Dao Resonance',
    desc: 'Global damage +15% and grants +1 Free Dao Comprehension charge.',
  },
  transcend_cd_haste: {
    title: 'Transcendence · Swift Void',
    desc: 'Global cooldown haste +16% across all spells.',
  },
  transcend_extra_count: {
    title: 'Transcendence · Myriad Split',
    desc: 'All primary spells gain +1 projectile / strike count.',
  },
  transcend_causal_amp: {
    title: 'Transcendence · Causal Apex',
    desc: 'Elemental reaction damage +35% and longer combo window.',
  },
  transcend_shield_break: {
    title: 'Transcendence · Shield Cleaver',
    desc: 'Boss shield shred +40% and focus-target vulnerability enhanced.',
  },
  fusion_card_sword_fire: {
    title: 'Fusion: Blazing Sword Array',
    desc: 'Sword + Fire ascend! Vortex launches 6 fire swords; blades ignite the ground.',
    tag: 'Super-Weapon Fusion',
  },
  fusion_card_ice_thunder: {
    title: 'Fusion: Superconduct Thunder Prison',
    desc: 'Frost + Storm ascend! Ice trail electrocutes foes up to +70% vulnerability.',
    tag: 'Super-Weapon Fusion',
  },
  fusion_card_sword_ice: {
    title: 'Fusion: Lunar Shatter Sword River',
    desc: 'Sword + Frost ascend! Shatter preserves freeze and sprays 3 homing ice lances.',
    tag: 'Super-Weapon Fusion',
  },
  fusion_card_tower_sword: {
    title: 'Fusion: Ten-Thousand Monolith Net',
    desc: 'Tower + Sword ascend! Every Sword cast triggers mirror sword volleys from all Towers.',
    tag: 'Super-Weapon Fusion',
  },
  fusion_card_myriad_thunder: {
    title: 'Fusion: Sky-Weaving Thunder Blades',
    desc: 'Sword + Thunder ascend! Every seeking blade bounce weaves conductive lightning webs.',
    tag: 'Super-Weapon Fusion',
  },
};

const BRANCH_EN: Record<string, { name: string; subtitle: string; pros: string; cons: string }> = {
  sword_giant: {
    name: 'Sky-Cleaver Greatsword',
    subtitle: 'Colossal Piercing Slash',
    pros: 'Massive single-line pierce & heavy Boss shield shred',
    cons: 'Fewer total projectiles',
  },
  sword_tempest: {
    name: 'Cyclone Blade Wheel',
    subtitle: '360° Orbital Boomerang',
    pros: 'Rapid returning blade storm shreds surrounding swarms',
    cons: 'Shorter max reach',
  },
  sword_myriad: {
    name: 'Myriad Seeking Swords',
    subtitle: 'Lotus Halo Chain-Seek',
    pros: 'Relentless auto-homing bounces across every target',
    cons: 'Lower per-hit burst than Greatsword',
  },
  ice_twin: {
    name: 'Twin Frost Dragons',
    subtitle: 'Dual-Lane Permafrost',
    pros: 'Covers entire lane in freezing superconductive ice',
    cons: 'Lower direct hit damage per dragon',
  },
  ice_meteor: {
    name: 'Glacial Meteor Spires',
    subtitle: 'Heavy Shatter Impact',
    pros: 'Huge AoE shatter burst & Boss armor fracture',
    cons: 'Narrower trail coverage',
  },
  thunder_pillar: {
    name: 'Heavenly Thunder Pillar',
    subtitle: 'Focused Boss Smite',
    pros: 'Extreme concentrated thunder strike & stun burst',
    cons: 'Fewer chain bounces across fodder',
  },
  thunder_grid: {
    name: 'Full-Map Superconduct Grid',
    subtitle: 'Infinite Chain Web',
    pros: 'Arcs across the entire wave and triggers nonstop reactions',
    cons: 'Lower single-target burst',
  },
  vortex_furnace: {
    name: 'Primordial Flame Furnace',
    subtitle: 'Giant Pulling Core',
    pros: 'Huge suction zone that groups mobs & ignites all blades',
    cons: 'Slower vortex movement',
  },
  vortex_twin: {
    name: 'Twin Corpse-Burst Vortices',
    subtitle: 'Dual Chain Detonation',
    pros: 'Spawns twin firestorms that detonate burning foes on kill',
    cons: 'Smaller individual pull radius',
  },
};

export function locElement(el: ElementType, fallbackZh: string): string {
  return currentLang === 'en' ? ELEMENT_EN[el] ?? fallbackZh : fallbackZh;
}

export function locArchetype(arch: UpgradeArchetype, fallbackZh: string): string {
  return currentLang === 'en' ? ARCHETYPE_EN[arch] ?? fallbackZh : fallbackZh;
}

export function locTowerShort(kind: TowerKind, fallbackZh: string): string {
  return currentLang === 'en' ? TOWER_SHORT_EN[kind] ?? fallbackZh : fallbackZh;
}

export function locTowerName(kind: TowerKind, fallbackZh: string): string {
  return currentLang === 'en' ? TOWER_NAME_EN[kind] ?? fallbackZh : fallbackZh;
}

export function locSpellName(slotKey: string, fallbackZh: string): string {
  if (currentLang !== 'en') return fallbackZh;
  return CORE_SPELL_EN[slotKey] ?? fallbackZh;
}

export function locBossName(bossId: string, fallbackZh: string): string {
  return currentLang === 'en' ? BOSS_EN[bossId]?.name ?? fallbackZh : fallbackZh;
}

export function locBossTrait(bossId: string, fallbackZh: string): string {
  return currentLang === 'en' ? BOSS_EN[bossId]?.trait ?? fallbackZh : fallbackZh;
}

export function locRealmTab(realmId: string, fallbackZh: string): string {
  return currentLang === 'en' ? REALM_TAB_EN[realmId] ?? fallbackZh : fallbackZh;
}

export function locDantianName(id: string, fallbackZh: string): string {
  return currentLang === 'en' ? DANTIAN_EN[id] ?? fallbackZh : fallbackZh;
}

export function locCultivation(nameZh: string): string {
  if (currentLang !== 'en') return nameZh;
  return CULTIVATION_EN[nameZh] ?? nameZh;
}

export function locStageTitle(chapter: number, fallbackZh: string): string {
  if (currentLang !== 'en') return fallbackZh;
  const short = fallbackZh.split('·').pop()?.trim() ?? fallbackZh;
  const map: Record<number, string> = {
    1: 'Azure Mountain Gate',
    2: 'Misty Bamboo Valley',
    3: 'Thunder-Fire Gorge',
    4: 'Crimson Ash Ridge',
    5: 'Ancient Treant Shrine',
    6: 'Obsidian Forge Pass',
  };
  return `Ch.${chapter} · ${map[chapter] ?? short}`;
}

export function locFusion(id: string, fallbackName: string, fallbackDesc: string): { name: string; desc: string } {
  if (currentLang !== 'en') return { name: fallbackName, desc: fallbackDesc };
  return FUSION_EN[id] ?? { name: fallbackName, desc: fallbackDesc };
}

export function locUpgrade(u: UpgradeSpec): {
  title: string;
  desc: string;
  tag: string;
  tradeoff?: string;
  synergy?: string;
} {
  if (currentLang !== 'en') {
    return {
      title: u.title,
      desc: u.description,
      tag: u.tag,
      tradeoff: u.tradeoffText,
      synergy: u.synergyHint,
    };
  }
  const hit = UPGRADE_EN[u.id];
  if (!hit) {
    return {
      title: u.title,
      desc: u.description,
      tag: u.tag,
      tradeoff: u.tradeoffText,
      synergy: u.synergyHint,
    };
  }
  return {
    title: hit.title,
    desc: hit.desc,
    tag: hit.tag ?? (u.unlocksSlot ? 'Unlock Spell' : u.isCursed ? 'Cursed Oath' : 'Upgrade'),
    tradeoff: hit.tradeoff ?? u.tradeoffText,
    synergy: hit.synergy ?? u.synergyHint,
  };
}

export function locBranch(b: SkillBranchSpec): { name: string; subtitle: string; pros: string; cons: string } {
  if (currentLang !== 'en') {
    return { name: b.name, subtitle: b.subtitle, pros: b.pros, cons: b.cons };
  }
  return BRANCH_EN[b.id] ?? { name: b.name, subtitle: b.subtitle, pros: b.pros, cons: b.cons };
}

export function locFocusName(mode: 'boss' | 'minion' | 'point', rawName: string): string {
  if (currentLang !== 'en') return rawName;
  if (mode === 'point') return 'Focus Zone';
  for (const [id, entry] of Object.entries(BOSS_EN)) {
    if (rawName.includes(id)) return entry.name;
  }
  if (rawName.startsWith('精英·')) return 'Elite Demon';
  if (rawName.includes('炎魔')) return 'Blazing Demon Lord';
  if (rawName.includes('古树')) return 'Ancient Treant';
  if (rawName.includes('石傀')) return 'Iron Golem';
  if (rawName.includes('蛟龙')) return 'Abyssal Dragon';
  if (rawName.includes('剑冢')) return 'Sword Fiend';
  return mode === 'boss' ? 'Demon Boss' : 'Target Demon';
}
