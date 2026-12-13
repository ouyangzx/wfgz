import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const distDir = path.join(root, 'dist');
const outDir = path.join(root, 'dist-minigame');

const SOFT_BUDGET_BYTES = Math.round(2.8 * 1024 * 1024);
const HARD_LIMIT_BYTES = 4 * 1024 * 1024;

if (!fs.existsSync(distDir)) {
  console.error('dist/ not found. Run `npm run build` first.');
  process.exit(1);
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

// Copy compiled web bundle into dist-minigame/web
fs.cpSync(distDir, path.join(outDir, 'web'), { recursive: true });

// WeChat & Douyin shared game.json (default landscape; switchable via WANFA_ORIENTATION=portrait)
const orientation = process.env.WANFA_ORIENTATION === 'portrait' ? 'portrait' : 'landscape';
const gameJson = {
  deviceOrientation: orientation,
  showStatusBar: false,
  networkTimeout: {
    request: 10000,
    connectSocket: 10000,
    uploadFile: 10000,
    downloadFile: 10000,
  },
};
fs.writeFileSync(path.join(outDir, 'game.json'), JSON.stringify(gameJson, null, 2), 'utf8');

// WeChat Mini Game project.config.json
const wxConfig = {
  description: '万法归宗 - 微信小游戏工程配置',
  setting: {
    urlCheck: false,
    es6: true,
    enhance: true,
    minified: true,
  },
  compileType: 'game',
  appid: 'touristappid',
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
  appid: 'testAppId',
  projectname: 'wanfa-guizong-tt',
};
fs.writeFileSync(path.join(outDir, 'project.tt.json'), JSON.stringify(ttConfig, null, 2), 'utf8');

// Mini Game entry stub for 《万法归宗》
const entryJs = `// 《万法归宗》微信 / 抖音小游戏原生 Canvas 入口模板
// 说明：真机部署到微信/抖音小游戏时，推荐通过 three-platformize / weapp-adapter
// 将 src/xianxia/engine.ts 的 Three.js WebGL 主循环挂载到全局 wx.createCanvas() / tt.createCanvas()，
// 并使用 src/platform/minigame.ts 承接生命周期、低内存降档、音频恢复与激励视频。
const sdk = typeof tt !== 'undefined' ? tt : typeof wx !== 'undefined' ? wx : null;
if (sdk) {
  const host = typeof tt !== 'undefined' ? 'Douyin' : 'WeChat';
  console.log('[WanfaGuizong] MiniGame SDK detected:', host);
  if (typeof sdk.setKeepScreenOn === 'function') {
    sdk.setKeepScreenOn({ keepScreenOn: true });
  }
  if (typeof sdk.onShow === 'function') {
    sdk.onShow((opts) => {
      console.log('[WanfaGuizong] MiniGame onShow', opts?.query || {});
    });
  }
  if (typeof sdk.onMemoryWarning === 'function') {
    sdk.onMemoryWarning((res) => {
      console.warn('[WanfaGuizong] Memory warning level:', res?.level);
      sdk.triggerGC?.();
    });
  }
}
`;
fs.writeFileSync(path.join(outDir, 'game.js'), entryJs, 'utf8');

// Measure total bundle size vs 2.8MB soft redline & 4MB mini-game hard main-package limit
function dirSize(dir) {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    total += entry.isDirectory() ? dirSize(full) : fs.statSync(full).size;
  }
  return total;
}

const bytes = dirSize(outDir);
const kb = (bytes / 1024).toFixed(2);
const mb = (bytes / (1024 * 1024)).toFixed(2);
const pct = ((bytes / HARD_LIMIT_BYTES) * 100).toFixed(2);

console.log(`✅ Built dist-minigame/ for 《万法归宗》 (${orientation})!`);
console.log(`📦 Total package size: ${kb} KB (${mb} MB, ${pct}% of 4MB WeChat/Douyin main package limit)`);

if (bytes > HARD_LIMIT_BYTES) {
  console.error(
    `🚨 [CRITICAL] Package size (${mb} MB) EXCEEDS 4.00 MB WeChat/Douyin hard main-package limit! Split assets into subpackages immediately.`
  );
  process.exitCode = 1;
} else if (bytes > SOFT_BUDGET_BYTES) {
  console.warn(
    `⚠️ [WARNING] Package size (${mb} MB) exceeds 2.80 MB soft redline (DOC-03 §1.4). Move heavy textures/UI assets to subpackages before M1 submission.`
  );
}
