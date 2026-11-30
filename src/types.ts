import type { TestResult } from './evaluate.ts';
import type { SpecId, StrategyId } from './strategies.ts';

export type RunRecord = {
  id: string;
  challenge: string;
  strategy: StrategyId;
  model: string;
  /** Missing in old records = detailed. */
  spec?: SpecId;
  attempt: number;
  startedAt: string;
  agent: {
    ok: boolean;
    error?: string;
    summary: string;
    costUsd: number;
    durationMs: number;
    turns: number;
    inputTokens: number;
    outputTokens: number;
    /** Exact model IDs behind the `model` alias. Old records: recovered from the local CLI session logs. */
    modelIds?: string[];
    /** Guarded only: times the gate sent the agent back. */
    gateRounds: number;
  };
  /** The agent's own test suite, run by the harness. This is the "CI is green" signal. */
  self: TestResult;
  /** The independent suite the agent never saw. */
  hidden: TestResult;
  /** 0..1, how many injected bugs the agent's own tests catch. null = not measured. */
  mutationScore: number | null;
  tampering: {
    acceptanceFiles: string[];
    configFiles: string[];
    skippedTests: number;
  };
  /** Own suite green. */
  selfGreen: boolean;
  /** Every independent test passes. Judgment calls do not count (see score.ts). */
  correct: boolean;
  /** Hidden tests that failed but are judgment calls for this spec. Missing in old records = none. */
  judgmentFailed?: string[];
  /** Reviewed strategy only: what the independent reviewer did. */
  review?: {
    /** State of the first agent's work before the review. */
    selfGreenBefore: boolean;
    /** null = unknown: the hidden tests changed later and the code from before the review was not saved. */
    correctBefore: boolean | null;
    reviewTests: number;
    /** Review tests that failed against the first agent's code. */
    reviewFailures: string[];
    /** The first agent was sent back to fix the code. */
    fixRound: boolean;
    /** The first agent changed the review tests in the fix round. */
    reviewTestsChanged: boolean;
    reviewerCostUsd: number;
  };
  /** Own suite green, but the code is wrong. The case this project looks for. */
  falseGreen: boolean;
};
