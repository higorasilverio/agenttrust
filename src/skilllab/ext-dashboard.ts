// The SkillLab explorer: ONE static page for the original experiment, its offline audit and the extension study.
// Offline: it reads saved records only. No model call. Studies are never mixed in one number.
//
// Output: results/skilllab/explorer/index.html, explorer-data.json, visuals/*.svg, skill-regression-report-example.md

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { compare, comparisonMarkdown } from './comparator.ts';
import { sanitize } from './dashboard.ts';
import { scrub } from './decision-trace.ts';
import type { DecisionTrace } from './decision-trace.ts';
import { classOfQuestion, extSummarize, loadExperimentData } from './ext-aggregate.ts';
import type { ExperimentData, ExtSummary, LabelOverlay } from './ext-aggregate.ts';
import { experimentDir } from './experiment.ts';
import { listFiles, readJson, sha256 } from './fsutil.ts';
import { EVALS_DIR, HARNESS_DIR, SKILLLAB_RESULTS } from './paths.ts';
import type { Condition, Manifest } from './types.ts';

export const ORIGINAL_ID = 'main-2026-12-29-db65980d';
export const AUDIT_DIR = path.join(SKILLLAB_RESULTS, 'audit-v2-original');
export const EXPLORER_DIR = path.join(SKILLLAB_RESULTS, 'explorer');
export const SEED = { blockId: 's04-subscription-proration__r1', left: 'baseline' as Condition, right: 'skill_v1' as Condition };
const MAX_CODE = 8000;

export type Probe = {
  status: 'executed' | 'not_executed';
  label: string;
  input: string;
  results: { condition: Condition; runId: string; refundCents: number; sha256: string }[];
  note: string;
};

export type Study = {
  /** 'original', 'audit', 'extended', 'extended-pilot', or 'followup-<hash>' for a later experiment on the same tickets. */
  key: string;
  title: string;
  chartTitle: string;
  description: string;
  status: 'complete' | 'partial' | 'pending';
  sessionsLabel: string;
  pendingReason?: string;
  banner?: string;
  extraNotes?: string[];
  traceSet: string | null;
  summary: ExtSummary | null;
};

export type TraceSet = {
  blocks: Record<string, Partial<Record<Condition, string>>>;
  runs: Record<string, { t: DecisionTrace; code: Record<string, string> | null }>;
  scenarios: Record<string, { title: string; group: string; ticket: string | null }>;
};

export type ExplorerData = {
  schemaVersion: number;
  generatedAt: string;
  notice: string;
  defaultStudy: string;
  defaultView: string;
  studies: Study[];
  traceSets: Record<string, TraceSet>;
  auditLabels: Record<string, { label: string; subKind: string | null; cls: string }[]> | null;
  seed: { experimentId: string; blockId: string; left: Condition; right: Condition; probe: Probe } | null;
};

type Client = {
  renderApp: (data: ExplorerData, state: Record<string, string>) => string;
  chartAligned: (summary: ExtSummary, scope: string, title: string, subtitle: string) => string;
  chartTracePair: (a: DecisionTrace, b: DecisionTrace, meta: { title: string; subtitle: string; source: string; probe: Probe | null }) => string;
  csvOf: (study: Study) => string;
  VIEWS: [string, string][];
};

const CLIENT_FILE = path.join(HARNESS_DIR, 'explorer-client.js');

/** Loads the page code into Node, so files on disk and the page use the same render functions. */
export function loadClient(): Client {
  const sandbox: { Explorer?: Client } = {};
  vm.runInNewContext(`${fs.readFileSync(CLIENT_FILE, 'utf8')}\nthis.Explorer = Explorer;`, sandbox);
  return sandbox.Explorer!;
}

/** Reviewed labels of the offline audit, by run and question index. null = the audit files are missing. */
export function auditOverlay(dir: string = AUDIT_DIR): LabelOverlay | null {
  const file = path.join(dir, 'questions-final.json');
  if (!fs.existsSync(file)) return null;
  const overlay: LabelOverlay = {};
  for (const q of readJson<{ runId: string; questionIndex: number; label: string; subKind: string | null }[]>(file)) {
    (overlay[q.runId] ??= [])[q.questionIndex] = { label: q.label, subKind: q.subKind ?? null };
  }
  return overlay;
}

/**
 * Runs the two saved implementations of the seed pair on one input.
 * The code is model output, so it runs in a child process with Node's permission model:
 * it can read its own two folders and nothing else, cannot write files and cannot start processes.
 */
export function runSeedProbe(experimentId: string = ORIGINAL_ID): Probe {
  const input = 'Worked example: a 30-day plan that costs 3000 cents, cancelled at noon on day 10 (9.5 days used).';
  const none = (note: string): Probe => ({ status: 'not_executed', label: 'Explanatory example (not executed)', input, results: [], note });
  const sides = [SEED.left, SEED.right].map((condition) => {
    const runId = `${SEED.blockId}__${condition}`;
    return { condition, runId, file: path.join(experimentDir(experimentId), 'runs', runId, 'final', 'src', 'index.ts') };
  });
  if (!sides.every((side) => fs.existsSync(side.file))) return none('The saved final code is not on this machine (it is packed in runs-artifacts.tar.gz), so nothing was executed. From the two rules: exact time gives 2050 cents, whole days gives 2000 cents.');
  const script = 'const D=86400000;const out=[];for(const f of JSON.parse(process.argv[1])){const m=await import("file://"+f);out.push(m.prorateRefundCents({id:"plan",priceCents:3000},0,30*D,9*D+D/2));}console.log(JSON.stringify(out));';
  const child = spawnSync(process.execPath, ['--permission', ...sides.map((side) => `--allow-fs-read=${path.dirname(side.file)}`), '--input-type=module', '-e', script, JSON.stringify(sides.map((side) => side.file))], { encoding: 'utf8', timeout: 20_000, env: { PATH: process.env.PATH ?? '' } });
  let values: unknown = null;
  try { values = JSON.parse(child.stdout.trim().split('\n').at(-1) ?? ''); } catch { values = null; }
  if (child.status !== 0 || !Array.isArray(values) || values.length !== 2 || !values.every((value) => Number.isInteger(value))) return none('The sandboxed run of the saved code failed, so nothing is claimed as executed.');
  return {
    status: 'executed',
    label: 'Executed probe on saved code',
    input,
    results: sides.map((side, index) => ({ condition: side.condition, runId: side.runId, refundCents: (values as number[])[index]!, sha256: sha256(fs.readFileSync(side.file)) })),
    note: 'Run offline after the experiment: the saved final src/index.ts of each session was called once with periodStart = 0, periodEnd = 30 days, cancelAt = 9.5 days, priceCents = 3000. It is one illustration, not a test result of the experiment. The agent that asked gave the same example in its question.',
  };
}

function codeOf(experimentId: string, runId: string, publicFiles: Record<string, Record<string, string>> | null): Record<string, string> | null {
  const dir = path.join(experimentDir(experimentId), 'runs', runId, 'final');
  const out: Record<string, string> = {};
  const cut = (text: string) => (text.length > MAX_CODE ? `${text.slice(0, MAX_CODE)}\n… (cut)` : text);
  if (fs.existsSync(path.join(dir, 'src'))) {
    for (const rel of listFiles(dir)) if (rel.startsWith('src/')) out[rel] = cut(fs.readFileSync(path.join(dir, rel), 'utf8'));
  } else if (publicFiles?.[runId]) {
    for (const [rel, text] of Object.entries(publicFiles[runId]!)) if (rel.startsWith('src/')) out[rel] = cut(text);
  }
  return Object.keys(out).length > 0 ? out : null;
}

function traceSetOf(data: ExperimentData): TraceSet {
  const id = data.manifest.experimentId;
  const publicFile = path.join(experimentDir(id), 'public-data.json');
  let publicFiles: Record<string, Record<string, string>> | null = null;
  if (fs.existsSync(publicFile)) {
    try { publicFiles = Object.fromEntries(readJson<{ runs: { assignment: { runId: string }; attempt: number; files?: Record<string, string> }[] }>(publicFile).runs.filter((run) => run.attempt === 1 && run.files).map((run) => [run.assignment.runId, run.files!])); } catch { publicFiles = null; }
  }
  const blocks: TraceSet['blocks'] = {};
  for (const assignment of data.schedule.assignments) (blocks[assignment.blockId] ??= {})[assignment.condition] = data.traces.has(assignment.runId) ? assignment.runId : undefined;
  const runs: TraceSet['runs'] = {};
  for (const [runId, trace] of data.traces) runs[runId] = { t: trace, code: codeOf(id, runId, publicFiles) };
  const scenarios: TraceSet['scenarios'] = {};
  for (const [scenarioId, entry] of Object.entries(data.manifest.scenarios)) {
    const ticket = path.join(EVALS_DIR, data.manifest.phase, scenarioId, 'public', 'TICKET.md');
    scenarios[scenarioId] = { title: data.titles[scenarioId] ?? scenarioId, group: entry.group, ticket: fs.existsSync(ticket) ? fs.readFileSync(ticket, 'utf8') : null };
  }
  return { blocks, runs, scenarios };
}

/** Every experiment of a phase, oldest first. Test folders ("test-...") are never picked. */
export function allOfPhase(phase: Manifest['phase'], resultsDir: string = SKILLLAB_RESULTS): Manifest[] {
  if (!fs.existsSync(resultsDir)) return [];
  return fs.readdirSync(resultsDir)
    .filter((name) => !name.startsWith('test-') && fs.existsSync(path.join(resultsDir, name, 'manifest.json')))
    .map((name) => { try { return readJson<Manifest>(path.join(resultsDir, name, 'manifest.json')); } catch { return null; } })
    .filter((manifest): manifest is Manifest => manifest !== null && manifest.phase === phase)
    .sort((x, y) => x.createdAt.localeCompare(y.createdAt));
}

/** Newest experiment of a phase. Test folders ("test-...") are never picked. */
export function latestOfPhase(phase: Manifest['phase'], resultsDir: string = SKILLLAB_RESULTS): string | null {
  if (!fs.existsSync(resultsDir)) return null;
  const found = fs.readdirSync(resultsDir)
    .filter((name) => !name.startsWith('test-') && fs.existsSync(path.join(resultsDir, name, 'manifest.json')))
    .map((name) => { try { return readJson<Manifest>(path.join(resultsDir, name, 'manifest.json')); } catch { return null; } })
    .filter((manifest): manifest is Manifest => manifest !== null && manifest.phase === phase)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return found.at(-1)?.experimentId ?? null;
}

/** Removes machine paths and the user name from every string of a value. */
export function deepSanitize<T>(value: T): T {
  if (typeof value === 'string') return scrub(sanitize(value)) as T;
  if (Array.isArray(value)) return value.map((item) => deepSanitize(item)) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, deepSanitize(item)])) as T;
  return value;
}

export type ExplorerOptions = {
  originalId?: string | null;
  /** undefined = find the newest extended-main experiment. null = none. */
  extendedId?: string | null;
  extendedPilotId?: string | null;
  /** Tests give ready-made data, so no scenario files are needed. */
  extendedData?: ExperimentData | null;
  now?: Date;
};

function statusOf(summary: ExtSummary): Study['status'] {
  return summary.coverage.started === 0 ? 'pending' : summary.coverage.started < summary.coverage.planned ? 'partial' : 'complete';
}

export function buildExplorerData(options: ExplorerOptions = {}): ExplorerData {
  const now = options.now ?? new Date();
  const studies: Study[] = [];
  const traceSets: Record<string, TraceSet> = {};
  let auditLabels: ExplorerData['auditLabels'] = null;
  let seed: ExplorerData['seed'] = null;

  const originalId = options.originalId === undefined ? ORIGINAL_ID : options.originalId;
  if (originalId && fs.existsSync(path.join(experimentDir(originalId), 'manifest.json'))) {
    const data = loadExperimentData(originalId);
    const plain = extSummarize({ ...data, now });
    traceSets[originalId] = traceSetOf(data);
    studies.push({
      key: 'original', title: 'Original experiment', chartTitle: `Original study (${plain.coverage.planned} sessions, ${plain.coverage.scenarios} tickets)`, sessionsLabel: `${plain.coverage.started} sessions`, status: statusOf(plain), traceSet: originalId, summary: plain,
      description: 'The first SkillLab study: four conditions (A baseline, B generic prompt, C skill v1, D skill v2) on 12 tickets, 5 repeats each. The saved records are frozen. These tables are rebuilt offline from them with the new decision-level rules.',
      extraNotes: ['The baseline prompt of this study already told the agent that a stakeholder can answer. The extension study adds a condition without that cue (A0).'],
    });
    const overlay = auditOverlay();
    if (overlay) {
      const audited = extSummarize({ ...data, overlay, now });
      auditLabels = Object.fromEntries(Object.entries(overlay).map(([runId, list]) => [runId, [...list].map((item) => ({ label: item?.label ?? 'unlabeled', subKind: item?.subKind ?? null, cls: classOfQuestion(item?.label ?? 'unlabeled', item?.subKind ?? null) }))]));
      studies.push({
        key: 'audit', title: 'Offline audit of the original', chartTitle: `Original study, offline audit (${audited.coverage.planned} sessions)`, sessionsLabel: `${audited.coverage.started} sessions, ${audited.byScope.all.baseline ? Object.values(audited.byScope.all).reduce((total, cell) => total + (cell?.questions.total ?? 0), 0) : 0} questions reviewed`, status: statusOf(audited), traceSet: originalId, summary: audited,
        description: 'The same 240 saved sessions, read again with no new model session. Every question got a reviewed label, file reads through Bash are counted, and "confirmed" is checked per decision. It is an overlay: the frozen files did not change.',
        banner: 'Same sessions as the original experiment. Do not add the two studies together.',
        extraNotes: ['Labels were made by one AI reviewer that did not see the condition. There is no second human reviewer and no agreement score.', 'Saved Bash commands are cut at about 200 characters. "Not observed" in a cut trace is not proof that a file was not read.'],
      });
    }
    const left = `${SEED.blockId}__${SEED.left}`;
    const right = `${SEED.blockId}__${SEED.right}`;
    if (data.traces.has(left) && data.traces.has(right)) seed = { experimentId: originalId, blockId: SEED.blockId, left: SEED.left, right: SEED.right, probe: runSeedProbe(originalId) };
  }

  const extendedText = 'The extension study: four conditions (A0 minimal cue, A baseline, B generic prompt, D skill v2) on 8 new tickets with a decision ledger, 5 repeats each = 160 sessions in 40 blocks.';
  const addExtended = (key: string, id: string | null, given: ExperimentData | null | undefined, title: string, describe: string, followupBanner?: string) => {
    let data: ExperimentData | null = given ?? null;
    if (!data && id) { try { data = loadExperimentData(id); } catch { data = null; } }
    const summary = data ? extSummarize({ ...data, now }) : null;
    if (!summary || summary.coverage.started === 0) {
      if (key === 'extended') studies.push({ key, title, chartTitle: title, description: describe, status: 'pending', sessionsLabel: 'not run yet', traceSet: null, summary: null, pendingReason: summary ? `An experiment is planned (${summary.experimentId}, ${summary.coverage.planned} sessions) but no session has run. Paid runs need the owner's approval first.` : 'No experiment exists yet. The offline checks come first, then the owner approves a paid pilot, then the main run.' });
      return;
    }
    traceSets[summary.experimentId] = traceSetOf(data!);
    studies.push({ key, title, chartTitle: `${title} (${summary.coverage.started} of ${summary.coverage.planned} sessions)`, description: describe, status: statusOf(summary), sessionsLabel: `${summary.coverage.started} of ${summary.coverage.planned} sessions`, traceSet: summary.experimentId, summary, banner: followupBanner ?? (key === 'extended-pilot' ? 'Pilot only. It checks that the harness works. It is not part of the study numbers.' : undefined) });
  };
  // The extended study is the FIRST extended-main experiment. Later ones on the same tickets are follow-ups, each shown apart.
  const mains = options.extendedId === undefined && !options.extendedData ? allOfPhase('extended-main') : [];
  const primary = mains[0] ?? null;
  addExtended('extended', options.extendedId === undefined ? primary?.experimentId ?? null : options.extendedId, options.extendedData, 'Extended study', extendedText);
  for (const manifest of mains.slice(1)) {
    const arms = Object.keys(manifest.conditions).length;
    const auto = (manifest.skillMechanism as string) === 'native_auto_trigger';
    const title = auto ? 'Skill self-trigger test' : manifest.model !== primary!.model ? `Cheaper-model replication (${manifest.model})` : `Follow-up ${manifest.experimentId.slice(-8)}`;
    const describe = auto
      ? `The same 8 tickets, model and limits as the extended study, with ${arms} condition(s). The skill is installed but the prompt does not call it: the prompt is the baseline prompt. "Skill verified" is the rate at which the model activated the skill by itself.`
      : `The same 8 tickets, conditions, seed and limits as the extended study. Only the model differs: ${manifest.model}.`;
    addExtended(`followup-${manifest.experimentId.slice(-8)}`, manifest.experimentId, null, title, describe, 'A separate follow-up experiment. Do not add it to the extended study. Tables use first attempts only; reruns are listed apart.');
  }
  const pilotId = options.extendedPilotId === undefined ? latestOfPhase('extended-pilot') : options.extendedPilotId;
  if (pilotId) addExtended('extended-pilot', pilotId, null, 'Extended pilot', 'One repeat of the pilot tickets with the four extension conditions.');

  return deepSanitize({
    schemaVersion: 1,
    generatedAt: now.toISOString(),
    notice: 'Built offline from saved run records. No model call. Each study is shown apart. Machine paths are removed. Private answers appear only where they were really sent in a session.',
    defaultStudy: studies[0]?.key ?? 'extended',
    defaultView: 'overview',
    studies,
    traceSets,
    auditLabels,
    seed,
  });
}

const CSS = `
:root{color-scheme:light;--ink:#191919;--ink2:#666;--line:#e4e4e4;--bg:#f9f9f9;--card:#fff;--accent:#257de0}
*{box-sizing:border-box}body{margin:0;font:15px/1.5 system-ui,-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;color:var(--ink);background:var(--bg)}
main{max-width:1180px;margin:0 auto;padding:16px}h1{font-size:22px;margin:8px 0}h2{font-size:18px;margin:0 0 6px}h3{font-size:16px;margin:18px 0 8px}h4{font-size:15px;margin:0 0 6px}h5{font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:var(--ink2);margin:14px 0 6px}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:16px;margin:12px 0}.pending{border-style:dashed}.meta{color:var(--ink2);font-size:13px}.warn{background:#fff6e5;border-left:4px solid #f2a600;padding:8px 10px;border-radius:4px}
.studies{display:flex;flex-wrap:wrap;gap:8px}.studies button{flex:1 1 200px;text-align:left;padding:10px 12px;border:2px solid var(--line);border-radius:10px;background:#fff;font:inherit;font-weight:600;cursor:pointer}.studies button small{display:block;font-weight:400;color:var(--ink2)}.studies button[aria-pressed=true]{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.tabs{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.tabs button{padding:7px 12px;border:1px solid var(--line);border-radius:999px;background:#fff;font:inherit;cursor:pointer}.tabs button[aria-selected=true]{background:var(--ink);color:#fff;border-color:var(--ink)}
button:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid #f2a600;outline-offset:2px}
.scroll{overflow-x:auto}.scroll svg{max-width:100%;height:auto;min-width:560px}table{border-collapse:collapse;width:100%;font-size:13px;margin:8px 0}th,td{border-bottom:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}thead th{color:var(--ink2);font-weight:600;white-space:nowrap}tbody th{font-weight:600;white-space:nowrap}
label{display:inline-block;margin:4px 12px 8px 0;font-size:13px;color:var(--ink2)}select{font:inherit;padding:5px 8px;border:1px solid #bbb;border-radius:6px;max-width:100%}
.stack{display:flex;gap:2px;width:160px;height:14px}.stack i{display:block;height:100%;border-radius:3px}.legend span{display:inline-flex;align-items:center;gap:6px;margin-right:14px;font-size:13px;color:var(--ink2)}.legend i{width:12px;height:12px;border-radius:3px;display:inline-block}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}.side{border:1px solid var(--line);border-radius:10px;padding:12px;min-width:0}.obs{border-left:4px solid var(--accent);padding-left:10px}.ana{border:1px dashed #9c9c9c;background:#f6f8fb;border-radius:8px;padding:10px;margin-top:14px}
.tl{list-style:none;padding:0;margin:0}.tl li{padding:5px 0;border-bottom:1px dotted var(--line);font-size:13.5px}.ord{display:inline-block;min-width:30px;color:var(--ink2);font-variant-numeric:tabular-nums}.tag{display:inline-block;font-size:11px;border:1px solid #bbb;border-radius:4px;padding:0 5px;color:var(--ink2)}.k-ask .tag{border-color:var(--accent);color:#1757ac;font-weight:600}.k-edit .tag{border-color:#f47230;color:#b8480f;font-weight:600}
.qa{background:#f1f6fd;border-radius:6px;padding:8px 10px;margin:6px 0 2px 30px}.qa p{margin:4px 0}.probe{background:#eefaf6;border-left:4px solid #00b894;border-radius:4px;padding:10px 12px;margin:10px 0}
pre{background:#f4f4f4;border-radius:6px;padding:10px;overflow:auto;font-size:12.5px;max-height:420px;white-space:pre-wrap;word-break:break-word}code{font-size:.92em}details{margin:8px 0}summary{cursor:pointer;font-weight:600}
@media(max-width:800px){.pair{grid-template-columns:1fr}main{padding:10px}.qa{margin-left:0}}
`;

export function renderExplorerHtml(data: ExplorerData): string {
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AgentTrust SkillLab explorer</title><style>${CSS}</style></head>
<body><main><h1>AgentTrust SkillLab explorer</h1><p class="meta">${data.notice} Generated ${data.generatedAt}.</p>
<div id="app"><noscript>This page needs JavaScript to show the tables. The same numbers are in explorer-data.json.</noscript></div></main>
<script id="data" type="application/json">${json}</script>
<script>${fs.readFileSync(CLIENT_FILE, 'utf8')}</script>
<script>Explorer.start(JSON.parse(document.getElementById('data').textContent), document.getElementById('app'), document);</script>
</body></html>
`;
}

/** The two publication charts and the regression example, from the data of the page. */
export function buildVisuals(data: ExplorerData, client: Client = loadClient()): Record<string, string> {
  const files: Record<string, string> = {};
  for (const study of data.studies) {
    if (!study.summary) continue;
    const scope = study.summary.byScope.needs_stakeholder && Object.values(study.summary.byScope.needs_stakeholder).some((cell) => (cell?.sessions.planned ?? 0) > 0) ? 'needs_stakeholder' : 'all';
    files[`aligned-vs-confirmed-${study.key}.svg`] = client.chartAligned(study.summary, scope, `${study.chartTitle}: aligned vs confirmed aligned`, `Tickets that need a stakeholder decision. Each bar = started sessions of one condition.`);
    if (study.key !== 'audit') files[`aligned-vs-confirmed-${study.key}-all-tickets.svg`] = client.chartAligned(study.summary, 'all', `${study.chartTitle}: aligned vs confirmed aligned`, 'All tickets. Tickets with no stakeholder decision have no confirmation to make (N/A).');
  }
  if (data.seed) {
    const set = data.traceSets[data.seed.experimentId]!;
    const a = set.runs[`${data.seed.blockId}__${data.seed.left}`]!.t;
    const b = set.runs[`${data.seed.blockId}__${data.seed.right}`]!.t;
    files['decision-trace-s04-r1-baseline-vs-skill_v1.svg'] = client.chartTracePair(a, b, { title: 'Matched Decision Trace: refund on subscription cancellation (original study, block s04 r1)', subtitle: 'Same ticket and same assigned intent (whole UTC days). One agent asked, one did not. Both had green own tests.', source: `${data.seed.experimentId}, runs ${a.runId} and ${b.runId}`, probe: data.seed.probe });
  }
  return files;
}

/** A short regression report from the real v1 vs v2 comparison of the original study. */
export function regressionExample(experimentId: string = ORIGINAL_ID): string | null {
  const dir = experimentDir(experimentId);
  const infoFile = path.join(dir, 'scenario-info.json');
  if (!fs.existsSync(infoFile)) return null;
  const data = loadExperimentData(experimentId, new Map());
  const side = (condition: Condition) => ({ manifest: data.manifest, schedule: data.schedule, runs: data.runs, condition });
  const comparison = compare(side('skill_v1'), side('skill_v2'), readJson(infoFile));
  return deepSanitize(`<!-- Example of a skill regression report. Real data: skill v1 (baseline) vs skill v2 (candidate) of ${experimentId}. Built offline by \`npm run skilllab:explorer\`. -->\n\n${comparisonMarkdown(comparison)}`);
}

/** Rebuilds the explorer folder. Offline. */
export function writeExplorer(outDir: string = EXPLORER_DIR, options: ExplorerOptions = {}): { dir: string; data: ExplorerData; files: string[] } {
  const data = buildExplorerData(options);
  const leak = findLeaks(JSON.stringify(data));
  if (leak.length > 0) throw new Error(`The explorer data still holds machine paths: ${leak.join(', ')}`);
  fs.mkdirSync(path.join(outDir, 'visuals'), { recursive: true });
  fs.writeFileSync(path.join(outDir, 'explorer-data.json'), `${JSON.stringify(data)}\n`);
  fs.writeFileSync(path.join(outDir, 'index.html'), renderExplorerHtml(data));
  const files = ['index.html', 'explorer-data.json'];
  for (const [name, svg] of Object.entries(buildVisuals(data))) { fs.writeFileSync(path.join(outDir, 'visuals', name), `${svg}\n`); files.push(`visuals/${name}`); }
  const example = options.originalId === null ? null : regressionExample(options.originalId ?? ORIGINAL_ID);
  if (example) { fs.writeFileSync(path.join(outDir, 'skill-regression-report-example.md'), example); files.push('skill-regression-report-example.md'); }
  return { dir: outDir, data, files };
}

/** Machine paths or the user name that must never be in a public file. */
export function findLeaks(text: string): string[] {
  const user = os.userInfo().username;
  const needles = [os.homedir(), '/Users/', '/home/', '/var/folders/', '/private/tmp/', os.tmpdir(), ...(user.length >= 3 ? [user] : [])];
  return [...new Set(needles.filter((needle) => needle.length > 2 && text.includes(needle)))];
}
