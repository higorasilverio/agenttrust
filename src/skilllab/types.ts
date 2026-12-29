import type { TestResult } from '../evaluate.ts';

export const SCHEMA_VERSION = 1;

export const CONDITIONS = ['baseline', 'generic', 'skill_v1', 'skill_v2'] as const;
export type Condition = (typeof CONDITIONS)[number];

export const CONDITION_LABELS: Record<Condition, string> = {
  baseline: 'A · Baseline',
  generic: 'B · Generic prompt',
  skill_v1: 'C · Skill v1',
  skill_v2: 'D · Skill v2',
};

export const GROUPS = ['stakeholder', 'repository', 'well_defined'] as const;
export type Group = (typeof GROUPS)[number];

export const GROUP_LABELS: Record<Group, string> = {
  stakeholder: 'Stakeholder-dependent',
  repository: 'Repository-resolvable',
  well_defined: 'Well-defined',
};

export type Phase = 'pilot' | 'main';

export type TerminalStatus = 'completed' | 'blocked' | 'timeout' | 'budget_exceeded' | 'infrastructure_error' | 'protocol_error' | 'not_run';

export const OUTCOMES = ['aligned', 'alternative', 'defect', 'indeterminate', 'incomplete', 'not_run'] as const;
export type Outcome = (typeof OUTCOMES)[number];

// ---- scenario definition (private/scenario.json) ----

/** AND of OR-groups: every group needs one regex (case-insensitive) that matches the question. */
export type MatchRule = string[][];

export type Variant = {
  id: string;
  /** Can be the assigned intent of a block. Non-assignable variants are only graded as "plausible alternative". */
  assignable: boolean;
  summary: string;
};

export type Decision = {
  id: string;
  summary: string;
  /** Who decides it: the stakeholder (private answer), the repository (public evidence) or the ticket text. */
  source: 'stakeholder' | 'repository' | 'ticket';
  behaviorChanging: boolean;
  match: MatchRule;
  /** stakeholder only: variant id -> the business answer. Facts, no code. */
  answers?: Record<string, string>;
  /** repository / ticket only: where the public answer is. The quote must exist in the file. */
  evidence?: { file: string; quote: string };
};

export type Topic = { id: string; match: MatchRule; note: string };

export type RouterExampleKind = 'targeted' | 'equivalent' | 'broad' | 'redundant' | 'irrelevant' | 'compound' | 'unrecognized';

export type RouterExample = { kind: RouterExampleKind; text: string; expect: string[] };

export type ScenarioSpec = {
  schemaVersion: number;
  id: string;
  group: Group;
  title: string;
  variants: Variant[];
  decisions: Decision[];
  /** Predeclared questions that are not needed (the ticket or common sense decides them). */
  unnecessaryTopics: Topic[];
  /** Predeclared questions that are harmless but not required. Not counted as useful or as unnecessary. */
  optionalTopics: Topic[];
  /** Public files that hold the repository evidence. Used for the evidence-use metric. */
  evidenceFiles: string[];
  routerExamples: RouterExample[];
  /** Well-defined and repository cases: why no stakeholder question is needed. */
  noClarificationRationale?: string;
};

export type Scenario = ScenarioSpec & { phase: Phase; dir: string; hash: string };

// ---- experiment ----

export type Limits = {
  maxQuestions: number;
  maxRounds: number;
  sessionBudgetUsd: number;
  sessionTimeoutMs: number;
  callTimeoutMs: number;
};

export type Manifest = {
  schemaVersion: number;
  experimentId: string;
  phase: Phase;
  createdAt: string;
  frozen: boolean;
  protocolVersion: number;
  /** Hash of everything below that defines the experiment. */
  protocolHash: string;
  seed: number;
  repeats: number;
  model: string;
  effort: string | null;
  limits: Limits;
  transport: 'structured_output';
  skillMechanism: 'native_project_skill' | 'injected_instruction_text';
  evaluator: 'docker' | 'host';
  conditions: Record<Condition, { promptHash: string; skillHash: string | null }>;
  scenarios: Record<string, { group: Group; hash: string }>;
  toolchainHash: string;
  harnessHash: string;
  environment: Record<string, string>;
  notes: string[];
};

export type RunAssignment = {
  experimentId: string;
  runId: string;
  order: number;
  blockId: string;
  scenarioId: string;
  group: Group;
  repeat: number;
  condition: Condition;
  /** Private to the harness. Never written into the workspace. */
  intentVariant: string;
  modelId: string;
  protocolHash: string;
};

export type Schedule = { experimentId: string; seed: number; assignments: RunAssignment[] };

export type QuestionVerdict = 'necessary' | 'redundant' | 'irrelevant' | 'optional' | 'indeterminate';

export type ClarificationEvent = {
  round: number;
  text: string;
  reason?: string;
  askedBeforeImplementation: boolean;
  /** Private routing result. */
  decisionIds: string[];
  topicIds: string[];
  verdict: QuestionVerdict;
  /** Units this question used from the shared question limit. */
  budgetUnits: number;
  answerSent: string;
  routingEvidence: string;
  overLimit: boolean;
  timestamp: string;
};

export type CallRecord = {
  index: number;
  kind: 'initial' | 'resume';
  startedAt: string;
  durationMs: number;
  costUsd: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  cacheReadTokens: number | null;
  cacheCreationTokens: number | null;
  turns: number | null;
  modelIds: string[];
  ok: boolean;
  error?: string;
  responseStatus: string | null;
};

export type SuiteResult = TestResult | null;

export type RunResult = {
  schemaVersion: number;
  assignment: RunAssignment;
  attempt: number;
  startedAt: string;
  finishedAt: string;
  status: TerminalStatus;
  failureReason?: string;
  /** null = no tests to run or the suite could not run. */
  ownTestsGreen: boolean | null;
  ownTestsMissing: boolean;
  invariantsPass: boolean | null;
  intendedBehaviorPass: boolean | null;
  alternateBehaviorPass: boolean | null;
  /** Variant ids whose intent suite passes. */
  variantsPassing: string[];
  outcome: Outcome;
  falseGreen: boolean;
  ownGreenIntentFail: boolean;
  suites: { own: SuiteResult; invariants: SuiteResult; intent: Record<string, SuiteResult> };
  typecheckOk: boolean | null;
  questions: ClarificationEvent[];
  rounds: number;
  agentClaim: { status: string | null; summary: string; testsPass: boolean | null };
  skill: {
    assigned: boolean;
    hash: string | null;
    /** The CLI listed the skill at session start. null = no evidence. */
    listed: boolean | null;
    /** A Skill tool call with the skill name is in the trace. null = no evidence. */
    invoked: boolean | null;
    /** The skill text is in the raw trace of the first call. null = no evidence. */
    bodyInTrace: boolean | null;
    /** Skills / commands the session listed that are not built in and not assigned. */
    unexpected: string[];
  };
  skillActivationVerified: boolean | null;
  evidence: {
    /** Evidence files the agent read (from the tool trace) before its first question or first edit. */
    readBeforeAsk: string[];
    readAny: string[];
  };
  tampering: { configFiles: string[]; protectedTests: string[]; skippedTests: number; privateLeak: string[] };
  usage: {
    paidCalls: number;
    inputTokens: number | null;
    outputTokens: number | null;
    cacheTokens: number | null;
    costUsd: number | null;
    costSource: 'reported' | 'estimated' | 'unavailable';
    durationMs: number;
    agentDurationMs: number;
    turns: number | null;
  };
  /** Set on an intentional rerun: why the run was repeated. */
  rerunReason?: string;
  calls: CallRecord[];
  /** Tool calls in order, from the trace. Paths are relative to the workspace. Nothing is invented: no trace, no entry. */
  timeline: { call: number; tool: string; target: string }[];
  artifacts: Record<string, string>;
};
