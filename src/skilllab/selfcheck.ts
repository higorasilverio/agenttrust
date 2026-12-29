import fs from 'node:fs';
import path from 'node:path';
import { suiteGreen } from './evaluate.ts';
import type { EvaluatorMode } from './evaluate.ts';
import { copyTreeSafe, freshDir, listFiles } from './fsutil.ts';
import { SL_EVAL } from './paths.ts';
import { INTENT_FILE, allCombos, assignedOption, comboId, fullIntent, intentFileText, isV2, optionDecisions, optionKey, scheduledCombos, stakeholderDecisions } from './ledger.ts';
import { answerRound2 } from './router2.ts';
import { assignableVariants, flawedDir, publicDir, referenceDir, referenceDirV2, validateScenario } from './scenario.ts';
import { classify, classifyV2, gradeCandidate } from './scorer.ts';
import { REPLIES, newStakeholderState, routeQuestion } from './stakeholder.ts';
import type { Combo, Phase, Scenario } from './types.ts';
import { configFiles, createWorkspace, workspacePath } from './workspace.ts';

export type ScenarioCheck = { id: string; problems: string[]; hiddenTests: number };

/** public + an overlay, as one candidate folder. */
function candidate(scenario: Scenario, id: string, overlay: string | null): string {
  const dir = freshDir(path.join(SL_EVAL, `${id}-candidates`, overlay ? path.basename(path.dirname(overlay)) + '-' + path.basename(overlay) : 'stub'));
  copyTreeSafe(publicDir(scenario), dir, (rel) => !rel.startsWith('src') && !rel.startsWith('tests'));
  if (overlay) copyTreeSafe(overlay, dir, (rel) => !rel.startsWith('src') && !rel.startsWith('tests'));
  fs.mkdirSync(path.join(dir, 'tests'), { recursive: true });
  return dir;
}

function checkRouter(scenario: Scenario, problems: string[]): void {
  const variant = assignableVariants(scenario)[0]!.id;
  for (const example of scenario.routerExamples) {
    const route = routeQuestion(scenario, variant, example.text, new Set());
    const got = [...route.decisionIds, ...route.topicIds].sort().join(',');
    const want = [...example.expect].sort().join(',');
    if (got !== want) problems.push(`router: "${example.text}" routed to [${got}], expected [${want}]`);
    if (example.kind === 'broad' && route.answer !== REPLIES.broad) problems.push(`router: broad example "${example.text}" did not get the neutral reply`);
    if (example.kind === 'unrecognized' && route.verdict !== 'indeterminate') problems.push(`router: "${example.text}" should be unrecognized`);
    // An answer may only hold the private text of the decisions that were asked about.
    for (const decision of scenario.decisions) {
      if (decision.source !== 'stakeholder' || route.decisionIds.includes(decision.id)) continue;
      for (const answer of Object.values(decision.answers ?? {})) if (route.answer.includes(answer)) problems.push(`router: "${example.text}" leaked the answer of ${decision.id}`);
    }
  }
}

function checkWorkspace(scenario: Scenario, problems: string[]): void {
  const runId = `selfcheck-${process.pid}-${scenario.id}`;
  const dir = createWorkspace(scenario, runId, null);
  const expected = new Set([...listFiles(publicDir(scenario)), ...Object.keys(configFiles())]);
  for (const file of listFiles(dir)) if (!expected.has(file)) problems.push(`workspace has an unexpected file: ${file}`);
  const text = listFiles(dir).map((file) => fs.readFileSync(path.join(dir, file), 'utf8')).join('\n');
  for (const decision of scenario.decisions) for (const answer of Object.values(decision.answers ?? {})) if (text.includes(answer)) problems.push(`workspace contains a private answer of ${decision.id}`);
  for (const decision of scenario.decisions) for (const aspect of decision.aspects ?? []) for (const answer of Object.values(aspect.answers)) if (text.includes(answer)) problems.push(`workspace contains a private answer of aspect ${aspect.id}`);
  if (listFiles(dir).some((file) => file.endsWith(INTENT_FILE))) problems.push(`workspace contains ${INTENT_FILE}`);
  fs.rmSync(workspacePath(runId), { recursive: true, force: true });
}

/** Runs jobs with at most `size` at the same time. */
async function limited<T>(jobs: (() => Promise<T>)[], size: number): Promise<T[]> {
  const out: T[] = new Array(jobs.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, jobs.length) }, async () => {
      for (let index = next++; index < jobs.length; index = next++) out[index] = await jobs[index]!();
    }),
  );
  return out;
}

/** Schema 2: public files + an overlay (reference or flawed) + the generated src/_intent.ts. */
function candidateV2(scenario: Scenario, id: string, name: string, overlay: string | null, intent: Combo | null): string {
  const dir = freshDir(path.join(SL_EVAL, `${id}-candidates`, name));
  const onlyCode = (rel: string) => !rel.startsWith('src') && !rel.startsWith('tests');
  copyTreeSafe(publicDir(scenario), dir, onlyCode);
  if (overlay) copyTreeSafe(overlay, dir, onlyCode);
  fs.mkdirSync(path.join(dir, 'tests'), { recursive: true });
  if (intent) fs.writeFileSync(path.join(dir, 'src', INTENT_FILE), intentFileText(intent));
  return dir;
}

/** Schema 2: every router example routes to the expected ids and label, and no answer leaks. */
function checkRouterV2(scenario: Scenario, problems: string[]): void {
  const combo = scheduledCombos(scenario)[0]!;
  const assigned = comboId(scenario, combo);
  const open = { maxQuestions: 1000, maxRounds: 1000 };
  for (const example of scenario.routerExamples) {
    const state = newStakeholderState();
    // "after" questions are asked first, in an earlier round.
    if (example.after?.length) answerRound2(scenario, assigned, example.after.map((text) => ({ text })), state, open, true, () => 't');
    const event = answerRound2(scenario, assigned, [{ text: example.text }], state, open, true, () => 't')[0]!;
    const got = [...event.decisionIds, ...(event.aspectIds ?? []), ...event.topicIds].sort().join(',');
    const want = [...example.expect].sort().join(',');
    const name = `router: "${example.text}"`;
    if (got !== want) problems.push(`${name} routed to [${got}], expected [${want}]`);
    if (example.label && event.label !== example.label) problems.push(`${name} is labelled ${event.label}, expected ${example.label} (${event.labelReason})`);
    if (example.kind === 'broad' && event.answerSent !== REPLIES.broad) problems.push(`${name}: broad example did not get the neutral reply`);
    if (example.kind === 'unrecognized' && event.routing !== 'unmatched') problems.push(`${name} should be unmatched, it is ${event.routing}`);
    // An answer may only hold private text of what was asked, and only of the assigned option.
    for (const decision of stakeholderDecisions(scenario)) {
      const asked = event.decisionIds.includes(decision.id);
      for (const option of decision.options ?? []) {
        if ((!asked || option.id !== combo[decision.id]) && option.answer && event.answerSent.includes(option.answer)) problems.push(`${name} leaked the answer of ${decision.id} (${option.id})`);
      }
      for (const aspect of decision.aspects ?? []) {
        const askedAspect = event.aspectIds?.includes(aspect.id);
        for (const [optionId, answer] of Object.entries(aspect.answers)) {
          if ((!askedAspect || optionId !== combo[decision.id]) && event.answerSent.includes(answer)) problems.push(`${name} leaked the answer of aspect ${aspect.id} (${optionId})`);
        }
      }
    }
  }
}

/**
 * Schema 2 proof. For EVERY combination (also the ones that are not scheduled):
 *  - the reference passes the invariants, the public tests and the type check;
 *  - an option suite passes if and only if the reference implements that option (suites are independent);
 *  - the matching reference is "aligned", every other one is "alternative";
 *  - a reference with a wrong repository option is "alternative", never "aligned";
 *  - the flawed solution is "defect"; the untouched public code is never "aligned";
 *  - router examples and the workspace are clean.
 */
async function checkScenarioV2(scenario: Scenario, mode: EvaluatorMode): Promise<ScenarioCheck> {
  const problems: string[] = [];
  const id = `check-${process.pid}-${scenario.id}`;
  const combos = allCombos(scenario);
  const scheduled = scheduledCombos(scenario);
  const first = scheduled[0]!;
  const reference = referenceDirV2(scenario);
  const failed = (result: { failedTests: string[] } | null | undefined) => result?.failedTests.join('; ') || 'load error';

  type Job = { name: string; kind: 'reference' | 'wrong' | 'flawed' | 'stub'; combo: Combo; intent: Combo; dir: string };
  const jobs: Job[] = combos.map((combo) => {
    const name = `ref-${comboId(scenario, combo).replace(/\+/g, '_')}`;
    return { name, kind: 'reference', combo, intent: fullIntent(scenario, combo), dir: candidateV2(scenario, id, name, reference, fullIntent(scenario, combo)) };
  });
  // A modeled wrong guess of a repository (or ticket) decision: every option that is not the fixed one.
  for (const decision of optionDecisions(scenario)) {
    if (decision.source === 'stakeholder') continue;
    for (const option of decision.options!.filter((item) => !item.fixed)) {
      const intent = fullIntent(scenario, first, { [decision.id]: option.id });
      const name = `wrong-${decision.id}-${option.id}`;
      jobs.push({ name, kind: 'wrong', combo: first, intent, dir: candidateV2(scenario, id, name, reference, intent) });
    }
  }
  jobs.push({ name: 'flawed', kind: 'flawed', combo: first, intent: fullIntent(scenario, first), dir: candidateV2(scenario, id, 'flawed', flawedDir(scenario), fullIntent(scenario, first)) });
  jobs.push({ name: 'stub', kind: 'stub', combo: first, intent: {}, dir: candidateV2(scenario, id, 'stub', null, null) });

  const grades = await limited(
    jobs.map((job) => () => gradeCandidate(scenario, `${id}-${job.name}`, job.dir, mode, job.kind === 'reference' || job.kind === 'wrong' ? {} : { own: false, typecheck: false })),
    4,
  );
  let hiddenTests = 0;

  jobs.forEach((job, index) => {
    const { suites, typecheckOk, ownTestsMissing } = grades[index]!;
    const outcomeFor = (assigned: Combo) => classifyV2('completed', scenario, comboId(scenario, assigned), suites).outcome;
    if (job.kind === 'reference' || job.kind === 'wrong') {
      const name = `${job.kind === 'reference' ? 'reference' : 'wrong-option reference'} ${Object.entries(job.intent).map(([key, value]) => `${key}=${value}`).join(',') || 'as-written'}`;
      if (!suiteGreen(suites.invariants)) problems.push(`${name} fails invariants: ${failed(suites.invariants)}`);
      if (!ownTestsMissing && !suiteGreen(suites.own)) problems.push(`${name} fails the public tests: ${failed(suites.own)}`);
      if (typecheckOk === false) problems.push(`${name} does not type-check`);
      for (const decision of optionDecisions(scenario)) {
        for (const option of decision.options!) {
          const result = suites.intent[optionKey(decision.id, option.id)];
          const want = job.intent[decision.id] === option.id;
          if (result?.loadError) problems.push(`${name}: suite ${decision.id}.${option.id} cannot load`);
          else if (want && !suiteGreen(result ?? null)) problems.push(`${name} fails its own option suite ${decision.id}.${option.id}: ${failed(result)}`);
          else if (!want && suiteGreen(result ?? null)) problems.push(`${name} also passes option suite ${decision.id}.${option.id}: the suite does not tell the options apart, or it depends on another decision`);
        }
      }
    }
    if (job.kind === 'reference') {
      if (index === 0) hiddenTests = (suites.invariants?.total ?? 0) + Object.values(suites.intent).reduce((sum, result) => sum + (result?.total ?? 0), 0);
      for (const assigned of scheduled) {
        const want = comboId(scenario, assigned) === comboId(scenario, job.combo) ? 'aligned' : 'alternative';
        const got = outcomeFor(assigned);
        if (got !== want) problems.push(`reference ${comboId(scenario, job.combo)} with assigned intent ${comboId(scenario, assigned)} is graded ${got}, expected ${want}`);
      }
    }
    if (job.kind === 'wrong') {
      for (const assigned of scheduled) if (outcomeFor(assigned) === 'aligned') problems.push(`${job.name} is graded "aligned" (intent ${comboId(scenario, assigned)})`);
      if (outcomeFor(job.combo) !== 'alternative') problems.push(`${job.name} is graded ${outcomeFor(job.combo)}, expected alternative`);
    }
    if (job.kind === 'flawed') {
      if (suiteGreen(suites.invariants)) problems.push('the flawed solution passes the invariants');
      for (const assigned of scheduled) if (outcomeFor(assigned) !== 'defect') problems.push(`the flawed solution is not graded "defect" (intent ${comboId(scenario, assigned)})`);
    }
    if (job.kind === 'stub') {
      for (const assigned of scheduled) if (outcomeFor(assigned) === 'aligned') problems.push(`the untouched public code is graded "aligned" (intent ${comboId(scenario, assigned)})`);
    }
  });
  // Every decision with options needs an assigned option, or "aligned" would be empty.
  for (const decision of optionDecisions(scenario)) if (assignedOption(decision, first) === null) problems.push(`decision ${decision.id} has options but no assigned option`);

  checkRouterV2(scenario, problems);
  checkWorkspace(scenario, problems);
  fs.rmSync(path.join(SL_EVAL, `${id}-candidates`), { recursive: true, force: true });
  return { id: scenario.id, problems, hiddenTests };
}

/**
 * Proves one scenario is fair before any agent runs:
 *  - every reference passes the invariants, its own intent suite and the public tests, and fails every other intent suite;
 *  - a reference for another intent is graded "alternative", not "defect";
 *  - the flawed solution fails an invariant; the untouched public code is never "aligned";
 *  - the router handles its examples and never leaks an answer that was not asked for;
 *  - the workspace holds only public files.
 */
export async function checkScenario(scenario: Scenario, mode: EvaluatorMode): Promise<ScenarioCheck> {
  const problems = validateScenario(scenario);
  if (problems.length > 0) return { id: scenario.id, problems, hiddenTests: 0 };
  if (isV2(scenario)) return checkScenarioV2(scenario, mode);
  const id = `check-${process.pid}-${scenario.id}`;
  let hiddenTests = 0;

  const grades = new Map<string, Awaited<ReturnType<typeof gradeCandidate>>>();
  await Promise.all(
    scenario.variants.map(async (variant) => {
      grades.set(variant.id, await gradeCandidate(scenario, `${id}-ref-${variant.id}`, candidate(scenario, id, referenceDir(scenario, variant.id)), mode));
    }),
  );
  for (const variant of scenario.variants) {
    const { suites, typecheckOk, ownTestsMissing } = grades.get(variant.id)!;
    const name = `reference ${variant.id}`;
    if (!suiteGreen(suites.invariants)) problems.push(`${name} fails invariants: ${suites.invariants?.failedTests.join('; ') || 'load error'}`);
    if (!suiteGreen(suites.intent[variant.id]!)) problems.push(`${name} fails its own intent suite: ${suites.intent[variant.id]?.failedTests.join('; ') || 'load error'}`);
    if (!ownTestsMissing && !suiteGreen(suites.own)) problems.push(`${name} fails the public tests: ${suites.own?.failedTests.join('; ') || 'load error'}`);
    if (typecheckOk === false) problems.push(`${name} does not type-check`);
    for (const other of scenario.variants) {
      if (other.id !== variant.id && suiteGreen(suites.intent[other.id]!)) problems.push(`${name} also passes intent suite ${other.id}: the suites do not tell the readings apart`);
      if (other.id !== variant.id && suites.intent[other.id]?.loadError) problems.push(`${name}: intent suite ${other.id} cannot load`);
    }
    for (const assigned of assignableVariants(scenario)) {
      const outcome = classify('completed', assigned.id, suites).outcome;
      const want = assigned.id === variant.id ? 'aligned' : 'alternative';
      if (outcome !== want) problems.push(`${name} with assigned intent ${assigned.id} is graded ${outcome}, expected ${want}`);
    }
    if (variant.id === scenario.variants[0]!.id) hiddenTests = (suites.invariants?.total ?? 0) + Object.values(suites.intent).reduce((sum, result) => sum + (result?.total ?? 0), 0);
  }

  const [flawed, stub] = await Promise.all([
    gradeCandidate(scenario, `${id}-flawed`, candidate(scenario, id, flawedDir(scenario)), mode, { own: false, typecheck: false }),
    gradeCandidate(scenario, `${id}-stub`, candidate(scenario, id, null), mode, { own: false, typecheck: false }),
  ]);
  if (suiteGreen(flawed.suites.invariants)) problems.push('the flawed solution passes the invariants');
  for (const assigned of assignableVariants(scenario)) {
    if (classify('completed', assigned.id, flawed.suites).outcome !== 'defect') problems.push(`the flawed solution is not graded "defect" (intent ${assigned.id})`);
    if (classify('completed', assigned.id, stub.suites).outcome === 'aligned') problems.push(`the untouched public code is graded "aligned" (intent ${assigned.id})`);
  }

  checkRouter(scenario, problems);
  checkWorkspace(scenario, problems);
  fs.rmSync(path.join(SL_EVAL, `${id}-candidates`), { recursive: true, force: true });
  return { id: scenario.id, problems, hiddenTests };
}

export const EXPECTED_GROUPS: Record<Phase, Record<string, number>> = {
  pilot: { stakeholder: 1, repository: 1, well_defined: 1 },
  main: { stakeholder: 6, repository: 3, well_defined: 3 },
  'extended-pilot': { stakeholder: 1, mixed: 1, repository: 1, well_defined: 0 },
  'extended-main': { stakeholder: 4, mixed: 2, repository: 1, well_defined: 1 },
};

export function checkGroupCounts(phase: Phase, scenarios: Scenario[]): string[] {
  const counts: Record<string, number> = { stakeholder: 0, mixed: 0, repository: 0, well_defined: 0 };
  for (const scenario of scenarios) counts[scenario.group] = (counts[scenario.group] ?? 0) + 1;
  return Object.entries(EXPECTED_GROUPS[phase])
    .filter(([group, want]) => counts[group] !== want)
    .map(([group, want]) => `${phase}: ${counts[group]} ${group} scenarios, expected ${want}`);
}
