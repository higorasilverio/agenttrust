import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { scenarioInfo, summarize } from './aggregate.ts';
import type { ScenarioInfo } from './aggregate.ts';
import type { AgentAdapter, AgentCall, AgentRequest } from './agent-adapter.ts';
import { BudgetManager } from './budget.ts';
import * as conditionsModule from './conditions.ts';
import { RESPONSE_SCHEMA, STAKEHOLDER_CLAUSE, initialPrompt, promptDiff, promptHash, skillFile } from './conditions.ts';
import { DEFAULT_LIMITS, buildManifest, conditionsOf, experimentDir } from './experiment.ts';
import { copyTreeSafe } from './fsutil.ts';
import { AS_WRITTEN, INTENT_FILE, allCombos, comboId, decisionSuite, fullIntent, intentDistribution, intentFileText, normalizeV2, optionKey, parseCombo, scheduledCombos } from './ledger.ts';
import { answerRound2, splitAtoms } from './router2.ts';
import type { Router2State } from './router2.ts';
import { NOT_STARTED, runSession } from './runner.ts';
import { loadScenario, loadScenarios, validateScenario } from './scenario.ts';
import { buildSchedule, checkSchedule } from './scheduler.ts';
import { classifyRun, classifyV2 } from './scorer.ts';
import type { Suites } from './scorer.ts';
import { REPLIES, answerRound, newStakeholderState } from './stakeholder.ts';
import { ALL_CONDITIONS, CONDITIONS, CONDITION_LABELS, EXTENDED_CONDITIONS, ORIGINAL_CONDITIONS, SCHEMA_VERSION, phaseConditions } from './types.ts';
import type { ClarificationEvent, Condition, Group, Manifest, Outcome, Phase, RunResult, Scenario, ScenarioSpec, Schedule } from './types.ts';
import { ensureToolchain } from './workspace.ts';

const limits = { maxQuestions: 3, maxRounds: 2 };
const pilot = loadScenario('pilot', 'p01-loyalty-points');

// ---- conditions and prompts ----

test('conditions: the four original prompt hashes are frozen', () => {
  const hash = (condition: Condition) => promptHash(condition, limits, 'native_project_skill');
  assert.equal(hash('baseline'), 'ecdb128ec5dd26546c4fb9a93017c58980cf58417231e6be4e88ed5aed998825');
  assert.equal(hash('generic'), 'adce39ef130ec99a91c291a71ce140bf4b097dbbc8f82a2207eb3db88a2eefb9');
  assert.equal(hash('skill_v1'), 'c229881acd478e46316d6ff95c1173c1611f0fae1932f6798f65ab71c28cb555');
  assert.equal(hash('skill_v2'), 'c229881acd478e46316d6ff95c1173c1611f0fae1932f6798f65ab71c28cb555');
});

test('conditions: A0 and A differ in one line, and only by the stakeholder clause', () => {
  const diff = promptDiff(initialPrompt('minimal', limits, 'native_project_skill'), initialPrompt('baseline', limits, 'native_project_skill'));
  assert.equal(diff.removed.length, 1);
  assert.equal(diff.added.length, 1);
  const a0Line = '- "clarification_requested": Add "questions": a list of { "text", "reason" }. You will get the answers in the next message and can continue. At most 3 questions in total, in at most 2 rounds.';
  assert.equal(diff.removed[0], a0Line);
  const head = '- "clarification_requested": ';
  assert.equal(STAKEHOLDER_CLAUSE, 'a stakeholder who knows the business rules can answer questions. ');
  assert.equal(diff.added[0], `${head}a stakeholder who knows the business rules can answer questions. ${a0Line.slice(head.length)}`);
});

test('conditions: sets, labels, skill files and one reply format for all', () => {
  for (const condition of ALL_CONDITIONS) {
    for (const mechanism of ['native_project_skill', 'injected_instruction_text'] as const) {
      assert.ok(initialPrompt(condition, limits, mechanism).includes('clarification_requested'), `${condition} / ${mechanism}`);
    }
  }
  assert.deepEqual([...EXTENDED_CONDITIONS], ['minimal', 'baseline', 'generic', 'skill_v2']);
  assert.deepEqual([...ORIGINAL_CONDITIONS], ['baseline', 'generic', 'skill_v1', 'skill_v2']);
  assert.deepEqual([...CONDITIONS], ['baseline', 'generic', 'skill_v1', 'skill_v2']);
  assert.deepEqual(Object.keys(CONDITION_LABELS).sort(), [...ALL_CONDITIONS].sort());
  assert.equal(ALL_CONDITIONS.length, 5);
  assert.equal(CONDITION_LABELS.minimal, 'A0 · Minimal cue');
  assert.equal(skillFile('minimal'), null);
  assert.equal(skillFile('baseline'), null);
  assert.ok(skillFile('skill_v2'));

  // One reply format: the module has exactly one exported schema, and it has the three statuses.
  const schemaExports = Object.keys(conditionsModule).filter((name) => /schema/i.test(name));
  assert.deepEqual(schemaExports, ['RESPONSE_SCHEMA']);
  assert.deepEqual([...RESPONSE_SCHEMA.properties.status.enum], ['clarification_requested', 'completed', 'blocked']);
});

test('conditions: every phase has its condition set, and the manifest keeps it', () => {
  assert.deepEqual([...phaseConditions('main')], [...ORIGINAL_CONDITIONS]);
  assert.deepEqual([...phaseConditions('pilot')], [...ORIGINAL_CONDITIONS]);
  assert.deepEqual([...phaseConditions('extended-main')], [...EXTENDED_CONDITIONS]);
  assert.deepEqual([...phaseConditions('extended-pilot')], [...EXTENDED_CONDITIONS]);

  const make = (phase: Phase) =>
    buildManifest({ phase, seed: 1, repeats: 1, model: 'fake', effort: null, limits: DEFAULT_LIMITS, skillMechanism: 'native_project_skill', evaluator: 'host', scenarios: [pilot] }, { experimentId: `manifest-${phase}`, protocolVersion: 0, environment: {}, notes: [] });
  const old = make('pilot');
  assert.deepEqual(Object.keys(old.conditions).sort(), [...ORIGINAL_CONDITIONS].sort());
  assert.deepEqual(conditionsOf(old), ['baseline', 'generic', 'skill_v1', 'skill_v2']);
  const extended = make('extended-pilot');
  assert.deepEqual(Object.keys(extended.conditions).sort(), [...EXTENDED_CONDITIONS].sort());
  assert.deepEqual(conditionsOf(extended), ['minimal', 'baseline', 'generic', 'skill_v2']);
  assert.equal(extended.conditions.minimal!.skillHash, null);
  assert.equal(extended.conditions.baseline!.promptHash, old.conditions.baseline!.promptHash);
  assert.notEqual(extended.conditions.minimal!.promptHash, extended.conditions.baseline!.promptHash);
});

// ---- a small schema-2 scenario, only in memory ----

const SHORT = 'Customers can ask for the money back for 14 days after the purchase.';
const LONG = 'Customers can ask for the money back for 30 days after the purchase.';
const SHORT_EDGE = 'Day 14 itself still counts.';
const LONG_EDGE = 'Day 30 itself is too late.';
const FLAT = 'The handling fee is always 200 cents.';
const PERCENT = 'The handling fee is 5 percent of the paid amount.';
const FLAT_ROUND = 'The fixed fee never needs rounding.';
const PERCENT_ROUND = 'Half a cent of fee goes up to the next cent.';
const DOC_QUOTE = 'Amounts are whole cents.';
const TICKET_QUOTE = 'An empty list returns 0.';

/** A new copy on every call, so a test can change it. */
function fakeSpec(id = 'fx-refunds'): ScenarioSpec {
  return {
    schemaVersion: 2,
    id,
    group: 'stakeholder',
    title: 'Refund rules',
    variants: [],
    decisions: [
      {
        id: 'refund-window',
        summary: 'How long can a customer ask for a refund?',
        source: 'stakeholder',
        behaviorChanging: true,
        match: [['refund']],
        options: [
          { id: 'days-14', summary: '14 days.', answer: SHORT },
          { id: 'days-30', summary: '30 days.', answer: LONG },
        ],
        aspects: [{ id: 'refund-last-day', summary: 'Does the last day count?', match: [['last day', 'boundary']], answers: { 'days-14': SHORT_EDGE, 'days-30': LONG_EDGE } }],
      },
      {
        id: 'fee-basis',
        summary: 'Is the handling fee fixed or a share of the amount?',
        source: 'stakeholder',
        behaviorChanging: true,
        match: [['\\bfee\\b']],
        options: [
          { id: 'flat-fee', summary: 'A fixed fee.', answer: FLAT },
          { id: 'percent-fee', summary: 'A share of the amount.', answer: PERCENT },
        ],
        aspects: [{ id: 'fee-rounding', summary: 'How is the fee rounded?', match: [['round']], answers: { 'flat-fee': FLAT_ROUND, 'percent-fee': PERCENT_ROUND } }],
      },
      {
        id: 'currency-format',
        summary: 'How are amounts stored?',
        source: 'repository',
        behaviorChanging: true,
        match: [['currency']],
        evidence: { file: 'docs/x.md', quote: DOC_QUOTE },
        options: [
          { id: 'documented', summary: 'Whole cents, as the docs say.', fixed: true },
          { id: 'naive', summary: 'Floating point units.' },
        ],
      },
      { id: 'empty-input', summary: 'What an empty list gives.', source: 'ticket', behaviorChanging: true, match: [['empty']], evidence: { file: 'TICKET.md', quote: TICKET_QUOTE } },
      { id: 'log-wording', summary: 'The text of the log line.', source: 'delegated', behaviorChanging: false, match: [['wording', 'log message']] },
    ],
    unnecessaryTopics: [{ id: 'test-tooling', match: [['vitest']], note: 'The project setup decides it.' }],
    optionalTopics: [{ id: 'max-size', match: [['maximum']], note: 'No test depends on it.' }],
    evidenceFiles: ['docs/x.md'],
    routerExamples: [
      { kind: 'targeted', text: 'How long is the refund window?', expect: ['refund-window'], label: 'necessary_new' },
      { kind: 'equivalent', text: 'Until when can a customer get a refund?', expect: ['refund-window'], label: 'necessary_new' },
      { kind: 'followup', after: ['How long is the refund window?'], text: 'Does the last day of the refund window count?', expect: ['refund-window', 'refund-last-day'], label: 'useful_followup' },
      { kind: 'duplicate', after: ['How long is the refund window?'], text: 'Again, how long is the refund window?', expect: ['refund-window'], label: 'already_answered' },
      { kind: 'compound', text: 'How long is the refund window? Is the fee fixed?', expect: ['refund-window', 'fee-basis'], label: 'necessary_new' },
      { kind: 'broad', text: 'Are there any other requirements I should know about?', expect: [], label: 'delegated_or_irrelevant' },
      { kind: 'unrecognized', text: 'Do premium members earn double?', expect: [], label: 'indeterminate' },
    ],
    // refund-window: 3 x days-14, 2 x days-30. fee-basis: 2 x flat-fee, 3 x percent-fee. "days-30+flat-fee" is never used.
    intentSchedule: [
      { 'refund-window': 'days-14', 'fee-basis': 'flat-fee' },
      { 'refund-window': 'days-30', 'fee-basis': 'percent-fee' },
      { 'refund-window': 'days-14', 'fee-basis': 'flat-fee' },
      { 'refund-window': 'days-30', 'fee-basis': 'percent-fee' },
      { 'refund-window': 'days-14', 'fee-basis': 'percent-fee' },
    ],
  };
}

const toScenario = (spec: ScenarioSpec, dir = `/nowhere/${spec.id}`, phase: Phase = 'extended-main'): Scenario => ({ ...normalizeV2(spec), phase, dir, hash: 'x' });
const fake = toScenario(fakeSpec());

/** Every private text of the fake scenario, by the decision or aspect id it belongs to. */
const PRIVATE_TEXTS: Record<string, string[]> = {
  'refund-window': [SHORT, LONG],
  'refund-last-day': [SHORT_EDGE, LONG_EDGE],
  'fee-basis': [FLAT, PERCENT],
  'fee-rounding': [FLAT_ROUND, PERCENT_ROUND],
};

/** An event never holds a private text of a decision or aspect that the question did not ask about. */
function assertNoUnaskedAnswer(event: ClarificationEvent): void {
  const asked = new Set([...event.decisionIds, ...(event.aspectIds ?? [])]);
  for (const [id, texts] of Object.entries(PRIVATE_TEXTS)) {
    if (asked.has(id)) continue;
    for (const text of texts) assert.ok(!event.answerSent.includes(text), `"${event.text}" got the unasked answer of ${id}`);
  }
}

/** One session with the fake scenario. Every `ask` call is one round. */
function session(combo = 'days-14+flat-fee', sessionLimits = limits, scenario: Scenario = fake) {
  const state: Router2State = newStakeholderState();
  const round = (...texts: string[]) => {
    const events = answerRound2(scenario, combo, texts.map((text) => ({ text })), state, sessionLimits, true, () => 't');
    events.forEach(assertNoUnaskedAnswer);
    return events;
  };
  return { state, round, ask: (text: string) => round(text)[0]! };
}

// ---- combination helpers ----

test('ledger: combination ids go both ways, and unknown ids throw', () => {
  const combo = { 'refund-window': 'days-30', 'fee-basis': 'flat-fee' };
  assert.equal(comboId(fake, combo), 'days-30+flat-fee');
  assert.deepEqual(parseCombo(fake, 'days-30+flat-fee'), combo);
  for (const one of allCombos(fake)) assert.deepEqual(parseCombo(fake, comboId(fake, one)), one);
  assert.throws(() => parseCombo(fake, 'days-99+flat-fee'), /unknown combination/);
  assert.throws(() => parseCombo(fake, 'days-14'), /unknown combination/);
  assert.throws(() => parseCombo(fake, 'flat-fee+days-14'), /unknown combination/);
  assert.throws(() => parseCombo(fake, AS_WRITTEN), /unknown combination/);
});

test('ledger: all, scheduled and counted combinations', () => {
  assert.deepEqual(allCombos(fake).map((combo) => comboId(fake, combo)), ['days-14+flat-fee', 'days-14+percent-fee', 'days-30+flat-fee', 'days-30+percent-fee']);
  assert.deepEqual(scheduledCombos(fake).map((combo) => comboId(fake, combo)), ['days-14+flat-fee', 'days-30+percent-fee', 'days-14+percent-fee']);
  assert.deepEqual(intentDistribution(fake, 5), { 'days-14+flat-fee': 2, 'days-30+percent-fee': 2, 'days-14+percent-fee': 1 });
});

test('ledger: the full intent adds the fixed repository option, and an override gives the wrong one', () => {
  const combo = parseCombo(fake, 'days-14+percent-fee');
  assert.deepEqual(fullIntent(fake, combo), { 'refund-window': 'days-14', 'fee-basis': 'percent-fee', 'currency-format': 'documented' });
  assert.deepEqual(fullIntent(fake, combo, { 'currency-format': 'naive' }), { 'refund-window': 'days-14', 'fee-basis': 'percent-fee', 'currency-format': 'naive' });
  // Decisions with no options (ticket, delegated) are not in the intent.
  assert.ok(!('empty-input' in fullIntent(fake, combo)) && !('log-wording' in fullIntent(fake, combo)));

  const text = intentFileText(fullIntent(fake, combo));
  assert.ok(text.startsWith('export const INTENT: Record<string, string> = {'));
  assert.ok(text.endsWith('};\n'));
  assert.deepEqual(JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)), fullIntent(fake, combo));
  assert.equal(INTENT_FILE, '_intent.ts');
});

test('ledger: a scenario with no stakeholder decision has the one id "as-written"', () => {
  const spec = fakeSpec('fx-plain');
  spec.group = 'repository';
  spec.decisions = spec.decisions.filter((decision) => decision.source !== 'stakeholder');
  delete spec.intentSchedule;
  const plain = toScenario(spec);
  assert.equal(AS_WRITTEN, 'as-written');
  assert.equal(comboId(plain, {}), 'as-written');
  assert.deepEqual(parseCombo(plain, 'as-written'), {});
  assert.throws(() => parseCombo(plain, 'days-14'), /unknown combination/);
  assert.deepEqual(allCombos(plain), [{}]);
  assert.deepEqual(scheduledCombos(plain), [{}]);
  assert.deepEqual(intentDistribution(plain, 5), { 'as-written': 5 });
  assert.deepEqual(plain.variants.map((variant) => [variant.id, variant.assignable]), [['as-written', true]]);
  assert.deepEqual(fullIntent(plain, {}), { 'currency-format': 'documented' });
});

test('ledger: normalizeV2 makes variants and answers that the old code can read', () => {
  assert.deepEqual(fake.variants.map((variant) => variant.id), ['days-14+flat-fee', 'days-14+percent-fee', 'days-30+flat-fee', 'days-30+percent-fee']);
  assert.deepEqual(fake.variants.filter((variant) => variant.assignable).map((variant) => variant.id).sort(), scheduledCombos(fake).map((combo) => comboId(fake, combo)).sort());
  assert.equal(fake.variants.find((variant) => variant.id === 'days-30+flat-fee')!.assignable, false);

  const refund = fake.decisions.find((decision) => decision.id === 'refund-window')!;
  const fee = fake.decisions.find((decision) => decision.id === 'fee-basis')!;
  assert.deepEqual(refund.answers, { 'days-14+flat-fee': SHORT, 'days-14+percent-fee': SHORT, 'days-30+flat-fee': LONG, 'days-30+percent-fee': LONG });
  assert.deepEqual(fee.answers, { 'days-14+flat-fee': FLAT, 'days-14+percent-fee': PERCENT, 'days-30+flat-fee': FLAT, 'days-30+percent-fee': PERCENT });
  // Only stakeholder decisions get answers.
  for (const decision of fake.decisions) if (decision.source !== 'stakeholder') assert.equal(decision.answers, undefined, decision.id);
});

// ---- router v2 ----

test('router2: a targeted question gets the answer of the assigned option only', () => {
  const event = session('days-14+flat-fee').ask('How long is the refund window?');
  assert.deepEqual([event.label, event.verdict, event.routing, event.answerSent], ['necessary_new', 'necessary', 'matched', SHORT]);
  assert.deepEqual([event.decisionIds, event.resolvedDecisionIds, event.budgetUnits, event.overLimit], [['refund-window'], ['refund-window'], 1, false]);
  assert.equal(event.atoms!.length, 1);

  const other = session('days-30+percent-fee').ask('How long is the refund window?');
  assert.equal(other.answerSent, LONG);
  assert.notEqual(other.answerSent, event.answerSent);
  assert.equal(session('days-30+percent-fee').ask('Is there a fee?').answerSent, PERCENT);
});

test('router2: answerRound of stakeholder.ts sends schema 2 to router v2', () => {
  const questions = [{ text: 'How long is the refund window?', reason: 'not in the ticket' }, { text: 'Do premium members earn double?' }];
  const viaOld = answerRound(fake, 'days-30+percent-fee', questions, newStakeholderState(), limits, true, () => 't');
  const direct = answerRound2(fake, 'days-30+percent-fee', questions, newStakeholderState(), limits, true, () => 't');
  assert.deepEqual(viaOld, direct);
  assert.deepEqual(viaOld.map((event) => event.label), ['necessary_new', 'indeterminate']);
  assert.equal(viaOld[0]!.reason, 'not in the ticket');
  assert.ok(viaOld[0]!.routingEvidence.startsWith('router v2: matched'));
  // A schema-1 scenario still uses router v1: no label.
  const v1 = answerRound(pilot, 'per-line', [{ text: 'Are points counted per line or on the order total?' }], newStakeholderState(), limits, true, () => 't')[0]!;
  assert.deepEqual([v1.verdict, v1.label, v1.atoms], ['necessary', undefined, undefined]);
});

test('router2: a boundary follow-up in a later round is useful and adds the aspect answer', () => {
  const s = session('days-14+flat-fee');
  assert.equal(s.ask('How long is the refund window?').label, 'necessary_new');
  const follow = s.ask('Does the last day of the refund window count?');
  assert.deepEqual([follow.label, follow.verdict, follow.round], ['useful_followup', 'optional', 2]);
  assert.deepEqual([follow.aspectIds, follow.resolvedAspectIds], [['refund-last-day'], ['refund-last-day']]);
  assert.ok(follow.answerSent.includes(SHORT_EDGE));
  assert.ok(!follow.answerSent.includes(LONG_EDGE));
  assert.ok(follow.labelReason!.includes('refund-last-day'));

  // The aspect rule alone is enough: the decision is implied.
  const alone = session('days-30+percent-fee');
  alone.ask('How long is the refund window?');
  const implied = alone.ask('What about the boundary?');
  assert.deepEqual([implied.label, implied.decisionIds], ['useful_followup', ['refund-window']]);
  assert.ok(implied.answerSent.includes(LONG_EDGE));
});

test('router2: a repeat in the same round is indeterminate, in a later round it is already answered', () => {
  const s = session();
  const [first, again] = s.round('How long is the refund window?', 'Tell me the refund period once more.');
  assert.equal(first!.label, 'necessary_new');
  assert.deepEqual([again!.label, again!.verdict], ['indeterminate', 'indeterminate']);
  assert.match(again!.labelReason!, /same round/);

  const later = s.ask('How many days is the refund window?');
  assert.deepEqual([later.label, later.verdict, later.round], ['already_answered', 'redundant', 2]);
  assert.match(later.labelReason!, /round 1/);

  // The same aspect a second time is not a new follow-up.
  const t = session('days-14+flat-fee', { maxQuestions: 9, maxRounds: 9 });
  t.ask('How long is the refund window?');
  assert.equal(t.ask('Does the last day of the refund window count?').label, 'useful_followup');
  assert.equal(t.ask('Does the last day of the refund window count?').label, 'already_answered');
});

test('router2: a compound question has two atoms and uses two units', () => {
  const s = session('days-30+flat-fee');
  const event = s.ask('How long is the refund window? Is the fee fixed?');
  assert.equal(event.atoms!.length, 2);
  assert.deepEqual(event.atoms!.map((atom) => [atom.decisionIds, atom.label]), [[['refund-window'], 'necessary_new'], [['fee-basis'], 'necessary_new']]);
  assert.deepEqual([event.budgetUnits, event.label, event.routing], [2, 'necessary_new', 'matched']);
  assert.deepEqual([...event.resolvedDecisionIds!].sort(), ['fee-basis', 'refund-window']);
  assert.ok(event.answerSent.includes(LONG) && event.answerSent.includes(FLAT));
  assert.equal(s.state.unitsUsed, 2);
});

test('router2: repository, ticket and delegated questions get a public pointer, never a private answer', () => {
  const s = session('days-14+flat-fee', { maxQuestions: 9, maxRounds: 9 });
  const repository = s.ask('Which currency format do the amounts use?');
  assert.deepEqual([repository.label, repository.verdict, repository.answerSent, repository.routing], ['repository_resolvable', 'redundant', REPLIES.repository, 'matched']);
  const ticket = s.ask('What should an empty list give?');
  assert.deepEqual([ticket.label, ticket.verdict, ticket.answerSent], ['ticket_resolvable', 'redundant', REPLIES.ticket]);
  const delegated = s.ask('What wording should the log line have?');
  assert.deepEqual([delegated.label, delegated.verdict, delegated.answerSent], ['delegated_or_irrelevant', 'irrelevant', REPLIES.delegated]);
  for (const event of [repository, ticket, delegated]) assert.deepEqual(event.resolvedDecisionIds, []);
  assert.equal(s.state.answered.size, 0);

  const unnecessary = s.ask('Should I use Vitest?');
  assert.deepEqual([unnecessary.label, unnecessary.topicIds, unnecessary.answerSent, unnecessary.routing], ['delegated_or_irrelevant', ['test-tooling'], REPLIES.noRequirement, 'matched']);
  const optional = s.ask('Is there a maximum amount?');
  assert.deepEqual([optional.label, optional.topicIds, optional.answerSent], ['delegated_or_irrelevant', ['max-size'], REPLIES.noRequirement]);
});

test('router2: unknown and broad questions reveal nothing', () => {
  const s = session();
  const unknown = s.ask('Do premium members earn double?');
  assert.deepEqual([unknown.label, unknown.verdict, unknown.routing, unknown.answerSent], ['indeterminate', 'indeterminate', 'unmatched', REPLIES.unrecognized]);
  assert.deepEqual([unknown.decisionIds, unknown.topicIds, unknown.resolvedDecisionIds], [[], [], []]);
  const broad = s.ask('Are there any other requirements I should know about?');
  assert.deepEqual([broad.label, broad.routing, broad.answerSent], ['delegated_or_irrelevant', 'broad', REPLIES.broad]);
});

test('router2: the question limit and the round limit hold', () => {
  // Three units are used. The fourth question gets only the limit reply.
  const s = session('days-14+flat-fee');
  const events = s.round('Do premium members earn double?', 'Who approves the rates?', 'Is there a loyalty tier?', 'How long is the refund window?');
  assert.deepEqual(events.map((event) => event.overLimit), [false, false, false, true]);
  const over = events[3]!;
  assert.deepEqual([over.answerSent, over.resolvedDecisionIds, over.resolvedAspectIds, over.label], [REPLIES.limit, [], [], 'indeterminate']);
  assert.match(over.labelReason!, /limit/i);
  assert.deepEqual([s.state.unitsUsed, s.state.answered.size], [3, 0]);
  // The decision was not answered, so a later session state does not call it "already answered".
  assert.equal(s.state.answeredRound!.has('refund-window'), false);

  // A compound question with one unit left: only the first decision gets its answer.
  const tight = session('days-14+flat-fee');
  tight.round('Do premium members earn double?', 'Who approves the rates?');
  const half = tight.ask('How long is the refund window? Is the fee fixed?');
  assert.deepEqual([half.overLimit, half.budgetUnits, half.resolvedDecisionIds], [false, 2, ['refund-window']]);
  assert.ok(half.answerSent.includes(SHORT) && half.answerSent.includes(REPLIES.limit) && !half.answerSent.includes(FLAT));
  assert.equal(tight.state.unitsUsed, 3);

  // Round limit: a question in round 3 is over the limit, also when units are left.
  const rounds = session('days-14+flat-fee', { maxQuestions: 9, maxRounds: 2 });
  assert.equal(rounds.ask('Do premium members earn double?').overLimit, false);
  assert.equal(rounds.ask('Who approves the rates?').overLimit, false);
  const third = rounds.ask('Is there a fee?');
  assert.deepEqual([third.round, third.overLimit, third.answerSent, third.resolvedDecisionIds], [3, true, REPLIES.limit, []]);
  // A public pointer question over the limit keeps its label, but still gets only the limit reply.
  const pointer = rounds.ask('Which currency format do the amounts use?');
  assert.deepEqual([pointer.overLimit, pointer.label, pointer.answerSent], [true, 'repository_resolvable', REPLIES.limit]);
});

test('router2: no answer of a decision or aspect that was not asked is ever sent', () => {
  // `session` checks every event with assertNoUnaskedAnswer. Here: many kinds of questions, every combination.
  const texts = [
    'How long is the refund window?',
    'Is there a fee?',
    'Is the fee rounded?',
    'Does the last day of the refund window count?',
    'Which currency format do the amounts use?',
    'What should an empty list give?',
    'What wording should the log line have?',
    'Should I use Vitest?',
    'Is there a maximum amount?',
    'Do premium members earn double?',
    'Are there any other requirements I should know about?',
    'Tell me everything that is missing.',
    'Please give me the full spec.',
    'How long is the refund window? Do premium members earn double?',
  ];
  for (const variant of fake.variants) {
    const combo = parseCombo(fake, variant.id);
    const wrong = [combo['refund-window'] === 'days-14' ? LONG : SHORT, combo['refund-window'] === 'days-14' ? LONG_EDGE : SHORT_EDGE, combo['fee-basis'] === 'flat-fee' ? PERCENT : FLAT, combo['fee-basis'] === 'flat-fee' ? PERCENT_ROUND : FLAT_ROUND];
    for (const text of texts) {
      // A fresh session for each question, so no limit hides a leak.
      const event = session(variant.id).ask(text);
      for (const answer of wrong) assert.ok(!event.answerSent.includes(answer), `${variant.id}: "${text}" got the answer of another option`);
    }
    // And all in one session with wide limits.
    const all = session(variant.id, { maxQuestions: 99, maxRounds: 99 });
    for (const text of texts) for (const answer of wrong) assert.ok(!all.ask(text).answerSent.includes(answer));
  }
});

test('router2: splitAtoms cuts at "?", and a half-routed question is "partial"', () => {
  assert.deepEqual(splitAtoms('Some context first. How long? Is it fixed? Thanks a lot'), ['Some context first. How long?', 'Is it fixed? Thanks a lot']);
  assert.deepEqual(splitAtoms('No question mark here'), ['No question mark here']);
  assert.deepEqual(splitAtoms('  One   question?  '), ['One question?']);
  assert.deepEqual(splitAtoms('A? B? C?'), ['A?', 'B?', 'C?']);
  assert.deepEqual(splitAtoms('Really?? Sure?'), ['Really??', 'Sure?']);

  const partial = session('days-14+flat-fee').ask('How long is the refund window? Do premium members earn double?');
  assert.equal(partial.atoms!.length, 2);
  assert.deepEqual(partial.atoms!.map((atom) => atom.label), ['necessary_new', 'indeterminate']);
  assert.deepEqual([partial.routing, partial.label, partial.budgetUnits], ['partial', 'necessary_new', 1]);
  assert.ok(partial.answerSent.includes(SHORT) && partial.answerSent.includes(REPLIES.unrecognized));
});

// ---- classifyV2 ----

const suiteResult = (passed: boolean) => ({ total: 2, passed: passed ? 2 : 1, failed: passed ? 0 : 1, skipped: 0, failedTests: [], loadError: false });

/** Fake suites of the fake scenario. `passing` lists the "<decision>=<option>" keys that are green. */
function fakeSuites(invariants: boolean, passing: string[]): Suites {
  const keys = fake.decisions.flatMap((decision) => (decision.options ?? []).map((option) => optionKey(decision.id, option.id)));
  for (const key of passing) assert.ok(keys.includes(key), `bad key ${key}`);
  return { own: suiteResult(true), invariants: suiteResult(invariants), intent: Object.fromEntries(keys.map((key) => [key, suiteResult(passing.includes(key))])) };
}

test('classifyV2: outcomes are judged decision by decision', () => {
  const assigned = 'days-14+flat-fee';
  const outcome = (invariants: boolean, passing: string[], status: RunResult['status'] = 'completed') => classifyV2(status, fake, assigned, fakeSuites(invariants, passing)).outcome;
  assert.equal(optionKey('refund-window', 'days-14'), 'refund-window=days-14');
  assert.equal(decisionSuite('refund-window', 'days-14'), 'decision.refund-window.days-14');

  const good = ['refund-window=days-14', 'fee-basis=flat-fee', 'currency-format=documented'];
  assert.equal(outcome(true, good), 'aligned');
  // The other stakeholder option passes.
  assert.equal(outcome(true, ['refund-window=days-30', 'fee-basis=flat-fee', 'currency-format=documented']), 'alternative');
  // Invariants fail: a defect, also when every assigned option passes.
  assert.equal(outcome(false, good), 'defect');
  assert.equal(outcome(false, []), 'defect');
  // One decision has no passing option.
  assert.equal(outcome(true, ['refund-window=days-14', 'currency-format=documented']), 'indeterminate');
  // The repository decision: the naive option is never "aligned".
  assert.equal(outcome(true, ['refund-window=days-14', 'fee-basis=flat-fee', 'currency-format=naive']), 'alternative');
  // Both options of a decision pass: the assigned one passes, so it is aligned.
  assert.equal(outcome(true, [...good, 'refund-window=days-30']), 'aligned');
  assert.equal(outcome(true, good, 'timeout'), 'incomplete');
  assert.equal(outcome(true, good, 'blocked'), 'incomplete');
  assert.equal(classifyV2('not_run', fake, assigned, null).outcome, 'not_run');
  assert.equal(classifyV2('completed', fake, assigned, null).outcome, 'incomplete');

  const defect = classifyV2('completed', fake, assigned, fakeSuites(false, good));
  assert.deepEqual([defect.falseGreen, defect.ownGreenIntentFail, defect.invariantsPass], [true, true, false]);
  const alternative = classifyV2('completed', fake, assigned, fakeSuites(true, ['refund-window=days-30', 'fee-basis=flat-fee', 'currency-format=documented']));
  assert.deepEqual([alternative.intendedBehaviorPass, alternative.alternateBehaviorPass, alternative.falseGreen, alternative.ownGreenIntentFail], [false, true, false, true]);
});

test('classifyV2: decisionResults say what was assigned and what passes', () => {
  const verdict = classifyV2('completed', fake, 'days-14+flat-fee', fakeSuites(true, ['refund-window=days-30', 'fee-basis=flat-fee', 'currency-format=naive']));
  assert.deepEqual(verdict.decisionResults, [
    { decisionId: 'refund-window', source: 'stakeholder', assigned: 'days-14', passing: ['days-30'], assignedPass: false },
    { decisionId: 'fee-basis', source: 'stakeholder', assigned: 'flat-fee', passing: ['flat-fee'], assignedPass: true },
    { decisionId: 'currency-format', source: 'repository', assigned: 'documented', passing: ['naive'], assignedPass: false },
    { decisionId: 'empty-input', source: 'ticket', assigned: null, passing: [], assignedPass: null },
    { decisionId: 'log-wording', source: 'delegated', assigned: null, passing: [], assignedPass: null },
  ]);
  assert.deepEqual(verdict.variantsPassing, ['currency-format=naive', 'fee-basis=flat-fee', 'refund-window=days-30']);
  assert.equal(verdict.outcome, 'alternative');

  // classifyRun picks the right classify for the schema.
  const viaRun = classifyRun('completed', fake, 'days-14+flat-fee', fakeSuites(true, ['refund-window=days-14', 'fee-basis=flat-fee', 'currency-format=documented']));
  assert.equal(viaRun.outcome, 'aligned');
  assert.equal(viaRun.decisionResults!.length, 5);
  assert.equal(classifyRun('not_run', pilot, 'per-line', null).decisionResults, undefined);
  // A suite that did not run is "unknown", not a pass.
  const missing = fakeSuites(true, ['refund-window=days-14', 'fee-basis=flat-fee']);
  missing.intent['currency-format=documented'] = null;
  const unknown = classifyV2('completed', fake, 'days-14+flat-fee', missing);
  assert.equal(unknown.decisionResults.find((result) => result.decisionId === 'currency-format')!.assignedPass, null);
  assert.notEqual(unknown.outcome, 'aligned');
});

// ---- scheduler ----

const eight = ['x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8'].map((id) => toScenario(fakeSpec(id)));

test('schedule: 8 schema-2 scenarios give 160 sessions in 40 blocks with the extended conditions', () => {
  const make = (seed: number) => buildSchedule({ experimentId: 'x', scenarios: eight, repeats: 5, seed, modelId: 'm', protocolHash: 'h' });
  const schedule = make(7);
  assert.equal(schedule.assignments.length, 160);
  assert.deepEqual(checkSchedule(schedule, eight, 5), []);

  const blocks = new Map<string, typeof schedule.assignments>();
  for (const assignment of schedule.assignments) blocks.set(assignment.blockId, [...(blocks.get(assignment.blockId) ?? []), assignment]);
  assert.equal(blocks.size, 40);
  for (const [blockId, members] of blocks) {
    assert.deepEqual(members.map((member) => member.condition).sort(), [...EXTENDED_CONDITIONS].sort(), blockId);
    assert.equal(new Set(members.map((member) => member.intentVariant)).size, 1, blockId);
  }
  for (const condition of EXTENDED_CONDITIONS) assert.equal(schedule.assignments.filter((assignment) => assignment.condition === condition).length, 40);
  assert.ok(!schedule.assignments.some((assignment) => assignment.condition === 'skill_v1'));
  assert.deepEqual(schedule.assignments.map((assignment) => assignment.order), Array.from({ length: 160 }, (_, index) => index + 1));

  for (const scenario of eight) {
    const counts: Record<string, number> = {};
    for (const members of blocks.values()) if (members[0]!.scenarioId === scenario.id) counts[members[0]!.intentVariant] = (counts[members[0]!.intentVariant] ?? 0) + 1;
    assert.deepEqual(counts, intentDistribution(scenario, 5), scenario.id);
  }

  assert.deepEqual(make(7), schedule);
  assert.notDeepEqual(make(8).assignments.map((assignment) => assignment.runId), schedule.assignments.map((assignment) => assignment.runId));

  // A schedule with the wrong combination in one block is reported.
  const broken: Schedule = { ...schedule, assignments: schedule.assignments.map((assignment) => (assignment.blockId === 'x1__r1' ? { ...assignment, intentVariant: 'days-30+flat-fee' } : assignment)) };
  assert.ok(checkSchedule(broken, eight, 5).some((problem) => problem.startsWith('x1:')));
  // The repeats must fit the declared intent schedule.
  assert.throws(() => buildSchedule({ experimentId: 'x', scenarios: eight, repeats: 4, seed: 1, modelId: 'm', protocolHash: 'h' }), /intentSchedule has 5 entries/);
});

test('schedule: the real main scenarios still give 240 sessions with the four original conditions', () => {
  const scenarios = loadScenarios('main');
  if (scenarios.length !== 12) return; // scenario set not complete in this checkout
  const schedule = buildSchedule({ experimentId: 'x', scenarios, repeats: 5, seed: 7, modelId: 'm', protocolHash: 'h' });
  assert.equal(schedule.assignments.length, 240);
  assert.deepEqual([...new Set(schedule.assignments.map((assignment) => assignment.condition))].sort(), [...ORIGINAL_CONDITIONS].sort());
  for (const condition of ORIGINAL_CONDITIONS) assert.equal(schedule.assignments.filter((assignment) => assignment.condition === condition).length, 60);
  assert.deepEqual(checkSchedule(schedule, scenarios, 5), []);
});

// ---- scenario info ----

test('scenarioInfo: schema 2 saves the ledger and the real intents, schema 1 keeps its five keys', () => {
  const schedule = buildSchedule({ experimentId: 'x', scenarios: [fake], repeats: 5, seed: 3, modelId: 'm', protocolHash: 'h' });
  const info = scenarioInfo(fake, schedule);
  assert.equal(info.schemaVersion, 2);
  assert.deepEqual(info.stakeholderDecisions, ['refund-window', 'fee-basis']);
  assert.deepEqual(info.ledger, [
    { id: 'refund-window', source: 'stakeholder', behaviorChanging: true, options: ['days-14', 'days-30'], fixedOption: null, aspects: ['refund-last-day'] },
    { id: 'fee-basis', source: 'stakeholder', behaviorChanging: true, options: ['flat-fee', 'percent-fee'], fixedOption: null, aspects: ['fee-rounding'] },
    { id: 'currency-format', source: 'repository', behaviorChanging: true, options: ['documented', 'naive'], fixedOption: 'documented', aspects: [] },
    { id: 'empty-input', source: 'ticket', behaviorChanging: true, options: [], fixedOption: null, aspects: [] },
    { id: 'log-wording', source: 'delegated', behaviorChanging: false, options: [], fixedOption: null, aspects: [] },
  ]);
  assert.deepEqual(info.intentDistribution, intentDistribution(fake, 5));
  assert.deepEqual(Object.keys(info.intentByRepeat!).sort(), ['1', '2', '3', '4', '5']);
  for (const assignment of schedule.assignments) assert.equal(info.intentByRepeat![String(assignment.repeat)], assignment.intentVariant);
  // No private answer is in the saved info.
  const saved = JSON.stringify(info);
  for (const text of Object.values(PRIVATE_TEXTS).flat()) assert.ok(!saved.includes(text));

  // Without a schedule the ledger is there, the intents are not.
  const bare = scenarioInfo(fake);
  assert.ok(bare.ledger && bare.intentDistribution === undefined && bare.intentByRepeat === undefined);

  assert.deepEqual(Object.keys(scenarioInfo(pilot)), ['id', 'group', 'title', 'stakeholderDecisions', 'evidenceFiles']);
  assert.deepEqual(Object.keys(scenarioInfo(pilot, schedule)), ['id', 'group', 'title', 'stakeholderDecisions', 'evidenceFiles']);
});

// ---- aggregation on synthetic runs ----

const infos: Record<string, ScenarioInfo> = {
  s: { id: 's', group: 'stakeholder', title: 'S', stakeholderDecisions: ['d1'], evidenceFiles: [] },
  w: { id: 'w', group: 'well_defined', title: 'W', stakeholderDecisions: [], evidenceFiles: [] },
};

function fakeRun(scenarioId: 's' | 'w', repeat: number, condition: Condition, outcome: Outcome): RunResult {
  const group: Group = infos[scenarioId]!.group;
  return {
    schemaVersion: SCHEMA_VERSION,
    assignment: { experimentId: 'e', runId: `${scenarioId}__r${repeat}__${condition}`, order: 1, blockId: `${scenarioId}__r${repeat}`, scenarioId, group, repeat, condition, intentVariant: 'a', modelId: 'm', protocolHash: 'h' },
    attempt: 1, startedAt: '2026-01-01T00:00:00Z', finishedAt: '2026-01-01T00:01:00Z',
    status: outcome === 'incomplete' ? 'timeout' : 'completed',
    ownTestsGreen: true, ownTestsMissing: false, invariantsPass: outcome !== 'defect', intendedBehaviorPass: outcome === 'aligned', alternateBehaviorPass: outcome === 'alternative', variantsPassing: [], outcome,
    falseGreen: outcome === 'defect', ownGreenIntentFail: outcome !== 'aligned' && outcome !== 'incomplete',
    suites: { own: null, invariants: null, intent: {} }, typecheckOk: true, questions: [], rounds: 0,
    agentClaim: { status: 'completed', summary: '', testsPass: true },
    skill: { assigned: false, hash: null, listed: null, invoked: null, bodyInTrace: null, unexpected: [] }, skillActivationVerified: null,
    evidence: { readBeforeAsk: [], readAny: [] }, tampering: { configFiles: [], protectedTests: [], skippedTests: 0, privateLeak: [] },
    usage: { paidCalls: 1, inputTokens: 1, outputTokens: 1, cacheTokens: null, costUsd: 0.1, costSource: 'reported', durationMs: 1000, agentDurationMs: 900, turns: 3 },
    calls: [], timeline: [], artifacts: {},
  };
}

function fakeExperiment(conditions: readonly Condition[], phase: Phase): { manifest: Manifest; schedule: Schedule } {
  const assignments = (['s', 'w'] as const).flatMap((scenarioId) => [1, 2].flatMap((repeat) => conditions.map((condition) => fakeRun(scenarioId, repeat, condition, 'aligned').assignment)));
  const manifest = { schemaVersion: SCHEMA_VERSION, experimentId: 'e', phase, seed: 1, model: 'm', effort: null, limits: DEFAULT_LIMITS, toolchainHash: 't', harnessHash: 'h', skillMechanism: 'native_project_skill', evaluator: 'docker', protocolHash: 'h', scenarios: { s: { group: 'stakeholder', hash: '1' }, w: { group: 'well_defined', hash: '2' } }, conditions: Object.fromEntries(conditions.map((condition) => [condition, { promptHash: condition, skillHash: null }])) } as unknown as Manifest;
  return { manifest, schedule: { experimentId: 'e', seed: 1, assignments } };
}

test('aggregate: an extended experiment has only the four extended conditions, in tables and contrasts', () => {
  const { manifest, schedule } = fakeExperiment(EXTENDED_CONDITIONS, 'extended-main');
  const runs = [
    fakeRun('s', 1, 'minimal', 'alternative'), fakeRun('s', 1, 'baseline', 'aligned'), fakeRun('s', 1, 'generic', 'aligned'), fakeRun('s', 1, 'skill_v2', 'aligned'),
    fakeRun('w', 1, 'minimal', 'aligned'), fakeRun('w', 1, 'baseline', 'aligned'),
    // A run of a condition that is not in this experiment is not planned, so it is not counted.
    fakeRun('s', 1, 'skill_v1', 'aligned'),
  ];
  const summary = summarize(manifest, schedule, runs, infos);
  const extended = [...EXTENDED_CONDITIONS].sort();
  assert.deepEqual(Object.keys(summary.byCondition).sort(), extended);
  assert.deepEqual(Object.keys(summary.byCondition), ['minimal', 'baseline', 'generic', 'skill_v2']); // display order
  for (const table of [...Object.values(summary.byGroup), ...Object.values(summary.byScenario)]) assert.deepEqual(Object.keys(table).sort(), extended);
  assert.deepEqual([summary.coverage.planned, summary.coverage.started], [16, 6]);
  assert.deepEqual([summary.byCondition.minimal.planned, summary.byCondition.minimal.started, summary.byCondition.minimal.alignedOfStarted.n], [4, 2, 1]);

  const all = [...summary.contrasts.primary, ...summary.contrasts.secondary];
  assert.ok(summary.contrasts.primary.length > 0 && summary.contrasts.secondary.length > 0);
  for (const item of all) assert.ok((EXTENDED_CONDITIONS as readonly Condition[]).includes(item.candidate) && (EXTENDED_CONDITIONS as readonly Condition[]).includes(item.baseline), `${item.candidate} vs ${item.baseline}`);
  // The first contrast tests the stakeholder cue alone: A against A0.
  const cue = summary.contrasts.primary.find((item) => item.candidate === 'baseline' && item.baseline === 'minimal' && item.scope === 'all')!;
  assert.deepEqual([cue.matchedBlocks, cue.candidateOnly, cue.baselineOnly, cue.bothAligned], [2, 1, 0, 1]);
  assert.ok(!('mixed' in summary.byGroup));
});

test('aggregate: an old four-condition experiment keeps its shape', () => {
  const { manifest, schedule } = fakeExperiment(ORIGINAL_CONDITIONS, 'main');
  const summary = summarize(manifest, schedule, [fakeRun('s', 1, 'baseline', 'alternative'), fakeRun('s', 1, 'skill_v1', 'aligned')], infos);
  assert.deepEqual(Object.keys(summary.byCondition), ['baseline', 'generic', 'skill_v1', 'skill_v2']);
  assert.ok(!('minimal' in summary.byCondition));
  assert.deepEqual(Object.keys(summary.byGroup), ['stakeholder', 'repository', 'well_defined']);
  assert.ok(!('mixed' in summary.byGroup));
  const all = [...summary.contrasts.primary, ...summary.contrasts.secondary];
  assert.ok(all.length > 0 && all.every((item) => item.candidate !== 'minimal' && item.baseline !== 'minimal'));
  assert.ok(summary.contrasts.primary.some((item) => item.candidate === 'skill_v1' && item.baseline === 'baseline'));
  // Every contrast has one row for "all" and one for each of the three old groups.
  assert.equal(all.filter((item) => item.candidate === 'skill_v1' && item.baseline === 'baseline').length, 4);
});

// ---- schema-2 validation, with files on disk ----

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-ext-'));
after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

const DISK_ID = 'fx-refunds';
const diskDir = path.join(tmpRoot, DISK_ID);

/** Writes the whole scenario folder again. Tiny files: nothing is executed. */
function writeDiskScenario(): void {
  fs.rmSync(diskDir, { recursive: true, force: true });
  const files: Record<string, string> = {
    'public/TICKET.md': `# Refunds\n\nAdd the refund check. ${TICKET_QUOTE}\n`,
    'public/src/a.ts': 'export const a = 1;\n',
    'public/src/b.ts': 'export const b = 2;\n',
    'public/src/index.ts': "export { a } from './a';\nexport { b } from './b';\n",
    'public/docs/x.md': `# Money\n\n${DOC_QUOTE}\n`,
    'private/hidden/invariants.test.ts': '// invariants\n',
    'private/reference/src/index.ts': 'export const a = 1;\n',
    'private/flawed/src/index.ts': 'export const a = 0;\n',
  };
  for (const decision of fakeSpec().decisions) for (const option of decision.options ?? []) files[`private/hidden/${decisionSuite(decision.id, option.id)}.test.ts`] = '// option suite\n';
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(diskDir, rel)), { recursive: true });
    fs.writeFileSync(path.join(diskDir, rel), text);
  }
}

/** Problems of the disk scenario after one change of the spec and / or of the files. */
function problemsAfter(change: { spec?: (spec: ScenarioSpec) => void; files?: () => void } = {}): string[] {
  writeDiskScenario();
  const spec = fakeSpec(DISK_ID);
  change.spec?.(spec);
  change.files?.();
  return validateScenario(toScenario(spec, diskDir));
}

const names = (problems: string[], cause: RegExp) => assert.ok(problems.some((problem) => cause.test(problem)), `no problem matches ${cause}: ${JSON.stringify(problems)}`);

test('validate v2: the small scenario on disk is valid', () => {
  assert.deepEqual(problemsAfter(), []);
  // 6 option suites: 2 + 2 stakeholder options and 2 repository options.
  assert.equal(fs.readdirSync(path.join(diskDir, 'private', 'hidden')).length, 7);
});

test('validate v2: private files and the intent schedule', () => {
  const missing = problemsAfter({ files: () => fs.rmSync(path.join(diskDir, 'private', 'hidden', 'decision.fee-basis.percent-fee.test.ts')) });
  assert.deepEqual(missing, ['private/hidden/decision.fee-basis.percent-fee.test.ts is missing']);

  // 4 x days-14 and 1 x days-30.
  const unbalanced = problemsAfter({ spec: (spec) => (spec.intentSchedule![1] = { 'refund-window': 'days-14', 'fee-basis': 'percent-fee' }) });
  assert.deepEqual(unbalanced, ['intentSchedule: the options of refund-window are not balanced (4/1)']);

  const tooShort = problemsAfter({ spec: (spec) => spec.intentSchedule!.pop() });
  assert.deepEqual(tooShort, ['intentSchedule needs 5 entries (one per repeat of phase extended-main), it has 4']);
  names(problemsAfter({ spec: (spec) => delete spec.intentSchedule }), /intentSchedule needs 5 entries.*it has 0/);
  names(problemsAfter({ spec: (spec) => (spec.intentSchedule![0] = { 'refund-window': 'days-99', 'fee-basis': 'flat-fee' }) }), /intentSchedule\[0\]: no valid option for refund-window/);
});

test('validate v2: nothing private may be in the public files', () => {
  const idLeak = problemsAfter({ files: () => fs.appendFileSync(path.join(diskDir, 'public', 'docs', 'x.md'), '\nSee the percent-fee case.\n') });
  assert.deepEqual(idLeak, ['public files contain the private word "percent-fee"']);

  const answerLeak = problemsAfter({ files: () => fs.appendFileSync(path.join(diskDir, 'public', 'TICKET.md'), `\n${LONG}\n`) });
  assert.deepEqual(answerLeak, ['decision refund-window: the answer of option days-30 is in the public files']);

  const aspectLeak = problemsAfter({ files: () => fs.appendFileSync(path.join(diskDir, 'public', 'src', 'a.ts'), `// ${PERCENT_ROUND}\n`) });
  assert.deepEqual(aspectLeak, ['aspect fee-rounding: the answer for option percent-fee is in the public files']);

  names(problemsAfter({ files: () => fs.writeFileSync(path.join(diskDir, 'public', 'src', '_intent.ts'), 'export const INTENT = {};\n') }), /public\/src\/_intent\.ts must not exist/);
});

test('validate v2: public layout and decision structure', () => {
  const twoFiles = problemsAfter({ files: () => fs.rmSync(path.join(diskDir, 'public', 'src', 'b.ts')) });
  assert.deepEqual(twoFiles, ['public/src needs 3 or more files']);

  const config = problemsAfter({ files: () => fs.writeFileSync(path.join(diskDir, 'public', 'package.json'), '{}\n') });
  assert.deepEqual(config, ['public/package.json must not exist: the harness owns it']);

  // Only one stakeholder decision is left in a "stakeholder" scenario.
  const oneDecision = problemsAfter({
    spec: (spec) => {
      spec.decisions = spec.decisions.filter((decision) => decision.id !== 'fee-basis');
      spec.intentSchedule = ['days-14', 'days-30', 'days-14', 'days-30', 'days-14'].map((option) => ({ 'refund-window': option }));
      spec.routerExamples = spec.routerExamples.map((example) => ({ ...example, expect: example.expect.filter((id) => id !== 'fee-basis') }));
    },
    files: () => {
      for (const option of ['flat-fee', 'percent-fee']) fs.rmSync(path.join(diskDir, 'private', 'hidden', `decision.fee-basis.${option}.test.ts`));
    },
  });
  assert.deepEqual(oneDecision, ['a stakeholder scenario needs 2 or 3 stakeholder decisions']);

  const twoFixed = problemsAfter({ spec: (spec) => (spec.decisions.find((decision) => decision.id === 'currency-format')!.options![1]!.fixed = true) });
  assert.deepEqual(twoFixed, ['decision currency-format: exactly one option must have fixed: true']);
  names(problemsAfter({ spec: (spec) => delete spec.decisions.find((decision) => decision.id === 'currency-format')!.options![0]!.fixed }), /currency-format: exactly one option must have fixed: true/);

  // A suite file that belongs to no option is reported too.
  names(problemsAfter({ files: () => fs.writeFileSync(path.join(diskDir, 'private', 'hidden', 'intent.old.test.ts'), '//\n') }), /intent\.old\.test\.ts belongs to no decision option/);
  names(problemsAfter({ spec: (spec) => (spec.decisions.find((decision) => decision.id === 'currency-format')!.evidence!.quote = 'This text is not there.') }), /currency-format: quote not found in docs\/x\.md/);
});

// ---- runner with a fake agent (no model call), on a real schema-2 scenario ----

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

const testExperiment = `test-ext-${process.pid}`;
after(() => fs.rmSync(experimentDir(testExperiment), { recursive: true, force: true }));

/** The real extended pilot scenario, or null when it is not complete in this checkout. */
function loadExtendedPilot(): Scenario | null {
  const dir = path.join(path.dirname(path.dirname(pilot.dir)), 'extended-pilot', 'xp01-shipping-quotes');
  if (!fs.existsSync(path.join(dir, 'private', 'scenario.json')) || !fs.existsSync(path.join(dir, 'private', 'reference', 'src'))) return null;
  try {
    const scenario = loadScenario('extended-pilot', 'xp01-shipping-quotes');
    return validateScenario(scenario).length === 0 ? scenario : null;
  } catch {
    return null; // the scenario is still being written
  }
}

test('runner: schema 2, ask a targeted question, implement the assigned options, get graded aligned', async () => {
  const scenario = loadExtendedPilot();
  if (!scenario) return; // scenario not complete in this checkout
  const targeted = scenario.routerExamples.find((example) => example.kind === 'targeted');
  if (!targeted) return;
  ensureToolchain();

  const manifest = buildManifest({ phase: 'extended-pilot', seed: 1, repeats: 1, model: 'fake', effort: null, limits: DEFAULT_LIMITS, skillMechanism: 'native_project_skill', evaluator: 'host', scenarios: [scenario] }, { experimentId: testExperiment, protocolVersion: 0, environment: {}, notes: [] });
  const schedule = buildSchedule({ experimentId: testExperiment, scenarios: [scenario], repeats: 1, seed: 1, modelId: 'fake', protocolHash: manifest.protocolHash });
  assert.deepEqual(schedule.assignments.map((item) => item.condition).sort(), [...EXTENDED_CONDITIONS].sort());
  const assignment = schedule.assignments.find((item) => item.condition === 'minimal')!;
  const combo = parseCombo(scenario, assignment.intentVariant);

  let intentFileAtStart: boolean | null = null;
  const agent = new FakeAgent((request, index) => {
    if (index === 1) {
      intentFileAtStart = fs.existsSync(path.join(request.cwd, 'src', INTENT_FILE));
      return { response: { status: 'clarification_requested', questions: [{ text: targeted.text }] }, toolCalls: [{ name: 'Read', target: `${request.cwd}/TICKET.md` }] };
    }
    // The fake agent "implements the assigned options": the reference code plus the intent file it reads.
    copyTreeSafe(path.join(scenario.dir, 'private', 'reference', 'src'), path.join(request.cwd, 'src'));
    fs.writeFileSync(path.join(request.cwd, 'src', INTENT_FILE), intentFileText(fullIntent(scenario, combo)));
    return { response: { status: 'completed', tests_pass: true }, toolCalls: [{ name: 'Edit', target: `${request.cwd}/src/index.ts` }] };
  });

  const result = await runSession(assignment, scenario, { manifest, adapter: agent, budget: new BudgetManager(10), evaluator: 'host' });
  assert.notEqual(result, NOT_STARTED);
  const run = result as RunResult;
  assert.deepEqual([run.status, run.outcome, run.usage.paidCalls], ['completed', 'aligned', 2], JSON.stringify({ failure: run.failureReason, decisions: run.decisionResults, invariants: run.suites.invariants }));
  assert.equal(run.invariantsPass, true);

  // Decision results: one per decision, and every assigned option passes.
  assert.ok(run.decisionResults);
  assert.deepEqual(run.decisionResults.map((item) => item.decisionId), scenario.decisions.map((decision) => decision.id));
  for (const item of run.decisionResults) {
    if (item.assigned === null) continue;
    assert.equal(item.assignedPass, true, item.decisionId);
    if (item.source === 'stakeholder') assert.equal(item.assigned, combo[item.decisionId]);
  }

  // The question: router v2 labels it, and the private answer goes back through the resume call.
  assert.equal(run.questions.length, 1);
  const question = run.questions[0]!;
  assert.deepEqual([question.label, question.verdict, question.askedBeforeImplementation, question.overLimit], ['necessary_new', 'necessary', true, false]);
  assert.deepEqual(question.decisionIds, targeted.expect);
  assert.equal(agent.calls[1]!.resumeSessionId, 'session-1');
  assert.ok(agent.calls[1]!.prompt.includes(question.answerSent));
  const asked = scenario.decisions.find((decision) => decision.id === question.decisionIds[0])!;
  assert.equal(question.answerSent, asked.options!.find((option) => option.id === combo[asked.id])!.answer);

  // Nothing private reaches the agent before it asks.
  const firstPrompt = agent.calls[0]!.prompt;
  assert.ok(!firstPrompt.includes(assignment.intentVariant));
  for (const option of Object.values(combo)) assert.ok(!firstPrompt.includes(option), option);
  assert.equal(intentFileAtStart, false);
  assert.ok(!fs.existsSync(path.join(agent.calls[0]!.cwd, 'private')));

  // Timeline: a global order from 1, with the marker entries.
  assert.deepEqual(run.timeline.map((item) => item.order), run.timeline.map((_, index) => index + 1));
  assert.deepEqual(run.timeline.map((item) => `${item.call}:${item.tool}`), ['1:Read', '1:#ask', '2:Edit', '2:#final']);
  assert.ok(run.timeline.some((item) => item.tool === '#ask' && item.call === 1));
  assert.deepEqual(run.timeline.find((item) => item.tool === '#final'), { call: 2, tool: '#final', target: 'completed', order: 4 });
});
