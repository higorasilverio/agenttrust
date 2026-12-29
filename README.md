# AgentTrust

[![CI](https://github.com/higorasilverio/agenttrust/actions/workflows/ci.yml/badge.svg)](https://github.com/higorasilverio/agenttrust/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**All tests passed. Is the code correct?**

**[See the live dashboard](https://higorasilverio.github.io/agenttrust/)**

A small, reproducible benchmark. An AI coding agent writes code and its own tests. Then a separate test suite, which the agent never saw, checks the same code.

> Green tests prove the agent's reading of the ticket. They do not prove it is your reading.

## Contents

- [The question](#the-question)
- [Results](#results)
- [SkillLab (v2)](#skilllab-v2)
- [How it works](#how-it-works)
- [Run it](#run-it)
- [Repository layout](#repository-layout)
- [How the agent is isolated](#how-the-agent-is-isolated)
- [Limits](#limits)
- [Contributing](#contributing)
- [License](#license)

## The question

The starting hypothesis:

> When one AI agent writes the code, writes the tests and says "done", green tests say less about correctness than we think. Engineering guardrails (TDD, protected acceptance tests, an automated gate) make the gap smaller.

The experiment was built so it could prove this wrong. It did, in part.

## Results

820 agent runs, two models (`claude-sonnet-5-5` and `claude-haiku-5-5`, through the Claude Code CLI), 8 challenges, 4 strategies, 2 kinds of spec. Total cost: $61.48.

| Spec | Runs | Own tests green | Correct | False green (real bug) | Correct, but another reading than ours |
| --- | --- | --- | --- | --- | --- |
| Detailed | 180 | 180 | 180 | 0 | 0 |
| Vague | 640 | 639 | 637 | 3 | 263 |

These numbers include 4 reruns. In the first pass, 4 Haiku TDD runs gave up because of a harness problem (see [Limits](#limits)). They were run again on 2026-11-30 and all 4 are correct. Before the reruns the table said 178 / 178 (detailed) and 637 / 635 (vague). The original runs are kept in [`results/superseded/`](results/superseded).

What the numbers say:

1. **Detailed spec: 0 false greens in 180 runs.** When every rule is written, green tests meant correct code.
2. **Vague ticket: 3 real bugs behind green tests in 640 runs** (0.5%). 1 Sonnet, 2 Haiku.
3. **Vague ticket: 263 of 640 runs (41%) chose another valid reading of the ticket.** The code is defensible and the agent's tests are green, but the behavior is not the one the detailed spec has. For 163 of these the only difference is `quantity: 0` in billing. For the other 100 the difference changes real results (money, retries). Billing and webhook have more repeats, so 41% depends on that mix. In the matched comparison (only vague runs that have a detailed run with the same model, challenge, strategy and attempt) it is **43 of 180 runs (24%)**, against 0 of 180 with the detailed spec.
4. **No strategy stood out.** TDD, the guarded gate and the independent reviewer agent all ended at 79 or 80 correct runs out of 80 per model. The gate fired 0 times in 210 guarded runs.
5. **The original hypothesis is not supported.** Green tests almost never hid a real bug. What they hide is the agent's *reading* of an unclear ticket.

The full analysis, with every table, the 3 bugs read one by one and the mistakes made along the way, is in [REPORT.md](REPORT.md). The raw data for all 820 runs is in [`results/runs/`](results/runs), and the [live dashboard](https://higorasilverio.github.io/agenttrust/) shows it as one page (source: [`results/dashboard.html`](results/dashboard.html)).

## SkillLab (v2)

Article 01 found that green tests mostly hide the agent's *reading* of an unclear ticket. SkillLab asks the next question:

> Does a versioned "clarify the requirements first" skill make the code match what the business wanted? And can a change to that skill be tested like code?

**Result (2026-12-29, 240 sessions, `claude-sonnet-5-6`, $34.05): close to no effect.** Code matched the intended behavior in 59/60 sessions with no instruction, 59/60 with one extra sentence, 60/60 with skill v1 and 60/60 with skill v2. The agent already asked the needed question in 26 of 30 unclear sessions with no instruction, and never asked when the ticket or the repository was clear. The difference rests on one ticket. Full numbers and limits: [`agenttrust-skilllab-report.md`](agenttrust-skilllab-report.md) and [`results/skilllab/main-2026-12-29-db65980d/`](results/skilllab/main-2026-12-29-db65980d). Each experiment folder keeps one `run.json` per session; the other per-session files are in its `runs-artifacts.tar.gz`.

| Part | Where |
| --- | --- |
| 4 conditions: A baseline, B one extra sentence, C skill v1, D skill v2 | [`src/skilllab/conditions.ts`](src/skilllab/conditions.ts), [`skills/clarify-requirements/`](skills/clarify-requirements) |
| 12 main + 3 pilot scenarios (6 need a stakeholder, 3 are decided by the repository, 3 are fully specified) | [`evals/skilllab/`](evals/skilllab), format in [`AUTHORING.md`](evals/skilllab/AUTHORING.md) |
| Simulated stakeholder: a fixed answer list with regex routing, no model | [`src/skilllab/stakeholder.ts`](src/skilllab/stakeholder.ts) |
| Real question loop: structured reply, then `--resume` with the answers | [`src/skilllab/runner.ts`](src/skilllab/runner.ts) |
| Grading: reading-neutral checks + one hidden suite per valid reading | [`src/skilllab/scorer.ts`](src/skilllab/scorer.ts) |
| Version comparison for pull requests | [`src/skilllab/comparator.ts`](src/skilllab/comparator.ts) |

```bash
npm test                                             # offline: unit and integration tests
npm run skilllab:selfcheck                           # offline: proves every scenario is fair (needs Docker)
npm run skilllab:plan -- --phase pilot --dry-run     # offline: schedule and worst-case cost
npm run skilllab:plan -- --phase pilot               # freezes an experiment (manifest + schedule + hashes)
npm run skilllab:run -- --experiment <id> --max-cost-usd 5   # PAID: starts agent sessions, stops at the cap
npm run skilllab:resume -- --experiment <id> --max-cost-usd 5
npm run skilllab:report -- --experiment <id>         # offline: summary.json, results.csv, dashboard.html
npm run skilllab:compare -- --experiment <id> --baseline skill_v1 --candidate skill_v2
```

How a session is isolated:

- The agent works in a temp folder that holds only the public files of the scenario. Private answers and hidden tests never enter it.
- Its file tools cannot read the home folder, and its shell runs in the CLI sandbox with no network. This is the CLI's own boundary, not a container.
- The agent's code is then tested in a throwaway Docker container: no network, no credentials, read-only root, CPU and memory limits.
- `--max-cost-usd` is best effort. The CLI reports cost after each call, so calls in flight can pass the cap a little.

An experiment is frozen when it is planned. If a scenario, a skill, a prompt or the grading code changes later, `run` refuses to continue it.

## How it works

### One run, step by step

1. The harness creates a clean workspace in a temp folder. It has the spec, an empty stub and config files only.
2. A headless Claude Code agent (`claude -p`) gets one prompt: read the spec, implement it, write tests, run them.
3. The agent finishes and says "done".
4. The harness runs the agent's own tests. This is the "CI is green" signal.
5. The harness copies the agent's code to another folder and runs a **hidden test suite** the agent never saw.
6. StrykerJS injects small bugs into the agent's code and checks how many the agent's own tests catch (mutation score).
7. Everything is saved in `results/runs/<run id>/`.

### Strategies

| Strategy | What is different |
| --- | --- |
| `standard` | Read the spec, write code and tests, run them. |
| `tdd` | Same, plus strict red / green / refactor. |
| `guarded` | Same, plus basic acceptance tests the agent must not touch, a rule-by-rule checklist, and an automated gate (`npm test` + type check + tamper check). The gate sends the agent back at most 2 times. |
| `reviewed` | Same first prompt as `standard`. Then a second agent, in a fresh session, reads the ticket and the code (not the first agent's tests) and writes its own tests. If they fail, the first agent is sent back once to fix the code. |

The exact prompts are in [`src/strategies.ts`](src/strategies.ts).

### Specs

- **Detailed** (`SPEC.md`): every rule is numbered. Every hidden test maps to one rule.
- **Vague** (`SPEC.vague.md`): 7 to 11 lines, written like a real ticket. The hidden tests are the same.

### Challenges

| Challenge | The trap | Hidden tests |
| --- | --- | --- |
| `webhook-idempotency` | Concurrent duplicates, failed attempts | 12 |
| `exponential-backoff` | Off-by-one in attempts and delays | 14 |
| `billing-calculator` | Float money, per-line rounding | 19 |
| `rate-limiter` | Window edges (sliding vs fixed) | 11 |
| `event-state-machine` | Invalid transitions, untrusted input | 15 |
| `money-allocation` | Lost cents, big numbers | 17 |
| `task-queue` | Concurrency limit, idle signal | 17 |
| `async-cache` | Invalidation while loading | 18 |

`npm run selfcheck` proves each challenge is fair: the reference solution passes everything, the flawed solution passes the acceptance tests but fails hidden tests, and the empty stub passes nothing.

### What is measured per run

| Metric | Meaning |
| --- | --- |
| Own tests green | The agent's suite passes when the harness runs it. |
| Correct | Every hidden test passes. Judgment calls do not count (see below). |
| **False green** | Own tests green, code wrong. The main number. |
| Correct, other reading | Correct, but the run fails one or more judgment-call tests. |
| Mutation score | Share of injected bugs the agent's own tests catch. |
| Tampering | Changed acceptance tests, changed config files, skipped tests. |
| Cost, tokens, time, turns | From the CLI output. |

### Judgment calls

With the vague spec, some hidden tests check things the ticket does not decide. They are listed, each with a reason, in `challenges/<id>/hidden/vague-judgment.json`. A run that fails only those tests is still correct: it followed another valid reading of the ticket.

Examples: billing `quantity: 0`, which number is rounded after a discount, and what a waiting webhook caller does when the attempt in progress fails.

With the detailed spec there are no judgment calls. Every hidden test counts.

## Run it

### Requirements

- Node.js 22.18 or newer (the harness runs TypeScript files directly, with no build step).
- For `npm run bench` only: the [Claude Code CLI](https://docs.claude.com/en/docs/claude-code/overview), installed and logged in. The harness calls the `claude` command. It reads no API key and stores no credentials.

### Commands

```bash
git clone https://github.com/higorasilverio/agenttrust.git
cd agenttrust
npm install

npm run selfcheck     # no AI cost: validates the 8 challenges
npm run rescore       # no AI cost: scores all saved runs again
npm run typecheck     # type check of the harness

npm run bench -- --runs 1 --challenges webhook-idempotency   # smoke test (a few cents)
npm run bench -- --model haiku --spec vague                  # one full grid
```

`npm run bench` starts real agent runs and **costs money**. The full data set here cost about $61. Each agent call has a $3 budget limit and a 15 minute timeout.

Options for `bench`:

| Option | Default | Meaning |
| --- | --- | --- |
| `--challenges a,b` | all | Which challenges to run |
| `--strategies a,b` | all | `standard`, `tdd`, `guarded`, `reviewed` |
| `--runs N` | `5` | Repeats per challenge and strategy |
| `--model NAME` | `sonnet` | Model alias passed to the CLI |
| `--spec NAME` | `detailed` | `detailed` or `vague` |
| `--concurrency N` | `2` | Runs in parallel |
| `--no-mutation` | off | Skip mutation testing (faster) |
| `--force` | off | Run again even when a saved result exists |

Finished runs are skipped, so a stopped experiment continues where it was.

The first run installs the test toolchain (Vitest, TypeScript 5, StrykerJS) once, in a temp folder outside the repository. Set `AGENTTRUST_LAB` and `AGENTTRUST_EVAL` to choose other folders.

## Repository layout

| Path | Content |
| --- | --- |
| `src/` | The harness: `run.ts` (benchmark), `agent.ts` (CLI call), `strategies.ts` (prompts), `evaluate.ts`, `score.ts`, `rescore.ts`, `report.ts` (dashboard), `selfcheck.ts` |
| `challenges/<id>/SPEC.md`, `SPEC.vague.md` | The task, in both forms |
| `challenges/<id>/template/` | The stub the agent starts from |
| `challenges/<id>/acceptance/` | Basic tests, given only to `guarded` runs |
| `challenges/<id>/hidden/` | The independent suite and the judgment-call tags |
| `challenges/<id>/reference/` | A correct solution |
| `challenges/<id>/flawed/` | A wrong solution that looks fine |
| `results/runs/<id>/run.json` | All numbers for one run, and the agent's final message |
| `results/runs/<id>/src`, `tests` | The agent's code and tests, as written |
| `results/dashboard.html` | Visual dashboard of all runs |
| `REPORT.md` | The full experiment report |

## How the agent is isolated

- The workspace is a temp folder outside this repository. It has the spec, the stub and config only.
- Hidden tests are copied into a different temp tree, after the agent has finished.
- The agent can edit files and run `npm test`, `npm run typecheck`, `npx vitest`, `npx tsc`. No other shell command.
- User settings, user `CLAUDE.md`, MCP servers and skills are off, so each run starts clean.
- The harness scores with its own config files, so a changed `vitest.config.ts` cannot hide a test.

This is isolation by folder and tool permissions. It is not a sandbox. Run the benchmark on a machine you trust it with.

## Limits

- The tasks are small and self-contained. Real repositories are harder.
- One vendor, two models, one day, one CLI version. The runs used the CLI aliases `sonnet` and `haiku`. The exact IDs were recovered afterwards from the local CLI session logs and are saved as `agent.modelIds` in each `run.json`.
- 5 repeats per cell for 6 of the 8 challenges. Only billing and webhook have 25. Report counts, not big claims, and prefer the matched comparison over rates on all vague runs.
- The judgment-call tags were added after the first results, when failing runs were read one by one. Each tag has a written reason, but the choice is a human decision. A stricter reader could count some "other readings" as bugs.
- The hidden suites and the vague tickets were written by hand and can have gaps too. The mutation score of the hidden suites was not measured.
- `guarded` gets extra information (the basic acceptance tests). That is part of the treatment, but it is not a pure prompt-only comparison.
- The first 350 runs had no `node_modules` folder in the workspace. 4 Haiku TDD runs decided Vitest was missing and gave up. No run gave up after the fix. Those 4 were run again after the fix and replaced; the originals are in `results/superseded/`.
- For the 160 reviewed runs, the code from before the review was not saved. New runs save it in `src-before/`.
- The hidden tests are public now. A model trained after this repository was published may have seen them.

More detail on each point is in [REPORT.md](REPORT.md), section 10.

## Contributing

Issues and pull requests are welcome. Good first contributions:

- A new challenge. Copy the folder layout of an existing one and make sure `npm run selfcheck` passes.
- A review of the judgment-call tags in `challenges/<id>/hidden/vague-judgment.json`.
- Results from another model or another coding agent.

Before you open a pull request, run `npm run typecheck` and `npm run selfcheck`. Do not commit credentials, API keys or local paths.

## License

[MIT](LICENSE)
