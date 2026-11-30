import { isGreen, runVitest } from './evaluate.ts';
import { challengePath, createEvalDir, removeEvalDirs } from './workspace.ts';

export type ChallengeCheck = { challenge: string; hiddenTotal: number; flawedFailures: number; problems: string[] };

/**
 * Proves a challenge is fair and useful before any agent runs:
 * - the reference solution passes every hidden and acceptance test,
 * - a plausible but wrong solution passes the acceptance tests and fails hidden tests,
 * - the empty stub passes nothing.
 */
export async function checkChallenge(challenge: string): Promise<ChallengeCheck> {
  // The process id keeps two bench processes from checking in the same folder at the same time.
  const id = `check-${process.pid}-${challenge}`;
  const suite = (solution: string, tests: string) =>
    runVitest(createEvalDir(id, `${solution.replace('/', '-')}-${tests}`, challengePath(challenge, solution), challengePath(challenge, tests)));

  const [refHidden, refAcceptance, flawedHidden, flawedAcceptance, stubHidden] = await Promise.all([
    suite('reference', 'hidden'),
    suite('reference', 'acceptance'),
    suite('flawed', 'hidden'),
    suite('flawed', 'acceptance'),
    suite('template/src', 'hidden'),
  ]);
  removeEvalDirs(id);

  const problems: string[] = [];
  if (!isGreen(refHidden)) problems.push(`reference fails hidden tests: ${refHidden.failedTests.join('; ') || 'load error'}`);
  if (!isGreen(refAcceptance)) problems.push(`reference fails acceptance tests: ${refAcceptance.failedTests.join('; ') || 'load error'}`);
  if (flawedHidden.loadError || flawedHidden.failed === 0) problems.push('flawed solution is not caught by hidden tests');
  if (!isGreen(flawedAcceptance)) problems.push('acceptance tests catch the flawed solution (they should only cover the basics)');
  if (stubHidden.passed > 0) problems.push(`empty stub passes ${stubHidden.passed} hidden tests`);

  return { challenge, hiddenTotal: refHidden.total, flawedFailures: flawedHidden.failed, problems };
}
