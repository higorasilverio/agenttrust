/**
 * Hand-written text for the dashboard. The numbers on the page come from the run data.
 * This file holds only the plain-English story around them. Source: REPORT.md, sections 6 and 7.
 */

/** What the agent decided on its own when the ticket did not say. Keyed by challenge. */
export const READING_EXAMPLES: Record<string, { question: string; agent: string; spec: string }> = {
  'billing-calculator': {
    question: 'An order line has quantity 0. Is that valid?',
    agent: 'Every run said yes: the line costs 0 cents.',
    spec: 'Our spec says no: throw an error.',
  },
  'money-allocation': {
    question: 'Split $0 between nobody. What happens?',
    agent: 'Every run threw an error.',
    spec: 'Our spec says: return an empty list.',
  },
  'webhook-idempotency': {
    question: 'The first try fails while others wait. What do they do?',
    agent: 'Some runs let the waiting callers try again.',
    spec: 'Our spec says: they all get the same error.',
  },
  'exponential-backoff': {
    question: 'The delay factor is below 1. Is that valid?',
    agent: 'A few runs accepted it.',
    spec: 'Our spec says no: throw an error.',
  },
};

/** The one-cent example from REPORT.md section 6.2. */
export const ONE_CENT = {
  ticket: 'The accounting system rounds half up to the cent on each line.',
  setup: 'A line costs 25 cents with a 50% discount. Half is 12.5 cents.',
  readings: [
    { label: 'Round the discount (our spec)', discount: 13, pays: 12 },
    { label: 'Round the price after the discount', discount: 12, pays: 13 },
  ],
  note: 'Both follow the sentence. The ticket was opened because invoices were off by one cent.',
};

export type BugStory = {
  runId: string;
  title: string;
  what: string;
  why: string;
  code: string;
};

/** The 3 real bugs behind green tests, in plain words. REPORT.md section 7.1. */
export const BUGS: BugStory[] = [
  {
    runId: 'haiku__vague__webhook-idempotency__tdd__17',
    title: 'The customer can be charged twice',
    what: 'A payment event arrives 3 times at once. The first try fails. Then every waiting copy starts its own new try, at the same time. Two of them can succeed.',
    why: 'This is the exact problem the ticket asked to stop. The agent never tested "first try fails while others wait".',
    code: `const pending = inFlight.get(event.id);
if (pending) {
  try {
    await pending;
    return 'duplicate';
  } catch {
    return processOnce(event);   // every waiting caller starts its own attempt
  }
}`,
  },
  {
    runId: 'haiku__vague__webhook-idempotency__standard__20',
    title: 'One failure blocks the event forever',
    what: 'When the handler fails in one specific way (it throws right away), the failure is saved for good. Every retry gets the old error. The event is never processed.',
    why: 'The order of two lines is wrong. Tests that change the code on purpose (mutation testing) gave a perfect score and still missed it.',
    code: `const run = (async () => {
  try { await handler(event); }
  catch (error) { runs.delete(event.id); throw error; }
})();
runs.set(event.id, run);`,
  },
  {
    runId: 'sonnet__vague__billing-calculator__tdd__21',
    title: 'A valid large invoice is rejected',
    what: 'An invoice for 1,000 items at $999,999.99 fails with "amount too large".',
    why: 'The agent added its own safety limit, much lower than needed. Its tests used small amounts only.',
    code: `if (!Number.isSafeInteger(lineCents * PCT_DENOM * 2)) throw new RangeError('amount too large');`,
  },
];

export const TAKEAWAYS = [
  { title: 'Ask before it codes', text: 'Ask the agent to list what the ticket does not decide. Answer those questions first.' },
  { title: 'Keep a few tests of your own', text: 'A small set of acceptance tests with your reading. It is the only check that is not the agent’s reading.' },
  { title: 'Green is not "what I meant"', text: 'A green suite, or even a 100% mutation score, shows the agent’s reading. Not yours.' },
  { title: 'Skip the same-ticket reviewer', text: 'A second agent with the same ticket costs more and reads the same unclear text.' },
];
