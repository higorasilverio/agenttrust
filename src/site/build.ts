import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RESULTS_DIR } from '../paths.ts';
import { articleBody } from '../report.ts';
import { hbars, TOOLTIP_SCRIPT, type Bar } from '../report/charts.ts';
import { esc, loadRuns } from '../report/data.ts';
import { STYLE } from '../report/style.ts';

/**
 * The public site: one self-contained page with one tab per experiment.
 * Tab 1 is the Article 01 dashboard (same sections as results/dashboard.html).
 * Tabs 2-5 are short stories about the SkillLab studies. Every number is read from the saved summaries.
 */

const SKILLLAB = path.join(RESULTS_DIR, 'skilllab');
export const SITE_FILE = path.join(RESULTS_DIR, 'site', 'index.html');
const REPO = 'https://github.com/higorasilverio/agenttrust/blob/main';

export const STUDY_IDS = {
  first: 'main-2026-12-29-db65980d',
  challenge: 'extended-main-2026-12-29-800e6dd6',
  cheaper: 'extended-main-2026-12-29-fc8bc7d6',
  trigger: 'extended-main-2026-12-29-51af33f2',
  audit: 'audit-v2-original',
} as const;

export const TABS = [
  { id: 'tests-vs-correctness', label: 'Tests vs correctness' },
  { id: 'clarification-skill', label: 'Clarification skill' },
  { id: 'challenge', label: 'We challenged our result' },
  { id: 'cheaper-model', label: 'Cheaper model' },
  { id: 'self-trigger', label: 'Skill starts by itself' },
] as const;

const ARM_LABELS: Record<string, string> = {
  minimal: 'Minimal prompt',
  baseline: 'Plain baseline',
  generic: 'One generic sentence',
  skill_v1: 'Skill v1',
  skill_v2: 'Skill v2',
};

export type Frac = { n: number; d: number };
type ArmFacts = { arm: string; label: string };
export type Facts = {
  first: { model: string; sessions: number; tickets: number; arms: (ArmFacts & { aligned: Frac })[] };
  audit: { sessions: number; arms: (ArmFacts & { sessions: number; unneededOld: number; unneededNew: number; readOld: number; readNew: number })[] };
  challenge: {
    model: string;
    sessions: number;
    tickets: number;
    arms: (ArmFacts & { aligned: Frac; confirmed: Frac })[];
    /** The ticket with the fewest aligned sessions. `same` = every setup had the same count. */
    hardest: { perArm: Frac[]; same: boolean };
  };
  cheaper: {
    model: string;
    sessions: number;
    arms: (ArmFacts & { aligned: Frac; askedSessions: number; askedBeforeCoding: number })[];
    /** Setups that were not told to ask (minimal + baseline), tickets that need a stakeholder. */
    untold: { asked: number; sessions: number };
  };
  trigger: { model: string; sessions: number; activated: Frac; activatedNeeded: Frac; aligned: Frac; confirmed: Frac; direct: { aligned: Frac; confirmed: Frac } };
};

// The summaries are plain JSON written by the SkillLab harness. Only a few fields are read here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;
const readJson = (...parts: string[]): Json => JSON.parse(fs.readFileSync(path.join(SKILLLAB, ...parts), 'utf8'));
const frac = (value: Json): Frac => ({ n: value.n, d: value.d });

function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(cell); cell = ''; }
    else if (char === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (char !== '\r') cell += char;
  }
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.map((cells) => Object.fromEntries(head!.map((name, index) => [name, cells[index] ?? ''])));
}

/** Per setup: sessions that asked the stakeholder at any time, and sessions that asked before the first code edit. */
function askTiming(experiment: string): Record<string, { any: number; before: number }> {
  const sessions = new Map<string, { arm: string; any: boolean; before: boolean }>();
  for (const row of parseCsv(fs.readFileSync(path.join(SKILLLAB, experiment, 'decisions.csv'), 'utf8'))) {
    if (row.source !== 'stakeholder') continue;
    const session = sessions.get(row.runId!) ?? { arm: row.condition!, any: false, before: false };
    session.any ||= row.askedAnyTime === 'true';
    session.before ||= row.askedBeforeImplementation === 'true';
    sessions.set(row.runId!, session);
  }
  const out: Record<string, { any: number; before: number }> = {};
  for (const session of sessions.values()) {
    const arm = (out[session.arm] ??= { any: 0, before: 0 });
    if (session.any) arm.any++;
    if (session.before) arm.before++;
  }
  return out;
}

export function loadFacts(): Facts {
  const arm = (id: string): ArmFacts => ({ arm: id, label: ARM_LABELS[id] ?? id });

  const first = readJson(STUDY_IDS.first, 'summary.json');
  const audit = readJson(STUDY_IDS.audit, 'audit-summary.json');
  const firstArms = Object.keys(first.byCondition);

  const challenge = readJson(STUDY_IDS.challenge, 'ext-summary.json');
  const scenarios = Object.values(challenge.byScenario) as Json[];
  const alignedIn = (scenario: Json) => (challenge.conditions as string[]).map((id) => frac(scenario.byCondition[id].sessions.aligned));
  const total = (list: Frac[]) => list.reduce((sum, item) => sum + item.n, 0);
  const hardest = scenarios.map(alignedIn).sort((a, b) => total(a) - total(b))[0]!;

  const cheaper = readJson(STUDY_IDS.cheaper, 'ext-summary.json');
  const timing = askTiming(STUDY_IDS.cheaper);
  const needs = cheaper.byScope.needs_stakeholder;
  const untoldArms = ['minimal', 'baseline'];

  const trigger = readJson(STUDY_IDS.trigger, 'ext-summary.json');
  const self = trigger.byScope.all.skill_v2;
  const selfNeeded = trigger.byScope.needs_stakeholder.skill_v2;
  const direct = challenge.byScope;

  return {
    first: {
      model: first.model,
      sessions: first.coverage.started,
      tickets: Object.keys(first.byScenario).length,
      arms: firstArms.map((id) => ({ ...arm(id), aligned: frac(first.byCondition[id].alignedOfStarted) })),
    },
    audit: {
      sessions: audit.questions.overall.sessions,
      arms: firstArms.map((id) => ({
        ...arm(id),
        sessions: audit.evidence.byCondition[id].sessions,
        unneededOld: audit.questions.byCondition[id].sessionsWithUnnecessaryOld,
        unneededNew: audit.questions.byCondition[id].sessionsWithUnnecessaryNew,
        readOld: audit.evidence.byCondition[id].originalReadToolBeforeAsk,
        readNew: audit.evidence.byCondition[id].allSeenBeforeEdit,
      })),
    },
    challenge: {
      model: challenge.model,
      sessions: challenge.coverage.started,
      tickets: challenge.coverage.scenarios,
      arms: (challenge.conditions as string[]).map((id) => ({
        ...arm(id),
        aligned: frac(challenge.byScope.all[id].sessions.aligned),
        confirmed: frac(challenge.byScope.needs_stakeholder[id].sessions.alignedConfirmed),
      })),
      hardest: { perArm: hardest, same: hardest.every((item) => item.n === hardest[0]!.n && item.d === hardest[0]!.d) },
    },
    cheaper: {
      model: cheaper.model,
      sessions: cheaper.coverage.started,
      arms: (cheaper.conditions as string[]).map((id) => ({
        ...arm(id),
        aligned: frac(needs[id].sessions.aligned),
        askedSessions: needs[id].questions.sessionsWithQuestions.n,
        askedBeforeCoding: timing[id]?.before ?? 0,
      })),
      untold: {
        asked: untoldArms.reduce((sum, id) => sum + needs[id].questions.sessionsWithQuestions.n, 0),
        sessions: untoldArms.reduce((sum, id) => sum + needs[id].questions.sessionsWithQuestions.d, 0),
      },
    },
    trigger: {
      model: trigger.model,
      sessions: trigger.coverage.started,
      activated: { n: self.skill.verified, d: self.skill.assigned },
      activatedNeeded: { n: selfNeeded.skill.verified, d: selfNeeded.skill.assigned },
      aligned: frac(self.sessions.aligned),
      confirmed: frac(selfNeeded.sessions.alignedConfirmed),
      direct: { aligned: frac(direct.all.skill_v2.sessions.aligned), confirmed: frac(direct.needs_stakeholder.skill_v2.sessions.alignedConfirmed) },
    },
  };
}

// ---------- small HTML helpers (same classes as the Article 01 page) ----------

const show = (value: Frac) => `${value.n}/${value.d}`;
const list = (values: (string | number)[]) => values.join(', ');
const tile = (tone: string, icon: string, value: string, label: string, note: string) =>
  `<div class="tile ${tone}"><span class="tile-icon" aria-hidden="true">${icon}</span><span class="tile-value">${value}</span><span class="tile-label">${label}</span><span class="tile-note">${note}</span></div>`;
const steps = (items: [string, string][]) =>
  `<ol class="flow">${items.map(([title, text], index) => `<li class="step"><span class="step-n">${index + 1}</span><strong>${title}</strong><span>${text}</span></li>`).join('')}</ol>`;
const cards = (items: [string, string][]) =>
  `<div class="takeaways">${items.map(([title, text], index) => `<div class="takeaway"><span class="step-n">${index + 1}</span><strong>${title}</strong><span>${text}</span></div>`).join('')}</div>`;
const bullets = (items: string[]) => `<ul class="bullets">${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;
const fracBar = (label: string, value: Frac, verdict: Bar['verdict'], note?: string): Bar => ({
  label,
  note,
  value: value.d ? value.n / value.d : 0,
  display: show(value),
  tip: `${label}: ${value.n} of ${value.d} sessions`,
  verdict,
});
const chart = (title: string, note: string, bars: Bar[]) => `<figure class="panel"><figcaption><strong>${title}</strong><span>${note}</span></figcaption>${hbars(bars)}</figure>`;

const WORDS = `<div class="verdicts">
    <div class="verdict"><span class="swatch v-same"></span><div><strong>Aligned</strong><span>The code does what the business wanted. We check this with tests the agent never saw.</span></div></div>
    <div class="verdict"><span class="swatch v-other"></span><div><strong>Confirmed</strong><span>The agent asked a person before it wrote code. It did not guess.</span></div></div>
    <div class="verdict"><span class="swatch v-red"></span><div><strong>Stakeholder</strong><span>The person who knows what the business wants. Here, a script plays this person.</span></div></div>
  </div>`;

function fullData(report: string, anchorNote: string): string {
  return `<section>
  <h2>See the full data</h2>
  <p class="links"><a href="${REPO}/${report}">Full report${anchorNote}</a><a href="explorer/">Detailed explorer</a></p>
</section>`;
}

const head = (kicker: string, title: string, answer: string, tiles: string, meta: string) => `<header class="hero">
  <div class="kicker">${kicker}</div>
  <h1>${title}</h1>
  <p class="answer">${answer}</p>
  <div class="tiles">${tiles}</div>
  <p class="meta">${meta}</p>
</header>`;

// ---------- tabs 2-5 ----------

function firstStudy(facts: Facts): string {
  const { first } = facts;
  const worst = first.arms.reduce((low, item) => (item.aligned.n < low.aligned.n ? item : low));
  const best = first.arms.reduce((high, item) => (item.aligned.n > high.aligned.n ? item : high));
  return `${head(
    'AgentTrust · SkillLab · Study 1',
    'With or without the skill, the agent built the right thing.',
    `A "skill" is a short guide that tells the agent to ask before it codes. We tested it against simpler prompts. <strong>All ${first.arms.length} setups were aligned almost every time.</strong>`,
    [
      tile('t-same', '✓', show(worst.aligned), `${esc(worst.label)}: aligned`, 'No skill at all. The lowest result in this study.'),
      tile('t-same', '✓', show(best.aligned), `${esc(best.label)}: aligned`, `The best result. The gap is ${best.aligned.n - worst.aligned.n} of ${best.aligned.d} sessions.`),
      tile('t-other', '?', `${first.arms.length}`, 'Prompt setups compared', list(first.arms.map((item) => item.label)) + '.'),
    ].join(''),
    `${first.sessions} real sessions · ${first.tickets} tickets · ${first.arms.length} prompt setups · model <code>${esc(first.model)}</code>`,
  )}
<section>
  <h2>How it worked</h2>
  ${steps([
    ['A short ticket', 'Some tickets leave a business decision open. Some do not.'],
    ['One of 4 setups', 'Plain prompt, one extra sentence ("ask if unsure"), skill v1 or skill v2.'],
    ['The agent may ask', 'A simulated stakeholder answers its questions. Then the agent codes.'],
    ['Hidden tests', 'Tests the agent never saw check what the business wanted.'],
  ])}
  ${WORDS}
</section>
<section>
  <h2>Every setup was almost always aligned</h2>
  <p class="lead">Aligned = the code does what the business wanted. Each setup ran ${first.arms[0]!.aligned.d} sessions.</p>
  ${chart('Aligned sessions, by setup', `${first.sessions} sessions in this study.`, first.arms.map((item) => fracBar(item.label, item.aligned, 'same')))}
  <p class="callout">Our first read was: "skills ask better questions". A later audit showed that two of our numbers were measured wrong. See <a href="#challenge">We challenged our result</a>.</p>
</section>
<section>
  <h2>What this means for you</h2>
  ${cards([
    ['A strong model already asks', 'With this model, the plain prompt reached almost the same result as the skill.'],
    ['Do not expect a big jump', 'When the baseline is near the top, a skill has little room to help.'],
    ['Check your own numbers twice', 'Our first reading of the "how it asks" numbers was wrong. The next tab shows why.'],
  ])}
</section>
<section>
  <h2>Limits</h2>
  ${bullets([
    `Small numbers: ${first.tickets} tickets, ${first.arms[0]!.aligned.d} sessions per setup, one model.`,
    'The stakeholder was a script, not a real person.',
    'An AI wrote the tickets and the hidden tests.',
    'Results were so high that this study can only see large differences.',
  ])}
</section>
${fullData('agenttrust-skilllab-report.md', ' (first SkillLab study)')}`;
}

function challengeStudy(facts: Facts): string {
  const { challenge, audit } = facts;
  const baseline = challenge.arms.find((item) => item.arm === 'baseline')!;
  const skill = challenge.arms.find((item) => item.arm === 'skill_v2')!;
  const hard = challenge.hardest;
  const hardText = hard.same ? show(hard.perArm[0]!) : list(hard.perArm.map(show));
  const auditRows = audit.arms
    .map((item) => `<tr><th scope="row">${esc(item.label)}</th><td>${item.unneededOld} → <strong>${item.unneededNew}</strong></td><td>${item.readOld} → <strong>${item.readNew}</strong></td></tr>`)
    .join('');
  return `${head(
    'AgentTrust · SkillLab · Study 2',
    'On harder tickets, the skill did not beat the plain prompt.',
    `We built ${challenge.tickets} harder tickets to test our own first result. <strong>The skill and the plain baseline ended in the same place.</strong> We also checked our old numbers again. Two of them were wrong.`,
    [
      tile('t-same', '=', show(skill.aligned), 'Skill v2: aligned', `Plain baseline: ${show(baseline.aligned)}. No difference.`),
      tile('t-other', '?', show(skill.confirmed), 'Skill v2: aligned and confirmed', `Plain baseline: ${show(baseline.confirmed)}. Counted on tickets that need a stakeholder.`),
      tile('t-bug', '!', hardText, 'One ticket fooled every setup', 'Aligned sessions on that ticket. Nobody asked about one hidden decision.'),
    ].join(''),
    `${challenge.sessions} real sessions · ${challenge.tickets} tickets · ${challenge.arms.length} prompt setups · model <code>${esc(challenge.model)}</code>`,
  )}
<section>
  <h2>How it worked</h2>
  ${steps([
    ['Harder tickets', `${challenge.tickets} new tickets. Each one touches several files.`],
    ['A weaker starting point', 'We added a "minimal" prompt. It does not say that someone can answer questions.'],
    ['Same hidden tests idea', 'A simulated stakeholder answers. Hidden tests check what the business wanted.'],
    ['Audit of study 1', `We read all ${audit.sessions} old sessions again and counted more carefully.`],
  ])}
  ${WORDS}
</section>
<section>
  <h2>Four setups, one result</h2>
  <p class="lead">Each setup ran ${baseline.aligned.d} sessions. Aligned and confirmed (of ${baseline.confirmed.d} sessions that needed a stakeholder): ${list(challenge.arms.map((item) => `${esc(item.label)} ${item.confirmed.n}`))}.</p>
  ${chart('Aligned sessions, by setup', `${challenge.sessions} sessions in this study.`, challenge.arms.map((item) => fracBar(item.label, item.aligned, 'same')))}
  <p class="callout">One ticket had a hidden decision that no setup asked about. The agent's own tests were green. The code still did not do what the business wanted.</p>
</section>
<section>
  <h2>The audit: two old numbers were wrong</h2>
  <p class="lead">These numbers are about study 1 (${audit.sessions} sessions). Old count → count after the review.</p>
  <div class="scroll"><table class="compact">
    <thead><tr><th>Setup</th><th>Sessions with a question that was not needed</th><th>Sessions that read the files first (of ${audit.arms[0]!.sessions})</th></tr></thead>
    <tbody>${auditRows}</tbody>
  </table></div>
  <p class="small">Why they were wrong: the old counter marked useful follow-up questions as "not needed". And it only saw one way of reading a file. After the review, every setup read the files first, and no setup asked a question that was not needed.</p>
</section>
<section>
  <h2>What this means for you</h2>
  ${cards([
    ['Measure before you add a skill', 'A good model with a plain prompt can already do the job.'],
    ['Green tests can hide a wrong guess', 'When the agent does not see that a decision is open, its tests agree with its guess.'],
    ['Write the decision in the ticket', 'No prompt and no skill found the hidden decision. A clear ticket would.'],
    ['Challenge your own results', 'Two of our first claims did not survive a second look.'],
  ])}
</section>
<section>
  <h2>Limits</h2>
  ${bullets([
    `Small numbers: ${challenge.tickets} tickets, ${baseline.aligned.d} sessions per setup, one model.`,
    'The stakeholder was a script, not a real person.',
    'An AI wrote the tickets, and an AI did the audit. No second human reviewer.',
    'Most tickets were aligned in every session. This study can only see large differences.',
  ])}
</section>
${fullData('agenttrust-skilllab-extension-report.md', ' (extension study)')}`;
}

function cheaperStudy(facts: Facts): string {
  const { cheaper } = facts;
  const generic = cheaper.arms.find((item) => item.arm === 'generic')!;
  const skill = cheaper.arms.find((item) => item.arm === 'skill_v2')!;
  return `${head(
    'AgentTrust · SkillLab · Follow-up A',
    'The cheaper model did not ask until we told it to.',
    `We ran the same harder tickets on a smaller, cheaper model. <strong>Without being told to ask, it never asked.</strong> One sentence or the skill made it ask, and results got better. The skill was not better than the one sentence.`,
    [
      tile('t-bug', '!', `${cheaper.untold.asked}`, 'Sessions that asked without being told', `${cheaper.untold.asked} of ${cheaper.untold.sessions} sessions where a stakeholder was needed.`),
      tile('t-same', '✓', `${show(generic.aligned)} · ${show(skill.aligned)}`, 'Aligned when told to ask', `One sentence: ${show(generic.aligned)}. Skill: ${show(skill.aligned)}.`),
      tile('t-other', '⏱', `${skill.askedBeforeCoding} of ${skill.askedSessions}`, 'Skill sessions that asked in time', `${skill.askedSessions} sessions asked. Only ${skill.askedBeforeCoding} asked before coding.`),
    ].join(''),
    `${cheaper.sessions} real sessions · ${cheaper.arms.length} prompt setups · model <code>${esc(cheaper.model)}</code> · exploratory follow-up`,
  )}
<section>
  <h2>How it worked</h2>
  ${steps([
    ['Same tickets', 'The same harder tickets as in "We challenged our result".'],
    ['A cheaper model', `Only the model changed: <code>${esc(cheaper.model)}</code>.`],
    ['Same 4 setups', 'Minimal prompt, plain baseline, one generic sentence, skill v2.'],
    ['Hidden tests', 'Tests the agent never saw check what the business wanted.'],
  ])}
  ${WORDS}
</section>
<section>
  <h2>Being told to ask doubled the good results</h2>
  <p class="lead">Only tickets that need a stakeholder are counted here: ${skill.aligned.d} sessions per setup.</p>
  ${chart('Aligned sessions, tickets that need a stakeholder', 'Aligned = the code does what the business wanted.', cheaper.arms.map((item) => fracBar(item.label, item.aligned, item.arm === 'generic' || item.arm === 'skill_v2' ? 'same' : 'red', item.askedSessions === 0 ? 'never asked' : `${item.askedSessions} sessions asked`)))}
  <p class="callout">The skill often asked too late: ${skill.askedSessions} sessions asked, but only ${skill.askedBeforeCoding} asked before coding. The one sentence asked less often (${generic.askedSessions} sessions), but ${generic.askedBeforeCoding} of them asked before coding.</p>
</section>
<section>
  <h2>What this means for you</h2>
  ${cards([
    ['Tell a small model to ask', 'It will not ask by itself. One clear sentence in the prompt already helps a lot.'],
    ['Check when it asks', 'A question after the code is written comes too late. Count the timing, not only the questions.'],
    ['Model choice matters more', 'Even with help, the cheaper model was aligned in about half of these sessions.'],
  ])}
</section>
<section>
  <h2>Limits</h2>
  ${bullets([
    'This is an exploratory follow-up. It was added after the main study.',
    `Small numbers: ${skill.aligned.d} sessions per setup, one cheaper model.`,
    'The stakeholder was a script, and an AI wrote the tickets.',
    'A setup error damaged 4 sessions across the two follow-ups (2 here). We ran them again and kept every attempt. The numbers here use the first attempts.',
  ])}
</section>
${fullData('agenttrust-skilllab-extension-report.md', ' (section 11: follow-ups)')}`;
}

function triggerStudy(facts: Facts): string {
  const { trigger } = facts;
  const quiet = { n: trigger.activated.n - trigger.activatedNeeded.n, d: trigger.activated.d - trigger.activatedNeeded.d };
  return `${head(
    'AgentTrust · SkillLab · Follow-up B',
    'The strong model started the skill by itself.',
    `In the other studies, the prompt called the skill by name. Here the skill was only installed. The prompt did not name it. <strong>The model still used it every time a stakeholder was needed.</strong>`,
    [
      tile('t-same', '✓', show(trigger.activatedNeeded), 'Used the skill when it was needed', 'Sessions on tickets that need a stakeholder.'),
      tile('t-other', '↔', show(trigger.activated), 'Used the skill, all sessions', `On tickets that need no question: ${quiet.n} of ${quiet.d}.`),
      tile('t-same', '=', show(trigger.aligned), 'Aligned', `With a direct call, in the earlier study: ${show(trigger.direct.aligned)}.`),
    ].join(''),
    `${trigger.sessions} real sessions · 1 setup (skill v2, not named in the prompt) · model <code>${esc(trigger.model)}</code> · exploratory follow-up`,
  )}
<section>
  <h2>How it worked</h2>
  ${steps([
    ['Skill installed', 'The skill is in the project folder. The agent can find it.'],
    ['Plain prompt', 'The prompt is the plain baseline. It does not name the skill.'],
    ['Did it start?', 'We check the session record: did the agent open the skill?'],
    ['Hidden tests', 'Tests the agent never saw check what the business wanted.'],
  ])}
  ${WORDS}
</section>
<section>
  <h2>Same results as calling the skill by name</h2>
  <p class="lead">Two separate studies, same tickets, same model. Read this as a description, not as proof.</p>
  ${chart('Aligned sessions', 'Aligned = the code does what the business wanted.', [
    fracBar('Skill starts by itself', trigger.aligned, 'same', 'this study'),
    fracBar('Skill called by name', trigger.direct.aligned, 'other', 'earlier study'),
  ])}
  <p class="small">Aligned and confirmed, on tickets that need a stakeholder: ${show(trigger.confirmed)} here, ${show(trigger.direct.confirmed)} with the direct call.</p>
</section>
<section>
  <h2>What this means for you</h2>
  ${cards([
    ['Installing can be enough', 'With a strong model, you may not need to name the skill in every prompt.'],
    ['It was not needed everywhere', `On tickets with nothing to ask, it started the skill in ${quiet.n} of ${quiet.d} sessions. It asked no question there.`],
    ['Test it on your model', 'We did not test this on the cheaper model. It may act differently.'],
  ])}
</section>
<section>
  <h2>Limits</h2>
  ${bullets([
    'This is an exploratory follow-up. It was added after the main study.',
    `Small numbers: ${trigger.sessions} sessions, one setup, one model.`,
    'The comparison uses two studies run at different times. The stakeholder was a script, and an AI wrote the tickets.',
    'A setup error damaged 4 sessions across the two follow-ups (2 here). We ran them again and kept every attempt. The numbers here use the first attempts.',
  ])}
</section>
${fullData('agenttrust-skilllab-extension-report.md', ' (section 11: follow-ups)')}`;
}

// ---------- page shell ----------

const SITE_STYLE = `
html { scroll-padding-top:64px; }
body { overflow-x:hidden; }
main { padding-top:28px; }
a { color:var(--accent); }
.site-head { position:sticky; top:0; z-index:5; background:var(--bg); border-bottom:1px solid var(--line); }
.site-head-in { max-width:1040px; margin:0 auto; padding:10px 16px 0; }
.brand { font:600 12px/1 ui-monospace,Menlo,monospace; letter-spacing:0.1em; text-transform:uppercase; color:var(--muted); margin:0 0 8px; }
.tabs { display:flex; gap:4px; overflow-x:auto; scrollbar-width:thin; -webkit-overflow-scrolling:touch; }
.tab { flex:none; appearance:none; background:none; border:0; border-bottom:3px solid transparent; padding:10px 12px; font:inherit; font-size:15px; font-weight:550; color:var(--muted); cursor:pointer; white-space:nowrap; border-radius:8px 8px 0 0; }
.tab:hover { color:var(--text); background:var(--track); }
.tab[aria-selected="true"] { color:var(--text); border-bottom-color:var(--accent); }
.tab:focus-visible, a:focus-visible, summary:focus-visible { outline:3px solid var(--accent); outline-offset:-3px; }
[role="tabpanel"]:focus { outline:none; }
[role="tabpanel"][hidden] { display:none; }
.bullets { margin:8px 0; padding-left:20px; max-width:75ch; color:var(--muted); } .bullets li { margin:6px 0; }
.links { display:flex; flex-wrap:wrap; gap:10px; margin:12px 0 0; }
.links a { display:inline-block; background:var(--panel); border:1px solid var(--line); border-radius:999px; padding:8px 16px; font-weight:600; text-decoration:none; }
.links a:hover { border-color:var(--accent); }
.verdicts { margin-top:8px; }
table.compact th, table.compact td { white-space:normal; vertical-align:top; }
table.compact tbody th { font-weight:600; }
.tile-value { overflow-wrap:anywhere; }
`;

const TABS_SCRIPT = `
(() => {
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  const panelOf = (tab) => document.getElementById(tab.getAttribute('aria-controls'));
  const select = (tab, opts) => {
    tabs.forEach((other) => {
      const on = other === tab;
      other.setAttribute('aria-selected', String(on));
      other.tabIndex = on ? 0 : -1;
      panelOf(other).hidden = !on;
    });
    if (opts.focus) tab.focus();
    if (tab.scrollIntoView) tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (opts.push) {
      const hash = tab === tabs[0] ? location.pathname + location.search : '#' + tab.dataset.tab;
      history.replaceState(null, '', hash);
      window.scrollTo(0, 0);
    }
  };
  const fromHash = () => tabs.find((tab) => '#' + tab.dataset.tab === location.hash);
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(tab, { push: true }));
    tab.addEventListener('keydown', (event) => {
      const move = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (move === undefined) return;
      event.preventDefault();
      select(tabs[(move + tabs.length) % tabs.length], { push: true, focus: true });
    });
  });
  window.addEventListener('hashchange', () => {
    const tab = fromHash() || (location.hash === '' ? tabs[0] : null);
    if (tab) { select(tab, {}); window.scrollTo(0, 0); }
  });
  const first = fromHash();
  if (first) select(first, {});
})();
`;

export function buildSite(): string {
  const runs = loadRuns();
  const facts = loadFacts();
  const article = `${articleBody(runs)}
  <footer>From ${runs.length} real runs. Full analysis: <a href="${REPO}/REPORT.md">REPORT.md</a>. Raw data, agent code and agent tests: <code>results/runs/</code>.</footer>`;
  const panels = [article, firstStudy(facts), challengeStudy(facts), cheaperStudy(facts), triggerStudy(facts)];
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AgentTrust</title>
<meta name="description" content="AgentTrust: small, real experiments on AI coding agents. Do green tests mean correct code? Does a clarification skill help?">
<style>${STYLE}${SITE_STYLE}</style>
</head>
<body>
<div class="site-head"><div class="site-head-in">
  <p class="brand">AgentTrust · experiments</p>
  <div class="tabs" role="tablist" aria-label="Experiments">
    ${TABS.map((tab, index) => `<button type="button" class="tab" role="tab" id="tab-${tab.id}" data-tab="${tab.id}" aria-controls="panel-${tab.id}" aria-selected="${index === 0}" tabindex="${index === 0 ? 0 : -1}">${tab.label}</button>`).join('\n    ')}
  </div>
</div></div>
<main>
${TABS.map((tab, index) => `<div role="tabpanel" id="panel-${tab.id}" aria-labelledby="tab-${tab.id}" tabindex="0"${index === 0 ? '' : ' hidden'}>\n${panels[index]}\n</div>`).join('\n')}
</main>
<script>${TOOLTIP_SCRIPT}</script>
<script>${TABS_SCRIPT}</script>
</body>
</html>
`;
}

export function writeSite(): string {
  fs.mkdirSync(path.dirname(SITE_FILE), { recursive: true });
  fs.writeFileSync(SITE_FILE, buildSite());
  return SITE_FILE;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`Site: ${path.relative(process.cwd(), writeSite())}`);
