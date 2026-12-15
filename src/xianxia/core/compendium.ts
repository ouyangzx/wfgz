import { platform } from '../../platform/minigame';
import { sectMeta } from './sectMeta';

export const COMPENDIUM_STORAGE_KEY = 'wanfa_compendium_v1';
export const COMPENDIUM_REWARD_STONES = 10;
export const COMPENDIUM_SECRET_REWARD_STONES = 15;
export const SHANHAI_BESTIARY_TOTALS = {
  minions: 10,
  bosses: 9,
  bossSecrets: 9,
} as const;

export type MistyClueCategory =
  | 'reaction'
  | 'causal'
  | 'fusion'
  | 'branch'
  | 'oath'
  | 'boss_secret'
  | 'secret_mantra'
  | 'tower'
  | 'portal'
  | 'beast'
  | 'hybrid';

/**
 * 「迷雾图鉴 × 诗意半线索」(DOC-06 §4.1):
 * Evocative half-clues for locked reactions, causal synergies, fusions, branches, oaths & easter eggs.
 */
const MISTY_CLUES: Record<string, string> = {
  // 7 Elemental Reactions
  'reaction:superconduct_shatter': '「当九霄紫雷劈落宽广冰河，整条寒脉将化作贯穿全屏的导电炼狱…」',
  'reaction:ice_shatter': '「被坚冰封固之妖最惧厚土与刚金重击，一击之下寒晶必炸碎满地…」',
  'reaction:vaporize_melt': '「极寒冰霜与焚天烈火正面相撞，骤升的炽热蒸汽将撕裂一切护甲…」',
  'reaction:thunder_overload': '「狂雷落入熊熊烈火之中，紫赤相激必引动轰鸣全场的过载天爆…」',
  'reaction:magma_quake': '「灼烧大地再逢坠星重岳砸落，岩浆裂地之威无人可挡…」',
  'reaction:plague_detonate': '「翠绿毒瘴最怕明火与金刃，一点星火即可引燃全片毒林连环殉爆…」',
  'reaction:wood_water_bloom': '「极寒寒水浇灌万毒木瘴之时，战场将凝结出可被雷火引爆的青色丹丸…」',

  // 9 Cross-Spell Causal Synergies
  'causal:sword_fire': '「若使青锋飞剑穿行于炽烈火海，剑身将燃起不灭业火，威力暴涨…」',
  'causal:sword_frost': '「飞剑掠过玄冰寒脉之时，剑气将裹挟彻骨冰棱并贯穿更远妖潮…」',
  'causal:orbit_fire': '「身携护体飞剑靠近火焰漩涡，剑光将化作烈焰火环焚尽近身妖魔…」',
  'causal:frost_conduct': '「冰龙铺出漫长冰道后速召天雷，整条寒河将成为瞬杀导电通路…」',
  'causal:blackhole_fire': '「若令虚空黑洞吞噬近旁的烈焰龙卷，奇点将坍缩化作星炎超新星…」',
  'causal:tower_assist': '「灵塔激光烙下导电印记后，修士亲自补刀即可唤动灵塔齐射协击…」',
  'causal:tri_tower_array': '「三座灵塔在沙场呈三角遥相呼应，紫金光栅闭合之刻即成诛仙大阵…」',
  'causal:domain_echo': '「立于八卦剑域阵眼之中施展神通，天地灵气将为你的法术唤出回响…」',
  'causal:domino_corpse': '「赋予神通连环尸爆之威，一只妖魔陨落即可如骨牌般引爆整片妖潮…」',

  // 5 Dual-Spell Fusions
  'fusion:fusion_sword_fire': '「剑意与八卦火域双双登峰造极，再借剑过火海为引，便可合道焚天剑阵…」',
  'fusion:fusion_ice_thunder': '「冰龙寒渊与九霄雷链同归圆满，以极寒超导为媒，将降临极导天狱…」',
  'fusion:fusion_sword_ice': '「满阶飞剑遇满阶冰龙，玄冰剑气交织之际将化作碎星寒河…」',
  'fusion:fusion_tower_sword': '「三塔大阵与无上剑意齐鸣，奇门灵塔将听从剑仙号令共赴诛仙…」',
  'fusion:fusion_myriad_thunder': '「当凌霄追踪剑海反复穿梭九霄紫雷，天穹将织出紫金万剑天雷杀阵…」',

  // 9 Irreversible Branches (incl. Sword Branch C!)
  'branch:sword_giant': '「万剑诀踏入三重境，择刚猛大道可凝百剑为一柄裂空巨剑…」',
  'branch:sword_tempest': '「万剑诀踏入三重境，择灵动大道可化回旋剑轮往复绞杀妖潮…」',
  'branch:sword_myriad': '「万剑诀踏入三重境，择第三隐脉可唤背后悬剑光轮，剑剑穿敌自寻下一人…」',
  'branch:ice_twin': '「冰龙术踏入三重境，双龙并游可瞬息冰封整片战场…」',
  'branch:ice_meteor': '「冰龙术踏入三重境，凝寒成笋可降下冰陨对冻妖施以绝对零度…」',
  'branch:thunder_pillar': '「九霄雷链踏入三重境，聚雷为劫可连降三道天雷柱专斩大妖与重甲…」',
  'branch:thunder_grid': '「九霄雷链踏入三重境，裂空分叉可在一息间引爆全图超导电海…」',
  'branch:vortex_furnace': '「八卦火域踏入三重境，稳固炉心可将焚妖之火炼作红莲坍缩大阵…」',
  'branch:vortex_twin': '「八卦火域踏入三重境，双旋并出携带连环尸爆，席卷八方点燃剑海…」',

  // 4 Cursed Oaths
  'oath:blood_sword': '「以三成气血献祭剑心，可换来摧枯拉朽的极致剑伤…」',
  'oath:lone_blade': '「立誓此生不借灵塔外力，四柄孤峰护剑与极速剑意便为你所掌…」',
  'oath:heavy_cast': '「宁缓施法节奏，换取遮天蔽日的法术范围与因果爆伤…」',
  'oath:last_stand': '「护山大阵越是残破危殆，背水剑意与太极蓄能便越发狂暴…」',

  // 9 Boss Secret Easter-Egg Counters (5 classic + 4 Shan Hai Jing mythic bosses)
  'boss_secret:flame_lord_ice_thunder': '「焚天炎魔二阶段魔焰重燃之际，以极温蒸发或冰雷超导碎其炎甲…」',
  'boss_secret:ancient_treant_fire_bloom': '「幽冥古树王回春之时最忌业火噬根，灼烧禁疗下引爆火反应或烈绽放…」',
  'boss_secret:iron_golem_overload_shatter': '「玄铁石傀重甲难破，以雷火超载或岩火震荡可一举轰碎其霸体核…」',
  'boss_secret:abyss_dragon_superconduct_surge': '「沧溟蛟龙挟寒雾来袭，寒水导电最惧九霄雷链引动极寒超导…」',
  'boss_secret:sword_fiend_double_perfect_dash': '「直面剑冢魔君威压，连续施展两次极限身法反斩即可以剑破剑…」',
  'boss_secret:xiang_liu_yu_purge': '「相柳九首所过皆成毒泽，以水凝青木灵丹再借烈火或天雷引爆，可效大禹三仞镇蛟…」',
  'boss_secret:zhu_yin_eclipse_break': '「烛阴瞑目为夜、视目为昼，于其昼夜轮转之际以蒸发或超导逆乱阴阳可断神烛…」',
  'boss_secret:tao_tie_glutton_burst': '「饕餮张开吞天巨口之际，将雷火过载或岩火震荡送入腹中可令其自内炸裂…」',
  'boss_secret:jiu_wei_mirage_pierce': '「九尾天狐擅惑心妖雾，以极限身法反斩或冰雷超导贯体即可明心破青丘…」',

  // Space-Geometry Towers, Portals, Guardian Spirit Beasts & Dual Alchemy
  'tower:prism_mirror': '「已习得奇门灵塔后继续深耕阵道，可解封折射三色剑雷的太极分光镜…」',
  'portal:qiankun_portals': '「境界踏入三重之上，偶遇鸿蒙空间奇术即可在战场张开双生乾坤折跃门…」',
  'beast:ice_tiger': '「于护法灵兽坛祈愿，有缘结契喷吐寒渊霜风的玄冰白虎…」',
  'beast:thunder_roc': '「于护法灵兽坛祈愿，有缘结契劈落九霄紫雷的九霄雷鹏…」',
  'beast:flame_phoenix': '「于护法灵兽坛祈愿，有缘结契绽放赤莲火羽护阵的焚天朱雀…」',
  'beast:wood_tortoise': '「于护法灵兽坛祈愿，有缘结契催生青木灵丹的青木玄龟…」',
  'beast:gold_qilin': '「于护法灵兽坛祈愿，有缘结契降下太白麒麟印破甲的鎏金麒麟…」',
  'beast:void_kunpeng': '「于护法灵兽坛祈愿，有缘结契掀动北冥星涡聚怪的归墟鲲鹏…」',
  'beast:earth_xuanwu': '「于护法灵兽坛祈愿，有缘结契镇山震晕妖潮并护阵的玄黄玄武…」',
  'beast:azure_dragon': '「于护法灵兽坛祈愿，有缘结契唤动太初青雷龙息的青霄应龙…」',
  'hybrid:dual_alchemy': '「藏经阁内收藏两门以上自创神通时，可投入双神通炼丹炉杂交出异变仙法…」',
};

export function getMistyClue(category: MistyClueCategory, id: string): string {
  const key = `${category}:${id}`;
  if (MISTY_CLUES[key]) return MISTY_CLUES[key];
  if (category === 'secret_mantra') {
    return '「探索秘境奇遇或斩杀大妖拓印残卷，再于『万法参悟台』三槽拼印即可破封上古绝学…」';
  }
  if (category === 'boss_secret') {
    return '「顺应五行生克与大妖异象破绽，或可触发隐秘破局奇效…」';
  }
  if (category === 'fusion') {
    return '「将两门契合仙法修至五重圆满并引动对应因果，方见合道真容…」';
  }
  return '「大道隐于迷雾之中，唯有亲历沙场因果方能一窥玄机…」';
}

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
  discoveredBossSecrets: string[];
  discoveredSecretMantras: string[];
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
    discoveredBossSecrets: [],
    discoveredSecretMantras: [],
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
      discoveredBossSecrets: sanitizeStringArray(raw.discoveredBossSecrets),
      discoveredSecretMantras: sanitizeStringArray(raw.discoveredSecretMantras),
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
      discoveredBossSecrets: [...this.data.discoveredBossSecrets],
      discoveredSecretMantras: [...this.data.discoveredSecretMantras],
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

  /** Records a discovered Boss hidden easter-egg counter (`boss_secret:<id>`). Returns true if newly discovered. */
  public recordBossSecret(secretId: string): boolean {
    const raw = stripPrefix(secretId).raw;
    if (!raw) return false;
    if (!this.data.discoveredBossSecrets.includes(raw)) {
      this.data.discoveredBossSecrets.push(raw);
      this.save();
      return true;
    }
    return false;
  }

  /** Records a discovered AI hidden easter-egg mantra (`secret_mantra:<id>`). Returns true if newly discovered. */
  public recordSecretMantra(mantraId: string): boolean {
    const raw = stripPrefix(mantraId).raw;
    if (!raw) return false;
    if (!this.data.discoveredSecretMantras.includes(raw)) {
      this.data.discoveredSecretMantras.push(raw);
      this.save();
      return true;
    }
    return false;
  }

  public getDiscoveredCounts(): {
    spells: number;
    branches: number;
    oaths: number;
    fusions: number;
    enemies: number;
    bosses: number;
    bossSecrets: number;
    secretMantras: number;
  } {
    return {
      spells: this.data.discoveredSpells.length,
      branches: this.data.discoveredBranches.length,
      oaths: this.data.discoveredOaths.length,
      fusions: this.data.discoveredFusions.length,
      enemies: Object.keys(this.data.enemyKills).length,
      bosses: Object.keys(this.data.bossKills).length,
      bossSecrets: this.data.discoveredBossSecrets.length,
      secretMantras: this.data.discoveredSecretMantras.length,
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
    if (prefix === 'boss_secret') {
      return this.data.discoveredBossSecrets.includes(raw) ? `boss_secret:${raw}` : null;
    }
    if (prefix === 'secret_mantra') {
      return this.data.discoveredSecretMantras.includes(raw) ? `secret_mantra:${raw}` : null;
    }

    // Bare ID lookup across categories
    if ((this.data.enemyKills[raw] ?? 0) > 0) return `enemy:${raw}`;
    if ((this.data.bossKills[raw] ?? 0) > 0) return `boss:${raw}`;
    if (!IGNORED_CAUSAL_IDS.has(raw) && (this.data.causalCounts[raw] ?? 0) > 0) return `causal:${raw}`;
    if (this.data.discoveredSpells.includes(raw)) return `spell:${raw}`;
    if (this.data.discoveredBranches.includes(raw)) return `branch:${raw}`;
    if (this.data.discoveredOaths.includes(raw)) return `oath:${raw}`;
    if (this.data.discoveredFusions.includes(raw)) return `fusion:${raw}`;
    if (this.data.discoveredBossSecrets.includes(raw)) return `boss_secret:${raw}`;
    if (this.data.discoveredSecretMantras.includes(raw)) return `secret_mantra:${raw}`;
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
    for (const k of this.data.discoveredBossSecrets) {
      if (!claimed.has(`boss_secret:${k}`)) count++;
    }
    for (const k of this.data.discoveredSecretMantras) {
      if (!claimed.has(`secret_mantra:${k}`)) count++;
    }
    return count;
  }

  public getEntryRewardStones(entryId: string): number {
    const { prefix } = stripPrefix(entryId);
    if (prefix === 'boss_secret' || prefix === 'secret_mantra') {
      return COMPENDIUM_SECRET_REWARD_STONES;
    }
    return COMPENDIUM_REWARD_STONES;
  }

  public claimEntryReward(entryId: string): ClaimRewardResult {
    const canonical = this.resolveCanonicalDiscoveredId(entryId);
    if (!canonical || this.data.claimedIds.includes(canonical)) {
      return { ok: false, stones: 0 };
    }
    const stones = this.getEntryRewardStones(canonical);
    this.data.claimedIds.push(canonical);
    this.save();
    sectMeta.grantStones(stones);
    return { ok: true, stones };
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
