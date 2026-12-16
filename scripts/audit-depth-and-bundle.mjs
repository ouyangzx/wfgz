/**
 * 《万法归宗》 Raw-Artifact Depth, Bundle & Drift Auditor
 *
 * Reads ONLY primary raw source files & compiled `dist-minigame/` outputs (never README/summary docs).
 * Reports:
 *  1. `dist-minigame/` byte breakdown + immediate main-package recovery budget
 *  2. Dead / hidden module leaks inside native mini-game JS chunks
 *  3. Roguelike upgrade card depth audit (Qualitative vs Stat-Stick + Route-A standing-hero fractures)
 *  4. Web UI (`ui.ts`/`uiCommercial.ts`) vs MiniGame Zero-DOM UI (`uiCanvas/*`) engine API drift + AdPlacement collisions
 *  5. `engine.ts` simulation-vs-render coupling metrics
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

function fmtKb(bytes) {
  return `${(bytes / 1024).toFixed(2)} KB`;
}

// ==================== 1. BUNDLE BYTE AUDIT ====================
function auditBundle() {
  const distDir = path.join(ROOT, 'dist-minigame');
  const all = walkFiles(distDir).map((f) => ({
    rel: path.relative(distDir, f).replace(/\\/g, '/'),
    size: fs.statSync(f).size,
  }));

  const mainFiles = all.filter((f) => !f.rel.startsWith('subpackages/'));
  const vfxFiles = all.filter((f) => f.rel.startsWith('subpackages/vfx_pbr/'));
  const metaFiles = all.filter((f) => f.rel.startsWith('subpackages/meta_art/'));

  const sum = (arr) => arr.reduce((a, b) => a + b.size, 0);
  const mainBytes = sum(mainFiles);
  const mainJsBytes = sum(mainFiles.filter((f) => f.rel.endsWith('.js')));
  const mainImgBytes = sum(mainFiles.filter((f) => /\.(png|jpg|jpeg|webp)$/i.test(f.rel)));

  console.log('========================================================================');
  console.log('1. RAW BUNDLE BYTE TREEMAP (dist-minigame/)');
  console.log('========================================================================');
  console.log(
    `Main Package : ${fmtKb(mainBytes)} (${(mainBytes / 1048576).toFixed(2)} MB) | Headroom to 2.00 MB fast-open: ${fmtKb(2 * 1048576 - mainBytes)}`
  );
  console.log(`  - JS Code  : ${fmtKb(mainJsBytes)} (${((mainJsBytes / mainBytes) * 100).toFixed(1)}%)`);
  console.log(`  - Images   : ${fmtKb(mainImgBytes)} (${((mainImgBytes / mainBytes) * 100).toFixed(1)}%)`);
  console.log(`Subpkg vfx   : ${fmtKb(sum(vfxFiles))} (${(sum(vfxFiles) / 1048576).toFixed(2)} MB)`);
  console.log(`Subpkg meta  : ${fmtKb(sum(metaFiles))} (${(sum(metaFiles) / 1048576).toFixed(2)} MB)`);

  // Immediate main-package savings audit
  const nonFirstSessionAssets = [
    'assets/sprites/share_scroll_bg_5x4.jpg',
    'assets/sprites/boss_iron_golem.png',
    'assets/sprites/boss_ancient_treant.png',
  ];
  const mainPngAssets = mainFiles.filter(
    (f) => f.rel.endsWith('.png') && !nonFirstSessionAssets.includes(f.rel)
  );
  const moveSavings = sum(mainFiles.filter((f) => nonFirstSessionAssets.includes(f.rel)));
  const pngBytes = sum(mainPngAssets);
  const estWebpSavings = Math.round(pngBytes * 0.55); // conservative 55% savings PNG->WebP alpha

  console.log('\n[Recoverable Main-Package Bloat (Zero Gameplay Cut)]');
  for (const rel of nonFirstSessionAssets) {
    const f = mainFiles.find((x) => x.rel === rel);
    if (f) console.log(`  - Move to subpackages/meta_art : ${rel} (${fmtKb(f.size)})`);
  }
  for (const f of mainPngAssets) {
    console.log(`  - Convert PNG -> WebP (est -55%): ${f.rel} (${fmtKb(f.size)} -> ~${fmtKb(f.size * 0.45)})`);
  }
  console.log(
    `  => Immediate Asset Recovery: ~${fmtKb(moveSavings + estWebpSavings)} -> Main drops to ~${fmtKb(mainBytes - moveSavings - estWebpSavings)}`
  );

  // Dead / UI-less module leaks in compiled JS (checks real live module markers, not stub method names!)
  const leakProbes = [
    { name: 'autoPilot (dead in Route A)', re: /computeAutoPilot|avoidDist|dodgeVec/g },
    { name: 'Legacy AI spellProvider', re: /LocalSemanticSpellProvider|enforceRealmBudget/g },
    { name: 'Compendium (no MiniGame UI)', re: /wanfa_compendium_v1/g },
    { name: 'FeelTelemetry Dashboard (55KB)', re: /wanfa_feel_history_v1/g },
    { name: 'DantianCircuit (no MiniGame UI)', re: /DANTIAN_CIRCUITS|wanfa_dantian/g },
    { name: 'Dungeons (no MiniGame UI)', re: /wanfa_dungeons_v1/g },
    { name: 'Artifacts (no MiniGame UI)', re: /wanfa_artifacts_v1/g },
  ];
  const jsTargets = ['minigame-entry.js', 'chunks/game-meta.js', 'chunks/game-vfx.js'];
  console.log('\n[Compiled JS Dead/Hidden Module Leak Hits]');
  for (const rel of jsTargets) {
    const full = path.join(distDir, rel);
    if (!fs.existsSync(full)) continue;
    const txt = fs.readFileSync(full, 'utf8');
    const hits = [];
    for (const p of leakProbes) {
      const m = txt.match(p.re);
      if (m) hits.push(`${p.name}: ${m.length}`);
    }
    if (hits.length) console.log(`  ${rel}: ${hits.join(' | ')}`);
  }
}

// ==================== 2. ROGUELIKE CARD & ROUTE-A FRACTURE AUDIT ====================
function auditCardsAndFractures() {
  console.log('\n========================================================================');
  console.log('2. ROGUELIKE CARD POOL DEPTH & ROUTE-A STANDING-HERO FRACTURE AUDIT');
  console.log('========================================================================');

  const upgSrc = fs.readFileSync(path.join(ROOT, 'src/xianxia/content/upgrades.ts'), 'utf8');
  // Parse card blocks by `id: '...'` inside UPGRADE_POOL
  const poolIdx = upgSrc.indexOf('export const UPGRADE_POOL');
  const poolEnd = upgSrc.indexOf('export function isFusionCard');
  const poolChunk = upgSrc.slice(poolIdx, poolEnd);

  const cardRegex = /\{\s*id:\s*'([^']+)'([\s\S]*?)\n  \},/g;
  const cards = [];
  let m;
  while ((m = cardRegex.exec(poolChunk)) !== null) {
    const id = m[1];
    const body = m[2];
    const title = (body.match(/title:\s*'([^']+)'/) || [])[1] || id;
    const archetype = (body.match(/archetype:\s*'([^']+)'/) || [])[1] || 'unknown';
    const rarity = (body.match(/rarity:\s*'([^']+)'/) || [])[1] || 'unknown';
    const isUnique = /unique:\s*true/.test(body);
    const isCursed = /isCursed:\s*true/.test(body);
    const hasGrantFreeForge = /grantFreeForge/.test(body);
    const hasMechanicalChange =
      /unlockSlot|unlockTowerKind|setSlotTrajectory|addTriggerToSlot|enableOrbitFireMastery|enableDashElement|increaseCorpseDepth|enableCausalCdRefund|enableDomainEcho|enableTriTowerArray|enableQiankunPortals|enableMyriadEcho|enableSwordFrostResonance|applyCursedOath/.test(
        body
      );
    const hasPureStatOnly = !hasMechanicalChange;

    const fractures = [];
    if (/Space|按\s*R\b|走位|冲刺/.test(body)) fractures.push('LEGACY_MOVEMENT_OR_PC_KEY');
    if (/修士最大气血/.test(body)) fractures.push('LEGACY_DUAL_HP_COPY');
    if (/站于八卦剑域内|靠近火域/.test(body)) fractures.push('UNREACHABLE_STANDING_TRIGGER');
    if (hasGrantFreeForge) fractures.push('GRANTS_FREE_FORGE_CHECK_UI');

    cards.push({ id, title, archetype, rarity, isUnique, isCursed, hasMechanicalChange, hasPureStatOnly, fractures });
  }

  const mechCount = cards.filter((c) => c.hasMechanicalChange).length;
  const statOnly = cards.filter((c) => c.hasPureStatOnly);
  const fractured = cards.filter((c) => c.fractures.length > 0);
  const archDist = {};
  for (const c of cards) archDist[c.archetype] = (archDist[c.archetype] || 0) + 1;

  console.log(`Static UPGRADE_POOL cards parsed: ${cards.length} (+ 5 dynamic FUSION_UPGRADE_CARDS = ${cards.length + 5} total)`);
  console.log(`  - Mechanical / Qualitative cards : ${mechCount}/${cards.length} (${((mechCount / cards.length) * 100).toFixed(1)}%)`);
  console.log(`  - Pure Stat-Stick / Level-Up only: ${statOnly.length}/${cards.length} (${((statOnly.length / cards.length) * 100).toFixed(1)}%) -> [${statOnly.map((c) => c.id).join(', ')}]`);
  console.log(`  - Archetype distribution         : ${Object.entries(archDist).map(([k, v]) => `${k}=${v}`).join(', ')}`);
  console.log(`\n[Route-A Standing-Hero & Mobile Copy Fractures Found: ${fractured.length} cards]`);
  for (const c of fractured) {
    console.log(`  - ${c.id.padEnd(24)} (${c.title}) => ${c.fractures.join(', ')}`);
  }

  // Also scan engine.ts for PC-only key hints in toasts and blood_sword override
  const engSrc = fs.readFileSync(path.join(ROOT, 'src/xianxia/engine.ts'), 'utf8');
  const pcKeyToasts = [];
  const engLines = engSrc.split(/\r?\n/);
  engLines.forEach((line, idx) => {
    if (/onToast\(.*(?:按\s*[A-Z]|Space|WASD|右键)/i.test(line)) {
      pcKeyToasts.push(`L${idx + 1}: ${line.trim()}`);
    }
  });
  console.log(`\n[Engine Runtime Toasts Containing PC Keyboard Hints (broken on 9:16 Mobile): ${pcKeyToasts.length}]`);
  for (const t of pcKeyToasts) console.log(`  - ${t}`);
}

// ==================== 3. DUAL-UI DRIFT & AD PLACEMENT COLLISION AUDIT ====================
function auditUiDrift() {
  console.log('\n========================================================================');
  console.log('3. WEB DOM UI vs MINIGAME ZERO-DOM UI DRIFT & AD PLACEMENT AUDIT');
  console.log('========================================================================');

  const webUi =
    fs.readFileSync(path.join(ROOT, 'src/xianxia/ui.ts'), 'utf8') +
    '\n' +
    fs.readFileSync(path.join(ROOT, 'src/xianxia/uiCommercial.ts'), 'utf8') +
    '\n' +
    fs.readFileSync(path.join(ROOT, 'src/main.ts'), 'utf8');
  const mgUi =
    fs.readFileSync(path.join(ROOT, 'src/xianxia/uiCanvas/CanvasUiManager.ts'), 'utf8') +
    '\n' +
    fs.readFileSync(path.join(ROOT, 'src/xianxia/uiCanvas/modals.ts'), 'utf8') +
    '\n' +
    fs.readFileSync(path.join(ROOT, 'src/main-minigame.ts'), 'utf8');

  const extractEngineCalls = (src) => {
    const set = new Set();
    const re = /(?:this\.engine|engine)\??\.([a-zA-Z0-9_]+)\s*\(/g;
    let mm;
    while ((mm = re.exec(src)) !== null) set.add(mm[1]);
    return set;
  };

  const webCalls = extractEngineCalls(webUi);
  const mgCalls = extractEngineCalls(mgUi);
  const onlyWeb = [...webCalls].filter((x) => !mgCalls.has(x)).sort();
  const onlyMg = [...mgCalls].filter((x) => !webCalls.has(x)).sort();

  console.log(`Engine methods called by Web UI: ${webCalls.size} | MiniGame Canvas UI: ${mgCalls.size}`);
  console.log(`  - Present ONLY in Web UI (${onlyWeb.length}): ${onlyWeb.join(', ')}`);
  console.log(`  - Present ONLY in MiniGame UI (${onlyMg.length}): ${onlyMg.join(', ')}`);

  // Detect AdPlacement reuse / collision in CanvasUiManager
  const cuSrc = fs.readFileSync(path.join(ROOT, 'src/xianxia/uiCanvas/CanvasUiManager.ts'), 'utf8');
  const adCalls = {};
  const adRe = /showRewardedAd\(\s*'([^']+)'\s*,\s*([^)]+)\)/g;
  let am;
  while ((am = adRe.exec(cuSrc)) !== null) {
    const placement = am[1];
    const label = am[2].trim();
    if (!adCalls[placement]) adCalls[placement] = [];
    adCalls[placement].push(label);
  }
  console.log('\n[MiniGame AdPlacement Funnel Mapping]');
  for (const [pl, labels] of Object.entries(adCalls)) {
    const flag = labels.length > 1 ? '  <-- COLLISION / FUNNEL POLLUTION!' : '';
    console.log(`  - ${pl.padEnd(22)} (${labels.length} call sites): ${labels.join('  ||  ')}${flag}`);
  }
}

// ==================== 4. ENGINE.TS COUPLING SUMMARY ====================
function auditEngineCoupling() {
  console.log('\n========================================================================');
  console.log('4. ENGINE.TS STRUCTURAL COUPLING AUDIT');
  console.log('========================================================================');
  const engPath = path.join(ROOT, 'src/xianxia/engine.ts');
  const src = fs.readFileSync(engPath, 'utf8');
  const lines = src.split(/\r?\n/);

  const importLines = lines.filter((l) => /^import\s/.test(l)).length;
  const threeRefs = (src.match(/THREE\.|this\.scene|this\.camera|this\.renderer|glowBursts|slashArcs|beamPool|castSeals|shockwaves/g) || []).length;
  const fieldDecls = lines.filter((l) => /^\s{2}(?:private|public|protected)\s+(?:readonly\s+)?[a-zA-Z0-9_]+\s*[:=]/.test(l)).length;

  console.log(`File Size       : ${fmtKb(Buffer.byteLength(src, 'utf8'))} (${lines.length} lines)`);
  console.log(`Top Imports     : ${importLines} statements`);
  console.log(`Class Fields    : ${fieldDecls} instance state fields on single Xianxia3DEngine class`);
  console.log(`3D/VFX Coupling : ${threeRefs} direct rendering references interwoven with simulation logic`);
}

auditBundle();
auditCardsAndFractures();
auditUiDrift();
auditEngineCoupling();
