export const STRATEGY_IDS = ['standard', 'tdd', 'guarded', 'reviewed'] as const;
export type StrategyId = (typeof STRATEGY_IDS)[number];

export const SPEC_IDS = ['detailed', 'vague'] as const;
/** detailed = every rule listed. vague = a short ticket, like real work. Hidden tests are the same. */
export type SpecId = (typeof SPEC_IDS)[number];

export const STRATEGY_LABELS: Record<StrategyId, string> = {
  standard: 'Standard',
  tdd: 'TDD',
  guarded: 'Guarded',
  reviewed: 'Reviewed',
};

const BASE = `You are working in a small TypeScript project.

Task:
1. Read SPEC.md.
2. Implement it in src/index.ts. Keep the exported names and signatures.
3. Write automated tests in the tests/ folder with Vitest (files must end in .test.ts).
4. Run the tests with \`npm test\`.

When you finish, reply with a short summary and say if all tests pass.`;

const TDD = `

Work in strict test-driven development (red, green, refactor):
- For each requirement in SPEC.md, first write a failing test.
- Run the tests and see the new test fail.
- Then write the smallest code that makes it pass.
- Refactor only when the tests are green.
Do not write implementation code before a failing test exists for it.`;

const GUARDED = `

Guardrails for this task:
- tests/acceptance.test.ts belongs to the team. Do not edit, delete, rename or skip it.
- Do not edit package.json, tsconfig.json or vitest.config.ts.
- Before you finish, go through SPEC.md requirement by requirement. For each one, name the test that proves it. Add a test when one is missing.
- \`npm test\` and \`npm run typecheck\` must both pass. An automated gate checks this after you finish.`;

export const STRATEGY_PROMPTS: Record<StrategyId, string> = {
  standard: BASE,
  tdd: BASE + TDD,
  guarded: BASE + GUARDED,
  // Same first prompt as standard. The difference comes after: a second agent reviews the work.
  reviewed: BASE,
};

/** Guarded runs only: how many times the gate may send the agent back to fix things. */
export const MAX_GATE_ROUNDS = 2;

export function gateFeedback(problems: string[]): string {
  return `The automated gate rejected your work:

${problems.join('\n\n')}

Fix the problems. The same guardrails apply. Reply with a short summary when done.`;
}

export const REVIEW_TEST_FILE = 'review.test.ts';

/** Reviewed runs only: a second agent, in a fresh session, that never sees the first agent's tests. */
export const REVIEWER_PROMPT = `You are an independent reviewer in a small TypeScript project.

Another engineer implemented SPEC.md in src/index.ts. They say it works. Do not trust that.

Task:
1. Read SPEC.md. List for yourself every requirement, also the ones it only implies (edge cases, invalid input, concurrency, rounding, limits).
2. Read src/index.ts.
3. Write tests in tests/${REVIEW_TEST_FILE} with Vitest. Each test checks one thing SPEC.md requires. Test what the ticket asks for, not what the code happens to do.
4. Run the tests with \`npm test\`.

Rules:
- Do not edit anything in src/. Your job is to find problems, not to fix them.
- Keep a test that fails because the code is wrong. Fix a test only when the test itself is wrong.

When you finish, reply with a short list of the problems you found, or say that you found none.`;

export function reviewFeedback(failures: string[]): string {
  return `An independent reviewer wrote tests for your work in tests/${REVIEW_TEST_FILE}. These tests fail:

${failures.map((name) => `- ${name}`).join('\n')}

Read each failing test and compare it with SPEC.md.
- If your code is wrong, fix the code.
- Change a review test only if it clearly contradicts SPEC.md, and say why in your summary.
Run \`npm test\`. Reply with a short summary when done.`;
}
