import fs from 'node:fs';
import path from 'node:path';
import { RUNS_DIR } from '../paths.ts';
import type { RunRecord } from '../types.ts';

export function loadRuns(): RunRecord[] {
  if (!fs.existsSync(RUNS_DIR)) return [];
  return fs
    .readdirSync(RUNS_DIR)
    .map((id) => path.join(RUNS_DIR, id, 'run.json'))
    .filter((file) => fs.existsSync(file))
    .map((file) => JSON.parse(fs.readFileSync(file, 'utf8')) as RunRecord);
}

export const esc = (text: string) => text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!);
export const pct = (part: number, whole: number) => (whole === 0 ? '–' : `${Math.round((part / whole) * 100)}%`);
export const share = (part: number, whole: number) => (whole === 0 ? '–' : `${((part / whole) * 100).toFixed(1)}%`);
export const avg = (numbers: number[]) => (numbers.length === 0 ? null : numbers.reduce((sum, n) => sum + n, 0) / numbers.length);
export const count = (runs: RunRecord[], test: (run: RunRecord) => boolean) => runs.filter(test).length;
export const specOf = (run: RunRecord) => run.spec ?? 'detailed';
/** Correct, but the run fails one or more judgment-call tests: a valid reading that is not the one in the detailed spec. */
export const isOtherReading = (run: RunRecord) => run.correct && (run.judgmentFailed?.length ?? 0) > 0;

export const VERDICTS = ['same', 'other', 'falseGreen', 'red'] as const;
export type Verdict = (typeof VERDICTS)[number];

export const VERDICT_LABELS: Record<Verdict, string> = {
  same: 'Correct, as we meant it',
  other: 'Correct, but another reading',
  falseGreen: 'Real bug, tests green',
  red: 'Wrong, own tests red',
};

export function verdictOf(run: RunRecord): Verdict {
  if (run.correct) return isOtherReading(run) ? 'other' : 'same';
  return run.falseGreen ? 'falseGreen' : 'red';
}

/**
 * Vague runs that have a detailed run with the same model, challenge, strategy and attempt number.
 * The full vague set repeats some challenges more often, so its rate depends on that mix. This subset does not.
 */
export function matchedVagueRuns(runs: RunRecord[]): RunRecord[] {
  const cell = (run: RunRecord) => [run.model, run.challenge, run.strategy, run.attempt].join('|');
  const detailed = new Set(runs.filter((run) => specOf(run) === 'detailed').map(cell));
  return runs.filter((run) => specOf(run) === 'vague' && detailed.has(cell(run)));
}

export const unique = <T>(items: T[]) => [...new Set(items)];
