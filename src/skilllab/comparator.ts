import { contrastOfPairs, runMetrics } from './aggregate.ts';
import type { Contrast, Pair, RunMetrics, ScenarioInfo } from './aggregate.ts';
import { CONDITION_LABELS, GROUPS } from './types.ts';
import type { Condition, Group, Manifest, RunResult, Schedule } from './types.ts';

export type Side = { manifest: Manifest; schedule: Schedule; runs: RunResult[]; condition: Condition };

/** Demo thresholds. They are policy choices, not statistics. */
export type Policy = {
  /** Fewer matched blocks than this: no verdict. */
  minMatchedBlocks: number;
  /** A drop of the aligned rate of this many points or more is a regression. */
  maxAlignedDropPp: number;
  /** A gain of this many points or more is an improvement. */
  minAlignedGainPp: number;
  /** A rise of the unnecessary-interruption rate of this many points or more is a regression. */
  maxInterruptionRisePp: number;
  /** A scenario the baseline aligned in every matched repeat, where the candidate now aligns in at most this share. */
  criticalScenarioFloor: number;
};

export const DEMO_POLICY: Policy = { minMatchedBlocks: 20, maxAlignedDropPp: 10, minAlignedGainPp: 10, maxInterruptionRisePp: 15, criticalScenarioFloor: 0.5 };

export type ComparisonStatus = 'improvement' | 'regression' | 'tie' | 'inconclusive' | 'incompatible';

export type ScenarioRow = { scenarioId: string; group: Group; matched: number; baselineAligned: number; candidateAligned: number; baselineInterruptions: number; candidateInterruptions: number; flag: 'regression' | 'improvement' | '' };

export type Comparison = {
  status: ComparisonStatus;
  reasons: string[];
  baseline: { experimentId: string; condition: Condition; skillHash: string | null };
  candidate: { experimentId: string; condition: Condition; skillHash: string | null };
  policy: Policy;
  incompatibilities: string[];
  overall: Contrast | null;
  byGroup: Contrast[];
  interruptionRatePp: { baseline: number | null; candidate: number | null; difference: number | null };
  scenarios: ScenarioRow[];
  note: string;
};

/** Two result sets can be compared only when everything except the skill is the same. */
export function incompatibilities(baseline: Side, candidate: Side): string[] {
  const out: string[] = [];
  const a = baseline.manifest;
  const b = candidate.manifest;
  if (a.model !== b.model) out.push(`model: ${a.model} vs ${b.model}`);
  if (a.effort !== b.effort) out.push(`effort: ${a.effort} vs ${b.effort}`);
  if (JSON.stringify(a.limits) !== JSON.stringify(b.limits)) out.push('limits differ');
  if (a.toolchainHash !== b.toolchainHash) out.push('test toolchain differs');
  if (a.harnessHash !== b.harnessHash) out.push('harness / grader version differs');
  if (a.skillMechanism !== b.skillMechanism) out.push(`skill mechanism: ${a.skillMechanism} vs ${b.skillMechanism}`);
  if (a.evaluator !== b.evaluator) out.push(`evaluator: ${a.evaluator} vs ${b.evaluator}`);
  const ids = new Set([...Object.keys(a.scenarios), ...Object.keys(b.scenarios)]);
  for (const id of [...ids].sort()) {
    if (!a.scenarios[id] || !b.scenarios[id]) out.push(`scenario ${id} is in only one task matrix`);
    else if (a.scenarios[id]!.hash !== b.scenarios[id]!.hash) out.push(`scenario ${id}: fixture or hidden tests differ`);
  }
  const variantOf = (schedule: Schedule) => new Map(schedule.assignments.map((assignment) => [assignment.blockId, assignment.intentVariant]));
  const av = variantOf(baseline.schedule);
  for (const [block, variant] of variantOf(candidate.schedule)) if (av.has(block) && av.get(block) !== variant) out.push(`block ${block}: intended variant differs`);
  return out;
}

export function compare(baseline: Side, candidate: Side, infos: Record<string, ScenarioInfo>, policy: Policy = DEMO_POLICY): Comparison {
  const head = {
    baseline: { experimentId: baseline.manifest.experimentId, condition: baseline.condition, skillHash: baseline.manifest.conditions[baseline.condition]?.skillHash ?? null },
    candidate: { experimentId: candidate.manifest.experimentId, condition: candidate.condition, skillHash: candidate.manifest.conditions[candidate.condition]?.skillHash ?? null },
    policy,
    note: 'Thresholds are a demo policy. With a few scenarios and repeats, a flag is a reason to look, not a proven regression.',
  };
  const problems = incompatibilities(baseline, candidate);
  if (problems.length > 0) {
    return { ...head, status: 'incompatible', reasons: ['The two result sets were not produced under the same conditions.'], incompatibilities: problems, overall: null, byGroup: [], interruptionRatePp: { baseline: null, candidate: null, difference: null }, scenarios: [] };
  }

  const metricsOf = (side: Side): Map<string, RunMetrics> =>
    new Map(side.runs.filter((run) => run.attempt === 1 && run.status !== 'not_run' && run.assignment.condition === side.condition && infos[run.assignment.scenarioId]).map((run) => [run.assignment.blockId, runMetrics(run, infos[run.assignment.scenarioId]!)]));
  const base = metricsOf(baseline);
  const cand = metricsOf(candidate);
  const pairs: Pair[] = [];
  for (const [block, b] of base) {
    const c = cand.get(block);
    if (c) pairs.push({ scenarioId: b.scenarioId, baseline: b, candidate: c });
  }
  const plannedBlocks = new Set(baseline.schedule.assignments.map((assignment) => assignment.blockId)).size;
  const seed = baseline.manifest.seed;
  const overall = contrastOfPairs(candidate.condition, baseline.condition, 'all', pairs, plannedBlocks, seed);
  const byGroup = GROUPS.map((group) => {
    const blocks = new Set(baseline.schedule.assignments.filter((assignment) => assignment.group === group).map((assignment) => assignment.blockId)).size;
    return contrastOfPairs(candidate.condition, baseline.condition, group, pairs.filter((pair) => pair.baseline.group === group), blocks, seed);
  });

  const scenarios: ScenarioRow[] = [...new Set(pairs.map((pair) => pair.scenarioId))].sort().map((scenarioId) => {
    const list = pairs.filter((pair) => pair.scenarioId === scenarioId);
    const baselineAligned = list.filter((pair) => pair.baseline.aligned).length;
    const candidateAligned = list.filter((pair) => pair.candidate.aligned).length;
    const critical = baselineAligned === list.length && candidateAligned <= policy.criticalScenarioFloor * list.length;
    const gained = candidateAligned === list.length && baselineAligned <= policy.criticalScenarioFloor * list.length;
    return {
      scenarioId,
      group: list[0]!.baseline.group,
      matched: list.length,
      baselineAligned,
      candidateAligned,
      baselineInterruptions: list.filter((pair) => pair.baseline.unnecessaryInterruption).length,
      candidateInterruptions: list.filter((pair) => pair.candidate.unnecessaryInterruption).length,
      flag: critical ? 'regression' : gained ? 'improvement' : '',
    };
  });

  const rate = (pick: (pair: Pair) => boolean) => (pairs.length === 0 ? null : (100 * pairs.filter(pick).length) / pairs.length);
  const interruptionBase = rate((pair) => pair.baseline.unnecessaryInterruption);
  const interruptionCand = rate((pair) => pair.candidate.unnecessaryInterruption);
  const interruptionDiff = interruptionBase === null || interruptionCand === null ? null : interruptionCand - interruptionBase;

  const reasons: string[] = [];
  let status: ComparisonStatus;
  if (pairs.length < policy.minMatchedBlocks) {
    status = 'inconclusive';
    reasons.push(`Only ${pairs.length} matched blocks (need ${policy.minMatchedBlocks}). Missing data is never read as a pass.`);
  } else {
    const diff = overall.differencePp ?? 0;
    const regressions: string[] = [];
    if (diff <= -policy.maxAlignedDropPp) regressions.push(`Aligned rate fell by ${(-diff).toFixed(1)} points.`);
    if (interruptionDiff !== null && interruptionDiff >= policy.maxInterruptionRisePp) regressions.push(`Unnecessary-interruption rate rose by ${interruptionDiff.toFixed(1)} points.`);
    for (const row of scenarios) if (row.flag === 'regression') regressions.push(`Scenario ${row.scenarioId}: aligned ${row.baselineAligned}/${row.matched} before, ${row.candidateAligned}/${row.matched} now.`);
    if (regressions.length > 0) {
      status = 'regression';
      reasons.push(...regressions);
    } else if (diff >= policy.minAlignedGainPp) {
      status = 'improvement';
      reasons.push(`Aligned rate rose by ${diff.toFixed(1)} points with no regression flag.`);
    } else {
      status = 'tie';
      reasons.push(`Aligned rate changed by ${diff.toFixed(1)} points: inside the policy thresholds.`);
    }
  }
  return { ...head, status, reasons, incompatibilities: [], overall, byGroup, interruptionRatePp: { baseline: interruptionBase, candidate: interruptionCand, difference: interruptionDiff }, scenarios };
}

const pp = (value: number | null) => (value === null ? 'n/a' : `${value > 0 ? '+' : ''}${value.toFixed(1)} pp`);
const usd = (value: number | null) => (value === null ? 'n/a' : `${value >= 0 ? '+' : '-'}$${Math.abs(value).toFixed(3)}`);

/** A Markdown summary that fits in a pull request comment. */
export function comparisonMarkdown(comparison: Comparison): string {
  const { baseline, candidate, overall } = comparison;
  const lines = [
    `## Skill comparison: ${comparison.status.toUpperCase()}`,
    '',
    `- Baseline: ${CONDITION_LABELS[baseline.condition]} (${baseline.experimentId}, skill ${baseline.skillHash?.slice(0, 12) ?? 'none'})`,
    `- Candidate: ${CONDITION_LABELS[candidate.condition]} (${candidate.experimentId}, skill ${candidate.skillHash?.slice(0, 12) ?? 'none'})`,
    '',
    ...comparison.reasons.map((reason) => `- ${reason}`),
  ];
  if (comparison.incompatibilities.length > 0) lines.push('', '### Why they cannot be compared', '', ...comparison.incompatibilities.map((item) => `- ${item}`));
  if (overall) {
    const row = (c: Contrast) => `| ${c.scope} | ${c.matchedBlocks} | ${c.missingBlocks} | ${c.candidateOnly} | ${c.baselineOnly} | ${c.bothAligned} | ${c.neither} | ${pp(c.differencePp)} | ${c.intervalPp ? `${c.intervalPp[0].toFixed(0)} to ${c.intervalPp[1].toFixed(0)}` : 'n/a'} |`;
    lines.push(
      '', '### Matched blocks (same scenario, repeat and intended behavior)', '',
      '| Scope | Matched | Missing | Candidate only aligned | Baseline only aligned | Both | Neither | Aligned change | 95% interval (pp) |',
      '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
      row(overall), ...comparison.byGroup.map(row),
      '',
      `- Unnecessary-interruption rate: ${comparison.interruptionRatePp.baseline?.toFixed(1) ?? 'n/a'}% -> ${comparison.interruptionRatePp.candidate?.toFixed(1) ?? 'n/a'}% (${pp(comparison.interruptionRatePp.difference)})`,
      `- Mean cost per session: ${usd(overall.meanCostDifferenceUsd)}. Mean time per session: ${overall.meanDurationDifferenceMs === null ? 'n/a' : `${(overall.meanDurationDifferenceMs / 1000).toFixed(0)} s`}.`,
      '', '### By scenario', '',
      '| Scenario | Group | Matched | Baseline aligned | Candidate aligned | Baseline interruptions | Candidate interruptions | Flag |',
      '| --- | --- | --- | --- | --- | --- | --- | --- |',
      ...comparison.scenarios.map((s) => `| ${s.scenarioId} | ${s.group} | ${s.matched} | ${s.baselineAligned} | ${s.candidateAligned} | ${s.baselineInterruptions} | ${s.candidateInterruptions} | ${s.flag} |`),
    );
  }
  lines.push('', `> ${comparison.note}`, '');
  return lines.join('\n');
}
