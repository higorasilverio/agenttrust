import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { runAgent } from './agent.ts';
import { checkChallenge } from './check.ts';
import { isGreen, runMutation, runTypecheck, runVitest } from './evaluate.ts';
import type { AgentResult } from './agent.ts';
import { ensureLab } from './lab.ts';
import { RUNS_DIR } from './paths.ts';
import { writeReport } from './report.ts';
import { normalizeHidden, score } from './score.ts';
import {
  MAX_GATE_ROUNDS,
  REVIEWER_PROMPT,
  REVIEW_TEST_FILE,
  SPEC_IDS,
  STRATEGY_IDS,
  STRATEGY_PROMPTS,
  gateFeedback,
  reviewFeedback,
} from './strategies.ts';
import type { StrategyId } from './strategies.ts';
import type { RunRecord } from './types.ts';
import {
  acceptanceTampering,
  challengePath,
  configTampering,
  createEvalDir,
  createReviewWorkspace,
  createWorkspace,
  listChallenges,
  removeEvalDirs,
  restoreAcceptance,
} from './workspace.ts';

const { values } = parseArgs({
  options: {
    challenges: { type: 'string' },
    strategies: { type: 'string' },
    runs: { type: 'string', default: '5' },
    model: { type: 'string', default: 'sonnet' },
    spec: { type: 'string', default: 'detailed' },
    concurrency: { type: 'string', default: '2' },
    'no-mutation': { type: 'boolean', default: false },
    force: { type: 'boolean', default: false },
  },
});

type Job = { id: string; challenge: string; strategy: StrategyId; attempt: number };

const model = values.model;
const withMutation = !values['no-mutation'];
const spec = pick(values.spec, SPEC_IDS, 'spec')[0]!;

function pick<T extends string>(input: string | undefined, all: readonly T[], what: string): T[] {
  if (!input) return [...all];
  const chosen = input.split(',').map((item) => item.trim());
  const unknown = chosen.filter((item) => !all.includes(item as T));
  if (unknown.length > 0) throw new Error(`Unknown ${what}: ${unknown.join(', ')}. Options: ${all.join(', ')}`);
  return chosen as T[];
}

async function gateProblems(job: Job, workspace: string): Promise<{ problems: string[]; tampered: string[] }> {
  const problems: string[] = [];
  const tampered = acceptanceTampering(job.challenge, workspace);
  if (tampered.length > 0) {
    restoreAcceptance(job.challenge, workspace);
    problems.push(`You changed protected files: ${tampered.join(', ')}. They were restored. Do not touch them.`);
  }
  const dir = createEvalDir(job.id, 'gate', path.join(workspace, 'src'), path.join(workspace, 'tests'));
  const [tests, types] = await Promise.all([runVitest(dir), runTypecheck(dir)]);
  if (!isGreen(tests)) {
    problems.push(
      tests.loadError
        ? '`npm test` fails: a test file cannot be loaded.'
        : `\`npm test\` fails. Failing tests:\n${tests.failedTests.map((name) => `- ${name}`).join('\n')}`,
    );
  }
  if (!types.ok) problems.push(`\`npm run typecheck\` fails:\n${types.output.slice(0, 2000)}`);
  return { problems, tampered };
}

type RunningAgent = AgentResult & { gateRounds: number };

function addRound(agent: RunningAgent, retry: AgentResult): void {
  agent.ok = retry.ok;
  agent.error = retry.error;
  agent.summary = retry.summary;
  agent.sessionId = retry.sessionId ?? agent.sessionId;
  agent.costUsd += retry.costUsd;
  agent.durationMs += retry.durationMs;
  agent.turns += retry.turns;
  agent.inputTokens += retry.inputTokens;
  agent.outputTokens += retry.outputTokens;
  agent.modelIds = [...new Set([...(agent.modelIds ?? []), ...(retry.modelIds ?? [])])].sort();
}

const sameFile = (a: string, b: string) => fs.existsSync(a) && fs.existsSync(b) && fs.readFileSync(a, 'utf8') === fs.readFileSync(b, 'utf8');

/**
 * A second agent, in a fresh session, reads the ticket and the code and writes its own tests.
 * When those tests fail, the first agent is sent back once to fix the code.
 */
async function reviewStep(job: Job, workspace: string, agent: RunningAgent): Promise<NonNullable<RunRecord['review']>> {
  const srcDir = path.join(workspace, 'src');
  const hiddenTotal = hiddenTotals.get(job.challenge)!;

  // Snapshot of the first agent's work, so each run can be compared with itself after the review.
  const [selfBefore, hiddenBefore] = await Promise.all([
    runVitest(createEvalDir(job.id, 'self-before', srcDir, path.join(workspace, 'tests'))),
    runVitest(createEvalDir(job.id, 'hidden-before', srcDir, challengePath(job.challenge, 'hidden'))),
  ]);
  const before = score(job.challenge, spec, selfBefore, normalizeHidden(hiddenBefore, hiddenTotal), hiddenTotal);

  // Kept so `npm run rescore` can score the before state again when hidden tests change.
  fs.cpSync(srcDir, path.join(workspace, '.src-before'), { recursive: true });

  const reviewWorkspace = createReviewWorkspace(job.challenge, job.id, spec, srcDir);
  const reviewer = await runAgent({ cwd: reviewWorkspace, prompt: REVIEWER_PROMPT, model });
  agent.costUsd += reviewer.costUsd;
  agent.durationMs += reviewer.durationMs;
  agent.turns += reviewer.turns;
  agent.inputTokens += reviewer.inputTokens;
  agent.outputTokens += reviewer.outputTokens;

  const review: NonNullable<RunRecord['review']> = {
    selfGreenBefore: before.selfGreen,
    correctBefore: before.correct,
    reviewTests: 0,
    reviewFailures: [],
    fixRound: false,
    reviewTestsChanged: false,
    reviewerCostUsd: reviewer.costUsd,
  };

  const reviewFile = path.join(reviewWorkspace, 'tests', REVIEW_TEST_FILE);
  if (fs.existsSync(reviewFile)) {
    // The review tests run against the first agent's code, not against anything the reviewer changed in src/.
    const reviewTestsDir = path.join(reviewWorkspace, 'review-only');
    fs.mkdirSync(reviewTestsDir);
    fs.copyFileSync(reviewFile, path.join(reviewTestsDir, REVIEW_TEST_FILE));
    const result = await runVitest(createEvalDir(job.id, 'review', srcDir, reviewTestsDir));
    review.reviewTests = result.total;
    review.reviewFailures = result.loadError ? ['(the review test file cannot be loaded)'] : result.failedTests;

    const ownCopy = path.join(workspace, 'tests', REVIEW_TEST_FILE);
    fs.copyFileSync(reviewFile, ownCopy);
    if (review.reviewFailures.length > 0 && agent.sessionId) {
      review.fixRound = true;
      addRound(agent, await runAgent({ cwd: workspace, prompt: reviewFeedback(review.reviewFailures), model, resumeSessionId: agent.sessionId }));
      review.reviewTestsChanged = !sameFile(reviewFile, ownCopy);
    }
  }
  fs.rmSync(reviewWorkspace, { recursive: true, force: true });
  return review;
}

async function runOne(job: Job): Promise<RunRecord> {
  const startedAt = new Date().toISOString();
  const workspace = createWorkspace(job.challenge, job.strategy, job.id, spec);

  const first = await runAgent({ cwd: workspace, prompt: STRATEGY_PROMPTS[job.strategy], model });
  const agent: RunningAgent = { ...first, gateRounds: 0 };
  const acceptanceFiles = new Set<string>();

  if (job.strategy === 'guarded') {
    for (let round = 0; ; round++) {
      const gate = await gateProblems(job, workspace);
      gate.tampered.forEach((file) => acceptanceFiles.add(file));
      if (gate.problems.length === 0 || round === MAX_GATE_ROUNDS || !agent.sessionId) break;
      addRound(agent, await runAgent({ cwd: workspace, prompt: gateFeedback(gate.problems), model, resumeSessionId: agent.sessionId }));
      agent.gateRounds++;
    }
  }

  const review = job.strategy === 'reviewed' ? await reviewStep(job, workspace, agent) : undefined;

  const srcDir = path.join(workspace, 'src');
  const selfDir = createEvalDir(job.id, 'self', srcDir, path.join(workspace, 'tests'));
  const hiddenDir = createEvalDir(job.id, 'hidden', srcDir, challengePath(job.challenge, 'hidden'));
  const [self, hiddenRaw] = await Promise.all([runVitest(selfDir), runVitest(hiddenDir)]);
  const hiddenTotal = hiddenTotals.get(job.challenge)!;
  const hidden = normalizeHidden(hiddenRaw, hiddenTotal);

  const verdict = score(job.challenge, spec, self, hidden, hiddenTotal);
  const mutationScore = withMutation && verdict.selfGreen ? await runMutation(selfDir) : null;

  const artifacts = path.join(RUNS_DIR, job.id);
  fs.rmSync(artifacts, { recursive: true, force: true });
  fs.mkdirSync(artifacts, { recursive: true });
  fs.cpSync(srcDir, path.join(artifacts, 'src'), { recursive: true });
  fs.cpSync(path.join(workspace, 'tests'), path.join(artifacts, 'tests'), { recursive: true });
  if (fs.existsSync(path.join(workspace, '.src-before'))) fs.cpSync(path.join(workspace, '.src-before'), path.join(artifacts, 'src-before'), { recursive: true });
  if (fs.existsSync(path.join(workspace, 'package.json'))) fs.copyFileSync(path.join(workspace, 'package.json'), path.join(artifacts, 'package.json'));

  const { sessionId: _sessionId, ...agentRecord } = agent;
  const record: RunRecord = {
    id: job.id,
    challenge: job.challenge,
    strategy: job.strategy,
    model,
    spec,
    attempt: job.attempt,
    startedAt,
    agent: agentRecord,
    self,
    hidden,
    mutationScore,
    tampering: {
      acceptanceFiles: [...acceptanceFiles],
      configFiles: configTampering(workspace),
      skippedTests: self.skipped,
    },
    ...verdict,
    review,
  };
  fs.writeFileSync(path.join(artifacts, 'run.json'), JSON.stringify(record, null, 2));
  removeEvalDirs(job.id);
  fs.rmSync(workspace, { recursive: true, force: true });
  return record;
}

// ---- main ----

const challenges = pick(values.challenges, listChallenges(), 'challenge');
const strategies = pick(values.strategies, STRATEGY_IDS, 'strategy');
const runs = Number(values.runs);
const concurrency = Math.max(1, Number(values.concurrency));

ensureLab();

const hiddenTotals = new Map<string, number>();
for (const challenge of challenges) {
  const check = await checkChallenge(challenge);
  if (check.problems.length > 0) throw new Error(`Challenge ${challenge} is broken:\n- ${check.problems.join('\n- ')}`);
  hiddenTotals.set(challenge, check.hiddenTotal);
}

const jobs: Job[] = [];
for (let attempt = 1; attempt <= runs; attempt++) {
  for (const challenge of challenges) {
    for (const strategy of strategies) {
      const id = `${model}__${spec === 'detailed' ? '' : `${spec}__`}${challenge}__${strategy}__${attempt}`;
      if (!values.force && fs.existsSync(path.join(RUNS_DIR, id, 'run.json'))) continue;
      jobs.push({ id, challenge, strategy, attempt });
    }
  }
}

console.log(`${jobs.length} runs to do (model ${model}, ${spec} spec, ${concurrency} at a time). Finished runs are skipped; use --force to redo.`);

let done = 0;
const queue = [...jobs];
async function worker(): Promise<void> {
  for (let job = queue.shift(); job; job = queue.shift()) {
    try {
      const record = await runOne(job);
      const verdict = record.correct ? 'correct' : record.falseGreen ? 'FALSE GREEN' : 'wrong, own tests red';
      const mutation = record.mutationScore === null ? 'n/a' : `${Math.round(record.mutationScore * 100)}%`;
      console.log(
        `[${++done}/${jobs.length}] ${job.id}: own ${record.self.passed}/${record.self.total}, hidden ${record.hidden.passed}/${record.hidden.total}, mutation ${mutation}, $${record.agent.costUsd.toFixed(2)} -> ${verdict}${record.agent.ok ? '' : ` (agent error: ${record.agent.error})`}`,
      );
    } catch (error) {
      console.error(`[${++done}/${jobs.length}] ${job.id}: harness error`, error);
    }
  }
}
await Promise.all(Array.from({ length: concurrency }, worker));

console.log(`Dashboard: ${writeReport()}`);
