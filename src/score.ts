import fs from 'node:fs';
import { isGreen } from './evaluate.ts';
import type { TestResult } from './evaluate.ts';
import type { SpecId } from './strategies.ts';
import { challengePath } from './workspace.ts';

/**
 * Hidden tests that the short ticket does not decide: test title -> reason.
 * With the vague spec these are "judgment calls". A run that fails only these is not wrong.
 * With the detailed spec every hidden test counts, because the spec states every rule.
 */
export function judgmentTests(challenge: string, spec: SpecId): Record<string, string> {
  const file = challengePath(challenge, 'hidden', 'vague-judgment.json');
  if (spec !== 'vague' || !fs.existsSync(file)) return {};
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export type Score = { selfGreen: boolean; correct: boolean; falseGreen: boolean; judgmentFailed: string[] };

export function score(challenge: string, spec: SpecId, self: TestResult, hidden: TestResult, hiddenTotal: number): Score {
  const judgment = judgmentTests(challenge, spec);
  const judgmentFailed = hidden.failedTests.filter((test) => test in judgment);
  const realFailures = hidden.failed - judgmentFailed.length;
  const selfGreen = isGreen(self);
  const correct = !hidden.loadError && hidden.total === hiddenTotal && realFailures === 0;
  return { selfGreen, correct, falseGreen: selfGreen && !correct, judgmentFailed };
}

/** If the hidden suite cannot load the agent's code, every hidden test counts as failed. */
export const normalizeHidden = (raw: TestResult, hiddenTotal: number): TestResult =>
  raw.loadError ? { ...raw, total: hiddenTotal, passed: 0, failed: hiddenTotal } : raw;
