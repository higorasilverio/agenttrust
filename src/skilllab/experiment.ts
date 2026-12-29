import fs from 'node:fs';
import path from 'node:path';
import { ALL_CONDITIONS, SCHEMA_VERSION, phaseConditions } from './types.ts';
import type { Condition, Limits, Manifest, Phase, RunResult, Scenario, Schedule } from './types.ts';
import { promptHash, skillHash } from './conditions.ts';
import { readJson, sha256, writeJsonAtomic } from './fsutil.ts';
import { HARNESS_DIR, SKILLLAB_RESULTS } from './paths.ts';
import { toolchainHash } from './workspace.ts';

export const DEFAULT_LIMITS: Limits = { maxQuestions: 3, maxRounds: 2, sessionBudgetUsd: 1.5, sessionTimeoutMs: 20 * 60_000, callTimeoutMs: 12 * 60_000 };

/** Source files that define how a run is executed and scored. A change here is a new protocol. */
const PROTOCOL_SOURCES = ['types.ts', 'fsutil.ts', 'scenario.ts', 'ledger.ts', 'stakeholder.ts', 'router2.ts', 'scorer.ts', 'evaluate.ts', 'workspace.ts', 'conditions.ts', 'agent-adapter.ts', 'budget.ts', 'scheduler.ts', 'runner.ts', 'experiment.ts'];

export const harnessHash = (): string => sha256(PROTOCOL_SOURCES.map((file) => `${file}\0${fs.readFileSync(path.join(HARNESS_DIR, file), 'utf8')}`).join('\0'));

export type ProtocolInput = {
  phase: Phase;
  seed: number;
  repeats: number;
  model: string;
  effort: string | null;
  limits: Limits;
  skillMechanism: Manifest['skillMechanism'];
  evaluator: Manifest['evaluator'];
  scenarios: Scenario[];
  /** Default: the condition set of the phase. */
  conditions?: readonly Condition[];
};

/** The condition set of an experiment = the keys of its manifest, in display order. */
export const conditionsOf = (manifest: Pick<Manifest, 'conditions'>): Condition[] => ALL_CONDITIONS.filter((condition) => manifest.conditions[condition] !== undefined);

/** --conditions <a,b>: a subset of the conditions of the phase, in the order of the phase. Default: all of them. */
export function conditionSubset(phase: Phase, value: string | undefined): readonly Condition[] {
  const all = phaseConditions(phase);
  if (value === undefined) return all;
  const names = value.split(',').map((name) => name.trim()).filter(Boolean);
  if (names.length === 0) throw new Error('--conditions needs at least one condition');
  for (const name of names) {
    if (!ALL_CONDITIONS.includes(name as Condition)) throw new Error(`Unknown condition ${name}. Options: ${all.join(', ')}`);
    if (!all.includes(name as Condition)) throw new Error(`Condition ${name} is not in phase ${phase}. Options: ${all.join(', ')}`);
  }
  return all.filter((condition) => names.includes(condition));
}

/** Everything that must stay the same during an experiment, and one hash over it. */
export function protocolOf(input: ProtocolInput): Pick<Manifest, 'conditions' | 'scenarios' | 'toolchainHash' | 'harnessHash' | 'protocolHash'> {
  const conditions = Object.fromEntries((input.conditions ?? phaseConditions(input.phase)).map((condition) => [condition, { promptHash: promptHash(condition, input.limits, input.skillMechanism), skillHash: skillHash(condition) }])) as Manifest['conditions'];
  const scenarios = Object.fromEntries([...input.scenarios].sort((a, b) => a.id.localeCompare(b.id)).map((scenario) => [scenario.id, { group: scenario.group, hash: scenario.hash }]));
  const parts = { phase: input.phase, seed: input.seed, repeats: input.repeats, model: input.model, effort: input.effort, limits: input.limits, skillMechanism: input.skillMechanism, evaluator: input.evaluator, conditions, scenarios, toolchainHash: toolchainHash(), harnessHash: harnessHash() };
  return { conditions, scenarios, toolchainHash: parts.toolchainHash, harnessHash: parts.harnessHash, protocolHash: sha256(JSON.stringify(parts)) };
}

export function buildManifest(input: ProtocolInput, extra: { experimentId?: string; protocolVersion: number; environment: Record<string, string>; notes: string[]; now?: Date }): Manifest {
  const protocol = protocolOf(input);
  const now = extra.now ?? new Date();
  return {
    schemaVersion: SCHEMA_VERSION,
    experimentId: extra.experimentId ?? `${input.phase}-${now.toISOString().slice(0, 10)}-${protocol.protocolHash.slice(0, 8)}`,
    phase: input.phase,
    createdAt: now.toISOString(),
    frozen: true,
    protocolVersion: extra.protocolVersion,
    seed: input.seed,
    repeats: input.repeats,
    model: input.model,
    effort: input.effort,
    limits: input.limits,
    transport: 'structured_output',
    skillMechanism: input.skillMechanism,
    evaluator: input.evaluator,
    ...protocol,
    environment: extra.environment,
    notes: extra.notes,
  };
}

export const experimentDir = (id: string) => path.join(SKILLLAB_RESULTS, id);
export const runDir = (experimentId: string, runId: string, attempt = 1) => path.join(experimentDir(experimentId), 'runs', attempt === 1 ? runId : `${runId}__a${attempt}`);
export const loadManifest = (id: string): Manifest => readJson<Manifest>(path.join(experimentDir(id), 'manifest.json'));
export const loadSchedule = (id: string): Schedule => readJson<Schedule>(path.join(experimentDir(id), 'schedule.json'));

export function saveExperiment(manifest: Manifest, schedule: Schedule): string {
  const dir = experimentDir(manifest.experimentId);
  if (fs.existsSync(path.join(dir, 'manifest.json'))) throw new Error(`Experiment ${manifest.experimentId} already exists. A frozen experiment is never overwritten.`);
  writeJsonAtomic(path.join(dir, 'manifest.json'), manifest);
  writeJsonAtomic(path.join(dir, 'schedule.json'), schedule);
  return dir;
}

/** Every saved run record of an experiment, first attempts and reruns. Broken files are reported, never skipped silently. */
export function loadRuns(experimentId: string): { runs: RunResult[]; broken: string[] } {
  const dir = path.join(experimentDir(experimentId), 'runs');
  const runs: RunResult[] = [];
  const broken: string[] = [];
  if (!fs.existsSync(dir)) return { runs, broken };
  for (const name of fs.readdirSync(dir).sort()) {
    const file = path.join(dir, name, 'run.json');
    if (!fs.existsSync(file)) continue;
    try {
      const run = readJson<RunResult>(file);
      if (run.schemaVersion !== SCHEMA_VERSION || !run.assignment?.runId || !run.outcome) throw new Error('bad shape');
      runs.push(run);
    } catch {
      broken.push(name);
    }
  }
  return { runs, broken };
}

/** One process per experiment. The lock holds the process id; a lock of a dead process is taken over. */
export function lockExperiment(experimentId: string): () => void {
  const file = path.join(experimentDir(experimentId), '.lock');
  if (fs.existsSync(file)) {
    const pid = Number(fs.readFileSync(file, 'utf8'));
    let alive = false;
    try {
      process.kill(pid, 0);
      alive = true;
    } catch {
      alive = false;
    }
    if (alive) throw new Error(`Experiment ${experimentId} is in use by process ${pid}.`);
  }
  fs.writeFileSync(file, String(process.pid));
  return () => fs.rmSync(file, { force: true });
}

export const conditionOrder = (condition: Condition): number => ALL_CONDITIONS.indexOf(condition);
