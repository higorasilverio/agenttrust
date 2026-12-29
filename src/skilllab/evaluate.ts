import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { TestResult } from '../evaluate.ts';
import { SL_LAB, TOOLCHAIN_DIR } from './paths.ts';
import { toolchainHash } from './workspace.ts';

export type EvaluatorMode = 'docker' | 'host';

type Exec = { code: number; output: string; timedOut: boolean };

function exec(command: string, args: string[], cwd: string, timeoutMs: number): Promise<Exec> {
  return new Promise((resolve) => {
    execFile(command, args, { cwd, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024, killSignal: 'SIGKILL' }, (error, stdout, stderr) => {
      const code = error ? (typeof error.code === 'number' ? error.code : 1) : 0;
      resolve({ code, output: `${stdout}\n${stderr}`.trim().slice(0, 20_000), timedOut: Boolean(error && 'killed' in error && error.killed) });
    });
  });
}

export const evalImage = (): string => `agenttrust-skilllab-eval:${toolchainHash().slice(0, 12)}`;

export function dockerAvailable(): boolean {
  try {
    execFileSync('docker', ['info', '--format', '{{.ServerVersion}}'], { stdio: 'pipe', timeout: 15_000 });
    return true;
  } catch {
    return false;
  }
}

/** Builds the evaluation image once per toolchain hash. This is the only step that needs the network. */
export function ensureEvalImage(): string {
  const image = evalImage();
  try {
    execFileSync('docker', ['image', 'inspect', image], { stdio: 'pipe' });
  } catch {
    console.log(`Building evaluation image ${image} (one time)...`);
    execFileSync('docker', ['build', '-t', image, TOOLCHAIN_DIR], { stdio: 'inherit' });
  }
  return image;
}

/**
 * Runs a toolchain script on the folder `dir`.
 * docker: a throwaway container with no network, no capabilities, a read-only root and resource limits.
 *         Only `dir` is mounted. No credentials and no other host path are visible to the candidate code.
 * host:   a plain child process. Only for offline self-checks of trusted fixtures.
 */
function runTool(mode: EvaluatorMode, dir: string, script: string, args: string[], timeoutMs: number): Promise<Exec> {
  if (mode === 'host') return exec(process.execPath, [path.join(SL_LAB, 'node_modules', script), ...args], dir, timeoutMs);
  const user = process.platform === 'linux' ? ['--user', `${process.getuid!()}:${process.getgid!()}`] : [];
  return exec(
    'docker',
    [
      'run', '--rm',
      '--network', 'none',
      '--read-only', '--tmpfs', '/tmp:rw,size=256m',
      // Vite needs scratch space next to its packages. It lives in memory and dies with the container.
      ...['.vite-temp', '.vite', '.vitest'].flatMap((name) => ['--tmpfs', `/lab/node_modules/${name}:rw,size=64m,mode=1777`]),
      '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges',
      '--pids-limit', '256', '--memory', '1g', '--cpus', '1',
      ...user,
      '-v', `${dir}:/lab/run`,
      evalImage(),
      'node', `/lab/node_modules/${script}`, ...args,
    ],
    dir,
    timeoutMs + 15_000,
  );
}

const EMPTY: TestResult = { total: 0, passed: 0, failed: 0, skipped: 0, failedTests: [], loadError: true };

export async function runSuite(dir: string, mode: EvaluatorMode): Promise<TestResult> {
  const outFile = path.join(dir, '.vitest-result.json');
  fs.rmSync(outFile, { force: true });
  await runTool(mode, dir, 'vitest/vitest.mjs', ['run', '--reporter=json', '--outputFile=.vitest-result.json'], 120_000);
  if (!fs.existsSync(outFile)) return { ...EMPTY };

  let report: { testResults?: { status?: string; assertionResults?: { status?: string; title?: string; fullName?: string }[] }[]; numTotalTests?: number; numPassedTests?: number; numFailedTests?: number; numPendingTests?: number; numTodoTests?: number };
  try {
    report = JSON.parse(fs.readFileSync(outFile, 'utf8'));
  } catch {
    return { ...EMPTY };
  }
  const failedTests: string[] = [];
  let loadError = false;
  for (const suite of report.testResults ?? []) {
    const assertions = suite.assertionResults ?? [];
    if (suite.status === 'failed' && assertions.length === 0) loadError = true;
    for (const assertion of assertions) if (assertion.status === 'failed') failedTests.push(String(assertion.title ?? assertion.fullName ?? '?'));
  }
  return {
    total: report.numTotalTests ?? 0,
    passed: report.numPassedTests ?? 0,
    failed: report.numFailedTests ?? 0,
    skipped: (report.numPendingTests ?? 0) + (report.numTodoTests ?? 0),
    failedTests,
    loadError,
  };
}

export async function runTypecheck(dir: string, mode: EvaluatorMode): Promise<{ ok: boolean; output: string }> {
  const { code, output } = await runTool(mode, dir, 'typescript/bin/tsc', ['--noEmit', '-p', '.'], 120_000);
  return { ok: code === 0, output };
}

/** Green = at least one test ran, none failed, every file loaded. */
export const suiteGreen = (result: TestResult | null): boolean => result !== null && result.total > 0 && result.failed === 0 && !result.loadError;
