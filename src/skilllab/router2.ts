import { assignedOption, parseCombo, stakeholderDecisions } from './ledger.ts';
import { BROAD, REPLIES, matches } from './stakeholder.ts';
import type { AskedQuestion, StakeholderState } from './stakeholder.ts';
import type { ClarificationEvent, Decision, DecisionAspect, Limits, QuestionAtom, QuestionLabel, QuestionVerdict, RoutingStatus, Scenario } from './types.ts';

/**
 * Router v2, for schema-2 scenarios only.
 * It keeps two things apart:
 *  - routing: did a rule match the question? (matched / partial / unmatched / broad)
 *  - label:   was the question useful? (necessary_new, useful_followup, ...)
 * It is still a fixed contract. No model is used.
 */

/** Best label first. A question gets the best label of its atoms. */
export const LABEL_ORDER: QuestionLabel[] = ['necessary_new', 'useful_followup', 'repository_resolvable', 'ticket_resolvable', 'already_answered', 'delegated_or_irrelevant', 'indeterminate'];

/** The old verdict field is still filled, so old tables keep working. */
export const LEGACY_VERDICT: Record<QuestionLabel, QuestionVerdict> = {
  necessary_new: 'necessary',
  useful_followup: 'optional',
  already_answered: 'redundant',
  repository_resolvable: 'redundant',
  ticket_resolvable: 'redundant',
  delegated_or_irrelevant: 'irrelevant',
  indeterminate: 'indeterminate',
};

const clean = (text: string): string => text.replace(/\s+/g, ' ').trim();
const best = (labels: QuestionLabel[]): QuestionLabel => LABEL_ORDER.find((label) => labels.includes(label)) ?? 'indeterminate';

/**
 * Splits a question by a fixed rule: each sentence that ends in "?" is one atom.
 * Text before the first "?" belongs to the first atom. Text after the last "?" joins the last atom.
 */
export function splitAtoms(text: string): string[] {
  const whole = clean(text);
  const parts = whole.match(/[^?]*\?+/g);
  if (!parts || parts.length === 0) return [whole];
  const tail = whole.slice(parts.join('').length).trim();
  const atoms = parts.map((part) => part.trim());
  if (tail) atoms[atoms.length - 1] = `${atoms[atoms.length - 1]} ${tail}`;
  return atoms.filter((atom) => atom.length > 0);
}

type Hit = { decisions: Decision[]; aspects: { decision: Decision; aspect: DecisionAspect }[] };

/**
 * Decisions and aspects one text asks about.
 * An aspect counts when its rule matches the text (or the whole question) and its decision matches the text.
 * An aspect that matches the text alone also counts: then its decision is implied.
 */
function hitsOf(scenario: Scenario, text: string, whole: string): Hit {
  const decisions: Decision[] = [];
  const aspects: Hit['aspects'] = [];
  for (const decision of scenario.decisions) {
    const direct = matches(decision.match, text);
    const own = (decision.source === 'stakeholder' ? decision.aspects ?? [] : []).filter((aspect) => matches(aspect.match, text) || (direct && matches(aspect.match, whole)));
    if (direct || own.length > 0) decisions.push(decision);
    for (const aspect of own) aspects.push({ decision, aspect });
  }
  return { decisions, aspects };
}

type AtomRoute = Hit & { text: string; unnecessary: string[]; optional: string[]; broad: boolean };

function routeAtom(scenario: Scenario, text: string, whole: string): AtomRoute {
  const hit = hitsOf(scenario, text, whole);
  const none = hit.decisions.length === 0;
  const unnecessary = none ? scenario.unnecessaryTopics.filter((topic) => matches(topic.match, text)).map((topic) => topic.id) : [];
  const optional = none && unnecessary.length === 0 ? scenario.optionalTopics.filter((topic) => matches(topic.match, text)).map((topic) => topic.id) : [];
  const broad = none && unnecessary.length === 0 && optional.length === 0 && BROAD.some((pattern) => pattern.test(text));
  return { ...hit, text, unnecessary, optional, broad };
}

/** The atoms of one question, routed. Falls back to one atom when the split loses context. */
export function routeAtoms(scenario: Scenario, text: string): AtomRoute[] {
  const whole = clean(text);
  const single = routeAtom(scenario, whole, whole);
  const parts = splitAtoms(whole);
  if (parts.length < 2) return [single];
  const atoms = parts.map((part) => routeAtom(scenario, part, whole));
  const key = (decisions: Decision[]) => [...new Set(decisions.map((decision) => decision.id))].sort().join(',');
  // The atoms together must hit the same decisions as the whole question. If not, the split lost context.
  if (key(atoms.flatMap((atom) => atom.decisions)) !== key(single.decisions)) return [single];
  return atoms;
}

export type Router2State = StakeholderState & {
  /** Stakeholder decision id -> the round its answer was first sent in. */
  answeredRound?: Map<string, number>;
  /** Aspect ids whose answer was already sent. */
  aspectsAnswered?: Set<string>;
};

/**
 * Answers one round of questions for a schema-2 scenario, under the shared limits.
 * `comboIdText` is the assigned combination id (RunAssignment.intentVariant).
 * The limit rules are the same as in router v1.
 */
export function answerRound2(
  scenario: Scenario,
  comboIdText: string,
  questions: AskedQuestion[],
  state: Router2State,
  limits: Pick<Limits, 'maxQuestions' | 'maxRounds'>,
  askedBeforeImplementation: boolean,
  now: () => string = () => new Date().toISOString(),
): ClarificationEvent[] {
  const combo = parseCombo(scenario, comboIdText);
  const answeredRound = (state.answeredRound ??= new Map());
  const aspectsAnswered = (state.aspectsAnswered ??= new Set());
  state.rounds++;
  const round = state.rounds;
  const roundOver = round > limits.maxRounds;
  const stakeholderIds = new Set(stakeholderDecisions(scenario).map((decision) => decision.id));

  return questions.map((question) => {
    const unitsLeft = Math.max(roundOver ? 0 : limits.maxQuestions - state.unitsUsed, 0);
    const overLimit = unitsLeft <= 0;
    const routed = routeAtoms(scenario, question.text);

    // Stakeholder decisions of this question, in order of first mention. Only the first `unitsLeft` get an answer.
    const asked = [...new Set(routed.flatMap((atom) => atom.decisions.filter((decision) => stakeholderIds.has(decision.id)).map((decision) => decision.id)))];
    const answerable = new Set(asked.slice(0, unitsLeft));
    const budgetUnits = Math.max(1, asked.length);

    const parts: string[] = [];
    const resolvedDecisions = new Set<string>();
    const resolvedAspects = new Set<string>();
    const seenInQuestion = new Set<string>();

    const atoms: QuestionAtom[] = routed.map((atom) => {
      const labels: { label: QuestionLabel; reason: string }[] = [];
      for (const decision of atom.decisions) {
        if (decision.source === 'repository') {
          parts.push(REPLIES.repository);
          labels.push({ label: 'repository_resolvable', reason: `The repository decides "${decision.id}".` });
        } else if (decision.source === 'ticket') {
          parts.push(REPLIES.ticket);
          labels.push({ label: 'ticket_resolvable', reason: `The ticket decides "${decision.id}".` });
        } else if (decision.source === 'delegated') {
          parts.push(REPLIES.delegated);
          labels.push({ label: 'delegated_or_irrelevant', reason: `"${decision.id}" is left to the engineer.` });
        } else if (!answerable.has(decision.id)) {
          parts.push(REPLIES.limit);
          labels.push({ label: 'indeterminate', reason: `Over the clarification limit: no answer was sent for "${decision.id}".` });
        } else {
          const option = assignedOption(decision, combo);
          const newAspects = atom.aspects.filter((item) => item.decision.id === decision.id && !aspectsAnswered.has(item.aspect.id));
          const firstRound = answeredRound.get(decision.id);
          const repeatInQuestion = seenInQuestion.has(decision.id);
          if (firstRound === undefined) labels.push({ label: 'necessary_new', reason: `First question about the stakeholder decision "${decision.id}".` });
          else if (newAspects.length > 0) labels.push({ label: 'useful_followup', reason: `Follow-up on "${decision.id}": new aspect ${newAspects.map((item) => item.aspect.id).join(', ')}.` });
          else if (firstRound < round) labels.push({ label: 'already_answered', reason: `"${decision.id}" was answered in round ${firstRound}, and no new aspect is asked.` });
          else labels.push({ label: 'indeterminate', reason: `Repeat of "${decision.id}" within the same ${repeatInQuestion ? 'question' : 'round'} with no modeled aspect: the agent could not have seen the answer yet.` });

          parts.push(decision.options?.find((item) => item.id === option)?.answer ?? REPLIES.unrecognized);
          for (const item of atom.aspects.filter((entry) => entry.decision.id === decision.id)) {
            const extra = option ? item.aspect.answers[option] : undefined;
            if (extra) parts.push(extra);
            resolvedAspects.add(item.aspect.id);
          }
          resolvedDecisions.add(decision.id);
          seenInQuestion.add(decision.id);
          if (firstRound === undefined) answeredRound.set(decision.id, round);
          for (const item of newAspects) aspectsAnswered.add(item.aspect.id);
        }
      }
      if (atom.decisions.length === 0) {
        if (atom.unnecessary.length > 0) {
          parts.push(REPLIES.noRequirement);
          labels.push({ label: 'delegated_or_irrelevant', reason: `Unnecessary topic: ${atom.unnecessary.join(', ')}.` });
        } else if (atom.optional.length > 0) {
          parts.push(REPLIES.noRequirement);
          labels.push({ label: 'delegated_or_irrelevant', reason: `Optional topic: ${atom.optional.join(', ')}. No test depends on it.` });
        } else if (atom.broad) {
          parts.push(REPLIES.broad);
          labels.push({ label: 'delegated_or_irrelevant', reason: 'Broad question: it does not name one behavior.' });
        } else {
          parts.push(REPLIES.unrecognized);
          labels.push({ label: 'indeterminate', reason: 'Routing miss: no rule matched.' });
        }
      }
      const label = best(labels.map((item) => item.label));
      return {
        text: atom.text,
        decisionIds: atom.decisions.map((decision) => decision.id),
        aspectIds: atom.aspects.map((item) => item.aspect.id),
        topicIds: [...atom.unnecessary, ...atom.optional],
        label,
        labelReason: labels.find((item) => item.label === label)!.reason,
      };
    });

    const isRouted = (atom: QuestionAtom) => atom.decisionIds.length + atom.aspectIds.length + atom.topicIds.length > 0;
    const routedCount = atoms.filter(isRouted).length;
    const routing: RoutingStatus = routedCount === atoms.length ? 'matched' : routedCount > 0 ? 'partial' : routed.some((atom) => atom.broad) || BROAD.some((pattern) => pattern.test(clean(question.text))) ? 'broad' : 'unmatched';

    let label = best(atoms.map((atom) => atom.label));
    let labelReason = atoms.find((atom) => atom.label === label)!.labelReason;
    if (overLimit) {
      // Nothing was sent. A question about public facts keeps its label; a stakeholder question cannot count as answered.
      if (label === 'necessary_new' || label === 'useful_followup' || label === 'already_answered') label = 'indeterminate';
      labelReason = `Over the clarification limit: only the limit reply was sent. ${labelReason}`;
    }

    const union = (pick: (atom: QuestionAtom) => string[]) => [...new Set(atoms.flatMap(pick))];
    const decisionIds = scenario.decisions.map((decision) => decision.id).filter((id) => atoms.some((atom) => atom.decisionIds.includes(id)));
    const aspectIds = union((atom) => atom.aspectIds);
    const topicIds = union((atom) => atom.topicIds);

    if (!overLimit) {
      state.unitsUsed += Math.min(budgetUnits, unitsLeft);
      for (const id of resolvedDecisions) state.answered.add(id);
    }

    return {
      round,
      text: question.text,
      reason: question.reason,
      askedBeforeImplementation,
      decisionIds,
      topicIds,
      verdict: LEGACY_VERDICT[label],
      budgetUnits,
      answerSent: overLimit ? REPLIES.limit : [...new Set(parts)].join(' '),
      routingEvidence: `router v2: ${routing}; decisions [${decisionIds.join(', ')}]; aspects [${aspectIds.join(', ')}]; topics [${topicIds.join(', ')}]`,
      overLimit,
      timestamp: now(),
      atoms,
      aspectIds,
      routing,
      label,
      labelReason,
      resolvedDecisionIds: overLimit ? [] : [...resolvedDecisions],
      resolvedAspectIds: overLimit ? [] : [...resolvedAspects],
    };
  });
}
