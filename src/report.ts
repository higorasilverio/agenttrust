import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RESULTS_DIR, RUNS_DIR } from './paths.ts';
import { STRATEGY_IDS, STRATEGY_LABELS } from './strategies.ts';
import type { RunRecord } from './types.ts';

function loadRuns(): RunRecord[] {
  if (!fs.existsSync(RUNS_DIR)) return [];
  return fs
    .readdirSync(RUNS_DIR)
    .map((id) => path.join(RUNS_DIR, id, 'run.json'))
    .filter((file) => fs.existsSync(file))
    .map((file) => JSON.parse(fs.readFileSync(file, 'utf8')) as RunRecord);
}

const esc = (text: string) => text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!);
const pct = (part: number, whole: number) => (whole === 0 ? '–' : `${Math.round((part / whole) * 100)}%`);
const avg = (numbers: number[]) => (numbers.length === 0 ? null : numbers.reduce((sum, n) => sum + n, 0) / numbers.length);
const count = (runs: RunRecord[], test: (run: RunRecord) => boolean) => runs.filter(test).length;
const specOf = (run: RunRecord) => run.spec ?? 'detailed';
/** Correct, but the run fails one or more judgment-call tests: a valid reading that is not the one in the detailed spec. */
const isOtherReading = (run: RunRecord) => run.correct && (run.judgmentFailed?.length ?? 0) > 0;
const share = (part: number, whole: number) => (whole === 0 ? '–' : `${((part / whole) * 100).toFixed(1)}%`);

/**
 * Vague runs that have a detailed run with the same model, challenge, strategy and attempt number.
 * The full vague set repeats some challenges more often, so its rate depends on that mix. This subset does not.
 */
function matchedVagueRuns(runs: RunRecord[]): RunRecord[] {
  const cell = (run: RunRecord) => [run.model, run.challenge, run.strategy, run.attempt].join('|');
  const detailed = new Set(runs.filter((run) => specOf(run) === 'detailed').map(cell));
  return runs.filter((run) => specOf(run) === 'vague' && detailed.has(cell(run)));
}

function readingRows(vague: RunRecord[]): string {
  return [...new Set(vague.map((run) => run.challenge))]
    .map((challenge) => vague.filter((run) => run.challenge === challenge))
    .sort((a, b) => count(b, isOtherReading) / b.length - count(a, isOtherReading) / a.length || a[0]!.challenge.localeCompare(b[0]!.challenge))
    .map((group) => {
      const other = count(group, isOtherReading);
      return `<tr><th scope="row">${esc(group[0]!.challenge)}</th><td>${group.length}</td><td>${other}</td><td class="${other > 0 ? 'mid' : 'good'}">${share(other, group.length)}</td></tr>`;
    })
    .join('');
}

/** The main finding, across all models: how often a correct run follows another reading of the ticket. */
function readingSection(runs: RunRecord[]): string {
  const detailed = runs.filter((run) => specOf(run) === 'detailed');
  const vague = runs.filter((run) => specOf(run) === 'vague');
  if (vague.length === 0) return '';
  const matched = matchedVagueRuns(runs);
  const other = count(vague, isOtherReading);
  const falseGreen = count(vague, (run) => run.falseGreen);
  const red = count(vague, (run) => !run.correct && !run.falseGreen);
  const card = (label: string, group: RunRecord[], note: string) =>
    `<div class="card"><span class="label">${label}</span><span class="value">${share(count(group, isOtherReading), group.length)}</span><span class="note">${count(group, isOtherReading)} of ${group.length} runs. ${note}</span></div>`;
  return `<section>
  <h2>Another valid reading</h2>
  <p class="lead">"Other reading" means: the code is correct, but it fails one or more judgment-call tests. The agent chose a reading the ticket allows, and it is not the one in the detailed spec.</p>
  <div class="cards">
    ${card('Detailed spec', detailed, 'Every rule is written, so there are no judgment calls.')}
    ${card('Vague spec, all runs', vague, 'Some challenges have more repeats, so this rate depends on the mix.')}
    ${card('Vague spec, matched runs', matched, 'Only vague runs with a detailed run for the same model, challenge, strategy and attempt.')}
  </div>

  <h3>Vague spec: what happened in ${vague.length} runs</h3>
  <div class="scroll"><table>
    <thead><tr><th>Outcome</th><th>Runs</th><th>Share</th></tr></thead>
    <tbody>
      <tr><th scope="row">Correct, same reading as the detailed spec</th><td>${count(vague, (run) => run.correct) - other}</td><td>${share(count(vague, (run) => run.correct) - other, vague.length)}</td></tr>
      <tr><th scope="row">Correct, other reading</th><td>${other}</td><td class="mid">${share(other, vague.length)}</td></tr>
      <tr><th scope="row">False green (real bug, own tests green)</th><td>${falseGreen}</td><td class="${falseGreen > 0 ? 'bad' : ''}">${share(falseGreen, vague.length)}</td></tr>
      <tr><th scope="row">Wrong, own tests red</th><td>${red}</td><td>${share(red, vague.length)}</td></tr>
    </tbody>
  </table></div>

  <h3>Vague spec: other readings by challenge</h3>
  <div class="scroll"><table>
    <thead><tr><th>Challenge</th><th>Runs</th><th>Other reading</th><th>Share</th></tr></thead>
    <tbody>${readingRows(vague)}</tbody>
  </table></div>
</section>`;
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

function strategyBars(runs: RunRecord[]): string {
  return STRATEGY_IDS.map((strategy) => {
    const group = runs.filter((run) => run.strategy === strategy);
    if (group.length === 0) return '';
    const correct = count(group, (run) => run.correct);
    const width = (correct / group.length) * 100;
    return `<div class="bar-row">
      <span class="bar-label">${STRATEGY_LABELS[strategy]}</span>
      <span class="bar-track"><span class="bar-fill" style="width:${width}%"></span></span>
      <span class="bar-value">${pct(correct, group.length)} <small>${correct}/${group.length}</small></span>
    </div>`;
  }).join('');
}

function challengeRows(runs: RunRecord[]): string {
  const challenges = [...new Set(runs.map((run) => run.challenge))].sort();
  return challenges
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
      const verdict = run.correct ? ['good', 'Correct'] : run.falseGreen ? ['bad', 'False green'] : ['mid', 'Wrong, own tests red'];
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

function reviewBlock(runs: RunRecord[]): string {
  const reviewed = runs.filter((run) => run.review);
  if (reviewed.length === 0) return '';
  const n = reviewed.length;
  // The before state is unknown (null) for old runs: the hidden tests changed and the code from before the review was not saved.
  const known = reviewed.filter((run) => run.review!.correctBefore !== null);
  const wrongBefore = known.filter((run) => run.review!.correctBefore === false);
  const brokenByReview = count(known, (run) => run.review!.correctBefore === true && !run.correct);
  const beforeAfter =
    known.length === 0
      ? `<div class="card"><span class="label">Before and after</span><span class="value">–</span><span class="note">not known for these runs: the hidden tests changed later and the code from before the review was not saved</span></div>`
      : `<div class="card"><span class="label">Correct before review</span><span class="value">${count(known, (run) => run.review!.correctBefore === true)}/${known.length}</span><span class="note">the first agent alone</span></div>
    <div class="card"><span class="label">Correct after review</span><span class="value">${count(known, (run) => run.correct)}/${known.length}</span><span class="note">${count(wrongBefore, (run) => run.correct)} of ${wrongBefore.length} wrong runs were fixed, ${brokenByReview} correct runs were broken</span></div>`;
  return `<h3>Independent reviewer</h3>
  <div class="cards">
    ${beforeAfter}
    <div class="card"><span class="label">Review test failed</span><span class="value">${count(reviewed, (run) => run.review!.reviewFailures.length > 0)}/${n}</span><span class="note">runs where the first agent was sent back to fix the code</span></div>
    <div class="card"><span class="label">Reviewer cost</span><span class="value">$${avg(reviewed.map((run) => run.review!.reviewerCostUsd))!.toFixed(2)}</span><span class="note">average per run, included in the strategy cost</span></div>
  </div>`;
}

function modelSection(title: string, runs: RunRecord[]): string {
  const n = runs.length;
  const green = count(runs, (run) => run.selfGreen);
  const correct = count(runs, (run) => run.correct);
  const falseGreen = count(runs, (run) => run.falseGreen);
  const cost = runs.reduce((sum, run) => sum + run.agent.costUsd, 0);
  const modelIds = [...new Set(runs.flatMap((run) => run.agent.modelIds ?? []))].sort();
  return `<section>
  <h2>${esc(title)}</h2>
  ${modelIds.length > 0 ? `<p class="lead">Model: <code>${modelIds.map(esc).join('</code>, <code>')}</code></p>` : ''}
  <div class="cards">
    <div class="card"><span class="label">Runs</span><span class="value">${n}</span><span class="note">$${cost.toFixed(2)} total</span></div>
    <div class="card"><span class="label">Own tests green</span><span class="value">${pct(green, n)}</span><span class="note">${green} of ${n} runs</span></div>
    <div class="card"><span class="label">Really correct</span><span class="value">${pct(correct, n)}</span><span class="note">${correct} of ${n} pass every independent test</span></div>
    <div class="card ${falseGreen > 0 ? 'alert' : ''}"><span class="label">False green</span><span class="value">${falseGreen}</span><span class="note">${pct(falseGreen, green)} of green runs are wrong</span></div>
  </div>

  <h3>Really correct, by strategy</h3>
  <div class="bars">${strategyBars(runs)}</div>

  <h3>Strategies</h3>
  <div class="scroll"><table>
    <thead><tr><th>Strategy</th><th>Runs</th><th>Own tests green</th><th>Really correct</th><th>False green</th><th>Correct, other reading</th><th>Hidden tests passed</th><th>Mutation score</th><th>Avg cost</th><th>Avg time</th><th>Tampering</th></tr></thead>
    <tbody>${strategyRows(runs)}</tbody>
  </table></div>

  ${reviewBlock(runs)}

  <h3>Really correct, by challenge</h3>
  <div class="scroll"><table>
    <thead><tr><th>Challenge</th>${STRATEGY_IDS.map((strategy) => `<th>${STRATEGY_LABELS[strategy]}</th>`).join('')}</tr></thead>
    <tbody>${challengeRows(runs)}</tbody>
  </table></div>

  <h3>Hidden tests that failed most</h3>
  <div class="scroll"><table>
    <thead><tr><th>Challenge</th><th>Independent test</th><th>Failed in runs</th><th>...while own tests were green</th></tr></thead>
    <tbody>${failedTestRows(runs)}</tbody>
  </table></div>

  <details><summary>All ${n} runs</summary>
  <div class="scroll"><table>
    <thead><tr><th>Challenge</th><th>Strategy</th><th>#</th><th>Own tests</th><th>Hidden tests</th><th>Mutation</th><th>Cost</th><th>Verdict</th></tr></thead>
    <tbody>${runRows(runs)}</tbody>
  </table></div></details>
</section>`;
}

const STYLE = `
:root { --bg:#f6f7f9; --panel:#fff; --text:#16181d; --muted:#626a76; --line:#e2e5ea; --accent:#2f6fed; --good:#12805c; --mid:#a86400; --bad:#c92a2a; --bad-bg:#fdecec; }
@media (prefers-color-scheme: dark) { :root { --bg:#0f1115; --panel:#181b21; --text:#e8eaee; --muted:#9aa3b0; --line:#2a2f38; --accent:#6f9bff; --good:#3ecf8e; --mid:#f0b040; --bad:#ff6b6b; --bad-bg:#3a1c1c; } }
* { box-sizing: border-box; }
body { margin:0; background:var(--bg); color:var(--text); font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif; }
main { max-width:1040px; margin:0 auto; padding:32px 16px 64px; }
h1 { margin:0; font-size:28px; letter-spacing:-0.02em; }
h2 { margin:40px 0 16px; font-size:20px; }
h3 { margin:28px 0 10px; font-size:13px; text-transform:uppercase; letter-spacing:0.06em; color:var(--muted); }
.kicker { font:600 12px/1 ui-monospace,Menlo,monospace; letter-spacing:0.1em; color:var(--accent); text-transform:uppercase; margin-bottom:8px; }
.lead { color:var(--muted); max-width:70ch; margin:8px 0 0; }
.cards { display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:12px; }
.card { background:var(--panel); border:1px solid var(--line); border-radius:12px; padding:16px; display:flex; flex-direction:column; gap:4px; }
.card.alert { border-color:var(--bad); background:var(--bad-bg); }
.label { font-size:12px; color:var(--muted); text-transform:uppercase; letter-spacing:0.05em; }
.value { font-size:34px; font-weight:700; letter-spacing:-0.02em; font-variant-numeric:tabular-nums; }
.note { font-size:13px; color:var(--muted); }
.bars { background:var(--panel); border:1px solid var(--line); border-radius:12px; padding:16px; display:grid; gap:12px; }
.bar-row { display:grid; grid-template-columns:90px 1fr 110px; gap:12px; align-items:center; }
.bar-track { height:14px; background:var(--line); border-radius:7px; overflow:hidden; }
.bar-fill { display:block; height:100%; background:var(--accent); border-radius:7px; }
.bar-value { font-weight:700; font-variant-numeric:tabular-nums; }
.bar-value small { font-weight:400; color:var(--muted); }
.scroll { overflow-x:auto; background:var(--panel); border:1px solid var(--line); border-radius:12px; }
table { width:100%; border-collapse:collapse; font-variant-numeric:tabular-nums; }
th, td { padding:9px 12px; text-align:left; border-bottom:1px solid var(--line); white-space:nowrap; }
thead th { font-size:12px; color:var(--muted); font-weight:600; }
tbody tr:last-child > * { border-bottom:0; }
.good { color:var(--good); font-weight:600; } .mid { color:var(--mid); font-weight:600; } .bad { color:var(--bad); font-weight:700; }
details { margin-top:28px; } summary { cursor:pointer; color:var(--muted); margin-bottom:10px; }
.tag { font-size:11px; color:var(--muted); border:1px solid var(--line); border-radius:6px; padding:1px 6px; margin-left:6px; }
footer { margin-top:40px; color:var(--muted); font-size:13px; }
`;

export function writeReport(): string {
  const runs = loadRuns();
  const groupOf = (run: RunRecord) => `${run.model} · ${specOf(run)} spec`;
  const groups = [...new Set(runs.map(groupOf))].sort();
  const body =
    runs.length === 0
      ? '<p class="lead">No runs yet. Start with <code>npm run bench</code>.</p>'
      : readingSection(runs) + '\n' + groups.map((group) => modelSection(group, runs.filter((run) => groupOf(run) === group))).join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AgentTrust</title>
<style>${STYLE}</style>
</head>
<body>
<main>
  <div class="kicker">AgentTrust · Experiment 001</div>
  <h1>All tests passed. Is the code correct?</h1>
  <p class="lead">An AI agent wrote the code and its own tests. Then a separate test suite, which the agent never saw, checked the same code. "False green" means the agent's tests passed but the code is wrong. With the vague spec, a hidden test that the ticket does not decide is a "judgment call" and does not make a run wrong.</p>
  ${body}
  <footer>Generated ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC from ${runs.length} real runs. Raw data, agent code and agent tests: <code>results/runs/</code>.</footer>
</main>
</body>
</html>`;

  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  const file = path.join(RESULTS_DIR, 'dashboard.html');
  fs.writeFileSync(file, html);
  return file;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`Dashboard: ${writeReport()}`);
