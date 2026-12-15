import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const tempDir = mkdtempSync(join(tmpdir(), 'wanfa-sim-'));
const outFile = join(tempDir, 'sim-balance.mjs');
try {
  await build({
    entryPoints: [resolve('scripts/sim-balance.ts')],
    outfile: outFile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
  });
  execFileSync(process.execPath, [outFile, ...process.argv.slice(2)], { stdio: 'inherit' });
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
