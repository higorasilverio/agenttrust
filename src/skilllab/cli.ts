import { writeTraceOverlay } from './ext-aggregate.ts';
import { auditOverlay, writeExplorer } from './ext-dashboard.ts';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT } from '../paths.ts';
import { scenarioInfo } from './aggregate.ts';
import { ClaudeCodeAdapter } from './agent-adapter.ts';
import { BudgetManager } from './budget.ts';
import { DEMO_POLICY, compare, comparisonMarkdown } from './comparator.ts';
import { dockerAvailable, ensureEvalImage, evalImage } from './evaluate.ts';
import type { EvaluatorMode } from './evaluate.ts';
import { DEFAULT_LIMITS, buildManifest, conditionSubset, conditionsOf, experimentDir, loadManifest, loadRuns, loadSchedule, lockExperiment, protocolOf, runDir, saveExperiment } from './experiment.ts';
import { writeJsonAtomic } from './fsutil.ts';
import { SKILLLAB_RESULTS } from './paths.ts';
import { writeReport } from './report.ts';
import { NOT_STARTED, runSession } from './runner.ts';
import { loadScenarios, validateScenario } from './scenario.ts';
import { buildSchedule, checkSchedule } from './scheduler.ts';
import { checkGroupCounts, checkScenario } from './selfcheck.ts';
import { intentDistribution, isV2, scheduleEntries } from './ledger.ts';
import { ALL_CONDITIONS, PHASES, PHASE_REPEATS, SKILL_MECHANISMS, phaseConditions } from './types.ts';
import type { Condition, Manifest, Phase, RunAssignment } from './types.ts';
import { ensureToolchain } from './workspace.ts';

const DEFAULT_MODEL = 'claude-sonnet-5-6';
const DEFAULT_SEED = 20261229;
const REPEATS: Record<Phase, number> = PHASE_REPEATS;
/** The first study. Its scenario sets are complete, so its checks are always strict. */
const ORIGINAL_PHASES: Phase[] = ['pilot', 'main'];

const [command, ...rest] = process.argv.slice(2);

function evaluatorMode(value: string | undefined): EvaluatorMode {
  const mode = (value ?? process.env.AGENTTRUST_EVALUATOR ?? 'docker') as EvaluatorMode;
  if (mode !== 'docker' && mode !== 'host') throw new Error(`Unknown evaluator: ${mode}. Options: docker, host`);
  if (mode === 'docker') {
    if (!dockerAvailable()) throw new Error('Docker is not running. Start it, or pass --evaluator host (self-check of trusted fixtures only).');
    ensureEvalImage();
  }
  return mode;
}

const phaseOf = (value: string | undefined): Phase => {
  if (!PHASES.includes(value as Phase)) throw new Error(`--phase must be one of: ${PHASES.join(', ')}`);
  return value as Phase;
};

async function pool<T>(items: T[], size: number, work: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: Math.max(1, size) }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
    }),
  );
}

const tryExec = (file: string, args: string[]): string => {
  try {
    return execFileSync(file, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'], timeout: 15_000 }).toString().trim();
  } catch {
    return 'unavailable';
  }
};

async function selfcheck(args: string[]): Promise<number> {
  const { values } = parseArgs({ args, options: { evaluator: { type: 'string' }, scenarios: { type: 'string' }, scenario: { type: 'string' }, phase: { type: 'string' }, 'allow-partial': { type: 'boolean', default: false }, strict: { type: 'boolean', default: false } } });
  ensureToolchain();
  const mode = evaluatorMode(values.evaluator);
  // --scenario <id> and --scenarios <id,id> both pick a subset.
  const only = values.scenarios || values.scenario ? [...(values.scenarios?.split(',') ?? []), ...(values.scenario?.split(',') ?? [])] : undefined;
  let failed = false;
  for (const phase of (values.phase ? [phaseOf(values.phase)] : PHASES) as Phase[]) {
    const all = loadScenarios(phase);
    const scenarios = all.filter((scenario) => !only || only.includes(scenario.id));
    const extension = !ORIGINAL_PHASES.includes(phase);
    if (all.length === 0) {
      // A new phase may have no scenario folder yet. That is a failure only with --strict.
      if (extension && !only) {
        console.log(`${values.strict ? 'FAIL' : '--  '} ${phase}: no scenarios yet`);
        if (values.strict) failed = true;
      }
      continue;
    }
    await pool(scenarios, 3, async (scenario) => {
      const check = await checkScenario(scenario, mode);
      console.log(`${check.problems.length === 0 ? 'OK  ' : 'FAIL'} ${phase}/${check.id}: ${check.hiddenTests} hidden tests`);
      for (const problem of check.problems) {
        failed = true;
        console.log(`     - ${problem}`);
      }
    });
    if (!only && !values['allow-partial']) {
      // The set of a new phase can still be growing: an incomplete set is "pending" unless --strict is given.
      const countProblems = checkGroupCounts(phase, all);
      const pending = extension && !values.strict;
      for (const problem of countProblems) {
        if (!pending) failed = true;
        console.log(`${pending ? 'PENDING' : 'FAIL'} ${problem}`);
      }
      if (pending && countProblems.length > 0) console.log(`PENDING ${phase}: the scenario set is not complete. "plan" will refuse it. Use --strict to make this a failure.`);
      if (all.length > 0 && all.every((scenario) => validateScenario(scenario).length === 0)) {
        const schedule = buildSchedule({ experimentId: 'check', scenarios: all, repeats: REPEATS[phase], seed: DEFAULT_SEED, modelId: DEFAULT_MODEL, protocolHash: 'check' });
        const problems = checkSchedule(schedule, all, REPEATS[phase]);
        console.log(`${problems.length === 0 ? 'OK  ' : 'FAIL'} ${phase} schedule: ${schedule.assignments.length} sessions`);
        for (const problem of problems) {
          failed = true;
          console.log(`     - ${problem}`);
        }
      }
    }
  }
  return failed ? 1 : 0;
}

const PLAN_OPTIONS = {
  phase: { type: 'string' },
  model: { type: 'string', default: DEFAULT_MODEL },
  effort: { type: 'string' },
  seed: { type: 'string', default: String(DEFAULT_SEED) },
  repeats: { type: 'string' },
  'skill-mechanism': { type: 'string', default: 'native_project_skill' },
  conditions: { type: 'string' },
  'session-budget-usd': { type: 'string' },
  'protocol-version': { type: 'string', default: '1' },
  note: { type: 'string', multiple: true },
  'dry-run': { type: 'boolean', default: false },
} as const;

async function plan(args: string[]): Promise<number> {
  const { values } = parseArgs({ args, options: PLAN_OPTIONS });
  const phase = phaseOf(values.phase);
  const scenarios = loadScenarios(phase);
  const problems = [...scenarios.flatMap((scenario) => validateScenario(scenario).map((problem) => `${scenario.id}: ${problem}`)), ...checkGroupCounts(phase, scenarios)];
  if (problems.length > 0) {
    console.error(`Cannot plan, the scenarios have problems:\n- ${problems.join('\n- ')}`);
    return 1;
  }
  const mechanism = values['skill-mechanism'] as Manifest['skillMechanism'];
  if (!SKILL_MECHANISMS.includes(mechanism)) throw new Error(`--skill-mechanism must be one of: ${SKILL_MECHANISMS.join(', ')}`);
  const conditions = conditionSubset(phase, values.conditions);
  const limits = { ...DEFAULT_LIMITS, ...(values['session-budget-usd'] ? { sessionBudgetUsd: Number(values['session-budget-usd']) } : {}) };
  const repeats = Number(values.repeats ?? REPEATS[phase]);
  const seed = Number(values.seed);
  const input = { phase, seed, repeats, model: values.model, effort: values.effort ?? null, limits, skillMechanism: mechanism, evaluator: 'docker' as const, scenarios, conditions };

  const adapter = new ClaudeCodeAdapter();
  await adapter.init();
  // Schema 2: the declared intent schedule of every scenario is published in the notes.
  const intentNotes = scenarios.filter(isV2).map((scenario) => `intent schedule ${scenario.id}: ${Object.entries(intentDistribution(scenario, repeats)).map(([id, count]) => `${id} x${count}`).join(', ')}`);
  for (const scenario of scenarios.filter(isV2)) {
    if (scheduleEntries(scenario, repeats).length !== repeats) throw new Error(`${scenario.id}: intentSchedule has ${scheduleEntries(scenario, repeats).length} entries, --repeats is ${repeats}`);
  }
  const manifest = buildManifest(input, {
    protocolVersion: Number(values['protocol-version']),
    notes: [...(values.note ?? []), ...intentNotes],
    environment: { ...adapter.describe(), node: process.version, platform: `${process.platform} ${process.arch}`, docker: tryExec('docker', ['version', '--format', '{{.Server.Version}}']), evalImage: evalImage(), gitCommit: tryExec('git', ['rev-parse', 'HEAD']), gitDirty: tryExec('git', ['status', '--porcelain']) === '' ? 'no' : 'yes' },
  });
  const schedule = buildSchedule({ experimentId: manifest.experimentId, scenarios, repeats, seed, modelId: values.model, protocolHash: manifest.protocolHash, conditions });
  const scheduleProblems = checkSchedule(schedule, scenarios, repeats, conditions);
  if (scheduleProblems.length > 0) {
    console.error(`Schedule is wrong:\n- ${scheduleProblems.join('\n- ')}`);
    return 1;
  }

  const sessions = schedule.assignments.length;
  console.log(`Experiment ${manifest.experimentId} (${phase})`);
  console.log(`  protocol hash ${manifest.protocolHash}`);
  console.log(`  model ${manifest.model}, seed ${seed}, ${scenarios.length} scenarios x ${conditions.length} conditions x ${repeats} repeats = ${sessions} sessions`);
  console.log(`  conditions: ${conditions.join(', ')}`);
  for (const note of intentNotes) console.log(`  ${note}`);
  console.log(`  per session: at most ${limits.maxQuestions} questions, ${limits.maxRounds} rounds, $${limits.sessionBudgetUsd.toFixed(2)}, ${limits.sessionTimeoutMs / 60000} min`);
  console.log(`  cost: unknown before a pilot. Hard upper bound if every session hits its limit: $${(sessions * limits.sessionBudgetUsd).toFixed(2)}. The run stops at --max-cost-usd.`);
  console.log(`  first sessions: ${schedule.assignments.slice(0, 4).map((assignment) => assignment.runId).join(', ')} ...`);
  if (values['dry-run']) {
    console.log('Dry run: nothing was written.');
    return 0;
  }
  const dir = saveExperiment(manifest, schedule);
  writeJsonAtomic(path.join(dir, 'scenario-info.json'), Object.fromEntries(scenarios.map((scenario) => [scenario.id, scenarioInfo(scenario, schedule)])));
  writeReport(manifest.experimentId);
  console.log(`Frozen in ${path.relative(ROOT, dir)}. Run it with: npm run skilllab:run -- --experiment ${manifest.experimentId} --max-cost-usd <cap>`);
  return 0;
}

/** The current files must still match the frozen manifest. If not, the experiment cannot continue. */
function checkFrozen(manifest: Manifest): string | null {
  const scenarios = loadScenarios(manifest.phase).filter((scenario) => manifest.scenarios[scenario.id]);
  const now = protocolOf({ phase: manifest.phase, seed: manifest.seed, repeats: manifest.repeats, model: manifest.model, effort: manifest.effort, limits: manifest.limits, skillMechanism: manifest.skillMechanism, evaluator: manifest.evaluator, scenarios, conditions: conditionsOf(manifest) });
  if (now.protocolHash === manifest.protocolHash) return null;
  const changed: string[] = [];
  if (now.harnessHash !== manifest.harnessHash) changed.push('harness source');
  if (now.toolchainHash !== manifest.toolchainHash) changed.push('toolchain');
  for (const [id, entry] of Object.entries(manifest.scenarios)) if (now.scenarios[id]?.hash !== entry.hash) changed.push(`scenario ${id}`);
  for (const condition of conditionsOf(manifest)) if (JSON.stringify(now.conditions[condition]) !== JSON.stringify(manifest.conditions[condition])) changed.push(`condition ${condition}`);
  return `The files changed after this experiment was frozen (${changed.join(', ') || 'unknown part'}). Create a new experiment with "plan" and a new --protocol-version.`;
}

function latestExperiment(phase: Phase): string | null {
  if (!fs.existsSync(SKILLLAB_RESULTS)) return null;
  const found = fs
    .readdirSync(SKILLLAB_RESULTS)
    .filter((name) => fs.existsSync(path.join(SKILLLAB_RESULTS, name, 'manifest.json')))
    .map((name) => loadManifest(name))
    .filter((manifest) => manifest.phase === phase)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return found[0]?.experimentId ?? null;
}

async function run(args: string[]): Promise<number> {
  const { values } = parseArgs({
    args,
    options: {
      experiment: { type: 'string' },
      phase: { type: 'string' },
      'max-cost-usd': { type: 'string' },
      concurrency: { type: 'string', default: '2' },
      scenarios: { type: 'string' },
      conditions: { type: 'string' },
      repeat: { type: 'string' },
      limit: { type: 'string' },
      rerun: { type: 'string' },
      reason: { type: 'string' },
      'keep-workspaces': { type: 'boolean', default: false },
    },
  });
  const experimentId = values.experiment ?? (values.phase ? latestExperiment(phaseOf(values.phase)) : null);
  if (!experimentId) throw new Error('No experiment. Create one first: npm run skilllab:plan -- --phase <pilot|main|extended-pilot|extended-main>');
  const cap = Number(values['max-cost-usd']);
  if (!values['max-cost-usd'] || !Number.isFinite(cap) || cap <= 0) throw new Error('--max-cost-usd <amount> is required. Paid runs need an approved cap.');

  const manifest = loadManifest(experimentId);
  const drift = checkFrozen(manifest);
  if (drift) {
    console.error(drift);
    return 1;
  }
  const schedule = loadSchedule(experimentId);
  const scenarios = new Map(loadScenarios(manifest.phase).map((scenario) => [scenario.id, scenario]));
  ensureToolchain();
  const evaluator = evaluatorMode(manifest.evaluator);
  const adapter = new ClaudeCodeAdapter();
  await adapter.init();
  if (adapter.describe().cliVersion !== manifest.environment.cliVersion) console.warn(`Warning: CLI version is ${adapter.describe().cliVersion}, the manifest says ${manifest.environment.cliVersion}.`);

  const unlock = lockExperiment(experimentId);
  const budget = new BudgetManager(cap);
  let stop = false;
  const onSignal = () => {
    stop = true;
    console.log('\nStopping: sessions in flight will finish, no new session starts.');
  };
  process.on('SIGINT', onSignal);

  try {
    let jobs: { assignment: RunAssignment; attempt: number; reason?: string }[];
    if (values.rerun) {
      if (!values.reason) throw new Error('--rerun needs --reason "<why>"');
      const assignment = schedule.assignments.find((item) => item.runId === values.rerun);
      if (!assignment) throw new Error(`Unknown run id ${values.rerun}`);
      let attempt = 2;
      while (fs.existsSync(path.join(runDir(experimentId, assignment.runId, attempt), 'run.json'))) attempt++;
      jobs = [{ assignment, attempt, reason: values.reason }];
    } else {
      const only = { scenarios: values.scenarios?.split(','), conditions: values.conditions?.split(',') as Condition[] | undefined, repeat: values.repeat ? Number(values.repeat) : undefined };
      jobs = schedule.assignments
        .filter((a) => (!only.scenarios || only.scenarios.includes(a.scenarioId)) && (!only.conditions || only.conditions.includes(a.condition)) && (only.repeat === undefined || a.repeat === only.repeat))
        // A saved record is final: finished and failed sessions are never paid for twice.
        .filter((a) => !fs.existsSync(path.join(runDir(experimentId, a.runId), 'run.json')))
        .map((assignment) => ({ assignment, attempt: 1 }));
      if (values.limit) jobs = jobs.slice(0, Number(values.limit));
    }
    console.log(`${experimentId}: ${jobs.length} sessions to run, cap $${cap.toFixed(2)}, ${values.concurrency} at a time.`);

    let done = 0;
    let notStarted = 0;
    await pool(jobs, Number(values.concurrency), async (job) => {
      if (stop) return void notStarted++;
      const scenario = scenarios.get(job.assignment.scenarioId)!;
      try {
        const result = await runSession(job.assignment, scenario, { manifest, adapter, budget, evaluator, attempt: job.attempt, rerunReason: job.reason, keepWorkspace: values['keep-workspaces'] });
        if (result === NOT_STARTED) {
          notStarted++;
          if (!stop) console.log(`Budget: $${budget.spentUsd.toFixed(2)} spent of $${cap.toFixed(2)}. Not enough left for another session. Stopping.`);
          stop = true;
          return;
        }
        console.log(`[${++done}/${jobs.length}] ${job.assignment.runId}: ${result.status} -> ${result.outcome}, ${result.questions.length} questions, ${result.usage.paidCalls} calls, $${(result.usage.costUsd ?? 0).toFixed(3)} (total $${budget.spentUsd.toFixed(2)})`);
      } catch (error) {
        // A harness crash is not an agent failure: nothing is saved, the session stays "not run" and is listed here.
        console.error(`[${++done}/${jobs.length}] ${job.assignment.runId}: HARNESS ERROR, not saved:`, error);
      }
    });

    const { summary } = writeReport(experimentId);
    console.log(`Done. Spent $${budget.spentUsd.toFixed(2)} in this invocation${budget.unmeteredCalls ? ` (${budget.unmeteredCalls} calls had no reported cost and were charged their full reservation)` : ''}.`);
    console.log(`Coverage: ${summary.coverage.started}/${summary.coverage.planned} sessions started, ${summary.coverage.notRun} not run${notStarted ? ` (${notStarted} skipped in this invocation)` : ''}.`);
    console.log(`Dashboard: ${path.relative(ROOT, path.join(experimentDir(experimentId), 'dashboard.html'))}`);
  } finally {
    process.off('SIGINT', onSignal);
    unlock();
  }
  return 0;
}

async function report(args: string[]): Promise<number> {
  const { values } = parseArgs({ args, options: { experiment: { type: 'string' }, phase: { type: 'string' } } });
  const experimentId = values.experiment ?? (values.phase ? latestExperiment(phaseOf(values.phase)) : null);
  if (!experimentId) throw new Error('--experiment <id> is required');
  const { dir, summary } = writeReport(experimentId);
  console.log(`${experimentId}: ${summary.coverage.started}/${summary.coverage.planned} sessions. Files in ${path.relative(ROOT, dir)}: summary.json, results.csv, public-data.json, dashboard.html, EXPERIMENT_REPORT.md`);
  return 0;
}

async function compareCommand(args: string[]): Promise<number> {
  const { values } = parseArgs({
    args,
    options: { experiment: { type: 'string' }, 'candidate-experiment': { type: 'string' }, baseline: { type: 'string', default: 'skill_v1' }, candidate: { type: 'string', default: 'skill_v2' }, 'min-matched': { type: 'string' }, out: { type: 'string' }, 'fail-on-regression': { type: 'boolean', default: false } },
  });
  if (!values.experiment) throw new Error('--experiment <id> is required');
  const side = (id: string, condition: string) => {
    if (!ALL_CONDITIONS.includes(condition as Condition)) throw new Error(`Unknown condition ${condition}. Options: ${ALL_CONDITIONS.join(', ')}`);
    return { manifest: loadManifest(id), schedule: loadSchedule(id), runs: loadRuns(id).runs, condition: condition as Condition };
  };
  const baseline = side(values.experiment, values.baseline);
  const candidate = side(values['candidate-experiment'] ?? values.experiment, values.candidate);
  const infoFile = path.join(experimentDir(values.experiment), 'scenario-info.json');
  const infos = fs.existsSync(infoFile) ? JSON.parse(fs.readFileSync(infoFile, 'utf8')) : Object.fromEntries(loadScenarios(baseline.manifest.phase).map((scenario) => [scenario.id, scenarioInfo(scenario)]));
  const policy = { ...DEMO_POLICY, ...(values['min-matched'] ? { minMatchedBlocks: Number(values['min-matched']) } : {}) };
  const comparison = compare(baseline, candidate, infos, policy);
  const markdown = comparisonMarkdown(comparison);
  const out = values.out ?? experimentDir(values['candidate-experiment'] ?? values.experiment);
  const name = `comparison-${values.baseline}-vs-${values.candidate}`;
  writeJsonAtomic(path.join(out, `${name}.json`), comparison);
  fs.writeFileSync(path.join(out, `${name}.md`), markdown);
  console.log(markdown);
  // stderr: stdout is only the Markdown, so it can be piped into a file or a job summary.
  console.error(`Saved: ${path.relative(ROOT, path.join(out, name))}.{json,md}`);
  // The gate also stops on a regression sign in partial data (status "inconclusive"). Missing data is never a pass.
  return values['fail-on-regression'] && (comparison.status === 'regression' || comparison.regressionSigns.length > 0) ? 1 : 0;
}

/** Rebuilds the Decision Trace of every run, offline. Old experiments: into an overlay folder, never into the experiment folder. */
async function traceCommand(args: string[]): Promise<number> {
  const { values } = parseArgs({ args, options: { experiment: { type: 'string' }, phase: { type: 'string' }, out: { type: 'string' }, 'audit-labels': { type: 'boolean', default: false } } });
  const experimentId = values.experiment ?? (values.phase ? latestExperiment(phaseOf(values.phase)) : null);
  if (!experimentId) throw new Error('--experiment <id> is required');
  const { dir, traces, summary } = writeTraceOverlay(experimentId, values.out ? path.resolve(values.out) : undefined, values['audit-labels'] ? auditOverlay() ?? undefined : undefined);
  console.log(`${experimentId}: ${traces} decision traces (${summary.coverage.started}/${summary.coverage.planned} sessions). Files in ${path.relative(ROOT, dir)}: traces/, ext-summary.json, decisions.csv, EXT_TABLES.md`);
  return 0;
}

/** Rebuilds the explorer page and the visuals, offline. */
async function explorerCommand(args: string[]): Promise<number> {
  const { values } = parseArgs({ args, options: { out: { type: 'string' } } });
  const { dir, data, files } = writeExplorer(values.out ? path.resolve(values.out) : undefined);
  for (const study of data.studies) console.log(`${study.key}: ${study.status}${study.summary ? ` (${study.summary.experimentId}, ${study.summary.coverage.started}/${study.summary.coverage.planned} sessions)` : ''}`);
  if (data.seed) console.log(`seed probe: ${data.seed.probe.status} ${data.seed.probe.results.map((item) => `${item.condition}=${item.refundCents}`).join(' ')}`);
  console.log(`Files in ${path.relative(ROOT, dir)}: ${files.join(', ')}`);
  return 0;
}

const commands: Record<string, (args: string[]) => Promise<number>> = { selfcheck, plan, run, resume: run, report, compare: compareCommand, trace: traceCommand, explorer: explorerCommand };

const handler = commands[command ?? ''];
if (!handler) {
  console.error(`Usage: node src/skilllab/cli.ts <${Object.keys(commands).join('|')}> [options]`);
  process.exit(2);
}
try {
  process.exit(await handler(rest));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
