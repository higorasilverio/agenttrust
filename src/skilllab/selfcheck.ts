import fs from 'node:fs';
import path from 'node:path';
import { suiteGreen } from './evaluate.ts';
import type { EvaluatorMode } from './evaluate.ts';
import { copyTreeSafe, freshDir, listFiles } from './fsutil.ts';
import { SL_EVAL } from './paths.ts';
import { assignableVariants, flawedDir, publicDir, referenceDir, validateScenario } from './scenario.ts';
import { classify, gradeCandidate } from './scorer.ts';
import { REPLIES, routeQuestion } from './stakeholder.ts';
import type { Phase, Scenario } from './types.ts';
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
  fs.rmSync(workspacePath(runId), { recursive: true, force: true });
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
};

export function checkGroupCounts(phase: Phase, scenarios: Scenario[]): string[] {
  const counts: Record<string, number> = { stakeholder: 0, repository: 0, well_defined: 0 };
  for (const scenario of scenarios) counts[scenario.group] = (counts[scenario.group] ?? 0) + 1;
  return Object.entries(EXPECTED_GROUPS[phase])
    .filter(([group, want]) => counts[group] !== want)
    .map(([group, want]) => `${phase}: ${counts[group]} ${group} scenarios, expected ${want}`);
}
