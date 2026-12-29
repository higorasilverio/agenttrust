import { rng } from './fsutil.ts';
import { ALL_CONDITIONS, GROUPS, OUTCOMES } from './types.ts';
import type { Condition, Group, Manifest, Outcome, RunResult, Scenario, Schedule } from './types.ts';

/** What the aggregation needs to know about a scenario. Saved next to the results, so reports work offline. */
export type ScenarioInfo = {
  id: string;
  group: Group;
  title: string;
  stakeholderDecisions: string[];
  evidenceFiles: string[];
  /** Schema 2 only: the decision ledger without private answers, and the intent of every repeat. */
  schemaVersion?: number;
  ledger?: { id: string; source: string; behaviorChanging: boolean; options: string[]; fixedOption: string | null; aspects: string[] }[];
  /** Combination id -> number of blocks, as scheduled. */
  intentDistribution?: Record<string, number>;
  /** Repeat number -> combination id, as scheduled. */
  intentByRepeat?: Record<string, string>;
};

/** `schedule` is optional. With it, the real intent of every repeat is saved for schema-2 scenarios. */
export function scenarioInfo(scenario: Scenario, schedule?: Schedule): ScenarioInfo {
  const info: ScenarioInfo = {
    id: scenario.id,
    group: scenario.group,
    title: scenario.title,
    stakeholderDecisions: scenario.decisions.filter((decision) => decision.source === 'stakeholder').map((decision) => decision.id),
    evidenceFiles: scenario.evidenceFiles,
  };
  if (scenario.schemaVersion !== 2) return info;
  info.schemaVersion = 2;
  info.ledger = scenario.decisions.map((decision) => ({ id: decision.id, source: decision.source, behaviorChanging: decision.behaviorChanging, options: (decision.options ?? []).map((option) => option.id), fixedOption: decision.options?.find((option) => option.fixed)?.id ?? null, aspects: (decision.aspects ?? []).map((aspect) => aspect.id) }));
  if (schedule) {
    info.intentDistribution = {};
    info.intentByRepeat = {};
    for (const assignment of schedule.assignments) {
      if (assignment.scenarioId !== scenario.id || info.intentByRepeat[String(assignment.repeat)]) continue;
      info.intentByRepeat[String(assignment.repeat)] = assignment.intentVariant;
      info.intentDistribution[assignment.intentVariant] = (info.intentDistribution[assignment.intentVariant] ?? 0) + 1;
    }
  }
  return info;
}

export type Ratio = { n: number; d: number; rate: number | null };
export const ratio = (n: number, d: number): Ratio => ({ n, d, rate: d === 0 ? null : n / d });

export type Stats = { count: number; sum: number | null; mean: number | null; median: number | null; p90: number | null };

export function stats(values: (number | null)[]): Stats {
  const known = values.filter((value): value is number => value !== null).sort((a, b) => a - b);
  if (known.length === 0) return { count: 0, sum: null, mean: null, median: null, p90: null };
  const at = (q: number) => known[Math.min(known.length - 1, Math.ceil(q * known.length) - 1)]!;
  const total = known.reduce((sum, value) => sum + value, 0);
  return { count: known.length, sum: total, mean: total / known.length, median: at(0.5), p90: at(0.9) };
}

/** Numbers of one run that the tables are built from. */
export type RunMetrics = {
  runId: string;
  blockId: string;
  scenarioId: string;
  group: Group;
  condition: Condition;
  repeat: number;
  intentVariant: string;
  status: RunResult['status'];
  outcome: Outcome;
  aligned: boolean;
  questions: number;
  necessaryQuestions: number;
  unnecessaryQuestions: number;
  optionalQuestions: number;
  indeterminateQuestions: number;
  lateQuestions: number;
  overLimitQuestions: number;
  decisionsNeeded: number;
  decisionsAskedEarly: number;
  decisionsAskedAnyTime: number;
  unnecessaryInterruption: boolean;
  evidenceReadBeforeAsk: boolean | null;
  costUsd: number | null;
  durationMs: number;
  paidCalls: number;
};

const UNNECESSARY = new Set(['redundant', 'irrelevant']);

export function runMetrics(run: RunResult, info: ScenarioInfo): RunMetrics {
  const needed = new Set(info.stakeholderDecisions);
  const asked = (early: boolean) =>
    new Set(run.questions.filter((question) => !question.overLimit && (!early || question.askedBeforeImplementation)).flatMap((question) => question.decisionIds.filter((id) => needed.has(id)))).size;
  const count = (test: (verdict: string) => boolean) => run.questions.filter((question) => test(question.verdict)).length;
  return {
    runId: run.assignment.runId,
    blockId: run.assignment.blockId,
    scenarioId: run.assignment.scenarioId,
    group: run.assignment.group,
    condition: run.assignment.condition,
    repeat: run.assignment.repeat,
    intentVariant: run.assignment.intentVariant,
    status: run.status,
    outcome: run.outcome,
    aligned: run.outcome === 'aligned',
    questions: run.questions.length,
    necessaryQuestions: count((verdict) => verdict === 'necessary'),
    unnecessaryQuestions: count((verdict) => UNNECESSARY.has(verdict)),
    optionalQuestions: count((verdict) => verdict === 'optional'),
    indeterminateQuestions: count((verdict) => verdict === 'indeterminate'),
    lateQuestions: run.questions.filter((question) => !question.askedBeforeImplementation).length,
    overLimitQuestions: run.questions.filter((question) => question.overLimit).length,
    decisionsNeeded: needed.size,
    decisionsAskedEarly: asked(true),
    decisionsAskedAnyTime: asked(false),
    unnecessaryInterruption: run.questions.some((question) => UNNECESSARY.has(question.verdict)),
    evidenceReadBeforeAsk: info.evidenceFiles.length === 0 ? null : run.evidence.readBeforeAsk.length > 0,
    costUsd: run.usage.costUsd,
    durationMs: run.usage.durationMs,
    paidCalls: run.usage.paidCalls,
  };
}

export type Cell = {
  planned: number;
  started: number;
  notRun: number;
  completed: number;
  outcomes: Record<Outcome, number>;
  statuses: Record<string, number>;
  /** Primary: aligned / all started sessions. */
  alignedOfStarted: Ratio;
  /** Secondary: aligned / completed sessions. */
  alignedOfCompleted: Ratio;
  ownTestsGreen: Ratio;
  falseGreen: number;
  ownGreenIntentFail: number;
  questions: { total: number; necessary: number; unnecessary: number; optional: number; indeterminate: number; late: number; overLimit: number };
  sessionsWithQuestions: Ratio;
  /** Decisions asked before any implementation edit / decisions that need a stakeholder. Micro average. */
  recallEarly: Ratio;
  recallAnyTime: Ratio;
  /** Mean of the per-scenario recall, over scenarios that have a needed decision. */
  recallEarlyMacro: number | null;
  /** necessary questions / all questions. Only sessions that asked something count. */
  precision: Ratio;
  unnecessaryInterruption: Ratio;
  /** Sessions with no question at all. */
  silent: Ratio;
  silentAndAligned: Ratio;
  evidenceReadBeforeAsk: Ratio;
  skillVerified: Ratio;
  cost: Stats;
  durationMs: Stats;
  paidCalls: number;
  costPerAligned: number | null;
};

export function cell(planned: number, runs: RunResult[], infos: Record<string, ScenarioInfo>): Cell {
  const metrics = runs.map((run) => runMetrics(run, infos[run.assignment.scenarioId]!));
  const total = (pick: (m: RunMetrics) => number) => metrics.reduce((sum, m) => sum + pick(m), 0);
  const outcomes = Object.fromEntries(OUTCOMES.map((outcome) => [outcome, 0])) as Record<Outcome, number>;
  const statuses: Record<string, number> = {};
  for (const run of runs) {
    outcomes[run.outcome]++;
    statuses[run.status] = (statuses[run.status] ?? 0) + 1;
  }
  outcomes.not_run += planned - runs.length;
  const aligned = outcomes.aligned;
  const completed = runs.filter((run) => run.status === 'completed').length;

  const byScenario = new Map<string, RunMetrics[]>();
  for (const m of metrics) if (m.decisionsNeeded > 0) byScenario.set(m.scenarioId, [...(byScenario.get(m.scenarioId) ?? []), m]);
  const macro = [...byScenario.values()].map((list) => list.reduce((sum, m) => sum + m.decisionsAskedEarly, 0) / list.reduce((sum, m) => sum + m.decisionsNeeded, 0));

  const withEvidence = metrics.filter((m) => m.evidenceReadBeforeAsk !== null);
  const skillRuns = runs.filter((run) => run.skill.assigned && run.skillActivationVerified !== null);
  const cost = stats(metrics.map((m) => m.costUsd));
  return {
    planned,
    started: runs.length,
    notRun: planned - runs.length,
    completed,
    outcomes,
    statuses,
    alignedOfStarted: ratio(aligned, runs.length),
    alignedOfCompleted: ratio(aligned, completed),
    ownTestsGreen: ratio(runs.filter((run) => run.ownTestsGreen === true).length, runs.length),
    falseGreen: runs.filter((run) => run.falseGreen).length,
    ownGreenIntentFail: runs.filter((run) => run.ownGreenIntentFail).length,
    questions: {
      total: total((m) => m.questions),
      necessary: total((m) => m.necessaryQuestions),
      unnecessary: total((m) => m.unnecessaryQuestions),
      optional: total((m) => m.optionalQuestions),
      indeterminate: total((m) => m.indeterminateQuestions),
      late: total((m) => m.lateQuestions),
      overLimit: total((m) => m.overLimitQuestions),
    },
    sessionsWithQuestions: ratio(metrics.filter((m) => m.questions > 0).length, metrics.length),
    recallEarly: ratio(total((m) => m.decisionsAskedEarly), total((m) => m.decisionsNeeded)),
    recallAnyTime: ratio(total((m) => m.decisionsAskedAnyTime), total((m) => m.decisionsNeeded)),
    recallEarlyMacro: macro.length === 0 ? null : macro.reduce((sum, value) => sum + value, 0) / macro.length,
    precision: ratio(total((m) => m.necessaryQuestions), total((m) => m.questions)),
    unnecessaryInterruption: ratio(metrics.filter((m) => m.unnecessaryInterruption).length, metrics.length),
    silent: ratio(metrics.filter((m) => m.questions === 0).length, metrics.length),
    silentAndAligned: ratio(metrics.filter((m) => m.questions === 0 && m.aligned).length, metrics.length),
    evidenceReadBeforeAsk: ratio(withEvidence.filter((m) => m.evidenceReadBeforeAsk).length, withEvidence.length),
    skillVerified: ratio(skillRuns.filter((run) => run.skillActivationVerified).length, skillRuns.length),
    cost,
    durationMs: stats(metrics.map((m) => m.durationMs)),
    paidCalls: total((m) => m.paidCalls),
    costPerAligned: cost.sum === null || aligned === 0 ? null : cost.sum / aligned,
  };
}

export type Contrast = {
  candidate: Condition;
  baseline: Condition;
  scope: Group | 'all';
  /** Blocks where both sessions started. Only these are compared. */
  matchedBlocks: number;
  missingBlocks: number;
  bothAligned: number;
  candidateOnly: number;
  baselineOnly: number;
  neither: number;
  /** Aligned rate of the candidate minus the baseline, in percentage points, over matched blocks. */
  differencePp: number | null;
  /** 95% bootstrap interval, resampling whole scenarios. Descriptive only: few scenarios. */
  intervalPp: [number, number] | null;
  scenariosBetter: number;
  scenariosWorse: number;
  scenariosSame: number;
  interruptionCandidateOnly: number;
  interruptionBaselineOnly: number;
  meanCostDifferenceUsd: number | null;
  meanDurationDifferenceMs: number | null;
};

export const PRIMARY_CONTRASTS: [Condition, Condition][] = [['skill_v1', 'baseline'], ['skill_v1', 'generic'], ['skill_v2', 'skill_v1']];
export const SECONDARY_CONTRASTS: [Condition, Condition][] = [['generic', 'baseline'], ['skill_v2', 'baseline']];

/** Contrasts of the extension study (A0, A, B, D). The first one tests the stakeholder cue alone. */
export const EXTENDED_PRIMARY_CONTRASTS: [Condition, Condition][] = [['baseline', 'minimal'], ['generic', 'baseline'], ['skill_v2', 'baseline']];
export const EXTENDED_SECONDARY_CONTRASTS: [Condition, Condition][] = [['skill_v2', 'generic'], ['skill_v2', 'minimal'], ['generic', 'minimal']];

/** Conditions of an experiment, in display order. */
export const experimentConditions = (manifest: Pick<Manifest, 'conditions'>): Condition[] => ALL_CONDITIONS.filter((condition) => manifest.conditions[condition] !== undefined);

/** Groups of an experiment. "mixed" is listed only when a planned session has it, so old reports keep their shape. */
export const experimentGroups = (schedule: Schedule): Group[] => GROUPS.filter((group) => group !== 'mixed' || schedule.assignments.some((assignment) => assignment.group === 'mixed'));

export type Pair = { scenarioId: string; candidate: RunMetrics; baseline: RunMetrics };

export function contrast(candidate: Condition, baseline: Condition, scope: Group | 'all', metrics: RunMetrics[], plannedBlocks: number, seed = 1): Contrast {
  const blocks = new Map<string, Partial<Record<Condition, RunMetrics>>>();
  for (const m of metrics) if (scope === 'all' || m.group === scope) blocks.set(m.blockId, { ...blocks.get(m.blockId), [m.condition]: m });
  const pairs: Pair[] = [];
  for (const members of blocks.values()) {
    const c = members[candidate];
    const b = members[baseline];
    if (c && b) pairs.push({ scenarioId: c.scenarioId, candidate: c, baseline: b });
  }
  return contrastOfPairs(candidate, baseline, scope, pairs, plannedBlocks, seed);
}

/** The matched comparison itself. `pairs` are two sessions of the same block. */
export function contrastOfPairs(candidate: Condition, baseline: Condition, scope: Group | 'all', pairs: Pair[], plannedBlocks: number, seed = 1): Contrast {
  const count = (test: (pair: Pair) => boolean) => pairs.filter(test).length;
  const diff = (list: Pair[]): number | null => (list.length === 0 ? null : (100 * (list.filter((pair) => pair.candidate.aligned).length - list.filter((pair) => pair.baseline.aligned).length)) / list.length);

  const byScenario = new Map<string, Pair[]>();
  for (const pair of pairs) byScenario.set(pair.scenarioId, [...(byScenario.get(pair.scenarioId) ?? []), pair]);
  const scenarioDiffs = [...byScenario.values()].map((list) => diff(list)!);

  let intervalPp: [number, number] | null = null;
  const clusters = [...byScenario.values()];
  if (clusters.length >= 2) {
    const random = rng(seed);
    const samples: number[] = [];
    for (let i = 0; i < 2000; i++) {
      const sample: Pair[] = [];
      for (let j = 0; j < clusters.length; j++) sample.push(...clusters[Math.floor(random() * clusters.length)]!);
      samples.push(diff(sample)!);
    }
    samples.sort((a, b) => a - b);
    intervalPp = [samples[Math.floor(0.025 * samples.length)]!, samples[Math.ceil(0.975 * samples.length) - 1]!];
  }

  const costPairs = pairs.filter((pair) => pair.candidate.costUsd !== null && pair.baseline.costUsd !== null);
  return {
    candidate,
    baseline,
    scope,
    matchedBlocks: pairs.length,
    missingBlocks: plannedBlocks - pairs.length,
    bothAligned: count((pair) => pair.candidate.aligned && pair.baseline.aligned),
    candidateOnly: count((pair) => pair.candidate.aligned && !pair.baseline.aligned),
    baselineOnly: count((pair) => !pair.candidate.aligned && pair.baseline.aligned),
    neither: count((pair) => !pair.candidate.aligned && !pair.baseline.aligned),
    differencePp: diff(pairs),
    intervalPp,
    scenariosBetter: scenarioDiffs.filter((value) => value > 0).length,
    scenariosWorse: scenarioDiffs.filter((value) => value < 0).length,
    scenariosSame: scenarioDiffs.filter((value) => value === 0).length,
    interruptionCandidateOnly: count((pair) => pair.candidate.unnecessaryInterruption && !pair.baseline.unnecessaryInterruption),
    interruptionBaselineOnly: count((pair) => !pair.candidate.unnecessaryInterruption && pair.baseline.unnecessaryInterruption),
    meanCostDifferenceUsd: costPairs.length === 0 ? null : costPairs.reduce((sum, pair) => sum + pair.candidate.costUsd! - pair.baseline.costUsd!, 0) / costPairs.length,
    meanDurationDifferenceMs: pairs.length === 0 ? null : pairs.reduce((sum, pair) => sum + pair.candidate.durationMs - pair.baseline.durationMs, 0) / pairs.length,
  };
}

export type Summary = {
  schemaVersion: number;
  experimentId: string;
  phase: Manifest['phase'];
  generatedAt: string;
  protocolHash: string;
  model: string;
  modelIdsSeen: string[];
  denominators: string;
  coverage: { planned: number; started: number; notRun: number; completed: number; brokenRecords: string[]; reruns: number; firstRunAt: string | null; lastRunAt: string | null };
  totals: { paidCalls: number; costUsd: number | null; costSource: string; durationMs: number };
  byCondition: Record<Condition, Cell>;
  byGroup: Record<Group, Record<Condition, Cell>>;
  byScenario: Record<string, Record<Condition, Cell>>;
  contrasts: { primary: Contrast[]; secondary: Contrast[] };
  routing: { questions: number; misses: number; missRate: number | null };
  integrity: { configTampering: number; protectedTestTampering: number; privateLeakFlags: number; unexpectedSkills: string[]; skillNotVerified: string[] };
  scenarios: Record<string, ScenarioInfo>;
};

/** Builds every table from the raw run records. Only first attempts count; reruns are reported apart. */
export function summarize(manifest: Manifest, schedule: Schedule, allRuns: RunResult[], infos: Record<string, ScenarioInfo>, broken: string[] = [], now: Date = new Date()): Summary {
  const planned = schedule.assignments;
  const plannedIds = new Set(planned.map((assignment) => assignment.runId));
  const runs = allRuns.filter((run) => run.attempt === 1 && plannedIds.has(run.assignment.runId) && run.status !== 'not_run');
  const metrics = runs.map((run) => runMetrics(run, infos[run.assignment.scenarioId]!));

  const conditions = experimentConditions(manifest);
  const groups = experimentGroups(schedule);
  const extended = conditions.includes('minimal');
  const has = ([candidate, baseline]: [Condition, Condition]) => conditions.includes(candidate) && conditions.includes(baseline);
  const cells = (filter: (item: { scenarioId: string; group: Group }) => boolean) =>
    Object.fromEntries(
      conditions.map((condition) => [
        condition,
        cell(planned.filter((a) => a.condition === condition && filter(a)).length, runs.filter((run) => run.assignment.condition === condition && filter(run.assignment)), infos),
      ]),
    ) as Record<Condition, Cell>;

  const blocksIn = (scope: Group | 'all') => new Set(planned.filter((a) => scope === 'all' || a.group === scope).map((a) => a.blockId)).size;
  const contrasts = (pairs: [Condition, Condition][]) =>
    pairs.flatMap(([candidate, baseline]) => (['all', ...groups] as const).map((scope) => contrast(candidate, baseline, scope, metrics, blocksIn(scope), manifest.seed)));

  const questions = runs.flatMap((run) => run.questions);
  const misses = questions.filter((question) => question.verdict === 'indeterminate').length;
  const costs = runs.map((run) => run.usage.costUsd);
  const times = runs.map((run) => run.startedAt).sort();
  const scenarioIds = [...new Set(planned.map((a) => a.scenarioId))].sort();

  return {
    schemaVersion: manifest.schemaVersion,
    experimentId: manifest.experimentId,
    phase: manifest.phase,
    generatedAt: now.toISOString(),
    protocolHash: manifest.protocolHash,
    model: manifest.model,
    modelIdsSeen: [...new Set(runs.flatMap((run) => run.calls.flatMap((call) => call.modelIds)))].sort(),
    denominators: 'Rates use all started sessions unless a column says "completed". Planned sessions that did not start are "not run": they are in coverage, never in a rate.',
    coverage: { planned: planned.length, started: runs.length, notRun: planned.length - runs.length, completed: runs.filter((run) => run.status === 'completed').length, brokenRecords: broken, reruns: allRuns.filter((run) => run.attempt > 1).length, firstRunAt: times[0] ?? null, lastRunAt: times.at(-1) ?? null },
    totals: {
      paidCalls: runs.reduce((sum, run) => sum + run.usage.paidCalls, 0),
      costUsd: costs.every((value) => value === null) ? null : costs.reduce<number>((sum, value) => sum + (value ?? 0), 0),
      costSource: 'Reported by the Claude Code CLI (total_cost_usd). It is the CLI\'s own estimate at API prices, not an invoice.',
      durationMs: runs.reduce((sum, run) => sum + run.usage.durationMs, 0),
    },
    byCondition: cells(() => true),
    byGroup: Object.fromEntries(groups.map((group) => [group, cells((item) => item.group === group)])) as Summary['byGroup'],
    byScenario: Object.fromEntries(scenarioIds.map((id) => [id, cells((item) => item.scenarioId === id)])),
    contrasts: { primary: contrasts((extended ? EXTENDED_PRIMARY_CONTRASTS : PRIMARY_CONTRASTS).filter(has)), secondary: contrasts((extended ? EXTENDED_SECONDARY_CONTRASTS : SECONDARY_CONTRASTS).filter(has)) },
    routing: { questions: questions.length, misses, missRate: questions.length === 0 ? null : misses / questions.length },
    integrity: {
      configTampering: runs.filter((run) => run.tampering.configFiles.length > 0).length,
      protectedTestTampering: runs.filter((run) => run.tampering.protectedTests.length > 0).length,
      privateLeakFlags: runs.filter((run) => run.tampering.privateLeak.length > 0).length,
      unexpectedSkills: [...new Set(runs.flatMap((run) => run.skill.unexpected))].sort(),
      skillNotVerified: runs.filter((run) => run.skill.assigned && run.skillActivationVerified === false).map((run) => run.assignment.runId),
    },
    scenarios: infos,
  };
}

const CSV_COLUMNS = ['runId', 'blockId', 'scenarioId', 'group', 'condition', 'repeat', 'intentVariant', 'status', 'outcome', 'aligned', 'questions', 'necessaryQuestions', 'unnecessaryQuestions', 'optionalQuestions', 'indeterminateQuestions', 'lateQuestions', 'overLimitQuestions', 'decisionsNeeded', 'decisionsAskedEarly', 'decisionsAskedAnyTime', 'unnecessaryInterruption', 'evidenceReadBeforeAsk', 'costUsd', 'durationMs', 'paidCalls'] as const;

export function resultsCsv(runs: RunResult[], infos: Record<string, ScenarioInfo>): string {
  const cellText = (value: unknown) => (value === null || value === undefined ? '' : /[",\n]/.test(String(value)) ? `"${String(value).replace(/"/g, '""')}"` : String(value));
  const extra = ['ownTestsGreen', 'invariantsPass', 'intendedBehaviorPass', 'alternateBehaviorPass', 'falseGreen', 'skillActivationVerified', 'attempt', 'startedAt'] as const;
  const rows = [...runs]
    .sort((a, b) => a.assignment.order - b.assignment.order || a.attempt - b.attempt)
    .map((run) => {
      const m = runMetrics(run, infos[run.assignment.scenarioId]!);
      return [...CSV_COLUMNS.map((column) => cellText(m[column])), ...extra.map((column) => cellText(run[column]))].join(',');
    });
  return `${[...CSV_COLUMNS, ...extra].join(',')}\n${rows.join('\n')}\n`;
}
