import { buildDecisionTrace, traceScenarioOf } from './decision-trace.ts';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from '../paths.ts';
import type { AgentAdapter, AgentCall, ToolCall } from './agent-adapter.ts';
import type { BudgetManager } from './budget.ts';
import { initialPrompt, skillBody, skillFile, skillHash } from './conditions.ts';
import type { EvaluatorMode } from './evaluate.ts';
import { runDir } from './experiment.ts';
import { fileHashes, writeJsonAtomic } from './fsutil.ts';
import { SKILL_NAME } from './paths.ts';
import { classifyRun, gradeCandidate, skippedMarkers } from './scorer.ts';
import { answerRound, formatAnswers, newStakeholderState } from './stakeholder.ts';
import { SCHEMA_VERSION } from './types.ts';
import type { CallRecord, ClarificationEvent, Manifest, RunAssignment, RunResult, Scenario, TerminalStatus } from './types.ts';
import { configTampering, createWorkspace, protectedTestTampering, snapshotCandidate, sourceUntouched } from './workspace.ts';

export type RunContext = {
  manifest: Manifest;
  adapter: AgentAdapter;
  budget: BudgetManager;
  evaluator: EvaluatorMode;
  attempt?: number;
  rerunReason?: string;
  keepWorkspace?: boolean;
};

/** A run that could not start because the shared budget is used up. Nothing is saved; it stays "not run". */
export const NOT_STARTED = Symbol('not started');

/** Timeline limits of a run record. */
export const TIMELINE_MAX = 600;
export const TIMELINE_TARGET_MAX = 2000;

const sum = (values: (number | null)[]): number | null => (values.every((value) => value === null) ? null : values.reduce<number>((total, value) => total + (value ?? 0), 0));

const isEdit = (call: ToolCall) => (call.name === 'Edit' || call.name === 'Write') && /(^|\/)src\//.test(call.target);

function relativize(workspace: string, target: string): string {
  // Longest root first: on macOS the real path is the same path with a /private prefix.
  const roots = [fs.existsSync(workspace) ? fs.realpathSync(workspace) : workspace, workspace];
  return roots.reduce((text, root) => text.split(`${root}/`).join(''), target).slice(0, TIMELINE_TARGET_MAX);
}

/** Evidence files the agent opened with the Read tool. A citation in text is not counted. */
function evidenceReads(scenario: Scenario, workspace: string, calls: ToolCall[]): string[] {
  const real = fs.existsSync(workspace) ? fs.realpathSync(workspace) : workspace;
  const read = new Set<string>();
  for (const call of calls) {
    if (call.name !== 'Read') continue;
    const rel = [workspace, real].reduce((target, root) => (target.startsWith(`${root}/`) ? target.slice(root.length + 1) : target), call.target);
    if (scenario.evidenceFiles.includes(rel)) read.add(rel);
  }
  return [...read].sort();
}

/** Tool calls that point at this repository or the home folder: a possible look at private files. */
function privateLeaks(calls: ToolCall[]): string[] {
  const needles = [ROOT, os.homedir(), 'evals/skilllab', 'scenario.json'];
  return [...new Set(calls.filter((call) => needles.some((needle) => call.target.includes(needle))).map((call) => `${call.name}: ${call.target.slice(0, 160)}`))];
}

/**
 * One task session: first call, clarification rounds, evaluation, saved record.
 * All calls of the session share one cost limit and one time limit.
 */
export async function runSession(assignment: RunAssignment, scenario: Scenario, context: RunContext): Promise<RunResult | typeof NOT_STARTED> {
  const { manifest, adapter, budget, evaluator } = context;
  const attempt = context.attempt ?? 1;
  const limits = manifest.limits;
  const dir = runDir(assignment.experimentId, assignment.runId, attempt);
  const startedAt = new Date().toISOString();
  const startedMs = Date.now();

  const skill = skillFile(assignment.condition);
  const native = manifest.skillMechanism === 'native_project_skill';
  // Self-trigger mode: the skill is installed the same way, but the prompt does not call it.
  const auto = manifest.skillMechanism === 'native_auto_trigger';
  const installed = native || auto;
  const marker = skill ? skillBody(skill).split('\n').find((line) => /^1\./.test(line)) : undefined;

  const calls: CallRecord[] = [];
  const questions: ClarificationEvent[] = [];
  const toolCalls: ToolCall[] = [];
  const timeline: RunResult['timeline'] = [];
  const stakeholder = newStakeholderState();
  // `order` is global, so the order of tools, questions and the final reply can be read from the record.
  const mark = (call: number, tool: string, target: string) => {
    if (timeline.length < TIMELINE_MAX) timeline.push({ call, tool, target, order: timeline.length + 1 });
  };
  let status: TerminalStatus | null = null;
  let failureReason: string | undefined;
  let sessionId: string | undefined;
  let last: AgentCall | null = null;
  const markerSeen: (boolean | null)[] = [];
  let first: AgentCall | null = null;
  let spent = 0;
  let prompt = initialPrompt(assignment.condition, limits, manifest.skillMechanism);
  let toolCallsBeforeFirstAsk: ToolCall[] | null = null;
  let workspace = '';

  while (status === null) {
    const sessionLeft = limits.sessionBudgetUsd - spent;
    const timeLeft = limits.sessionTimeoutMs - (Date.now() - startedMs);
    if (sessionLeft < 0.05) { status = 'budget_exceeded'; failureReason = 'session cost limit'; break; }
    if (timeLeft < 30_000) { status = 'timeout'; failureReason = 'session time limit'; break; }
    const reservation = Math.round(sessionLeft * 100) / 100;
    if (!budget.reserve(reservation)) {
      if (calls.length === 0) return NOT_STARTED;
      status = 'budget_exceeded';
      failureReason = 'shared budget of this invocation is used up';
      break;
    }
    if (calls.length === 0) {
      fs.rmSync(dir, { recursive: true, force: true });
      workspace = createWorkspace(scenario, attempt === 1 ? assignment.runId : `${assignment.runId}__a${attempt}`, installed ? skill : null);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'prompt.txt'), prompt);
      writeJsonAtomic(path.join(dir, 'public-hashes.json'), fileHashes(workspace, (rel) => rel.startsWith('node_modules')));
    }

    const callStarted = new Date().toISOString();
    const call = await adapter.call({
      cwd: workspace,
      prompt,
      model: manifest.model,
      effort: manifest.effort,
      resumeSessionId: sessionId,
      timeoutMs: Math.min(limits.callTimeoutMs, timeLeft),
      maxBudgetUsd: reservation,
      traceFile: path.join(dir, `trace-${calls.length + 1}.jsonl`),
      // Self-trigger mode: the skill can load in any call, so every call is checked.
      traceMarker: calls.length === 0 || auto ? marker : undefined,
    });
    budget.settle(reservation, call.costUsd);
    spent += call.costUsd ?? reservation;
    last = call;
    first ??= call;
    markerSeen.push(call.markerInTrace);
    sessionId = call.sessionId ?? sessionId;
    toolCalls.push(...call.toolCalls);
    for (const tool of call.toolCalls) mark(calls.length + 1, tool.name, relativize(workspace, tool.target));
    calls.push({
      index: calls.length + 1,
      kind: calls.length === 0 ? 'initial' : 'resume',
      startedAt: callStarted,
      durationMs: call.durationMs,
      costUsd: call.costUsd,
      inputTokens: call.inputTokens,
      outputTokens: call.outputTokens,
      cacheReadTokens: call.cacheReadTokens,
      cacheCreationTokens: call.cacheCreationTokens,
      turns: call.turns,
      modelIds: call.modelIds,
      ok: call.ok,
      error: call.error,
      responseStatus: call.response?.status ?? null,
    });
    // Saved after every call, so a crash never loses what was already paid for.
    writeJsonAtomic(path.join(dir, 'calls.json'), calls);
    snapshotCandidate(workspace, path.join(dir, 'snapshots', `after-call-${calls.length}`));

    if (!call.ok || !call.response) {
      status = call.errorKind === 'timeout' ? 'timeout' : call.errorKind === 'budget' ? 'budget_exceeded' : call.errorKind === 'protocol' ? 'protocol_error' : 'infrastructure_error';
      failureReason = call.error;
    } else if (call.response.status === 'completed') {
      status = 'completed';
      mark(calls.length, '#final', 'completed');
    } else if (call.response.status === 'blocked') {
      status = 'blocked';
      failureReason = call.response.blocked_reason ?? 'blocked';
      mark(calls.length, '#final', 'blocked');
    } else {
      toolCallsBeforeFirstAsk ??= [...toolCalls];
      const events = answerRound(scenario, assignment.intentVariant, call.response.questions ?? [], stakeholder, limits, sourceUntouched(scenario, workspace));
      questions.push(...events);
      mark(calls.length, '#ask', `${events.length} question(s), round ${stakeholder.rounds}`);
      writeJsonAtomic(path.join(dir, 'questions.json'), questions);
      if (!sessionId) { status = 'protocol_error'; failureReason = 'no session id to resume'; }
      // Two rounds past the limit only get the limit reply. After that the session stops.
      else if (stakeholder.rounds > limits.maxRounds + 2) { status = 'protocol_error'; failureReason = 'kept asking after the clarification limit'; }
      else prompt = formatAnswers(events);
    }
  }

  // ---- trusted evaluation ----
  const finalDir = path.join(dir, 'final');
  let grade: Awaited<ReturnType<typeof gradeCandidate>> | null = null;
  let symlinks: string[] = [];
  if (workspace) {
    symlinks = snapshotCandidate(workspace, finalDir);
    grade = await gradeCandidate(scenario, `${assignment.experimentId}-${assignment.runId}-a${attempt}`, finalDir, evaluator);
    writeJsonAtomic(path.join(dir, 'grading.json'), grade);
  }
  const verdict = classifyRun(status, scenario, assignment.intentVariant, grade?.suites ?? null);

  const firstEdit = toolCalls.findIndex(isEdit);
  const beforeEdit = firstEdit === -1 ? toolCalls : toolCalls.slice(0, firstEdit);
  const beforeAskOrEdit = toolCallsBeforeFirstAsk && toolCallsBeforeFirstAsk.length < beforeEdit.length ? toolCallsBeforeFirstAsk : beforeEdit;

  const listed = first?.listed ?? null;
  const expected = new Set(installed && skill ? [SKILL_NAME] : []);
  const anyMarker = markerSeen.includes(true) ? true : markerSeen.includes(false) ? false : null;
  const skillEvidence: RunResult['skill'] = {
    assigned: Boolean(skill),
    hash: skillHash(assignment.condition),
    listed: listed === null ? null : listed.includes(SKILL_NAME),
    invoked: first ? toolCalls.some((call) => call.name === 'Skill' && call.target.includes(SKILL_NAME)) : null,
    bodyInTrace: auto ? anyMarker : (first?.markerInTrace ?? null),
    unexpected: (listed ?? []).filter((name) => !expected.has(name) && !BUILT_IN.has(name)),
  };
  // Native skill: the session lists it and the text reached the model (tool call or expanded prompt).
  // Injected text: the prompt holds it by construction, so there is nothing to verify: null.
  // Self-trigger: nothing is required. true = the skill text reached the model, false = it did not. The session is graded either way.
  const skillActivationVerified = !skill
    ? null
    : auto
      ? skillEvidence.bodyInTrace
      : !native ? null : skillEvidence.listed === null ? null : skillEvidence.listed && Boolean(skillEvidence.invoked || skillEvidence.bodyInTrace);

  const cost = sum(calls.map((call) => call.costUsd));
  const result: RunResult = {
    schemaVersion: SCHEMA_VERSION,
    assignment,
    attempt,
    startedAt,
    finishedAt: new Date().toISOString(),
    status,
    failureReason,
    ...verdict,
    ownTestsMissing: grade?.ownTestsMissing ?? true,
    suites: grade?.suites ?? { own: null, invariants: null, intent: {} },
    typecheckOk: grade?.typecheckOk ?? null,
    questions,
    rounds: stakeholder.rounds,
    agentClaim: { status: last?.response?.status ?? null, summary: (last?.response?.summary ?? last?.resultText ?? '').slice(0, 2000), testsPass: last?.response?.tests_pass ?? null },
    skill: skillEvidence,
    skillActivationVerified,
    ...(auto && skill ? { skillToolCalled: Boolean(skillEvidence.invoked) } : {}),
    evidence: { readBeforeAsk: evidenceReads(scenario, workspace, beforeAskOrEdit), readAny: evidenceReads(scenario, workspace, toolCalls) },
    tampering: {
      configFiles: workspace ? configTampering(workspace) : [],
      protectedTests: workspace ? protectedTestTampering(scenario, workspace) : [],
      skippedTests: (grade?.suites.own?.skipped ?? 0) + (workspace ? skippedMarkers(finalDir) : 0),
      privateLeak: [...privateLeaks(toolCalls), ...symlinks.map((rel) => `symlink in candidate: ${rel}`)],
    },
    usage: {
      paidCalls: calls.length,
      inputTokens: sum(calls.map((call) => call.inputTokens)),
      outputTokens: sum(calls.map((call) => call.outputTokens)),
      cacheTokens: sum(calls.map((call) => sum([call.cacheReadTokens, call.cacheCreationTokens]))),
      costUsd: cost,
      costSource: cost === null ? 'unavailable' : 'reported',
      durationMs: Date.now() - startedMs,
      agentDurationMs: calls.reduce((total, call) => total + call.durationMs, 0),
      turns: sum(calls.map((call) => call.turns)),
    },
    rerunReason: context.rerunReason,
    calls,
    timeline,
    artifacts: { prompt: 'prompt.txt', finalCandidate: 'final/', snapshots: 'snapshots/', traces: 'trace-<n>.jsonl', grading: 'grading.json', questions: 'questions.json', publicHashes: 'public-hashes.json' },
  };
  writeJsonAtomic(path.join(dir, 'run.json'), result);
  // Decision Trace of the run: observed events and post-run analysis, kept apart.
  writeJsonAtomic(path.join(dir, 'decision-trace.json'), buildDecisionTrace(traceScenarioOf(scenario), result));
  if (workspace && !context.keepWorkspace) fs.rmSync(workspace, { recursive: true, force: true });
  return result;
}

/** Commands the CLI always lists. Anything else that is not the assigned skill is reported as unexpected. */
const BUILT_IN = new Set(['compact', 'context', 'cost', 'init', 'review', 'security-review', 'pr-comments', 'release-notes', 'todos', 'insights', 'clear', 'help', 'model', 'memory', 'status', 'config', 'debug', 'batch', 'loop', 'simplify', 'code-review', 'schedule', 'heapdump', 'usage', 'ship', 'steward', 'run', 'update-config', 'keybindings-help', 'fewer-permission-prompts', 'claude-api', 'doctor', 'plugin-authoring']);
