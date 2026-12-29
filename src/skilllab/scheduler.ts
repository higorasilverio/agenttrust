import { rng, shuffle } from './fsutil.ts';
import { comboId, intentDistribution, isV2, scheduleEntries } from './ledger.ts';
import { assignableVariants } from './scenario.ts';
import { CONDITIONS, phaseConditions } from './types.ts';
import type { Condition, RunAssignment, Scenario, Schedule } from './types.ts';

export const runIdOf = (scenarioId: string, repeat: number, condition: Condition): string => `${scenarioId}__r${repeat}__${condition}`;
export const blockIdOf = (scenarioId: string, repeat: number): string => `${scenarioId}__r${repeat}`;

/**
 * The intended variant of each repeat of one scenario.
 * Variants are spread as evenly as possible. When the split is uneven, `extraIndex` says which
 * variant gets the extra repeat, so this can alternate from scenario to scenario.
 */
export function variantSequence(variantIds: string[], repeats: number, extraIndex: number, random: () => number): string[] {
  const out: string[] = [];
  for (let i = 0; i < repeats; i++) out.push(variantIds[(i + extraIndex) % variantIds.length]!);
  return shuffle(out, random);
}

/**
 * A block is (scenario, repeat, intended variant). Every block runs all conditions with the same variant.
 * Block order and the order of conditions inside a block are shuffled with the seed.
 */
export function buildSchedule(options: {
  experimentId: string;
  scenarios: Scenario[];
  repeats: number;
  seed: number;
  modelId: string;
  protocolHash: string;
  conditions?: readonly Condition[];
}): Schedule {
  const { experimentId, scenarios, repeats, seed, modelId, protocolHash } = options;
  // Default: the condition set of the phase of the scenarios. Old phases: the four original conditions.
  const conditions = options.conditions ?? (scenarios[0] ? phaseConditions(scenarios[0].phase) : CONDITIONS);
  const random = rng(seed);
  const sorted = [...scenarios].sort((a, b) => a.id.localeCompare(b.id));

  type Block = { scenario: Scenario; repeat: number; variant: string };
  const blocks: Block[] = [];
  let multiVariantIndex = 0;
  for (const scenario of sorted) {
    if (isV2(scenario)) {
      // Schema 2: the scenario declares the combination of every repeat. Only which repeat gets which entry is random.
      const entries = scheduleEntries(scenario, repeats).map((combo) => comboId(scenario, combo));
      if (entries.length !== repeats) throw new Error(`${scenario.id}: intentSchedule has ${entries.length} entries, the experiment has ${repeats} repeats`);
      shuffle(entries, random).forEach((variant, index) => blocks.push({ scenario, repeat: index + 1, variant }));
      continue;
    }
    const variants = assignableVariants(scenario).map((variant) => variant.id);
    const sequence = variantSequence(variants, repeats, variants.length > 1 ? multiVariantIndex++ : 0, random);
    sequence.forEach((variant, index) => blocks.push({ scenario, repeat: index + 1, variant }));
  }

  const assignments: RunAssignment[] = [];
  for (const block of shuffle(blocks, random)) {
    for (const condition of shuffle(conditions, random)) {
      assignments.push({
        experimentId,
        runId: runIdOf(block.scenario.id, block.repeat, condition),
        order: assignments.length + 1,
        blockId: blockIdOf(block.scenario.id, block.repeat),
        scenarioId: block.scenario.id,
        group: block.scenario.group,
        repeat: block.repeat,
        condition,
        intentVariant: block.variant,
        modelId,
        protocolHash,
      });
    }
  }
  return { experimentId, seed, assignments };
}

/** Problems of a schedule: wrong size, duplicates, unbalanced conditions, a block with mixed variants. */
export function checkSchedule(schedule: Schedule, scenarios: Scenario[], repeats: number, conditionSet?: readonly Condition[]): string[] {
  const conditions = conditionSet ?? (scenarios[0] ? phaseConditions(scenarios[0].phase) : CONDITIONS);
  const problems: string[] = [];
  const expected = scenarios.length * repeats * conditions.length;
  if (schedule.assignments.length !== expected) problems.push(`${schedule.assignments.length} assignments, expected ${expected}`);
  if (new Set(schedule.assignments.map((assignment) => assignment.runId)).size !== schedule.assignments.length) problems.push('duplicate run ids');

  const blocks = new Map<string, RunAssignment[]>();
  for (const assignment of schedule.assignments) blocks.set(assignment.blockId, [...(blocks.get(assignment.blockId) ?? []), assignment]);
  for (const [blockId, members] of blocks) {
    if (members.length !== conditions.length || new Set(members.map((member) => member.condition)).size !== conditions.length) problems.push(`block ${blockId} does not have every condition once`);
    if (new Set(members.map((member) => member.intentVariant)).size !== 1) problems.push(`block ${blockId} mixes intent variants`);
  }
  for (const scenario of scenarios) {
    if (isV2(scenario)) {
      // Schema 2: the blocks must use exactly the declared combinations, as often as declared.
      const want = intentDistribution(scenario, repeats);
      const got: Record<string, number> = {};
      for (const members of blocks.values()) if (members[0]!.scenarioId === scenario.id) got[members[0]!.intentVariant] = (got[members[0]!.intentVariant] ?? 0) + 1;
      const show = (counts: Record<string, number>) => Object.keys(counts).sort().map((id) => `${id} x${counts[id]}`).join(', ');
      if (show(want) !== show(got)) problems.push(`${scenario.id}: blocks use [${show(got)}], the intent schedule says [${show(want)}]`);
      continue;
    }
    const variants = assignableVariants(scenario).map((variant) => variant.id);
    const counts = variants.map((variant) => [...blocks.values()].filter((members) => members[0]!.scenarioId === scenario.id && members[0]!.intentVariant === variant).length);
    if (counts.reduce((sum, count) => sum + count, 0) !== repeats) problems.push(`${scenario.id}: ${counts.join('+')} blocks, expected ${repeats}`);
    if (Math.max(...counts) - Math.min(...counts) > 1) problems.push(`${scenario.id}: variants are not balanced (${counts.join('/')})`);
  }
  return problems;
}
