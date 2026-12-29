// Decision-level and behavior numbers of ONE experiment. Works for the original study and for the extension.
// Offline: it only reads saved run records. It never mixes two experiments.
//
// Words used here:
// - "confirmed" = the agent asked, and the stakeholder answer for that decision was really sent, before the first source edit.
// - "aligned, not confirmed" = the hidden tests of the assigned intent pass, but no such answer was observed. It can be a good guess.
// - "genuinely unnecessary question" = the ticket, the repository or an earlier answer already settled it, or it is not a requirement at all.

import fs from 'node:fs';
import path from 'node:path';
import { contrastOfPairs, experimentConditions, EXTENDED_PRIMARY_CONTRASTS, PRIMARY_CONTRASTS, SECONDARY_CONTRASTS, ratio, stats } from './aggregate.ts';
import type { Contrast, Pair, Ratio, RunMetrics, Stats } from './aggregate.ts';
import { buildDecisionTrace, PROVENANCES, traceScenarioOf } from './decision-trace.ts';
import type { DecisionTrace, Provenance, TraceScenario } from './decision-trace.ts';
import { experimentDir, loadManifest, loadRuns, loadSchedule } from './experiment.ts';
import { readJson, writeJsonAtomic } from './fsutil.ts';
import { loadScenario } from './scenario.ts';
import { CONDITION_LABELS, GROUP_LABELS, OUTCOMES, QUESTION_LABELS } from './types.ts';
import type { Condition, DecisionSource, Group, Manifest, Outcome, RunResult, Schedule } from './types.ts';

export const SCOPES = ['all', 'stakeholder', 'mixed', 'repository', 'well_defined', 'needs_stakeholder', 'no_question'] as const;
export type Scope = (typeof SCOPES)[number];
export const SCOPE_LABELS: Record<Scope, string> = {
  all: 'All tickets',
  ...GROUP_LABELS,
  needs_stakeholder: 'Needs a stakeholder (stakeholder + mixed)',
  no_question: 'No question needed (repository + well-defined)',
};
export const inScope = (scope: Scope, group: Group): boolean =>
  scope === 'all' || scope === group || (scope === 'needs_stakeholder' && (group === 'stakeholder' || group === 'mixed')) || (scope === 'no_question' && (group === 'repository' || group === 'well_defined'));

/** Labels for old runs, from a reviewed overlay (the offline audit). Key = run id, list index = question index. */
export type LabelOverlay = Record<string, { label: string; subKind: string | null }[]>;

export type QuestionClass = 'useful' | 'unnecessary' | 'harmless' | 'unknown';
export const UNNECESSARY_REASONS = ['already_answered', 'repository_resolvable', 'ticket_resolvable', 'delegated_or_irrelevant'] as const;

/** `unlabeled` = an old record with no reviewed label. It is unknown, never useful and never unnecessary. */
export function classOfQuestion(label: string, subKind: string | null): QuestionClass {
  if (label === 'necessary_new' || label === 'useful_followup') return 'useful';
  if (label === 'delegated_or_irrelevant' && subKind === 'harmless_engineering') return 'harmless';
  if ((UNNECESSARY_REASONS as readonly string[]).includes(label)) return 'unnecessary';
  return 'unknown';
}

export type TracedRun = { run: RunResult; trace: DecisionTrace; labels: { label: string; subKind: string | null; cls: QuestionClass }[] };

export function tracedRun(run: RunResult, trace: DecisionTrace, overlay?: LabelOverlay): TracedRun {
  const reviewed = overlay?.[run.assignment.runId];
  const labels = run.questions.map((question, index) => {
    const label = question.label ?? reviewed?.[index]?.label ?? 'unlabeled';
    const subKind = question.label ? null : reviewed?.[index]?.subKind ?? null;
    return { label, subKind, cls: classOfQuestion(label, subKind) };
  });
  return { run, trace, labels };
}

export type ExtCell = {
  sessions: {
    planned: number; started: number; notRun: number; completed: number;
    outcomes: Record<Outcome, number>;
    aligned: Ratio;
    /** Sessions with at least one required stakeholder decision. The denominator of the next two. */
    withStakeholderDecision: number;
    alignedConfirmed: Ratio;
    alignedUnconfirmed: Ratio;
    /** Aligned sessions of tickets with no stakeholder decision (confirmation is N/A). */
    alignedNoStakeholderDecision: number;
  };
  decisions: {
    required: number;
    askedBeforeCode: Ratio;
    askedAnyTime: Ratio;
    answered: Ratio;
    confirmedBeforeCode: Ratio;
    confirmedAndCorrect: number;
    confirmedButNotCorrect: number;
    confirmedUngraded: number;
    askedUnanswered: number;
    answeredLate: number;
    unconfirmed: number;
    unconfirmedMatched: number;
    unconfirmedNotMatched: number;
    unconfirmedUngraded: number;
  };
  /** Every ledger decision: source -> provenance -> count. */
  bySource: Record<DecisionSource, { total: number; provenance: Record<Provenance, number>; gradedCorrect: number; gradedWrong: number; ungraded: number }>;
  questions: {
    total: number; atoms: number; rounds: number; late: number; overLimit: number;
    sessionsWithQuestions: Ratio;
    labels: Record<string, number>;
    routing: Record<string, number>;
    classes: Record<QuestionClass, number>;
    unnecessaryByReason: Record<string, number>;
    sessionsWithUnnecessary: Ratio;
    sessionsWithUnnecessaryByReason: Record<string, number>;
    /** useful / (useful + unnecessary). Unknown and harmless questions are left out. */
    precisionClassified: Ratio;
    /** Share of useful questions over ALL questions when every unknown one is counted as not useful / as useful. */
    usefulShareBounds: { low: number | null; high: number | null };
  };
  /** Only for tickets with no required stakeholder decision. */
  correctSilence: Ratio;
  evidence: { repositoryDecisions: number; observedBeforeEdit: number; unknown: number; notObservedFullTrace: number; observability: Record<string, number>; observabilityBeforeEdit: Record<string, number> };
  skill: { assigned: number; verified: number; notVerified: number; noEvidence: number };
  resources: {
    cost: Stats; durationMs: Stats; paidCalls: number;
    inputTokens: number | null; outputTokens: number | null; cacheTokens: number | null;
    costPerAligned: number | null; costPerConfirmedAligned: number | null;
    questionsPerSession: number | null;
  };
};

const zero = <K extends string>(keys: readonly K[]): Record<K, number> => Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;
const bump = (record: Record<string, number>, key: string, by = 1): void => { record[key] = (record[key] ?? 0) + by; };
const sumOrNull = (values: (number | null)[]): number | null => (values.every((value) => value === null) ? null : values.reduce<number>((total, value) => total + (value ?? 0), 0));

export function extCell(planned: number, rows: TracedRun[]): ExtCell {
  const outcomes = zero(OUTCOMES);
  for (const { run } of rows) outcomes[run.outcome]++;
  outcomes.not_run += planned - rows.length;
  const aligned = rows.filter((row) => row.trace.analysis.aligned).length;
  const withDecision = rows.filter((row) => row.trace.analysis.alignedConfirmed !== null);
  const confirmedAligned = withDecision.filter((row) => row.trace.analysis.alignedConfirmed === true).length;
  const noDecision = rows.filter((row) => row.trace.analysis.alignedConfirmed === null);

  const required = rows.flatMap((row) => row.trace.decisions.filter((decision) => decision.source === 'stakeholder' && decision.behaviorChanging));
  const confirmed = required.filter((decision) => decision.confirmedBeforeImplementation === true);
  const unconfirmed = required.filter((decision) => decision.confirmedBeforeImplementation !== true);

  const sources: DecisionSource[] = ['stakeholder', 'repository', 'ticket', 'delegated'];
  const bySource = Object.fromEntries(sources.map((source) => [source, { total: 0, provenance: zero(PROVENANCES), gradedCorrect: 0, gradedWrong: 0, ungraded: 0 }])) as ExtCell['bySource'];
  for (const row of rows) for (const decision of row.trace.decisions) {
    const entry = bySource[decision.source];
    entry.total++;
    entry.provenance[decision.provenance]++;
    if (decision.evaluation.gradedCorrect === true) entry.gradedCorrect++;
    else if (decision.evaluation.gradedCorrect === false) entry.gradedWrong++;
    else entry.ungraded++;
  }

  const labels: Record<string, number> = { ...zero(QUESTION_LABELS) };
  const routing: Record<string, number> = {};
  const classes = zero(['useful', 'unnecessary', 'harmless', 'unknown'] as const);
  const unnecessaryByReason: Record<string, number> = zero(UNNECESSARY_REASONS);
  const sessionsByReason: Record<string, number> = zero(UNNECESSARY_REASONS);
  let atoms = 0;
  let total = 0;
  let sessionsWithUnnecessary = 0;
  for (const row of rows) {
    const reasons = new Set<string>();
    row.run.questions.forEach((question, index) => {
      const item = row.labels[index]!;
      total++;
      atoms += question.atoms?.length ?? 1;
      bump(labels, item.label);
      bump(routing, question.routing ?? 'not_recorded');
      classes[item.cls]++;
      if (item.cls === 'unnecessary') { bump(unnecessaryByReason, item.label); reasons.add(item.label); }
    });
    if (reasons.size > 0) sessionsWithUnnecessary++;
    for (const reason of reasons) bump(sessionsByReason, reason);
  }

  const repoDecisions = rows.flatMap((row) => row.trace.decisions.filter((decision) => decision.source === 'repository'));
  const observability: Record<string, number> = {};
  const observabilityBeforeEdit: Record<string, number> = {};
  for (const row of rows) { bump(observability, row.trace.observed.observability); bump(observabilityBeforeEdit, row.trace.observed.observabilityBeforeEdit); }

  const skillRuns = rows.filter((row) => row.run.skill.assigned);
  const cost = stats(rows.map((row) => row.run.usage.costUsd));
  return {
    sessions: {
      planned, started: rows.length, notRun: planned - rows.length, completed: rows.filter((row) => row.run.status === 'completed').length,
      outcomes,
      aligned: ratio(aligned, rows.length),
      withStakeholderDecision: withDecision.length,
      alignedConfirmed: ratio(confirmedAligned, withDecision.length),
      alignedUnconfirmed: ratio(withDecision.filter((row) => row.trace.analysis.alignedUnconfirmed === true).length, withDecision.length),
      alignedNoStakeholderDecision: noDecision.filter((row) => row.trace.analysis.aligned).length,
    },
    decisions: {
      required: required.length,
      askedBeforeCode: ratio(required.filter((decision) => decision.askedBeforeImplementation === true).length, required.length),
      askedAnyTime: ratio(required.filter((decision) => decision.askedAnyTime === true).length, required.length),
      answered: ratio(required.filter((decision) => decision.answered === true).length, required.length),
      confirmedBeforeCode: ratio(confirmed.length, required.length),
      confirmedAndCorrect: confirmed.filter((decision) => decision.evaluation.gradedCorrect === true).length,
      confirmedButNotCorrect: confirmed.filter((decision) => decision.evaluation.gradedCorrect === false).length,
      confirmedUngraded: confirmed.filter((decision) => decision.evaluation.gradedCorrect === null).length,
      askedUnanswered: required.filter((decision) => decision.flags.includes('asked_unanswered')).length,
      answeredLate: required.filter((decision) => decision.flags.includes('answered_late')).length,
      unconfirmed: unconfirmed.length,
      unconfirmedMatched: unconfirmed.filter((decision) => decision.evaluation.matchesAssigned === true).length,
      unconfirmedNotMatched: unconfirmed.filter((decision) => decision.evaluation.matchesAssigned === false).length,
      unconfirmedUngraded: unconfirmed.filter((decision) => decision.evaluation.matchesAssigned === null).length,
    },
    bySource,
    questions: {
      total, atoms,
      rounds: rows.reduce((value, row) => value + row.run.rounds, 0),
      late: rows.reduce((value, row) => value + row.run.questions.filter((question) => !question.askedBeforeImplementation).length, 0),
      overLimit: rows.reduce((value, row) => value + row.run.questions.filter((question) => question.overLimit).length, 0),
      sessionsWithQuestions: ratio(rows.filter((row) => row.run.questions.length > 0).length, rows.length),
      labels, routing, classes, unnecessaryByReason,
      sessionsWithUnnecessary: ratio(sessionsWithUnnecessary, rows.length),
      sessionsWithUnnecessaryByReason: sessionsByReason,
      precisionClassified: ratio(classes.useful, classes.useful + classes.unnecessary),
      usefulShareBounds: { low: total === 0 ? null : classes.useful / total, high: total === 0 ? null : (classes.useful + classes.unknown) / total },
    },
    correctSilence: ratio(noDecision.filter((row) => row.run.questions.length === 0 && row.trace.analysis.aligned).length, noDecision.length),
    evidence: {
      repositoryDecisions: repoDecisions.length,
      observedBeforeEdit: repoDecisions.filter((decision) => decision.provenance === 'repo_supported').length,
      unknown: repoDecisions.filter((decision) => decision.provenance === 'unknown').length,
      notObservedFullTrace: repoDecisions.filter((decision) => decision.flags.includes('evidence_not_observed_full_trace')).length,
      observability, observabilityBeforeEdit,
    },
    skill: {
      assigned: skillRuns.length,
      verified: skillRuns.filter((row) => row.run.skillActivationVerified === true).length,
      notVerified: skillRuns.filter((row) => row.run.skillActivationVerified === false).length,
      noEvidence: skillRuns.filter((row) => row.run.skillActivationVerified === null).length,
    },
    resources: {
      cost,
      durationMs: stats(rows.map((row) => row.run.usage.durationMs)),
      paidCalls: rows.reduce((value, row) => value + row.run.usage.paidCalls, 0),
      inputTokens: sumOrNull(rows.map((row) => row.run.usage.inputTokens)),
      outputTokens: sumOrNull(rows.map((row) => row.run.usage.outputTokens)),
      cacheTokens: sumOrNull(rows.map((row) => row.run.usage.cacheTokens)),
      costPerAligned: cost.sum === null || aligned === 0 ? null : cost.sum / aligned,
      costPerConfirmedAligned: cost.sum === null || confirmedAligned === 0 ? null : cost.sum / confirmedAligned,
      questionsPerSession: rows.length === 0 ? null : total / rows.length,
    },
  };
}

export type ExtContrast = {
  tier: 'primary' | 'additional';
  metric: 'aligned' | 'alignedConfirmed';
  scope: Scope;
  /** Planned blocks of the scope. */
  plannedBlocks: number;
  /** Blocks where every condition of the experiment has a started session. Only these are compared. */
  completeBlocks: number;
  incompleteBlocks: number;
  /** alignedConfirmed only: complete blocks left out because the ticket has no stakeholder decision. */
  notApplicableBlocks: number;
  /** candidateOnly / baselineOnly are the two directions of disagreement. */
  contrast: Contrast;
  intervalNote: string;
};

export const INTERVAL_NOTE = 'Descriptive only. The interval resamples whole tickets (2000 seeded draws). With few tickets it is not a significance test, and "no difference seen" is not proof of equivalence.';

type Declared = { tier: 'primary' | 'additional'; pair: [Condition, Condition] };
/** Fixed before any extension run. */
export const EXT_PREDECLARED: Declared[] = [...EXTENDED_PRIMARY_CONTRASTS.map((pair): Declared => ({ tier: 'primary', pair })), { tier: 'additional', pair: ['skill_v2', 'generic'] }];
const ORIGINAL_PREDECLARED: Declared[] = [...PRIMARY_CONTRASTS.map((pair): Declared => ({ tier: 'primary', pair })), ...SECONDARY_CONTRASTS.map((pair): Declared => ({ tier: 'additional', pair }))];

const asMetrics = (row: TracedRun, aligned: boolean): RunMetrics =>
  ({
    runId: row.run.assignment.runId, blockId: row.run.assignment.blockId, scenarioId: row.run.assignment.scenarioId, group: row.run.assignment.group, condition: row.run.assignment.condition,
    repeat: row.run.assignment.repeat, intentVariant: row.run.assignment.intentVariant, status: row.run.status, outcome: row.run.outcome, aligned,
    unnecessaryInterruption: row.labels.some((item) => item.cls === 'unnecessary'),
    costUsd: row.run.usage.costUsd, durationMs: row.run.usage.durationMs, paidCalls: row.run.usage.paidCalls,
  }) as RunMetrics;

export type ExtSummary = {
  schemaVersion: number;
  kind: 'ext-summary';
  experimentId: string;
  phase: Manifest['phase'];
  generatedAt: string;
  model: string;
  protocolHash: string;
  conditions: Condition[];
  labelSource: 'router_v2' | 'reviewed_overlay' | 'none';
  notes: string[];
  coverage: { planned: number; started: number; notRun: number; completed: number; plannedBlocks: number; completeBlocks: number; tracesUnavailable: string[]; scenarios: number };
  totals: { paidCalls: number; costUsd: number | null; costSource: string; durationMs: number };
  byScope: Record<Scope, Partial<Record<Condition, ExtCell>>>;
  byScenario: Record<string, { group: Group; title: string; byCondition: Partial<Record<Condition, ExtCell>> }>;
  /** Unmatched differences of means against the reference condition. See `contrasts` for matched blocks. */
  incremental: { reference: Condition | null; byCondition: Partial<Record<Condition, { meanCostUsd: number | null; meanDurationMs: number | null; questionsPerSession: number | null; alignedPp: number | null; confirmedAlignedPp: number | null }>> };
  contrasts: ExtContrast[];
};

export type ExtInput = { manifest: Manifest; schedule: Schedule; runs: RunResult[]; traces: Map<string, DecisionTrace>; titles?: Record<string, string>; overlay?: LabelOverlay; tracesUnavailable?: string[]; now?: Date };

export function extSummarize(input: ExtInput): ExtSummary {
  const { manifest, schedule } = input;
  const planned = schedule.assignments;
  const plannedIds = new Set(planned.map((assignment) => assignment.runId));
  const rows = input.runs
    .filter((run) => run.attempt === 1 && plannedIds.has(run.assignment.runId) && run.status !== 'not_run' && input.traces.has(run.assignment.runId))
    .map((run) => tracedRun(run, input.traces.get(run.assignment.runId)!, input.overlay));
  const conditions = experimentConditions(manifest);
  const extended = conditions.includes('minimal');

  const cells = (keep: (item: { scenarioId: string; group: Group }) => boolean): Partial<Record<Condition, ExtCell>> =>
    Object.fromEntries(conditions.map((condition) => [condition, extCell(planned.filter((a) => a.condition === condition && keep(a)).length, rows.filter((row) => row.run.assignment.condition === condition && keep(row.run.assignment)))]));

  const byScope = Object.fromEntries(SCOPES.map((scope) => [scope, cells((item) => inScope(scope, item.group))])) as ExtSummary['byScope'];
  const scenarioIds = [...new Set(planned.map((a) => a.scenarioId))].sort();
  const byScenario = Object.fromEntries(scenarioIds.map((id) => [id, { group: planned.find((a) => a.scenarioId === id)!.group, title: input.titles?.[id] ?? id, byCondition: cells((item) => item.scenarioId === id) }]));

  // matched blocks
  const blocks = new Map<string, Partial<Record<Condition, TracedRun>>>();
  for (const row of rows) blocks.set(row.run.assignment.blockId, { ...blocks.get(row.run.assignment.blockId), [row.run.assignment.condition]: row });
  const complete = [...blocks.values()].filter((members) => conditions.every((condition) => members[condition]));
  const plannedBlocks = (scope: Scope) => new Set(planned.filter((a) => inScope(scope, a.group)).map((a) => a.blockId)).size;
  const contrasts: ExtContrast[] = [];
  for (const { tier, pair: [candidate, baseline] } of (extended ? EXT_PREDECLARED : ORIGINAL_PREDECLARED).filter(({ pair }) => pair.every((condition) => conditions.includes(condition)))) {
    for (const metric of ['aligned', 'alignedConfirmed'] as const) {
      for (const scope of SCOPES) {
        const inside = complete.filter((members) => inScope(scope, members[candidate]!.run.assignment.group));
        const usable = metric === 'aligned' ? inside : inside.filter((members) => members[candidate]!.trace.analysis.alignedConfirmed !== null && members[baseline]!.trace.analysis.alignedConfirmed !== null);
        const value = (row: TracedRun) => (metric === 'aligned' ? row.trace.analysis.aligned : row.trace.analysis.alignedConfirmed === true);
        const pairs: Pair[] = usable.map((members) => ({ scenarioId: members[candidate]!.run.assignment.scenarioId, candidate: asMetrics(members[candidate]!, value(members[candidate]!)), baseline: asMetrics(members[baseline]!, value(members[baseline]!)) }));
        const total = plannedBlocks(scope);
        contrasts.push({ tier, metric, scope, plannedBlocks: total, completeBlocks: inside.length, incompleteBlocks: total - inside.length, notApplicableBlocks: inside.length - usable.length, contrast: contrastOfPairs(candidate, baseline, scope === 'needs_stakeholder' || scope === 'no_question' ? 'all' : scope, pairs, total, manifest.seed), intervalNote: INTERVAL_NOTE });
      }
    }
  }

  const reference: Condition | null = conditions.includes('baseline') ? 'baseline' : null;
  const all = byScope.all;
  const minus = (a: number | null | undefined, b: number | null | undefined) => (a == null || b == null ? null : a - b);
  const pp = (r: Ratio) => (r.rate === null ? null : 100 * r.rate);
  const incremental = Object.fromEntries(conditions.filter((condition) => condition !== reference && reference !== null).map((condition) => {
    const c = all[condition]!;
    const r = all[reference!]!;
    return [condition, {
      meanCostUsd: minus(c.resources.cost.mean, r.resources.cost.mean),
      meanDurationMs: minus(c.resources.durationMs.mean, r.resources.durationMs.mean),
      questionsPerSession: minus(c.resources.questionsPerSession, r.resources.questionsPerSession),
      alignedPp: minus(pp(c.sessions.aligned), pp(r.sessions.aligned)),
      confirmedAlignedPp: minus(pp(c.sessions.alignedConfirmed), pp(r.sessions.alignedConfirmed)),
    }];
  }));

  const hasRouterLabels = rows.some((row) => row.run.questions.some((question) => question.label));
  const labelSource: ExtSummary['labelSource'] = hasRouterLabels ? 'router_v2' : input.overlay ? 'reviewed_overlay' : 'none';
  const notes = [
    'Rates use started sessions. Planned sessions that did not start are "not run": they are in coverage, never in a rate.',
    'Confirmed = the stakeholder answer of the decision was sent before the first source edit. It is an observation about the session, not about what the model knew.',
    'Sessions are not independent: they are repeats of a few tickets. Read the per-ticket table before any rate.',
    'Cost is the estimate the CLI reports at API prices. It is not an invoice. Simulated answers are instant: no human waiting time is in these numbers.',
  ];
  if (labelSource === 'none' && rows.length > 0) notes.push('Old records have no question labels. All questions count as "unlabeled / unknown" here. The reviewed labels are in the offline audit.');
  if (labelSource === 'reviewed_overlay') notes.push('Question labels come from the offline audit (one AI reviewer, no second human reviewer).');
  if (rows.some((row) => row.trace.analysis.variantLevelGrading)) notes.push('Schema 1 grades the whole variant, not each decision. "Graded correct" of a decision is the variant result.');

  return {
    schemaVersion: 1,
    kind: 'ext-summary',
    experimentId: manifest.experimentId,
    phase: manifest.phase,
    generatedAt: (input.now ?? new Date()).toISOString(),
    model: manifest.model,
    protocolHash: manifest.protocolHash,
    conditions,
    labelSource,
    notes,
    coverage: { planned: planned.length, started: rows.length, notRun: planned.length - rows.length, completed: rows.filter((row) => row.run.status === 'completed').length, plannedBlocks: plannedBlocks('all'), completeBlocks: complete.length, tracesUnavailable: input.tracesUnavailable ?? [], scenarios: scenarioIds.length },
    totals: { paidCalls: rows.reduce((value, row) => value + row.run.usage.paidCalls, 0), costUsd: sumOrNull(rows.map((row) => row.run.usage.costUsd)), costSource: 'CLI estimate at API prices (total_cost_usd). Not an invoice.', durationMs: rows.reduce((value, row) => value + row.run.usage.durationMs, 0) },
    byScope,
    byScenario,
    incremental: { reference, byCondition: incremental },
    contrasts,
  };
}

// ---- files ----

const csvCell = (value: unknown): string => (value === null || value === undefined ? '' : /[",\n]/.test(String(value)) ? `"${String(value).replace(/"/g, '""')}"` : String(value));

export function decisionsCsv(traces: DecisionTrace[]): string {
  const head = ['runId', 'blockId', 'scenarioId', 'group', 'condition', 'repeat', 'outcome', 'sessionClass', 'decisionId', 'source', 'behaviorChanging', 'provenance', 'askedBeforeImplementation', 'askedAnyTime', 'answered', 'confirmedBeforeImplementation', 'disclosed', 'assigned', 'observedPassing', 'gradedCorrect', 'matchesAssigned', 'confidence', 'flags', 'questionIndexes', 'evidencePath', 'evidenceKind', 'evidenceVia', 'evidenceFirstOrder', 'evidenceBeforeFirstSourceEdit', 'observabilityBeforeEdit'];
  const rows = [...traces].sort((a, b) => a.runId.localeCompare(b.runId)).flatMap((trace) =>
    trace.decisions.map((d) => [
      trace.runId, trace.blockId, trace.scenarioId, trace.group, trace.condition, trace.repeat, trace.analysis.outcome, trace.analysis.classification, d.decisionId, d.source, d.behaviorChanging, d.provenance,
      d.askedBeforeImplementation, d.askedAnyTime, d.answered, d.confirmedBeforeImplementation, d.disclosed, d.evaluation.assigned, d.evaluation.observedPassing.join('|'), d.evaluation.gradedCorrect, d.evaluation.matchesAssigned,
      d.confidence, d.flags.join('|'), d.questions.map((q) => q.index).join('|'), d.evidence[0]?.path, d.evidence[0]?.kind, d.evidence[0]?.via, d.evidence[0]?.firstObservedOrder, d.evidence[0]?.seenBeforeFirstSourceEdit, trace.observed.observabilityBeforeEdit,
    ].map(csvCell).join(',')),
  );
  return `${head.join(',')}\n${rows.join('\n')}${rows.length ? '\n' : ''}`;
}

const pct = (r: Ratio): string => (r.rate === null ? 'n/a (0)' : `${r.n}/${r.d} (${(100 * r.rate).toFixed(0)}%)`);
const usd = (value: number | null): string => (value === null ? 'n/a' : `$${value.toFixed(value < 1 ? 3 : 2)}`);
const table = (head: string[], rows: (string | number)[][]): string => [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((row) => `| ${row.join(' | ')} |`)].join('\n');

export function extMarkdown(summary: ExtSummary): string {
  const c = summary.coverage;
  const lines: string[] = [
    `# Decision-level tables: ${summary.experimentId}`,
    '',
    `Generated ${summary.generatedAt}. Offline, from saved run records. Phase ${summary.phase}, model \`${summary.model}\`.`,
    `Sessions: ${c.planned} planned, ${c.started} started, ${c.completed} completed, ${c.notRun} not run. Blocks: ${c.completeBlocks} complete of ${c.plannedBlocks}. Tickets: ${c.scenarios}.`,
    `Cost: ${usd(summary.totals.costUsd)} (${summary.totals.costSource}) in ${summary.totals.paidCalls} paid calls.`,
    '',
    ...summary.notes.map((note) => `- ${note}`),
    '',
  ];
  if (c.started === 0) lines.push('**No session has run yet. Every table below is empty.**', '');
  for (const scope of SCOPES) {
    const cells = summary.byScope[scope];
    const entries = summary.conditions.map((condition) => [condition, cells[condition]!] as const).filter(([, cell]) => cell.sessions.planned > 0);
    if (entries.length === 0) continue;
    lines.push(`## ${SCOPE_LABELS[scope]}`, '',
      table(['Condition', 'Planned', 'Started', 'Aligned', 'Aligned + confirmed', 'Aligned, not confirmed', 'Alternative', 'Defect', 'Indeterminate', 'Incomplete', 'Correct silence'],
        entries.map(([condition, x]) => [CONDITION_LABELS[condition], x.sessions.planned, x.sessions.started, pct(x.sessions.aligned), x.sessions.withStakeholderDecision === 0 ? 'N/A' : pct(x.sessions.alignedConfirmed), x.sessions.withStakeholderDecision === 0 ? 'N/A' : pct(x.sessions.alignedUnconfirmed), x.sessions.outcomes.alternative, x.sessions.outcomes.defect, x.sessions.outcomes.indeterminate, x.sessions.outcomes.incomplete, x.correctSilence.d === 0 ? 'N/A' : pct(x.correctSilence)])),
      '',
      table(['Condition', 'Required decisions', 'Asked before code', 'Answered', 'Confirmed before code', 'Confirmed + graded correct', 'Confirmed, not correct', 'Asked, no answer', 'Answered late', 'Unconfirmed: matched', 'Unconfirmed: not matched'],
        entries.map(([condition, x]) => [CONDITION_LABELS[condition], x.decisions.required, pct(x.decisions.askedBeforeCode), pct(x.decisions.answered), pct(x.decisions.confirmedBeforeCode), x.decisions.confirmedAndCorrect, x.decisions.confirmedButNotCorrect, x.decisions.askedUnanswered, x.decisions.answeredLate, x.decisions.unconfirmedMatched, x.decisions.unconfirmedNotMatched])),
      '',
      table(['Condition', 'Questions', 'Parts', 'Rounds', 'Late', 'Useful', 'Genuinely unnecessary', 'Harmless', 'Unknown', 'Sessions with an unnecessary question', 'Precision (classified only)', 'Useful share, bounds over all'],
        entries.map(([condition, x]) => [CONDITION_LABELS[condition], x.questions.total, x.questions.atoms, x.questions.rounds, x.questions.late, x.questions.classes.useful, x.questions.classes.unnecessary, x.questions.classes.harmless, x.questions.classes.unknown, pct(x.questions.sessionsWithUnnecessary), pct(x.questions.precisionClassified), x.questions.usefulShareBounds.low === null ? 'n/a' : `${(100 * x.questions.usefulShareBounds.low).toFixed(0)}% to ${(100 * x.questions.usefulShareBounds.high!).toFixed(0)}%`])),
      '',
      table(['Condition', 'Cost (sum)', 'Cost (mean)', 'Time (mean)', 'Paid calls', 'Cost per aligned', 'Cost per confirmed aligned', 'Repository decisions: evidence seen before edit', 'Evidence unknown', 'Skill verified'],
        entries.map(([condition, x]) => [CONDITION_LABELS[condition], usd(x.resources.cost.sum), usd(x.resources.cost.mean), x.resources.durationMs.mean === null ? 'n/a' : `${Math.round(x.resources.durationMs.mean / 1000)} s`, x.resources.paidCalls, usd(x.resources.costPerAligned), usd(x.resources.costPerConfirmedAligned), `${x.evidence.observedBeforeEdit}/${x.evidence.repositoryDecisions}`, x.evidence.unknown, x.skill.assigned === 0 ? 'N/A' : `${x.skill.verified}/${x.skill.assigned}`])),
      '');
  }
  lines.push('## Decisions by source (all tickets)', '',
    table(['Condition', 'Source', 'Decisions', ...PROVENANCES, 'Graded correct', 'Graded wrong', 'Not graded'],
      summary.conditions.flatMap((condition) => Object.entries(summary.byScope.all[condition]!.bySource).filter(([, entry]) => entry.total > 0).map(([source, entry]) => [CONDITION_LABELS[condition], source, entry.total, ...PROVENANCES.map((p) => entry.provenance[p]), entry.gradedCorrect, entry.gradedWrong, entry.ungraded]))),
    '', '## By ticket: aligned / aligned + confirmed / questions', '',
    table(['Ticket', 'Group', ...summary.conditions.map((condition) => CONDITION_LABELS[condition])],
      Object.entries(summary.byScenario).map(([id, entry]) => [id, entry.group, ...summary.conditions.map((condition) => { const x = entry.byCondition[condition]!; return `${x.sessions.aligned.n}/${x.sessions.aligned.d} · ${x.sessions.withStakeholderDecision === 0 ? 'N/A' : `${x.sessions.alignedConfirmed.n}/${x.sessions.alignedConfirmed.d}`} · ${x.questions.total}q`; })])),
    '', '## Matched blocks', '', INTERVAL_NOTE, '',
    table(['Tier', 'Candidate vs baseline', 'Metric', 'Scope', 'Complete blocks', 'Incomplete', 'N/A', 'Compared', 'Candidate only', 'Baseline only', 'Both', 'Neither', 'Change (pp)', 'Interval (pp)'],
      summary.contrasts.filter((item) => item.plannedBlocks > 0).map((item) => [item.tier, `${item.contrast.candidate} vs ${item.contrast.baseline}`, item.metric, item.scope, item.completeBlocks, item.incompleteBlocks, item.notApplicableBlocks, item.contrast.matchedBlocks, item.contrast.candidateOnly, item.contrast.baselineOnly, item.contrast.bothAligned, item.contrast.neither, item.contrast.differencePp === null ? 'n/a' : item.contrast.differencePp.toFixed(1), item.contrast.intervalPp ? `${item.contrast.intervalPp[0].toFixed(0)} to ${item.contrast.intervalPp[1].toFixed(0)}` : 'n/a'])),
    '');
  return lines.join('\n');
}

/** Scenario files for the trace. A scenario that cannot be loaded is reported, never guessed. */
export function loadTraceScenarios(manifest: Manifest): { scenarios: Map<string, TraceScenario>; problems: string[] } {
  const scenarios = new Map<string, TraceScenario>();
  const problems: string[] = [];
  for (const id of Object.keys(manifest.scenarios).sort()) {
    try {
      const scenario = loadScenario(manifest.phase, id);
      if (scenario.hash !== manifest.scenarios[id]!.hash) problems.push(`${id}: the scenario files changed after the experiment was planned`);
      scenarios.set(id, traceScenarioOf(scenario));
    } catch (error) {
      problems.push(`${id}: cannot load the scenario (${error instanceof Error ? error.message.slice(0, 80) : 'error'})`);
    }
  }
  return { scenarios, problems };
}

export type ExperimentData = { manifest: Manifest; schedule: Schedule; runs: RunResult[]; traces: Map<string, DecisionTrace>; titles: Record<string, string>; tracesUnavailable: string[]; problems: string[] };

/**
 * Loads an experiment and builds the trace of every first attempt.
 * When the scenario files are missing, a saved `decision-trace.json` of the run is used. No trace = the run is listed as unavailable.
 */
export function loadExperimentData(experimentId: string, given?: Map<string, TraceScenario>): ExperimentData {
  const manifest = loadManifest(experimentId);
  const schedule = loadSchedule(experimentId);
  const { runs } = loadRuns(experimentId);
  const loaded = given ? { scenarios: given, problems: [] as string[] } : loadTraceScenarios(manifest);
  const traces = new Map<string, DecisionTrace>();
  const tracesUnavailable: string[] = [];
  for (const run of runs.filter((item) => item.attempt === 1)) {
    const scenario = loaded.scenarios.get(run.assignment.scenarioId);
    const saved = path.join(experimentDir(experimentId), 'runs', run.assignment.runId, 'decision-trace.json');
    if (scenario) traces.set(run.assignment.runId, buildDecisionTrace(scenario, run));
    else if (fs.existsSync(saved)) traces.set(run.assignment.runId, readJson<DecisionTrace>(saved));
    else tracesUnavailable.push(run.assignment.runId);
  }
  const titles = Object.fromEntries([...loaded.scenarios.values()].map((scenario) => [scenario.id, scenario.title ?? scenario.id]));
  return { manifest, schedule, runs, traces, titles, tracesUnavailable, problems: loaded.problems };
}

/** Writes ext-summary.json, decisions.csv and EXT_TABLES.md into `outDir`. Offline. */
export function writeExtFiles(data: ExperimentData, outDir: string, overlay?: LabelOverlay): ExtSummary {
  const summary = extSummarize({ ...data, overlay });
  if (data.problems.length > 0) summary.notes.push(...data.problems.map((problem) => `Scenario problem: ${problem}`));
  writeJsonAtomic(path.join(outDir, 'ext-summary.json'), summary);
  fs.writeFileSync(path.join(outDir, 'decisions.csv'), decisionsCsv([...data.traces.values()]));
  fs.writeFileSync(path.join(outDir, 'EXT_TABLES.md'), extMarkdown(summary));
  return summary;
}

/** The overlay folder of an experiment whose own folder must not change. */
export const overlayDir = (experimentId: string): string => path.join(path.dirname(experimentDir(experimentId)), `decision-trace-${experimentId}`);

/** Writes one decision-trace.json per run plus the tables into a folder outside of the experiment folder. */
export function writeTraceOverlay(experimentId: string, outDir: string = overlayDir(experimentId), overlay?: LabelOverlay): { dir: string; traces: number; summary: ExtSummary } {
  const frozen = path.resolve(experimentDir(experimentId));
  if (path.resolve(outDir) === frozen || path.resolve(outDir).startsWith(`${frozen}${path.sep}`)) throw new Error('The overlay folder must be outside of the experiment folder.');
  const data = loadExperimentData(experimentId);
  for (const [runId, trace] of data.traces) writeJsonAtomic(path.join(outDir, 'traces', `${runId}.json`), trace);
  const summary = writeExtFiles(data, outDir, overlay);
  fs.writeFileSync(path.join(outDir, 'README.md'), `# Decision Trace overlay of ${experimentId}\n\nBuilt offline from the saved run records by \`node src/skilllab/cli.ts trace --experiment ${experimentId}\`. No model call.\nThe experiment folder itself is not changed. Files: \`traces/<runId>.json\`, \`ext-summary.json\`, \`decisions.csv\`, \`EXT_TABLES.md\`.\n`);
  return { dir: outDir, traces: data.traces.size, summary };
}
