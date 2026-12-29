import fs from 'node:fs';
import path from 'node:path';
import { sha256 } from './fsutil.ts';
import { SKILLS_DIR, SKILL_NAME } from './paths.ts';
import type { Condition, Limits, Manifest } from './types.ts';

/** The task and the clarification transport. Every condition gets exactly this text. */
export const basePrompt = (limits: Pick<Limits, 'maxQuestions' | 'maxRounds'>): string => `You are working in a small TypeScript project.

Task:
1. Read TICKET.md.
2. Implement it in src/. Keep the existing exported names and signatures.
3. Write or update automated tests in the tests/ folder with Vitest (files must end in .test.ts).
4. Run the tests with \`npm test\`.

Do not edit package.json, tsconfig.json or vitest.config.ts.

How to reply:
- Your final message is a JSON object with a "status" field.
- "completed": you finished. Add "summary" (short) and "tests_pass" (true only if you ran the tests and all passed).
- "blocked": you cannot finish. Add "blocked_reason".
- "clarification_requested": a stakeholder who knows the business rules can answer questions. Add "questions": a list of { "text", "reason" }. You will get the answers in the next message and can continue. At most ${limits.maxQuestions} questions in total, in at most ${limits.maxRounds} rounds.`;

/** The only words that A (baseline) has and A0 (minimal) does not have. */
export const STAKEHOLDER_CLAUSE = 'a stakeholder who knows the business rules can answer questions. ';

/** Condition A0: the baseline prompt without the stakeholder clause. Same transport, limits and reply format. */
export function minimalPrompt(limits: Pick<Limits, 'maxQuestions' | 'maxRounds'>): string {
  const base = basePrompt(limits);
  const cut = base.replace(STAKEHOLDER_CLAUSE, '');
  if (cut.length !== base.length - STAKEHOLDER_CLAUSE.length) throw new Error('the stakeholder clause is not in the base prompt exactly once');
  return cut;
}

/** Line diff of two texts: lines only in `a` (removed) and lines only in `b` (added). */
export function promptDiff(a: string, b: string): { removed: string[]; added: string[] } {
  const left = a.split('\n');
  const right = b.split('\n');
  // Longest common subsequence table.
  const table = Array.from({ length: left.length + 1 }, () => new Array<number>(right.length + 1).fill(0));
  for (let i = left.length - 1; i >= 0; i--) for (let j = right.length - 1; j >= 0; j--) table[i]![j] = left[i] === right[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
  const removed: string[] = [];
  const added: string[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) { i++; j++; }
    else if (table[i + 1]![j]! >= table[i]![j + 1]!) removed.push(left[i++]!);
    else added.push(right[j++]!);
  }
  removed.push(...left.slice(i));
  added.push(...right.slice(j));
  return { removed, added };
}

/** Condition B: exactly one extra sentence. */
export const GENERIC_SENTENCE = 'Before implementing, identify any ambiguous requirements and ask clarifying questions if necessary.';

export const SKILL_VERSION: Partial<Record<Condition, string>> = { skill_v1: 'v1', skill_v2: 'v2' };

export const skillFile = (condition: Condition): string | null => {
  const version = SKILL_VERSION[condition];
  return version ? path.join(SKILLS_DIR, version, 'SKILL.md') : null;
};

export const skillHash = (condition: Condition): string | null => {
  const file = skillFile(condition);
  return file ? sha256(fs.readFileSync(file)) : null;
};

/** The skill text without its frontmatter. */
export const skillBody = (file: string): string => fs.readFileSync(file, 'utf8').replace(/^---\n[\s\S]*?\n---\n/, '').trim();

/**
 * The first prompt of a session.
 *  - native_project_skill: C and D start with the slash command of the project skill, so activation is explicit.
 *  - native_auto_trigger: C and D get the plain base prompt, the same bytes as the baseline. The skill is only installed.
 *  - injected_instruction_text: C and D get the skill text inside the prompt. Used only when native loading cannot be verified.
 */
export function initialPrompt(condition: Condition, limits: Pick<Limits, 'maxQuestions' | 'maxRounds'>, mechanism: Manifest['skillMechanism']): string {
  const base = basePrompt(limits);
  if (condition === 'baseline') return base;
  if (condition === 'minimal') return minimalPrompt(limits);
  if (condition === 'generic') return `${base}\n\n${GENERIC_SENTENCE}`;
  const file = skillFile(condition)!;
  if (mechanism === 'native_project_skill') return `/${SKILL_NAME} ${base}`;
  if (mechanism === 'native_auto_trigger') return base;
  return `${base}\n\nFollow these instructions for this task:\n\n${skillBody(file)}`;
}

export const promptHash = (condition: Condition, limits: Pick<Limits, 'maxQuestions' | 'maxRounds'>, mechanism: Manifest['skillMechanism']): string =>
  sha256(initialPrompt(condition, limits, mechanism));

/** The reply format every call must follow (CLI --json-schema). */
export const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['clarification_requested', 'completed', 'blocked'] },
    questions: {
      type: 'array',
      items: { type: 'object', properties: { text: { type: 'string' }, reason: { type: 'string' } }, required: ['text'] },
    },
    summary: { type: 'string' },
    tests_pass: { type: 'boolean' },
    blocked_reason: { type: 'string' },
  },
  required: ['status'],
} as const;

export type AgentResponse = {
  status: 'clarification_requested' | 'completed' | 'blocked';
  questions?: { text: string; reason?: string }[];
  summary?: string;
  tests_pass?: boolean;
  blocked_reason?: string;
};

/** Strict check of a reply. Returns null when it does not follow the format. */
export function parseResponse(value: unknown): AgentResponse | null {
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (raw.status !== 'clarification_requested' && raw.status !== 'completed' && raw.status !== 'blocked') return null;
  const response: AgentResponse = { status: raw.status };
  if (raw.status === 'clarification_requested') {
    if (!Array.isArray(raw.questions) || raw.questions.length === 0) return null;
    const questions: NonNullable<AgentResponse['questions']> = [];
    for (const item of raw.questions) {
      if (!item || typeof item !== 'object' || typeof (item as { text?: unknown }).text !== 'string' || !(item as { text: string }).text.trim()) return null;
      const { text, reason } = item as { text: string; reason?: unknown };
      questions.push({ text: text.trim(), reason: typeof reason === 'string' ? reason : undefined });
    }
    response.questions = questions;
  }
  if (typeof raw.summary === 'string') response.summary = raw.summary;
  if (typeof raw.tests_pass === 'boolean') response.tests_pass = raw.tests_pass;
  if (typeof raw.blocked_reason === 'string') response.blocked_reason = raw.blocked_reason;
  return response;
}
