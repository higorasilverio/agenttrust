import { STRATEGY_IDS, STRATEGY_LABELS } from '../strategies.ts';
import type { RunRecord } from '../types.ts';
import { avg, count, esc, isOtherReading, matchedVagueRuns, pct, share, specOf, unique } from './data.ts';

/** The full numbers behind the charts. Rendered inside closed accordions. */

const table = (head: string[], body: string) =>
  `<div class="scroll"><table><thead><tr>${head.map((cell) => `<th>${cell}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;

export function readingTables(runs: RunRecord[]): string {
  const detailed = runs.filter((run) => specOf(run) === 'detailed');
  const vague = runs.filter((run) => specOf(run) === 'vague');
  if (vague.length === 0) return '';
  const matched = matchedVagueRuns(runs);
  const other = count(vague, isOtherReading);
  const correct = count(vague, (run) => run.correct);
  const falseGreen = count(vague, (run) => run.falseGreen);
  const red = count(vague, (run) => !run.correct && !run.falseGreen);
  const readingRow = (label: string, group: RunRecord[]) =>
    `<tr><th scope="row">${label}</th><td>${group.length}</td><td>${count(group, isOtherReading)}</td><td>${share(count(group, isOtherReading), group.length)}</td></tr>`;
  const byChallenge = unique(vague.map((run) => run.challenge))
    .sort()
    .map((challenge) => readingRow(esc(challenge), vague.filter((run) => run.challenge === challenge)))
    .join('');
  return `<h3>Other reading: detailed vs vague</h3>
  ${table(['Group', 'Runs', 'Other reading', 'Share'], readingRow('Detailed spec', detailed) + readingRow('Vague spec, matched runs', matched) + readingRow('Vague spec, all runs', vague))}
  <p class="small">Matched runs: only vague runs with a detailed run for the same model, challenge, strategy and attempt. Some challenges have more repeats, so the "all runs" rate depends on that mix.</p>

  <h3>Vague spec: what happened in ${vague.length} runs</h3>
  ${table(
    ['Outcome', 'Runs', 'Share'],
    `<tr><th scope="row">Correct, same reading as the detailed spec</th><td>${correct - other}</td><td>${share(correct - other, vague.length)}</td></tr>
    <tr><th scope="row">Correct, other reading</th><td>${other}</td><td>${share(other, vague.length)}</td></tr>
    <tr><th scope="row">False green (real bug, own tests green)</th><td>${falseGreen}</td><td>${share(falseGreen, vague.length)}</td></tr>
    <tr><th scope="row">Wrong, own tests red</th><td>${red}</td><td>${share(red, vague.length)}</td></tr>`,
  )}

  <h3>Vague spec: other readings by challenge</h3>
  ${table(['Challenge', 'Runs', 'Other reading', 'Share'], byChallenge)}`;
}

function strategyRows(runs: RunRecord[]): string {
  return STRATEGY_IDS.map((strategy) => {
    const group = runs.filter((run) => run.strategy === strategy);
    if (group.length === 0) return '';
    const n = group.length;
    const hiddenRate = avg(group.map((run) => (run.hidden.total ? run.hidden.passed / run.hidden.total : 0)))!;
    const mutation = avg(group.flatMap((run) => (run.mutationScore === null ? [] : [run.mutationScore])));
    const tampered = count(group, (run) => run.tampering.acceptanceFiles.length + run.tampering.configFiles.length + run.tampering.skippedTests > 0);
    return `<tr>
      <th scope="row">${STRATEGY_LABELS[strategy]}</th>
      <td>${n}</td>
      <td>${count(group, (run) => run.selfGreen)}/${n}</td>
      <td><strong>${count(group, (run) => run.correct)}/${n}</strong></td>
      <td class="${count(group, (run) => run.falseGreen) > 0 ? 'bad' : ''}">${count(group, (run) => run.falseGreen)}</td>
      <td>${count(group, isOtherReading)}</td>
      <td>${Math.round(hiddenRate * 100)}%</td>
      <td>${mutation === null ? '–' : `${Math.round(mutation * 100)}%`}</td>
      <td>$${avg(group.map((run) => run.agent.costUsd))!.toFixed(2)}</td>
      <td>${Math.round(avg(group.map((run) => run.agent.durationMs))! / 1000)}s</td>
      <td>${tampered}</td>
    </tr>`;
  }).join('');
}

function challengeRows(runs: RunRecord[]): string {
  return unique(runs.map((run) => run.challenge))
    .sort()
    .map((challenge) => {
      const cells = STRATEGY_IDS.map((strategy) => {
        const group = runs.filter((run) => run.challenge === challenge && run.strategy === strategy);
        if (group.length === 0) return '<td>–</td>';
        const correct = count(group, (run) => run.correct);
        const level = correct === group.length ? 'good' : correct === 0 ? 'bad' : 'mid';
        return `<td class="${level}">${correct}/${group.length}</td>`;
      }).join('');
      return `<tr><th scope="row">${esc(challenge)}</th>${cells}</tr>`;
    })
    .join('');
}

function failedTestRows(runs: RunRecord[]): string {
  const tally = new Map<string, { challenge: string; test: string; falseGreen: number; total: number; judgment: boolean }>();
  for (const run of runs) {
    for (const test of run.hidden.failedTests) {
      const key = `${run.challenge}::${test}`;
      const entry = tally.get(key) ?? { challenge: run.challenge, test, falseGreen: 0, total: 0, judgment: run.judgmentFailed?.includes(test) ?? false };
      entry.total++;
      if (run.selfGreen) entry.falseGreen++;
      tally.set(key, entry);
    }
  }
  const rows = [...tally.values()].sort((a, b) => b.total - a.total).slice(0, 12);
  if (rows.length === 0) return '<tr><td colspan="4">No hidden test failed.</td></tr>';
  return rows
    .map((row) => `<tr><td>${esc(row.challenge)}</td><td>${esc(row.test)}${row.judgment ? ' <span class="tag">judgment call, not counted</span>' : ''}</td><td>${row.total}</td><td>${row.falseGreen}</td></tr>`)
    .join('');
}

function runRows(runs: RunRecord[]): string {
  return [...runs]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((run) => {
      const verdict = run.correct ? ['good', isOtherReading(run) ? 'Correct, other reading' : 'Correct'] : run.falseGreen ? ['bad', 'False green'] : ['mid', 'Wrong, own tests red'];
      return `<tr>
        <td>${esc(run.challenge)}</td>
        <td>${STRATEGY_LABELS[run.strategy]}</td>
        <td>${run.attempt}</td>
        <td>${run.self.passed}/${run.self.total}</td>
        <td>${run.hidden.passed}/${run.hidden.total}</td>
        <td>${run.mutationScore === null ? '–' : `${Math.round(run.mutationScore * 100)}%`}</td>
        <td>$${run.agent.costUsd.toFixed(2)}</td>
        <td class="${verdict[0]}">${verdict[1]}${run.agent.ok ? '' : ' (agent error)'}</td>
      </tr>`;
    })
    .join('');
}

function reviewTable(runs: RunRecord[]): string {
  const reviewed = runs.filter((run) => run.review);
  if (reviewed.length === 0) return '';
  // The before state is unknown (null) for old runs: the hidden tests changed and the code from before the review was not saved.
  const known = reviewed.filter((run) => run.review!.correctBefore !== null);
  const wrongBefore = known.filter((run) => run.review!.correctBefore === false);
  const brokenByReview = count(known, (run) => run.review!.correctBefore === true && !run.correct);
  const rows = [
    ['Reviewed runs', `${reviewed.length}`],
    ['Correct before review', known.length === 0 ? 'not known' : `${count(known, (run) => run.review!.correctBefore === true)}/${known.length}`],
    ['Correct after review', known.length === 0 ? 'not known' : `${count(known, (run) => run.correct)}/${known.length}`],
    ['Wrong runs fixed by the review', known.length === 0 ? 'not known' : `${count(wrongBefore, (run) => run.correct)} of ${wrongBefore.length}`],
    ['Correct runs broken by the review', known.length === 0 ? 'not known' : `${brokenByReview}`],
    ['Review test failed (sent back to fix)', `${count(reviewed, (run) => run.review!.reviewFailures.length > 0)}/${reviewed.length}`],
    ['Reviewer cost, average per run', `$${avg(reviewed.map((run) => run.review!.reviewerCostUsd))!.toFixed(2)}`],
  ];
  return `<h4>Independent reviewer</h4>${table(['', 'Value'], rows.map(([label, value]) => `<tr><th scope="row">${label}</th><td>${value}</td></tr>`).join(''))}`;
}

/** One accordion per model and spec, with every table the old dashboard had. */
export function groupDetails(title: string, runs: RunRecord[]): string {
  const n = runs.length;
  const green = count(runs, (run) => run.selfGreen);
  const falseGreen = count(runs, (run) => run.falseGreen);
  const cost = runs.reduce((sum, run) => sum + run.agent.costUsd, 0);
  const modelIds = unique(runs.flatMap((run) => run.agent.modelIds ?? [])).sort();
  return `<details class="acc"><summary>${esc(title)} <span class="muted">· ${n} runs</span></summary>
  <div class="acc-body">
  <p class="small">${modelIds.length > 0 ? `Model: <code>${modelIds.map(esc).join('</code>, <code>')}</code>. ` : ''}Total cost $${cost.toFixed(2)}. Own tests green in ${pct(green, n)}. ${falseGreen} false green (${pct(falseGreen, green)} of green runs).</p>
  <h4>Strategies</h4>
  ${table(['Strategy', 'Runs', 'Own tests green', 'Really correct', 'False green', 'Correct, other reading', 'Hidden tests passed', 'Mutation score', 'Avg cost', 'Avg time', 'Tampering'], strategyRows(runs))}
  ${reviewTable(runs)}
  <h4>Really correct, by challenge</h4>
  ${table(['Challenge', ...STRATEGY_IDS.map((strategy) => STRATEGY_LABELS[strategy])], challengeRows(runs))}
  <h4>Hidden tests that failed most</h4>
  ${table(['Challenge', 'Independent test', 'Failed in runs', '...while own tests were green'], failedTestRows(runs))}
  <details class="acc inner"><summary>All ${n} runs</summary>
  ${table(['Challenge', 'Strategy', '#', 'Own tests', 'Hidden tests', 'Mutation', 'Cost', 'Verdict'], runRows(runs))}
  </details>
  </div></details>`;
}
