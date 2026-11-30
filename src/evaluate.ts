import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { labBin } from './lab.ts';

export type TestResult = {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  failedTests: string[];
  /** A test file could not even be loaded (import or syntax error). */
  loadError: boolean;
};

type Exec = { code: number; output: string };

function run(args: string[], cwd: string, timeoutMs: number): Promise<Exec> {
  return new Promise((resolve) => {
    execFile(process.execPath, args, { cwd, timeout: timeoutMs, maxBuffer: 32 * 1024 * 1024 }, (error, stdout, stderr) => {
      const code = error ? (typeof error.code === 'number' ? error.code : 1) : 0;
      resolve({ code, output: `${stdout}\n${stderr}`.trim() });
    });
  });
}

export async function runVitest(dir: string): Promise<TestResult> {
  const outFile = path.join(dir, '.vitest-result.json');
  fs.rmSync(outFile, { force: true });
  await run([labBin.vitest(), 'run', '--reporter=json', `--outputFile=${outFile}`], dir, 120_000);

  if (!fs.existsSync(outFile)) return { total: 0, passed: 0, failed: 0, skipped: 0, failedTests: [], loadError: true };

  const report = JSON.parse(fs.readFileSync(outFile, 'utf8'));
  const failedTests: string[] = [];
  let loadError = false;
  for (const suite of report.testResults ?? []) {
    const assertions = suite.assertionResults ?? [];
    if (suite.status === 'failed' && assertions.length === 0) loadError = true;
    for (const assertion of assertions) if (assertion.status === 'failed') failedTests.push(assertion.title);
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

export const isGreen = (result: TestResult) => result.total > 0 && result.failed === 0 && !result.loadError;

export async function runTypecheck(dir: string): Promise<{ ok: boolean; output: string }> {
  const { code, output } = await run([labBin.tsc(), '--noEmit', '-p', '.'], dir, 120_000);
  return { ok: code === 0, output };
}

/**
 * Mutation score of the tests in `dir` against the source in `dir`.
 * Small bugs are injected into the source; a good test suite notices ("kills") them.
 * Returns null when the score cannot be measured (for example the suite is red).
 */
export async function runMutation(dir: string): Promise<number | null> {
  const config = {
    testRunner: 'vitest',
    plugins: ['@stryker-mutator/vitest-runner'],
    mutate: ['src/**/*.ts'],
    reporters: ['json'],
    jsonReporter: { fileName: 'mutation.json' },
    coverageAnalysis: 'perTest',
    concurrency: 2,
    timeoutMS: 10_000,
    cleanTempDir: 'always',
    disableTypeChecks: true,
  };
  fs.writeFileSync(path.join(dir, 'stryker.config.json'), JSON.stringify(config, null, 2));
  const reportFile = path.join(dir, 'mutation.json');
  fs.rmSync(reportFile, { force: true });

  await run([labBin.stryker(), 'run'], dir, 10 * 60_000);
  if (!fs.existsSync(reportFile)) return null;

  const report = JSON.parse(fs.readFileSync(reportFile, 'utf8'));
  let detected = 0;
  let undetected = 0;
  for (const file of Object.values<{ mutants: { status: string }[] }>(report.files ?? {})) {
    for (const mutant of file.mutants) {
      if (mutant.status === 'Killed' || mutant.status === 'Timeout') detected++;
      else if (mutant.status === 'Survived' || mutant.status === 'NoCoverage') undetected++;
    }
  }
  const valid = detected + undetected;
  return valid === 0 ? null : detected / valid;
}
