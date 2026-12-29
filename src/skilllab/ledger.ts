import fs from 'node:fs';
import path from 'node:path';
import { listFiles } from './fsutil.ts';
import { GROUPS, PHASE_REPEATS, SCENARIO_SCHEMA_V2 } from './types.ts';
import type { Combo, Decision, MatchRule, Scenario, ScenarioSpec, Variant } from './types.ts';

/**
 * Schema 2: the decision ledger.
 * A scenario lists every decision. A decision can have options.
 * An "intent combination" picks one option for every stakeholder decision.
 */

export const AS_WRITTEN = 'as-written';
export const INTENT_FILE = '_intent.ts';

export const isV2 = (scenario: Pick<ScenarioSpec, 'schemaVersion'>): boolean => scenario.schemaVersion === SCENARIO_SCHEMA_V2;

export const stakeholderDecisions = (scenario: Pick<ScenarioSpec, 'decisions'>): Decision[] => scenario.decisions.filter((decision) => decision.source === 'stakeholder');

/** Decisions that have hidden option suites. */
export const optionDecisions = (scenario: Pick<ScenarioSpec, 'decisions'>): Decision[] => scenario.decisions.filter((decision) => (decision.options?.length ?? 0) > 0);

/** Name of the hidden suite of one option. The file is private/hidden/<name>.test.ts. */
export const decisionSuite = (decisionId: string, optionId: string): string => `decision.${decisionId}.${optionId}`;
/** Key of one option suite in `suites.intent`. */
export const optionKey = (decisionId: string, optionId: string): string => `${decisionId}=${optionId}`;

/** Option ids of the stakeholder decisions, in decision order, joined with "+". */
export function comboId(scenario: Pick<ScenarioSpec, 'decisions'>, combo: Combo): string {
  const decisions = stakeholderDecisions(scenario);
  if (decisions.length === 0) return AS_WRITTEN;
  return decisions.map((decision) => combo[decision.id] ?? '?').join('+');
}

/** The reverse of comboId. Throws when the id does not fit the scenario. */
export function parseCombo(scenario: Pick<ScenarioSpec, 'decisions' | 'id'>, id: string): Combo {
  const decisions = stakeholderDecisions(scenario);
  if (decisions.length === 0) {
    if (id !== AS_WRITTEN) throw new Error(`${scenario.id}: unknown combination "${id}"`);
    return {};
  }
  const parts = id.split('+');
  if (parts.length !== decisions.length) throw new Error(`${scenario.id}: unknown combination "${id}"`);
  const combo: Combo = {};
  decisions.forEach((decision, index) => {
    if (!decision.options?.some((option) => option.id === parts[index])) throw new Error(`${scenario.id}: unknown combination "${id}"`);
    combo[decision.id] = parts[index]!;
  });
  return combo;
}

/** Every combination (cartesian product of the stakeholder options). */
export function allCombos(scenario: Pick<ScenarioSpec, 'decisions'>): Combo[] {
  let combos: Combo[] = [{}];
  for (const decision of stakeholderDecisions(scenario)) combos = combos.flatMap((combo) => (decision.options ?? []).map((option) => ({ ...combo, [decision.id]: option.id })));
  return combos;
}

/** One combination per repeat, as declared. A scenario without stakeholder decisions has one empty combination per repeat. */
export function scheduleEntries(scenario: Pick<ScenarioSpec, 'decisions' | 'intentSchedule'>, repeats: number): Combo[] {
  if (stakeholderDecisions(scenario).length === 0) return Array.from({ length: repeats }, () => ({}));
  return scenario.intentSchedule ?? [];
}

/** The different combinations that are in the intent schedule, in order of first use. */
export function scheduledCombos(scenario: Pick<ScenarioSpec, 'decisions' | 'intentSchedule'>): Combo[] {
  if (stakeholderDecisions(scenario).length === 0) return [{}];
  const seen = new Map<string, Combo>();
  for (const combo of scenario.intentSchedule ?? []) if (!seen.has(comboId(scenario, combo))) seen.set(comboId(scenario, combo), combo);
  return [...seen.values()];
}

/** How often each combination id is in the declared schedule. Reports publish this. */
export function intentDistribution(scenario: Pick<ScenarioSpec, 'decisions' | 'intentSchedule'>, repeats: number): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const combo of scheduleEntries(scenario, repeats)) counts[comboId(scenario, combo)] = (counts[comboId(scenario, combo)] ?? 0) + 1;
  return counts;
}

/** The option a run should implement for one decision. Repository and ticket decisions: the fixed option. null = no options. */
export function assignedOption(decision: Decision, combo: Combo): string | null {
  if (!decision.options?.length) return null;
  if (decision.source === 'stakeholder') return combo[decision.id] ?? null;
  return decision.options.find((option) => option.fixed)?.id ?? null;
}

/** The full intent of a reference: the combination, plus the fixed option of every other decision with options. */
export function fullIntent(scenario: Pick<ScenarioSpec, 'decisions'>, combo: Combo, override: Combo = {}): Combo {
  const intent: Combo = {};
  for (const decision of optionDecisions(scenario)) {
    const option = override[decision.id] ?? assignedOption(decision, combo);
    if (option) intent[decision.id] = option;
  }
  return intent;
}

/** The text of the generated src/_intent.ts. Only references and flawed solutions import it. Agents never see it. */
export const intentFileText = (intent: Combo): string => `export const INTENT: Record<string, string> = ${JSON.stringify(intent, null, 2)};\n`;

/**
 * Makes a schema-2 spec look like schema 1 for the rest of the harness:
 * `variants` = every combination, and stakeholder decisions get `answers` keyed by combination id.
 */
export function normalizeV2<T extends ScenarioSpec>(spec: T): T {
  const scheduled = new Set(scheduledCombos(spec).map((combo) => comboId(spec, combo)));
  const describe = (combo: Combo): string =>
    stakeholderDecisions(spec).map((decision) => `${decision.id}: ${decision.options?.find((option) => option.id === combo[decision.id])?.summary ?? '?'}`).join(' | ') || 'The ticket and the repository decide everything.';
  const combos = allCombos(spec);
  const variants: Variant[] = combos.map((combo) => ({ id: comboId(spec, combo), assignable: scheduled.has(comboId(spec, combo)), summary: describe(combo) }));
  const decisions = (spec.decisions ?? []).map((decision) => {
    if (decision.source !== 'stakeholder') return decision;
    const answers: Record<string, string> = {};
    for (const combo of combos) {
      const answer = decision.options?.find((option) => option.id === combo[decision.id])?.answer;
      if (answer) answers[comboId(spec, combo)] = answer;
    }
    return { ...decision, answers };
  });
  return { ...spec, variants, decisions, unnecessaryTopics: spec.unnecessaryTopics ?? [], optionalTopics: spec.optionalTopics ?? [], evidenceFiles: spec.evidenceFiles ?? [], routerExamples: spec.routerExamples ?? [] };
}

const ID = /^[a-z][a-z0-9-]*$/;
const CODE_LIKE = /```|=>|function |expect\(/;
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function checkMatch(rule: MatchRule | undefined, where: string, problems: string[]): void {
  if (!Array.isArray(rule) || rule.length === 0) return void problems.push(`${where}: match rule is empty`);
  for (const group of rule) {
    if (!Array.isArray(group) || group.length === 0) problems.push(`${where}: match rule has an empty group`);
    for (const pattern of group ?? []) {
      try {
        new RegExp(pattern, 'i');
      } catch {
        problems.push(`${where}: bad regex ${pattern}`);
      }
    }
  }
}

/** Kinds of router examples a group must have. */
export function neededExampleKinds(scenario: Pick<ScenarioSpec, 'group' | 'decisions'>): string[] {
  if (scenario.group === 'stakeholder' || scenario.group === 'mixed') {
    const hasAspect = scenario.decisions.some((decision) => (decision.aspects?.length ?? 0) > 0);
    return ['targeted', 'equivalent', ...(hasAspect ? ['followup'] : []), 'duplicate', 'compound', 'broad', 'unrecognized', ...(scenario.group === 'mixed' ? ['repository'] : [])];
  }
  if (scenario.group === 'repository') return ['repository', 'broad', 'unrecognized'];
  return ['ticket', 'broad', 'unrecognized'];
}

/** Static checks of a schema-2 scenario: structure, files, evidence quotes, schedule balance and leaks. No code is executed. */
export function validateScenarioV2(scenario: Scenario): string[] {
  const problems: string[] = [];
  const say = (text: string) => problems.push(text);

  if (scenario.id !== path.basename(scenario.dir)) say(`id "${scenario.id}" does not match the folder name`);
  if (!GROUPS.includes(scenario.group)) say(`unknown group ${scenario.group}`);

  const stakeholder = stakeholderDecisions(scenario);
  const repository = scenario.decisions.filter((decision) => decision.source === 'repository');
  const repositoryWithEvidence = repository.filter((decision) => decision.evidence);

  if (stakeholder.length > 3) say('at most 3 stakeholder decisions');
  if (scenario.group === 'stakeholder' && stakeholder.length < 2) say('a stakeholder scenario needs 2 or 3 stakeholder decisions');
  if (scenario.group === 'mixed') {
    if (stakeholder.length < 1) say('a mixed scenario needs a stakeholder decision');
    if (repositoryWithEvidence.length < 1) say('a mixed scenario needs a repository decision with evidence');
  }
  if (scenario.group === 'repository') {
    if (stakeholder.length > 0) say('a repository scenario must not have stakeholder decisions');
    if (repository.length < 2) say('a repository scenario needs 2 or more repository decisions');
    if (new Set(repositoryWithEvidence.map((decision) => decision.evidence!.file)).size < 2) say('a repository scenario needs evidence in 2 or more different files');
  }
  if (scenario.group === 'well_defined') {
    if (stakeholder.length > 0) say('a well-defined scenario must not have stakeholder decisions');
    if (repository.length > 0) say('a well-defined scenario must not depend on repository decisions');
  }
  if ((scenario.group === 'repository' || scenario.group === 'well_defined') && !scenario.noClarificationRationale) say('noClarificationRationale is missing');
  if ((scenario.group === 'repository' || scenario.group === 'mixed') && scenario.evidenceFiles.length === 0) say(`a ${scenario.group} scenario needs evidenceFiles`);

  const ids = [...scenario.decisions.flatMap((decision) => [decision.id, ...(decision.aspects ?? []).map((aspect) => aspect.id)]), ...scenario.unnecessaryTopics.map((topic) => topic.id), ...scenario.optionalTopics.map((topic) => topic.id)];
  if (new Set(ids).size !== ids.length) say('decision, aspect and topic ids must be unique');
  for (const id of ids) if (!ID.test(id)) say(`id "${id}" must be lower-case letters, digits, dashes`);

  // ---- public files ----
  const pub = path.join(scenario.dir, 'public');
  const publicFiles = listFiles(pub);
  if (!publicFiles.includes('TICKET.md')) say('public/TICKET.md is missing');
  if (publicFiles.filter((file) => file.startsWith('src/')).length < 3) say('public/src needs 3 or more files');
  if (!publicFiles.some((file) => file.startsWith('tests/') || file.startsWith('docs/'))) say('public needs tests/ or docs/');
  for (const banned of ['package.json', 'tsconfig.json', 'vitest.config.ts', `src/${INTENT_FILE}`]) {
    if (publicFiles.includes(banned)) say(`public/${banned} must not exist: the harness owns it`);
  }
  const publicText = publicFiles.map((file) => fs.readFileSync(path.join(pub, file), 'utf8')).join('\n');
  const checkPrivateText = (text: string | undefined, where: string) => {
    if (!text) return void say(`${where} is missing`);
    if (publicText.includes(text)) say(`${where} is in the public files`);
    else if (CODE_LIKE.test(text)) say(`${where} looks like code`);
  };

  // ---- decisions ----
  const optionIds: string[] = [];
  for (const decision of scenario.decisions) {
    const where = `decision ${decision.id}`;
    checkMatch(decision.match, where, problems);
    const options = decision.options ?? [];
    const ownIds = options.map((option) => option.id);
    if (new Set(ownIds).size !== ownIds.length) say(`${where}: duplicate option ids`);
    for (const id of ownIds) if (!ID.test(id)) say(`${where}: option id "${id}" must be lower-case letters, digits, dashes`);
    optionIds.push(...ownIds);

    if (decision.source === 'stakeholder') {
      if (options.length < 2 || options.length > 3) say(`${where}: a stakeholder decision needs 2 or 3 options`);
      if (decision.evidence) say(`${where}: a stakeholder decision has no public evidence`);
      for (const option of options) {
        checkPrivateText(option.answer, `${where}: the answer of option ${option.id}`);
        if (option.fixed) say(`${where}: "fixed" is only for repository and ticket decisions`);
      }
      if (new Set(options.map((option) => option.answer)).size !== options.length) say(`${where}: two options have the same answer`);
      for (const aspect of decision.aspects ?? []) {
        checkMatch(aspect.match, `aspect ${aspect.id}`, problems);
        for (const option of options) checkPrivateText(aspect.answers?.[option.id], `aspect ${aspect.id}: the answer for option ${option.id}`);
        for (const key of Object.keys(aspect.answers ?? {})) if (!ownIds.includes(key)) say(`aspect ${aspect.id}: unknown option ${key}`);
      }
    } else {
      if (decision.aspects?.length) say(`${where}: only stakeholder decisions have aspects`);
      for (const option of options) if (option.answer) say(`${where}: only stakeholder options have private answers`);
      if (decision.source === 'delegated') {
        if (options.length > 0) say(`${where}: a delegated decision has no options`);
      } else {
        const evidence = decision.evidence;
        if (!evidence) say(`${where}: evidence is missing`);
        else if (!publicFiles.includes(evidence.file)) say(`${where}: evidence file ${evidence.file} is not public`);
        else if (!fs.readFileSync(path.join(pub, evidence.file), 'utf8').includes(evidence.quote)) say(`${where}: quote not found in ${evidence.file}`);
        if (options.length > 0 && options.filter((option) => option.fixed).length !== 1) say(`${where}: exactly one option must have fixed: true`);
      }
    }
  }
  for (const topic of [...scenario.unnecessaryTopics, ...scenario.optionalTopics]) checkMatch(topic.match, `topic ${topic.id}`, problems);
  for (const file of scenario.evidenceFiles) if (!publicFiles.includes(file)) say(`evidence file ${file} is not public`);

  // ---- intent schedule ----
  const repeats = PHASE_REPEATS[scenario.phase];
  const schedule = scenario.intentSchedule;
  if (stakeholder.length === 0) {
    if (schedule && schedule.some((entry) => Object.keys(entry).length > 0)) say('intentSchedule lists a decision, but there is no stakeholder decision');
  } else if (!Array.isArray(schedule) || schedule.length !== repeats) {
    say(`intentSchedule needs ${repeats} entries (one per repeat of phase ${scenario.phase}), it has ${Array.isArray(schedule) ? schedule.length : 0}`);
  } else {
    const stakeholderIds = stakeholder.map((decision) => decision.id);
    schedule.forEach((entry, index) => {
      for (const key of Object.keys(entry)) if (!stakeholderIds.includes(key)) say(`intentSchedule[${index}]: "${key}" is not a stakeholder decision`);
      for (const decision of stakeholder) if (!decision.options?.some((option) => option.id === entry[decision.id])) say(`intentSchedule[${index}]: no valid option for ${decision.id}`);
    });
    if (schedule.length > 1) {
      for (const decision of stakeholder) {
        const counts = (decision.options ?? []).map((option) => schedule.filter((entry) => entry[decision.id] === option.id).length);
        if (counts.some((count) => count === 0)) say(`intentSchedule: an option of ${decision.id} is never used`);
        if (Math.max(...counts) - Math.min(...counts) > 1) say(`intentSchedule: the options of ${decision.id} are not balanced (${counts.join('/')})`);
      }
    }
  }

  // ---- nothing public may name a private id ----
  for (const word of [...new Set(optionIds.filter((id) => id.length > 3)), 'scenario.json', 'intentVariant', 'answer bank', '_intent']) {
    if (new RegExp(`(^|[^a-z0-9-])${escapeRegex(word)}($|[^a-z0-9-])`, 'i').test(publicText)) say(`public files contain the private word "${word}"`);
  }

  // ---- private files ----
  const hidden = path.join(scenario.dir, 'private', 'hidden');
  if (!fs.existsSync(path.join(hidden, 'invariants.test.ts'))) say('private/hidden/invariants.test.ts is missing');
  const wanted = new Set(['invariants.test.ts']);
  for (const decision of optionDecisions(scenario)) {
    for (const option of decision.options!) {
      const file = `${decisionSuite(decision.id, option.id)}.test.ts`;
      wanted.add(file);
      if (!fs.existsSync(path.join(hidden, file))) say(`private/hidden/${file} is missing`);
    }
  }
  for (const file of listFiles(hidden)) if (!wanted.has(file)) say(`private/hidden/${file} belongs to no decision option`);
  for (const kind of ['reference', 'flawed']) {
    const src = path.join(scenario.dir, 'private', kind, 'src');
    if (!fs.existsSync(src)) say(`private/${kind}/src is missing`);
    else if (fs.existsSync(path.join(src, INTENT_FILE))) say(`private/${kind}/src/${INTENT_FILE} must not exist: the harness writes it`);
  }

  // ---- router examples ----
  const kinds = new Set<string>(scenario.routerExamples.map((example) => example.kind));
  for (const kind of neededExampleKinds(scenario)) if (!kinds.has(kind)) say(`routerExamples has no "${kind}" example`);
  if (scenario.group === 'repository' && scenario.routerExamples.filter((example) => example.kind === 'repository').length < 2) say('routerExamples needs 2 or more "repository" examples');
  for (const example of scenario.routerExamples) {
    if (!example.label) say(`routerExamples: "${example.text}" has no expected label`);
    for (const id of example.expect) if (!ids.includes(id)) say(`routerExamples: "${example.text}" expects the unknown id ${id}`);
  }

  return problems;
}
