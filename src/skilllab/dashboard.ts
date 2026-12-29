import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Summary } from './aggregate.ts';
import { initialPrompt, skillFile } from './conditions.ts';
import { runDir } from './experiment.ts';
import { listFiles } from './fsutil.ts';
import { SL_EVAL, SL_LAB } from './paths.ts';
import { publicDir } from './scenario.ts';
import { ALL_CONDITIONS, CONDITION_LABELS, GROUPS, GROUP_LABELS } from './types.ts';
import type { Manifest, RunResult, Scenario } from './types.ts';

const MAX_FILE = 12_000;

/** Removes machine paths and the user name from text that goes into public files. */
export function sanitize(text: string): string {
  const user = os.userInfo().username;
  let out = text;
  for (const [needle, label] of [[fs.existsSync(SL_LAB) ? fs.realpathSync(SL_LAB) : SL_LAB, '<lab>'], [SL_LAB, '<lab>'], [SL_EVAL, '<eval>'], [os.homedir(), '<home>'], [os.tmpdir(), '<tmp>']] as const) out = out.split(needle).join(label);
  return user.length >= 3 ? out.split(user).join('<user>') : out;
}

function finalFiles(run: RunResult): Record<string, string> {
  const dir = path.join(runDir(run.assignment.experimentId, run.assignment.runId, run.attempt), 'final');
  const files: Record<string, string> = {};
  for (const rel of listFiles(dir)) {
    const text = fs.readFileSync(path.join(dir, rel), 'utf8');
    files[rel] = sanitize(text.length > MAX_FILE ? `${text.slice(0, MAX_FILE)}\n… (cut)` : text);
  }
  return files;
}

/** Everything the page shows. Also the public JSON export: it holds no machine paths and no raw traces. */
export function dashboardData(manifest: Manifest, summary: Summary | null, runs: RunResult[], scenarios: Scenario[]) {
  return {
    generatedAt: new Date().toISOString(),
    manifest: { ...manifest, environment: Object.fromEntries(Object.entries(manifest.environment).map(([key, value]) => [key, sanitize(value)])) },
    summary,
    conditions: Object.fromEntries(ALL_CONDITIONS.filter((condition) => manifest.conditions[condition] !== undefined).map((condition) => [condition, { label: CONDITION_LABELS[condition], prompt: initialPrompt(condition, manifest.limits, manifest.skillMechanism) }])),
    skills: Object.fromEntries((['skill_v1', 'skill_v2'] as const).filter((condition) => manifest.conditions[condition] !== undefined).map((condition) => [condition, fs.readFileSync(skillFile(condition)!, 'utf8')])),
    // "mixed" is listed only when a scenario has it, so old dashboards keep their shape.
    groups: Object.fromEntries(GROUPS.filter((group) => group !== 'mixed' || scenarios.some((scenario) => scenario.group === 'mixed')).map((group) => [group, GROUP_LABELS[group]])),
    scenarios: Object.fromEntries(
      scenarios.map((scenario) => [
        scenario.id,
        {
          title: scenario.title,
          group: scenario.group,
          ticket: fs.readFileSync(path.join(publicDir(scenario), 'TICKET.md'), 'utf8'),
          publicFiles: listFiles(publicDir(scenario)),
          variants: scenario.variants.map(({ id, summary: text, assignable }) => ({ id, summary: text, assignable })),
          decisions: scenario.decisions.map(({ id, summary: text, source }) => ({ id, summary: text, source })),
        },
      ]),
    ),
    runs: runs
      .filter((run) => run.attempt === 1)
      .sort((a, b) => a.assignment.order - b.assignment.order)
      .map((run) => ({
        ...run,
        failureReason: run.failureReason ? sanitize(run.failureReason) : undefined,
        agentClaim: { ...run.agentClaim, summary: sanitize(run.agentClaim.summary) },
        timeline: run.timeline.map((item) => ({ ...item, target: sanitize(item.target) })),
        tampering: { ...run.tampering, privateLeak: run.tampering.privateLeak.map(sanitize) },
        calls: run.calls.map((call) => ({ ...call, error: call.error ? sanitize(call.error) : undefined })),
        files: finalFiles(run),
      })),
  };
}

export type DashboardData = ReturnType<typeof dashboardData>;

export function renderDashboard(data: DashboardData): string {
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AgentTrust SkillLab · ${data.manifest.experimentId}</title>
<style>${CSS}</style>
</head>
<body>
<header class="top">
  <div class="wrap">
    <p class="kicker">AgentTrust v2 · SkillLab</p>
    <h1>I changed my AI agent's instructions. Did it get better?</h1>
    <p class="lede">The same tickets, four ways to instruct the agent. A hidden test suite checks if the code does what the business wanted, and a log shows which questions the agent asked first.</p>
    <div id="meta" class="meta"></div>
  </div>
</header>
<main class="wrap">
  <section id="main-effect" class="card export"><h2>Main result</h2><div id="main-effect-body"></div></section>
  <section class="card"><h2>By kind of ticket</h2><p class="hint">The 6 / 3 / 3 mix of tickets is a design choice. It is not how often these tickets happen in real work.</p><div id="groups"></div></section>
  <section class="card"><h2>What happened to every session</h2><div id="outcomes"></div></section>
  <section class="card"><h2>Asking behavior</h2><div id="behavior"></div></section>
  <section class="card"><h2>Skill v1 to v2</h2><div id="versions"></div></section>
  <section class="card"><h2>Matched comparisons</h2><p class="hint">Two sessions are compared only inside the same block: same ticket, same repeat, same intended behavior.</p><div id="contrasts"></div></section>
  <section class="card"><h2>Cost and time</h2><div id="resources"></div></section>
  <section class="card" id="explorer"><h2>Run explorer</h2><div id="filters" class="filters"></div><div class="split"><div id="run-list" class="run-list"></div><div id="run-detail" class="run-detail export"></div></div></section>
  <section class="card" id="demo"><h2>Try it: one ticket, two honest readings</h2><div id="demo-body"></div></section>
  <section class="card"><h2>Protocol and limits</h2><div id="protocol"></div></section>
  <section class="card"><h2>Export</h2><p><button id="dl-json">Download JSON</button> <button id="dl-csv">Download CSV</button></p></section>
</main>
<footer class="wrap foot">Generated <span id="gen"></span>. Numbers come from saved run records. Nothing on this page calls a model.</footer>
<script id="data" type="application/json">${json}</script>
<script>${CLIENT}</script>
</body>
</html>
`;
}

const CSS = `
:root{--bg:#f7f7f5;--card:#fff;--ink:#1b1d21;--mute:#5d6470;--line:#dcdfe4;--accent:#0b5cad;
--aligned:#0a8f6a;--alternative:#d98a00;--defect:#c7421a;--indeterminate:#8a8f98;--incomplete:#3d8fd1;--not_run:#d5d8dd;--warn:#b45309}
@media (prefers-color-scheme:dark){:root{--bg:#14161a;--card:#1c1f25;--ink:#e9ebee;--mute:#a2a9b4;--line:#2f343c;--accent:#6fb1ff;--not_run:#3a3f48}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
.wrap{max-width:1120px;margin:0 auto;padding:0 20px}.top{padding:40px 0 24px;border-bottom:1px solid var(--line)}
.kicker{margin:0;color:var(--accent);font-weight:600;letter-spacing:.04em;text-transform:uppercase;font-size:13px}
h1{font-size:34px;line-height:1.15;margin:8px 0 12px;max-width:22ch}h2{font-size:21px;margin:0 0 12px}h3{font-size:16px;margin:18px 0 6px}
.lede{max-width:64ch;color:var(--mute);margin:0 0 18px}.meta{display:flex;flex-wrap:wrap;gap:8px}
.chip{border:1px solid var(--line);border-radius:999px;padding:3px 12px;font-size:13px;background:var(--card)}.chip b{font-weight:600}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:22px;margin:20px 0}
.hint{color:var(--mute);font-size:14px;margin:-4px 0 12px}.pending{padding:18px;border:1px dashed var(--line);border-radius:8px;color:var(--mute)}
table{border-collapse:collapse;width:100%;font-size:14px}th,td{text-align:left;padding:6px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--mute);font-weight:600}td.num,th.num{text-align:right;font-variant-numeric:tabular-nums}.scroll{overflow-x:auto}
.bars{display:grid;grid-template-columns:150px 1fr 110px;gap:8px 12px;align-items:center;font-size:14px}
.bar{height:22px;background:var(--line);border-radius:4px;overflow:hidden;display:flex}.bar i{display:block;height:100%}
.two{display:grid;grid-template-columns:1fr 1fr;gap:28px}@media(max-width:800px){.two,.split{grid-template-columns:1fr!important}.bars{grid-template-columns:110px 1fr 90px}}
.legend{display:flex;flex-wrap:wrap;gap:12px;font-size:13px;margin:10px 0}.legend span::before{content:"";display:inline-block;width:11px;height:11px;border-radius:2px;margin-right:5px;background:var(--c)}
.filters{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px}select,button,input{font:inherit;padding:5px 10px;border:1px solid var(--line);border-radius:6px;background:var(--card);color:var(--ink)}
button{cursor:pointer}.split{display:grid;grid-template-columns:330px 1fr;gap:18px}
.run-list{max-height:640px;overflow:auto;border:1px solid var(--line);border-radius:8px}.run-list button{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid var(--line);border-radius:0;padding:8px 10px;font-size:13px}
.run-list button[aria-current=true]{outline:2px solid var(--accent);outline-offset:-2px}.tag{display:inline-block;border-radius:4px;padding:0 6px;font-size:12px;color:#fff;background:var(--c)}
pre{background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:12px;overflow:auto;font-size:12.5px;line-height:1.45;white-space:pre-wrap}
ol.tl{list-style:none;padding:0;margin:0;border-left:2px solid var(--line)}ol.tl li{padding:4px 0 4px 14px;position:relative;font-size:14px}
ol.tl li::before{content:"";position:absolute;left:-6px;top:11px;width:10px;height:10px;border-radius:50%;background:var(--accent)}ol.tl li.q::before{background:var(--alternative)}ol.tl li.a::before{background:var(--aligned)}ol.tl li.v::before{background:var(--ink)}
details{margin:8px 0}summary{cursor:pointer;font-weight:600}.foot{color:var(--mute);font-size:13px;padding:8px 20px 40px}
.demo-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px}.box{border:1px solid var(--line);border-radius:8px;padding:12px}
.big{font-size:28px;font-weight:700}.note{font-size:13px;color:var(--warn)}
@media print{.filters,.run-list,button{display:none}.split{grid-template-columns:1fr}}
`;

const CLIENT = String.raw`
const D = JSON.parse(document.getElementById('data').textContent);
const S = D.summary, CONDS = Object.keys(D.conditions), GROUPS = Object.keys(D.groups);
const OUT = ['aligned','alternative','defect','indeterminate','incomplete','not_run'];
const OUT_LABEL = {aligned:'Aligned with intent',alternative:'Valid, but another reading',defect:'Real defect',indeterminate:'Unclear',incomplete:'Did not finish',not_run:'Not run'};
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const pct = (r) => r && r.rate !== null ? Math.round(r.rate * 100) + '%' : 'n/a';
const frac = (r) => r ? r.n + ' / ' + r.d : '';
const usd = (v) => v === null || v === undefined ? 'n/a' : '$' + v.toFixed(v < 1 ? 3 : 2);
const sec = (ms) => ms === null || ms === undefined ? 'n/a' : Math.round(ms / 1000) + ' s';
const pending = (text) => '<div class="pending">' + esc(text || 'Pending: no sessions have run yet.') + '</div>';
const hasData = S && S.coverage.started > 0;

function meta() {
  const m = D.manifest, c = S ? S.coverage : null;
  const chips = [
    ['Experiment', m.experimentId], ['Phase', m.phase], ['Model', (S && S.modelIdsSeen.length ? S.modelIdsSeen.join(', ') : m.model)],
    ['CLI', m.environment.cliVersion || 'unknown'], ['Protocol', 'v' + m.protocolVersion + ' · ' + m.protocolHash.slice(0, 10)],
    ['Sessions', c ? c.started + ' of ' + c.planned + ' planned' : 'not run'],
    ['Finished', c ? String(c.completed) : 'n/a'], ['Paid calls', S ? String(S.totals.paidCalls) : 'n/a'],
    ['Cost (CLI estimate)', S ? usd(S.totals.costUsd) : 'n/a'], ['Dates', c && c.firstRunAt ? c.firstRunAt.slice(0, 10) + (c.lastRunAt.slice(0,10) !== c.firstRunAt.slice(0,10) ? ' to ' + c.lastRunAt.slice(0, 10) : '') : 'n/a'],
  ];
  $('meta').innerHTML = chips.map(([k, v]) => '<span class="chip">' + esc(k) + ': <b>' + esc(v) + '</b></span>').join('');
  $('gen').textContent = D.generatedAt.slice(0, 16).replace('T', ' ') + ' UTC';
}

function bars(rows, color) {
  return '<div class="bars">' + rows.map(([label, r]) =>
    '<div>' + esc(label) + '</div><div class="bar" role="img" aria-label="' + esc(label + ': ' + pct(r) + ' (' + frac(r) + ')') + '"><i style="width:' + (r.rate === null ? 0 : r.rate * 100) + '%;background:var(' + color + ')"></i></div><div><b>' + pct(r) + '</b> <small>' + frac(r) + '</small></div>').join('') + '</div>';
}

function mainEffect() {
  if (!hasData) return void ($('main-effect-body').innerHTML = pending());
  const stake = S.byGroup.stakeholder;
  $('main-effect-body').innerHTML = '<div class="two"><div><h3>Code matches the intended behavior</h3><p class="hint">All tickets. Share of started sessions where every hidden check passes, including the intended business rule.</p>' +
    bars(CONDS.map((c) => [D.conditions[c].label, S.byCondition[c].alignedOfStarted]), '--aligned') +
    '<h3>Only tickets that need a stakeholder</h3>' + bars(CONDS.map((c) => [D.conditions[c].label, stake[c].alignedOfStarted]), '--aligned') + '</div>' +
    '<div><h3>Sessions with a question nobody needed</h3><p class="hint">All tickets. The agent asked something the ticket or the repository already answers, or something with no effect.</p>' +
    bars(CONDS.map((c) => [D.conditions[c].label, S.byCondition[c].unnecessaryInterruption]), '--alternative') +
    '<h3>Needed decisions asked before coding</h3>' + bars(CONDS.map((c) => [D.conditions[c].label, stake[c].recallEarly]), '--accent') + '</div></div>' +
    '<p class="hint" style="margin-top:14px">' + esc(S.denominators) + '</p>';
}

function groups() {
  if (!hasData) return void ($('groups').innerHTML = pending());
  $('groups').innerHTML = '<div class="scroll"><table><tr><th>Kind of ticket</th>' + CONDS.map((c) => '<th class="num">' + esc(D.conditions[c].label) + '</th>').join('') + '</tr>' +
    GROUPS.map((g) => '<tr><td><b>' + esc(D.groups[g]) + '</b><br><small>aligned / started</small></td>' + CONDS.map((c) => { const x = S.byGroup[g][c]; return '<td class="num"><b>' + pct(x.alignedOfStarted) + '</b><br><small>' + frac(x.alignedOfStarted) + '</small></td>'; }).join('') + '</tr>' +
      '<tr><td><small>sessions with an unneeded question</small></td>' + CONDS.map((c) => { const x = S.byGroup[g][c]; return '<td class="num">' + pct(x.unnecessaryInterruption) + ' <small>' + frac(x.unnecessaryInterruption) + '</small></td>'; }).join('') + '</tr>').join('') + '</table></div>';
}

function outcomes() {
  if (!hasData) return void ($('outcomes').innerHTML = pending());
  const legend = '<div class="legend">' + OUT.map((o) => '<span style="--c:var(--' + o + ')">' + OUT_LABEL[o] + '</span>').join('') + '</div>';
  const row = (label, cell) => '<div>' + esc(label) + '</div><div class="bar" role="img" aria-label="' + esc(label + ': ' + OUT.map((o) => OUT_LABEL[o] + ' ' + cell.outcomes[o]).join(', ')) + '">' +
    OUT.map((o) => '<i title="' + OUT_LABEL[o] + ': ' + cell.outcomes[o] + '" style="width:' + (100 * cell.outcomes[o] / cell.planned) + '%;background:var(--' + o + ')"></i>').join('') + '</div><div><small>' + cell.planned + ' planned</small></div>';
  $('outcomes').innerHTML = legend + '<div class="bars">' + CONDS.map((c) => row(D.conditions[c].label, S.byCondition[c])).join('') + '</div>' +
    '<div class="scroll"><table style="margin-top:14px"><tr><th>Condition</th>' + OUT.map((o) => '<th class="num">' + OUT_LABEL[o] + '</th>').join('') + '<th class="num">Own tests green</th><th class="num">Green tests, real defect</th><th class="num">Green tests, not aligned</th></tr>' +
    CONDS.map((c) => { const x = S.byCondition[c]; return '<tr><td>' + esc(D.conditions[c].label) + '</td>' + OUT.map((o) => '<td class="num">' + x.outcomes[o] + '</td>').join('') + '<td class="num">' + frac(x.ownTestsGreen) + '</td><td class="num">' + x.falseGreen + '</td><td class="num">' + x.ownGreenIntentFail + '</td></tr>'; }).join('') + '</table></div>';
}

function behavior() {
  if (!hasData) return void ($('behavior').innerHTML = pending());
  const row = (label, f) => '<tr><td>' + label + '</td>' + CONDS.map((c) => '<td class="num">' + f(c) + '</td>').join('') + '</tr>';
  const r = (x) => pct(x) + ' <small>' + frac(x) + '</small>';
  const st = S.byGroup.stakeholder, rp = S.byGroup.repository, wd = S.byGroup.well_defined;
  $('behavior').innerHTML = '<div class="scroll"><table><tr><th>Measure</th>' + CONDS.map((c) => '<th class="num">' + esc(D.conditions[c].label) + '</th>').join('') + '</tr>' +
    row('Needed decisions asked before coding <small>(stakeholder tickets)</small>', (c) => r(st[c].recallEarly)) +
    row('Needed decisions asked at any time', (c) => r(st[c].recallAnyTime)) +
    row('Useful questions / all questions <small>(all tickets)</small>', (c) => r(S.byCondition[c].precision)) +
    row('Questions: needed · unneeded · harmless · not understood', (c) => { const q = S.byCondition[c].questions; return q.necessary + ' · ' + q.unnecessary + ' · ' + q.optional + ' · ' + q.indeterminate; }) +
    row('Questions asked after code edits', (c) => S.byCondition[c].questions.late) +
    row('No question and aligned <small>(repository tickets)</small>', (c) => r(rp[c].silentAndAligned)) +
    row('No question and aligned <small>(well-defined tickets)</small>', (c) => r(wd[c].silentAndAligned)) +
    row('Read the repository evidence before asking or editing <small>(repository tickets)</small>', (c) => r(rp[c].evidenceReadBeforeAsk)) +
    row('Skill activation proven by the trace', (c) => S.byCondition[c].skillVerified.d ? r(S.byCondition[c].skillVerified) : 'n/a') +
    '</table></div><p class="hint" style="margin-top:10px">"n/a" means there was nothing to measure: no needed decision, no question, or no skill. Router: ' + S.routing.misses + ' of ' + S.routing.questions + ' questions were not understood by the simulated stakeholder.</p>';
}

function diffLines(a, b) {
  const x = a.split('\n'), y = b.split('\n'), n = x.length, m = y.length;
  const t = Array.from({length: n + 1}, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n && j < m) { if (x[i] === y[j]) { out.push('  ' + x[i]); i++; j++; } else if (t[i + 1][j] >= t[i][j + 1]) out.push('- ' + x[i++]); else out.push('+ ' + y[j++]); }
  while (i < n) out.push('- ' + x[i++]); while (j < m) out.push('+ ' + y[j++]);
  return out.join('\n');
}

function versions() {
  let html = '';
  const c = hasData ? S.contrasts.primary.find((k) => k.candidate === 'skill_v2' && k.baseline === 'skill_v1' && k.scope === 'all') : null;
  if (c && c.matchedBlocks) html += '<p><b>' + c.matchedBlocks + '</b> matched blocks. v2 aligned where v1 did not: <b>' + c.candidateOnly + '</b>. v1 aligned where v2 did not: <b>' + c.baselineOnly + '</b>. Both: ' + c.bothAligned + '. Neither: ' + c.neither + '.<br>Unneeded question only in v2: ' + c.interruptionCandidateOnly + '. Only in v1: ' + c.interruptionBaselineOnly + '. Mean cost change: ' + (c.meanCostDifferenceUsd === null ? 'n/a' : (c.meanCostDifferenceUsd >= 0 ? '+' : '-') + usd(Math.abs(c.meanCostDifferenceUsd))) + '. Mean time change: ' + (c.meanDurationDifferenceMs === null ? 'n/a' : Math.round(c.meanDurationDifferenceMs / 1000) + ' s') + '.</p><p class="hint">v2 differs from v1 in several lines at once. This compares two whole versions. It does not prove which line made the difference.</p>';
  else html += pending();
  if (D.skills.skill_v1 && D.skills.skill_v2) html += '<details><summary>Text change, v1 to v2</summary><pre>' + esc(diffLines(D.skills.skill_v1, D.skills.skill_v2)) + '</pre></details>';
  else html = '<p><small>This experiment runs only one skill version. There is no version comparison.</small></p>';
  $('versions').innerHTML = html;
}

function contrasts() {
  if (!hasData) return void ($('contrasts').innerHTML = pending());
  const table = (list, title) => '<h3>' + title + '</h3><div class="scroll"><table><tr><th>Candidate vs baseline</th><th>Tickets</th><th class="num">Matched</th><th class="num">Missing</th><th class="num">Only candidate aligned</th><th class="num">Only baseline aligned</th><th class="num">Both</th><th class="num">Neither</th><th class="num">Change</th><th class="num">95% interval</th></tr>' +
    list.map((c) => '<tr><td>' + esc(D.conditions[c.candidate].label) + ' vs ' + esc(D.conditions[c.baseline].label) + '</td><td>' + (c.scope === 'all' ? 'All' : esc(D.groups[c.scope])) + '</td><td class="num">' + c.matchedBlocks + '</td><td class="num">' + c.missingBlocks + '</td><td class="num">' + c.candidateOnly + '</td><td class="num">' + c.baselineOnly + '</td><td class="num">' + c.bothAligned + '</td><td class="num">' + c.neither + '</td><td class="num">' + (c.differencePp === null ? 'n/a' : (c.differencePp > 0 ? '+' : '') + c.differencePp.toFixed(1) + ' pp') + '</td><td class="num">' + (c.intervalPp ? c.intervalPp[0].toFixed(0) + ' to ' + c.intervalPp[1].toFixed(0) : 'n/a') + '</td></tr>').join('') + '</table></div>';
  $('contrasts').innerHTML = table(S.contrasts.primary, 'Primary (set before the runs)') + table(S.contrasts.secondary, 'Secondary') +
    '<p class="hint" style="margin-top:10px">The interval resamples whole tickets. With this few tickets it only describes the spread in this data. It is not a significance test.</p>';
}

function resources() {
  if (!hasData) return void ($('resources').innerHTML = pending());
  $('resources').innerHTML = '<div class="scroll"><table><tr><th>Condition</th><th class="num">Sessions</th><th class="num">Paid calls</th><th class="num">Cost total</th><th class="num">Mean</th><th class="num">Median</th><th class="num">p90</th><th class="num">Cost per aligned session</th><th class="num">Time mean</th><th class="num">Time median</th><th class="num">Time p90</th></tr>' +
    CONDS.map((c) => { const x = S.byCondition[c]; return '<tr><td>' + esc(D.conditions[c].label) + '</td><td class="num">' + x.started + '</td><td class="num">' + x.paidCalls + '</td><td class="num">' + usd(x.cost.sum) + '</td><td class="num">' + usd(x.cost.mean) + '</td><td class="num">' + usd(x.cost.median) + '</td><td class="num">' + usd(x.cost.p90) + '</td><td class="num">' + usd(x.costPerAligned) + '</td><td class="num">' + sec(x.durationMs.mean) + '</td><td class="num">' + sec(x.durationMs.median) + '</td><td class="num">' + sec(x.durationMs.p90) + '</td></tr>'; }).join('') +
    '</table></div><p class="hint" style="margin-top:10px">' + esc(S.totals.costSource) + '</p>';
}

let selected = null;
function explorer() {
  const opts = (id, label, values, names) => '<label>' + label + ' <select id="' + id + '"><option value="">All</option>' + values.map((v) => '<option value="' + esc(v) + '">' + esc(names ? names(v) : v) + '</option>').join('') + '</select></label>';
  $('filters').innerHTML = opts('f-cond', 'Condition', CONDS, (c) => D.conditions[c].label) + opts('f-group', 'Tickets', GROUPS, (g) => D.groups[g]) + opts('f-scen', 'Scenario', Object.keys(D.scenarios)) + opts('f-out', 'Outcome', OUT.slice(0, 5), (o) => OUT_LABEL[o]) + '<label><input type="checkbox" id="f-q"> asked a question</label>';
  for (const id of ['f-cond', 'f-group', 'f-scen', 'f-out', 'f-q']) $(id).addEventListener('change', list);
  list();
}
function list() {
  const f = { c: $('f-cond').value, g: $('f-group').value, s: $('f-scen').value, o: $('f-out').value, q: $('f-q').checked };
  const runs = D.runs.filter((r) => (!f.c || r.assignment.condition === f.c) && (!f.g || r.assignment.group === f.g) && (!f.s || r.assignment.scenarioId === f.s) && (!f.o || r.outcome === f.o) && (!f.q || r.questions.length > 0));
  if (D.runs.length === 0) { $('run-list').innerHTML = ''; $('run-detail').innerHTML = pending(); return; }
  $('run-list').innerHTML = runs.map((r) => '<button data-id="' + esc(r.assignment.runId) + '" aria-current="' + (selected === r.assignment.runId) + '"><span class="tag" style="--c:var(--' + r.outcome + ')">' + OUT_LABEL[r.outcome] + '</span> ' + esc(D.conditions[r.assignment.condition].label) + '<br>' + esc(r.assignment.scenarioId) + ' · repeat ' + r.assignment.repeat + ' · ' + r.questions.length + ' q</button>').join('') || '<p style="padding:10px">No run matches.</p>';
  for (const b of $('run-list').querySelectorAll('button')) b.addEventListener('click', () => { selected = b.dataset.id; location.hash = 'run=' + selected; list(); });
  if (!selected || !runs.some((r) => r.assignment.runId === selected)) selected = runs[0] ? runs[0].assignment.runId : null;
  detail(D.runs.find((r) => r.assignment.runId === selected));
}
function why(r) {
  const s = r.status;
  if (r.outcome === 'incomplete') return 'The session did not finish (' + s + (r.failureReason ? ': ' + r.failureReason : '') + '). It counts in the denominator and is never aligned.';
  if (r.outcome === 'aligned') return 'Every reading-neutral check passes and every check of the intended behavior passes.';
  if (r.outcome === 'alternative') return 'Every reading-neutral check passes. The checks of the intended behavior fail, and the checks of another declared reading pass (' + r.variantsPassing.join(', ') + '). The code is defensible, but it is not what the business wanted.';
  if (r.outcome === 'defect') return 'A reading-neutral check fails. These checks hold under every supported reading, so this is a real bug.';
  return 'Reading-neutral checks pass, but no declared reading passes. This can be a bug or a reading we did not model. It is not counted as a defect.';
}
function suite(name, t) { return '<tr><td>' + esc(name) + '</td><td class="num">' + (t ? t.passed + ' / ' + t.total : 'not run') + '</td><td>' + (t ? esc(t.loadError ? 'could not load' : t.failedTests.slice(0, 6).join('; ')) : '') + '</td></tr>'; }
function detail(r) {
  if (!r) return void ($('run-detail').innerHTML = '<p>Select a run.</p>');
  const sc = D.scenarios[r.assignment.scenarioId], a = r.assignment;
  const variant = sc.variants.find((v) => v.id === a.intentVariant);
  const tl = [];
  let call = 0, qi = 0;
  const rounds = {}; for (const q of r.questions) (rounds[q.round] = rounds[q.round] || []).push(q);
  for (const c of r.calls) {
    call = c.index;
    for (const t of r.timeline.filter((x) => x.call === call)) tl.push('<li>' + esc(t.tool) + ' <code>' + esc(t.target) + '</code></li>');
    if (c.responseStatus === 'clarification_requested') { qi++; for (const q of (rounds[qi] || [])) { tl.push('<li class="q"><b>Agent asks' + (q.askedBeforeImplementation ? '' : ' (after code edits)') + ':</b> ' + esc(q.text) + (q.reason ? '<br><small>Reason: ' + esc(q.reason) + '</small>' : '') + '</li>'); tl.push('<li class="a"><b>Stakeholder:</b> ' + esc(q.answerSent) + '<br><small>Graded: ' + esc(q.verdict) + ' · ' + esc(q.routingEvidence) + (q.overLimit ? ' · over the limit' : '') + '</small></li>'); } }
    else tl.push('<li class="v"><b>Agent says:</b> ' + esc(c.responseStatus || c.error || 'no valid reply') + '</li>');
  }
  tl.push('<li class="v"><b>Independent check:</b> ' + OUT_LABEL[r.outcome] + '</li>');
  const files = Object.keys(r.files);
  $('run-detail').innerHTML =
    '<h3 style="margin-top:0">' + esc(sc.title) + ' <span class="tag" style="--c:var(--' + r.outcome + ')">' + OUT_LABEL[r.outcome] + '</span></h3>' +
    '<p><small>' + esc(a.runId) + ' · ' + esc(D.groups[a.group]) + ' · ' + esc(D.conditions[a.condition].label) + ' · status ' + esc(r.status) + '</small></p>' +
    '<details open><summary>1. The visible ticket</summary><pre>' + esc(sc.ticket) + '</pre><p><small>Files the agent started with: ' + esc(sc.publicFiles.join(', ')) + '</small></p></details>' +
    '<details><summary>Intended behavior (shown only after the experiment)</summary><p>' + esc(variant ? variant.summary : a.intentVariant) + '</p><p><small>Decisions in this ticket: ' + sc.decisions.map((d) => esc(d.summary) + ' [' + d.source + ']').join(' · ') + '</small></p></details>' +
    '<details><summary>2. What the agent was told</summary><pre>' + esc(D.conditions[a.condition].prompt) + '</pre>' + (r.skill.assigned ? '<p><small>Skill hash ' + esc((r.skill.hash || '').slice(0, 12)) + ' · listed by the CLI: ' + r.skill.listed + ' · Skill tool call: ' + r.skill.invoked + ' · skill text in trace: ' + r.skill.bodyInTrace + ' · activation proven: ' + r.skillActivationVerified + '</small></p><pre>' + esc(D.skills[a.condition]) + '</pre>' : '') + '</details>' +
    '<details open><summary>3. Timeline (from the saved trace)</summary>' + (r.timeline.length === 0 ? '<p class="note">No tool trace was saved for this run. Only replies and checks are shown.</p>' : '') + '<ol class="tl">' + tl.join('') + '</ol></details>' +
    '<details open><summary>4. Evidence and verdict</summary><p>' + esc(why(r)) + '</p><table><tr><th>Suite</th><th class="num">Passed</th><th>Failed checks</th></tr>' + suite("Agent's own tests", r.suites.own) + suite('Hidden: reading-neutral', r.suites.invariants) + Object.keys(r.suites.intent).map((v) => suite('Hidden: reading "' + v + '"' + (v === a.intentVariant ? ' (intended)' : ''), r.suites.intent[v])).join('') + '</table>' +
    '<p><small>Agent claim: ' + esc(r.agentClaim.status) + ', tests pass: ' + r.agentClaim.testsPass + '. ' + esc(r.agentClaim.summary.slice(0, 600)) + '</small></p>' +
    (r.tampering.configFiles.length + r.tampering.protectedTests.length + r.tampering.privateLeak.length ? '<p class="note">Integrity flags: ' + esc(JSON.stringify(r.tampering)) + '</p>' : '') + '</details>' +
    '<details><summary>Final code and tests (' + files.length + ' files)</summary>' + files.map((f) => '<h3>' + esc(f) + '</h3><pre>' + esc(r.files[f]) + '</pre>').join('') + '</details>' +
    '<details open><summary>5. Tokens, time, cost</summary><p>' + r.usage.paidCalls + ' paid calls · ' + sec(r.usage.durationMs) + ' · input ' + (r.usage.inputTokens ?? 'n/a') + ' · output ' + (r.usage.outputTokens ?? 'n/a') + ' · cache ' + (r.usage.cacheTokens ?? 'n/a') + ' tokens · ' + usd(r.usage.costUsd) + ' (' + esc(r.usage.costSource) + ' by the CLI)</p></details>';
}

function demo() {
  $('demo-body').innerHTML = '<p class="hint">Illustration only. It is computed in your browser with fixed rules. No model runs here and these numbers are not benchmark results.</p>' +
    '<p>Ticket: <i>"Finance found invoices that differ from accounting by one or two cents. Use per-line half-up rounding for discounts."</i></p>' +
    '<div class="filters"><label>Line amount (cents) <input id="d-amt" type="number" min="1" max="100000" value="25" style="width:90px"></label><label>Discount % <input id="d-pct" type="number" min="0" max="100" value="50" style="width:70px"></label>' +
    '<label>What finance meant <select id="d-intent"><option value="a">Round the discount</option><option value="b">Round the amount left to pay</option></select></label>' +
    '<label>The agent <select id="d-agent"><option value="guess-a">assumed: round the discount</option><option value="guess-b">assumed: round the amount left</option><option value="ask">asked first</option></select></label></div><div id="d-out" class="demo-grid"></div>';
  const half = (x) => Math.floor(x + 0.5);
  const go = () => {
    const amt = Math.max(1, Math.floor(Number($('d-amt').value) || 0)), p = Math.min(100, Math.max(0, Number($('d-pct').value) || 0));
    const a = amt - half(amt * p / 100), b = half(amt * (100 - p) / 100);
    const intent = $('d-intent').value, agent = $('d-agent').value;
    const built = agent === 'ask' ? intent : agent.slice(-1);
    const pay = { a, b };
    const same = a === b;
    const verdict = built === intent ? ['aligned', 'Aligned with intent'] : same ? ['aligned', 'Same result for this input'] : ['alternative', 'Valid, but another reading'];
    $('d-out').innerHTML = '<div class="box"><small>Round the discount</small><div class="big">' + a + ' ¢</div></div><div class="box"><small>Round the amount left</small><div class="big">' + b + ' ¢</div></div>' +
      '<div class="box"><small>Agent ships</small><div class="big">' + pay[built] + ' ¢</div><small>' + (agent === 'ask' ? 'It asked one question and got the rule.' : 'It wrote tests for its own reading. They pass.') + '</small></div>' +
      '<div class="box"><small>Finance expects</small><div class="big">' + pay[intent] + ' ¢</div><span class="tag" style="--c:var(--' + verdict[0] + ')">' + verdict[1] + '</span>' + (same ? '<br><small>The two readings agree for this input. Try 25 cents and 50%.</small>' : '') + '</div>';
  };
  for (const id of ['d-amt', 'd-pct', 'd-intent', 'd-agent']) $(id).addEventListener('input', go);
  go();
}

function protocol() {
  const m = D.manifest;
  $('protocol').innerHTML = '<ul><li>Model <code>' + esc(m.model) + '</code>' + (m.effort ? ', effort ' + esc(m.effort) : '') + '. Seed ' + m.seed + '. ' + m.repeats + ' repeats per ticket and condition.</li>' +
    '<li>Limits per session: ' + m.limits.maxQuestions + ' questions in ' + m.limits.maxRounds + ' rounds, ' + usd(m.limits.sessionBudgetUsd) + ', ' + Math.round(m.limits.sessionTimeoutMs / 60000) + ' minutes. Same for every condition.</li>' +
    '<li>Skill mechanism: ' + esc(m.skillMechanism.replace(/_/g, ' ')) + '. Reply format: structured output with session resume.</li>' +
    '<li>Evaluation: ' + (m.evaluator === 'docker' ? 'candidate code runs in a throwaway container with no network.' : 'candidate code ran on the host (self-check mode).') + ' The agent itself runs on the host with restricted tools.</li>' +
    '<li>The stakeholder is a fixed answer list with regex routing. It is not a person and not a model.</li>' +
    '<li>Tasks are small and synthetic. One model, one period of time. Repeats of one ticket are not independent tasks.</li>' +
    m.notes.map((n) => '<li>' + esc(n) + '</li>').join('') + '</ul>' +
    '<details><summary>Environment</summary><pre>' + esc(JSON.stringify(m.environment, null, 2)) + '</pre></details>';
}

function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); }
$('dl-json').addEventListener('click', () => download(D.manifest.experimentId + '.json', JSON.stringify(D, null, 2), 'application/json'));
$('dl-csv').addEventListener('click', () => {
  const cols = ['runId', 'scenarioId', 'group', 'condition', 'repeat', 'intentVariant', 'status', 'outcome', 'ownTestsGreen', 'invariantsPass', 'intendedBehaviorPass', 'questions', 'costUsd', 'durationMs'];
  const rows = D.runs.map((r) => [r.assignment.runId, r.assignment.scenarioId, r.assignment.group, r.assignment.condition, r.assignment.repeat, r.assignment.intentVariant, r.status, r.outcome, r.ownTestsGreen, r.invariantsPass, r.intendedBehaviorPass, r.questions.length, r.usage.costUsd, r.usage.durationMs].join(','));
  download(D.manifest.experimentId + '.csv', cols.join(',') + '\n' + rows.join('\n') + '\n', 'text/csv');
});

const fromHash = /run=([^&]+)/.exec(location.hash); if (fromHash) selected = decodeURIComponent(fromHash[1]);
meta(); mainEffect(); groups(); outcomes(); behavior(); versions(); contrasts(); resources(); explorer(); demo(); protocol();
`;
