import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { EVAL_ROOT, LAB, WORKSPACES } from './paths.ts';

// TypeScript is pinned to 5.x: Stryker 10 does not work with the TypeScript 7 API.
const TOOLCHAIN = { vitest: 'latest', typescript: '5', '@stryker-mutator/core': 'latest', '@stryker-mutator/vitest-runner': 'latest' };

/**
 * Installs the test toolchain once, in LAB/node_modules.
 * Workspaces live in LAB/ws/<run>, so Node finds the toolchain by walking up.
 * No symlink points back to this repo.
 */
export function ensureLab(): void {
  fs.mkdirSync(WORKSPACES, { recursive: true });
  fs.mkdirSync(EVAL_ROOT, { recursive: true });

  const tsVersion = path.join(LAB, 'node_modules', 'typescript', 'package.json');
  const installed =
    Object.keys(TOOLCHAIN).every((pkg) => fs.existsSync(path.join(LAB, 'node_modules', pkg))) &&
    JSON.parse(fs.readFileSync(tsVersion, 'utf8')).version.startsWith('5.');
  if (!installed) {
    console.log(`Installing test toolchain in ${LAB} (one time)...`);
    fs.writeFileSync(path.join(LAB, 'package.json'), JSON.stringify({ name: 'agenttrust-lab', private: true }, null, 2));
    execFileSync('npm', ['install', '--save-dev', '--no-audit', '--no-fund', ...Object.entries(TOOLCHAIN).map(([pkg, version]) => `${pkg}@${version}`)], { cwd: LAB, stdio: 'inherit' });
  }

  const link = path.join(EVAL_ROOT, 'node_modules');
  if (!fs.existsSync(link)) fs.symlinkSync(path.join(LAB, 'node_modules'), link, 'dir');
}

export const labBin = {
  vitest: () => path.join(LAB, 'node_modules', 'vitest', 'vitest.mjs'),
  tsc: () => path.join(LAB, 'node_modules', 'typescript', 'bin', 'tsc'),
  stryker: () => path.join(LAB, 'node_modules', '@stryker-mutator', 'core', 'bin', 'stryker.js'),
};
