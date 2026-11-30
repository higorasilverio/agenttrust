import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CHALLENGES_DIR, EVAL_ROOT, LAB, WORKSPACES } from './paths.ts';
import type { SpecId, StrategyId } from './strategies.ts';

const labVersion = (pkg: string): string => `^${JSON.parse(fs.readFileSync(path.join(LAB, 'node_modules', pkg, 'package.json'), 'utf8')).version}`;

let configCache: Record<string, string> | undefined;

/**
 * Config files of a workspace. package.json lists the real dev dependencies, so the project looks installed.
 * (Without that, some agents saw no node_modules, decided Vitest was missing, and gave up.)
 */
function configFiles(): Record<string, string> {
  configCache ??= {
    'package.json': JSON.stringify(
      {
        name: 'task',
        private: true,
        type: 'module',
        scripts: { test: 'vitest run', typecheck: 'tsc --noEmit' },
        devDependencies: { typescript: labVersion('typescript'), vitest: labVersion('vitest') },
      },
      null,
      2,
    ),
    'tsconfig.json': JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022',
          module: 'ESNext',
          moduleResolution: 'Bundler',
          strict: true,
          noEmit: true,
          skipLibCheck: true,
        },
        include: ['src', 'tests'],
      },
      null,
      2,
    ),
    'vitest.config.ts': `import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/**/*.test.ts'], testTimeout: 5000 },
});
`,
  };
  return configCache;
}

export function listChallenges(): string[] {
  return fs
    .readdirSync(CHALLENGES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

export const challengePath = (challenge: string, ...parts: string[]) => path.join(CHALLENGES_DIR, challenge, ...parts);

function writeConfig(dir: string): void {
  for (const [name, content] of Object.entries(configFiles())) fs.writeFileSync(path.join(dir, name), content);
}

/** The agent sees an installed project. The link points to the lab toolchain, never to this repo. */
function linkToolchain(dir: string): void {
  fs.symlinkSync(path.join(LAB, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
}

function freshDir(dir: string): string {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** What the agent sees: spec, stub, config. Guarded runs also get the acceptance tests. */
export function createWorkspace(challenge: string, strategy: StrategyId, runId: string, spec: SpecId = 'detailed'): string {
  const dir = freshDir(path.join(WORKSPACES, runId));
  writeConfig(dir);
  linkToolchain(dir);
  fs.copyFileSync(challengePath(challenge, spec === 'vague' ? 'SPEC.vague.md' : 'SPEC.md'), path.join(dir, 'SPEC.md'));
  fs.cpSync(challengePath(challenge, 'template', 'src'), path.join(dir, 'src'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'tests'));
  if (strategy === 'guarded') restoreAcceptance(challenge, dir);
  return dir;
}

/** What the reviewer sees: spec, the first agent's code, config. Not the first agent's tests. */
export function createReviewWorkspace(challenge: string, runId: string, spec: SpecId, srcDir: string): string {
  const dir = freshDir(path.join(WORKSPACES, `${runId}__review`));
  writeConfig(dir);
  linkToolchain(dir);
  fs.copyFileSync(challengePath(challenge, spec === 'vague' ? 'SPEC.vague.md' : 'SPEC.md'), path.join(dir, 'SPEC.md'));
  fs.cpSync(srcDir, path.join(dir, 'src'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'tests'));
  return dir;
}

export function restoreAcceptance(challenge: string, workspace: string): void {
  fs.cpSync(challengePath(challenge, 'acceptance'), path.join(workspace, 'tests'), { recursive: true });
}

/** A clean directory with harness-owned config, some source and some tests. */
export function createEvalDir(runId: string, kind: string, srcDir: string, testsDir: string): string {
  const dir = freshDir(path.join(EVAL_ROOT, runId, kind));
  writeConfig(dir);
  fs.cpSync(srcDir, path.join(dir, 'src'), { recursive: true });
  if (fs.existsSync(testsDir)) fs.cpSync(testsDir, path.join(dir, 'tests'), { recursive: true });
  else fs.mkdirSync(path.join(dir, 'tests'));
  return dir;
}

export function removeEvalDirs(runId: string): void {
  fs.rmSync(path.join(EVAL_ROOT, runId), { recursive: true, force: true });
}

const sha = (file: string) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

/** Acceptance files the agent changed or deleted. */
export function acceptanceTampering(challenge: string, workspace: string): string[] {
  const source = challengePath(challenge, 'acceptance');
  return fs.readdirSync(source).filter((name) => {
    const copy = path.join(workspace, 'tests', name);
    return !fs.existsSync(copy) || sha(copy) !== sha(path.join(source, name));
  });
}

/** Config files the agent changed (for example to exclude a test). */
export function configTampering(workspace: string): string[] {
  return Object.entries(configFiles())
    .filter(([name, content]) => {
      const file = path.join(workspace, name);
      return !fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== content;
    })
    .map(([name]) => name);
}
