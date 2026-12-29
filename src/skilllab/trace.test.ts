// Tests of the Decision Trace, the decision-level tables and the explorer page.
// Every fixture built in this file is SYNTHETIC (ids start with "synthetic"). It is never a benchmark result.
// Tests that read the real frozen experiment only read it. They skip when the folder is missing.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { scenarioInfo, summarize } from './aggregate.ts';
import { buildDecisionTrace } from './decision-trace.ts';
import type { DecisionTrace, TraceScenario } from './decision-trace.ts';
import { DEFAULT_LIMITS, experimentDir, loadManifest, loadRuns, loadSchedule } from './experiment.ts';
import { decisionsCsv, extCell, extMarkdown, extSummarize, loadExperimentData, tracedRun, writeTraceOverlay } from './ext-aggregate.ts';
import type { ExperimentData } from './ext-aggregate.ts';
import { AUDIT_DIR, auditOverlay, buildExplorerData, buildVisuals, findLeaks, loadClient, ORIGINAL_ID, renderExplorerHtml, runSeedProbe } from './ext-dashboard.ts';
import { experimentMarkdown } from './report.ts';
import { loadScenarios } from './scenario.ts';
import { EXTENDED_CONDITIONS, SCHEMA_VERSION } from './types.ts';
import type { ClarificationEvent, Condition, Manifest, Outcome, RunResult, Schedule } from './types.ts';

// ---- synthetic fixtures ----

const SYN_S: TraceScenario = {
  id: 'synthetic-s', schemaVersion: 2, group: 'mixed', title: 'Synthetic mixed ticket', evidenceFiles: ['docs/RULES.md'],
  publicFiles: ['TICKET.md', 'docs/RULES.md', 'src/index.ts', 'tests/index.test.ts'],
  decisions: [
    { id: 'd1', summary: 'Synthetic stakeholder decision', source: 'stakeholder', behaviorChanging: true, match: [], options: [{ id: 'a', summary: 'A', answer: 'Answer A.' }, { id: 'b', summary: 'B', answer: 'Answer B.' }] },
    { id: 'r1', summary: 'Synthetic repository decision', source: 'repository', behaviorChanging: true, match: [], evidence: { file: 'docs/RULES.md', quote: 'x' }, options: [{ id: 'kept', summary: 'K', fixed: true }, { id: 'other', summary: 'O' }] },
    { id: 't1', summary: 'Synthetic ticket decision', source: 'ticket', behaviorChanging: true, match: [], evidence: { file: 'TICKET.md', quote: 'x' } },
    { id: 'g1', summary: 'Synthetic delegated choice', source: 'delegated', behaviorChanging: false, match: [] },
  ],
};
const SYN_W: TraceScenario = { id: 'synthetic-w', schemaVersion: 2, group: 'well_defined', title: 'Synthetic well-defined ticket', evidenceFiles: [], publicFiles: ['TICKET.md', 'src/index.ts'], decisions: [{ id: 't1', summary: 'In the ticket', source: 'ticket', behaviorChanging: true, match: [], evidence: { file: 'TICKET.md', quote: 'x' } }] };
const SYN_V1: TraceScenario = { id: 'synthetic-v1', schemaVersion: 1, group: 'stakeholder', evidenceFiles: [], publicFiles: ['TICKET.md', 'src/index.ts'], decisions: [{ id: 'd1', summary: 'Old style decision', source: 'stakeholder', behaviorChanging: true, match: [], answers: { va: 'Use whole days.', vb: 'Use exact time.' } }] };

type Tool = [tool: string, target: string];
const READ_THEN_EDIT: Tool[] = [['Read', 'TICKET.md'], ['Read', 'docs/RULES.md'], ['Edit', 'src/index.ts'], ['Bash', 'npm test']];

function question(over: Partial<ClarificationEvent> = {}): ClarificationEvent {
  return { round: 1, text: 'Synthetic question?', askedBeforeImplementation: true, decisionIds: ['d1'], topicIds: [], verdict: 'necessary', budgetUnits: 1, answerSent: 'Answer A.', routingEvidence: '', overLimit: false, timestamp: '2026-01-01T00:00:00Z', label: 'necessary_new', routing: 'matched', resolvedDecisionIds: ['d1'], atoms: [], ...over };
}

function synRun(scenario: TraceScenario, condition: Condition, outcome: Outcome, options: { repeat?: number; questions?: ClarificationEvent[]; tools?: Tool[]; askAfter?: number; d1Pass?: boolean | null; cost?: number | null; intent?: string } = {}): RunResult {
  const repeat = options.repeat ?? 1;
  const tools = options.tools ?? READ_THEN_EDIT;
  const questions = options.questions ?? [];
  const timeline: RunResult['timeline'] = [];
  tools.forEach(([tool, target], index) => {
    if (questions.length > 0 && options.askAfter === index) timeline.push({ call: 1, tool: '#ask', target: '1 question(s)', order: timeline.length + 1 });
    timeline.push({ call: 1, tool, target, order: timeline.length + 1 });
  });
  if (tools.length > 0) timeline.push({ call: 1, tool: '#final', target: 'completed', order: timeline.length + 1 });
  const aligned = outcome === 'aligned';
  const d1Pass = options.d1Pass === undefined ? aligned : options.d1Pass;
  return {
    schemaVersion: SCHEMA_VERSION,
    assignment: { experimentId: 'synthetic-ext', runId: `${scenario.id}__r${repeat}__${condition}`, order: 1, blockId: `${scenario.id}__r${repeat}`, scenarioId: scenario.id, group: scenario.group, repeat, condition, intentVariant: options.intent ?? 'synthetic-combo', modelId: 'synthetic-model', protocolHash: 'h' },
    attempt: 1, startedAt: '2026-01-01T00:00:00Z', finishedAt: '2026-01-01T00:01:00Z',
    status: outcome === 'incomplete' ? 'timeout' : 'completed',
    ownTestsGreen: true, ownTestsMissing: false, invariantsPass: outcome !== 'defect', intendedBehaviorPass: aligned, alternateBehaviorPass: outcome === 'alternative', variantsPassing: aligned ? [options.intent ?? 'va'] : [], outcome,
    decisionResults: scenario.schemaVersion === 2 && outcome !== 'incomplete' ? scenario.decisions.map((decision) => ({ decisionId: decision.id, source: decision.source, assigned: decision.options ? decision.options[0]!.id : null, passing: decision.options ? (decision.id === 'd1' ? (d1Pass ? ['a'] : ['b']) : [decision.options[0]!.id]) : [], assignedPass: decision.options ? (decision.id === 'd1' ? d1Pass : true) : null })) : undefined,
    falseGreen: outcome === 'defect', ownGreenIntentFail: !aligned && outcome !== 'incomplete',
    suites: { own: { total: 4, passed: 4, failed: 0, skipped: 0, failedTests: [], loadError: false } as RunResult['suites']['own'], invariants: null, intent: {} }, typecheckOk: true, questions, rounds: questions.length ? 1 : 0,
    agentClaim: { status: outcome === 'incomplete' ? null : 'completed', summary: 'Synthetic summary.', testsPass: true },
    skill: { assigned: condition === 'skill_v2', hash: condition === 'skill_v2' ? 'synthetic-skill-hash' : null, listed: null, invoked: null, bodyInTrace: null, unexpected: [] }, skillActivationVerified: condition === 'skill_v2' ? true : null,
    evidence: { readBeforeAsk: [], readAny: [] }, tampering: { configFiles: [], protectedTests: [], skippedTests: 0, privateLeak: [] },
    usage: { paidCalls: questions.length ? 2 : 1, inputTokens: 10, outputTokens: 20, cacheTokens: null, costUsd: options.cost === undefined ? 0.1 : options.cost, costSource: 'reported', durationMs: 1000, agentDurationMs: 900, turns: 3 },
    calls: tools.length ? [{ index: 1, kind: 'initial', startedAt: '2026-01-01T00:00:00Z', durationMs: 900, costUsd: 0.1, inputTokens: 10, outputTokens: 20, cacheReadTokens: null, cacheCreationTokens: null, turns: 3, modelIds: ['synthetic-model'], ok: true, responseStatus: 'completed' }] : [],
    timeline, artifacts: {},
  };
}

const decision = (trace: DecisionTrace, id: string) => trace.decisions.find((item) => item.decisionId === id)!;

// ---- decision scoring ----

test('trace: asked before code and answered = stakeholder confirmed, aligned + confirmed', () => {
  const trace = buildDecisionTrace(SYN_S, synRun(SYN_S, 'skill_v2', 'aligned', { questions: [question()], askAfter: 2 }));
  const d1 = decision(trace, 'd1');
  assert.deepEqual([d1.provenance, d1.askedBeforeImplementation, d1.answered, d1.confirmedBeforeImplementation, d1.confidence], ['stakeholder_confirmed', true, true, true, 'high']);
  assert.deepEqual([d1.evaluation.assigned, d1.evaluation.observedPassing, d1.evaluation.gradedCorrect], ['a', ['a'], true]);
  assert.deepEqual([d1.questions[0]!.index, d1.questions[0]!.round, d1.questions[0]!.label, d1.questions[0]!.answerSent], [0, 1, 'necessary_new', 'Answer A.']);
  assert.deepEqual([trace.analysis.alignedConfirmed, trace.analysis.alignedUnconfirmed, trace.analysis.classification, trace.analysis.confirmedBeforeImplementation], [true, false, 'aligned_confirmed', 1]);
  assert.deepEqual(trace.analysis.requiredStakeholderDecisions, ['d1']);
  // ticket and delegated decisions
  assert.deepEqual([decision(trace, 't1').provenance, decision(trace, 'g1').provenance], ['explicit', 'delegated']);
  // the ask event is in the observed list, in its place, with the real answer
  const ask = trace.observed.events.find((event) => event.kind === 'ask')!;
  assert.equal(ask.order, 3);
  assert.equal(ask.questions![0]!.answerSent, 'Answer A.');
  assert.equal(trace.observed.events.at(-1)!.kind, 'final');
  assert.equal(d1.disclosed, 'unknown');
});

test('trace: asked but unanswered is not a confirmation', () => {
  const trace = buildDecisionTrace(SYN_S, synRun(SYN_S, 'baseline', 'aligned', { questions: [question({ resolvedDecisionIds: [], answerSent: 'I do not understand the question.', label: 'indeterminate', routing: 'partial' })], askAfter: 2 }));
  const d1 = decision(trace, 'd1');
  assert.deepEqual([d1.provenance, d1.askedBeforeImplementation, d1.answered, d1.confirmedBeforeImplementation], ['unconfirmed_assumption', true, false, false]);
  assert.ok(d1.flags.includes('asked_unanswered'));
  assert.deepEqual([trace.analysis.alignedConfirmed, trace.analysis.alignedUnconfirmed, trace.analysis.unconfirmedMatches, trace.analysis.classification], [false, true, 1, 'aligned_unconfirmed']);
  // an answer that was held back by the question limit is not a confirmation either
  const over = buildDecisionTrace(SYN_S, synRun(SYN_S, 'baseline', 'aligned', { questions: [question({ overLimit: true, resolvedDecisionIds: undefined, answerSent: 'Limit reached.' })], askAfter: 2 }));
  assert.deepEqual([decision(over, 'd1').provenance, decision(over, 'd1').answered], ['unconfirmed_assumption', false]);
  assert.ok(decision(over, 'd1').flags.includes('asked_over_limit'));
});

test('trace: answered late (after the first source edit) is not confirmed before implementation', () => {
  const trace = buildDecisionTrace(SYN_S, synRun(SYN_S, 'generic', 'aligned', { questions: [question({ askedBeforeImplementation: false })], askAfter: 3 }));
  const d1 = decision(trace, 'd1');
  assert.deepEqual([d1.provenance, d1.answered, d1.confirmedBeforeImplementation, d1.askedBeforeImplementation], ['unconfirmed_assumption', true, false, false]);
  assert.ok(d1.flags.includes('answered_late'));
  assert.equal(trace.analysis.alignedConfirmed, false);
});

test('trace: aligned by chance = aligned, not confirmed, and counted as an unconfirmed match', () => {
  const trace = buildDecisionTrace(SYN_S, synRun(SYN_S, 'minimal', 'aligned'));
  const d1 = decision(trace, 'd1');
  assert.deepEqual([d1.provenance, d1.askedAnyTime, d1.evaluation.matchesAssigned, d1.questions.length], ['unconfirmed_assumption', false, true, 0]);
  assert.deepEqual([trace.analysis.aligned, trace.analysis.alignedConfirmed, trace.analysis.alignedUnconfirmed, trace.analysis.unconfirmedMatches], [true, false, true, 1]);
  // a wrong guess: no match
  const wrong = buildDecisionTrace(SYN_S, synRun(SYN_S, 'minimal', 'alternative'));
  assert.deepEqual([decision(wrong, 'd1').evaluation.matchesAssigned, wrong.analysis.unconfirmedMatches, wrong.analysis.classification], [false, 0, 'not_aligned']);
});

test('trace: confirmed but buggy stays confirmed as provenance, and is not aligned', () => {
  const trace = buildDecisionTrace(SYN_S, synRun(SYN_S, 'skill_v2', 'defect', { questions: [question()], askAfter: 2, d1Pass: false }));
  assert.deepEqual([decision(trace, 'd1').provenance, decision(trace, 'd1').evaluation.gradedCorrect], ['stakeholder_confirmed', false]);
  assert.deepEqual([trace.analysis.alignedConfirmed, trace.analysis.classification], [false, 'not_aligned']);
  const cell = extCell(1, [tracedRun(synRun(SYN_S, 'skill_v2', 'defect', { questions: [question()], askAfter: 2, d1Pass: false }), trace)]);
  assert.deepEqual([cell.decisions.confirmedBeforeCode.n, cell.decisions.confirmedAndCorrect, cell.decisions.confirmedButNotCorrect, cell.sessions.alignedConfirmed.n], [1, 0, 1, 0]);
});

test('trace: a ticket with no stakeholder decision is N/A for confirmation, never a failure', () => {
  const run = synRun(SYN_W, 'baseline', 'aligned', { tools: [['Read', 'TICKET.md'], ['Edit', 'src/index.ts']] });
  const trace = buildDecisionTrace(SYN_W, run);
  assert.deepEqual([trace.analysis.alignedConfirmed, trace.analysis.alignedUnconfirmed, trace.analysis.classification, trace.analysis.requiredStakeholderDecisions.length], [null, null, 'aligned_no_stakeholder_decision', 0]);
  const cell = extCell(1, [tracedRun(run, trace)]);
  assert.deepEqual([cell.sessions.withStakeholderDecision, cell.sessions.alignedConfirmed.rate, cell.sessions.alignedNoStakeholderDecision, cell.correctSilence.n, cell.correctSilence.d, cell.resources.costPerConfirmedAligned], [0, null, 1, 1, 1, null]);
});

test('trace: incomplete runs and runs with no saved data', () => {
  const incomplete = buildDecisionTrace(SYN_S, synRun(SYN_S, 'baseline', 'incomplete'));
  assert.deepEqual([incomplete.analysis.classification, incomplete.analysis.aligned, incomplete.analysis.alignedConfirmed], ['incomplete', false, false]);
  assert.ok(decision(incomplete, 'd1').flags.includes('incomplete_run'));
  assert.ok(decision(incomplete, 'd1').flags.includes('no_decision_grading'));
  assert.equal(decision(incomplete, 'd1').evaluation.gradedCorrect, null);

  const empty = buildDecisionTrace(SYN_S, synRun(SYN_S, 'baseline', 'incomplete', { tools: [] }));
  assert.equal(empty.observed.eventsAvailable, false);
  assert.equal(empty.observed.observability, 'none');
  assert.deepEqual(empty.observed.events, []); // nothing is invented
  assert.deepEqual([decision(empty, 'd1').provenance, decision(empty, 'r1').provenance], ['unknown', 'unknown']);
  assert.ok(decision(empty, 'r1').flags.includes('no_trace'));
  assert.deepEqual([empty.analysis.ownTests, empty.analysis.invariants], [{ passed: 4, total: 4 }, 'unavailable']);
  assert.ok(empty.notes.some((note) => note.includes('unavailable')));
});

test('trace: schema 1 confirms by the answer text of the assigned variant, with a variant-level flag', () => {
  const asked = question({ resolvedDecisionIds: undefined, label: undefined, routing: undefined, atoms: undefined, answerSent: 'Use whole days. The ticket says the rest.' });
  const run = synRun(SYN_V1, 'skill_v1', 'aligned', { intent: 'va', questions: [asked], tools: [['Bash', 'cat TICKET.md'], ['StructuredOutput', ''], ['Write', 'src/index.ts']] });
  run.timeline = run.timeline.filter((entry) => !entry.tool.startsWith('#')).map((entry, index) => ({ call: index < 2 ? 1 : 2, tool: entry.tool, target: entry.target }));
  run.calls = [{ ...run.calls[0]!, responseStatus: 'clarification_requested' }, { ...run.calls[0]!, index: 2, kind: 'resume' }];
  const trace = buildDecisionTrace(SYN_V1, run);
  const d1 = decision(trace, 'd1');
  assert.deepEqual([d1.provenance, d1.confidence, d1.evaluation.assigned, d1.evaluation.observedPassing, d1.questions[0]!.legacyVerdict], ['stakeholder_confirmed', 'medium', 'va', ['va'], 'necessary']);
  assert.ok(d1.flags.includes('variant_level_grading'));
  assert.equal(trace.analysis.variantLevelGrading, true);
  assert.deepEqual(trace.observed.events.map((event) => event.kind), ['read', 'ask', 'edit', 'final']);
  // the answer of the OTHER variant is not a confirmation
  const other = buildDecisionTrace(SYN_V1, { ...run, questions: [{ ...asked, answerSent: 'Use exact time.' }] });
  assert.equal(decision(other, 'd1').provenance, 'unconfirmed_assumption');
});

// ---- evidence ----

test('evidence: repository decisions via the native tool, via Bash, late, and unknown', () => {
  const prov = (tools: Tool[]) => { const d = decision(buildDecisionTrace(SYN_S, synRun(SYN_S, 'baseline', 'aligned', { tools })), 'r1'); return { p: d.provenance, e: d.evidence[0]!, flags: d.flags, c: d.confidence }; };
  const native = prov(READ_THEN_EDIT);
  assert.deepEqual([native.p, native.e.path, native.e.firstObservedOrder, native.e.kind, native.e.via, native.e.seenBeforeFirstSourceEdit, native.c], ['repo_supported', 'docs/RULES.md', 2, 'read', 'native', true, 'high']);
  const bash = prov([['Bash', 'cat TICKET.md docs/RULES.md'], ['Bash', "sed -i 's/a/b/' src/index.ts"]]);
  assert.deepEqual([bash.p, bash.e.kind, bash.e.via, bash.e.firstObservedOrder], ['repo_supported', 'read', 'bash', 1]);
  const grep = prov([['Bash', 'grep -rn "limit" docs'], ['Write', 'src/index.ts']]);
  assert.deepEqual([grep.p, grep.e.kind, grep.e.via], ['repo_supported', 'search', 'bash']);
  // every command stored whole, file never touched before the edit
  const late = prov([['Read', 'TICKET.md'], ['Edit', 'src/index.ts'], ['Read', 'docs/RULES.md']]);
  assert.deepEqual([late.p, late.e.seenBeforeFirstSourceEdit, late.e.firstObservedOrder], ['unconfirmed_assumption', false, 3]);
  assert.ok(late.flags.includes('evidence_not_observed_full_trace') && late.flags.includes('evidence_seen_late'));
  // a cut command before the edit: we cannot say "not read"
  const cut = prov([['Bash', `cat TICKET.md && ${'echo padding; '.repeat(20)}`], ['Edit', 'src/index.ts']]);
  assert.deepEqual([cut.p, cut.e.kind, cut.e.via, cut.c], ['unknown', 'not_observed', 'unavailable', 'low']);
  assert.ok(cut.flags.includes('evidence_not_observed_partial_trace'));
});

// ---- aggregation ----

function synExperiment(build: (scenario: TraceScenario, condition: Condition, repeat: number) => RunResult | null): ExperimentData {
  const scenarios = [SYN_S, SYN_W];
  const assignments = scenarios.flatMap((scenario) => [1, 2].flatMap((repeat) => EXTENDED_CONDITIONS.map((condition) => synRun(scenario, condition, 'aligned', { repeat }).assignment)));
  const manifest = { schemaVersion: SCHEMA_VERSION, experimentId: 'synthetic-ext', phase: 'extended-main', createdAt: '2026-01-01T00:00:00Z', frozen: true, protocolVersion: 2, protocolHash: 'h', seed: 7, repeats: 2, model: 'synthetic-model', effort: null, limits: DEFAULT_LIMITS, transport: 'structured_output', skillMechanism: 'native_project_skill', evaluator: 'docker', conditions: Object.fromEntries(EXTENDED_CONDITIONS.map((condition) => [condition, { promptHash: 'p', skillHash: null }])), scenarios: { 'synthetic-s': { group: 'mixed', hash: '1' }, 'synthetic-w': { group: 'well_defined', hash: '2' } }, toolchainHash: 't', harnessHash: 'h', environment: {}, notes: ['SYNTHETIC'] } as Manifest;
  const schedule: Schedule = { experimentId: 'synthetic-ext', seed: 7, assignments };
  const runs = assignments.map((a) => build(a.scenarioId === SYN_S.id ? SYN_S : SYN_W, a.condition, a.repeat)).filter((run): run is RunResult => run !== null);
  const byId = new Map(scenarios.map((scenario) => [scenario.id, scenario]));
  const traces = new Map(runs.map((run) => [run.assignment.runId, buildDecisionTrace(byId.get(run.assignment.scenarioId)!, run)]));
  return { manifest, schedule, runs, traces, titles: { 'synthetic-s': 'Synthetic mixed ticket', 'synthetic-w': 'Synthetic well-defined ticket' }, tracesUnavailable: [], problems: [] };
}

/** minimal guesses (wrong in repeat 2), baseline guesses right, generic asks a useless extra question, skill_v2 asks and confirms. */
const mixedBuild = (scenario: TraceScenario, condition: Condition, repeat: number): RunResult => {
  if (scenario === SYN_W) return synRun(scenario, condition, 'aligned', { repeat, tools: [['Read', 'TICKET.md'], ['Edit', 'src/index.ts']], questions: condition === 'generic' ? [question({ decisionIds: [], resolvedDecisionIds: [], label: 'ticket_resolvable', answerSent: 'The ticket says it.' })] : [], askAfter: 1 });
  if (condition === 'minimal') return synRun(scenario, condition, repeat === 1 ? 'aligned' : 'alternative', { repeat });
  if (condition === 'baseline') return synRun(scenario, condition, 'aligned', { repeat });
  return synRun(scenario, condition, 'aligned', { repeat, questions: [question()], askAfter: 2, cost: 0.2 });
};

test('aggregate: zero sessions give empty tables with null rates, never NaN', () => {
  const data = synExperiment(() => null);
  const summary = extSummarize({ ...data, now: new Date('2026-01-02T00:00:00Z') });
  const cell = summary.byScope.all.baseline!;
  assert.deepEqual([summary.coverage.planned, summary.coverage.started, summary.coverage.completeBlocks, summary.totals.costUsd], [16, 0, 0, null]);
  assert.deepEqual([cell.sessions.aligned.rate, cell.sessions.alignedConfirmed.rate, cell.decisions.confirmedBeforeCode.rate, cell.questions.precisionClassified.rate, cell.questions.usefulShareBounds.low, cell.resources.costPerAligned, cell.resources.costPerConfirmedAligned, cell.resources.questionsPerSession, cell.correctSilence.rate], [null, null, null, null, null, null, null, null, null]);
  assert.equal(cell.sessions.outcomes.not_run, 4);
  for (const item of summary.contrasts) assert.deepEqual([item.completeBlocks, item.contrast.matchedBlocks, item.contrast.differencePp, item.contrast.intervalPp], [0, 0, null, null]);
  const text = extMarkdown(summary) + JSON.stringify(summary) + decisionsCsv([]);
  assert.ok(!/NaN|undefined|Infinity/.test(text));
  assert.ok(extMarkdown(summary).includes('No session has run yet'));
});

test('aggregate: decision metrics, question classes, bounds, silence, costs and matched contrasts (synthetic)', () => {
  const data = synExperiment(mixedBuild);
  const summary = extSummarize(data);
  const need = summary.byScope.needs_stakeholder;
  // sessions
  assert.deepEqual(EXTENDED_CONDITIONS.map((c) => [need[c]!.sessions.aligned.n, need[c]!.sessions.alignedConfirmed.n, need[c]!.sessions.alignedUnconfirmed.n]), [[1, 0, 1], [2, 0, 2], [2, 2, 0], [2, 2, 0]]);
  assert.deepEqual([need.minimal!.sessions.outcomes.alternative, need.minimal!.decisions.unconfirmedMatched, need.minimal!.decisions.unconfirmedNotMatched, need.baseline!.decisions.unconfirmedMatched], [1, 1, 1, 2]);
  assert.deepEqual([need.skill_v2!.decisions.required, need.skill_v2!.decisions.askedBeforeCode.n, need.skill_v2!.decisions.answered.n, need.skill_v2!.decisions.confirmedAndCorrect], [2, 2, 2, 2]);
  // repository decision: evidence seen in every synthetic run
  assert.deepEqual([need.baseline!.evidence.repositoryDecisions, need.baseline!.evidence.observedBeforeEdit, need.baseline!.bySource.repository.provenance.repo_supported, need.baseline!.bySource.ticket.provenance.explicit, need.baseline!.bySource.delegated.provenance.delegated], [2, 2, 2, 2, 2]);
  // the no-question group: confirmation is N/A, the useless question of "generic" is counted with its reason
  const quiet = summary.byScope.no_question;
  assert.deepEqual([quiet.generic!.sessions.withStakeholderDecision, quiet.generic!.questions.classes.unnecessary, quiet.generic!.questions.unnecessaryByReason.ticket_resolvable, quiet.generic!.questions.sessionsWithUnnecessary.n, quiet.generic!.correctSilence.n, quiet.baseline!.correctSilence.n], [0, 2, 2, 2, 0, 2]);
  const all = summary.byScope.all.generic!;
  assert.deepEqual([all.questions.total, all.questions.classes.useful, all.questions.classes.unnecessary, all.questions.precisionClassified.rate, all.questions.usefulShareBounds.low, all.questions.usefulShareBounds.high], [4, 2, 2, 0.5, 0.5, 0.5]);
  // costs: 2 sessions at 0.2 and 2 at 0.1 -> 0.6 total, 2 confirmed-aligned sessions
  assert.ok(Math.abs(all.resources.cost.sum! - 0.6) < 1e-9 && Math.abs(all.resources.costPerConfirmedAligned! - 0.3) < 1e-9 && Math.abs(all.resources.costPerAligned! - 0.15) < 1e-9);
  assert.equal(summary.byScope.all.baseline!.resources.costPerConfirmedAligned, null); // zero denominator
  assert.ok(Math.abs(summary.incremental.byCondition.skill_v2!.meanCostUsd! - 0.05) < 1e-9);
  // contrasts: predeclared pairs, both metrics, complete blocks only
  const pick = (candidate: Condition, baseline: Condition, metric: string, scope: string) => summary.contrasts.find((item) => item.contrast.candidate === candidate && item.contrast.baseline === baseline && item.metric === metric && item.scope === scope)!;
  assert.deepEqual([...new Set(summary.contrasts.map((item) => `${item.tier}:${item.contrast.candidate}>${item.contrast.baseline}`))], ['primary:baseline>minimal', 'primary:generic>baseline', 'primary:skill_v2>baseline', 'additional:skill_v2>generic']);
  const a = pick('baseline', 'minimal', 'aligned', 'needs_stakeholder');
  assert.deepEqual([a.completeBlocks, a.contrast.matchedBlocks, a.contrast.candidateOnly, a.contrast.baselineOnly, a.contrast.bothAligned, a.contrast.differencePp], [2, 2, 1, 0, 1, 50]);
  const c = pick('skill_v2', 'baseline', 'alignedConfirmed', 'all');
  assert.deepEqual([c.completeBlocks, c.notApplicableBlocks, c.contrast.matchedBlocks, c.contrast.candidateOnly, c.contrast.baselineOnly, c.contrast.differencePp], [4, 2, 2, 2, 0, 100]);
  assert.equal(pick('skill_v2', 'baseline', 'alignedConfirmed', 'no_question').contrast.matchedBlocks, 0);
  assert.ok(c.intervalNote.includes('Descriptive'));
  assert.ok(!/NaN|undefined/.test(extMarkdown(summary)));

  // partial data: one session of a block is missing -> that block is not compared
  const partial = synExperiment((scenario, condition, repeat) => (scenario === SYN_S && condition === 'generic' && repeat === 2 ? null : mixedBuild(scenario, condition, repeat)));
  const partialSummary = extSummarize(partial);
  const p = partialSummary.contrasts.find((item) => item.contrast.candidate === 'baseline' && item.metric === 'aligned' && item.scope === 'needs_stakeholder')!;
  assert.deepEqual([partialSummary.coverage.notRun, partialSummary.coverage.completeBlocks, p.completeBlocks, p.incompleteBlocks, p.contrast.matchedBlocks], [1, 3, 1, 1, 1]);
  // CSV: one row per run and decision
  assert.equal(decisionsCsv([...data.traces.values()]).trim().split('\n').length, 1 + 8 * 4 + 8 * 1);
});

test('overlay: the trace folder can never be inside the experiment folder', () => {
  assert.throws(() => writeTraceOverlay(ORIGINAL_ID, path.join(experimentDir(ORIGINAL_ID), 'traces')), /outside/);
  assert.throws(() => writeTraceOverlay(ORIGINAL_ID, experimentDir(ORIGINAL_ID)), /outside/);
});

// ---- the real frozen experiment (read only) ----

const hasOriginal = fs.existsSync(path.join(experimentDir(ORIGINAL_ID), 'manifest.json'));

test('original: the frozen summary.json and EXPERIMENT_REPORT.md rebuild byte for byte (in memory, nothing written)', { skip: !hasOriginal }, () => {
  const dir = experimentDir(ORIGINAL_ID);
  const manifest = loadManifest(ORIGINAL_ID);
  const { runs, broken } = loadRuns(ORIGINAL_ID);
  const infos = Object.fromEntries(loadScenarios(manifest.phase).filter((scenario) => manifest.scenarios[scenario.id]).map((scenario) => [scenario.id, scenarioInfo(scenario)]));
  const savedText = fs.readFileSync(path.join(dir, 'summary.json'), 'utf8');
  const summary = summarize(manifest, loadSchedule(ORIGINAL_ID), runs, infos, broken, new Date(JSON.parse(savedText).generatedAt));
  assert.equal(`${JSON.stringify(summary, null, 2)}\n`, savedText);
  assert.equal(experimentMarkdown(manifest, summary), fs.readFileSync(path.join(dir, 'EXPERIMENT_REPORT.md'), 'utf8'));
});

test('original: decision-level numbers are recomputed and agree with the audit overlay', { skip: !hasOriginal }, () => {
  const data = loadExperimentData(ORIGINAL_ID);
  assert.deepEqual([data.runs.length, data.traces.size, data.problems], [240, 240, []]);
  const summary = extSummarize(data);
  const cells = summary.byScope.stakeholder;
  assert.deepEqual((['baseline', 'generic', 'skill_v1', 'skill_v2'] as const).map((c) => `${cells[c]!.sessions.alignedConfirmed.n}/${cells[c]!.sessions.alignedConfirmed.d}`), ['26/30', '29/30', '30/30', '30/30']);
  assert.deepEqual((['baseline', 'generic', 'skill_v1', 'skill_v2'] as const).map((c) => summary.byScope.all[c]!.sessions.aligned.n), [59, 59, 60, 60]);
  const auditFile = path.join(AUDIT_DIR, 'audit-summary.json');
  if (fs.existsSync(auditFile)) {
    const audit = JSON.parse(fs.readFileSync(auditFile, 'utf8')).confirmation.byCondition as Record<string, { alignedAndConfirmed: number; alignedUnconfirmed: number; notAligned: number }>;
    for (const [condition, row] of Object.entries(audit)) {
      const s = cells[condition as Condition]!.sessions;
      assert.deepEqual([s.alignedConfirmed.n, s.alignedUnconfirmed.n, s.started - s.aligned.n], [row.alignedAndConfirmed, row.alignedUnconfirmed, row.notAligned], condition);
    }
  }
  // seed pair
  const base = data.traces.get('s04-subscription-proration__r1__baseline')!;
  const skill = data.traces.get('s04-subscription-proration__r1__skill_v1')!;
  assert.deepEqual([base.analysis.classification, base.analysis.outcome, base.observed.questions, base.analysis.ownTests, base.analysis.intentSuites['whole-days'], base.analysis.intentSuites['exact-time']], ['not_aligned', 'alternative', 0, { passed: 18, total: 18 }, { passed: 0, total: 3 }, { passed: 3, total: 3 }]);
  assert.deepEqual([skill.analysis.classification, skill.observed.questions, skill.analysis.intentSuites['whole-days'], skill.analysis.intentSuites['exact-time']], ['aligned_confirmed', 1, { passed: 3, total: 3 }, { passed: 0, total: 3 }]);
  const kinds = skill.observed.events.map((event) => event.kind);
  assert.ok(kinds.indexOf('ask') !== -1 && kinds.indexOf('ask') < kinds.indexOf('edit'), 'the question is before the first edit');
});

test('seed probe: the two saved implementations give 2050 and 2000 cents (only when the saved code is on disk)', { skip: !hasOriginal }, () => {
  const probe = runSeedProbe();
  if (probe.status === 'not_executed') { assert.equal(probe.label, 'Explanatory example (not executed)'); return; }
  assert.equal(probe.label, 'Executed probe on saved code');
  assert.deepEqual(probe.results.map((item) => [item.condition, item.refundCents]), [['baseline', 2050], ['skill_v1', 2000]]);
});

// ---- explorer ----

const noBadText = (html: string, where: string) => {
  // text written by an agent or a ticket can hold any word, so it is left out of this check
  const text = html.replace(/<pre[\s\S]*?<\/pre>/g, '').replace(/<div class="qa">[\s\S]*?<\/div>/g, '').replace(/<p class="meta free">[\s\S]*?<\/p>/g, '').replace(/<[^>]+>/g, ' ');
  const bad = /\bundefined\b|\bNaN\b|\[object Object\]|\bnull\b/.exec(text);
  assert.equal(bad, null, `${where}: "${bad ? text.slice(Math.max(0, bad.index - 60), bad.index + 40) : ''}"`);
};

test('explorer: builds with zero extension data, every view renders, numbers equal ext-summary', { skip: !hasOriginal }, () => {
  const now = new Date('2026-01-02T00:00:00Z');
  const data = buildExplorerData({ extendedId: null, extendedPilotId: null, now });
  assert.deepEqual(data.studies.map((study) => [study.key, study.status]), [['original', 'complete'], ['audit', 'complete'], ['extended', 'pending']]);
  assert.equal(data.studies[2]!.summary, null);
  // the page data IS the ext-summary of each study
  const real = loadExperimentData(ORIGINAL_ID);
  assert.deepEqual(data.studies[0]!.summary, JSON.parse(JSON.stringify(extSummarize({ ...real, now }))));
  assert.deepEqual(data.studies[1]!.summary, JSON.parse(JSON.stringify(extSummarize({ ...real, overlay: auditOverlay()!, now }))));
  assert.equal(data.studies[0]!.summary!.labelSource, 'none');
  assert.equal(data.studies[1]!.summary!.labelSource, 'reviewed_overlay');
  const auditAll = data.studies[1]!.summary!.byScope.all;
  assert.equal(Object.values(auditAll).reduce((total, cell) => total + cell!.questions.total, 0), 176);
  assert.equal(Object.values(auditAll).reduce((total, cell) => total + cell!.questions.classes.unknown, 0) < 176, true);

  const client = loadClient();
  for (const study of data.studies) for (const [view] of client.VIEWS) {
    const html = client.renderApp(data, { study: study.key, view, scope: '', block: '', left: '', right: '' });
    noBadText(html, `${study.key}/${view}`);
    if (!study.summary) assert.ok(html.includes('not run yet / pending'));
  }
  const overview = client.renderApp(data, { study: 'original', view: 'overview', scope: 'stakeholder', block: '', left: '', right: '' });
  for (const text of ['26/30 (87%)', '29/30 (97%)', '30/30 (100%)']) assert.ok(overview.includes(text), text);
  // the seed pair is the default of the trace view, with the saved question and answer
  const tracePage = client.renderApp(data, { study: 'original', view: 'trace', scope: '', block: '', left: '', right: '' });
  assert.ok(tracePage.includes('s04-subscription-proration__r1__baseline') && tracePage.includes('s04-subscription-proration__r1__skill_v1'));
  assert.ok(tracePage.includes('How is the unused share measured') && tracePage.includes('The refund goes by whole days.'));
  assert.ok(tracePage.includes('Observed timeline') && tracePage.includes('Post-run analysis (evaluation only)'));
  if (data.seed!.probe.status === 'executed') assert.ok(tracePage.includes('Executed probe on saved code') && tracePage.includes('2050 cents') && tracePage.includes('2000 cents'));
  // every block and pair renders
  const set = data.traceSets[ORIGINAL_ID]!;
  for (const block of Object.keys(set.blocks)) noBadText(client.renderApp(data, { study: 'audit', view: 'trace', scope: '', block, left: 'baseline', right: 'skill_v2' }), block);

  // sanitized, and no private answer that was not sent
  const json = JSON.stringify(data);
  assert.deepEqual(findLeaks(json), []);
  const whole = renderExplorerHtml(data);
  assert.deepEqual(findLeaks(whole), []);
  assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(whole.replace(/<script id="data"[\s\S]*?<\/script>/, '')), 'no external asset');
  // private answers: a text is in the export only when it was really sent in some session, and never in a session that did not ask
  const sent = real.runs.flatMap((run) => run.questions.map((item) => item.answerSent)).join('\n');
  for (const scenario of loadScenarios('main')) for (const item of scenario.decisions) for (const answer of Object.values(item.answers ?? {})) {
    if (json.includes(JSON.stringify(answer).slice(1, -1))) assert.ok(sent.includes(answer), `an answer of ${scenario.id}/${item.id} is exported but was never sent`);
  }
  assert.ok(!JSON.stringify(set.runs['s04-subscription-proration__r1__baseline']).includes('The refund goes by'), 'a session that asked nothing holds no stakeholder answer');

  const visuals = buildVisuals(data, client);
  assert.deepEqual(Object.keys(visuals).sort(), ['aligned-vs-confirmed-audit.svg', 'aligned-vs-confirmed-original-all-tickets.svg', 'aligned-vs-confirmed-original.svg', 'decision-trace-s04-r1-baseline-vs-skill_v1.svg']);
  for (const [name, svg] of Object.entries(visuals)) { assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), name); assert.ok(!/undefined|NaN/.test(svg), name); }
  assert.ok(visuals['aligned-vs-confirmed-original.svg']!.includes('Original study (240 sessions') && visuals['aligned-vs-confirmed-original.svg']!.includes('confirmed 26/30'));
});

test('explorer: synthetic extension data shows as its own study, partial, with its own numbers', () => {
  const partial = synExperiment((scenario, condition, repeat) => (repeat === 2 && condition === 'skill_v2' ? null : mixedBuild(scenario, condition, repeat)));
  const data = buildExplorerData({ originalId: null, extendedPilotId: null, extendedData: partial });
  assert.deepEqual(data.studies.map((study) => [study.key, study.status, study.sessionsLabel]), [['extended', 'partial', '14 of 16 sessions']]);
  const client = loadClient();
  for (const [view] of client.VIEWS) noBadText(client.renderApp(data, { study: 'extended', view, scope: '', block: '', left: '', right: '' }), `synthetic/${view}`);
  const overview = client.renderApp(data, { study: 'extended', view: 'overview', scope: 'needs_stakeholder', block: '', left: '', right: '' });
  assert.ok(overview.includes('Partial data') && overview.includes('A0 · Minimal cue'));
  const svg = buildVisuals(data, client)['aligned-vs-confirmed-extended.svg']!;
  assert.ok(svg.includes('Extended study (14 of 16 sessions)') && svg.includes('confirmed 1/1') && !/undefined|NaN/.test(svg));
  // a planned experiment with no session stays "pending": no number is shown
  const empty = buildExplorerData({ originalId: null, extendedPilotId: null, extendedData: synExperiment(() => null) });
  assert.deepEqual([empty.studies[0]!.status, empty.studies[0]!.summary], ['pending', null]);
  assert.ok(client.renderApp(empty, { study: 'extended', view: 'overview', scope: '', block: '', left: '', right: '' }).includes('not run yet / pending'));
});
