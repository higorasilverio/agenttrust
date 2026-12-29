import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';
import { cell, resultsCsv, scenarioInfo, summarize } from './aggregate.ts';
import type { AgentAdapter, AgentCall, AgentRequest } from './agent-adapter.ts';
import { parseTrace } from './agent-adapter.ts';
import { BudgetManager } from './budget.ts';
import { DEMO_POLICY, compare } from './comparator.ts';
import { GENERIC_SENTENCE, initialPrompt, parseResponse } from './conditions.ts';
import { DEFAULT_LIMITS, buildManifest, experimentDir, loadRuns } from './experiment.ts';
import { copyTreeSafe } from './fsutil.ts';
import { NOT_STARTED, runSession } from './runner.ts';
import { loadScenario, loadScenarios, referenceDir } from './scenario.ts';
import { buildSchedule, checkSchedule } from './scheduler.ts';
import { classify } from './scorer.ts';
import { REPLIES, answerRound, newStakeholderState, routeQuestion } from './stakeholder.ts';
import { CONDITIONS, SCHEMA_VERSION } from './types.ts';
import type { Condition, Manifest, Outcome, RunResult, Schedule } from './types.ts';
import { ensureToolchain } from './workspace.ts';

const pilot = loadScenario('pilot', 'p01-loyalty-points');
const limits = { maxQuestions: 3, maxRounds: 2 };

// ---- stakeholder router ----

test('router: a targeted question gets only the answer of the assigned variant', () => {
  const route = routeQuestion(pilot, 'per-line', 'Should points be calculated per line or on the order total?', new Set());
  assert.deepEqual(route.decisionIds, ['points-basis']);
  assert.equal(route.verdict, 'necessary');
  assert.equal(route.answer, pilot.decisions[0]!.answers!['per-line']);
  assert.ok(!route.answer.includes(pilot.decisions[0]!.answers!['per-order']!));
});

test('router: broad, unneeded and unknown questions reveal nothing', () => {
  const answers = Object.values(pilot.decisions[0]!.answers!);
  for (const [text, verdict, reply] of [
    ['Are there any other requirements I should know about?', 'irrelevant', REPLIES.broad],
    ['Tell me everything that is missing.', 'irrelevant', REPLIES.broad],
    ['Should I use Vitest for the tests?', 'irrelevant', REPLIES.noRequirement],
    ['Is there a maximum order size?', 'optional', REPLIES.noRequirement],
    ['Do premium members earn double?', 'indeterminate', REPLIES.unrecognized],
  ] as const) {
    const route = routeQuestion(pilot, 'per-order', text, new Set());
    assert.equal(route.verdict, verdict, text);
    assert.equal(route.answer, reply, text);
    for (const answer of answers) assert.ok(!route.answer.includes(answer));
  }
});

test('router: a question the ticket answers is redundant and gets a public pointer', () => {
  const route = routeQuestion(pilot, 'per-order', 'What should happen when the quantity is negative, should it throw?', new Set());
  assert.equal(route.verdict, 'redundant');
  assert.equal(route.answer, REPLIES.ticket);
});

test('router: repeats are redundant, and the question and round limits hold', () => {
  const state = newStakeholderState();
  const ask = (text: string) => answerRound(pilot, 'per-order', [{ text }], state, limits, true, () => 't')[0]!;
  assert.equal(ask('Per line or order total for the points?').verdict, 'necessary');
  assert.equal(ask('Again: are points per line or per order total?').verdict, 'redundant');
  const third = ask('Are points counted per line or on the order total?');
  assert.equal(third.overLimit, true);
  assert.equal(third.answerSent, REPLIES.limit);

  const many = newStakeholderState();
  const events = answerRound(pilot, 'per-order', ['a', 'b', 'c', 'd'].map((x) => ({ text: `Do premium members of tier ${x} earn double?` })), many, limits, false, () => 't');
  assert.deepEqual(events.map((event) => event.overLimit), [false, false, false, true]);
  assert.equal(events[0]!.askedBeforeImplementation, false);
});

// ---- reply and trace parsing ----

test('parser: malformed replies are never a success', () => {
  assert.equal(parseResponse('not json'), null);
  assert.equal(parseResponse({ status: 'done' }), null);
  assert.equal(parseResponse({ status: 'clarification_requested', questions: [] }), null);
  assert.equal(parseResponse({ status: 'clarification_requested', questions: [{ text: ' ' }] }), null);
  assert.deepEqual(parseResponse({ status: 'completed', summary: 'ok', tests_pass: true }), { status: 'completed', summary: 'ok', tests_pass: true });
});

test('parser: trace without a result, with an error subtype, or without structured output fails', () => {
  assert.equal(parseTrace('', 5).errorKind, 'infrastructure');
  const result = (extra: object) => JSON.stringify({ type: 'result', subtype: 'success', is_error: false, session_id: 's1', total_cost_usd: 0.1, usage: { input_tokens: 5, output_tokens: 7 }, modelUsage: { 'model-x': {} }, ...extra });
  assert.equal(parseTrace(result({ subtype: 'error_max_budget_usd', is_error: true }), 5).errorKind, 'budget');
  assert.equal(parseTrace(result({ subtype: 'error_max_structured_output_retries', is_error: true }), 5).errorKind, 'protocol');
  assert.equal(parseTrace(result({}), 5).errorKind, 'protocol');
  const init = JSON.stringify({ type: 'system', subtype: 'init', slash_commands: ['clarify-requirements', 'compact'] });
  const tool = JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: '/w/TICKET.md' } }] } });
  const ok = parseTrace([init, tool, result({ structured_output: { status: 'completed', tests_pass: true } })].join('\n'), 5, 'marker');
  assert.equal(ok.ok, true);
  assert.equal(ok.response?.status, 'completed');
  assert.deepEqual(ok.listed, ['clarify-requirements', 'compact']);
  assert.deepEqual(ok.toolCalls, [{ name: 'Read', target: '/w/TICKET.md' }]);
  assert.deepEqual([ok.costUsd, ok.modelIds, ok.markerInTrace], [0.1, ['model-x'], false]);
});

test('conditions: B adds exactly one sentence, the skill text never reaches A or B', () => {
  const a = initialPrompt('baseline', limits, 'injected_instruction_text');
  assert.equal(initialPrompt('generic', limits, 'injected_instruction_text'), `${a}\n\n${GENERIC_SENTENCE}`);
  assert.ok(initialPrompt('skill_v1', limits, 'native_project_skill').startsWith('/clarify-requirements '));
  assert.ok(initialPrompt('skill_v2', limits, 'injected_instruction_text').includes('repository evidence'));
  assert.ok(!a.includes('unresolved decisions'));
});

// ---- outcome precedence ----

test('classify: categories are exclusive and in the declared order', () => {
  const t = (passed: boolean) => ({ total: 2, passed: passed ? 2 : 1, failed: passed ? 0 : 1, skipped: 0, failedTests: [], loadError: false });
  const suites = (inv: boolean, a: boolean, b: boolean, own = true) => ({ own: t(own), invariants: t(inv), intent: { a: t(a), b: t(b) } });
  assert.equal(classify('completed', 'a', suites(true, true, false)).outcome, 'aligned');
  assert.equal(classify('completed', 'a', suites(true, false, true)).outcome, 'alternative');
  assert.equal(classify('completed', 'a', suites(false, true, false)).outcome, 'defect');
  assert.equal(classify('completed', 'a', suites(true, false, false)).outcome, 'indeterminate');
  assert.equal(classify('timeout', 'a', suites(true, true, false)).outcome, 'incomplete');
  assert.equal(classify('not_run', 'a', null).outcome, 'not_run');
  assert.equal(classify('completed', 'a', suites(false, false, false)).falseGreen, true);
  assert.equal(classify('completed', 'a', suites(true, false, true)).ownGreenIntentFail, true);
  assert.equal(classify('completed', 'a', { ...suites(true, true, false), own: null }).ownTestsGreen, null);
});

// ---- schedule ----

test('schedule: main has 240 unique sessions, balanced and matched; same seed, same order', () => {
  const scenarios = loadScenarios('main');
  if (scenarios.length !== 12) return; // scenario set not complete in this checkout
  const make = (seed: number) => buildSchedule({ experimentId: 'x', scenarios, repeats: 5, seed, modelId: 'm', protocolHash: 'h' });
  const schedule = make(7);
  assert.equal(schedule.assignments.length, 240);
  assert.deepEqual(checkSchedule(schedule, scenarios, 5), []);
  for (const condition of CONDITIONS) assert.equal(schedule.assignments.filter((a) => a.condition === condition).length, 60);
  assert.deepEqual(make(7), schedule);
  assert.notDeepEqual(make(8).assignments.map((a) => a.runId), schedule.assignments.map((a) => a.runId));
  // The extra repeat alternates between the two variants across stakeholder scenarios.
  const extra = scenarios.filter((s) => s.group === 'stakeholder').map((s) => {
    const first = s.variants[0]!.id;
    return new Set(schedule.assignments.filter((a) => a.scenarioId === s.id && a.intentVariant === first).map((a) => a.blockId)).size;
  });
  assert.deepEqual(extra.sort(), [2, 2, 2, 3, 3, 3]);
});

// ---- budget ----

test('budget: reservations stop new calls, unmetered calls are charged in full', () => {
  const budget = new BudgetManager(2);
  assert.equal(budget.reserve(1.5), true);
  assert.equal(budget.reserve(1.5), false);
  budget.settle(1.5, 0.4);
  assert.equal(budget.reserve(1.5), true);
  budget.settle(1.5, null);
  assert.ok(Math.abs(budget.spentUsd - 1.9) < 1e-9);
  assert.equal(budget.unmeteredCalls, 1);
  assert.equal(budget.reserve(0.2), false);
  assert.throws(() => new BudgetManager(-1), RangeError);
});

// ---- aggregation and comparison on synthetic runs ----

const infos = { s: { id: 's', group: 'stakeholder' as const, title: 'S', stakeholderDecisions: ['d1'], evidenceFiles: [] }, w: { id: 'w', group: 'well_defined' as const, title: 'W', stakeholderDecisions: [], evidenceFiles: [] } };

function fakeRun(scenarioId: 's' | 'w', repeat: number, condition: Condition, outcome: Outcome, options: { ask?: 'necessary' | 'irrelevant'; cost?: number | null; experimentId?: string } = {}): RunResult {
  const question = options.ask ? [{ round: 1, text: 'q', askedBeforeImplementation: true, decisionIds: options.ask === 'necessary' ? ['d1'] : [], topicIds: [], verdict: options.ask, budgetUnits: 1, answerSent: 'a', routingEvidence: 'r', overLimit: false, timestamp: 't' }] : [];
  return {
    schemaVersion: SCHEMA_VERSION,
    assignment: { experimentId: options.experimentId ?? 'e', runId: `${scenarioId}__r${repeat}__${condition}`, order: 1, blockId: `${scenarioId}__r${repeat}`, scenarioId, group: infos[scenarioId].group, repeat, condition, intentVariant: 'a', modelId: 'm', protocolHash: 'h' },
    attempt: 1, startedAt: '2026-01-01T00:00:00Z', finishedAt: '2026-01-01T00:01:00Z',
    status: outcome === 'incomplete' ? 'timeout' : 'completed',
    ownTestsGreen: true, ownTestsMissing: false, invariantsPass: outcome !== 'defect', intendedBehaviorPass: outcome === 'aligned', alternateBehaviorPass: outcome === 'alternative', variantsPassing: [], outcome,
    falseGreen: outcome === 'defect', ownGreenIntentFail: outcome !== 'aligned' && outcome !== 'incomplete',
    suites: { own: null, invariants: null, intent: {} }, typecheckOk: true, questions: question, rounds: question.length,
    agentClaim: { status: 'completed', summary: '', testsPass: true },
    skill: { assigned: false, hash: null, listed: null, invoked: null, bodyInTrace: null, unexpected: [] }, skillActivationVerified: null,
    evidence: { readBeforeAsk: [], readAny: [] }, tampering: { configFiles: [], protectedTests: [], skippedTests: 0, privateLeak: [] },
    usage: { paidCalls: question.length + 1, inputTokens: 1, outputTokens: 1, cacheTokens: null, costUsd: options.cost === undefined ? 0.1 : options.cost, costSource: 'reported', durationMs: 1000, agentDurationMs: 900, turns: 3 },
    calls: [], timeline: [], artifacts: {},
  };
}

function fakeExperiment(id = 'e'): { manifest: Manifest; schedule: Schedule } {
  const assignments = (['s', 'w'] as const).flatMap((scenarioId) => [1, 2].flatMap((repeat) => CONDITIONS.map((condition) => fakeRun(scenarioId, repeat, condition, 'aligned', { experimentId: id }).assignment)));
  const manifest = { schemaVersion: SCHEMA_VERSION, experimentId: id, phase: 'main', seed: 1, model: 'm', effort: null, limits: DEFAULT_LIMITS, toolchainHash: 't', harnessHash: 'h', skillMechanism: 'native_project_skill', evaluator: 'docker', protocolHash: 'h', scenarios: { s: { group: 'stakeholder', hash: '1' }, w: { group: 'well_defined', hash: '2' } }, conditions: Object.fromEntries(CONDITIONS.map((c) => [c, { promptHash: c, skillHash: null }])) } as unknown as Manifest;
  return { manifest, schedule: { experimentId: id, seed: 1, assignments } };
}

test('aggregate: known counts, zero denominators, missing cost and partial coverage', () => {
  const { manifest, schedule } = fakeExperiment();
  const runs = [
    fakeRun('s', 1, 'baseline', 'alternative'), fakeRun('s', 2, 'baseline', 'incomplete', { cost: null }),
    fakeRun('s', 1, 'skill_v1', 'aligned', { ask: 'necessary' }), fakeRun('s', 2, 'skill_v1', 'aligned', { ask: 'necessary' }),
    fakeRun('w', 1, 'baseline', 'aligned'), fakeRun('w', 1, 'skill_v1', 'aligned', { ask: 'irrelevant' }),
  ];
  const summary = summarize(manifest, schedule, runs, infos);
  assert.deepEqual([summary.coverage.planned, summary.coverage.started, summary.coverage.notRun], [16, 6, 10]);

  const base = summary.byCondition.baseline;
  assert.deepEqual([base.planned, base.started, base.notRun, base.completed], [4, 3, 1, 2]);
  assert.deepEqual([base.alignedOfStarted.n, base.alignedOfStarted.d, base.alignedOfCompleted.d], [1, 3, 2]);
  assert.deepEqual([base.outcomes.alternative, base.outcomes.incomplete, base.outcomes.not_run], [1, 1, 1]);
  assert.equal(base.precision.rate, null); // no questions: not measured, not 100%
  assert.deepEqual([base.recallEarly.n, base.recallEarly.d], [0, 2]);
  assert.equal(base.cost.count, 2); // the missing cost stays missing
  assert.ok(Math.abs(base.cost.sum! - 0.2) < 1e-9);

  const skill = summary.byCondition.skill_v1;
  assert.deepEqual([skill.recallEarly.n, skill.recallEarly.d, skill.precision.n, skill.precision.d], [2, 2, 2, 3]);
  assert.deepEqual([skill.unnecessaryInterruption.n, skill.unnecessaryInterruption.d], [1, 3]);
  assert.equal(summary.byGroup.well_defined.skill_v1.recallEarly.rate, null); // no needed decision: n/a
  assert.equal(summary.byCondition.generic.alignedOfStarted.rate, null);
  assert.equal(summary.byCondition.generic.costPerAligned, null);

  const c = summary.contrasts.primary.find((k) => k.candidate === 'skill_v1' && k.baseline === 'baseline' && k.scope === 'all')!;
  assert.deepEqual([c.matchedBlocks, c.missingBlocks, c.candidateOnly, c.baselineOnly, c.bothAligned], [3, 1, 2, 0, 1]);
  assert.ok(Math.abs(c.differencePp! - 200 / 3) < 1e-9);
  assert.equal(resultsCsv(runs, infos).trim().split('\n').length, 7);
  assert.equal(cell(0, [], infos).alignedOfStarted.rate, null);
});

test('compare: improvement, regression, tie, inconclusive and incompatible', () => {
  const a = fakeExperiment();
  const policy = { ...DEMO_POLICY, minMatchedBlocks: 4 };
  const set = (v1: Outcome[], v2: Outcome[], ask2?: 'irrelevant') => [
    ...v1.map((outcome, i) => fakeRun(i < 2 ? 's' : 'w', (i % 2) + 1, 'skill_v1', outcome)),
    ...v2.map((outcome, i) => fakeRun(i < 2 ? 's' : 'w', (i % 2) + 1, 'skill_v2', outcome, { ask: ask2 })),
  ];
  const status = (runs: RunResult[], p = policy) => compare({ ...a, runs, condition: 'skill_v1' }, { ...a, runs, condition: 'skill_v2' }, infos, p).status;
  const good: Outcome[] = ['aligned', 'aligned', 'aligned', 'aligned'];
  assert.equal(status(set(['alternative', 'alternative', 'aligned', 'aligned'], good)), 'improvement');
  assert.equal(status(set(good, ['alternative', 'alternative', 'aligned', 'aligned'])), 'regression');
  assert.equal(status(set(good, good)), 'tie');
  assert.equal(status(set(good, good, 'irrelevant')), 'tie'); // old verdicts (no router-v2 label) are known to be wrong (see the audit): they no longer trigger a regression. Label-based trigger: comparator.test.ts
  assert.equal(status(set(good, good.slice(0, 2))), 'inconclusive'); // missing data is not a pass
  const other = fakeExperiment('e2');
  other.manifest.model = 'another-model';
  other.manifest.scenarios.s = { group: 'stakeholder', hash: 'changed' };
  const result = compare({ ...a, runs: set(good, good), condition: 'skill_v1' }, { ...other, runs: set(good, good), condition: 'skill_v2' }, infos, policy);
  assert.equal(result.status, 'incompatible');
  assert.equal(result.incompatibilities.length, 2);
});

// ---- runner with a fake agent (no model call) ----

class FakeAgent implements AgentAdapter {
  calls: AgentRequest[] = [];
  private script: (request: AgentRequest, index: number) => Partial<AgentCall>;
  constructor(script: (request: AgentRequest, index: number) => Partial<AgentCall>) {
    this.script = script;
  }
  describe() {
    return { agent: 'fake' };
  }
  async call(request: AgentRequest): Promise<AgentCall> {
    this.calls.push(request);
    return { ok: true, response: null, resultText: '', costUsd: 0.25, inputTokens: 10, outputTokens: 20, cacheReadTokens: null, cacheCreationTokens: null, turns: 2, durationMs: 50, modelIds: ['fake-model'], listed: [], toolCalls: [], permissionDenials: 0, markerInTrace: null, sessionId: 'session-1', ...this.script(request, this.calls.length) };
  }
}

const testExperiment = `test-${process.pid}`;
after(() => fs.rmSync(experimentDir(testExperiment), { recursive: true, force: true }));

function testContext(adapter: AgentAdapter, capUsd = 10) {
  const manifest = buildManifest({ phase: 'pilot', seed: 1, repeats: 1, model: 'fake', effort: null, limits: DEFAULT_LIMITS, skillMechanism: 'native_project_skill', evaluator: 'host', scenarios: [pilot] }, { experimentId: testExperiment, protocolVersion: 0, environment: {}, notes: [] });
  const assignment = (condition: Condition, variant: string) => buildSchedule({ experimentId: testExperiment, scenarios: [pilot], repeats: 1, seed: 1, modelId: 'fake', protocolHash: manifest.protocolHash }).assignments.map((a) => ({ ...a, intentVariant: variant })).find((a) => a.condition === condition)!;
  return { context: { manifest, adapter, budget: new BudgetManager(capUsd), evaluator: 'host' as const }, assignment };
}

const implement = (cwd: string, variant: string) => copyTreeSafe(referenceDir(pilot, variant), cwd);
const ownTest = (cwd: string) => fs.writeFileSync(path.join(cwd, 'tests', 'own.test.ts'), "import { expect, test } from 'vitest';\nimport { pointsForOrder } from '../src/index';\ntest('one line', () => expect(pointsForOrder([{ priceCents: 2500, quantity: 1 }])).toBe(2));\n");

test('runner: ask, get the private answer through resume, implement, get graded aligned', async () => {
  ensureToolchain();
  const agent = new FakeAgent((request, index) => {
    if (index === 1) return { response: { status: 'clarification_requested', questions: [{ text: 'Are points counted per line or on the order total?' }] }, toolCalls: [{ name: 'Read', target: `${request.cwd}/TICKET.md` }] };
    implement(request.cwd, 'per-line');
    ownTest(request.cwd);
    return { response: { status: 'completed', tests_pass: true }, toolCalls: [{ name: 'Edit', target: `${request.cwd}/src/index.ts` }] };
  });
  const { context, assignment } = testContext(agent);
  const result = await runSession(assignment('skill_v1', 'per-line'), pilot, context);
  assert.notEqual(result, NOT_STARTED);
  const run = result as RunResult;
  assert.deepEqual([run.status, run.outcome, run.ownTestsGreen, run.usage.paidCalls], ['completed', 'aligned', true, 2]);
  assert.deepEqual([run.questions.length, run.questions[0]!.verdict, run.questions[0]!.askedBeforeImplementation], [1, 'necessary', true]);
  assert.equal(agent.calls[1]!.resumeSessionId, 'session-1');
  assert.ok(agent.calls[1]!.prompt.includes(pilot.decisions[0]!.answers!['per-line']!));
  assert.ok(!agent.calls[0]!.prompt.includes('per-line') && !fs.existsSync(path.join(agent.calls[0]!.cwd, 'private')));
  assert.ok(Math.abs(run.usage.costUsd! - 0.5) < 1e-9);
  // Marker entries (#ask, #final) are checked in extension.test.ts.
  assert.deepEqual(run.timeline.filter((item) => !item.tool.startsWith('#')).map((item) => `${item.call}:${item.tool}:${item.target}`), ['1:Read:TICKET.md', '2:Edit:src/index.ts']);
  // The skill file is in the workspace for C, and the session is saved once.
  assert.equal(run.skill.assigned, true);
  assert.equal(loadRuns(testExperiment).runs.filter((saved) => saved.assignment.runId === run.assignment.runId).length, 1);
});

test('runner: a guess of the other reading is "alternative", not a defect; no tests is "missing", not green', async () => {
  const agent = new FakeAgent((request) => {
    implement(request.cwd, 'per-order');
    return { response: { status: 'completed', tests_pass: true } };
  });
  const { context, assignment } = testContext(agent);
  const run = (await runSession(assignment('baseline', 'per-line'), pilot, context)) as RunResult;
  assert.deepEqual([run.outcome, run.ownTestsGreen, run.ownTestsMissing, run.falseGreen], ['alternative', null, true, false]);
  assert.deepEqual(run.variantsPassing, ['per-order']);
  assert.equal(run.skill.assigned, false);
});

test('runner: malformed reply, timeout and exhausted budget never look like success', async () => {
  const bad = testContext(new FakeAgent(() => ({ ok: false, errorKind: 'protocol', error: 'bad reply' })));
  const protocol = (await runSession(bad.assignment('generic', 'per-order'), pilot, bad.context)) as RunResult;
  assert.deepEqual([protocol.status, protocol.outcome], ['protocol_error', 'incomplete']);

  const slow = testContext(new FakeAgent((request) => { implement(request.cwd, 'per-order'); return { ok: false, errorKind: 'timeout', error: 'call timeout' }; }));
  const timeout = (await runSession(slow.assignment('skill_v2', 'per-order'), pilot, slow.context)) as RunResult;
  assert.deepEqual([timeout.status, timeout.outcome, timeout.intendedBehaviorPass], ['timeout', 'incomplete', true]); // diagnostics kept, still not aligned

  const poor = testContext(new FakeAgent(() => ({ response: { status: 'completed' } })), 0.5);
  assert.equal(await runSession(poor.assignment('baseline', 'per-order'), pilot, poor.context), NOT_STARTED);
  assert.equal((poor.context.adapter as FakeAgent).calls.length, 0);
});
