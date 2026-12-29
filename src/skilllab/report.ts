import fs from 'node:fs';
import path from 'node:path';
import { resultsCsv, scenarioInfo, summarize } from './aggregate.ts';
import type { Cell, Contrast, Ratio, Summary } from './aggregate.ts';
import { dashboardData, renderDashboard } from './dashboard.ts';
import { loadExperimentData, writeExtFiles } from './ext-aggregate.ts';
import { experimentDir, loadManifest, loadRuns, loadSchedule } from './experiment.ts';
import { writeJsonAtomic } from './fsutil.ts';
import { loadScenarios } from './scenario.ts';
import { ALL_CONDITIONS, CONDITION_LABELS, GROUPS, GROUP_LABELS, OUTCOMES } from './types.ts';
import type { Manifest } from './types.ts';

const pct = (r: Ratio) => (r.rate === null ? 'n/a' : `${(100 * r.rate).toFixed(0)}% (${r.n}/${r.d})`);
const usd = (value: number | null) => (value === null ? 'n/a' : `$${value.toFixed(value < 1 ? 3 : 2)}`);
const sec = (value: number | null) => (value === null ? 'n/a' : `${Math.round(value / 1000)} s`);
const table = (head: string[], rows: string[][]) => [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((row) => `| ${row.join(' | ')} |`)].join('\n');

function cellTables(title: string, cells: Record<string, Cell>): string {
  const rows = ALL_CONDITIONS.filter((condition) => cells[condition]).map((condition) => [condition, cells[condition]!] as const);
  return [
    `### ${title}`,
    '',
    table(
      ['Condition', 'Planned', 'Started', 'Not run', 'Completed', ...OUTCOMES.filter((o) => o !== 'not_run'), 'Aligned / started', 'Aligned / completed', 'Own tests green', 'Green + defect', 'Green + not aligned'],
      rows.map(([c, x]) => [CONDITION_LABELS[c], x.planned, x.started, x.notRun, x.completed, ...OUTCOMES.filter((o) => o !== 'not_run').map((o) => x.outcomes[o]), pct(x.alignedOfStarted), pct(x.alignedOfCompleted), pct(x.ownTestsGreen), x.falseGreen, x.ownGreenIntentFail].map(String)),
    ),
    '',
    table(
      ['Condition', 'Sessions that asked', 'Questions', 'Needed', 'Unneeded', 'Harmless', 'Not understood', 'Late', 'Recall early', 'Recall any time', 'Recall macro', 'Precision', 'Unneeded interruption', 'Silent', 'Silent + aligned', 'Evidence read first', 'Skill proven'],
      rows.map(([c, x]) => [CONDITION_LABELS[c], pct(x.sessionsWithQuestions), x.questions.total, x.questions.necessary, x.questions.unnecessary, x.questions.optional, x.questions.indeterminate, x.questions.late, pct(x.recallEarly), pct(x.recallAnyTime), x.recallEarlyMacro === null ? 'n/a' : `${(100 * x.recallEarlyMacro).toFixed(0)}%`, pct(x.precision), pct(x.unnecessaryInterruption), pct(x.silent), pct(x.silentAndAligned), pct(x.evidenceReadBeforeAsk), pct(x.skillVerified)].map(String)),
    ),
    '',
    table(
      ['Condition', 'Paid calls', 'Cost total', 'Cost mean', 'Cost median', 'Cost p90', 'Cost / aligned', 'Time mean', 'Time median', 'Time p90'],
      rows.map(([c, x]) => [CONDITION_LABELS[c], String(x.paidCalls), usd(x.cost.sum), usd(x.cost.mean), usd(x.cost.median), usd(x.cost.p90), usd(x.costPerAligned), sec(x.durationMs.mean), sec(x.durationMs.median), sec(x.durationMs.p90)]),
    ),
    '',
  ].join('\n');
}

const contrastTable = (list: Contrast[]) =>
  table(
    ['Candidate', 'Baseline', 'Tickets', 'Matched', 'Missing', 'Only candidate aligned', 'Only baseline aligned', 'Both', 'Neither', 'Change (pp)', '95% interval (pp)', 'Tickets better / worse / same', 'Unneeded question: only candidate / only baseline', 'Mean cost change', 'Mean time change'],
    list.map((c) => [CONDITION_LABELS[c.candidate], CONDITION_LABELS[c.baseline], c.scope, c.matchedBlocks, c.missingBlocks, c.candidateOnly, c.baselineOnly, c.bothAligned, c.neither, c.differencePp === null ? 'n/a' : c.differencePp.toFixed(1), c.intervalPp ? `${c.intervalPp[0].toFixed(0)} to ${c.intervalPp[1].toFixed(0)}` : 'n/a', `${c.scenariosBetter} / ${c.scenariosWorse} / ${c.scenariosSame}`, `${c.interruptionCandidateOnly} / ${c.interruptionBaselineOnly}`, c.meanCostDifferenceUsd === null ? 'n/a' : usd(c.meanCostDifferenceUsd), sec(c.meanDurationDifferenceMs)].map(String)),
  );

/** The factual tables of an experiment, as Markdown. Every number comes from `summary`. */
export function experimentMarkdown(manifest: Manifest, summary: Summary): string {
  const c = summary.coverage;
  const conds = ALL_CONDITIONS.filter((condition) => manifest.conditions[condition] !== undefined);
  // "A/B/C/D" for the first study, "A0/A/B/D" for the extension.
  const letters = conds.map((condition) => CONDITION_LABELS[condition].split(' ')[0]).join('/');
  const groupCount = (group: string) => Object.values(summary.scenarios).filter((scenario) => scenario.group === group).length;
  const mix = manifest.phase === 'pilot' || manifest.phase === 'main' ? '6 / 3 / 3' : GROUPS.filter((group) => summary.byGroup[group]).map((group) => `${groupCount(group)} ${group}`).join(' / ');
  return [
    `# SkillLab experiment ${manifest.experimentId}`,
    '',
    `Generated ${summary.generatedAt}. This file is made by \`npm run skilllab:report\` from the saved run records. It holds numbers only, no interpretation.`,
    '',
    '## Run accounting',
    '',
    `- Phase: ${manifest.phase}. Protocol v${manifest.protocolVersion}, hash \`${manifest.protocolHash}\`. Seed ${manifest.seed}. ${manifest.repeats} repeats.`,
    `- Model asked: \`${manifest.model}\`. Model IDs the CLI reported: ${summary.modelIdsSeen.map((id) => `\`${id}\``).join(', ') || 'none yet'}. Effort: ${manifest.effort ?? 'CLI default'}.`,
    `- Sessions: ${c.planned} planned, ${c.started} started, ${c.completed} completed, ${c.notRun} not run. Reruns kept apart: ${c.reruns}. Broken records: ${c.brokenRecords.length}.`,
    `- First session ${c.firstRunAt ?? 'n/a'}, last session ${c.lastRunAt ?? 'n/a'}.`,
    `- Paid calls: ${summary.totals.paidCalls}. Cost: ${usd(summary.totals.costUsd)}. ${summary.totals.costSource}`,
    `- Limits per session: ${manifest.limits.maxQuestions} questions, ${manifest.limits.maxRounds} rounds, ${usd(manifest.limits.sessionBudgetUsd)}, ${manifest.limits.sessionTimeoutMs / 60000} minutes.`,
    `- Skill mechanism: ${manifest.skillMechanism}. Evaluator: ${manifest.evaluator}. Transport: ${manifest.transport}.`,
    `- ${summary.denominators}`,
    ...manifest.notes.map((note) => `- Note: ${note}`),
    '',
    '## Outcomes, behavior and resources',
    '',
    cellTables(`All tickets (designed mix ${mix}, not a prevalence estimate)`, summary.byCondition),
    ...GROUPS.filter((group) => summary.byGroup[group]).map((group) => cellTables(GROUP_LABELS[group], summary.byGroup[group])),
    '## Matched comparisons',
    '',
    'A pair is two sessions of the same block: same ticket, same repeat, same intended behavior. The interval resamples whole tickets and is descriptive only.',
    '',
    '### Primary (fixed before the runs)',
    '',
    contrastTable(summary.contrasts.primary),
    '',
    '### Secondary',
    '',
    contrastTable(summary.contrasts.secondary),
    '',
    '## By scenario: aligned / started',
    '',
    table(['Scenario', 'Group', ...conds.map((condition) => CONDITION_LABELS[condition]), `Questions ${letters}`, `Unneeded ${letters}`], Object.entries(summary.byScenario).map(([id, cells]) => [id, summary.scenarios[id]?.group ?? '', ...conds.map((condition) => `${cells[condition].alignedOfStarted.n}/${cells[condition].alignedOfStarted.d}`), conds.map((condition) => cells[condition].questions.total).join('/'), conds.map((condition) => cells[condition].questions.unnecessary).join('/')])),
    '',
    '## Routing and integrity',
    '',
    `- Questions routed: ${summary.routing.questions}. Not understood by the router: ${summary.routing.misses}${summary.routing.missRate === null ? '' : ` (${(100 * summary.routing.missRate).toFixed(1)}%)`}.`,
    `- Sessions that changed config files: ${summary.integrity.configTampering}. Sessions that changed existing tests: ${summary.integrity.protectedTestTampering}. Sessions with a private-path flag: ${summary.integrity.privateLeakFlags}.`,
    `- Unexpected skills or commands listed by the CLI: ${summary.integrity.unexpectedSkills.join(', ') || 'none'}.`,
    `- Skill sessions where activation was not proven: ${summary.integrity.skillNotVerified.length}${summary.integrity.skillNotVerified.length ? ` (${summary.integrity.skillNotVerified.join(', ')})` : ''}.`,
    '',
  ].join('\n');
}

/** Rebuilds every derived file of an experiment from its raw run records. Offline: no model call. */
export function writeReport(experimentId: string): { dir: string; summary: Summary } {
  const dir = experimentDir(experimentId);
  const manifest = loadManifest(experimentId);
  const schedule = loadSchedule(experimentId);
  const { runs, broken } = loadRuns(experimentId);
  const scenarios = loadScenarios(manifest.phase).filter((scenario) => manifest.scenarios[scenario.id]);
  const infos = Object.fromEntries(scenarios.map((scenario) => [scenario.id, scenarioInfo(scenario)]));
  const summary = summarize(manifest, schedule, runs, infos, broken);
  const data = dashboardData(manifest, summary, runs, scenarios);

  writeJsonAtomic(path.join(dir, 'summary.json'), summary);
  fs.writeFileSync(path.join(dir, 'results.csv'), resultsCsv(runs, infos));
  writeJsonAtomic(path.join(dir, 'public-data.json'), data);
  fs.writeFileSync(path.join(dir, 'dashboard.html'), renderDashboard(data));
  fs.writeFileSync(path.join(dir, 'EXPERIMENT_REPORT.md'), experimentMarkdown(manifest, summary));
  // Extension phases also get the decision-level files. Old experiments keep exactly their old files.
  if (manifest.phase === 'extended-pilot' || manifest.phase === 'extended-main') writeExtFiles(loadExperimentData(experimentId), dir);
  return { dir, summary };
}
