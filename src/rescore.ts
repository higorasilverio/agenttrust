import fs from 'node:fs';
import path from 'node:path';
import { checkChallenge } from './check.ts';
import { runVitest } from './evaluate.ts';
import { ensureLab } from './lab.ts';
import { RUNS_DIR } from './paths.ts';
import { writeReport } from './report.ts';
import { normalizeHidden, score } from './score.ts';
import type { RunRecord } from './types.ts';
import { challengePath, createEvalDir, listChallenges, removeEvalDirs } from './workspace.ts';

// Runs the current hidden tests again on the saved code of every run. No agent is called.
ensureLab();

const hiddenTotals = new Map<string, number>();
for (const challenge of listChallenges()) {
  const check = await checkChallenge(challenge);
  if (check.problems.length > 0) throw new Error(`Challenge ${challenge} is broken:\n- ${check.problems.join('\n- ')}`);
  hiddenTotals.set(challenge, check.hiddenTotal);
}

const queue = fs.readdirSync(RUNS_DIR).filter((id) => fs.existsSync(path.join(RUNS_DIR, id, 'run.json')));
let changed = 0;

async function worker(): Promise<void> {
  for (let id = queue.shift(); id; id = queue.shift()) {
    const file = path.join(RUNS_DIR, id, 'run.json');
    const record = JSON.parse(fs.readFileSync(file, 'utf8')) as RunRecord;
    const hiddenTotal = hiddenTotals.get(record.challenge)!;
    const dir = createEvalDir(`rescore-${id}`, 'hidden', path.join(RUNS_DIR, id, 'src'), challengePath(record.challenge, 'hidden'));
    const hidden = normalizeHidden(await runVitest(dir), hiddenTotal);
    removeEvalDirs(`rescore-${id}`);

    const spec = record.spec ?? 'detailed';
    const next: RunRecord = { ...record, hidden, ...score(record.challenge, spec, record.self, hidden, hiddenTotal) };
    if (record.review) {
      // The before state can only be scored again when the code from before the review was saved.
      const beforeSrc = path.join(RUNS_DIR, id, 'src-before');
      let correctBefore: boolean | null = null;
      if (fs.existsSync(beforeSrc)) {
        const beforeDir = createEvalDir(`rescore-before-${id}`, 'hidden', beforeSrc, challengePath(record.challenge, 'hidden'));
        const before = normalizeHidden(await runVitest(beforeDir), hiddenTotal);
        correctBefore = score(record.challenge, spec, record.self, before, hiddenTotal).correct;
        removeEvalDirs(`rescore-before-${id}`);
      }
      next.review = { ...record.review, correctBefore };
    }
    if (next.correct !== record.correct) {
      changed++;
      console.log(`${id}: ${record.correct ? 'correct' : 'wrong'} -> ${next.correct ? 'correct' : 'wrong'}`);
    }
    fs.writeFileSync(file, JSON.stringify(next, null, 2));
  }
}
await Promise.all(Array.from({ length: 6 }, worker));

console.log(`${changed} verdicts changed. Dashboard: ${writeReport()}`);
