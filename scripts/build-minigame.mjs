import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const isLegacyWebCompat = process.argv.includes('--web-compat');
const srcDistDir = path.join(root, isLegacyWebCompat ? 'dist' : 'dist-minigame-bundle');
const outDir = path.join(root, 'dist-minigame');

const TARGET_BUDGET_BYTES = Math.round(2.0 * 1024 * 1024);
const SOFT_BUDGET_BYTES = Math.round(2.8 * 1024 * 1024);
const HARD_LIMIT_BYTES = 4 * 1024 * 1024;

// R2-3b CI Static Scanner: Pure IAA mini-game bundles must NEVER retain dormant IAP copy/payment SDK calls
const FORBIDDEN_IAA_PATTERNS = [
  { label: '首充', regex: /首充/ },
  { label: '月卡', regex: /月卡/ },
  { label: '战令', regex: /战令/ },
  { label: '成长基金', regex: /成长基金/ },
  { label: '永久免广', regex: /永久免广/ },
  { label: 'priceCny', regex: /\bpriceCny\b/ },
  { label: 'iap_click', regex: /\biap_click\b/ },
  { label: 'iap_success', regex: /\biap_success\b/ },
  { label: 'requestMidasPayment', regex: /\brequestMidasPayment\b/ },
  { label: 'tt.pay', regex: /\btt\.pay\b/ },
  { label: 'HYBRID_IAP_SKUS', regex: /\bHYBRID_IAP_SKUS\b/ },
  { label: 'sku_', regex: /\bsku_[a-z0-9_]+\b/ },
];

if (!fs.existsSync(srcDistDir)) {
  console.error(
    isLegacyWebCompat
      ? 'dist/ not found. Run `npm run build` first.'
      : 'dist-minigame-bundle/ not found. Run `vite build -c vite.minigame.config.ts` first.'
  );
  process.exit(1);
}

// Clean contents inside outDir in-place (keeps locked folder handle open in WeChat/Douyin DevTools
// and preserves DevTools-generated `project.private.config.json` across live rebuilds!)
fs.mkdirSync(outDir, { recursive: true });
const PRESERVE_DEVTOOLS_FILES = new Set(['project.private.config.json', 'project.tt.private.json']);
for (const entry of fs.readdirSync(outDir, { withFileTypes: true })) {
  if (PRESERVE_DEVTOOLS_FILES.has(entry.name)) continue;
  const target = path.join(outDir, entry.name);
  try {
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 80 });
  } catch {
    // If a subfolder handle is briefly watched by DevTools, overwrite its files cleanly below
  }
}

const vfxSubpkgDir = path.join(outDir, 'subpackages', 'vfx_pbr');
const metaArtSubpkgDir = path.join(outDir, 'subpackages', 'meta_art');

// Ch.1 Final + Ch.2-30 bosses + Share Scroll BG + 8-beast atlas + Golden Dharma Avatar + Boss Warning Banner live in subpackages/meta_art/!
const META_ART_SPRITES = new Set([
  'beasts_atlas.png',
  'hero_dharma_avatar.png',
  'boss_warning_banner.webp',
  'share_scroll_bg_5x4.jpg',
  'boss_ancient_treant.png',
  'boss_iron_golem.png',
  'boss_abyss_dragon.png',
  'boss_sword_fiend.png',
  'boss_xiang_liu.png',
  'boss_zhu_yin.png',
  'boss_tao_tie.png',
  'boss_jiu_wei_hu.png',
]);

if (isLegacyWebCompat) {
  const webOutDir = path.join(outDir, 'web');
  fs.cpSync(srcDistDir, webOutDir, { recursive: true });
  // Keep web/assets/vfx intact because web runtime loads ./assets/vfx/*
  splitVfxSubpackage(path.join(webOutDir, 'assets', 'vfx'), false, false);
} else {
  // Native zero-DOM mini-game layout: root contains minigame-entry.js + chunks/ + assets/ directly
  fs.cpSync(srcDistDir, outDir, { recursive: true });
  splitVfxSubpackage(path.join(outDir, 'assets', 'vfx'), true, true);
  splitMetaArtSubpackage(path.join(outDir, 'assets', 'sprites'));
  // PERF-05: Exclude DOM-only assets/icons/* (142 KB, zero references in native zero-DOM bundle)
  const nativeIconsDir = path.join(outDir, 'assets', 'icons');
  if (fs.existsSync(nativeIconsDir)) {
    fs.rmSync(nativeIconsDir, { recursive: true, force: true });
  }
}

function splitMetaArtSubpackage(spritesDir) {
  if (!fs.existsSync(spritesDir)) return;
  fs.mkdirSync(metaArtSubpkgDir, { recursive: true });
  for (const entry of fs.readdirSync(spritesDir, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    // Superseded by 2x2 towers_atlas.png
    if (entry.name === 'tower_thunder_pagoda.png') {
      fs.rmSync(path.join(spritesDir, entry.name), { force: true });
      continue;
    }
    if (META_ART_SPRITES.has(entry.name)) {
      fs.copyFileSync(path.join(spritesDir, entry.name), path.join(metaArtSubpkgDir, entry.name));
      fs.rmSync(path.join(spritesDir, entry.name), { force: true });
    }
  }
  fs.writeFileSync(
    path.join(metaArtSubpkgDir, 'game.js'),
    "// Subpackage entry for 《万法归宗》 Meta Art & Ch.6-30 Bosses (loaded via wx/tt.loadSubpackage('meta_art'))\n",
    'utf8'
  );
}

function splitVfxSubpackage(mainVfxDir, isNativeLite, removeSource = true) {
  if (!fs.existsSync(mainVfxDir)) return;
  fs.mkdirSync(vfxSubpkgDir, { recursive: true });
  for (const entry of fs.readdirSync(mainVfxDir, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    // Keep mat_floor_albedo.jpg for live 6-realm courtyard floor; skip unused floor normal/roughness in native lite mode
    if (isNativeLite && (entry.name === 'mat_floor_normal.webp' || entry.name === 'mat_floor_roughness.jpg')) continue;
    // PERF-06: Skip unused roughness maps in native IBL-free liteMaterialMode (-148 KB subpackage)
    if (isNativeLite && entry.name.endsWith('_roughness.jpg')) continue;
    fs.copyFileSync(path.join(mainVfxDir, entry.name), path.join(vfxSubpkgDir, entry.name));
  }
  fs.writeFileSync(
    path.join(vfxSubpkgDir, 'game.js'),
    "// Subpackage entry for 《万法归宗》 VFX PBR textures (loaded via wx/tt.loadSubpackage('vfx_pbr'))\n",
    'utf8'
  );
  if (removeSource) {
    fs.rmSync(mainVfxDir, { recursive: true, force: true });
  }
}

// WeChat & Douyin shared game.json (v3.0 default: 9:16 portrait; override via WANFA_ORIENTATION=landscape)
const orientation = process.env.WANFA_ORIENTATION === 'landscape' ? 'landscape' : 'portrait';
const subpackagesList = [];
if (fs.existsSync(vfxSubpkgDir)) subpackagesList.push({ name: 'vfx_pbr', root: 'subpackages/vfx_pbr/' });
if (fs.existsSync(metaArtSubpkgDir)) subpackagesList.push({ name: 'meta_art', root: 'subpackages/meta_art/' });
const gameJson = {
  deviceOrientation: orientation,
  showStatusBar: false,
  subpackages: subpackagesList,
  networkTimeout: {
    request: 10000,
    connectSocket: 10000,
    uploadFile: 10000,
    downloadFile: 10000,
  },
};
fs.writeFileSync(path.join(outDir, 'game.json'), JSON.stringify(gameJson, null, 2), 'utf8');

const wxAppId = process.env.WX_APPID || 'touristappid';
const ttAppId = process.env.TT_APPID || 'testAppId';

// WeChat Mini Game project.config.json
const wxConfig = {
  description: '万法归宗 - 微信小游戏工程配置（9:16 竖屏 · 纯 IAA）',
  setting: {
    urlCheck: false,
    es6: true,
    enhance: true,
    minified: true,
  },
  compileType: 'game',
  appid: wxAppId,
  projectname: 'wanfa-guizong-wx',
};
fs.writeFileSync(path.join(outDir, 'project.config.json'), JSON.stringify(wxConfig, null, 2), 'utf8');

// Douyin Mini Game project.tt.json
const ttConfig = {
  setting: {
    urlCheck: false,
    es6: true,
    minified: true,
  },
  appid: ttAppId,
  projectname: 'wanfa-guizong-tt',
};
fs.writeFileSync(path.join(outDir, 'project.tt.json'), JSON.stringify(ttConfig, null, 2), 'utf8');

// Native Mini-Game Entry (`game.js`): boots `minigame-entry.js` directly (supports Gate 0.5 smoke test toggle)
const entryJs = isLegacyWebCompat
  ? `// Legacy web-compat stub
console.log('[WanfaGuizong] Built with --web-compat');
`
  : `// 《万法归宗》微信 / 抖音原生小游戏入口（9:16 竖屏 · 零 DOM · 纯 IAA）
// 提示：将下一行设为 true 即可在真机直接运行 Gate 0.5 Three.js r187 WebGL2 冒烟测试
// globalThis.__WANFA_SMOKE_TEST__ = true;
const sdk = typeof tt !== 'undefined' ? tt : typeof wx !== 'undefined' ? wx : null;
if (sdk) {
  const host = typeof tt !== 'undefined' ? 'Douyin' : 'WeChat';
  console.log('[WanfaGuizong] Native MiniGame SDK detected:', host);
}
require('./minigame-entry.js');
`;
fs.writeFileSync(path.join(outDir, 'game.js'), entryJs, 'utf8');

// CI Forbidden-String Compliance Scanner (R2-3b) on ALL output JS files (main + subpackages)
if (!isLegacyWebCompat) {
  const jsFiles = [];
  const walkJs = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walkJs(full);
      } else if (entry.name.endsWith('.js')) {
        jsFiles.push(full);
      }
    }
  };
  walkJs(outDir);

  const violations = [];
  for (const file of jsFiles) {
    const content = fs.readFileSync(file, 'utf8');
    for (const rule of FORBIDDEN_IAA_PATTERNS) {
      if (rule.regex.test(content)) {
        violations.push(`${path.relative(outDir, file)} matched forbidden token "${rule.label}"`);
      }
    }
  }
  if (violations.length > 0) {
    console.error('🚨 [COMPLIANCE FAIL] Pure-IAA main bundle contains dormant IAP strings:');
    for (const v of violations) console.error('   -', v);
    process.exitCode = 1;
  } else {
    console.log('🛡️  Pure-IAA Compliance Scan: PASS (0 forbidden IAP strings in main bundle)');
  }
}

// Measure total bundle size vs 2.0MB v3.0 target, 2.8MB soft redline & 4MB mini-game hard limit
function dirSize(dir) {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    total += entry.isDirectory() ? dirSize(full) : fs.statSync(full).size;
  }
  return total;
}

const totalBytes = dirSize(outDir);
const vfxSubpkgBytes = fs.existsSync(vfxSubpkgDir) ? dirSize(vfxSubpkgDir) : 0;
const metaArtSubpkgBytes = fs.existsSync(metaArtSubpkgDir) ? dirSize(metaArtSubpkgDir) : 0;
const mainBytes = Math.max(0, totalBytes - vfxSubpkgBytes - metaArtSubpkgBytes);

const mainKb = (mainBytes / 1024).toFixed(2);
const mainMb = (mainBytes / (1024 * 1024)).toFixed(2);
const mainPct = ((mainBytes / HARD_LIMIT_BYTES) * 100).toFixed(2);
const subKb = (vfxSubpkgBytes / 1024).toFixed(2);
const subMb = (vfxSubpkgBytes / (1024 * 1024)).toFixed(2);
const metaKb = (metaArtSubpkgBytes / 1024).toFixed(2);
const metaMb = (metaArtSubpkgBytes / (1024 * 1024)).toFixed(2);

console.log(`✅ Built dist-minigame/ for 《万法归宗》 (${orientation}, ${isLegacyWebCompat ? 'web-compat' : 'native-zero-dom'})!`);
console.log(`📦 Main package size: ${mainKb} KB (${mainMb} MB, ${mainPct}% of 4MB WeChat/Douyin main package limit)`);
if (vfxSubpkgBytes > 0) {
  console.log(`🎨 Subpackage [vfx_pbr]: ${subKb} KB (${subMb} MB, loaded on demand)`);
}
if (metaArtSubpkgBytes > 0) {
  console.log(`🐉 Subpackage [meta_art]: ${metaKb} KB (${metaMb} MB, loaded on demand)`);
}

if (mainBytes > HARD_LIMIT_BYTES) {
  console.error(
    `🚨 [CRITICAL] Main package size (${mainMb} MB) EXCEEDS 4.00 MB WeChat/Douyin hard main-package limit!`
  );
  process.exitCode = 1;
} else if (mainBytes > SOFT_BUDGET_BYTES) {
  console.warn(
    `⚠️ [WARNING] Main package size (${mainMb} MB) exceeds 2.80 MB soft redline.`
  );
} else if (mainBytes > TARGET_BUDGET_BYTES) {
  console.warn(
    `ℹ️ [INFO] Main package size (${mainMb} MB) is within 2.80 MB soft redline, above 2.00 MB fast-open goal.`
  );
} else {
  console.log(`🚀 Fast-open budget met: ${mainMb} MB <= 2.00 MB v3.0 goal!`);
}
