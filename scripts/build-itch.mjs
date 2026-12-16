import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const distDir = path.join(root, 'dist');
const outDir = path.join(root, 'dist-itch');
const zipPath = path.join(outDir, 'wanfa-guizong-html5.zip');

const MAX_ITCH_FILES = 1000;
const MAX_RECOMMENDED_ZIP_MB = 50;

function listFilesRecursive(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

if (!fs.existsSync(distDir)) {
  console.error('[build-itch] dist/ not found. Run `npm run build` first.');
  process.exit(1);
}

const indexHtmlPath = path.join(distDir, 'index.html');
if (!fs.existsSync(indexHtmlPath)) {
  console.error('[build-itch] dist/index.html is missing.');
  process.exit(1);
}

const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');
if (/\b(?:src|href)=["']\/(?!\/)/.test(indexHtml)) {
  console.error(
    '[build-itch] Absolute root-path asset detected in dist/index.html! Ensure vite.config.ts sets `base: "./"`.'
  );
  process.exit(1);
}

const allFiles = listFilesRecursive(distDir);
if (allFiles.length > MAX_ITCH_FILES) {
  console.error(
    `[build-itch] File count ${allFiles.length} exceeds itch.io HTML5 limit (${MAX_ITCH_FILES}).`
  );
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
if (fs.existsSync(zipPath)) {
  fs.rmSync(zipPath, { force: true });
}

// Create ZIP with index.html directly at archive root (critical for itch.io HTML5 embeds)
if (process.platform === 'win32') {
  const psScript = `
    $ErrorActionPreference = 'Stop'
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $src = '${distDir.replace(/'/g, "''")}'
    $dst = '${zipPath.replace(/'/g, "''")}'
    [System.IO.Compression.ZipFile]::CreateFromDirectory($src, $dst, [System.IO.Compression.CompressionLevel]::Optimal, $false)
  `;
  execFileSync('powershell', ['-NoProfile', '-Command', psScript], { stdio: 'inherit' });
} else {
  execFileSync('zip', ['-r', '-9', zipPath, '.'], { cwd: distDir, stdio: 'inherit' });
}

const zipSizeBytes = fs.statSync(zipPath).size;
const zipSizeMb = zipSizeBytes / (1024 * 1024);
const telemetryUrl = (process.env.VITE_TELEMETRY_ENDPOINT || '').trim();
const gifCoverPath = path.join(outDir, 'cover_630x500.gif');
const gifExists = fs.existsSync(gifCoverPath);
const gifSizeMb = gifExists ? fs.statSync(gifCoverPath).size / (1024 * 1024) : 0;

console.log('');
console.log('=== itch.io HTML5 Package Ready ===');
console.log(`Output ZIP : ${zipPath}`);
console.log(`Files      : ${allFiles.length} / ${MAX_ITCH_FILES} max`);
console.log(`ZIP Size   : ${zipSizeMb.toFixed(2)} MB (limit: 500 MB, target <= ${MAX_RECOMMENDED_ZIP_MB} MB)`);
console.log(`Telemetry  : ${telemetryUrl ? `ENABLED (${telemetryUrl})` : 'OFFLINE-SAFE (set VITE_TELEMETRY_ENDPOINT to bake in Cloudflare Worker URL)'}`);
console.log(
  `GIF Cover  : ${
    gifExists
      ? `${gifCoverPath} (${gifSizeMb.toFixed(2)} MB${gifSizeMb <= 3.0 ? ' <= 3 MB OK' : ' WARNING > 3 MB!'})`
      : 'Not generated yet (run python scripts/capture-itch-gif.py)'
  }`
);
console.log('Root Check : index.html at archive root + relative "./" paths OK');
