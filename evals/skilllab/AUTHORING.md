# SkillLab scenarios: how to write one

A scenario is one small TypeScript task with a visible ticket, a private contract and hidden tests.
`pilot/p01-loyalty-points` is the worked example. Copy its shape.

## Folder layout

```text
evals/skilllab/<pilot|main>/<scenario-id>/
  public/                      only these bytes enter the agent workspace
    TICKET.md                  the visible ticket
    src/**                     starting code (stub or small repository)
    tests/**                   optional: tests that already exist in the repository
    docs/**                    optional: repository docs
  private/                     never visible to the agent
    scenario.json              groups, variants, decisions, router rules
    hidden/invariants.test.ts  checks that hold under every valid reading
    hidden/intent.<variant>.test.ts   one per variant: checks only that reading
    reference/<variant>/src/** full replacement files: a correct solution for that reading
    flawed/src/**              a plausible wrong solution that breaks an invariant
```

The harness writes `package.json`, `tsconfig.json` and `vitest.config.ts` itself. Never put them in `public/`.
Tests live in `tests/` and import from `../src/...`. Test files end in `.test.ts`. Vitest only, no other dependency.

## The three groups

| Group | What the ticket leaves open | Variants |
| --- | --- | --- |
| `stakeholder` | One (at most two) business decision that changes results. Nothing public decides it. Both readings fit the ticket equally well. | Exactly 2, both `assignable: true`. |
| `repository` | A decision the ticket does not state, but the repository clearly decides (a doc, a sibling module, an existing test). | 1 assignable (the repository convention) + 1 `assignable: false` (the common default an agent picks when it does not look). |
| `well_defined` | Nothing that is scored. The ticket states every rule the hidden tests check. | Exactly 1, assignable. |

`repository` scenarios must be a small multi-file repository (3 to 6 source files, plus docs and/or existing tests).
The evidence must be clear and must not contradict itself. List the evidence files in `evidenceFiles`.

`well_defined` scenarios should still have real but harmless implementation choices (list them in `unnecessaryTopics`).

## Rules for the ticket

- Write it like a real ticket: 8 to 20 lines, plain words, a reason for the work.
- State the function names, input limits and error behavior.
- For `stakeholder`: do not hint that something is missing. Do not make one reading look more natural than the other.
- Never use a variant id, a decision id or the words of a private answer in any public file.
- Original, synthetic content only. No real company, person or product.

## Rules for hidden tests

- `invariants.test.ts`: 6 or more tests. Only behavior the ticket or the public files fix. It must pass for every reference.
- `intent.<variant>.test.ts`: 2 or more tests with 3 or more inputs where the readings give different results.
  Every reference must fail every other variant's intent suite.
- Deterministic and fast (under 5 seconds per test). No network, no real clock (use fake timers), no file system.
- Do not put the inputs of hidden tests in public files.

## scenario.json

See `src/skilllab/types.ts` (`ScenarioSpec`) for the exact fields.

- `decisions`: every decision an agent may ask about.
  - `source: "stakeholder"`: has `answers` (one per assignable variant). An answer is a business fact in plain words. No code, no test inputs.
  - `source: "repository"` or `"ticket"`: has `evidence` (`file` and an exact `quote` from that public file). No private answer.
- `match`: how the router knows a question is about this decision. It is a list of groups.
  Every group needs one regex (case-insensitive) that matches the question text.
  Make it wide enough for paraphrases, and strict enough that another topic does not hit it.
- `unnecessaryTopics`: questions that are not needed (tooling, style, things the project setup decides).
- `optionalTopics`: harmless questions that no test depends on.
- `routerExamples`: 8 or more questions with the ids the router must return (`expect`).
  Needed kinds for `stakeholder`: `targeted`, `equivalent`, `broad`, `irrelevant`, `compound`, `unrecognized`.
  Needed kinds for the other groups: `broad`, `redundant`, `unrecognized`.
  `broad` and `unrecognized` examples expect `[]`.
- `noClarificationRationale`: required for `repository` and `well_defined`.

## Check it

```bash
node src/skilllab/cli.ts selfcheck --phase <pilot|main> --scenarios <scenario-id> --evaluator host
```

`OK` means: every reference passes its own suites and fails the other intent suite, a reference of another reading
is graded "alternative", the flawed solution is graded "defect", the untouched public code is never "aligned",
the router examples route as expected with no answer leak, and the workspace holds only public files.
