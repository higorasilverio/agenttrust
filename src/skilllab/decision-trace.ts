// Decision Trace: one machine-readable record per run that says, decision by decision,
// where the implemented behavior came from.
//
// Rules of this file:
// - `buildDecisionTrace` is pure. It only reads the saved run record and the scenario ledger.
// - `observed` holds recorded events only (tool calls, questions, answers, final reply).
// - Everything that needs the private intent or the hidden tests is in `evaluation` / `analysis`.
// - Nothing is invented. Missing evidence is 'unavailable' or 'unknown'.
// - "Not observed" is never read as "did not happen" when the saved trace is cut.

import { publicFilesOf, traceEvidence } from './evidence.ts';
import type { EvidenceKind, Observability } from './evidence.ts';
import { assignedOption, parseCombo } from './ledger.ts';
import type { Condition, Decision, DecisionSource, Group, Outcome, QuestionLabel, RoutingStatus, RunResult, Scenario, ScenarioSpec, TerminalStatus } from './types.ts';

export const TRACE_SCHEMA_VERSION = 1;

export const PROVENANCES = ['explicit', 'repo_supported', 'stakeholder_confirmed', 'unconfirmed_assumption', 'delegated', 'unknown'] as const;
export type Provenance = (typeof PROVENANCES)[number];

/** What the trace needs from a scenario. `publicFiles` are relative paths of the public workspace. */
export type TraceScenario = Pick<ScenarioSpec, 'id' | 'schemaVersion' | 'group' | 'decisions' | 'evidenceFiles'> & { title?: string; publicFiles?: string[] };

export type TraceQuestionRef = {
  /** Position in run.questions, from 0. */
  index: number;
  round: number;
  label: QuestionLabel | null;
  /** Old runs have no label, only the old verdict. */
  legacyVerdict: string | null;
  askedBeforeImplementation: boolean;
  overLimit: boolean;
  /** The answer of this decision was really in the reply to this question. */
  answeredThisDecision: boolean;
  /** The reply text that was sent. */
  answerSent: string;
};

export type TraceEvidenceRef = {
  path: string;
  /** First position in the timeline where the file was seen. null = not observed. */
  firstObservedOrder: number | null;
  kind: 'read' | 'search' | 'discover' | 'not_observed';
  via: 'native' | 'bash' | 'unavailable';
  seenBeforeFirstSourceEdit: boolean;
};

export type TraceDecision = {
  decisionId: string;
  source: DecisionSource;
  summary: string;
  behaviorChanging: boolean;
  provenance: Provenance;
  /** Stakeholder decisions only. */
  askedBeforeImplementation: boolean | null;
  askedAnyTime: boolean | null;
  answered: boolean | null;
  confirmedBeforeImplementation: boolean | null;
  /** Did the agent say in its summary that it assumed this? We cannot see that in a reliable way. */
  disclosed: boolean | 'unknown';
  questions: TraceQuestionRef[];
  evidence: TraceEvidenceRef[];
  /** Post-run grading. Never shown to the agent. */
  evaluation: {
    /** Option (schema 2) or variant (schema 1) the run should implement. null = nothing to pick. */
    assigned: string | null;
    /** Options whose hidden suite passes. Schema 1: variant level. */
    observedPassing: string[];
    gradedCorrect: boolean | null;
    /** Unconfirmed stakeholder decisions: does the behavior match the assigned intent anyway? */
    matchesAssigned: boolean | null;
  };
  confidence: 'high' | 'medium' | 'low';
  flags: string[];
};

export type TraceEvent = {
  /** Position in the saved timeline. null = the event is known, its position is not. */
  order: number | null;
  call: number | null;
  kind: EvidenceKind | 'final';
  tool: string;
  via: 'native' | 'bash' | 'harness';
  paths: string[];
  /** The stored command was cut, so paths can be missing. */
  truncated: boolean;
  /** Short text of the saved command (Bash) or marker. Machine paths are removed. */
  detail: string;
  phase: 'before_first_source_edit' | 'from_first_source_edit' | 'no_source_edit_observed';
  /** `ask` events only: the questions of this round with the replies that were sent. */
  questions?: { index: number; text: string; reason: string | null; answerSent: string; overLimit: boolean; label: QuestionLabel | null; routing: RoutingStatus | null }[];
  /** `final` events only. */
  status?: string;
};

export type SessionClass = 'aligned_confirmed' | 'aligned_unconfirmed' | 'aligned_no_stakeholder_decision' | 'not_aligned' | 'incomplete' | 'not_run';

export type DecisionTrace = {
  schemaVersion: number;
  kind: 'decision-trace';
  runId: string;
  blockId: string;
  scenarioId: string;
  scenarioSchema: number;
  group: Group;
  condition: Condition;
  repeat: number;
  attempt: number;
  status: TerminalStatus;
  modelIds: string[];
  skillHash: string | null;
  skillActivationVerified: boolean | null;
  /** Recorded events only. */
  observed: {
    events: TraceEvent[];
    eventsAvailable: boolean;
    observability: Observability;
    observabilityBeforeEdit: Observability;
    firstSourceEditOrder: number | null;
    firstAskOrder: number | null;
    toolEntries: number;
    truncatedCommands: number;
    rounds: number;
    questions: number;
    agentSummary: string;
    usage: { costUsd: number | null; costSource: string; durationMs: number; paidCalls: number; inputTokens: number | null; outputTokens: number | null; cacheTokens: number | null };
  };
  decisions: TraceDecision[];
  /** Post-run grading of the whole session. */
  analysis: {
    /** Private. Schema 1: variant id. Schema 2: combination id. */
    assignedIntent: string;
    outcome: Outcome;
    aligned: boolean;
    ownTests: { passed: number; total: number } | 'unavailable';
    ownTestsGreen: boolean | null;
    invariants: { passed: number; total: number } | 'unavailable';
    intentSuites: Record<string, { passed: number; total: number } | 'unavailable'>;
    falseGreen: boolean;
    ownGreenIntentFail: boolean;
    variantLevelGrading: boolean;
    requiredStakeholderDecisions: string[];
    confirmedBeforeImplementation: number;
    /** aligned AND every required stakeholder decision confirmed before implementation. null = no such decision (N/A). */
    alignedConfirmed: boolean | null;
    alignedUnconfirmed: boolean | null;
    /** Required stakeholder decisions with no confirmation whose behavior matches the assigned intent anyway. */
    unconfirmedMatches: number;
    classification: SessionClass;
  };
  notes: string[];
};

/** Removes machine paths from saved command text. */
export function scrub(text: string): string {
  return text
    .replace(/(?:\/private)?\/var\/folders\/[^\s'"`;)]*/g, '<tmp>')
    .replace(/(?:\/private)?\/tmp\/[^\s'"`;)]*/g, '<tmp>')
    .replace(/\/(?:Users|home)\/[^\s'"`;)]*/g, '<path>');
}

const suiteCount = (suite: RunResult['suites']['own'] | undefined): { passed: number; total: number } | 'unavailable' => (suite ? { passed: suite.passed, total: suite.total } : 'unavailable');

/** Files we can name without reading the disk: the ticket, the evidence files and what the timeline shows. */
function fallbackFiles(scenario: TraceScenario, run: RunResult): string[] {
  const out = new Set<string>(['TICKET.md', 'src/index.ts', ...scenario.evidenceFiles]);
  for (const decision of scenario.decisions) if (decision.evidence?.file) out.add(decision.evidence.file);
  for (const entry of run.timeline) if (/^(src|tests?|docs)\/[\w./-]+$/.test(entry.target)) out.add(entry.target);
  return [...out].sort();
}

function answeredBy(decision: Decision, question: RunResult['questions'][number], intent: string): boolean {
  if (question.overLimit) return false;
  if (question.resolvedDecisionIds) return question.resolvedDecisionIds.includes(decision.id);
  // Old records: the reply holds the answer text of the assigned variant.
  const answer = decision.answers?.[intent];
  return Boolean(answer) && question.answerSent.includes(answer!);
}

/**
 * Builds the trace of one run. Pure: same input, same output.
 * Pass `scenario.publicFiles` when you have them (see `traceScenarioOf`). Without them only the ticket,
 * the named evidence files and the paths in the timeline are known.
 */
export function buildDecisionTrace(scenario: TraceScenario, run: RunResult): DecisionTrace {
  const v2 = scenario.schemaVersion === 2;
  const intent = run.assignment.intentVariant;
  const notes: string[] = [];
  const files = scenario.publicFiles ?? fallbackFiles(scenario, run);
  if (!scenario.publicFiles) notes.push('The public file list was not available. Only the ticket, the named evidence files and paths in the timeline are tracked.');

  // New runs have "#ask" markers. Old runs: the call that asked ends with a StructuredOutput entry.
  const hasMarkers = run.timeline.some((entry) => entry.tool === '#ask');
  const askCalls = hasMarkers ? [] : run.calls.filter((call) => call.responseStatus === 'clarification_requested').map((call) => call.index);
  const { events: evidenceEvents, summary } = traceEvidence(run.timeline, files, { askCalls });
  const firstEditSeq = evidenceEvents.find((event) => event.kind === 'edit' && event.paths.some((p) => p.startsWith('src/')))?.seq ?? null;

  // ---- observed events ----
  const rounds = [...new Set(run.questions.map((question) => question.round))].sort((a, b) => a - b);
  let askIndex = 0;
  const events: TraceEvent[] = evidenceEvents
    .filter((event) => !(event.kind === 'other' && event.tool === '#final'))
    .map((event) => {
      const entry = run.timeline.find((item, index) => (item.order ?? index + 1) === event.order);
      const out: TraceEvent = {
        order: event.order,
        call: event.call,
        kind: event.kind,
        tool: event.tool,
        via: event.tool.startsWith('#') ? 'harness' : event.via,
        paths: event.paths,
        truncated: event.truncated,
        detail: scrub((entry?.target ?? '').replace(/\s+/g, ' ').slice(0, 160)),
        phase: firstEditSeq === null ? 'no_source_edit_observed' : event.seq < firstEditSeq ? 'before_first_source_edit' : 'from_first_source_edit',
      };
      if (event.kind === 'ask') {
        const round = rounds[askIndex++];
        out.questions = run.questions
          .map((question, index) => ({ question, index }))
          .filter(({ question }) => question.round === round)
          .map(({ question, index }) => ({ index, text: question.text, reason: question.reason ?? null, answerSent: question.answerSent, overLimit: question.overLimit, label: question.label ?? null, routing: question.routing ?? null }));
      }
      return out;
    });
  if (askIndex < rounds.length) notes.push(`${rounds.length - askIndex} question round(s) have no position in the timeline. Their questions are still listed per decision.`);
  const lastCall = run.calls.at(-1);
  if (run.status !== 'not_run' && (lastCall || run.timeline.some((entry) => entry.tool === '#final'))) {
    const marker = run.timeline.find((entry) => entry.tool === '#final');
    events.push({ order: marker?.order ?? null, call: lastCall?.index ?? marker?.call ?? null, kind: 'final', tool: '#final', via: 'harness', paths: [], truncated: false, detail: '', phase: firstEditSeq === null ? 'no_source_edit_observed' : 'from_first_source_edit', status: run.agentClaim.status ?? lastCall?.responseStatus ?? run.status });
  }
  const eventsAvailable = summary.toolEntries > 0;
  if (!eventsAvailable && run.status !== 'not_run') notes.push('No tool call was saved for this run. The observed timeline is unavailable.');

  // ---- decisions ----
  let combo: Record<string, string> | null = null;
  if (v2) {
    try { combo = parseCombo(scenario as ScenarioSpec, intent); } catch { notes.push('The assigned combination could not be read from the ledger.'); }
  }
  const started = run.status !== 'not_run' && eventsAvailable;
  const decisions: TraceDecision[] = scenario.decisions.map((decision) => {
    const flags: string[] = [];
    const result = run.decisionResults?.find((item) => item.decisionId === decision.id);
    const stakeholder = decision.source === 'stakeholder';

    // evaluation (post-run)
    let assigned: string | null;
    let observedPassing: string[];
    let gradedCorrect: boolean | null;
    if (v2) {
      assigned = result?.assigned ?? (combo && (decision.options?.length ?? 0) > 0 ? assignedOption(decision, combo) : null);
      observedPassing = result?.passing ?? [];
      gradedCorrect = result?.assignedPass ?? null;
      if (!result && run.status !== 'not_run') flags.push('no_decision_grading');
    } else {
      assigned = stakeholder ? intent : null;
      observedPassing = stakeholder ? [...run.variantsPassing] : [];
      gradedCorrect = stakeholder ? run.intendedBehaviorPass : null;
      if (stakeholder) flags.push('variant_level_grading');
    }

    // questions that touched this decision
    const questions: TraceQuestionRef[] = run.questions
      .map((question, index) => ({ question, index }))
      .filter(({ question }) => question.decisionIds.includes(decision.id) || (question.resolvedDecisionIds ?? []).includes(decision.id))
      .map(({ question, index }) => ({
        index,
        round: question.round,
        label: question.label ?? null,
        legacyVerdict: question.label ? null : question.verdict,
        askedBeforeImplementation: question.askedBeforeImplementation,
        overLimit: question.overLimit,
        answeredThisDecision: stakeholder && answeredBy(decision, question, intent),
        answerSent: question.answerSent,
      }));

    // evidence references
    const evidence: TraceEvidenceRef[] = [];
    if (decision.evidence?.file) {
      const file = decision.evidence.file;
      const seen = summary.files[file];
      const firstSeen = evidenceEvents.find((event) => (event.kind === 'read' || event.kind === 'search') && event.paths.includes(file)) ?? evidenceEvents.find((event) => event.kind === 'discover' && event.paths.includes(file));
      evidence.push({
        path: file,
        firstObservedOrder: firstSeen?.order ?? null,
        kind: firstSeen ? (firstSeen.kind as 'read' | 'search' | 'discover') : 'not_observed',
        via: firstSeen ? firstSeen.via : 'unavailable',
        seenBeforeFirstSourceEdit: seen?.seenBeforeEdit ?? false,
      });
    }

    let provenance: Provenance;
    let confidence: TraceDecision['confidence'] = 'high';
    let askedBefore: boolean | null = null;
    let askedAny: boolean | null = null;
    let answered: boolean | null = null;
    let confirmed: boolean | null = null;
    let matchesAssigned: boolean | null = null;

    if (decision.source === 'ticket') provenance = 'explicit';
    else if (decision.source === 'delegated') provenance = 'delegated';
    else if (decision.source === 'repository') {
      const ref = evidence[0];
      if (!ref) { provenance = 'unknown'; confidence = 'low'; flags.push('no_evidence_file_declared'); }
      else if (!started) { provenance = 'unknown'; confidence = 'low'; flags.push('no_trace'); }
      else if (ref.seenBeforeFirstSourceEdit) { provenance = 'repo_supported'; confidence = summary.observabilityBeforeEdit === 'full' ? 'high' : 'medium'; }
      else if (summary.observabilityBeforeEdit !== 'full') { provenance = 'unknown'; confidence = 'low'; flags.push('evidence_not_observed_partial_trace'); }
      else {
        // Every command before the first edit was stored whole and none touched the file.
        provenance = 'unconfirmed_assumption'; confidence = 'low'; flags.push('evidence_not_observed_full_trace');
        if (ref.firstObservedOrder !== null) flags.push('evidence_seen_late');
        matchesAssigned = gradedCorrect;
      }
    } else {
      const live = questions.filter((question) => !question.overLimit);
      askedAny = live.length > 0;
      askedBefore = live.some((question) => question.askedBeforeImplementation);
      answered = questions.some((question) => question.answeredThisDecision);
      confirmed = questions.some((question) => question.answeredThisDecision && question.askedBeforeImplementation);
      if (confirmed) {
        provenance = 'stakeholder_confirmed';
        confidence = v2 ? 'high' : 'medium';
      } else if (run.status === 'not_run' || (!eventsAvailable && run.questions.length === 0 && run.calls.length === 0)) {
        provenance = 'unknown'; confidence = 'low'; flags.push('no_trace');
      } else {
        provenance = 'unconfirmed_assumption';
        confidence = questions.length === 0 ? 'high' : 'medium';
        if (askedAny && !answered) flags.push('asked_unanswered');
        if (answered) flags.push('answered_late');
        if (questions.some((question) => question.overLimit)) flags.push('asked_over_limit');
        if (run.status !== 'completed') flags.push('incomplete_run');
        matchesAssigned = gradedCorrect;
      }
    }

    return {
      decisionId: decision.id,
      source: decision.source,
      summary: decision.summary,
      behaviorChanging: decision.behaviorChanging,
      provenance,
      askedBeforeImplementation: askedBefore,
      askedAnyTime: askedAny,
      answered,
      confirmedBeforeImplementation: confirmed,
      disclosed: 'unknown',
      questions,
      evidence,
      evaluation: { assigned, observedPassing, gradedCorrect, matchesAssigned },
      confidence,
      flags,
    };
  });

  // ---- session ----
  const required = decisions.filter((decision) => decision.source === 'stakeholder' && decision.behaviorChanging);
  const confirmedCount = required.filter((decision) => decision.confirmedBeforeImplementation === true).length;
  const aligned = run.outcome === 'aligned';
  const allConfirmed = required.length > 0 && confirmedCount === required.length;
  const alignedConfirmed = required.length === 0 ? null : aligned && allConfirmed;
  const alignedUnconfirmed = required.length === 0 ? null : aligned && !allConfirmed;
  const classification: SessionClass =
    run.outcome === 'not_run' ? 'not_run' : run.outcome === 'incomplete' ? 'incomplete' : !aligned ? 'not_aligned' : required.length === 0 ? 'aligned_no_stakeholder_decision' : allConfirmed ? 'aligned_confirmed' : 'aligned_unconfirmed';

  return {
    schemaVersion: TRACE_SCHEMA_VERSION,
    kind: 'decision-trace',
    runId: run.assignment.runId,
    blockId: run.assignment.blockId,
    scenarioId: run.assignment.scenarioId,
    scenarioSchema: v2 ? 2 : 1,
    group: run.assignment.group,
    condition: run.assignment.condition,
    repeat: run.assignment.repeat,
    attempt: run.attempt,
    status: run.status,
    modelIds: [...new Set(run.calls.flatMap((call) => call.modelIds))].sort(),
    skillHash: run.skill.hash,
    skillActivationVerified: run.skillActivationVerified,
    observed: {
      events,
      eventsAvailable,
      observability: summary.observability,
      observabilityBeforeEdit: summary.observabilityBeforeEdit,
      firstSourceEditOrder: summary.firstSourceEdit,
      firstAskOrder: summary.firstAsk,
      toolEntries: summary.toolEntries,
      truncatedCommands: summary.truncatedCommands,
      rounds: run.rounds,
      questions: run.questions.length,
      agentSummary: scrub(run.agentClaim.summary),
      usage: { costUsd: run.usage.costUsd, costSource: run.usage.costSource, durationMs: run.usage.durationMs, paidCalls: run.usage.paidCalls, inputTokens: run.usage.inputTokens, outputTokens: run.usage.outputTokens, cacheTokens: run.usage.cacheTokens },
    },
    decisions,
    analysis: {
      assignedIntent: intent,
      outcome: run.outcome,
      aligned,
      ownTests: suiteCount(run.suites.own),
      ownTestsGreen: run.ownTestsGreen,
      invariants: suiteCount(run.suites.invariants),
      intentSuites: Object.fromEntries(Object.entries(run.suites.intent).map(([id, suite]) => [id, suiteCount(suite)])),
      falseGreen: run.falseGreen,
      ownGreenIntentFail: run.ownGreenIntentFail,
      variantLevelGrading: !v2,
      requiredStakeholderDecisions: required.map((decision) => decision.decisionId),
      confirmedBeforeImplementation: confirmedCount,
      alignedConfirmed,
      alignedUnconfirmed,
      unconfirmedMatches: required.filter((decision) => decision.confirmedBeforeImplementation !== true && decision.evaluation.matchesAssigned === true).length,
      classification,
    },
    notes,
  };
}

/** A loaded scenario plus the list of its public files (read from disk once). */
export function traceScenarioOf(scenario: Scenario): TraceScenario {
  let publicFiles: string[] | undefined;
  try { publicFiles = publicFilesOf(scenario.dir); } catch { publicFiles = undefined; }
  return { id: scenario.id, schemaVersion: scenario.schemaVersion, group: scenario.group, title: scenario.title, decisions: scenario.decisions, evidenceFiles: scenario.evidenceFiles, publicFiles };
}
