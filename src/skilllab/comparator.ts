import { contrastOfPairs, runMetrics } from './aggregate.ts';
import type { Contrast, Pair, RunMetrics, ScenarioInfo } from './aggregate.ts';
import { CONDITION_LABELS, GROUPS } from './types.ts';
import type { Condition, Group, Limits, Manifest, QuestionLabel, RunResult, Schedule } from './types.ts';

export type Side = { manifest: Manifest; schedule: Schedule; runs: RunResult[]; condition: Condition };

/** Demo thresholds. They are policy choices, not statistics. */
export type Policy = {
  /** Fewer matched blocks than this: no verdict. */
  minMatchedBlocks: number;
  /** A drop of the aligned rate of this many points or more is a regression. */
  maxAlignedDropPp: number;
  /** A gain of this many points or more is an improvement. */
  minAlignedGainPp: number;
  /**
   * A rise of the unnecessary-interruption rate of this many points or more is a regression.
   * Used only when the questions have router-v2 labels. Old verdicts never trigger it.
   */
  maxInterruptionRisePp: number;
  /** A scenario the baseline aligned in every matched repeat, where the candidate now aligns in at most this share. */
  criticalScenarioFloor: number;
};

export const DEMO_POLICY: Policy = { minMatchedBlocks: 20, maxAlignedDropPp: 10, minAlignedGainPp: 10, maxInterruptionRisePp: 15, criticalScenarioFloor: 0.5 };

/** `tie` is the machine value. It is printed as "NO OBSERVED OUTCOME REGRESSION". */
export type ComparisonStatus = 'improvement' | 'regression' | 'tie' | 'inconclusive' | 'incompatible';

export const STATUS_TEXT: Record<ComparisonStatus, string> = {
  improvement: 'IMPROVEMENT',
  regression: 'REGRESSION',
  tie: 'NO OBSERVED OUTCOME REGRESSION',
  inconclusive: 'INCONCLUSIVE',
  incompatible: 'INCOMPATIBLE',
};

export const NOT_PROOF_LINE = 'This is not proof that the two skills are equivalent.';
export const AUDIT_FILE = 'results/skilllab/audit-v2-original/AUDIT.md';

/** Router-v2 labels that mean: this question did not need the stakeholder. */
export const UNNECESSARY_LABELS: readonly QuestionLabel[] = ['repository_resolvable', 'ticket_resolvable', 'already_answered', 'delegated_or_irrelevant'];

/**
 * How the questions of the matched sessions were scored.
 * - labels: every question has a router-v2 label. The interruption numbers can be used.
 * - legacy: at least one question has only the old verdict. The old "unnecessary" counts are known to be wrong
 *   (see AUDIT_FILE). They are shown in a note only. They are never a headline and never a regression trigger.
 * - none: no question was asked.
 */
export type QuestionScoring = 'labels' | 'legacy' | 'none';

/** What was run on one side. Printed so a reader can check that only the skill changed. */
export type ConfigEvidence = {
  experimentId: string;
  condition: Condition;
  conditionInManifest: boolean;
  promptHash: string | null;
  skillHash: string | null;
  model: string;
  effort: string | null;
  protocolVersion: number | null;
  protocolHash: string | null;
  harnessHash: string | null;
  toolchainHash: string | null;
  limits: Limits;
  scenarioCount: number;
};

export type ScenarioRow = {
  scenarioId: string;
  group: Group;
  matched: number;
  baselineAligned: number;
  candidateAligned: number;
  /** Sessions with a genuinely unnecessary question. With `questionScoring: 'legacy'` these are the old, flawed counts. */
  baselineInterruptions: number;
  candidateInterruptions: number;
  flag: 'regression' | 'improvement' | '';
};

export type Comparison = {
  status: ComparisonStatus;
  statusText: string;
  reasons: string[];
  baseline: ConfigEvidence;
  candidate: ConfigEvidence;
  sameExperiment: boolean;
  policy: Policy;
  incompatibilities: string[];
  /** Differences that do not block the comparison, but the reader must know. */
  labels: string[];
  plannedBlocks: number;
  matchedBlocks: number;
  missingBlocks: number;
  /** Regression signs seen on the matched pairs. Also filled when the status is `inconclusive`. */
  regressionSigns: string[];
  overall: Contrast | null;
  byGroup: Contrast[];
  questionScoring: QuestionScoring;
  /** Genuinely unnecessary interruptions, from router-v2 labels. All null when the scoring is `legacy`. */
  interruptionRatePp: { baseline: number | null; candidate: number | null; difference: number | null };
  /** Old verdict counts (sessions with a "redundant" or "irrelevant" question). Only set when the scoring is `legacy`. */
  legacyRouting: { baselineSessions: number; candidateSessions: number; matchedBlocks: number; audit: string } | null;
  scenarios: ScenarioRow[];
  note: string;
};

function evidenceOf(side: Side): ConfigEvidence {
  const m = side.manifest;
  const entry = m.conditions[side.condition];
  return {
    experimentId: m.experimentId,
    condition: side.condition,
    conditionInManifest: entry !== undefined,
    promptHash: entry?.promptHash ?? null,
    skillHash: entry?.skillHash ?? null,
    model: m.model,
    effort: m.effort,
    protocolVersion: m.protocolVersion ?? null,
    protocolHash: m.protocolHash ?? null,
    harnessHash: m.harnessHash ?? null,
    toolchainHash: m.toolchainHash ?? null,
    limits: m.limits,
    scenarioCount: Object.keys(m.scenarios).length,
  };
}

const sameExperimentOf = (baseline: Side, candidate: Side) => baseline.manifest.experimentId === candidate.manifest.experimentId;

/**
 * Two result sets can be compared only when everything except the skill is the same.
 * Any entry here makes the comparison `incompatible`.
 *
 * Inside one experiment the two sides share one manifest, so the scenario set, model, limits and harness
 * are the same by construction. The checks still run: they cost nothing and catch a mixed-up input.
 */
export function incompatibilities(baseline: Side, candidate: Side): string[] {
  const out: string[] = [];
  const a = baseline.manifest;
  const b = candidate.manifest;
  const same = sameExperimentOf(baseline, candidate);

  if (!a.conditions[baseline.condition]) out.push(`baseline condition ${baseline.condition} is not in the manifest of ${a.experimentId}`);
  if (!b.conditions[candidate.condition]) out.push(`candidate condition ${candidate.condition} is not in the manifest of ${b.experimentId}`);
  if (same && baseline.condition === candidate.condition) out.push(`both sides are the same condition (${baseline.condition}) of the same experiment`);

  if (a.model !== b.model) out.push(`model: ${a.model} vs ${b.model}`);
  if (a.effort !== b.effort) out.push(`effort: ${a.effort} vs ${b.effort}`);
  const limitKeys = [...new Set([...Object.keys(a.limits ?? {}), ...Object.keys(b.limits ?? {})])].sort() as (keyof Limits)[];
  const limitDiffs = limitKeys.filter((key) => a.limits?.[key] !== b.limits?.[key]).map((key) => `${key} ${a.limits?.[key]} vs ${b.limits?.[key]}`);
  if (limitDiffs.length > 0) out.push(`limits / budgets differ: ${limitDiffs.join(', ')}`);
  if (a.toolchainHash !== b.toolchainHash) out.push('test toolchain differs');
  if (a.harnessHash !== b.harnessHash) out.push('harness / grader version differs (harness hash)');
  if (a.protocolVersion !== b.protocolVersion) out.push(`protocol version: ${a.protocolVersion} vs ${b.protocolVersion}`);
  if (a.skillMechanism !== b.skillMechanism) out.push(`skill mechanism: ${a.skillMechanism} vs ${b.skillMechanism}`);
  if (a.evaluator !== b.evaluator) out.push(`evaluator: ${a.evaluator} vs ${b.evaluator}`);

  // The scenario hash covers the fixture, the hidden tests and the decision ledger of the scenario.
  const ids = new Set([...Object.keys(a.scenarios), ...Object.keys(b.scenarios)]);
  for (const id of [...ids].sort()) {
    if (!a.scenarios[id] || !b.scenarios[id]) out.push(`scenario ${id} is in only one task matrix`);
    else if (a.scenarios[id]!.hash !== b.scenarios[id]!.hash) out.push(`scenario ${id}: fixture, decision ledger or hidden tests differ`);
  }
  const variantOf = (schedule: Schedule) => new Map(schedule.assignments.map((assignment) => [assignment.blockId, assignment.intentVariant]));
  const av = variantOf(baseline.schedule);
  for (const [block, variant] of variantOf(candidate.schedule)) if (av.has(block) && av.get(block) !== variant) out.push(`block ${block}: intended variant differs`);
  return out;
}

/** Differences that are allowed, but must be visible in the output. */
function labelsOf(baseline: Side, candidate: Side): string[] {
  const out: string[] = [];
  const a = baseline.manifest;
  const b = candidate.manifest;
  if (sameExperimentOf(baseline, candidate)) return out;
  out.push(`The two sides come from different experiments (${a.experimentId} and ${b.experimentId}). They did not run in the same randomized order.`);
  if (a.protocolHash !== b.protocolHash) out.push('The protocol hashes differ. This is expected when the seed, the repeats or a skill text changed. Every other part was checked.');
  if (a.seed !== b.seed) out.push(`Seed: ${a.seed} vs ${b.seed}.`);
  for (const condition of new Set([baseline.condition, candidate.condition])) {
    const pa = a.conditions[condition]?.promptHash;
    const pb = b.conditions[condition]?.promptHash;
    if (pa && pb && pa !== pb) out.push(`The prompt hash of condition ${condition} is not the same in the two experiments.`);
  }
  return out;
}

const OLD_UNNECESSARY = new Set(['redundant', 'irrelevant']);
const unnecessaryByLabel = (run: RunResult) => run.questions.some((question) => question.label !== undefined && UNNECESSARY_LABELS.includes(question.label));
const unnecessaryByOldVerdict = (run: RunResult) => run.questions.some((question) => OLD_UNNECESSARY.has(question.verdict));

type Matched = Pair & { baselineRun: RunResult; candidateRun: RunResult };

export function compare(baseline: Side, candidate: Side, infos: Record<string, ScenarioInfo>, policy: Policy = DEMO_POLICY): Comparison {
  const same = sameExperimentOf(baseline, candidate);
  const head = {
    baseline: evidenceOf(baseline),
    candidate: evidenceOf(candidate),
    sameExperiment: same,
    policy,
    labels: labelsOf(baseline, candidate),
    note: 'Thresholds are a demo policy. With a few scenarios and repeats, a flag is a reason to look, not a proven regression.',
  };
  const blocksOf = (side: Side, group?: Group) => side.schedule.assignments.filter((assignment) => assignment.condition === side.condition && (!group || assignment.group === group)).map((assignment) => assignment.blockId);
  // A planned block = a block that the schedule of either side holds for its condition.
  const planned = (group?: Group) => new Set([...blocksOf(baseline, group), ...blocksOf(candidate, group)]).size;

  const problems = incompatibilities(baseline, candidate);
  if (problems.length > 0) {
    return {
      ...head, status: 'incompatible', statusText: STATUS_TEXT.incompatible, reasons: ['The two result sets were not produced under the same conditions. No A/B numbers are shown.'], incompatibilities: problems,
      plannedBlocks: planned(), matchedBlocks: 0, missingBlocks: planned(), regressionSigns: [], overall: null, byGroup: [], questionScoring: 'none',
      interruptionRatePp: { baseline: null, candidate: null, difference: null }, legacyRouting: null, scenarios: [],
    };
  }

  const runsOf = (side: Side): Map<string, { run: RunResult; metrics: RunMetrics }> =>
    new Map(side.runs.filter((run) => run.attempt === 1 && run.status !== 'not_run' && run.assignment.condition === side.condition && infos[run.assignment.scenarioId]).map((run) => [run.assignment.blockId, { run, metrics: runMetrics(run, infos[run.assignment.scenarioId]!) }]));
  const base = runsOf(baseline);
  const cand = runsOf(candidate);
  const pairs: Matched[] = [];
  for (const [block, b] of base) {
    const c = cand.get(block);
    if (c) pairs.push({ scenarioId: b.metrics.scenarioId, baseline: b.metrics, candidate: c.metrics, baselineRun: b.run, candidateRun: c.run });
  }
  const plannedBlocks = Math.max(planned(), pairs.length);
  const missingBlocks = plannedBlocks - pairs.length;
  const seed = baseline.manifest.seed;
  const overall = contrastOfPairs(candidate.condition, baseline.condition, 'all', pairs, plannedBlocks, seed);
  const byGroup = GROUPS.map((group) => {
    const list = pairs.filter((pair) => pair.baseline.group === group);
    return contrastOfPairs(candidate.condition, baseline.condition, group, list, Math.max(planned(group), list.length), seed);
  });

  // Question scoring. One old-style question is enough to distrust the interruption numbers.
  const questions = pairs.flatMap((pair) => [...pair.baselineRun.questions, ...pair.candidateRun.questions]);
  const questionScoring: QuestionScoring = questions.length === 0 ? 'none' : questions.every((question) => question.label !== undefined) ? 'labels' : 'legacy';
  const interrupts = questionScoring === 'legacy' ? unnecessaryByOldVerdict : unnecessaryByLabel;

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
      baselineInterruptions: list.filter((pair) => interrupts(pair.baselineRun)).length,
      candidateInterruptions: list.filter((pair) => interrupts(pair.candidateRun)).length,
      flag: critical ? 'regression' : gained ? 'improvement' : '',
    };
  });

  let interruptionRatePp: Comparison['interruptionRatePp'] = { baseline: null, candidate: null, difference: null };
  let legacyRouting: Comparison['legacyRouting'] = null;
  if (questionScoring === 'legacy') {
    legacyRouting = { baselineSessions: pairs.filter((pair) => unnecessaryByOldVerdict(pair.baselineRun)).length, candidateSessions: pairs.filter((pair) => unnecessaryByOldVerdict(pair.candidateRun)).length, matchedBlocks: pairs.length, audit: AUDIT_FILE };
  } else if (pairs.length > 0) {
    const rate = (pick: (pair: Matched) => boolean) => (100 * pairs.filter(pick).length) / pairs.length;
    const b = rate((pair) => unnecessaryByLabel(pair.baselineRun));
    const c = rate((pair) => unnecessaryByLabel(pair.candidateRun));
    interruptionRatePp = { baseline: b, candidate: c, difference: c - b };
  }

  // Regression signs on the matched pairs. They are computed even when the data is not complete.
  const diff = overall.differencePp ?? 0;
  const regressionSigns: string[] = [];
  if (pairs.length > 0) {
    if (diff <= -policy.maxAlignedDropPp) regressionSigns.push(`Aligned rate fell by ${(-diff).toFixed(1)} points.`);
    if (interruptionRatePp.difference !== null && interruptionRatePp.difference >= policy.maxInterruptionRisePp) regressionSigns.push(`Unnecessary-interruption rate (router-v2 labels) rose by ${interruptionRatePp.difference.toFixed(1)} points.`);
    for (const row of scenarios) if (row.flag === 'regression') regressionSigns.push(`Scenario ${row.scenarioId}: aligned ${row.baselineAligned}/${row.matched} before, ${row.candidateAligned}/${row.matched} now.`);
  }

  // RULE FOR MISSING DATA (one rule, no exception):
  // if any planned block has no matched pair, or there are fewer matched blocks than the policy needs
  // (this includes zero pairs), the status is `inconclusive`. It is never tie, improvement or regression.
  // A regression seen on the matched pairs is still printed in the reasons, marked as a sign on partial data,
  // and kept in `regressionSigns`, so a gate can still stop on it. Missing data is never read as a pass.
  const reasons: string[] = [];
  let status: ComparisonStatus;
  if (missingBlocks > 0 || pairs.length < policy.minMatchedBlocks) {
    status = 'inconclusive';
    if (missingBlocks > 0) reasons.push(`${missingBlocks} of ${plannedBlocks} planned blocks have no matched pair. Missing data is never read as a pass.`);
    if (pairs.length < policy.minMatchedBlocks) reasons.push(`Only ${pairs.length} matched blocks (need ${policy.minMatchedBlocks}). Missing data is never read as a pass.`);
    for (const sign of regressionSigns) reasons.push(`Regression sign on the matched pairs only (partial data): ${sign}`);
  } else if (regressionSigns.length > 0) {
    status = 'regression';
    reasons.push(...regressionSigns);
  } else if (diff >= policy.minAlignedGainPp) {
    status = 'improvement';
    reasons.push(`Aligned rate rose by ${diff.toFixed(1)} points with no regression flag.`);
  } else {
    status = 'tie';
    reasons.push(`Aligned rate changed by ${diff.toFixed(1)} points: inside the policy thresholds.`, NOT_PROOF_LINE);
  }
  // Give the plain contrast rows back (without the run records).
  return { ...head, status, statusText: STATUS_TEXT[status], reasons, incompatibilities: [], plannedBlocks, matchedBlocks: pairs.length, missingBlocks, regressionSigns, overall, byGroup, questionScoring, interruptionRatePp, legacyRouting, scenarios };
}

const pp = (value: number | null) => (value === null ? 'n/a' : `${value > 0 ? '+' : ''}${value.toFixed(1)} pp`);
const usd = (value: number | null) => (value === null ? 'n/a' : `${value >= 0 ? '+' : '-'}$${Math.abs(value).toFixed(3)}`);
const short = (hash: string | null) => (hash ? `\`${hash.slice(0, 12)}\`` : 'none');

/** A Markdown summary that fits in a pull request comment. */
export function comparisonMarkdown(comparison: Comparison): string {
  const { baseline, candidate, overall } = comparison;
  const config = (label: string, pick: (side: ConfigEvidence) => string) => `| ${label} | ${pick(baseline)} | ${pick(candidate)} |`;
  const lines = [
    `## Skill comparison: ${comparison.statusText}`,
    '',
    ...comparison.reasons.map((reason) => `- ${reason}`),
    '',
    '### Configuration evidence',
    '',
    '| | Baseline | Candidate |',
    '| --- | --- | --- |',
    config('Experiment', (s) => s.experimentId),
    config('Condition', (s) => `${CONDITION_LABELS[s.condition] ?? s.condition} (\`${s.condition}\`)${s.conditionInManifest ? '' : ' NOT IN MANIFEST'}`),
    config('Prompt hash', (s) => short(s.promptHash)),
    config('Skill hash', (s) => short(s.skillHash)),
    config('Model', (s) => `${s.model}${s.effort ? ` (effort ${s.effort})` : ''}`),
    config('Protocol version', (s) => (s.protocolVersion === null ? 'n/a' : `v${s.protocolVersion}`)),
    config('Protocol hash', (s) => short(s.protocolHash)),
    config('Harness hash', (s) => short(s.harnessHash)),
    config('Scenarios', (s) => String(s.scenarioCount)),
    '',
    comparison.sameExperiment ? '- Both sides are conditions of the same frozen experiment: same scenarios, model, limits and harness.' : '- The two sides are different experiments.',
    ...comparison.labels.map((label) => `- Note: ${label}`),
  ];
  if (comparison.incompatibilities.length > 0) lines.push('', '### Why they cannot be compared', '', ...comparison.incompatibilities.map((item) => `- ${item}`));
  if (overall) {
    const legacy = comparison.questionScoring === 'legacy';
    const row = (c: Contrast) => `| ${c.scope} | ${c.matchedBlocks} | ${c.missingBlocks} | ${c.candidateOnly} | ${c.baselineOnly} | ${c.bothAligned} | ${c.neither} | ${pp(c.differencePp)} | ${c.intervalPp ? `${c.intervalPp[0].toFixed(0)} to ${c.intervalPp[1].toFixed(0)}` : 'n/a'} |`;
    lines.push(
      '', '### Matched blocks (same scenario, repeat and intended behavior)', '',
      `- Planned blocks: ${comparison.plannedBlocks}. Matched: ${comparison.matchedBlocks}. Missing: ${comparison.missingBlocks}.`,
      '',
      '| Scope | Matched | Missing | Candidate only aligned | Baseline only aligned | Both | Neither | Aligned change | 95% interval (pp) |',
      '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
      row(overall), ...comparison.byGroup.filter((c) => c.matchedBlocks + c.missingBlocks > 0).map(row),
      '',
    );
    if (comparison.questionScoring === 'labels') lines.push(`- Genuinely unnecessary interruptions (router-v2 labels): ${comparison.interruptionRatePp.baseline?.toFixed(1) ?? 'n/a'}% -> ${comparison.interruptionRatePp.candidate?.toFixed(1) ?? 'n/a'}% of sessions (${pp(comparison.interruptionRatePp.difference)})`);
    if (comparison.questionScoring === 'none') lines.push('- No question was asked in the matched sessions.');
    lines.push(`- Mean cost per session: ${usd(overall.meanCostDifferenceUsd)}. Mean time per session: ${overall.meanDurationDifferenceMs === null ? 'n/a' : `${(overall.meanDurationDifferenceMs / 1000).toFixed(0)} s`}.`);
    lines.push(
      '', '### By scenario', '',
      legacy ? '| Scenario | Group | Matched | Baseline aligned | Candidate aligned | Flag |' : '| Scenario | Group | Matched | Baseline aligned | Candidate aligned | Baseline interruptions | Candidate interruptions | Flag |',
      legacy ? '| --- | --- | --- | --- | --- | --- |' : '| --- | --- | --- | --- | --- | --- | --- | --- |',
      ...comparison.scenarios.map((s) => (legacy ? `| ${s.scenarioId} | ${s.group} | ${s.matched} | ${s.baselineAligned} | ${s.candidateAligned} | ${s.flag} |` : `| ${s.scenarioId} | ${s.group} | ${s.matched} | ${s.baselineAligned} | ${s.candidateAligned} | ${s.baselineInterruptions} | ${s.candidateInterruptions} | ${s.flag} |`)),
    );
    if (comparison.legacyRouting) {
      const l = comparison.legacyRouting;
      lines.push(
        '', '### Legacy routing, see audit', '',
        `- These sessions were scored by the old question router (no router-v2 labels). Its "unnecessary question" counts are known to be wrong: see \`${l.audit}\`.`,
        `- Old counts, for the record only: ${l.baselineSessions}/${l.matchedBlocks} baseline sessions and ${l.candidateSessions}/${l.matchedBlocks} candidate sessions had a question with the old verdict "redundant" or "irrelevant".`,
        '- These counts are not a result and are not used for the status.',
      );
    }
  }
  lines.push('', `> ${comparison.note}`, '');
  return lines.join('\n');
}
