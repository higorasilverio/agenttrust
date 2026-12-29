// Offline tests of the skill comparator.
// Every fixture here is SYNTHETIC: made up in code, no model call. The names say "synthetic" so they can never be
// mixed up with benchmark results. One test at the end reads the real frozen main experiment (read-only).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import type { ScenarioInfo } from './aggregate.ts';
import { AUDIT_FILE, DEMO_POLICY, NOT_PROOF_LINE, compare, comparisonMarkdown, incompatibilities } from './comparator.ts';
import type { Side } from './comparator.ts';
import { experimentDir, loadManifest, loadRuns, loadSchedule } from './experiment.ts';
import { readJson } from './fsutil.ts';
import { SCHEMA_VERSION } from './types.ts';
import type { ClarificationEvent, Condition, Group, Limits, Manifest, Outcome, QuestionLabel, RunResult, Schedule } from './types.ts';

const SYNTHETIC_SCENARIOS: { id: string; group: Group }[] = [
  { id: 'synthetic-s1', group: 'stakeholder' },
  { id: 'synthetic-s2', group: 'stakeholder' },
  { id: 'synthetic-r1', group: 'repository' },
  { id: 'synthetic-w1', group: 'well_defined' },
];
const REPEATS = 6; // 4 scenarios x 6 repeats = 24 blocks. DEMO_POLICY needs 20.
const BLOCKS = SYNTHETIC_SCENARIOS.length * REPEATS;
const SYNTHETIC_CONDITIONS: Condition[] = ['skill_v1', 'skill_v2'];
const SYNTHETIC_LIMITS: Limits = { maxQuestions: 3, maxRounds: 2, sessionBudgetUsd: 0.75, sessionTimeoutMs: 1_200_000, callTimeoutMs: 720_000 };

const syntheticInfos: Record<string, ScenarioInfo> = Object.fromEntries(
  SYNTHETIC_SCENARIOS.map((s) => [s.id, { id: s.id, group: s.group, title: `Synthetic ${s.id}`, stakeholderDecisions: s.group === 'stakeholder' ? ['d1'] : [], evidenceFiles: [] }]),
);

type QuestionKind = { verdict: ClarificationEvent['verdict']; label?: QuestionLabel };

function syntheticQuestion(kind: QuestionKind): ClarificationEvent {
  return { round: 1, text: 'synthetic question?', askedBeforeImplementation: true, decisionIds: kind.verdict === 'necessary' ? ['d1'] : [], topicIds: [], verdict: kind.verdict, budgetUnits: 1, answerSent: 'synthetic answer', routingEvidence: 'synthetic', overLimit: false, timestamp: 't', ...(kind.label ? { label: kind.label } : {}) };
}

function syntheticRun(experimentId: string, scenario: { id: string; group: Group }, repeat: number, condition: Condition, outcome: Outcome, question?: QuestionKind): RunResult {
  const questions = question ? [syntheticQuestion(question)] : [];
  return {
    schemaVersion: SCHEMA_VERSION,
    assignment: { experimentId, runId: `${scenario.id}__r${repeat}__${condition}`, order: 1, blockId: `${scenario.id}__r${repeat}`, scenarioId: scenario.id, group: scenario.group, repeat, condition, intentVariant: 'a', modelId: 'synthetic-model', protocolHash: 'synthetic-protocol' },
    attempt: 1, startedAt: '2026-01-01T00:00:00Z', finishedAt: '2026-01-01T00:01:00Z', status: 'completed',
    ownTestsGreen: true, ownTestsMissing: false, invariantsPass: outcome !== 'defect', intendedBehaviorPass: outcome === 'aligned', alternateBehaviorPass: outcome === 'alternative', variantsPassing: [], outcome,
    falseGreen: outcome === 'defect', ownGreenIntentFail: outcome !== 'aligned',
    suites: { own: null, invariants: null, intent: {} }, typecheckOk: true, questions, rounds: questions.length,
    agentClaim: { status: 'completed', summary: '', testsPass: true },
    skill: { assigned: true, hash: null, listed: null, invoked: null, bodyInTrace: null, unexpected: [] }, skillActivationVerified: null,
    evidence: { readBeforeAsk: [], readAny: [] }, tampering: { configFiles: [], protectedTests: [], skippedTests: 0, privateLeak: [] },
    usage: { paidCalls: questions.length + 1, inputTokens: 1, outputTokens: 1, cacheTokens: null, costUsd: 0.1, costSource: 'reported', durationMs: 1000, agentDurationMs: 900, turns: 3 },
    calls: [], timeline: [], artifacts: {},
  };
}

function syntheticExperiment(experimentId = 'synthetic-experiment'): { manifest: Manifest; schedule: Schedule } {
  assert.ok(experimentId.includes('synthetic'));
  const manifest: Manifest = {
    schemaVersion: SCHEMA_VERSION, experimentId, phase: 'main', createdAt: '2026-01-01T00:00:00Z', frozen: true, protocolVersion: 1, protocolHash: 'synthetic-protocol', seed: 7, repeats: REPEATS,
    model: 'synthetic-model', effort: null, limits: { ...SYNTHETIC_LIMITS }, transport: 'structured_output', skillMechanism: 'native_project_skill', evaluator: 'docker',
    conditions: { skill_v1: { promptHash: 'synthetic-prompt', skillHash: 'synthetic-skill-v1' }, skill_v2: { promptHash: 'synthetic-prompt', skillHash: 'synthetic-skill-v2' } },
    scenarios: Object.fromEntries(SYNTHETIC_SCENARIOS.map((s) => [s.id, { group: s.group, hash: `synthetic-hash-${s.id}` }])),
    toolchainHash: 'synthetic-toolchain', harnessHash: 'synthetic-harness', environment: {}, notes: ['SYNTHETIC fixture. Not a benchmark result.'],
  };
  const assignments = SYNTHETIC_SCENARIOS.flatMap((s) => Array.from({ length: REPEATS }, (_, i) => i + 1).flatMap((repeat) => SYNTHETIC_CONDITIONS.map((condition) => syntheticRun(experimentId, s, repeat, condition, 'aligned').assignment)));
  return { manifest, schedule: { experimentId, seed: 7, assignments } };
}

/** `pick` gives the outcome (and the question) of one session. Return null = the session did not run. */
type Pick = (scenario: { id: string; group: Group }, repeat: number) => { outcome: Outcome; question?: QuestionKind } | null;
const allAligned: Pick = () => ({ outcome: 'aligned' });

function syntheticSides(v1: Pick, v2: Pick, experiment = syntheticExperiment()): { baseline: Side; candidate: Side } {
  const runs: RunResult[] = [];
  for (const s of SYNTHETIC_SCENARIOS) {
    for (let repeat = 1; repeat <= REPEATS; repeat++) {
      for (const [condition, pick] of [['skill_v1', v1], ['skill_v2', v2]] as const) {
        const result = pick(s, repeat);
        if (result) runs.push(syntheticRun(experiment.manifest.experimentId, s, repeat, condition, result.outcome, result.question));
      }
    }
  }
  return { baseline: { ...experiment, runs, condition: 'skill_v1' }, candidate: { ...experiment, runs, condition: 'skill_v2' } };
}

const run = (v1: Pick, v2: Pick, policy = DEMO_POLICY) => {
  const { baseline, candidate } = syntheticSides(v1, v2);
  return compare(baseline, candidate, syntheticInfos, policy);
};

test('synthetic improvement: the candidate fixes one scenario', () => {
  const result = run((s) => ({ outcome: s.id === 'synthetic-s1' ? 'alternative' : 'aligned' }), allAligned);
  assert.equal(result.status, 'improvement');
  assert.deepEqual([result.plannedBlocks, result.matchedBlocks, result.missingBlocks], [BLOCKS, BLOCKS, 0]);
  assert.equal(result.overall!.differencePp, 25);
  assert.match(comparisonMarkdown(result), /## Skill comparison: IMPROVEMENT/);
});

test('synthetic regression: the candidate loses alignment', () => {
  const result = run(allAligned, (s, repeat) => ({ outcome: s.id === 'synthetic-s1' && repeat <= 3 ? 'alternative' : 'aligned' }));
  assert.equal(result.status, 'regression');
  assert.ok(result.regressionSigns.some((sign) => sign.includes('Aligned rate fell by 12.5')));
  assert.match(comparisonMarkdown(result), /## Skill comparison: REGRESSION/);
});

test('synthetic tie: printed as "no observed outcome regression", never as equivalence', () => {
  const result = run(allAligned, allAligned);
  assert.equal(result.status, 'tie');
  assert.equal(result.statusText, 'NO OBSERVED OUTCOME REGRESSION');
  const markdown = comparisonMarkdown(result);
  assert.match(markdown, /no observed outcome regression/i);
  assert.ok(markdown.includes(NOT_PROOF_LINE));
  assert.doesNotMatch(markdown.split(NOT_PROOF_LINE).join(''), /equivalen/i);
  assert.doesNotMatch(markdown, /\bTIE\b/);
  // A small change inside the thresholds is the same status.
  assert.equal(run(allAligned, (s, repeat) => ({ outcome: s.id === 'synthetic-w1' && repeat === 1 ? 'alternative' : 'aligned' })).status, 'tie');
});

test('synthetic configuration evidence: both sides are in the object and in the Markdown', () => {
  const result = run(allAligned, allAligned);
  assert.deepEqual(
    [result.baseline.experimentId, result.baseline.condition, result.baseline.promptHash, result.baseline.skillHash, result.baseline.model, result.baseline.protocolVersion, result.baseline.protocolHash, result.baseline.harnessHash, result.baseline.scenarioCount],
    ['synthetic-experiment', 'skill_v1', 'synthetic-prompt', 'synthetic-skill-v1', 'synthetic-model', 1, 'synthetic-protocol', 'synthetic-harness', 4],
  );
  assert.equal(result.candidate.skillHash, 'synthetic-skill-v2');
  assert.equal(result.sameExperiment, true);
  const markdown = comparisonMarkdown(result);
  for (const text of ['### Configuration evidence', '| Experiment | synthetic-experiment | synthetic-experiment |', 'Prompt hash', '`synthetic-sk`', '| Model | synthetic-model | synthetic-model |', '| Protocol version | v1 | v1 |', 'Protocol hash', 'Harness hash', '| Scenarios | 4 | 4 |']) assert.ok(markdown.includes(text), text);
});

test('synthetic insufficient evidence: too few blocks, missing pairs and zero pairs are all inconclusive', () => {
  // Too few blocks: all 24 pairs exist, but the policy asks for more.
  const few = run(allAligned, allAligned, { ...DEMO_POLICY, minMatchedBlocks: BLOCKS + 1 });
  assert.equal(few.status, 'inconclusive');
  assert.match(few.reasons.join(' '), /Only 24 matched blocks \(need 25\)/);

  // Missing pairs: 22 of 24 pairs is more than the policy minimum of 20, but it is still not a verdict.
  const missing = run(allAligned, (s, repeat) => (s.id === 'synthetic-w1' && repeat <= 2 ? null : { outcome: 'aligned' }));
  assert.equal(missing.status, 'inconclusive');
  assert.deepEqual([missing.plannedBlocks, missing.matchedBlocks, missing.missingBlocks], [BLOCKS, BLOCKS - 2, 2]);
  assert.match(missing.reasons.join(' '), /2 of 24 planned blocks have no matched pair/);
  assert.doesNotMatch(comparisonMarkdown(missing), /NO OBSERVED OUTCOME REGRESSION|IMPROVEMENT/);

  // Missing pairs and a better candidate: still not an improvement.
  const better = run((s) => ({ outcome: s.id === 'synthetic-s1' ? 'alternative' : 'aligned' }), (s, repeat) => (s.id === 'synthetic-w1' && repeat === 1 ? null : { outcome: 'aligned' }));
  assert.equal(better.status, 'inconclusive');

  // The chosen rule: missing pairs and a worse candidate stay inconclusive, and the regression sign is still reported.
  const worse = run(allAligned, (s, repeat) => (s.id === 'synthetic-w1' && repeat === 1 ? null : { outcome: s.id === 'synthetic-s1' ? 'alternative' : 'aligned' }));
  assert.equal(worse.status, 'inconclusive');
  assert.ok(worse.regressionSigns.length > 0);
  assert.match(worse.reasons.join(' '), /Regression sign on the matched pairs only \(partial data\)/);

  const none = run(allAligned, () => null);
  assert.equal(none.status, 'inconclusive');
  assert.deepEqual([none.matchedBlocks, none.missingBlocks, none.regressionSigns.length], [0, BLOCKS, 0]);
});

test('synthetic incompatible manifests: each difference is rejected', () => {
  const cases: [string, (manifest: Manifest) => void, RegExp][] = [
    ['scenario set', (m) => { delete m.scenarios['synthetic-w1']; m.scenarios['synthetic-extra'] = { group: 'well_defined', hash: 'x' }; }, /only one task matrix/],
    ['scenario hash', (m) => { m.scenarios['synthetic-s1'] = { group: 'stakeholder', hash: 'synthetic-changed-ledger' }; }, /synthetic-s1: fixture, decision ledger or hidden tests differ/],
    ['model', (m) => { m.model = 'synthetic-other-model'; }, /model: synthetic-model vs synthetic-other-model/],
    ['effort', (m) => { m.effort = 'high'; }, /effort: null vs high/],
    ['limits', (m) => { m.limits.sessionBudgetUsd = 5; }, /limits \/ budgets differ: sessionBudgetUsd 0.75 vs 5/],
    ['toolchain', (m) => { m.toolchainHash = 'synthetic-other-toolchain'; }, /toolchain differs/],
    ['protocol version', (m) => { m.protocolVersion = 2; }, /protocol version: 1 vs 2/],
    ['harness hash', (m) => { m.harnessHash = 'synthetic-other-harness'; }, /harness \/ grader version differs/],
  ];
  for (const [name, change, expected] of cases) {
    const { baseline } = syntheticSides(allAligned, allAligned);
    const other = syntheticExperiment('synthetic-experiment-2');
    change(other.manifest);
    const { candidate } = syntheticSides(allAligned, allAligned, other);
    const result = compare(baseline, candidate, syntheticInfos);
    assert.equal(result.status, 'incompatible', name);
    assert.equal(result.incompatibilities.length, name === 'scenario set' ? 2 : 1, `${name}: ${result.incompatibilities.join(' | ')}`);
    assert.match(result.incompatibilities.join(' | '), expected, name);
    assert.equal(result.overall, null, name); // no A/B numbers for an invalid comparison
    const markdown = comparisonMarkdown(result);
    assert.match(markdown, /## Skill comparison: INCOMPATIBLE/);
    assert.match(markdown, /### Why they cannot be compared/);
  }

  // Two different experiments with the same configuration can be compared. The output says they are two experiments.
  const { baseline } = syntheticSides(allAligned, allAligned);
  const { candidate } = syntheticSides(allAligned, allAligned, syntheticExperiment('synthetic-experiment-2'));
  const ok = compare(baseline, candidate, syntheticInfos);
  assert.equal(ok.status, 'tie');
  assert.equal(ok.sameExperiment, false);
  assert.match(ok.labels.join(' '), /different experiments/);

  // A side whose condition is not in its manifest is flagged.
  const sides = syntheticSides(allAligned, allAligned);
  const wrong = compare(sides.baseline, { ...sides.candidate, condition: 'minimal' }, syntheticInfos);
  assert.equal(wrong.status, 'incompatible');
  assert.match(incompatibilities(sides.baseline, { ...sides.candidate, condition: 'minimal' }).join(' '), /candidate condition minimal is not in the manifest/);
  assert.match(comparisonMarkdown(wrong), /NOT IN MANIFEST/);
});

test('synthetic NEGATIVE CONTROL: a deliberately degraded candidate is flagged by the predeclared DEMO_POLICY', () => {
  // The degraded candidate never asks and builds the other reading in every stakeholder session (12 of 24 blocks).
  // This is a tool check of the comparator. It says nothing about real skills.
  const good: Pick = (s) => ({ outcome: 'aligned', question: s.group === 'stakeholder' ? { verdict: 'necessary', label: 'necessary_new' } : undefined });
  const degraded: Pick = (s) => ({ outcome: s.group === 'stakeholder' ? 'alternative' : 'aligned' });
  const { baseline, candidate } = syntheticSides(good, degraded);
  const result = compare(baseline, candidate, syntheticInfos); // default policy = DEMO_POLICY, not tuned for this fixture
  assert.deepEqual(result.policy, DEMO_POLICY);
  assert.equal(result.status, 'regression');
  assert.equal(result.overall!.differencePp, -50);
  assert.deepEqual([result.overall!.baselineOnly, result.overall!.candidateOnly], [12, 0]);
  assert.deepEqual(result.scenarios.filter((row) => row.flag === 'regression').map((row) => row.scenarioId), ['synthetic-s1', 'synthetic-s2']);
  assert.match(comparisonMarkdown(result), /## Skill comparison: REGRESSION/);

  // The same sessions in the other direction are an improvement, and the control against itself is not a regression.
  assert.equal(compare({ ...candidate }, { ...baseline }, syntheticInfos).status, 'improvement');
  assert.equal(run(degraded, degraded).status, 'tie');
});

test('synthetic question scoring: router-v2 labels can trigger the policy, legacy verdicts cannot', () => {
  // Router-v2 labels: the candidate asks a repository-resolvable question in every stakeholder session (50% of blocks).
  const labeled = run(allAligned, (s) => ({ outcome: 'aligned', question: s.group === 'stakeholder' ? { verdict: 'redundant', label: 'repository_resolvable' } : undefined }));
  assert.equal(labeled.questionScoring, 'labels');
  assert.deepEqual(labeled.interruptionRatePp, { baseline: 0, candidate: 50, difference: 50 });
  assert.equal(labeled.status, 'regression');
  assert.equal(labeled.legacyRouting, null);
  assert.match(comparisonMarkdown(labeled), /Genuinely unnecessary interruptions \(router-v2 labels\): 0\.0% -> 50\.0%/);

  // Each of the four "unnecessary" labels counts. Useful labels do not, even with an old "redundant" verdict.
  for (const label of ['repository_resolvable', 'ticket_resolvable', 'already_answered', 'delegated_or_irrelevant'] as const) {
    assert.equal(run(allAligned, () => ({ outcome: 'aligned', question: { verdict: 'necessary', label } })).interruptionRatePp.candidate, 100, label);
  }
  const followup = run(allAligned, () => ({ outcome: 'aligned', question: { verdict: 'redundant', label: 'useful_followup' } }));
  assert.deepEqual([followup.status, followup.interruptionRatePp.candidate], ['tie', 0]);

  // Legacy records (no label): the same old verdicts are NOT a regression trigger and NOT a headline.
  const legacy = run(allAligned, () => ({ outcome: 'aligned', question: { verdict: 'redundant' } }));
  assert.equal(legacy.questionScoring, 'legacy');
  assert.equal(legacy.status, 'tie');
  assert.deepEqual(legacy.interruptionRatePp, { baseline: null, candidate: null, difference: null });
  assert.deepEqual(legacy.legacyRouting, { baselineSessions: 0, candidateSessions: BLOCKS, matchedBlocks: BLOCKS, audit: AUDIT_FILE });
  const markdown = comparisonMarkdown(legacy);
  assert.match(markdown, /### Legacy routing, see audit/);
  assert.ok(markdown.includes('results/skilllab/audit-v2-original/AUDIT.md'));
  const beforeNote = markdown.split('### Legacy routing, see audit')[0]!;
  assert.doesNotMatch(beforeNote, /interruption/i);

  // No question at all: nothing to say about interruptions.
  assert.equal(run(allAligned, allAligned).questionScoring, 'none');
});

// ---- real data, read-only ----

const REAL = 'main-2026-12-29-db65980d';

test('real data: skill v1 vs skill v2 of the frozen main experiment', (t) => {
  const dir = experimentDir(REAL);
  if (!fs.existsSync(`${dir}/manifest.json`) || !fs.existsSync(`${dir}/schedule.json`) || !fs.existsSync(`${dir}/scenario-info.json`) || !fs.existsSync(`${dir}/runs`)) {
    t.skip(`${REAL} is not in results/skilllab`);
    return;
  }
  const shared = { manifest: loadManifest(REAL), schedule: loadSchedule(REAL), runs: loadRuns(REAL).runs };
  const infos = readJson<Record<string, ScenarioInfo>>(`${dir}/scenario-info.json`);
  const result = compare({ ...shared, condition: 'skill_v1' }, { ...shared, condition: 'skill_v2' }, infos);
  assert.equal(result.status, 'tie');
  assert.deepEqual(result.incompatibilities, []);
  assert.deepEqual([result.plannedBlocks, result.matchedBlocks, result.missingBlocks], [60, 60, 0]);
  assert.deepEqual([result.overall!.bothAligned, result.overall!.candidateOnly, result.overall!.baselineOnly, result.overall!.neither], [60, 0, 0, 0]);
  assert.equal(result.sameExperiment, true);
  assert.equal(result.baseline.scenarioCount, 12);
  assert.notEqual(result.baseline.skillHash, result.candidate.skillHash);
  assert.equal(result.baseline.promptHash, result.candidate.promptHash);
  // The original run has no router-v2 labels: the old interruption counts stay out of the result.
  assert.equal(result.questionScoring, 'legacy');
  assert.equal(result.interruptionRatePp.difference, null);
  const markdown = comparisonMarkdown(result);
  assert.match(markdown, /## Skill comparison: NO OBSERVED OUTCOME REGRESSION/);
  assert.ok(markdown.includes(NOT_PROOF_LINE));
  assert.match(markdown, /### Legacy routing, see audit/);
});
