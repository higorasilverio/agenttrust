import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RESULTS_DIR } from './paths.ts';
import { TOOLTIP_SCRIPT } from './report/charts.ts';
import { loadRuns, specOf, unique } from './report/data.ts';
import { STYLE } from './report/style.ts';
import { bugs, everyRun, guardrails, hero, howItWorks, modelsCompared, otherReadings, takeaways } from './report/story.ts';
import { groupDetails, readingTables } from './report/tables.ts';
import type { RunRecord } from './types.ts';

const GLOSSARY = `<details class="acc"><summary>Words used on this page</summary><div class="acc-body"><dl class="glossary">
  <dt>Clear ticket (detailed spec)</dt><dd>Every rule is written down, edge cases included.</dd>
  <dt>Unclear ticket (vague spec)</dt><dd>A few lines, like a real ticket. Some decisions are left open.</dd>
  <dt>Own tests</dt><dd>The tests the agent wrote for its own code. "Green" means they all pass.</dd>
  <dt>Hidden tests</dt><dd>Our independent test suite. The agent never saw it.</dd>
  <dt>False green</dt><dd>Own tests green, but the hidden tests find a real bug.</dd>
  <dt>Judgment call / another reading</dt><dd>A hidden test on something the unclear ticket does not decide. Failing it does not make a run wrong. It shows the agent chose another valid meaning.</dd>
  <dt>Matched runs</dt><dd>Unclear-ticket runs that have a clear-ticket twin: same model, task, strategy and attempt. Used for a fair comparison.</dd>
  <dt>Mutation score</dt><dd>We plant small bugs in the code. The score is how many of them the agent's own tests catch.</dd>
  <dt>Strategies</dt><dd>Standard: just do the task. TDD: write tests first. Guarded: protected acceptance tests plus an automatic gate. Reviewed: a second agent writes more tests.</dd>
</dl></div></details>`;

function dataSection(runs: RunRecord[]): string {
  const ticket = { detailed: 'clear ticket (detailed spec)', vague: 'unclear ticket (vague spec)' };
  const groupOf = (run: RunRecord) => `${run.model.charAt(0).toUpperCase()}${run.model.slice(1)} · ${ticket[specOf(run)]}`;
  const groups = unique(runs.map(groupOf)).sort();
  return `<section>
  <h2>See the data</h2>
  <p class="lead">Every number behind the charts, for those who want the detail.</p>
  ${GLOSSARY}
  <details class="acc"><summary>Another reading: all numbers</summary><div class="acc-body">${readingTables(runs)}</div></details>
  ${groups.map((group) => groupDetails(group, runs.filter((run) => groupOf(run) === group))).join('\n')}
</section>`;
}

/** The article sections, without the page shell. Also used by the tabbed site (src/site/build.ts). */
export function articleBody(runs: RunRecord[]): string {
  return runs.length === 0
    ? `<header class="hero"><h1>All tests passed. Is the code correct?</h1><p class="lead">No runs yet. Start with <code>npm run bench</code>.</p></header>`
    : [hero(runs), howItWorks(), everyRun(runs), otherReadings(runs), bugs(runs), guardrails(runs), modelsCompared(runs), takeaways(), dataSection(runs)].join('\n');
}

export function writeReport(): string {
  const runs = loadRuns();
  const body = articleBody(runs);

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AgentTrust</title>
<meta name="description" content="All tests passed. Is the code correct? A benchmark of AI coding agents that write their own tests.">
<style>${STYLE}</style>
</head>
<body>
<main>
  ${body}
  <footer>Generated ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC from ${runs.length} real runs. Raw data, agent code and agent tests: <code>results/runs/</code>. Full analysis: <code>REPORT.md</code>.</footer>
</main>
<script>${TOOLTIP_SCRIPT}</script>
</body>
</html>`;

  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  const file = path.join(RESULTS_DIR, 'dashboard.html');
  fs.writeFileSync(file, html);
  return file;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`Dashboard: ${writeReport()}`);
