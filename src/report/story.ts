import { STRATEGY_IDS, STRATEGY_LABELS } from '../strategies.ts';
import type { RunRecord } from '../types.ts';
import { dotPlot, hbars, verdictLegend, waffle, type DotRow } from './charts.ts';
import { BUGS, ONE_CENT, READING_EXAMPLES, TAKEAWAYS } from './content.ts';
import { avg, count, esc, isOtherReading, matchedVagueRuns, pct, share, specOf, unique, VERDICTS, verdictOf, type Verdict } from './data.ts';

/** The visual story at the top of the dashboard. Plain words first, numbers second. */

const modelName = (model: string) => model.charAt(0).toUpperCase() + model.slice(1);

function verdictCounts(runs: RunRecord[]): Record<Verdict, number> {
  return Object.fromEntries(VERDICTS.map((verdict) => [verdict, count(runs, (run) => verdictOf(run) === verdict)])) as Record<Verdict, number>;
}

export function hero(runs: RunRecord[]): string {
  const detailed = runs.filter((run) => specOf(run) === 'detailed');
  const vague = runs.filter((run) => specOf(run) === 'vague');
  const matched = matchedVagueRuns(runs);
  const falseGreen = count(vague, (run) => run.falseGreen);
  const tile = (tone: string, icon: string, value: string, label: string, note: string) =>
    `<div class="tile ${tone}"><span class="tile-icon" aria-hidden="true">${icon}</span><span class="tile-value">${value}</span><span class="tile-label">${label}</span><span class="tile-note">${note}</span></div>`;
  return `<header class="hero">
  <div class="kicker">AgentTrust · Experiment 001</div>
  <h1>All tests passed. Is the code correct?</h1>
  <p class="answer"><strong>Almost always, yes.</strong> The real risk is not hidden bugs. It is a short, unclear ticket: the agent quietly picks its own meaning, and its tests agree with it.</p>
  <div class="tiles">
    ${tile('t-same', '✓', `${count(detailed, (run) => run.correct)}/${detailed.length}`, 'Clear ticket: correct', 'Every rule was written down. Green tests meant correct code.')}
    ${tile('t-other', '↔', pct(count(matched, isOtherReading), matched.length), 'Unclear ticket: another meaning', `Correct code, but not what we meant. ${pct(count(vague, isOtherReading), vague.length)} across all ${vague.length} runs.`)}
    ${tile('t-bug', '!', `${falseGreen}`, 'Real bugs behind green tests', `${falseGreen} in ${runs.length} runs. All with the unclear ticket.`)}
  </div>
  <p class="meta">${runs.length} real runs · ${unique(runs.map((run) => run.model)).length} models · ${unique(runs.map((run) => run.challenge)).length} coding tasks · ${unique(runs.map((run) => run.strategy)).length} ways of working · $${runs.reduce((sum, run) => sum + run.agent.costUsd, 0).toFixed(2)} total cost</p>
</header>`;
}

export function howItWorks(): string {
  const step = (n: number, title: string, text: string) => `<li class="step"><span class="step-n">${n}</span><strong>${title}</strong><span>${text}</span></li>`;
  return `<section>
  <h2>How one run works</h2>
  <ol class="flow">
    ${step(1, 'A ticket', 'Clear (every rule written) or unclear (a few lines, like real work).')}
    ${step(2, 'The AI agent codes', 'It writes the code and its own tests, alone, in a clean folder.')}
    ${step(3, 'Its tests pass', '"All tests passed." This is the green check you see in CI.')}
    ${step(4, 'Our hidden tests', 'A second test suite the agent never saw checks the same code.')}
  </ol>
  <div class="verdicts">
    <div class="verdict"><span class="swatch v-same"></span><div><strong>Correct, as we meant it</strong><span>Hidden tests pass.</span></div></div>
    <div class="verdict"><span class="swatch v-other"></span><div><strong>Correct, but another reading</strong><span>Only fails where the ticket did not decide. Valid, but not our choice.</span></div></div>
    <div class="verdict"><span class="swatch v-falseGreen"></span><div><strong>Real bug, tests green</strong><span>The case to fear: the agent says done, the code is wrong.</span></div></div>
  </div>
</section>`;
}

export function everyRun(runs: RunRecord[]): string {
  const detailed = runs.filter((run) => specOf(run) === 'detailed');
  const vague = runs.filter((run) => specOf(run) === 'vague');
  const panel = (title: string, note: string, group: RunRecord[]) => `<figure class="panel">
    <figcaption><strong>${title}</strong><span>${note}</span></figcaption>
    ${verdictLegend(verdictCounts(group))}
    ${waffle(group, `${title}: ${group.length} runs`)}
  </figure>`;
  return `<section>
  <h2>Every run, one dot each</h2>
  <p class="lead">Same tasks, same hidden tests. Only the ticket changes. Hover a dot to see the run.</p>
  ${panel('Clear ticket', `${detailed.length} runs`, detailed)}
  ${panel('Unclear ticket', `${vague.length} runs`, vague)}
  <p class="callout">With a clear ticket, every dot is green. With an unclear one, ${count(vague, isOtherReading)} of ${vague.length} runs did something valid, but different from what we meant.</p>
</section>`;
}

export function otherReadings(runs: RunRecord[]): string {
  const detailed = runs.filter((run) => specOf(run) === 'detailed');
  const vague = runs.filter((run) => specOf(run) === 'vague');
  const matched = matchedVagueRuns(runs);
  const bar = (label: string, group: RunRecord[], note: string) => {
    const other = count(group, isOtherReading);
    return { label, note, value: group.length ? other / group.length : 0, display: pct(other, group.length), tip: `${other} of ${group.length} runs`, verdict: 'other' as const };
  };
  const challenges = unique(vague.map((run) => run.challenge))
    .map((challenge) => bar(challenge, vague.filter((run) => run.challenge === challenge), `${count(vague, (run) => run.challenge === challenge)} runs`))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  const examples = challenges
    .filter((row) => row.value > 0 && READING_EXAMPLES[row.label])
    .map((row) => {
      const example = READING_EXAMPLES[row.label]!;
      return `<div class="example"><span class="example-tag">${esc(row.label)}</span><strong>${esc(example.question)}</strong><span class="example-agent">Agent: ${esc(example.agent)}</span><span class="example-spec">${esc(example.spec)}</span></div>`;
    })
    .join('');
  return `<section>
  <h2>The agent fills the gaps on its own</h2>
  <p class="lead">When the ticket does not decide something, the agent decides. It does not ask. Its own tests then check its own choice, so they pass.</p>
  <div class="grid-2">
    <figure class="panel">
      <figcaption><strong>Runs that chose another meaning</strong><span>Fair comparison: same model, task, way of working and attempt.</span></figcaption>
      ${hbars([
        bar('Clear ticket', detailed, `${detailed.length} runs`),
        bar('Unclear ticket', matched, `${matched.length} matched runs`),
        bar('Unclear ticket, all runs', vague, 'billing and webhook repeat more'),
      ])}
    </figure>
    <figure class="panel">
      <figcaption><strong>The one-cent example</strong><span>Ticket: "${esc(ONE_CENT.ticket)}"</span></figcaption>
      <p class="small">${esc(ONE_CENT.setup)}</p>
      <div class="cents">${ONE_CENT.readings
        .map((reading, index) => `<div class="cent ${index === 0 ? 'ours' : 'theirs'}"><span>${esc(reading.label)}</span><strong>pays ${reading.pays}¢</strong><small>discount ${reading.discount}¢</small></div>`)
        .join('')}</div>
      <p class="small">${esc(ONE_CENT.note)}</p>
    </figure>
  </div>
  <figure class="panel">
    <figcaption><strong>Unclear ticket: another meaning, by task</strong><span>Share of correct-but-different runs per coding task.</span></figcaption>
    ${hbars(challenges)}
  </figure>
  <h3>What the ticket did not say</h3>
  <div class="examples">${examples}</div>
</section>`;
}

export function guardrails(runs: RunRecord[]): string {
  const vague = runs.filter((run) => specOf(run) === 'vague');
  const models = unique(vague.map((run) => run.model)).sort().reverse();
  const strategies = STRATEGY_IDS.filter((strategy) => vague.some((run) => run.strategy === strategy));
  const notes: Record<string, string> = { standard: 'just do the task', tdd: 'tests first', guarded: 'protected tests + auto gate', reviewed: 'second agent checks' };
  const rate = (group: RunRecord[]) => count(group, (run) => run.correct) / group.length;
  const rows: DotRow[] = strategies.map((strategy) => ({
    label: STRATEGY_LABELS[strategy],
    note: notes[strategy],
    dots: models.flatMap((model, series) => {
      const group = vague.filter((run) => run.strategy === strategy && run.model === model);
      return group.length === 0 ? [] : [{ series, value: rate(group), tip: `${modelName(model)}: ${count(group, (run) => run.correct)} of ${group.length} correct` }];
    }),
  }));
  const lowest = Math.min(...rows.flatMap((row) => row.dots.map((dot) => dot.value)));
  const min = Math.min(0.9, Math.floor(lowest * 20) / 20);
  const costs = strategies.map((strategy) => ({ strategy, cost: avg(vague.filter((run) => run.strategy === strategy).map((run) => run.agent.costUsd))! }));
  const maxCost = Math.max(...costs.map((row) => row.cost));
  const cheapest = Math.min(...costs.map((row) => row.cost));
  const guarded = runs.filter((run) => run.strategy === 'guarded');
  const gateFired = count(guarded, (run) => run.agent.gateRounds > 0);
  return `<section>
  <h2>Did extra process help?</h2>
  <p class="lead">We tried 4 ways of working. With the unclear ticket, all of them landed in the same place. None of them can see what the ticket did not say.</p>
  <div class="grid-2">
    <figure class="panel">
      <figcaption><strong>Correct runs, unclear ticket</strong><span>Axis starts at ${Math.round(min * 100)}%. All dots are near the top.</span></figcaption>
      ${dotPlot(rows, models.map(modelName), min, 1, (value) => `${Math.round(value * 100)}%`)}
    </figure>
    <figure class="panel">
      <figcaption><strong>Average cost per run</strong><span>Same result, different price.</span></figcaption>
      ${hbars(
        costs.map(({ strategy, cost }) => ({
          label: STRATEGY_LABELS[strategy],
          value: cost,
          display: `$${cost.toFixed(2)}`,
          note: cost > cheapest * 1.5 ? `${(cost / cheapest).toFixed(1)}× the cheapest` : undefined,
          tip: `${STRATEGY_LABELS[strategy]}: $${cost.toFixed(3)} per run on average`,
        })),
        maxCost,
      )}
    </figure>
  </div>
  <p class="callout">The automatic gate fired ${gateFired} times in ${guarded.length} guarded runs. There was almost nothing for it to catch.</p>
</section>`;
}

export function modelsCompared(runs: RunRecord[]): string {
  const models = unique(runs.map((run) => run.model)).sort().reverse();
  const cards = models
    .map((model) => {
      const group = runs.filter((run) => run.model === model);
      const vague = group.filter((run) => specOf(run) === 'vague');
      const ids = unique(group.flatMap((run) => run.agent.modelIds ?? [])).sort();
      const stat = (value: string, label: string) => `<div class="stat"><span class="stat-value">${value}</span><span class="stat-label">${label}</span></div>`;
      return `<div class="model-card">
      <div class="model-head"><strong>${modelName(model)}</strong>${ids.length ? `<code>${ids.map(esc).join(', ')}</code>` : ''}</div>
      <div class="stats">
        ${stat(share(count(group, (run) => run.correct), group.length), 'correct')}
        ${stat(`${count(group, (run) => run.falseGreen)}`, 'real bugs, tests green')}
        ${stat(pct(count(vague, isOtherReading), vague.length), 'another meaning (unclear ticket)')}
        ${stat(`$${avg(group.map((run) => run.agent.costUsd))!.toFixed(2)}`, 'per run')}
        ${stat(`${Math.round(avg(group.map((run) => run.agent.durationMs))! / 1000)}s`, 'per run')}
      </div>
    </div>`;
    })
    .join('');
  return `<section>
  <h2>Two models, same story</h2>
  <p class="lead">Both models were almost always correct. Both read unclear tickets their own way.</p>
  <div class="grid-2">${cards}</div>
</section>`;
}

export function bugs(runs: RunRecord[]): string {
  const byId = new Map(runs.map((run) => [run.id, run]));
  const stories = BUGS.filter((bug) => byId.get(bug.runId)?.falseGreen);
  if (stories.length === 0) return '';
  const cards = stories
    .map((bug, index) => {
      const run = byId.get(bug.runId)!;
      const mutation = run.mutationScore === null ? '–' : `${Math.round(run.mutationScore * 100)}%`;
      return `<article class="bug">
      <div class="bug-head"><span class="bug-n">${index + 1}</span><div><h3 class="bug-title">${esc(bug.title)}</h3><span class="small">${modelName(run.model)} · ${esc(run.challenge)} · ${STRATEGY_LABELS[run.strategy]}</span></div></div>
      <div class="bug-badges">
        <span class="badge ok">✓ ${run.self.passed}/${run.self.total} own tests green</span>
        <span class="badge">mutation score ${mutation}</span>
        <span class="badge bad">✗ ${run.hidden.total - run.hidden.passed} hidden tests failed</span>
      </div>
      <p><strong>What goes wrong.</strong> ${esc(bug.what)}</p>
      <p><strong>Why the tests missed it.</strong> ${esc(bug.why)}</p>
      <details class="acc inner"><summary>Show the code</summary><pre><code>${esc(bug.code)}</code></pre><p class="small">Run: <code>${esc(run.id)}</code></p></details>
    </article>`;
    })
    .join('');
  return `<section>
  <h2>The ${stories.length} real bugs, in plain words</h2>
  <p class="lead">These are the only runs where the agent said "all tests pass" and the code was really wrong. All ${stories.length} had the unclear ticket.</p>
  <div class="bugs">${cards}</div>
</section>`;
}

export function takeaways(): string {
  return `<section>
  <h2>What this means for you</h2>
  <div class="takeaways">${TAKEAWAYS.map((item, index) => `<div class="takeaway"><span class="step-n">${index + 1}</span><strong>${esc(item.title)}</strong><span>${esc(item.text)}</span></div>`).join('')}</div>
</section>`;
}
