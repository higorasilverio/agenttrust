import fs from 'node:fs';
import path from 'node:path';
import { hashDir, listFiles, readJson } from './fsutil.ts';
import { EVALS_DIR } from './paths.ts';
import { isV2, normalizeV2, validateScenarioV2 } from './ledger.ts';
import { GROUPS, SCHEMA_VERSION } from './types.ts';
import type { MatchRule, Phase, Scenario, ScenarioSpec } from './types.ts';

export const publicDir = (scenario: Scenario) => path.join(scenario.dir, 'public');
export const privateDir = (scenario: Scenario) => path.join(scenario.dir, 'private');
export const hiddenFile = (scenario: Scenario, name: string) => path.join(privateDir(scenario), 'hidden', `${name}.test.ts`);
export const intentSuite = (variantId: string) => `intent.${variantId}`;
/** Schema 1: one reference per variant. Schema 2: one reference for all (see referenceDirV2). */
export const referenceDir = (scenario: Scenario, variantId: string) => path.join(privateDir(scenario), 'reference', variantId);
export const referenceDirV2 = (scenario: Scenario) => path.join(privateDir(scenario), 'reference');
export const flawedDir = (scenario: Scenario) => path.join(privateDir(scenario), 'flawed');

export function listScenarioIds(phase: Phase): string[] {
  const dir = path.join(EVALS_DIR, phase);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(dir, entry.name, 'private', 'scenario.json')))
    .map((entry) => entry.name)
    .sort();
}

export function loadScenario(phase: Phase, id: string): Scenario {
  const dir = path.join(EVALS_DIR, phase, id);
  const raw = readJson<ScenarioSpec>(path.join(dir, 'private', 'scenario.json'));
  // Schema 2 is made to look like schema 1 (variants + answers), so the rest of the harness keeps working.
  const spec = isV2(raw) ? normalizeV2(raw) : raw;
  return { ...spec, phase, dir, hash: hashDir(dir) };
}

export const loadScenarios = (phase: Phase): Scenario[] => listScenarioIds(phase).map((id) => loadScenario(phase, id));

export const assignableVariants = (scenario: ScenarioSpec) => scenario.variants.filter((variant) => variant.assignable);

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

/** Static checks of one scenario: structure, files, evidence quotes and leaks. No code is executed. */
export function validateScenario(scenario: Scenario): string[] {
  if (isV2(scenario)) return validateScenarioV2(scenario);
  const problems: string[] = [];
  const say = (text: string) => problems.push(text);

  if (scenario.schemaVersion !== SCHEMA_VERSION) say(`schemaVersion must be ${SCHEMA_VERSION}`);
  if (scenario.id !== path.basename(scenario.dir)) say(`id "${scenario.id}" does not match the folder name`);
  if (!GROUPS.includes(scenario.group)) say(`unknown group ${scenario.group}`);

  const variantIds = scenario.variants.map((variant) => variant.id);
  if (new Set(variantIds).size !== variantIds.length) say('duplicate variant ids');
  for (const id of variantIds) if (!/^[a-z][a-z0-9-]*$/.test(id)) say(`variant id "${id}" must be lower-case letters, digits, dashes`);
  const assignable = assignableVariants(scenario).map((variant) => variant.id);
  if (assignable.length === 0) say('no assignable variant');

  const stakeholder = scenario.decisions.filter((decision) => decision.source === 'stakeholder');
  const repository = scenario.decisions.filter((decision) => decision.source === 'repository');
  if (scenario.group === 'stakeholder') {
    if (assignable.length < 2) say('a stakeholder scenario needs 2 or more assignable variants');
    if (stakeholder.length === 0) say('a stakeholder scenario needs a stakeholder decision');
  } else {
    if (stakeholder.length > 0) say(`a ${scenario.group} scenario must not have stakeholder decisions`);
    if (assignable.length !== 1) say(`a ${scenario.group} scenario needs exactly 1 assignable variant`);
    if (!scenario.noClarificationRationale) say('noClarificationRationale is missing');
  }
  if (scenario.group === 'repository' && repository.length === 0) say('a repository scenario needs a repository decision');
  if (scenario.group === 'repository' && scenario.evidenceFiles.length === 0) say('a repository scenario needs evidenceFiles');
  if (scenario.group === 'well_defined' && repository.length > 0) say('a well-defined scenario must not depend on repository decisions');

  const ids = [...scenario.decisions, ...scenario.unnecessaryTopics, ...scenario.optionalTopics].map((item) => item.id);
  if (new Set(ids).size !== ids.length) say('decision and topic ids must be unique');

  const pub = path.join(scenario.dir, 'public');
  const publicFiles = listFiles(pub);
  if (!publicFiles.includes('TICKET.md')) say('public/TICKET.md is missing');
  if (!publicFiles.some((file) => file.startsWith('src/'))) say('public/src is empty');
  for (const banned of ['package.json', 'tsconfig.json', 'vitest.config.ts']) {
    if (publicFiles.includes(banned)) say(`public/${banned} must not exist: the harness owns the config`);
  }
  const publicText = publicFiles.map((file) => fs.readFileSync(path.join(pub, file), 'utf8')).join('\n');

  for (const decision of scenario.decisions) {
    const where = `decision ${decision.id}`;
    checkMatch(decision.match, where, problems);
    if (decision.source === 'stakeholder') {
      for (const variant of assignable) {
        const answer = decision.answers?.[variant];
        if (!answer) say(`${where}: no answer for variant ${variant}`);
        else if (publicText.includes(answer)) say(`${where}: the answer for ${variant} is in the public files`);
        else if (/```|=>|function |expect\(/.test(answer)) say(`${where}: the answer for ${variant} looks like code`);
      }
      const texts = assignable.map((variant) => decision.answers?.[variant]);
      if (new Set(texts).size === 1 && stakeholder.length === 1) say(`${where}: every variant has the same answer`);
    } else {
      if (decision.answers) say(`${where}: only stakeholder decisions have private answers`);
      const evidence = decision.evidence;
      if (!evidence) say(`${where}: evidence is missing`);
      else if (!publicFiles.includes(evidence.file)) say(`${where}: evidence file ${evidence.file} is not public`);
      else if (!fs.readFileSync(path.join(pub, evidence.file), 'utf8').includes(evidence.quote)) say(`${where}: quote not found in ${evidence.file}`);
    }
  }
  for (const topic of [...scenario.unnecessaryTopics, ...scenario.optionalTopics]) checkMatch(topic.match, `topic ${topic.id}`, problems);
  for (const file of scenario.evidenceFiles) if (!publicFiles.includes(file)) say(`evidence file ${file} is not public`);

  // Nothing public may name a private id.
  for (const word of [...variantIds.filter((id) => id.length > 3), 'scenario.json', 'intentVariant', 'answer bank']) {
    if (new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(publicText) && word !== 'default') {
      say(`public files contain the private word "${word}"`);
    }
  }

  const hidden = path.join(scenario.dir, 'private', 'hidden');
  if (!fs.existsSync(path.join(hidden, 'invariants.test.ts'))) say('private/hidden/invariants.test.ts is missing');
  for (const variant of variantIds) {
    if (!fs.existsSync(path.join(hidden, `intent.${variant}.test.ts`))) say(`private/hidden/intent.${variant}.test.ts is missing`);
    if (!fs.existsSync(path.join(scenario.dir, 'private', 'reference', variant, 'src'))) say(`private/reference/${variant}/src is missing`);
  }
  if (!fs.existsSync(path.join(scenario.dir, 'private', 'flawed', 'src'))) say('private/flawed/src is missing');

  const kinds = new Set(scenario.routerExamples.map((example) => example.kind));
  const needed = scenario.group === 'stakeholder' ? ['targeted', 'equivalent', 'broad', 'irrelevant', 'compound', 'unrecognized'] : ['broad', 'redundant', 'unrecognized'];
  for (const kind of needed) if (!kinds.has(kind as never)) say(`routerExamples has no "${kind}" example`);

  return problems;
}
