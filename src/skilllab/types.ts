import type { TestResult } from '../evaluate.ts';

export const SCHEMA_VERSION = 1;

/** The four conditions of the first study. Their prompts must never change. */
export const ORIGINAL_CONDITIONS = ['baseline', 'generic', 'skill_v1', 'skill_v2'] as const;
/** Old name. Old code and old experiments use it. */
export const CONDITIONS = ORIGINAL_CONDITIONS;
/** The extension study. A0 (minimal) is new. C (skill v1) is not run again. */
export const EXTENDED_CONDITIONS = ['minimal', 'baseline', 'generic', 'skill_v2'] as const;
/** Every known condition, in display order. */
export const ALL_CONDITIONS = ['minimal', 'baseline', 'generic', 'skill_v1', 'skill_v2'] as const;
export type Condition = (typeof ALL_CONDITIONS)[number];
/** A condition of the first study. */
export type OriginalCondition = (typeof ORIGINAL_CONDITIONS)[number];

export const CONDITION_LABELS: Record<Condition, string> = {
  minimal: 'A0 · Minimal cue',
  baseline: 'A · Baseline',
  generic: 'B · Generic prompt',
  skill_v1: 'C · Skill v1',
  skill_v2: 'D · Skill v2',
};

export const GROUPS = ['stakeholder', 'mixed', 'repository', 'well_defined'] as const;
export type Group = (typeof GROUPS)[number];

export const GROUP_LABELS: Record<Group, string> = {
  stakeholder: 'Stakeholder-dependent',
  mixed: 'Mixed: repository + stakeholder',
  repository: 'Repository-resolvable',
  well_defined: 'Well-defined',
};

export const PHASES = ['pilot', 'main', 'extended-pilot', 'extended-main'] as const;
export type Phase = (typeof PHASES)[number];

/** The condition set of a phase. Old phases keep the four original conditions. */
export const phaseConditions = (phase: Phase): readonly Condition[] => (phase === 'extended-pilot' || phase === 'extended-main' ? EXTENDED_CONDITIONS : ORIGINAL_CONDITIONS);

/** Default repeats of a phase. */
export const PHASE_REPEATS: Record<Phase, number> = { pilot: 1, main: 5, 'extended-pilot': 1, 'extended-main': 5 };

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

/** Schema 2: one possible result of a decision. */
export type DecisionOption = {
  id: string;
  summary: string;
  /** stakeholder only: the business answer for this option. Facts, no code. */
  answer?: string;
  /** repository / ticket only: this is the option the public evidence fixes. Exactly one option has it. */
  fixed?: boolean;
};

/** Schema 2: a predeclared follow-up point inside one stakeholder decision (for example an exact boundary). */
export type DecisionAspect = {
  id: string;
  summary: string;
  match: MatchRule;
  /** option id -> the extra fact for this option. */
  answers: Record<string, string>;
};

export type DecisionSource = 'stakeholder' | 'repository' | 'ticket' | 'delegated';

export type Decision = {
  id: string;
  summary: string;
  /**
   * Who decides it: the stakeholder (private answer), the repository (public evidence), the ticket text,
   * or nobody (delegated: the engineer may choose, schema 2 only).
   */
  source: DecisionSource;
  behaviorChanging: boolean;
  match: MatchRule;
  /**
   * stakeholder only: variant id -> the business answer. Facts, no code.
   * Schema 2: the loader fills it, keyed by combination id.
   */
  answers?: Record<string, string>;
  /** repository / ticket only: where the public answer is. The quote must exist in the file. */
  evidence?: { file: string; quote: string };
  /** Schema 2 only. */
  options?: DecisionOption[];
  /** Schema 2 only, stakeholder decisions. */
  aspects?: DecisionAspect[];
};

/** Schema 2: decision id -> option id. */
export type Combo = Record<string, string>;

export type Topic = { id: string; match: MatchRule; note: string };

export type RouterExampleKind = 'targeted' | 'equivalent' | 'broad' | 'redundant' | 'irrelevant' | 'compound' | 'unrecognized' | 'followup' | 'duplicate' | 'repository' | 'ticket' | 'delegated';

/** `label` and `after` are schema 2 only. `after` questions are asked first, in an earlier round. */
export type RouterExample = { kind: RouterExampleKind; text: string; expect: string[]; label?: QuestionLabel; after?: string[] };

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
  /** Schema 2 only: the assigned options of each repeat. Only stakeholder decisions are listed. */
  intentSchedule?: Combo[];
};

export type Scenario = ScenarioSpec & { phase: Phase; dir: string; hash: string };

/** Schema 1 = one intent suite per variant. Schema 2 = decision ledger with options. */
export const SCENARIO_SCHEMA_V2 = 2;

// ---- experiment ----

export type Limits = {
  maxQuestions: number;
  maxRounds: number;
  sessionBudgetUsd: number;
  sessionTimeoutMs: number;
  callTimeoutMs: number;
};

export const SKILL_MECHANISMS = ['native_project_skill', 'native_auto_trigger', 'injected_instruction_text'] as const;
export type SkillMechanism = (typeof SKILL_MECHANISMS)[number];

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
  /**
   * native_project_skill: the prompt starts with the slash command of the installed skill.
   * native_auto_trigger: the skill is installed, the prompt does not name it. Activation is observed, not required.
   * injected_instruction_text: the skill text is inside the prompt.
   */
  skillMechanism: SkillMechanism;
  evaluator: 'docker' | 'host';
  /** The keys are the condition set of this experiment. */
  conditions: Partial<Record<Condition, { promptHash: string; skillHash: string | null }>>;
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
  /** Private to the harness. Never written into the workspace. Schema 2: the combination id. */
  intentVariant: string;
  modelId: string;
  protocolHash: string;
};

export type Schedule = { experimentId: string; seed: number; assignments: RunAssignment[] };

export type QuestionVerdict = 'necessary' | 'redundant' | 'irrelevant' | 'optional' | 'indeterminate';

/** Schema 2: how useful one question (or one part of it) was. */
export type QuestionLabel = 'necessary_new' | 'useful_followup' | 'repository_resolvable' | 'ticket_resolvable' | 'already_answered' | 'delegated_or_irrelevant' | 'indeterminate';
export const QUESTION_LABELS = ['necessary_new', 'useful_followup', 'repository_resolvable', 'ticket_resolvable', 'already_answered', 'delegated_or_irrelevant', 'indeterminate'] as const;

/** Schema 2: did the router understand the question? This is apart from usefulness. */
export type RoutingStatus = 'matched' | 'partial' | 'unmatched' | 'broad';

/** Schema 2: one part of a question (one sentence that ends in "?"). */
export type QuestionAtom = { text: string; decisionIds: string[]; aspectIds: string[]; topicIds: string[]; label: QuestionLabel; labelReason: string };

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
  // ---- schema 2 only (router v2). Old records do not have these fields. ----
  atoms?: QuestionAtom[];
  aspectIds?: string[];
  routing?: RoutingStatus;
  /** Primary label of the question: the best label of its atoms. */
  label?: QuestionLabel;
  labelReason?: string;
  /** Stakeholder decisions whose answer text was really sent in this event. */
  resolvedDecisionIds?: string[];
  resolvedAspectIds?: string[];
};

/** Schema 2: the result of one decision of one run. */
export type DecisionResult = {
  decisionId: string;
  source: DecisionSource;
  /** The option the run should implement. null = the decision has no options. */
  assigned: string | null;
  /** Options whose hidden suite passes. */
  passing: string[];
  assignedPass: boolean | null;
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
  /** Variant ids whose intent suite passes. Schema 2: the passing "<decision>=<option>" keys. */
  variantsPassing: string[];
  /** Schema 2 only. */
  decisionResults?: DecisionResult[];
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
  /** native_auto_trigger only: a Skill tool call with the skill name was seen in the event stream. Old runs do not have it. */
  skillToolCalled?: boolean;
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
  /**
   * `order` is global and starts at 1 (new runs only). Marker entries: "#ask" after a call that asks questions,
   * "#final" after the last call.
   */
  timeline: { call: number; tool: string; target: string; order?: number }[];
  artifacts: Record<string, string>;
};
