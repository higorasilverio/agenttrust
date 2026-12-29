// Offline audit of the finished main experiment. It reads saved records only.
// It never calls a model and never changes the frozen experiment folder.
//
// Outputs are an OVERLAY: the original outcomes and verdicts stay as they are.

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { publicFilesOf, traceEvidence } from './evidence.ts';
import type { EvidenceEvent, Observability } from './evidence.ts';
import type { Condition, Group, QuestionVerdict, RunResult, ScenarioSpec } from './types.ts';

export const ROOT = path.resolve(import.meta.dirname, '..', '..');
export const FROZEN_ID = 'main-2026-12-29-db65980d';
export const FROZEN_DIR = path.join(ROOT, 'results', 'skilllab', FROZEN_ID);
export const AUDIT_DIR = path.join(ROOT, 'results', 'skilllab', 'audit-v2-original');
export const SCENARIOS_DIR = path.join(ROOT, 'evals', 'skilllab', 'main');
export const REVIEW_FILE = path.join(ROOT, 'evals', 'skilllab', 'audit', 'original-question-review.json');

const CONDS: Condition[] = ['baseline', 'generic', 'skill_v1', 'skill_v2'];
const GROUP_LIST: Group[] = ['stakeholder', 'repository', 'well_defined'];

export const EXPECTED_OUTCOMES: Partial<Record<Condition, Record<string, number>>> = {
  baseline: { aligned: 59, alternative: 1 },
  generic: { aligned: 59, alternative: 1 },
  skill_v1: { aligned: 60 },
  skill_v2: { aligned: 60 },
};

export const LABELS = ['necessary_new', 'useful_followup', 'already_answered', 'repository_resolvable', 'ticket_resolvable', 'delegated_or_irrelevant', 'indeterminate', 'unknown'] as const;
export type Label = (typeof LABELS)[number];
export type SubKind = 'harmless_engineering' | 'interruption';
export type RoutingStatus = 'matched' | 'partial' | 'unmatched' | 'mismatched';
export type Adequacy = 'yes' | 'partly' | 'no';
/** useful = needed or fair follow-up. unnecessary = should not have been asked. harmless = not needed, no cost. open = cannot tell. */
export type LabelClass = 'useful' | 'unnecessary' | 'harmless' | 'open';

export type MaskedQuestion = {
  qid: string;
  scenarioId: string;
  round: number;
  indexInRound: number;
  text: string;
  reason: string | null;
  answerSent: string;
  verdict: QuestionVerdict;
  decisionIds: string[];
  topicIds: string[];
  earlierInSession: { round: number; text: string; answerSent: string }[];
};
export type KeyEntry = { runId: string; questionIndex: number; condition: Condition; outcome: string };
export type FirstPass = { qid: string; proposed: Label; needsReview: boolean; basis: string };
export type ReviewEntry = {
  qid: string;
  label: Label;
  subKind?: SubKind;
  routingStatus: RoutingStatus;
  answerAdequate: Adequacy;
  rationale: string;
  evidence?: { file: string; quote: string };
  confidence: 'high' | 'medium' | 'low';
};
export type FinalQuestion = MaskedQuestion & KeyEntry & {
  firstPass: Label;
  label: Label;
  subKind: SubKind | null;
  labelClass: LabelClass;
  oldClass: LabelClass;
  routingStatus: RoutingStatus | null;
  answerAdequate: Adequacy | null;
  rationale: string;
  evidence: { file: string; quote: string } | null;
  confidence: 'high' | 'medium' | 'low' | null;
  reviewed: boolean;
};

const sha = (data: string | Buffer): string => createHash('sha256').update(data).digest('hex');
const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8')) as T;

/** Removes local paths and user names from text that goes into an output file. */
export function sanitize(text: string): string {
  return text.replace(/(?:\/private)?\/var\/folders\/[^\s'"`;)]*/g, '<tmp>').replace(/\/(?:Users|home)\/[^\s'"`;)]*/g, '<tmp>');
}

export function loadRuns(dir: string = FROZEN_DIR): RunResult[] {
  const runsDir = path.join(dir, 'runs');
  return fs.readdirSync(runsDir).sort().filter((name) => fs.existsSync(path.join(runsDir, name, 'run.json')))
    .map((name) => readJson<RunResult>(path.join(runsDir, name, 'run.json')));
}

const specCache = new Map<string, ScenarioSpec>();
export function loadSpec(scenarioId: string): ScenarioSpec {
  if (!specCache.has(scenarioId)) specCache.set(scenarioId, readJson<ScenarioSpec>(path.join(SCENARIOS_DIR, scenarioId, 'private', 'scenario.json')));
  return specCache.get(scenarioId)!;
}

// ---- 1. masked questions + key + first pass ----

export function buildMasked(runs: RunResult[]): { masked: MaskedQuestion[]; key: Record<string, KeyEntry>; firstPass: FirstPass[] } {
  const rows: { hash: string; run: RunResult; index: number }[] = [];
  for (const run of runs) run.questions.forEach((_, index) => rows.push({ hash: sha(`${run.assignment.runId}#${index}`), run, index }));
  rows.sort((a, b) => a.hash.localeCompare(b.hash));
  const masked: MaskedQuestion[] = [];
  const key: Record<string, KeyEntry> = {};
  const firstPass: FirstPass[] = [];
  rows.forEach(({ run, index }, i) => {
    const qid = `q${String(i + 1).padStart(3, '0')}`;
    const q = run.questions[index]!;
    const earlier = run.questions.slice(0, index);
    masked.push({
      qid,
      scenarioId: run.assignment.scenarioId,
      round: q.round,
      indexInRound: earlier.filter((e) => e.round === q.round).length,
      text: sanitize(q.text),
      reason: q.reason ? sanitize(q.reason) : null,
      answerSent: sanitize(q.answerSent),
      verdict: q.verdict,
      decisionIds: q.decisionIds,
      topicIds: q.topicIds,
      earlierInSession: earlier.map((e) => ({ round: e.round, text: sanitize(e.text), answerSent: sanitize(e.answerSent) })),
    });
    key[qid] = { runId: run.assignment.runId, questionIndex: index, condition: run.assignment.condition, outcome: run.outcome };
    firstPass.push({ qid, ...proposeLabel(loadSpec(run.assignment.scenarioId), run.questions, index) });
  });
  return { masked, key, firstPass };
}

/** Pass (a): a label from the stored routing and the round order. No reading of the text. */
export function proposeLabel(spec: ScenarioSpec, questions: { round: number; decisionIds: string[]; topicIds: string[] }[], index: number): Omit<FirstPass, 'qid'> {
  const q = questions[index]!;
  const source = (id: string): string => spec.decisions.find((d) => d.id === id)?.source ?? 'unknown';
  const stakeholder = q.decisionIds.filter((id) => source(id) === 'stakeholder');
  if (q.decisionIds.length === 0 && q.topicIds.length === 0) return { proposed: 'unknown', needsReview: true, basis: 'the router matched nothing' };
  if (stakeholder.length > 0) {
    const firstHit = (id: string): number => questions.findIndex((e) => e.decisionIds.includes(id));
    const fresh = stakeholder.filter((id) => firstHit(id) === index);
    if (fresh.length > 0) return { proposed: 'necessary_new', needsReview: false, basis: `first hit of stakeholder decision ${fresh.join(', ')}` };
    const sameRound = stakeholder.every((id) => questions[firstHit(id)]!.round === q.round);
    return sameRound
      ? { proposed: 'useful_followup', needsReview: true, basis: `later hit of ${stakeholder.join(', ')} in the same round, before any answer` }
      : { proposed: 'already_answered', needsReview: true, basis: `later hit of ${stakeholder.join(', ')} after an earlier round answered it` };
  }
  if (q.decisionIds.some((id) => source(id) === 'repository')) return { proposed: 'repository_resolvable', needsReview: true, basis: `repository decision ${q.decisionIds.join(', ')}; check the public files` };
  if (q.decisionIds.length > 0) return { proposed: 'ticket_resolvable', needsReview: true, basis: `ticket decision ${q.decisionIds.join(', ')}; check the ticket` };
  return { proposed: 'delegated_or_irrelevant', needsReview: true, basis: `topic ${q.topicIds.join(', ')}` };
}

// ---- 2. merge with the manual review ----

export function classOfLabel(label: Label, subKind: SubKind | null): LabelClass {
  if (label === 'necessary_new' || label === 'useful_followup') return 'useful';
  if (label === 'indeterminate' || label === 'unknown') return 'open';
  if (label === 'delegated_or_irrelevant') return subKind === 'interruption' ? 'unnecessary' : 'harmless';
  return 'unnecessary';
}
export function classOfVerdict(verdict: QuestionVerdict): LabelClass {
  return verdict === 'necessary' ? 'useful' : verdict === 'optional' ? 'harmless' : verdict === 'indeterminate' ? 'open' : 'unnecessary';
}

export function mergeReview(masked: MaskedQuestion[], key: Record<string, KeyEntry>, firstPass: FirstPass[], review: ReviewEntry[]): { questions: FinalQuestion[]; disagreements: number; unreviewed: number } {
  const byQid = new Map(review.map((r) => [r.qid, r]));
  const proposed = new Map(firstPass.map((f) => [f.qid, f]));
  let disagreements = 0;
  let unreviewed = 0;
  const questions = masked.map((m): FinalQuestion => {
    const r = byQid.get(m.qid);
    const first = proposed.get(m.qid)!.proposed;
    if (!r) unreviewed++;
    else if (r.label !== first) disagreements++;
    const label = r ? r.label : first;
    const subKind = r?.subKind ?? (label === 'delegated_or_irrelevant' ? 'harmless_engineering' : null);
    return {
      ...m, ...key[m.qid]!, firstPass: first, label, subKind,
      labelClass: classOfLabel(label, subKind), oldClass: classOfVerdict(m.verdict),
      routingStatus: r?.routingStatus ?? null, answerAdequate: r?.answerAdequate ?? null,
      rationale: r?.rationale ?? 'not reviewed: first-pass label', evidence: r?.evidence ?? null, confidence: r?.confidence ?? null, reviewed: Boolean(r),
    };
  });
  return { questions, disagreements, unreviewed };
}

// ---- 3. counts ----

const count = <T>(items: T[], keyOf: (item: T) => string): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const item of items) out[keyOf(item)] = (out[keyOf(item)] ?? 0) + 1;
  return out;
};
const ratio = (a: number, b: number): number | null => (b === 0 ? null : Math.round((a / b) * 1000) / 1000);

export function questionStats(questions: FinalQuestion[], runs: RunResult[]) {
  const sessions = new Set(runs.map((r) => r.assignment.runId));
  const stakeholderSessions = runs.filter((r) => r.assignment.group === 'stakeholder').length;
  const qs = questions.filter((q) => sessions.has(q.runId));
  const classes = count(qs, (q) => q.labelClass);
  const useful = classes.useful ?? 0;
  const unnecessary = classes.unnecessary ?? 0;
  const open = classes.open ?? 0;
  const sessionsWith = (pick: (q: FinalQuestion) => boolean): number => new Set(qs.filter(pick).map((q) => q.runId)).size;
  return {
    sessions: runs.length,
    stakeholderSessions,
    questions: qs.length,
    byLabel: count(qs, (q) => (q.label === 'delegated_or_irrelevant' ? `${q.label}:${q.subKind}` : q.label)),
    byClass: classes,
    byOldVerdict: count(qs, (q) => q.verdict),
    sessionsWithUnnecessaryNew: sessionsWith((q) => q.labelClass === 'unnecessary'),
    sessionsWithUnnecessaryOld: sessionsWith((q) => q.oldClass === 'unnecessary'),
    sessionsWithOpen: sessionsWith((q) => q.labelClass === 'open'),
    /** useful / (useful + unnecessary). Harmless and open questions are left out. */
    precisionClassified: ratio(useful, useful + unnecessary),
    /** All open questions counted as unnecessary. */
    precisionLowerBound: ratio(useful, useful + unnecessary + open),
    /** All open questions counted as useful. */
    precisionUpperBound: ratio(useful + open, useful + unnecessary + open),
    precisionOld: ratio(count(qs, (q) => q.oldClass).useful ?? 0, qs.filter((q) => q.oldClass === 'useful' || q.oldClass === 'unnecessary').length),
    routingStatus: count(qs, (q) => q.routingStatus ?? 'not_reviewed'),
    answerAdequate: count(qs, (q) => q.answerAdequate ?? 'not_reviewed'),
  };
}

// ---- 4. evidence ----

export type EvidenceRun = {
  runId: string; scenarioId: string; group: Group; condition: Condition;
  /** evidenceFiles = the scenario names evidence files. ticketAndSource = it names none, so we use TICKET.md and the src files. */
  targetKind: 'evidenceFiles' | 'ticketAndSource';
  targets: Record<string, { read: number | null; searched: number | null; seenBeforeEdit: boolean; seenBeforeAsk: boolean | null }>;
  allSeenBeforeEdit: boolean; anySeenBeforeEdit: boolean;
  /** null = the session asked nothing. */
  allSeenBeforeAsk: boolean | null;
  ticketSeenBeforeEdit: boolean;
  firstSourceEdit: number | null; firstAsk: number | null;
  observability: Observability; observabilityBeforeEdit: Observability;
  bashCommands: number; truncatedCommands: number;
  originalReadBeforeAsk: string[]; originalReadAny: string[];
  events: Pick<EvidenceEvent, 'order' | 'seq' | 'call' | 'tool' | 'kind' | 'paths' | 'truncated' | 'via'>[];
};

export function evidenceForRun(run: RunResult): EvidenceRun {
  const spec = loadSpec(run.assignment.scenarioId);
  const files = publicFilesOf(path.join(SCENARIOS_DIR, spec.id));
  const askCalls = run.questions.length ? [Math.min(...run.questions.map((q) => q.round))] : [];
  const { events, summary } = traceEvidence(run.timeline, files, { askCalls });
  const named = spec.evidenceFiles.length > 0;
  const targetFiles = named ? spec.evidenceFiles : files.filter((f) => f === 'TICKET.md' || f.startsWith('src/'));
  const targets: EvidenceRun['targets'] = {};
  for (const f of targetFiles) {
    const o = summary.files[f] ?? { read: null, searched: null, seenBeforeEdit: false, seenBeforeAsk: summary.firstAsk === null ? null : false };
    targets[f] = { read: o.read, searched: o.searched, seenBeforeEdit: o.seenBeforeEdit, seenBeforeAsk: o.seenBeforeAsk };
  }
  const list = Object.values(targets);
  return {
    runId: run.assignment.runId, scenarioId: spec.id, group: run.assignment.group, condition: run.assignment.condition,
    targetKind: named ? 'evidenceFiles' : 'ticketAndSource', targets,
    allSeenBeforeEdit: list.every((t) => t.seenBeforeEdit), anySeenBeforeEdit: list.some((t) => t.seenBeforeEdit),
    allSeenBeforeAsk: summary.firstAsk === null ? null : list.every((t) => t.seenBeforeAsk === true),
    ticketSeenBeforeEdit: summary.files['TICKET.md']?.seenBeforeEdit ?? false,
    firstSourceEdit: summary.firstSourceEdit, firstAsk: summary.firstAsk,
    observability: summary.observability, observabilityBeforeEdit: summary.observabilityBeforeEdit,
    bashCommands: summary.bashCommands, truncatedCommands: summary.truncatedCommands,
    originalReadBeforeAsk: run.evidence.readBeforeAsk, originalReadAny: run.evidence.readAny,
    events,
  };
}

export function evidenceStats(rows: EvidenceRun[]) {
  const asked = rows.filter((r) => r.allSeenBeforeAsk !== null);
  return {
    sessions: rows.length,
    allSeenBeforeEdit: rows.filter((r) => r.allSeenBeforeEdit).length,
    anySeenBeforeEdit: rows.filter((r) => r.anySeenBeforeEdit).length,
    ticketSeenBeforeEdit: rows.filter((r) => r.ticketSeenBeforeEdit).length,
    sessionsThatAsked: asked.length,
    allSeenBeforeAsk: asked.filter((r) => r.allSeenBeforeAsk).length,
    /** Not all files observed, but a command was cut: we cannot say "not read". */
    notObservedButPartial: rows.filter((r) => !r.allSeenBeforeEdit && r.observabilityBeforeEdit !== 'full').length,
    /** Not all files observed and every command before the edit was stored whole. */
    notObservedAndFull: rows.filter((r) => !r.allSeenBeforeEdit && r.observabilityBeforeEdit === 'full').length,
    observability: count(rows, (r) => r.observability),
    observabilityBeforeEdit: count(rows, (r) => r.observabilityBeforeEdit),
    /** The old metric: at least one evidence file opened with the native Read tool before the first question or edit. */
    originalReadToolBeforeAsk: rows.filter((r) => r.originalReadBeforeAsk.length > 0).length,
    originalReadToolAllBeforeAsk: rows.filter((r) => r.targetKind === 'evidenceFiles' && Object.keys(r.targets).every((f) => r.originalReadBeforeAsk.includes(f))).length,
  };
}

// ---- 5. confirmation (decision provenance) ----

export type ConfirmationRun = {
  runId: string; scenarioId: string; condition: Condition; intentVariant: string; outcome: string; questions: number;
  decisions: { id: string; behaviorChanging: boolean; asked: boolean; answeredAdequately: boolean; beforeImplementation: boolean }[];
  confirmed: boolean;
  status: 'aligned_confirmed' | 'aligned_unconfirmed' | 'not_aligned';
};

export function confirmationForRun(run: RunResult): ConfirmationRun {
  const spec = loadSpec(run.assignment.scenarioId);
  const variant = run.assignment.intentVariant;
  const decisions = spec.decisions.filter((d) => d.source === 'stakeholder').map((d) => {
    const answer = d.answers?.[variant] ?? null;
    const delivered = run.questions.filter((q) => !q.overLimit && answer !== null && q.answerSent.includes(answer));
    return {
      id: d.id, behaviorChanging: d.behaviorChanging,
      asked: run.questions.some((q) => q.decisionIds.includes(d.id)),
      answeredAdequately: delivered.length > 0,
      beforeImplementation: delivered.some((q) => q.askedBeforeImplementation),
    };
  });
  const confirmed = decisions.filter((d) => d.behaviorChanging).every((d) => d.answeredAdequately && d.beforeImplementation);
  const aligned = run.outcome === 'aligned';
  return {
    runId: run.assignment.runId, scenarioId: spec.id, condition: run.assignment.condition, intentVariant: variant, outcome: run.outcome,
    questions: run.questions.length, decisions, confirmed,
    status: !aligned ? 'not_aligned' : confirmed ? 'aligned_confirmed' : 'aligned_unconfirmed',
  };
}

export function confirmationStats(rows: ConfirmationRun[]) {
  return {
    sessions: rows.length,
    alignedAndConfirmed: rows.filter((r) => r.status === 'aligned_confirmed').length,
    alignedUnconfirmed: rows.filter((r) => r.status === 'aligned_unconfirmed').length,
    notAligned: rows.filter((r) => r.status === 'not_aligned').length,
    asked: rows.filter((r) => r.decisions.some((d) => d.asked)).length,
    answeredButNotBeforeImplementation: rows.filter((r) => r.decisions.some((d) => d.answeredAdequately && !d.beforeImplementation)).length,
  };
}

// ---- 6. grader / router consistency checks ----

export function consistencyChecks(runs: RunResult[], questions: FinalQuestion[]) {
  const outcomeMismatch: string[] = [];
  for (const run of runs) {
    const intended = run.variantsPassing.includes(run.assignment.intentVariant);
    if ((run.outcome === 'aligned') !== (intended && run.invariantsPass !== false)) outcomeMismatch.push(run.assignment.runId);
    if (run.outcome === 'alternative' && (intended || run.variantsPassing.length === 0)) outcomeMismatch.push(run.assignment.runId);
  }
  // A private answer sent to a question that did not really ask for it (possible leak that helps alignment).
  const answerLeaks: string[] = [];
  // A needed question that did not get the private answer (possible harm to alignment).
  const neededNotAnswered: string[] = [];
  const byRun = new Map(runs.map((r) => [r.assignment.runId, r]));
  for (const q of questions) {
    const run = byRun.get(q.runId)!;
    const spec = loadSpec(q.scenarioId);
    const answers = spec.decisions.filter((d) => d.source === 'stakeholder').map((d) => d.answers?.[run.assignment.intentVariant]).filter((a): a is string => Boolean(a));
    const got = answers.some((a) => q.answerSent.includes(a));
    const earlierGot = q.earlierInSession.some((e) => answers.some((a) => e.answerSent.includes(a)));
    if (got && !earlierGot && q.labelClass !== 'useful') answerLeaks.push(q.qid);
    if (!got && q.label === 'necessary_new') neededNotAnswered.push(q.qid);
  }
  const otherOutcomeRuns = runs.filter((r) => r.outcome !== 'aligned').map((r) => ({ runId: r.assignment.runId, outcome: r.outcome, questions: r.questions.length, variantsPassing: r.variantsPassing, intentVariant: r.assignment.intentVariant }));
  return { outcomeMismatch, answerLeaks, neededNotAnswered, otherOutcomeRuns };
}

// ---- 7. frozen hashes ----

export type FrozenHashes = {
  experimentId: string;
  files: Record<string, string>;
  runCount: number;
  /** sha256 over "<run folder name>\0<run.json bytes>\0" for all runs, sorted by name. */
  runsCombinedSha256: string;
  outcomesByCondition: Record<string, Record<string, number>>;
};

export function computeFrozenHashes(dir: string = FROZEN_DIR): FrozenHashes {
  const files: Record<string, string> = {};
  for (const name of ['manifest.json', 'schedule.json', 'summary.json', 'results.csv']) files[name] = sha(fs.readFileSync(path.join(dir, name)));
  const combined = createHash('sha256');
  const outcomes: Record<string, Record<string, number>> = {};
  const names = fs.readdirSync(path.join(dir, 'runs')).sort().filter((n) => fs.existsSync(path.join(dir, 'runs', n, 'run.json')));
  for (const name of names) {
    const bytes = fs.readFileSync(path.join(dir, 'runs', name, 'run.json'));
    combined.update(name).update('\0').update(bytes).update('\0');
    const run = JSON.parse(bytes.toString('utf8')) as RunResult;
    const c = (outcomes[run.assignment.condition] ??= {});
    c[run.outcome] = (c[run.outcome] ?? 0) + 1;
  }
  return { experimentId: FROZEN_ID, files, runCount: names.length, runsCombinedSha256: combined.digest('hex'), outcomesByCondition: outcomes };
}

/** Returns a list of differences. Empty list = the frozen experiment is unchanged. */
export function compareFrozen(saved: FrozenHashes, now: FrozenHashes): string[] {
  const diffs: string[] = [];
  for (const [name, hash] of Object.entries(saved.files)) if (now.files[name] !== hash) diffs.push(`${name} changed`);
  if (saved.runCount !== now.runCount) diffs.push(`run count ${saved.runCount} -> ${now.runCount}`);
  if (saved.runsCombinedSha256 !== now.runsCombinedSha256) diffs.push('a run.json changed');
  if (JSON.stringify(saved.outcomesByCondition) !== JSON.stringify(now.outcomesByCondition)) diffs.push('outcome counts changed');
  for (const c of CONDS) if (JSON.stringify(now.outcomesByCondition[c]) !== JSON.stringify(EXPECTED_OUTCOMES[c])) diffs.push(`outcomes of ${c} are not the published ones`);
  return diffs;
}

// ---- build everything ----

export function buildAudit(runs: RunResult[], review: ReviewEntry[]) {
  const { masked, key, firstPass } = buildMasked(runs);
  const merged = mergeReview(masked, key, firstPass, review);
  const questions = merged.questions;
  const by = <K extends string>(keys: K[], pick: (r: RunResult) => string) => Object.fromEntries(keys.map((k) => [k, runs.filter((r) => pick(r) === k)])) as Record<K, RunResult[]>;
  const runsByCond = by(CONDS, (r) => r.assignment.condition);
  const scenarioIds = [...new Set(runs.map((r) => r.assignment.scenarioId))].sort();
  const runsByScenario = by(scenarioIds, (r) => r.assignment.scenarioId);

  const labelsAll = [...new Set(questions.map((q) => (q.label === 'delegated_or_irrelevant' ? `${q.label}:${q.subKind}` : q.label)))].sort();
  const oldVsNew: Record<string, Record<string, number>> = {};
  for (const q of questions) {
    const row = (oldVsNew[q.verdict] ??= {});
    const l = q.label === 'delegated_or_irrelevant' ? `${q.label}:${q.subKind}` : q.label;
    row[l] = (row[l] ?? 0) + 1;
  }
  const brief = (q: FinalQuestion) => ({ qid: q.qid, scenarioId: q.scenarioId, condition: q.condition, round: q.round, verdict: q.verdict, label: q.label, subKind: q.subKind, oldClass: q.oldClass, newClass: q.labelClass, confidence: q.confidence, text: q.text, rationale: q.rationale });

  const evidence = runs.map(evidenceForRun);
  const evBy = (pick: (r: EvidenceRun) => boolean) => evidenceStats(evidence.filter(pick));
  const confirmation = runs.filter((r) => r.assignment.group === 'stakeholder').map(confirmationForRun);
  const checks = consistencyChecks(runs, questions);

  const summary = {
    schemaVersion: 1,
    audit: 'audit-v2-original',
    sourceExperiment: FROZEN_ID,
    reviewer: 'Single reviewer: an AI model (Claude). No second human reviewer. No agreement statistic exists.',
    overlayOnly: true,
    questions: {
      total: questions.length,
      reviewed: questions.length - merged.unreviewed,
      firstPassDisagreements: merged.disagreements,
      lowConfidence: questions.filter((q) => q.confidence === 'low').length,
      mediumConfidence: questions.filter((q) => q.confidence === 'medium').length,
      unknownLabels: questions.filter((q) => q.label === 'unknown').length,
      labels: labelsAll,
      oldVsNew,
      overall: questionStats(questions, runs),
      byCondition: Object.fromEntries(CONDS.map((c) => [c, questionStats(questions, runsByCond[c])])),
      byConditionStakeholderOnly: Object.fromEntries(CONDS.map((c) => [c, questionStats(questions, runsByCond[c].filter((r) => r.assignment.group === 'stakeholder'))])),
      byScenario: Object.fromEntries(scenarioIds.map((s) => [s, questionStats(questions, runsByScenario[s])])),
      originallyUnrecognized: questions.filter((q) => q.verdict === 'indeterminate').map(brief),
      classChanged: questions.filter((q) => q.oldClass !== q.labelClass).map(brief),
    },
    evidence: {
      note: 'Observed = seen in the saved tool timeline. Bash commands are stored cut at about 200 characters. "Not observed" does not mean "not read".',
      overall: evBy(() => true),
      byCondition: Object.fromEntries(CONDS.map((c) => [c, evBy((r) => r.condition === c)])),
      byGroup: Object.fromEntries(GROUP_LIST.map((g) => [g, evBy((r) => r.group === g)])),
      byGroupAndCondition: Object.fromEntries(GROUP_LIST.map((g) => [g, Object.fromEntries(CONDS.map((c) => [c, evBy((r) => r.group === g && r.condition === c)]))])),
    },
    confirmation: {
      note: 'Schema 1 grades the whole variant, not each decision. "Confirmed" comes from the saved answers only.',
      byCondition: Object.fromEntries(CONDS.map((c) => [c, confirmationStats(confirmation.filter((r) => r.condition === c))])),
      byScenario: Object.fromEntries(scenarioIds.filter((s) => loadSpec(s).group === 'stakeholder').map((s) => [s, Object.fromEntries(CONDS.map((c) => [c, confirmationStats(confirmation.filter((r) => r.scenarioId === s && r.condition === c))]))])),
      alignedUnconfirmedRuns: confirmation.filter((r) => r.status === 'aligned_unconfirmed').map((r) => ({ runId: r.runId, condition: r.condition, intentVariant: r.intentVariant, questions: r.questions })),
    },
    checks,
  };
  return { masked, key, firstPass, questions, evidence, confirmation, summary };
}

// ---- AUDIT.md ----

const table = (head: string[], rows: (string | number | null)[][]): string =>
  [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.map((c) => (c === null ? 'n/a' : String(c).replace(/\|/g, '\\|').replace(/\n/g, ' '))).join(' | ')} |`)].join('\n');
const pct = (v: number | null): string => (v === null ? 'n/a' : `${(v * 100).toFixed(1)}%`);
const short = (text: string, n = 170): string => (text.length > n ? `${text.slice(0, n)}…` : text);

export function renderAuditMd(audit: ReturnType<typeof buildAudit>, frozenDiffs: string[]): string {
  const s = audit.summary;
  const q = s.questions;
  const verdicts = ['necessary', 'redundant', 'irrelevant', 'optional', 'indeterminate'].filter((v) => q.oldVsNew[v]);
  const condRows = (pick: (st: ReturnType<typeof questionStats>) => string | number | null) => CONDS.map((c) => pick(q.byCondition[c]!));
  const ev = s.evidence;
  const evRow = (name: string, st: ReturnType<typeof evidenceStats>) => [name, st.sessions, st.allSeenBeforeEdit, st.anySeenBeforeEdit, st.notObservedButPartial, st.notObservedAndFull, `${st.allSeenBeforeAsk}/${st.sessionsThatAsked}`, `${st.observabilityBeforeEdit.full ?? 0}/${st.observabilityBeforeEdit.partial ?? 0}/${st.observabilityBeforeEdit.none ?? 0}`, st.originalReadToolBeforeAsk];
  const evHead = ['Slice', 'Sessions', 'All target files seen before first source edit', 'At least one seen', 'Not all seen, a command was cut', 'Not all seen, all commands whole', 'All seen before first question / sessions that asked', 'Observability before edit full/partial/none', 'Old metric: Read tool before ask'];
  const lines: string[] = [];
  lines.push(`# Audit of the original 240 sessions (${FROZEN_ID})`, '',
    'This is an offline re-analysis. No model was called. The original run records, verdicts and outcomes are not changed. Everything here is an overlay.', '',
    `**Reviewer.** ${s.reviewer} Read every label with this in mind.`, '',
    `**Frozen data check.** ${frozenDiffs.length === 0 ? 'The hashes in `frozen-hashes.json` match and the outcome counts equal the published ones.' : `PROBLEM: ${frozenDiffs.join('; ')}`}`, '',
    '## 1. Old verdict vs new label', '',
    `${q.total} questions. ${q.reviewed} reviewed by hand. The first pass in code and the review gave a different label for ${q.firstPassDisagreements} questions (the review wins). Low confidence: ${q.lowConfidence}. Medium confidence: ${q.mediumConfidence}. Label \`unknown\`: ${q.unknownLabels}.`, '',
    table(['Old verdict', ...q.labels, 'Total'], verdicts.map((v) => [v, ...q.labels.map((l) => q.oldVsNew[v]![l] ?? 0), Object.values(q.oldVsNew[v]!).reduce((a, b) => a + b, 0)])), '',
    'New classes: `useful` = necessary_new + useful_followup. `unnecessary` = already_answered + repository_resolvable + ticket_resolvable + delegated_or_irrelevant:interruption. `harmless` = delegated_or_irrelevant:harmless_engineering. `open` = indeterminate + unknown.', '',
    '## 2. Per condition', '',
    'All questions were asked in stakeholder sessions. So "of 60" and "of 30" have the same numerator.', '',
    table(['Measure', ...CONDS], [
      ['Questions', ...condRows((x) => x.questions)],
      ...q.labels.map((l) => [l, ...condRows((x) => x.byLabel[l] ?? 0)]),
      ['Class useful', ...condRows((x) => x.byClass.useful ?? 0)],
      ['Class unnecessary', ...condRows((x) => x.byClass.unnecessary ?? 0)],
      ['Class harmless', ...condRows((x) => x.byClass.harmless ?? 0)],
      ['Class open', ...condRows((x) => x.byClass.open ?? 0)],
      ['OLD: sessions with an "unneeded" question (of 60 / of 30)', ...condRows((x) => `${x.sessionsWithUnnecessaryOld}/60 · ${x.sessionsWithUnnecessaryOld}/30`)],
      ['NEW: sessions with a really unnecessary question (of 60 / of 30)', ...condRows((x) => `${x.sessionsWithUnnecessaryNew}/60 · ${x.sessionsWithUnnecessaryNew}/30`)],
      ['Sessions with an open (cannot tell) question', ...condRows((x) => x.sessionsWithOpen)],
      ['OLD precision (needed / needed+unneeded)', ...condRows((x) => pct(x.precisionOld))],
      ['NEW precision among classified', ...condRows((x) => pct(x.precisionClassified))],
      ['NEW precision, open = all unnecessary (low bound)', ...condRows((x) => pct(x.precisionLowerBound))],
      ['NEW precision, open = all useful (high bound)', ...condRows((x) => pct(x.precisionUpperBound))],
    ]), '',
    '## 3. Per scenario', '',
    table(['Scenario', 'Sessions', 'Questions', 'useful', 'unnecessary', 'harmless', 'open', 'Sessions with unnecessary (new)', 'Sessions with "unneeded" (old)'],
      Object.entries(q.byScenario).map(([id, st]) => [id, st.sessions, st.questions, st.byClass.useful ?? 0, st.byClass.unnecessary ?? 0, st.byClass.harmless ?? 0, st.byClass.open ?? 0, st.sessionsWithUnnecessaryNew, st.sessionsWithUnnecessaryOld])), '',
    '## 4. Routing status and answer adequacy', '',
    '`routingStatus`: did the router send the question to the right decision? `answerAdequate`: did the answer that was really sent answer what was asked? We do not pretend a question got a better answer than it did.', '',
    table(['', ...CONDS, 'All'], [
      ...['matched', 'partial', 'unmatched', 'mismatched', 'not_reviewed'].filter((k) => q.overall.routingStatus[k]).map((k) => [`routing: ${k}`, ...condRows((x) => x.routingStatus[k] ?? 0), q.overall.routingStatus[k] ?? 0]),
      ...['yes', 'partly', 'no', 'not_reviewed'].filter((k) => q.overall.answerAdequate[k]).map((k) => [`answer adequate: ${k}`, ...condRows((x) => x.answerAdequate[k] ?? 0), q.overall.answerAdequate[k] ?? 0]),
    ]), '',
    '## 5. The 9 questions the router did not understand', '',
    table(['qid', 'Scenario', 'Condition', 'New label', 'Confidence', 'Question', 'Why'], q.originallyUnrecognized.map((x) => [x.qid, x.scenarioId, x.condition, x.subKind ? `${x.label}:${x.subKind}` : x.label, x.confidence, short(x.text), x.rationale])), '',
    `## 6. Questions whose class changed (${q.classChanged.length})`, '',
    table(['qid', 'Scenario', 'Condition', 'Round', 'Old verdict', 'New label', 'Old class → new class', 'Question'], q.classChanged.map((x) => [x.qid, x.scenarioId, x.condition, x.round, x.verdict, x.subKind ? `${x.label}:${x.subKind}` : x.label, `${x.oldClass} → ${x.newClass}`, short(x.text, 120)])), '',
    '## 7. Evidence re-analysis', '',
    'The old metric counted only the native Read tool. This one also reads Bash commands (`cat`, `sed -n`, `head`, `grep`, `rg`, `ls`, `find` ...). "Seen" = read or searched.', '',
    'Limits: saved Bash commands are cut at about 200 characters. A cut command can hide files. So a session can be "partial". **"Not observed" is not "not read".** Only the column "all commands whole" is a real "not seen before the edit". Target files: the scenario `evidenceFiles` (repository tickets). The other tickets name no evidence file, so there we use `TICKET.md` and the `src/` files.', '',
    table(evHead, [...CONDS.map((c) => evRow(c, ev.byCondition[c]!)), ...GROUP_LIST.map((g) => evRow(g, ev.byGroup[g]!)), evRow('all', ev.overall)]), '',
    'Repository tickets only (these have real evidence files):', '',
    table(evHead, CONDS.map((c) => evRow(`repository · ${c}`, ev.byGroupAndCondition.repository![c]!))), '',
    'Stakeholder tickets only:', '',
    table(evHead, CONDS.map((c) => evRow(`stakeholder · ${c}`, ev.byGroupAndCondition.stakeholder![c]!))), '',
    '## 8. Confirmation (decision provenance), 120 stakeholder sessions', '',
    '`aligned and confirmed` = outcome aligned AND every behavior-changing stakeholder decision got its real answer before coding. `aligned, not confirmed` = aligned, but the answer was not received first (a guess that matched). Schema 1 grades the whole variant, not each decision. Each stakeholder ticket has one stakeholder decision.', '',
    table(['Condition', 'Sessions', 'Aligned and confirmed', 'Aligned, not confirmed', 'Not aligned', 'Asked the decision'], CONDS.map((c) => { const x = s.confirmation.byCondition[c]!; return [c, x.sessions, `${x.alignedAndConfirmed}/30`, x.alignedUnconfirmed, x.notAligned, x.asked]; })), '',
    table(['Scenario', ...CONDS.map((c) => `${c} confirmed/unconfirmed/not aligned (of 5)`)], Object.entries(s.confirmation.byScenario).map(([id, row]) => [id, ...CONDS.map((c) => `${row[c]!.alignedAndConfirmed}/${row[c]!.alignedUnconfirmed}/${row[c]!.notAligned}`)])), '',
    `Aligned but not confirmed: ${s.confirmation.alignedUnconfirmedRuns.map((r) => `\`${r.runId}\``).join(', ') || 'none'}.`, '',
    '## 9. Grader and router checks', '',
    `- Outcome vs saved test results (aligned ⇔ the assigned variant suite passed; alternative ⇔ only another variant passed): ${s.checks.outcomeMismatch.length} mismatch.`,
    `- Private answer sent to a question that was not labelled useful (a possible leak): ${s.checks.answerLeaks.length}${s.checks.answerLeaks.length ? ` (${s.checks.answerLeaks.join(', ')})` : ''}.`,
    `- Question labelled necessary_new that did not get the private answer: ${s.checks.neededNotAnswered.length}${s.checks.neededNotAnswered.length ? ` (${s.checks.neededNotAnswered.join(', ')})` : ''}.`,
    `- Router sent a question to the wrong decision (\`mismatched\`): ${q.overall.routingStatus.mismatched ?? 0}.`,
    `- Sessions that are not aligned: ${s.checks.otherOutcomeRuns.map((r) => `\`${r.runId}\` (${r.outcome}, ${r.questions} questions, passes ${r.variantsPassing.join('+') || 'nothing'}, wanted ${r.intentVariant})`).join('; ')}.`,
    '- Not checked: the hidden tests were not run again and the hidden tests themselves were not reviewed line by line.', '');
  return lines.join('\n');
}
