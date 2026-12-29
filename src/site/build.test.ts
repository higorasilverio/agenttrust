import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { RESULTS_DIR } from '../paths.ts';
import { buildSite, loadFacts, SITE_FILE, STUDY_IDS, TABS } from './build.ts';

const html = buildSite();
const json = (...parts: string[]) => JSON.parse(fs.readFileSync(path.join(RESULTS_DIR, 'skilllab', ...parts), 'utf8'));
const text = (fragment: string) => fragment.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
/** The HTML of one tab panel. */
function panel(id: string): string {
  const start = html.indexOf(`id="panel-${id}"`);
  assert.ok(start > 0, `panel ${id} exists`);
  const next = html.indexOf('<div role="tabpanel"', start);
  return html.slice(start, next === -1 ? html.indexOf('</main>') : next);
}
const frac = (value: { n: number; d: number }) => `${value.n}/${value.d}`;

test('site: one tab and one panel per experiment, only the first is shown', () => {
  assert.equal((html.match(/<div[^>]*role="tablist"/g) ?? []).length, 1);
  assert.equal((html.match(/<button[^>]*role="tab"/g) ?? []).length, TABS.length);
  assert.equal((html.match(/<div role="tabpanel"/g) ?? []).length, TABS.length);
  for (const [index, tab] of TABS.entries()) {
    assert.match(html, new RegExp(`id="tab-${tab.id}"[^>]*aria-controls="panel-${tab.id}"[^>]*aria-selected="${index === 0}"`));
    assert.equal(/^id="[^"]+" aria-labelledby="[^"]+" tabindex="0" hidden>/.test(panel(tab.id)), index !== 0);
    assert.equal((panel(tab.id).match(/<h1[ >]/g) ?? []).length, 1, `${tab.id} has one headline`);
  }
});

test('site: tab 1 keeps the Article 01 sections', () => {
  const first = text(panel('tests-vs-correctness'));
  for (const title of ['All tests passed. Is the code correct?', 'How one run works', 'Every run, one dot each', 'Did extra process help?', 'What this means for you', 'See the data']) assert.ok(first.includes(title), title);
  assert.match(panel('tests-vs-correctness'), /<svg class="waffle"/);
});

test('site: story tabs have the same short structure', () => {
  for (const tab of TABS.slice(1)) {
    const body = panel(tab.id);
    for (const title of ['How it worked', 'What this means for you', 'Limits', 'See the full data']) assert.ok(body.includes(`<h2>${title}</h2>`), `${tab.id}: ${title}`);
    assert.equal((body.match(/class="hbars"/g) ?? []).length, 1, `${tab.id}: one chart`);
    assert.ok((body.match(/<table/g) ?? []).length <= 1, `${tab.id}: at most one table`);
    assert.match(body, /href="https:\/\/github\.com\/higorasilverio\/agenttrust\/blob\/main\/agenttrust-skilllab-[a-z-]*report\.md"/);
    assert.match(body, /href="explorer\/"/);
    assert.match(body, /model <code>claude-[a-z0-9-]+<\/code>/);
  }
  for (const id of ['cheaper-model', 'self-trigger']) assert.match(text(panel(id)), /setup error damaged 4 sessions/);
});

test('site: key numbers equal the summary files', () => {
  const first = json(STUDY_IDS.first, 'summary.json');
  const firstText = text(panel('clarification-skill'));
  assert.ok(firstText.includes(`${first.coverage.started} real sessions`));
  assert.ok(firstText.includes(`model ${first.model}`));
  for (const arm of Object.values(first.byCondition) as { alignedOfStarted: { n: number; d: number } }[]) assert.ok(firstText.includes(frac(arm.alignedOfStarted)));

  const challenge = json(STUDY_IDS.challenge, 'ext-summary.json');
  const audit = json(STUDY_IDS.audit, 'audit-summary.json');
  const challengeText = text(panel('challenge'));
  assert.ok(challengeText.includes(`${challenge.coverage.started} real sessions`));
  for (const arm of challenge.conditions as string[]) {
    assert.ok(challengeText.includes(frac(challenge.byScope.all[arm].sessions.aligned)));
    assert.match(challengeText, new RegExp(` ${challenge.byScope.needs_stakeholder[arm].sessions.alignedConfirmed.n}[,.]`));
  }
  for (const arm of Object.keys(first.byCondition)) {
    const questions = audit.questions.byCondition[arm];
    const evidence = audit.evidence.byCondition[arm];
    assert.ok(challengeText.includes(`${questions.sessionsWithUnnecessaryOld} → ${questions.sessionsWithUnnecessaryNew} ${evidence.originalReadToolBeforeAsk} → ${evidence.allSeenBeforeEdit}`), arm);
  }

  const cheaper = json(STUDY_IDS.cheaper, 'ext-summary.json');
  const cheaperText = text(panel('cheaper-model'));
  assert.ok(cheaperText.includes(`model ${cheaper.model}`));
  for (const arm of cheaper.conditions as string[]) assert.ok(cheaperText.includes(frac(cheaper.byScope.needs_stakeholder[arm].sessions.aligned)));
  const skill = loadFacts().cheaper.arms.find((arm) => arm.arm === 'skill_v2')!;
  assert.equal(skill.askedSessions, cheaper.byScope.needs_stakeholder.skill_v2.questions.sessionsWithQuestions.n);
  assert.ok(skill.askedBeforeCoding < skill.askedSessions);
  assert.ok(cheaperText.includes(`${skill.askedBeforeCoding} of ${skill.askedSessions}`));
  assert.ok(cheaperText.includes(`0 of ${cheaper.byScope.needs_stakeholder.minimal.sessions.started + cheaper.byScope.needs_stakeholder.baseline.sessions.started} sessions`));

  const trigger = json(STUDY_IDS.trigger, 'ext-summary.json');
  const triggerText = text(panel('self-trigger'));
  const all = trigger.byScope.all.skill_v2;
  const needed = trigger.byScope.needs_stakeholder.skill_v2;
  for (const value of [`${all.skill.verified}/${all.skill.assigned}`, `${needed.skill.verified}/${needed.skill.assigned}`, frac(all.sessions.aligned)]) assert.ok(triggerText.includes(value), value);
});

test('site: self-contained, clean text, no private data', () => {
  assert.doesNotMatch(text(html), /undefined|NaN|\[object/);
  assert.doesNotMatch(html, /<(?:link|script|img|iframe|source|video|audio|embed|object)\b[^>]*\b(?:src|href|data)=/i);
  assert.doesNotMatch(html, /url\(|@import|@font-face/i);
  for (const link of html.match(/href="[^"]*"/g) ?? []) assert.match(link, /^href="(#[a-z-]+|explorer\/|https:\/\/github\.com\/higorasilverio\/agenttrust\/blob\/main\/[\w.-]+)"$/);
  assert.doesNotMatch(html, /\/Users\/|\/var\/folders|\/home\/|@beon/);
});

test('site: the committed file is up to date', () => {
  assert.equal(fs.readFileSync(SITE_FILE, 'utf8'), html, 'run `npm run site` and commit results/site/index.html');
});
