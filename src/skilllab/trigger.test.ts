import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';
import type { AgentAdapter, AgentCall, AgentRequest } from './agent-adapter.ts';
import { BudgetManager } from './budget.ts';
import { initialPrompt, promptHash, skillBody, skillFile } from './conditions.ts';
import { DEFAULT_LIMITS, buildManifest, conditionSubset, conditionsOf, experimentDir, saveExperiment } from './experiment.ts';
import { copyTreeSafe } from './fsutil.ts';
import { INTENT_FILE, fullIntent, intentFileText, parseCombo } from './ledger.ts';
import { SKILL_NAME } from './paths.ts';
import { writeReport } from './report.ts';
import { NOT_STARTED, runSession } from './runner.ts';
import { loadScenario, loadScenarios } from './scenario.ts';
import { buildSchedule, checkSchedule } from './scheduler.ts';
import { EXTENDED_CONDITIONS, PHASE_REPEATS } from './types.ts';
import type { Condition, Manifest, RunResult, Scenario } from './types.ts';
import { ensureToolchain } from './workspace.ts';

const limits = { maxQuestions: 3, maxRounds: 2 };
const AUTO = 'native_auto_trigger' as const;

// ---- prompt ----

test('self-trigger: the skill prompt is the baseline prompt, byte for byte', () => {
  const baseline = initialPrompt('baseline', limits, AUTO);
  for (const condition of ['skill_v1', 'skill_v2'] as const) {
    const prompt = initialPrompt(condition, limits, AUTO);
    assert.equal(prompt, baseline);
    assert.ok(Buffer.from(prompt).equals(Buffer.from(baseline)));
    assert.ok(!prompt.includes(SKILL_NAME) && !prompt.startsWith('/'));
    assert.equal(promptHash(condition, limits, AUTO), promptHash('baseline', limits, AUTO));
  }
  // The other mechanisms and the other conditions keep their prompts.
  assert.equal(baseline, initialPrompt('baseline', limits, 'native_project_skill'));
  assert.equal(initialPrompt('skill_v2', limits, 'native_project_skill'), `/${SKILL_NAME} ${baseline}`);
  assert.ok(initialPrompt('skill_v2', limits, 'injected_instruction_text').includes(skillBody(skillFile('skill_v2')!)));
  for (const condition of ['minimal', 'generic'] as const) assert.equal(initialPrompt(condition, limits, AUTO), initialPrompt(condition, limits, 'native_project_skill'));
});

// ---- plan with a condition subset ----

const extendedMain = loadScenarios('extended-main');
const planInput = (conditions?: readonly Condition[], skillMechanism: Manifest['skillMechanism'] = 'native_project_skill') => ({ phase: 'extended-main' as const, seed: 1, repeats: PHASE_REPEATS['extended-main'], model: 'fake', effort: null, limits: DEFAULT_LIMITS, skillMechanism, evaluator: 'host' as const, scenarios: extendedMain, conditions });
const planOf = (conditions?: readonly Condition[], skillMechanism?: Manifest['skillMechanism']) => {
  const manifest = buildManifest(planInput(conditions, skillMechanism), { experimentId: 'plan-check', protocolVersion: 0, environment: {}, notes: [], now: new Date('2026-01-01T00:00:00Z') });
  const schedule = buildSchedule({ experimentId: 'plan-check', scenarios: extendedMain, repeats: manifest.repeats, seed: 1, modelId: 'fake', protocolHash: manifest.protocolHash, conditions });
  return { manifest, schedule };
};

test('plan: --conditions skill_v2 gives 40 sessions for extended-main, and the manifest records the subset', () => {
  const subset = conditionSubset('extended-main', 'skill_v2');
  assert.deepEqual([...subset], ['skill_v2']);
  const { manifest, schedule } = planOf(subset, AUTO);
  assert.equal(schedule.assignments.length, 40);
  assert.ok(schedule.assignments.every((assignment) => assignment.condition === 'skill_v2'));
  assert.deepEqual(checkSchedule(schedule, extendedMain, manifest.repeats, subset), []);
  assert.equal(new Set(schedule.assignments.map((assignment) => assignment.blockId)).size, 40); // one session per block
  assert.deepEqual(Object.keys(manifest.conditions), ['skill_v2']);
  assert.deepEqual(conditionsOf(manifest), ['skill_v2']);
  assert.equal(manifest.skillMechanism, AUTO);
  assert.equal(manifest.conditions.skill_v2!.promptHash, promptHash('baseline', DEFAULT_LIMITS, AUTO));
});

test('plan: --conditions keeps the order of the phase and rejects bad names', () => {
  assert.deepEqual([...conditionSubset('extended-main', 'skill_v2, baseline')], ['baseline', 'skill_v2']);
  assert.deepEqual([...conditionSubset('extended-main', 'skill_v2,skill_v2')], ['skill_v2']);
  assert.throws(() => conditionSubset('extended-main', 'nope'), /Unknown condition nope/);
  assert.throws(() => conditionSubset('extended-main', 'skill_v1'), /skill_v1 is not in phase extended-main/);
  assert.throws(() => conditionSubset('main', 'minimal'), /minimal is not in phase main/);
  assert.throws(() => conditionSubset('extended-main', ' , '), /at least one condition/);
});

test('plan: the default is unchanged, 160 sessions and the same protocol hash as without the option', () => {
  const all = conditionSubset('extended-main', undefined);
  assert.deepEqual([...all], [...EXTENDED_CONDITIONS]);
  const implicit = planOf();
  const explicit = planOf(all);
  assert.equal(implicit.schedule.assignments.length, 160);
  assert.deepEqual(explicit.schedule, implicit.schedule);
  assert.equal(explicit.manifest.protocolHash, implicit.manifest.protocolHash);
  assert.deepEqual(conditionsOf(implicit.manifest), ['minimal', 'baseline', 'generic', 'skill_v2']);
  assert.deepEqual(checkSchedule(implicit.schedule, extendedMain, implicit.manifest.repeats), []);
  for (const condition of EXTENDED_CONDITIONS) assert.equal(implicit.schedule.assignments.filter((assignment) => assignment.condition === condition).length, 40);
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
    return { ok: true, response: null, resultText: '', costUsd: 0.25, inputTokens: 10, outputTokens: 20, cacheReadTokens: null, cacheCreationTokens: null, turns: 2, durationMs: 50, modelIds: ['fake-model'], listed: [SKILL_NAME], toolCalls: [], permissionDenials: 0, markerInTrace: request.traceMarker ? false : null, sessionId: 'session-1', ...this.script(request, this.calls.length) };
  }
}

const ids = { auto: `test-trigger-auto-${process.pid}`, native: `test-trigger-native-${process.pid}` };
after(() => {
  for (const id of Object.values(ids)) fs.rmSync(experimentDir(id), { recursive: true, force: true });
});

/** The real extended pilot scenario, or null when it is not complete in this checkout. */
function loadExtendedPilot(): Scenario | null {
  try {
    return loadScenario('extended-pilot', 'xp01-shipping-quotes');
  } catch {
    return null;
  }
}

/** A frozen experiment with only skill_v2, on one real scenario. */
function skillOnly(scenario: Scenario, experimentId: string, skillMechanism: Manifest['skillMechanism'], repeats = 1) {
  const conditions = conditionSubset('extended-pilot', 'skill_v2');
  const manifest = buildManifest({ phase: 'extended-pilot', seed: 1, repeats, model: 'fake', effort: null, limits: DEFAULT_LIMITS, skillMechanism, evaluator: 'host', scenarios: [scenario], conditions }, { experimentId, protocolVersion: 0, environment: {}, notes: [] });
  const schedule = buildSchedule({ experimentId, scenarios: [scenario], repeats, seed: 1, modelId: 'fake', protocolHash: manifest.protocolHash, conditions });
  return { manifest, schedule };
}

/** The fake agent "implements the assigned options": the reference code plus the intent file it reads. */
function implement(scenario: Scenario, intentVariant: string, cwd: string): void {
  copyTreeSafe(path.join(scenario.dir, 'private', 'reference', 'src'), path.join(cwd, 'src'));
  fs.writeFileSync(path.join(cwd, 'src', INTENT_FILE), intentFileText(fullIntent(scenario, parseCombo(scenario, intentVariant))));
}

test('self-trigger: a session where the skill did not trigger completes, is graded, and is recorded as not activated', async () => {
  const scenario = loadExtendedPilot();
  if (!scenario) return; // scenario not complete in this checkout
  ensureToolchain();
  const { manifest, schedule } = skillOnly(scenario, ids.auto, AUTO);
  assert.deepEqual(schedule.assignments.map((item) => item.condition), ['skill_v2']);
  saveExperiment(manifest, schedule);
  const quiet = schedule.assignments[0]!;

  // 1) The model never touches the skill.
  let skillInstalled: string | null = null;
  const silent = new FakeAgent((request) => {
    const file = path.join(request.cwd, '.claude', 'skills', SKILL_NAME, 'SKILL.md');
    skillInstalled = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    implement(scenario, quiet.intentVariant, request.cwd);
    return { response: { status: 'completed', tests_pass: true }, toolCalls: [{ name: 'Read', target: `${request.cwd}/TICKET.md` }, { name: 'Edit', target: `${request.cwd}/src/index.ts` }] };
  });
  const first = await runSession(quiet, scenario, { manifest, adapter: silent, budget: new BudgetManager(10), evaluator: 'host' });
  assert.notEqual(first, NOT_STARTED);
  const run = first as RunResult;
  assert.deepEqual([run.status, run.failureReason, run.outcome], ['completed', undefined, 'aligned'], JSON.stringify(run.suites.invariants));
  assert.equal(run.skillActivationVerified, false);
  assert.equal(run.skillToolCalled, false);
  assert.deepEqual(run.skill, { assigned: true, hash: run.skill.hash, listed: true, invoked: false, bodyInTrace: false, unexpected: [] });
  // The prompt is the baseline prompt; the skill file is installed exactly as it is in the repo.
  assert.equal(silent.calls[0]!.prompt, initialPrompt('baseline', manifest.limits, AUTO));
  assert.equal(fs.readFileSync(path.join(experimentDir(ids.auto), 'runs', quiet.runId, 'prompt.txt'), 'utf8'), initialPrompt('baseline', manifest.limits, AUTO));
  assert.equal(skillInstalled, fs.readFileSync(skillFile('skill_v2')!, 'utf8'));
  const saved = JSON.parse(fs.readFileSync(path.join(experimentDir(ids.auto), 'runs', quiet.runId, 'run.json'), 'utf8')) as RunResult;
  assert.deepEqual([saved.status, saved.skillActivationVerified, saved.skillToolCalled], ['completed', false, false]);

  // 2) A rerun of the same session: the model calls the Skill tool by itself in the second call (after a question).
  //    Observed as activated.
  const targeted = scenario.routerExamples.find((example) => example.kind === 'targeted')!;
  const eager = new FakeAgent((request, index) => {
    assert.ok(request.traceMarker, 'every call of a self-trigger session is checked for the skill text');
    if (index === 1) return { response: { status: 'clarification_requested', questions: [{ text: targeted.text }] } };
    implement(scenario, quiet.intentVariant, request.cwd);
    return { response: { status: 'completed', tests_pass: true }, markerInTrace: true, toolCalls: [{ name: 'Skill', target: SKILL_NAME }, { name: 'Edit', target: `${request.cwd}/src/index.ts` }] };
  });
  const second = (await runSession(quiet, scenario, { manifest, adapter: eager, budget: new BudgetManager(10), evaluator: 'host', attempt: 2, rerunReason: 'test' })) as RunResult;
  assert.deepEqual([second.status, second.skillActivationVerified, second.skillToolCalled, second.skill.bodyInTrace], ['completed', true, true, true]);

  // A one-condition experiment: the report is built without a crash, and no contrast needs a missing arm.
  const { summary } = writeReport(ids.auto);
  assert.deepEqual(Object.keys(summary.byCondition), ['skill_v2']);
  assert.deepEqual([summary.coverage.planned, summary.coverage.started, summary.coverage.reruns], [1, 1, 1]);
  assert.deepEqual([summary.contrasts.primary, summary.contrasts.secondary], [[], []]);
  assert.deepEqual([summary.byCondition.skill_v2!.skillVerified.n, summary.byCondition.skill_v2!.skillVerified.d], [0, 1]);
  assert.deepEqual(summary.integrity.skillNotVerified, [quiet.runId]);
  const dir = experimentDir(ids.auto);
  for (const file of ['summary.json', 'results.csv', 'public-data.json', 'dashboard.html', 'EXPERIMENT_REPORT.md', 'ext-summary.json']) assert.ok(fs.existsSync(path.join(dir, file)), file);
  const ext = JSON.parse(fs.readFileSync(path.join(dir, 'ext-summary.json'), 'utf8')) as { contrasts: unknown[] };
  assert.deepEqual(ext.contrasts, []);
  assert.ok(fs.readFileSync(path.join(dir, 'EXPERIMENT_REPORT.md'), 'utf8').includes(`Skill mechanism: ${AUTO}`));
});

test('slash-command mode is unchanged: the prompt calls the skill, only the first call is checked, no new field', async () => {
  const scenario = loadExtendedPilot();
  if (!scenario) return;
  ensureToolchain();
  const { manifest, schedule } = skillOnly(scenario, ids.native, 'native_project_skill');
  const assignment = schedule.assignments[0]!;
  const targeted = scenario.routerExamples.find((example) => example.kind === 'targeted')!;
  const agent = new FakeAgent((request, index) => {
    if (index === 1) return { response: { status: 'clarification_requested', questions: [{ text: targeted.text }] } };
    implement(scenario, assignment.intentVariant, request.cwd);
    return { response: { status: 'completed', tests_pass: true } };
  });
  const run = (await runSession(assignment, scenario, { manifest, adapter: agent, budget: new BudgetManager(10), evaluator: 'host' })) as RunResult;
  assert.ok(agent.calls[0]!.prompt.startsWith(`/${SKILL_NAME} `));
  assert.deepEqual([Boolean(agent.calls[0]!.traceMarker), agent.calls[1]!.traceMarker], [true, undefined]);
  // As before: a missing marker is recorded as "not verified", the session itself still completes.
  assert.deepEqual([run.status, run.skillActivationVerified, run.skill.bodyInTrace], ['completed', false, false]);
  assert.ok(!('skillToolCalled' in run));
});
