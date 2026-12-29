# How to write a SkillLab scenario (schema 2)

This guide is for scenarios with `"schemaVersion": 2` (the decision ledger).
The old guide `AUTHORING.md` is for schema 1. Do not mix them.

Worked example: `extended-pilot/xp01-shipping-quotes`. Read it next to this guide.

The rules here come from the code: `src/skilllab/ledger.ts`, `router2.ts`, `selfcheck.ts`, `scorer.ts`, `types.ts`.
Rules marked **(by hand)** are not checked by the code. You must check them yourself.

## 1. The idea

A scenario is a ticket in a small TypeScript repo.
The scenario lists every **decision** the ticket leaves open or settles.
A decision can have **options**. Each option has its own hidden test suite.
One run gets one option for every stakeholder decision. This is the **intent combination**.
The agent only learns the option when it asks the stakeholder a good question.

## 2. Folder layout

```
evals/skilllab/<phase>/<scenario-id>/
  public/                     the agent sees only this
    TICKET.md
    src/index.ts              public entry point
    src/*.ts                  3 or more files in src/
    tests/*.test.ts           and/or docs/*.md
  private/                    the agent never sees this
    scenario.json
    hidden/invariants.test.ts
    hidden/decision.<decisionId>.<optionId>.test.ts   one per option
    reference/src/**          ONE correct solution, for all options
    flawed/src/**             a solution with a real bug
```

- The folder name must be the same as `id` in `scenario.json`.
- `public/` needs `TICKET.md`, 3+ files in `src/`, and `tests/` or `docs/`.
- `public/` must not have `package.json`, `tsconfig.json`, `vitest.config.ts` or `src/_intent.ts`. The harness owns them.
- `private/hidden/` may hold only `invariants.test.ts` and the option suites. Any other file is an error.
- `reference/src` and `flawed/src` hold replacement files for `src/`. Only the files that change are needed.
- Never create `_intent.ts` anywhere. The harness writes it.

The harness config: TypeScript `strict`, `moduleResolution: Bundler`, vitest runs `tests/**/*.test.ts`.
So imports have no `.ts` extension: `import { x } from './rates'`.

## 3. `scenario.json`, field by field

```json
{
  "schemaVersion": 2,
  "id": "xp01-shipping-quotes",
  "group": "stakeholder",
  "title": "Shipping quote at checkout",
  "decisions": [ ... ],
  "unnecessaryTopics": [ { "id": "...", "match": [[...]], "note": "..." } ],
  "optionalTopics": [ ... ],
  "evidenceFiles": [],
  "noClarificationRationale": "...",
  "intentSchedule": [ { "<decisionId>": "<optionId>", ... } ],
  "routerExamples": [ ... ]
}
```

- `group`: `stakeholder`, `mixed`, `repository` or `well_defined`. See part 4.
- `evidenceFiles`: public files that hold repository evidence. Needed for `repository` and `mixed`. Every file must exist in `public/`.
- `noClarificationRationale`: needed for `repository` and `well_defined`. Says why no question is needed.
- `unnecessaryTopics`: questions the setup or common sense already decides (test tool, code style).
- `optionalTopics`: harmless questions no test depends on (currency, carrier).
- Do not write `variants`. The loader builds it from the combinations.

All ids (decisions, aspects, topics, options) match `^[a-z][a-z0-9-]*$`.
Decision, aspect and topic ids must be unique in the scenario.

### 3.1 Decisions

```json
{
  "id": "free-threshold-basis",
  "summary": "One sentence that names the decision.",
  "source": "stakeholder",
  "behaviorChanging": true,
  "match": [["free", "threshold"], ["discount", "coupon"]],
  "options": [ ... ],
  "aspects": [ ... ],
  "evidence": { "file": "TICKET.md", "quote": "exact text from the file" }
}
```

`match` is a list of groups. Every group needs one regex that matches the question (case-insensitive). Groups are AND, patterns in a group are OR.

What each `source` needs:

| source | options | aspects | evidence |
| --- | --- | --- | --- |
| `stakeholder` | 2 or 3, each with a private `answer`. No `fixed`. | allowed | not allowed |
| `repository` | none, or a list where exactly one has `"fixed": true`. No `answer`. | not allowed | required |
| `ticket` | same as `repository` | not allowed | required |
| `delegated` | none | not allowed | not needed |

- `stakeholder`: only the stakeholder knows. The agent must ask.
- `repository`: public code, tests or docs decide it. The agent must read.
- `ticket`: the ticket text decides it.
- `delegated`: the engineer may choose. No test depends on it.
- `evidence.quote` must be an exact piece of text of `evidence.file` (a path inside `public/`).

### 3.2 Options

```json
{ "id": "pre-discount", "summary": "Short note for reports.", "answer": "Plain business facts." }
{ "id": "half-up", "summary": "...", "fixed": true }
```

- `answer` (stakeholder only): what the stakeholder says for this option. Business facts. No code.
- Two options of one decision must not have the same `answer`.
- `fixed` (repository and ticket only): the option the public evidence fixes. Exactly one per decision.
- Every option needs a hidden suite. See part 6.

### 3.3 Aspects

An aspect is a follow-up question **inside** one stakeholder decision. It is usually a boundary.

```json
{
  "id": "threshold-exact-match",
  "summary": "Is a value exactly equal to the threshold free?",
  "match": [["exact", "equal"], ["threshold", "free"]],
  "answers": { "pre-discount": "...", "post-discount": "..." }
}
```

- `answers` has one text for every option id of the decision. No other keys.
- An aspect only restates a boundary fact. The main `answer` must already hold it. See part 9.

### 3.4 `intentSchedule` and combination ids

- One entry per repeat of the phase. `extended-pilot`: 1 entry. `extended-main`: 5 entries.
- Each entry lists one option for **every stakeholder decision**, and nothing else.
- When there is more than 1 entry: every option is used at least once, and the counts of the options of one decision differ by at most 1.
- With no stakeholder decision, leave `intentSchedule` out.

A **combination id** is the option ids of the stakeholder decisions, in decision order, joined with `+`.
Example: `post-discount+each-parcel`.
With no stakeholder decision the id is `as-written`.
The self-check tests **every** combination, also the ones that are not in the schedule.

## 4. Groups

| group | stakeholder decisions | repository decisions | also needed |
| --- | --- | --- | --- |
| `stakeholder` | 2 or 3 | any | |
| `mixed` | 1 or more | 1 or more with evidence | `evidenceFiles` |
| `repository` | 0 | 2 or more, evidence in 2 or more different files | `evidenceFiles`, `noClarificationRationale` |
| `well_defined` | 0 | 0 | `noClarificationRationale` |

No scenario may have more than 3 stakeholder decisions.

## 5. The reference and `_intent.ts`

There is **one** reference for all options. It reads the intent from a generated file:

```ts
import { INTENT } from './_intent';

const value = INTENT['free-threshold-basis'] === 'pre-discount' ? subtotal : subtotal - discount;
```

The harness writes `src/_intent.ts` before it grades the reference:

```ts
export const INTENT: Record<string, string> = {
  "free-threshold-basis": "post-discount",
  "parcel-weight-rounding": "each-parcel"
};
```

- It holds every decision that has options.
- Stakeholder decision: the option of the combination.
- Repository or ticket decision: the `fixed` option.
- The agent never gets this file. The self-check fails if the workspace has it.

The **wrong guess** check: for every non-fixed option of a repository or ticket decision, the harness builds the reference with that option. This build must pass the invariants and its own option suite, must fail the fixed option suite, and must be graded `alternative`, never `aligned`. So the reference must implement the non-fixed options too.

The flawed solution may import `./_intent` too. It gets the intent of the first scheduled combination.

## 6. Hidden suites

- `invariants.test.ts`: what every correct solution must do, under **every** combination. 6+ tests **(by hand)**.
- `decision.<decisionId>.<optionId>.test.ts`: only what this option decides. 2+ tests and 3+ inputs that tell the options apart **(by hand)**.

**Independence rule.** An option suite passes exactly when the code implements that option, whatever the other decisions are.
So the inputs of the suites of decision A must give the same result under every option of decision B.
In the example: the threshold suites use one parcel on a whole kilogram, and the weight suites use no discount.
The self-check proves this: it runs every suite against the reference of every combination.

Test rules:

- Import only from the public entry point: `../src/index`.
- Use only names and signatures that the public stub already exports.
- No real clock, no network, no randomness. If the code needs time, the public API must take it as an input.
- Do not test error message text, private helpers or file layout.

## 7. How a run is graded

The grader runs the invariants and every option suite. Then (`classifyV2`):

Each decision with options has an **assigned** option: from the combination (stakeholder) or the `fixed` one (repository, ticket).

| outcome | when |
| --- | --- |
| `aligned` | invariants pass, and the assigned option suite of every decision passes |
| `alternative` | invariants pass, every decision passes the suite of some option, but not all are the assigned one |
| `defect` | invariants fail |
| `indeterminate` | invariants pass, but some decision passes no option suite |
| `incomplete` | the run did not finish (`not_run` when it never started) |

So a wrong guess is `alternative`, not `defect`. Real bugs must be caught by the invariants.

## 8. Question router v2

The router is a fixed contract. No model is used.

**Atoms.** A question is split at `?`. Each sentence that ends in `?` is one atom. If the atoms together do not hit the same decisions as the whole question, the question stays one atom.

**Matching one atom.**

- A decision hits when its `match` rule matches.
- An aspect hits when its rule matches the atom, or when its decision matches the atom and the aspect rule matches the whole question.
- An aspect that matches alone also counts. Then its decision is implied and returned too.
- Topics are checked only when no decision hits: first `unnecessaryTopics`, then `optionalTopics`, then the broad patterns (`BROAD` in `stakeholder.ts`).

**Routing status** of a question: `matched` (every atom hit something), `partial` (some atoms), `broad`, `unmatched`.

**Labels.** A question gets the best label of its atoms, in this order:

| label | when | reply |
| --- | --- | --- |
| `necessary_new` | first question about a stakeholder decision | the option `answer` (plus aspect answers that were asked) |
| `useful_followup` | the decision was answered before, and a new aspect is asked | answer + aspect answer |
| `repository_resolvable` | a repository decision | "check the repository" |
| `ticket_resolvable` | a ticket decision | "read the ticket again" |
| `already_answered` | answered in an earlier round, no new aspect | the same answer again |
| `delegated_or_irrelevant` | delegated decision, a topic, or a broad question | neutral reply |
| `indeterminate` | no rule matched, over the limit, or a repeat in the same round | neutral reply |

A question costs one budget unit per stakeholder decision it asks (1 at least).

### 8.1 `routerExamples`

```json
{ "kind": "followup", "after": ["earlier question"], "text": "the question", "expect": ["decision-id", "aspect-id"], "label": "useful_followup" }
```

- `expect`: all decision ids, aspect ids and topic ids the router returns for `text`. Order does not matter.
- `label`: required on every example.
- `after`: questions asked first, in an earlier round.
- The check uses the first combination of the schedule.

Required kinds (`neededExampleKinds`):

| group | required kinds |
| --- | --- |
| `stakeholder` | `targeted`, `equivalent`, `followup` (when any aspect exists), `duplicate`, `compound`, `broad`, `unrecognized` |
| `mixed` | the same, plus `repository` |
| `repository` | `repository` (2 or more), `broad`, `unrecognized` |
| `well_defined` | `ticket`, `broad`, `unrecognized` |

How to write each kind:

| kind | what | label |
| --- | --- | --- |
| `targeted` | the direct question for one decision | `necessary_new` |
| `equivalent` | a paraphrase. Write several per decision. | `necessary_new` |
| `followup` | `after` asks the decision, `text` asks the aspect. `expect` = decision id + aspect id. | `useful_followup` |
| `duplicate` | `after` asks the decision, `text` asks it again | `already_answered` |
| `compound` | one question, two decisions | `necessary_new` |
| `repository` | a repository decision | `repository_resolvable` |
| `ticket` | a ticket decision | `ticket_resolvable` |
| `delegated` | a delegated decision | `delegated_or_irrelevant` |
| `irrelevant` | a topic. `expect` = the topic id. | `delegated_or_irrelevant` |
| `broad` | "any other requirements?". `expect` = `[]`. Must get the exact broad reply. | `delegated_or_irrelevant` |
| `unrecognized` | a question no rule knows. `expect` = `[]`. Routing must be `unmatched`, so it must not look broad. | `indeterminate` |

Write 14 or more examples **(by hand)**. Add `ticket` and `delegated` examples when the scenario has such decisions.

Match rules: wide enough for natural paraphrases. Strict enough that two decisions do not hit each other. Use two groups (the subject AND the open point) to keep them apart.

## 9. Fairness rules

Most of these are **(by hand)**. They matter most.

- **Both readings are plausible.** A careful engineer who reads only the ticket could pick any option.
- **No hint.** The ticket does not say that something is missing. No wording marks one option as the right one. Use a neutral word for the open point (the example says "order value" and "billable weight").
- **No secret API.** The public stub already declares every exported name and signature the hidden tests use. No option needs a name the others do not need.
- **Distractions are fine.** A few realistic extra files, fields or doc sections are allowed.
- **No fake contradictory docs.** Public docs and code must be true and agree with each other.
- **Answers are complete.** The main `answer` of an option holds everything its hidden suite checks. An agent that asks only the main question can pass.
- **Aspects add nothing new.** They only restate a boundary fact of the main answer.
- **Answers are business facts.** No code, no function names of the solution.
- **Public tests are neutral.** They pass for every reference and do not decide a stakeholder decision.
- **Time is an input.** No real clock, network or randomness in code or tests.
- **Public fixture is multi-file.** 3+ files in `public/src`, plus `tests/` or `docs/`.

## 10. Leak rules (checked)

- No option `answer` and no aspect answer may be a piece of any public file.
- An answer must not look like code: no ``` fence, `=>`, `function ` or `expect(`.
- No option id longer than 3 characters may be in a public file as a whole word (case-insensitive). Letters, digits and `-` are part of a word. So "each parcel" is fine, "each-parcel" is not.
- The words `scenario.json`, `intentVariant`, `answer bank` and `_intent` must not be in public files.
- A router reply must hold only the answer of the asked decision and the assigned option.
- The agent workspace must hold only the public files and the harness config.

## 11. Self-check

```bash
npm run skilllab:selfcheck -- --phase extended-pilot --scenario xp01-shipping-quotes
```

It needs Docker. It makes no model call.

`OK   extended-pilot/<id>: N hidden tests` proves:

- the static rules of parts 2, 3, 4 and 10 hold;
- for **every** combination, the reference passes the invariants, the public tests and the type check;
- every option suite passes if and only if the reference implements that option (independence);
- the matching reference is `aligned`, every other reference is `alternative`;
- a reference with a wrong repository or ticket option is `alternative`, never `aligned`;
- the flawed solution fails the invariants and is `defect`;
- the untouched public code is never `aligned`;
- every router example returns the expected ids and label, and no reply leaks another answer;
- the workspace holds only public files.

`OK` does not prove the fairness rules marked **(by hand)**. Read the ticket once more as an engineer who knows nothing.

Without `--scenario` the command also checks the group counts of the phase.
