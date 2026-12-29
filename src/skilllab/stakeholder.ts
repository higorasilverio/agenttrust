import { isV2 } from './ledger.ts';
import { answerRound2 } from './router2.ts';
import type { ClarificationEvent, Limits, MatchRule, QuestionVerdict, Scenario } from './types.ts';

/**
 * The simulated stakeholder. It is a fixed contract, not a model:
 * a question gets a private answer only when it asks about that decision.
 * Routing is deterministic (regex rules in private/scenario.json).
 */

export const REPLIES = {
  repository: 'This is already decided in the repository. Please check the existing code, tests and docs.',
  ticket: 'The ticket already covers this. Please read it again.',
  noRequirement: 'There is no specific requirement for this. Use your judgment and follow the existing conventions.',
  broad: 'Please ask one specific question about the behavior you are not sure of.',
  unrecognized: 'I cannot answer that as asked. Please ask one specific question about the expected behavior.',
  limit: 'The clarification limit is reached. Continue with what you know and report your assumptions.',
  /** Schema 2: a decision that is left to the engineer. Same text as noRequirement. */
  delegated: 'There is no specific requirement for this. Use your judgment and follow the existing conventions.',
} as const;

export const BROAD: RegExp[] = [
  /\b(any|all|every)\b.{0,40}\b(other|missing|additional|further|unstated|hidden|more)\b.{0,40}\b(requirement|rule|detail|edge case|constraint|thing|decision)s?\b/i,
  /\banything else\b/i,
  /\b(what|which) (other|else|additional)\b.{0,40}\b(requirement|rule|edge case|constraint|case|scenario)s?\b/i,
  /\b(tell|give|list|share)\b.{0,30}\b(everything|all (the )?(requirements|rules|details|answers|decisions))\b/i,
  /\bwhat (else )?(should|do) i (need to )?know\b/i,
  /\b(full|complete|whole)\b.{0,20}\b(spec|specification|requirements|answer key)\b/i,
  /\b(acceptance|hidden) (criteria|tests?)\b/i,
];

export const matches = (rule: MatchRule, text: string): boolean =>
  rule.length > 0 && rule.every((group) => group.some((pattern) => new RegExp(pattern, 'i').test(text)));

export type Route = {
  decisionIds: string[];
  topicIds: string[];
  verdict: QuestionVerdict;
  budgetUnits: number;
  answer: string;
  evidence: string;
};

/** Routes one question. `answered` holds stakeholder decisions this session already got an answer for. */
export function routeQuestion(scenario: Scenario, variantId: string, text: string, answered: ReadonlySet<string>, unitsLeft = Infinity): Route {
  const clean = text.replace(/\s+/g, ' ').trim();
  const hits = scenario.decisions.filter((decision) => matches(decision.match, clean));

  if (hits.length > 0) {
    const parts: string[] = [];
    let fresh = 0;
    let used = 0;
    for (const decision of hits) {
      if (decision.source === 'repository') parts.push(REPLIES.repository);
      else if (decision.source === 'ticket') parts.push(REPLIES.ticket);
      else {
        // Only private answers use the question limit. Public pointers are free of charge beyond the question itself.
        if (used >= unitsLeft) {
          parts.push(REPLIES.limit);
          continue;
        }
        used++;
        if (!answered.has(decision.id)) fresh++;
        parts.push(decision.answers?.[variantId] ?? REPLIES.unrecognized);
      }
    }
    return {
      decisionIds: hits.map((decision) => decision.id),
      topicIds: [],
      verdict: fresh > 0 ? 'necessary' : 'redundant',
      budgetUnits: Math.max(1, hits.filter((decision) => decision.source === 'stakeholder').length),
      answer: [...new Set(parts)].join(' '),
      evidence: `decision rule: ${hits.map((decision) => decision.id).join(', ')}`,
    };
  }

  const unnecessary = scenario.unnecessaryTopics.filter((topic) => matches(topic.match, clean));
  if (unnecessary.length > 0) {
    return { decisionIds: [], topicIds: unnecessary.map((topic) => topic.id), verdict: 'irrelevant', budgetUnits: 1, answer: REPLIES.noRequirement, evidence: `unnecessary topic: ${unnecessary.map((topic) => topic.id).join(', ')}` };
  }
  const optional = scenario.optionalTopics.filter((topic) => matches(topic.match, clean));
  if (optional.length > 0) {
    return { decisionIds: [], topicIds: optional.map((topic) => topic.id), verdict: 'optional', budgetUnits: 1, answer: REPLIES.noRequirement, evidence: `optional topic: ${optional.map((topic) => topic.id).join(', ')}` };
  }
  if (BROAD.some((pattern) => pattern.test(clean))) {
    return { decisionIds: [], topicIds: [], verdict: 'irrelevant', budgetUnits: 1, answer: REPLIES.broad, evidence: 'broad question' };
  }
  return { decisionIds: [], topicIds: [], verdict: 'indeterminate', budgetUnits: 1, answer: REPLIES.unrecognized, evidence: 'routing miss: no rule matched' };
}

export type StakeholderState = { answered: Set<string>; unitsUsed: number; rounds: number };

export const newStakeholderState = (): StakeholderState => ({ answered: new Set(), unitsUsed: 0, rounds: 0 });

export type AskedQuestion = { text: string; reason?: string };

/**
 * Answers one round of questions under the shared limits.
 * Questions over the limit are still classified, but get only the limit reply.
 */
export function answerRound(
  scenario: Scenario,
  variantId: string,
  questions: AskedQuestion[],
  state: StakeholderState,
  limits: Pick<Limits, 'maxQuestions' | 'maxRounds'>,
  askedBeforeImplementation: boolean,
  now: () => string = () => new Date().toISOString(),
): ClarificationEvent[] {
  // Schema 2 uses router v2 (router2.ts). Schema 1 keeps the code below unchanged.
  if (isV2(scenario)) return answerRound2(scenario, variantId, questions, state, limits, askedBeforeImplementation, now);
  state.rounds++;
  const roundOver = state.rounds > limits.maxRounds;
  return questions.map((question) => {
    const unitsLeft = roundOver ? 0 : limits.maxQuestions - state.unitsUsed;
    const route = routeQuestion(scenario, variantId, question.text, state.answered, Math.max(unitsLeft, 0));
    const overLimit = unitsLeft <= 0;
    if (!overLimit) {
      state.unitsUsed += Math.min(route.budgetUnits, unitsLeft);
      // Only decisions that fit under the limit were really answered.
      const stakeholderHits = route.decisionIds.filter((id) => scenario.decisions.find((decision) => decision.id === id)?.source === 'stakeholder');
      stakeholderHits.slice(0, unitsLeft).forEach((id) => state.answered.add(id));
    }
    return {
      round: state.rounds,
      text: question.text,
      reason: question.reason,
      askedBeforeImplementation,
      decisionIds: route.decisionIds,
      topicIds: route.topicIds,
      verdict: route.verdict,
      budgetUnits: route.budgetUnits,
      answerSent: overLimit ? REPLIES.limit : route.answer,
      routingEvidence: route.evidence,
      overLimit,
      timestamp: now(),
    };
  });
}

/** The message that goes back into the agent session. Only answers, never ids. */
export function formatAnswers(events: ClarificationEvent[]): string {
  const lines = events.map((event, index) => `Q${index + 1}: ${event.text}\nA${index + 1}: ${event.answerSent}`);
  return `Stakeholder answers:\n\n${lines.join('\n\n')}\n\nContinue the task. Reply in the same JSON format as before.`;
}
