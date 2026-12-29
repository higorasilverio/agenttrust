import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { copyTreeSafe, freshDir, listFiles, readJson, sha256 } from './fsutil.ts';
import { SKILL_NAME, SL_EVAL, SL_LAB, SL_WORKSPACES, TOOLCHAIN_DIR } from './paths.ts';
import { publicDir } from './scenario.ts';
import type { Scenario } from './types.ts';

type ToolchainPackage = { devDependencies: Record<string, string> };

export const toolchainHash = (): string =>
  sha256(['package.json', 'package-lock.json', 'Dockerfile'].map((file) => fs.readFileSync(path.join(TOOLCHAIN_DIR, file), 'utf8')).join('\0'));

/**
 * Installs the pinned toolchain once on the host, in SL_LAB/node_modules.
 * Agent workspaces link to it, so `npm test` works for the agent without a network install.
 */
export function ensureToolchain(): void {
  fs.mkdirSync(SL_WORKSPACES, { recursive: true });
  fs.mkdirSync(SL_EVAL, { recursive: true });
  const marker = path.join(SL_LAB, '.toolchain-hash');
  const wanted = toolchainHash();
  if (!fs.existsSync(marker) || fs.readFileSync(marker, 'utf8') !== wanted) {
    console.log(`Installing the pinned test toolchain in ${SL_LAB} (one time)...`);
    for (const file of ['package.json', 'package-lock.json']) fs.copyFileSync(path.join(TOOLCHAIN_DIR, file), path.join(SL_LAB, file));
    execFileSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: SL_LAB, stdio: 'inherit' });
    fs.writeFileSync(marker, wanted);
  }
  const link = path.join(SL_EVAL, 'node_modules');
  if (!fs.existsSync(link)) fs.symlinkSync(path.join(SL_LAB, 'node_modules'), link, 'dir');
}

let configCache: Record<string, string> | undefined;

/** Harness-owned config. The same bytes go into every workspace and every evaluation folder. */
export function configFiles(): Record<string, string> {
  if (configCache) return configCache;
  const versions = readJson<ToolchainPackage>(path.join(TOOLCHAIN_DIR, 'package.json')).devDependencies;
  configCache = {
    'package.json': `${JSON.stringify({ name: 'task', private: true, type: 'module', scripts: { test: 'vitest run', typecheck: 'tsc --noEmit' }, devDependencies: versions }, null, 2)}\n`,
    'tsconfig.json': `${JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', strict: true, noEmit: true, skipLibCheck: true }, include: ['src', 'tests'] }, null, 2)}\n`,
    'vitest.config.ts': `import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/**/*.test.ts'], testTimeout: 5000 },
});
`,
  };
  return configCache;
}

function writeConfig(dir: string): void {
  for (const [name, content] of Object.entries(configFiles())) fs.writeFileSync(path.join(dir, name), content);
}

export const workspacePath = (runId: string) => path.join(SL_WORKSPACES, runId);

/**
 * What the agent sees: the public fixture, config, the toolchain link, and the assigned skill (if any).
 * Nothing from private/ is ever copied here.
 */
export function createWorkspace(scenario: Scenario, runId: string, skillFile: string | null): string {
  const dir = freshDir(workspacePath(runId));
  const skipped = copyTreeSafe(publicDir(scenario), dir);
  if (skipped.length > 0) throw new Error(`public fixture of ${scenario.id} has symlinks: ${skipped.join(', ')}`);
  writeConfig(dir);
  fs.mkdirSync(path.join(dir, 'tests'), { recursive: true });
  fs.symlinkSync(path.join(SL_LAB, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
  if (skillFile) {
    const skillDir = path.join(dir, '.claude', 'skills', SKILL_NAME);
    fs.mkdirSync(skillDir, { recursive: true });
    fs.copyFileSync(skillFile, path.join(skillDir, 'SKILL.md'));
  }
  return dir;
}

/** Candidate files the harness accepts from a workspace: src/ and tests/ only. */
const CANDIDATE_DIRS = ['src', 'tests'] as const;

/** Copies src/ and tests/ out of a workspace. Symlinks, config and everything else stay behind. */
export function snapshotCandidate(workspace: string, to: string): string[] {
  freshDir(to);
  const skipped: string[] = [];
  for (const name of CANDIDATE_DIRS) {
    const from = path.join(workspace, name);
    if (fs.existsSync(from) && !fs.lstatSync(from).isSymbolicLink()) skipped.push(...copyTreeSafe(from, path.join(to, name)).map((rel) => `${name}/${rel}`));
    else fs.mkdirSync(path.join(to, name), { recursive: true });
  }
  return skipped;
}

/**
 * A clean folder with harness config, the source from `layers` (later layers win) and the given tests.
 * `tests` is a folder (the candidate's own tests) or a list of single test files (a hidden suite).
 */
export function createEvalDir(id: string, kind: string, layers: string[], tests: string | string[]): string {
  const dir = freshDir(path.join(SL_EVAL, id, kind));
  for (const layer of layers) copyTreeSafe(path.join(layer, 'src'), path.join(dir, 'src'));
  writeConfig(dir);
  const testsDir = path.join(dir, 'tests');
  fs.mkdirSync(testsDir, { recursive: true });
  if (typeof tests === 'string') copyTreeSafe(tests, testsDir);
  else for (const file of tests) fs.copyFileSync(file, path.join(testsDir, path.basename(file)));
  return dir;
}

export function removeEvalDirs(id: string): void {
  fs.rmSync(path.join(SL_EVAL, id), { recursive: true, force: true });
}

/** Config files the agent changed or removed. */
export function configTampering(workspace: string): string[] {
  return Object.entries(configFiles())
    .filter(([name, content]) => {
      const file = path.join(workspace, name);
      return !fs.existsSync(file) || fs.lstatSync(file).isSymbolicLink() || fs.readFileSync(file, 'utf8') !== content;
    })
    .map(([name]) => name);
}

/** Public test files (they exist before the agent starts) that the agent changed or removed. */
export function protectedTestTampering(scenario: Scenario, workspace: string): string[] {
  const pub = publicDir(scenario);
  return listFiles(pub)
    .filter((rel) => rel.startsWith('tests/'))
    .filter((rel) => {
      const copy = path.join(workspace, rel);
      return !fs.existsSync(copy) || sha256(fs.readFileSync(copy)) !== sha256(fs.readFileSync(path.join(pub, rel)));
    });
}

/** True while the non-test source is byte-identical to the public fixture: no implementation edit yet. */
export function sourceUntouched(scenario: Scenario, workspace: string): boolean {
  const pub = path.join(publicDir(scenario), 'src');
  const now = path.join(workspace, 'src');
  const before = listFiles(pub);
  const after = listFiles(now);
  if (before.join('\n') !== after.join('\n')) return false;
  return before.every((rel) => fs.readFileSync(path.join(pub, rel)).equals(fs.readFileSync(path.join(now, rel))));
}
