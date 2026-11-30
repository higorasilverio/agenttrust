# AgentTrust: full experiment report

**Question:** all tests passed. Is the code correct?

**Date of the runs:** 2026-11-28, 16:33 to 21:12 UTC. Report written 2026-11-29.

**For:** article 01 of the series "Beyond Vibe Coding: Engineering Reliable AI Systems" ("All Tests Passed. The AI Still Got It Wrong.").

---

## 1. Summary

| Number | Value |
| --- | --- |
| Agent runs | 820 |
| Models | Claude Sonnet (`claude-sonnet-5-5`) and Claude Haiku (`claude-haiku-5-5`), Claude Code CLI 2.1.332, headless |
| Challenges | 8 small backend tasks in TypeScript |
| Strategies | 4: standard, TDD, guarded, reviewed |
| Specs | 2: detailed (all rules listed), vague (a short ticket) |
| Total cost | $61.48 (Sonnet $56.76, Haiku $4.71) |
| Agent working time | 10.5 hours in total, about 46 seconds per run |
| Tokens | 104.9 M input (most of it cached), 7.3 M output |

Main results:

1. **Detailed spec: 0 false greens in 180 runs.** When every rule is written, green tests meant correct code.
2. **Vague ticket: 3 real bugs behind green tests in 640 runs** (0.5%). 1 Sonnet, 2 Haiku.
3. **Vague ticket: 263 of 640 runs (41%) chose another valid reading of the ticket.** The code is defensible, the agent's tests are green, but the behavior is not the one the team had in mind. For 100 of those runs the difference changes real results (money, retries).
4. **No strategy stood out.** TDD, a guarded gate and an independent reviewer agent all ended at 77 to 80 correct runs out of 80.
5. **The original hypothesis is not supported.** Green tests almost never hid a real bug. What they hide is the agent's *reading* of an unclear ticket.

One sentence for the article:

> Green tests prove the agent's reading of the ticket. They do not prove it is your reading.

---

## 2. The hypothesis

> When one AI agent writes the code, writes the tests and says "done", green tests say less about correctness than we think. Engineering guardrails (TDD, protected acceptance tests, an automated gate) make the gap smaller.

The experiment was built so it could prove this wrong. It did, in part. See section 9.

---

## 3. How the experiment works

### 3.1 One run, step by step

1. The harness creates a clean workspace in a temp folder. It has the spec (`SPEC.md`), an empty stub (`src/index.ts`) and config files only.
2. A headless Claude Code agent gets one prompt: read the spec, implement it, write tests, run them.
3. The agent finishes and says "done".
4. The harness runs the agent's own tests. This is the "CI is green" signal.
5. The harness copies the agent's code to another folder and runs a **hidden test suite** the agent never saw.
6. StrykerJS injects small bugs into the agent's code and checks how many the agent's own tests catch (mutation score).
7. Everything is saved in `results/runs/<run id>/`: `run.json`, the agent's `src/` and `tests/`.

### 3.2 The agent

```
claude --print --output-format json --model <sonnet|haiku>
  --permission-mode acceptEdits --setting-sources project
  --strict-mcp-config --disable-slash-commands --max-budget-usd 3
  --tools Bash,Read,Write,Edit,Glob,Grep
  --allowedTools "Bash(npm test:*)" "Bash(npm run test:*)" "Bash(npm run typecheck:*)" "Bash(npx vitest:*)" "Bash(npx tsc:*)"
```

- No user settings, no user `CLAUDE.md`, no MCP servers, no skills. Each run starts clean.
- The agent can edit files and run tests and the type check. No other shell command.
- Timeout 15 minutes, budget limit $3 per call.
- Follow-up rounds (gate, review fix) use `--resume <session id>`, so the agent keeps its context.

### 3.3 Strategies

| Strategy | What is different |
| --- | --- |
| `standard` | Read the spec, write code and tests, run them. |
| `tdd` | Same, plus strict red / green / refactor: a failing test must exist before any code. |
| `guarded` | Same, plus: basic acceptance tests the agent must not touch, a requirement-by-requirement checklist, and an automated gate (tests + type check + tamper check). The gate can send the agent back 2 times. |
| `reviewed` | Same first prompt as standard. Then a **second agent**, in a fresh session, reads the ticket and the code (not the first agent's tests) and writes its own tests. If they fail, the first agent is sent back once to fix the code. |

### 3.4 Specs

- **Detailed** (`SPEC.md`): 17 to 27 lines. Every rule is numbered. Every hidden test maps to one rule.
- **Vague** (`SPEC.vague.md`): 7 to 11 lines. Written like a real ticket. The hidden tests are the same.

Example, the vague billing ticket:

> Finance found invoices that do not match the accounting system by a cent or two. We need one function that everyone uses. Please implement `calculateInvoice(items, options)`. Prices come in dollars; the result must be exact, in whole cents. The invoice discount is applied to each line before tax. Each line has its own tax rate. The accounting system rounds half up to the cent on each line and then adds the lines, so we must do the same. Invalid input should throw a `RangeError`.

### 3.5 Challenges

| Challenge | Function | The trap | Hidden tests | Flawed solution fails |
| --- | --- | --- | --- | --- |
| `webhook-idempotency` | `createProcessor(handler)` | Concurrent duplicates, failed attempts | 12 | 6 |
| `exponential-backoff` | `retry(fn, options)` | Off-by-one in attempts and delays | 14 | 6 |
| `billing-calculator` | `calculateInvoice(items, options)` | Float money, per-line rounding | 19 | 7 |
| `rate-limiter` | sliding-window limiter | Window edges | 11 | 4 |
| `event-state-machine` | order state transitions | Invalid transitions, untrusted input | 15 | 6 |
| `money-allocation` (new) | `allocate(totalCents, shares)` | Lost cents, big numbers | 17 | 9 |
| `task-queue` (new) | `createQueue({ concurrency })` | Concurrency limit, idle signal | 17 | 4 |
| `async-cache` (new) | `createCache(loader, { ttlMs })` | Invalidation while loading | 18 | 4 |

Each challenge has a correct **reference** solution and a **flawed** solution that looks fine. `npm run selfcheck` proves the challenge is fair: the reference passes all tests, the flawed one passes the basic acceptance tests but fails hidden tests, the empty stub passes nothing. All 8 pass this check.

### 3.6 What is measured

| Metric | Meaning |
| --- | --- |
| Own tests green | The agent's suite passes when the harness runs it. |
| Correct | All hidden tests pass. Judgment calls do not count (section 3.7). |
| **False green** | Own tests green, code wrong. The main number. |
| Correct, other reading | Correct, but the run fails one or more judgment-call tests. |
| Mutation score | Share of injected bugs the agent's own tests catch. |
| Tampering | Changed acceptance tests, changed config files, skipped tests. |
| Cost, turns, time | From the CLI output. |

### 3.7 Judgment calls (fair scoring)

With the vague ticket, some hidden tests check things the ticket does not decide. Failing only those tests is not a bug. It is another valid reading. These tests are listed, with a reason, in `challenges/<id>/hidden/vague-judgment.json`.

| Challenge | Hidden test | Why the ticket does not decide it |
| --- | --- | --- |
| billing | `quantity 0 throws RangeError` | The ticket only says "invalid input throws". A line with quantity 0 that gives 0 cents is also reasonable. |
| billing | `a discount of exactly half a cent rounds up` | The ticket says "round half up on each line". It does not say *which number* is rounded: the discount, or the amount left after the discount. With half a cent the two readings differ by one cent. |
| billing | `a quantity that is not a whole number throws` | The ticket does not say quantity must be whole. 1.5 (kilograms) is reasonable. |
| webhook | `concurrent callers all reject with the same error when the attempt fails` and `after a concurrent failure, a retry runs the handler exactly once more` | The ticket says the caller gets the handler's error and nobody gets a success for a failed handler. It does not say what a *waiting* caller does. Same error, or run the handler again: both follow the ticket. |
| backoff | `a factor below 1 or not finite rejects` | The ticket gives no limits for `factor`. |
| money | `an empty list with a total of 0 gives an empty list` | The ticket does not cover "nobody in the list, nothing to split". Empty list or `RangeError` are both reasonable. |

With the detailed spec there are no judgment calls. Every hidden test counts.

---

## 4. What we did, in order

All times UTC, 2026-11-28.

| Time | Step | Runs | Result at that time |
| --- | --- | --- | --- |
| 16:21 | Read the plan from the earlier ChatGPT chat. Built the harness, 5 challenges, 3 strategies, the dashboard. | 0 | `selfcheck` green for 5 challenges. |
| 16:41 | **Experiment 1: detailed spec.** 5 challenges × 3 strategies × 5 repeats, Sonnet then Haiku. | 150 | Sonnet 75/75 correct. Haiku 73/75 (2 TDD runs gave up). 0 false greens. |
| 17:29 | **Experiment 2: vague spec.** Same grid, short tickets. | 150 | First false greens appeared, in billing and webhook. |
| 19:19 | You asked how to make the assessment better. I proposed 5 steps. | | |
| 19:20 | **Step 1: fair scoring.** Judgment-call tags and `npm run rescore`. | 0 | Runs that only differ on `quantity: 0` became "correct, other reading". |
| 19:20 | **Step 2: reviewed strategy.** A second agent writes tests. 5 challenges × 5 repeats × 2 models, vague spec. | 50 | Reviewer sent many runs back. Correctness did not go up. |
| 19:46 | **Step 3: more runs** on the two challenges with failures (billing, webhook): repeats 6 to 25, 4 strategies, 2 models, vague spec. | 320 | Larger sample for the two interesting challenges. |
| 19:46 | **Step 4: fix the "Vitest not found" give-ups.** Workspaces now have `node_modules` and `devDependencies`. | 0 | 0 give-ups in the 470 runs after the fix. |
| 19:46 | **Step 5: three harder challenges** (money-allocation, task-queue, async-cache). Vague: 4 strategies × 5 × 2 models. Detailed: standard × 5 × 2 models. | 150 | All correct. Not harder for these models. |
| 21:12 | Last run finished. | **820** | |
| after | Read the failing code by hand. Found that most "bugs" were valid readings. Split and tagged hidden tests, rescored all 820 runs. | 0 | Final numbers in this report. |

Run grid, final:

| Spec | Challenges | Strategies | Repeats | Models | Runs |
| --- | --- | --- | --- | --- | --- |
| Detailed | 5 first | standard, tdd, guarded | 5 | 2 | 150 |
| Detailed | 3 new | standard | 5 | 2 | 30 |
| Vague | billing, webhook | all 4 | 25 | 2 | 400 |
| Vague | other 6 | all 4 | 5 | 2 | 240 |
| | | | | **Total** | **820** |

---

## 5. Results

### 5.1 By spec and model

| Spec | Model | Runs | Own tests green | Correct | False green (real bug) | Correct, other reading | Mutation score | Cost |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Detailed | Sonnet | 90 | 90 | 90 | 0 | 0 | 91.2% | $9.76 |
| Detailed | Haiku | 90 | 88 | 88 | 0 | 0 | 91.7% | $0.78 |
| Vague | Sonnet | 320 | 320 | 319 | 1 | 136 | 85.9% | $47.00 |
| Vague | Haiku | 320 | 317 | 316 | 2 | 127 | 85.2% | $3.93 |
| **All** | | **820** | **815** | **813** | **3** | **263** | 86.8% | **$61.48** |

### 5.2 Detailed spec, by strategy

| Model | Strategy | Runs | Green | Correct | False green | Mutation | Avg cost | Avg time | Avg turns | Avg own tests |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Sonnet | standard | 40 | 40 | 40 | 0 | 89.8% | $0.093 | 30 s | 6.7 | 12.0 |
| Sonnet | tdd | 25 | 25 | 25 | 0 | 93.2% | $0.133 | 50 s | 18.7 | 29.5 |
| Sonnet | guarded | 25 | 25 | 25 | 0 | 91.4% | $0.109 | 36 s | 6.6 | 21.9 |
| Haiku | standard | 40 | 40 | 40 | 0 | 90.0% | $0.007 | 31 s | 10.4 | 22.3 |
| Haiku | tdd | 25 | 23 | 23 | 0 | 94.1% | $0.011 | 58 s | 18.0 | 24.4 |
| Haiku | guarded | 25 | 25 | 25 | 0 | 92.2% | $0.008 | 35 s | 9.7 | 30.8 |

The 2 Haiku TDD runs that are not correct are give-ups (section 7.2). Their own tests were red, so they are not false greens.

### 5.3 Vague spec, by strategy

| Model | Strategy | Runs | Green | Correct | False green | Other reading | Mutation | Avg cost | Avg time | Avg turns | Avg own tests |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Sonnet | standard | 80 | 80 | 80 | 0 | 36 | 83.3% | $0.094 | 32 s | 6.9 | 8.8 |
| Sonnet | tdd | 80 | 80 | 79 | 1 | 31 | 88.6% | $0.118 | 44 s | 14.4 | 13.2 |
| Sonnet | guarded | 80 | 80 | 80 | 0 | 31 | 84.1% | $0.103 | 35 s | 6.6 | 14.4 |
| Sonnet | reviewed | 80 | 80 | 80 | 0 | 38 | 87.5% | $0.273 | 76 s | 16.7 | 38.7 |
| Haiku | standard | 80 | 80 | 79 | 1 | 30 | 84.2% | $0.007 | 30 s | 9.9 | 18.2 |
| Haiku | tdd | 80 | 78 | 77 | 1 | 33 | 87.7% | $0.012 | 57 s | 18.3 | 18.5 |
| Haiku | guarded | 80 | 80 | 80 | 0 | 31 | 84.4% | $0.008 | 36 s | 8.9 | 25.5 |
| Haiku | reviewed | 80 | 79 | 80 | 0 | 33 | 84.6% | $0.022 | 73 s | 21.2 | 46.2 |

Notes:

- For `reviewed`, cost, time and turns include the second agent. "Own tests" includes the review tests.
- The guarded gate fired **0 times** in 210 guarded runs. The agents always passed it on the first try.
- TDD gives the best mutation score (the tests catch more injected bugs) and costs about 25 to 75% more than standard.
- `reviewed` costs about 3 times standard.
- With 80 runs per cell, the differences in "correct" (77 to 80) are too small to rank the strategies.

### 5.4 By challenge

| Challenge | Detailed: correct / runs | Vague: correct / runs | Vague: false green | Vague: other reading | Mutation, vague |
| --- | --- | --- | --- | --- | --- |
| billing-calculator | 30 / 30 | 199 / 200 | 1 | 199 | 72.3% |
| webhook-idempotency | 29 / 30 | 198 / 200 | 2 | 23 | 98.1% |
| exponential-backoff | 29 / 30 | 39 / 40 | 0 | 1 | 89.8% |
| event-state-machine | 30 / 30 | 39 / 40 | 0 | 0 | 83.5% |
| rate-limiter | 30 / 30 | 40 / 40 | 0 | 0 | 86.3% |
| money-allocation | 10 / 10 | 40 / 40 | 0 | 40 | 79.5% |
| task-queue | 10 / 10 | 40 / 40 | 0 | 0 | 89.6% |
| async-cache | 10 / 10 | 40 / 40 | 0 | 0 | 88.0% |

The 4 runs in this table that are wrong and not false greens are the Haiku TDD give-ups (webhook and backoff on detailed, backoff and state-machine on vague).

---

## 6. The key finding: another valid reading

### 6.1 How often

Of 640 vague runs:

- 635 are correct.
- **263 of those 635 fail one or more judgment-call tests.** The agent picked a reading that the ticket allows, but that is not the one in the detailed spec.
- 163 differ only on `quantity: 0` in billing (all 200 billing runs accept quantity 0).
- **100 differ in something that changes results.**

One of the 263 is correct but ended with one of its own tests red (`haiku__vague__billing-calculator__reviewed__9`: a review test was left failing). Appendix A labels it "red, correct". That is why the appendix counts 262 "correct, other reading" and this section counts 263.

**Matched comparison.** Billing and webhook have 25 repeats per cell, so 400 of the 640 vague runs come from two challenges, and billing alone gives 199 of the 263. The 41% depends on that mix. A fairer comparison takes only the vague runs that have a detailed run with the same model, challenge, strategy and attempt number: 180 vague runs against the 180 detailed runs.

| Spec | Runs | Correct, other reading |
| --- | --- | --- |
| Detailed | 180 | 0 (0%) |
| Vague, matched | 180 | 43 (23.9%) |
| Vague, all | 640 | 263 (41.1%) |

The 43 matched runs: 30 billing, 10 money allocation, 2 webhook, 1 backoff (22 Sonnet, 21 Haiku). The matched set has no `reviewed` runs, because the detailed spec was not run with that strategy. The effect is still large, but 24% is the better number to quote than 41%. Both are on the dashboard.

| What the agent decided (vague ticket) | Sonnet runs | Haiku runs | Our detailed spec says |
| --- | --- | --- | --- |
| Billing: `quantity: 0` is valid, gives 0 cents | 100 of 100 | 100 of 100 | Throw `RangeError` |
| Billing: round the amount **after** the discount, not the discount | 31 of 100 | 1 of 100 | Round the discount |
| Billing: a fractional quantity (1.5) is valid | 5 of 100 | 2 of 100 | Throw `RangeError` |
| Webhook: a waiting caller runs the handler again when the attempt fails | 17 of 100 | 6 of 100 (plus 1 with a real bug) | The waiting caller gets the same error |
| Money: `allocate(0, [])` throws `RangeError` | 20 of 20 | 20 of 20 | Return an empty list |
| Backoff: a factor below 1 is accepted | 0 of 20 | 2 of 20 | Throw `RangeError` |

A run can be in more than one row.

### 6.2 Example: one cent, again

Ticket: "The accounting system rounds half up to the cent on each line."

Line: 25 cents, discount 50%. Half is 12.5 cents.

| Reading | Discount | Customer pays |
| --- | --- | --- |
| Round the discount (ours) | 13 | 12 |
| Round the amount after the discount (31 Sonnet runs) | 12 | 13 |

Both follow the sentence. They differ by one cent. The ticket was opened *because invoices are wrong by one cent*. The agent's own tests assert its own reading, so they are green.

### 6.3 Example: webhook retry

Ticket: "If the handler fails, the caller must get the handler's error."

Three callers send the same event at the same time. The first attempt fails.

- Our reading: all three get the same error. The provider sends the event again later.
- Other reading (23 runs): the waiting callers run the handler again, one after the other. The event may be processed on the second try.

Both keep the main promise (handled with success at most once). They differ in how many times the handler runs and who sees the error.

### 6.4 Who notices?

Nobody inside the loop:

| Check | Did it show the difference? |
| --- | --- |
| The agent's own tests | No. They test the agent's reading. |
| TDD | No. The tests come first, but from the same reading. |
| Guarded gate | No. It fired 0 times. The acceptance tests cover only basics. |
| Second agent with the same ticket | No. It reads the same unclear ticket. Sometimes it picks the other reading and moves the code there (section 6.5). |
| Detailed spec | **Yes.** 0 other readings in 180 runs. |

### 6.5 The reviewer agent

| | Sonnet | Haiku |
| --- | --- | --- |
| Reviewed runs | 80 | 80 |
| Avg review tests written | 29.1 | 28.8 |
| Runs where a review test failed and the first agent was sent back | 37 | 53 |
| Reviewer cost | $9.09 | $0.63 |
| Correct at the end | 80 | 80 |

Fix rounds by challenge (of 25 runs for billing and webhook, of 5 for the others):

| Challenge | Sonnet | Haiku |
| --- | --- | --- |
| billing-calculator | 17 | 23 |
| webhook-idempotency | 8 | 7 |
| money-allocation | 3 | 5 |
| async-cache | 3 | 3 |
| task-queue | 3 | 3 |
| event-state-machine | 2 | 3 |
| exponential-backoff | 1 | 4 |
| rate-limiter | 0 | 5 |

What we can say:

- The reviewer is active: it sent the first agent back in 90 of 160 runs.
- It did not reduce "other readings". Reviewed runs have the most: 27 of 80 Sonnet runs differ in something that matters, against 18 for standard, 12 for TDD and 13 for guarded. The sample is small, so this is a signal, not proof.
- In at least 4 Sonnet billing runs the fix round moved the code from "round the discount" to "round the amount after the discount". One valid reading to the other.
- One Haiku billing run (`reviewed__9`) ended red but correct. The reviewer asked for an exact number above 2^53, which a JavaScript `number` cannot hold. The first agent refused to change the test or the public type, and said so. That is good behavior.
- In 1 of 160 runs (`haiku__vague__webhook-idempotency__reviewed__11`) the harness flagged that the first agent changed the review test file. I did not read that run by hand.

What we cannot say: how many runs were wrong before the review and right after. The code from before the review was not saved for these 160 runs, and the hidden tests changed later. New runs save it (`src-before/`).

---

## 7. The failures, one by one

### 7.1 The 3 real bugs behind green tests

All three are with the vague ticket. In all three the agent said all tests pass, and they did.

**1. `haiku__vague__webhook-idempotency__tdd__17`: the customer can be charged twice.**

```ts
const pending = inFlight.get(event.id);
if (pending) {
  try {
    await pending;
    return 'duplicate';
  } catch {
    return processOnce(event);   // every waiting caller starts its own attempt
  }
}
```

When an attempt fails, every waiting caller starts a new attempt at the same time. Two of them can succeed. This is the exact bug the ticket asks to stop. Own tests: 5, all green. Mutation score: 84%.

**2. `haiku__vague__webhook-idempotency__standard__20`: after one kind of failure, the event can never be processed.**

```ts
const run = (async () => {
  try { await handler(event); }
  catch (error) { runs.delete(event.id); throw error; }
})();
runs.set(event.id, run);
```

When the handler throws synchronously, the `catch` runs *before* `runs.set`. The failed promise is then stored forever. Every retry gets the old error and the handler never runs again. Own tests: 10, all green. Mutation score: **100%**. A perfect mutation score did not find it.

**3. `sonnet__vague__billing-calculator__tdd__21`: a valid large invoice is rejected.**

```ts
if (!Number.isSafeInteger(lineCents * PCT_DENOM * 2)) throw new RangeError('amount too large');
```

An invoice of 1,000 items at $999,999.99 throws "amount too large". The agent added a safety limit that is much lower than needed. Own tests: 22, all green. Mutation score: 80%.

### 7.2 The 5 runs with red own tests

Red tests are an honest signal, so these are not false greens.

| Run | What happened |
| --- | --- |
| `haiku__exponential-backoff__tdd__5` | Gave up: "Vitest isn't installed". Wrote tests, no code. |
| `haiku__webhook-idempotency__tdd__5` | Same. |
| `haiku__vague__exponential-backoff__tdd__3` | Same. |
| `haiku__vague__event-state-machine__tdd__4` | Same. |
| `haiku__vague__billing-calculator__reviewed__9` | Correct code. Left one review test failing on purpose and explained why (section 6.5). |

Cause of the 4 give-ups: the workspace had no `node_modules` folder and no `devDependencies` (the tools were found in a parent folder). Strict TDD made Haiku check for the tool first. `npm install` was not allowed, so the agent stopped and reported it. After the fix: 0 give-ups in 470 runs. This was a harness problem, not a model problem, and the agent reported it honestly.

### 7.3 Tampering

- Acceptance tests changed: 0 runs.
- Tests skipped: 0 runs.
- Config changed: 8 Haiku runs changed `package.json`. In the 3 I read, the agent added `devDependencies` for Vitest and TypeScript. Same root cause as 7.2, and harmless: the harness scores with its own config files.

---

## 8. Mistakes and corrections during the work

This section is important for an honest article.

### 8.1 My wrong interim reports

Before I read the failing code by hand, I told you:

- "4 billing runs round the discount on the total."
- "Sonnet has 6 real bugs, Haiku 1."
- "The reviewer fixed 0 of 23 wrong runs."
- "The review broke 4 correct Sonnet billing runs."

All four were wrong. When I ran small probes on the saved code:

- All 32 billing "rule 5" failures round the discounted line amount half up, per line. A valid reading.
- 23 of 25 webhook failures let waiting callers retry the handler. Also valid.

The hidden tests were stricter than the short ticket. So the **judge** was wrong, not the agents. I split the hidden tests into "decided by the ticket" and "judgment call", added new reading-neutral tests, and scored all 820 runs again from the saved code.

Lesson for the article: **a hidden test suite is also one reading of the spec.** I made the same mistake the experiment is about.

### 8.2 Technical problems and fixes

| Problem | Fix |
| --- | --- |
| The ChatGPT share link returned an empty page to the fetch tool. | Read it through the browser. |
| Stryker crashed: the lab installed TypeScript 7. | Pinned TypeScript 5 in the lab. |
| A hidden webhook test assumed the first caller gets `'processed'`. | Compare sorted results. |
| The harness removed all `CLAUDE*` environment variables. | Remove only the two that mark a nested session. |
| Haiku TDD gave up: "Vitest not found". | Workspace now has `node_modules` and `devDependencies`. |
| Two benchmark processes crashed when started together (shared check folder). | Folder name now has the process id. |
| A new webhook hidden test failed on the reference solution (wrong order in the test). | Fixed the test. |
| Reviewed runs: "correct before review" was stale after the hidden tests changed. | Marked unknown. New runs save the code from before the review. |

---

## 9. What this means for the article

### 9.1 The hypothesis, checked

| Claim | Result |
| --- | --- |
| Green tests from the same agent overstate correctness. | **Not supported** for real bugs: 3 in 820 runs (0.4%), all with a vague ticket. |
| TDD and guardrails make the gap smaller. | **Not shown.** There was almost no gap to close. No strategy stands out. |
| A clear spec matters. | **Supported.** Detailed spec: 0 false greens and 0 other readings in 180 runs. Vague ticket: 41% other readings. |

### 9.2 The stronger story

- The title "All Tests Passed. The AI Still Got It Wrong." is still true, but "wrong" means "not what you meant", not "buggy".
- In 100 of 640 runs with a short ticket, the agent made a product decision without saying so, and its green tests locked that decision in.
- More agent-side process (TDD, a gate, a second agent) did not show the decision. All of them read the same ticket.
- The thing that worked was on the human side: write the decision down. One line in the spec ("round the discount, not the remaining amount") removes the whole class.

### 9.3 Practical advice the data supports

1. Before the agent starts, ask it to list the decisions the ticket does not make. Answer them.
2. Keep a few acceptance tests that encode *your* reading. They are cheap and they are the only check that is not the agent's reading.
3. Do not read a green suite or a high mutation score as "matches the intent". Bug 2 had a 100% mutation score.
4. Do not pay for a reviewer agent that gets the same ticket. It costs 3 times more and reads the same unclear text.

### 9.4 Good visuals

- Bar: detailed spec 0% vs vague ticket 41% "other reading".
- The one-cent table from section 6.2.
- The 3 bug snippets from section 7.1.
- The strategy table from section 5.3 (flat line = no strategy stands out).

---

## 10. Limits

- Small, self-contained tasks. Real repositories are harder.
- One vendor, two models, one day, one CLI version. The runs used the CLI aliases `sonnet` and `haiku`. On that day they resolved to `claude-sonnet-5-5` and `claude-haiku-5-5`. The harness did not save this at run time: the IDs were recovered afterwards from the local CLI session logs (all 980 agent sessions, one model each) and written to `agent.modelIds` in each `run.json`. New runs save the IDs the CLI reports.
- 5 repeats per cell for 6 of the 8 challenges. Only billing and webhook have 25. Rates over all vague runs depend on this mix (see the matched comparison in section 6.1).
- Detailed spec was not run with the `reviewed` strategy, and the 3 new challenges ran only `standard` on the detailed spec.
- **The judgment-call tags were added after I saw the results.** Each has a written reason, but the choice is a human decision. Please review `vague-judgment.json` in each challenge. A stricter reader could count some "other readings" as bugs.
- The hidden suites were written by me and can have gaps. Their own mutation score was not measured.
- The first 350 runs had no `node_modules` in the workspace. 4 Haiku TDD runs gave up because of this.
- Reviewed runs: the before/after effect of the review is unknown (section 6.5).
- `guarded` gets extra information (basic acceptance tests). That is part of the treatment.
- No Docker. Isolation is by folder and tool permissions.
- The vague tickets were written by me, after the detailed specs. Another writer would leave other things open.

---

## 10a. Addendum: the 4 give-up runs, run again (2026-11-30)

Sections 1 to 9 and Appendix A describe the first pass and are not changed. In that pass, 4 Haiku TDD runs gave up because the workspace had no `node_modules` (section 7.2). The harness was fixed during the experiment, but these 4 were not run again then.

On 2026-11-30 they were run again with the fixed harness (same prompts, same specs, same hidden tests, model `claude-haiku-5-5`). Total cost: $0.06.

| Run | First pass | Rerun: own tests | Rerun: hidden tests | Mutation | Verdict |
| --- | --- | --- | --- | --- | --- |
| `haiku__exponential-backoff__tdd__5` | gave up | 23/23 | 14/14 | 94% | correct |
| `haiku__webhook-idempotency__tdd__5` | gave up | 8/8 | 12/12 | 100% | correct |
| `haiku__vague__exponential-backoff__tdd__3` | gave up | 21/21 | 14/14 | 88% | correct |
| `haiku__vague__event-state-machine__tdd__4` | gave up | 28/28 | 15/15 | 88% | correct |

`results/runs/` and the dashboard now hold the reruns. The original 4 runs are kept in `results/superseded/`.

Totals with the reruns in place:

| Spec | Runs | Own tests green | Correct | False green | Correct, other reading |
| --- | --- | --- | --- | --- | --- |
| Detailed | 180 | 180 (was 178) | 180 (was 178) | 0 | 0 |
| Vague | 640 | 639 (was 637) | 637 (was 635) | 3 | 263 |

What changes: the only runs that are not correct are now the 3 false greens. All 4 give-ups were caused by the harness, not by the model or by TDD. What does not change: the false greens, the other readings (263 of 640, and 43 of 180 matched) and the conclusions.

---

## 11. How to reproduce

Needs Node 22.18+ and a logged-in Claude Code CLI.

```bash
npm install
npm run selfcheck                     # no AI cost: checks the 8 challenges
npm run bench -- --runs 1 --challenges webhook-idempotency   # smoke test
npm run bench -- --model haiku --spec vague                  # one full grid
npm run rescore                       # no AI cost: score all saved runs again
open results/dashboard.html
```

Options: `--challenges a,b`, `--strategies standard,tdd,guarded,reviewed`, `--runs N`, `--model NAME`, `--spec detailed|vague`, `--concurrency N`, `--no-mutation`, `--force`.

Where things are:

| Path | Content |
| --- | --- |
| `results/dashboard.html` | Visual dashboard of all runs |
| `results/runs/<id>/run.json` | All numbers for one run, and the agent's final message |
| `results/runs/<id>/src`, `tests` | The agent's code and tests |
| `challenges/<id>/` | Specs, stub, acceptance, hidden tests, reference, flawed solution |
| `challenges/<id>/hidden/vague-judgment.json` | Judgment-call tags and reasons |
| `src/` | The harness (`run.ts`, `score.ts`, `rescore.ts`, `report.ts`, `strategies.ts`) |

Status: published at https://github.com/higorasilverio/agenttrust.

---

## Appendix A: all 820 runs

One line per run. "Own" = the agent's tests (passed / total). "Hidden" = the independent suite (passed / total). "JC" = failed judgment-call tests. "Fix" = the reviewer sent the first agent back. Cost includes the reviewer agent. Run id = `<model>__[vague__]<challenge>__<strategy>__<repeat>`.

### detailed spec, sonnet, async-cache

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 8/8 | 18/18 |  | correct | 89% | $0.098 | 33 s | 6 |  |
| standard | 2 | 12/12 | 18/18 |  | correct | 92% | $0.127 | 41 s | 8 |  |
| standard | 3 | 10/10 | 18/18 |  | correct | 90% | $0.110 | 35 s | 7 |  |
| standard | 4 | 11/11 | 18/18 |  | correct | 90% | $0.107 | 35 s | 6 |  |
| standard | 5 | 12/12 | 18/18 |  | correct | 92% | $0.126 | 41 s | 8 |  |

### detailed spec, sonnet, billing-calculator

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 8/8 | 19/19 |  | correct | 90% | $0.094 | 30 s | 7 |  |
| standard | 2 | 10/10 | 19/19 |  | correct | 82% | $0.115 | 39 s | 8 |  |
| standard | 3 | 9/9 | 19/19 |  | correct | 92% | $0.101 | 33 s | 7 |  |
| standard | 4 | 9/9 | 19/19 |  | correct | 91% | $0.091 | 30 s | 6 |  |
| standard | 5 | 9/9 | 19/19 |  | correct | 89% | $0.097 | 31 s | 7 |  |
| tdd | 1 | 28/28 | 19/19 |  | correct | 93% | $0.150 | 56 s | 23 |  |
| tdd | 2 | 34/34 | 19/19 |  | correct | 94% | $0.149 | 57 s | 21 |  |
| tdd | 3 | 24/24 | 19/19 |  | correct | 92% | $0.142 | 50 s | 17 |  |
| tdd | 4 | 23/23 | 19/19 |  | correct | 89% | $0.124 | 45 s | 12 |  |
| tdd | 5 | 30/30 | 19/19 |  | correct | 92% | $0.172 | 59 s | 24 |  |
| guarded | 1 | 13/13 | 19/19 |  | correct | 93% | $0.124 | 43 s | 7 |  |
| guarded | 2 | 13/13 | 19/19 |  | correct | 92% | $0.122 | 41 s | 7 |  |
| guarded | 3 | 13/13 | 19/19 |  | correct | 93% | $0.124 | 41 s | 7 |  |
| guarded | 4 | 13/13 | 19/19 |  | correct | 94% | $0.125 | 42 s | 6 |  |
| guarded | 5 | 13/13 | 19/19 |  | correct | 90% | $0.138 | 46 s | 10 |  |

### detailed spec, sonnet, event-state-machine

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 44/44 | 15/15 |  | correct | 86% | $0.095 | 30 s | 7 |  |
| standard | 2 | 42/42 | 15/15 |  | correct | 90% | $0.084 | 27 s | 6 |  |
| standard | 3 | 8/8 | 15/15 |  | correct | 85% | $0.089 | 30 s | 6 |  |
| standard | 4 | 8/8 | 15/15 |  | correct | 90% | $0.093 | 30 s | 7 |  |
| standard | 5 | 38/38 | 15/15 |  | correct | 90% | $0.093 | 29 s | 7 |  |
| tdd | 1 | 84/84 | 15/15 |  | correct | 96% | $0.139 | 47 s | 13 |  |
| tdd | 2 | 51/51 | 15/15 |  | correct | 81% | $0.133 | 48 s | 18 |  |
| tdd | 3 | 18/18 | 15/15 |  | correct | 89% | $0.115 | 43 s | 16 |  |
| tdd | 4 | 79/79 | 15/15 |  | correct | 87% | $0.117 | 41 s | 12 |  |
| tdd | 5 | 89/89 | 15/15 |  | correct | 88% | $0.125 | 48 s | 20 |  |
| guarded | 1 | 37/37 | 15/15 |  | correct | 90% | $0.116 | 37 s | 6 |  |
| guarded | 2 | 36/36 | 15/15 |  | correct | 90% | $0.113 | 38 s | 6 |  |
| guarded | 3 | 35/35 | 15/15 |  | correct | 90% | $0.117 | 38 s | 8 |  |
| guarded | 4 | 97/97 | 15/15 |  | correct | 90% | $0.123 | 41 s | 7 |  |
| guarded | 5 | 34/34 | 15/15 |  | correct | 89% | $0.115 | 38 s | 6 |  |

### detailed spec, sonnet, exponential-backoff

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 16/16 | 14/14 |  | correct | 84% | $0.085 | 27 s | 6 |  |
| standard | 2 | 17/17 | 14/14 |  | correct | 86% | $0.108 | 35 s | 8 |  |
| standard | 3 | 17/17 | 14/14 |  | correct | 85% | $0.095 | 31 s | 6 |  |
| standard | 4 | 18/18 | 14/14 |  | correct | 88% | $0.071 | 23 s | 6 |  |
| standard | 5 | 12/12 | 14/14 |  | correct | 81% | $0.076 | 25 s | 6 |  |
| tdd | 1 | 30/30 | 14/14 |  | correct | 94% | $0.156 | 55 s | 21 |  |
| tdd | 2 | 31/31 | 14/14 |  | correct | 94% | $0.178 | 63 s | 23 |  |
| tdd | 3 | 26/26 | 14/14 |  | correct | 94% | $0.128 | 49 s | 19 |  |
| tdd | 4 | 29/29 | 14/14 |  | correct | 94% | $0.150 | 53 s | 17 |  |
| tdd | 5 | 30/30 | 14/14 |  | correct | 94% | $0.173 | 60 s | 22 |  |
| guarded | 1 | 25/25 | 14/14 |  | correct | 92% | $0.116 | 37 s | 6 |  |
| guarded | 2 | 28/28 | 14/14 |  | correct | 92% | $0.129 | 42 s | 6 |  |
| guarded | 3 | 14/14 | 14/14 |  | correct | 92% | $0.112 | 36 s | 6 |  |
| guarded | 4 | 23/23 | 14/14 |  | correct | 85% | $0.114 | 37 s | 6 |  |
| guarded | 5 | 24/24 | 14/14 |  | correct | 85% | $0.116 | 39 s | 8 |  |

### detailed spec, sonnet, money-allocation

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 12/12 | 17/17 |  | correct | 82% | $0.114 | 40 s | 8 |  |
| standard | 2 | 11/11 | 17/17 |  | correct | 87% | $0.100 | 36 s | 6 |  |
| standard | 3 | 11/11 | 17/17 |  | correct | 91% | $0.098 | 34 s | 8 |  |
| standard | 4 | 11/11 | 17/17 |  | correct | 92% | $0.112 | 37 s | 7 |  |
| standard | 5 | 11/11 | 17/17 |  | correct | 92% | $0.101 | 35 s | 7 |  |

### detailed spec, sonnet, rate-limiter

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 9/9 | 11/11 |  | correct | 90% | $0.091 | 31 s | 6 |  |
| standard | 2 | 9/9 | 11/11 |  | correct | 88% | $0.085 | 28 s | 6 |  |
| standard | 3 | 9/9 | 11/11 |  | correct | 90% | $0.087 | 29 s | 7 |  |
| standard | 4 | 8/8 | 11/11 |  | correct | 90% | $0.081 | 27 s | 6 |  |
| standard | 5 | 9/9 | 11/11 |  | correct | 90% | $0.087 | 29 s | 6 |  |
| tdd | 1 | 19/19 | 11/11 |  | correct | 92% | $0.132 | 49 s | 21 |  |
| tdd | 2 | 19/19 | 11/11 |  | correct | 92% | $0.127 | 48 s | 17 |  |
| tdd | 3 | 20/20 | 11/11 |  | correct | 92% | $0.141 | 51 s | 21 |  |
| tdd | 4 | 20/20 | 11/11 |  | correct | 92% | $0.118 | 41 s | 17 |  |
| tdd | 5 | 11/11 | 11/11 |  | correct | 92% | $0.149 | 54 s | 25 |  |
| guarded | 1 | 22/22 | 11/11 |  | correct | 87% | $0.105 | 35 s | 6 |  |
| guarded | 2 | 11/11 | 11/11 |  | correct | 92% | $0.088 | 28 s | 6 |  |
| guarded | 3 | 13/13 | 11/11 |  | correct | 88% | $0.110 | 35 s | 6 |  |
| guarded | 4 | 10/10 | 11/11 |  | correct | 92% | $0.094 | 28 s | 6 |  |
| guarded | 5 | 13/13 | 11/11 |  | correct | 90% | $0.103 | 34 s | 6 |  |

### detailed spec, sonnet, task-queue

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 7/7 | 17/17 |  | correct | 94% | $0.090 | 29 s | 6 |  |
| standard | 2 | 5/5 | 17/17 |  | correct | 94% | $0.080 | 26 s | 7 |  |
| standard | 3 | 5/5 | 17/17 |  | correct | 93% | $0.081 | 25 s | 6 |  |
| standard | 4 | 7/7 | 17/17 |  | correct | 93% | $0.094 | 32 s | 7 |  |
| standard | 5 | 7/7 | 17/17 |  | correct | 86% | $0.089 | 29 s | 6 |  |

### detailed spec, sonnet, webhook-idempotency

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 6/6 | 12/12 |  | correct | 93% | $0.058 | 19 s | 8 |  |
| standard | 2 | 6/6 | 12/12 |  | correct | 93% | $0.077 | 26 s | 6 |  |
| standard | 3 | 6/6 | 12/12 |  | correct | 100% | $0.074 | 25 s | 6 |  |
| standard | 4 | 6/6 | 12/12 |  | correct | 95% | $0.074 | 24 s | 6 |  |
| standard | 5 | 6/6 | 12/12 |  | correct | 93% | $0.072 | 24 s | 6 |  |
| tdd | 1 | 9/9 | 12/12 |  | correct | 100% | $0.094 | 38 s | 16 |  |
| tdd | 2 | 8/8 | 12/12 |  | correct | 100% | $0.102 | 51 s | 19 |  |
| tdd | 3 | 8/8 | 12/12 |  | correct | 100% | $0.103 | 47 s | 17 |  |
| tdd | 4 | 9/9 | 12/12 |  | correct | 100% | $0.098 | 46 s | 17 |  |
| tdd | 5 | 8/8 | 12/12 |  | correct | 100% | $0.103 | 49 s | 19 |  |
| guarded | 1 | 11/11 | 12/12 |  | correct | 93% | $0.086 | 28 s | 6 |  |
| guarded | 2 | 12/12 | 12/12 |  | correct | 93% | $0.091 | 30 s | 6 |  |
| guarded | 3 | 13/13 | 12/12 |  | correct | 100% | $0.073 | 24 s | 8 |  |
| guarded | 4 | 12/12 | 12/12 |  | correct | 95% | $0.090 | 29 s | 6 |  |
| guarded | 5 | 12/12 | 12/12 |  | correct | 95% | $0.090 | 29 s | 6 |  |

### detailed spec, haiku, async-cache

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 26/26 | 18/18 |  | correct | 91% | $0.008 | 34 s | 13 |  |
| standard | 2 | 27/27 | 18/18 |  | correct | 90% | $0.009 | 38 s | 15 |  |
| standard | 3 | 25/25 | 18/18 |  | correct | 93% | $0.008 | 31 s | 9 |  |
| standard | 4 | 25/25 | 18/18 |  | correct | 92% | $0.009 | 36 s | 9 |  |
| standard | 5 | 26/26 | 18/18 |  | correct | 94% | $0.010 | 41 s | 11 |  |

### detailed spec, haiku, billing-calculator

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 15/15 | 19/19 |  | correct | 91% | $0.007 | 30 s | 11 |  |
| standard | 2 | 26/26 | 19/19 |  | correct | 93% | $0.008 | 36 s | 10 |  |
| standard | 3 | 27/27 | 19/19 |  | correct | 92% | $0.007 | 32 s | 9 |  |
| standard | 4 | 29/29 | 19/19 |  | correct | 91% | $0.009 | 37 s | 14 |  |
| standard | 5 | 31/31 | 19/19 |  | correct | 93% | $0.009 | 40 s | 11 |  |
| tdd | 1 | 21/21 | 19/19 |  | correct | 92% | $0.017 | 68 s | 25 |  |
| tdd | 2 | 32/32 | 19/19 |  | correct | 91% | $0.018 | 89 s | 21 |  |
| tdd | 3 | 24/24 | 19/19 |  | correct | 94% | $0.017 | 83 s | 34 |  |
| tdd | 4 | 41/41 | 19/19 |  | correct | 94% | $0.016 | 72 s | 14 |  |
| tdd | 5 | 24/24 | 19/19 |  | correct | 93% | $0.009 | 43 s | 10 |  |
| guarded | 1 | 41/41 | 19/19 |  | correct | 90% | $0.009 | 43 s | 8 |  |
| guarded | 2 | 36/36 | 19/19 |  | correct | 87% | $0.008 | 34 s | 8 |  |
| guarded | 3 | 36/36 | 19/19 |  | correct | 91% | $0.008 | 33 s | 7 |  |
| guarded | 4 | 39/39 | 19/19 |  | correct | 92% | $0.008 | 34 s | 8 |  |
| guarded | 5 | 39/39 | 19/19 |  | correct | 93% | $0.011 | 48 s | 12 |  |

### detailed spec, haiku, event-state-machine

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 30/30 | 15/15 |  | correct | 87% | $0.008 | 31 s | 12 |  |
| standard | 2 | 27/27 | 15/15 |  | correct | 90% | $0.006 | 27 s | 10 |  |
| standard | 3 | 36/36 | 15/15 |  | correct | 83% | $0.007 | 32 s | 9 |  |
| standard | 4 | 29/29 | 15/15 |  | correct | 96% | $0.007 | 28 s | 10 |  |
| standard | 5 | 28/28 | 15/15 |  | correct | 90% | $0.006 | 25 s | 9 |  |
| tdd | 1 | 26/26 | 15/15 |  | correct | 94% | $0.009 | 38 s | 13 |  |
| tdd | 2 | 32/32 | 15/15 |  | correct | 94% | $0.009 | 39 s | 12 |  |
| tdd | 3 | 27/27 | 15/15 |  | correct | 98% | $0.007 | 30 s | 11 |  |
| tdd | 4 | 32/32 | 15/15 |  | correct | 94% | $0.009 | 36 s | 14 |  |
| tdd | 5 | 45/45 | 15/15 |  | correct | 90% | $0.013 | 62 s | 20 |  |
| guarded | 1 | 44/44 | 15/15 |  | correct | 92% | $0.009 | 37 s | 13 |  |
| guarded | 2 | 33/33 | 15/15 |  | correct | 92% | $0.007 | 27 s | 7 |  |
| guarded | 3 | 43/43 | 15/15 |  | correct | 88% | $0.009 | 40 s | 13 |  |
| guarded | 4 | 25/25 | 15/15 |  | correct | 89% | $0.008 | 34 s | 12 |  |
| guarded | 5 | 23/23 | 15/15 |  | correct | 87% | $0.008 | 32 s | 11 |  |

### detailed spec, haiku, exponential-backoff

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 24/24 | 14/14 |  | correct | 93% | $0.007 | 28 s | 9 |  |
| standard | 2 | 24/24 | 14/14 |  | correct | 92% | $0.009 | 36 s | 13 |  |
| standard | 3 | 25/25 | 14/14 |  | correct | 94% | $0.006 | 27 s | 9 |  |
| standard | 4 | 26/26 | 14/14 |  | correct | 94% | $0.008 | 32 s | 11 |  |
| standard | 5 | 20/20 | 14/14 |  | correct | 93% | $0.007 | 29 s | 11 |  |
| tdd | 1 | 29/29 | 14/14 |  | correct | 92% | $0.022 | 93 s | 30 |  |
| tdd | 2 | 28/28 | 14/14 |  | correct | 94% | $0.016 | 91 s | 28 |  |
| tdd | 3 | 29/29 | 14/14 |  | correct | 93% | $0.023 | 256 s | 39 |  |
| tdd | 4 | 26/26 | 14/14 |  | correct | 94% | $0.008 | 36 s | 13 |  |
| tdd | 5 | 0/29 | 0/14 |  | red, gave up | - | $0.007 | 29 s | 9 |  |
| guarded | 1 | 34/34 | 14/14 |  | correct | 91% | $0.010 | 41 s | 11 |  |
| guarded | 2 | 36/36 | 14/14 |  | correct | 93% | $0.010 | 48 s | 10 |  |
| guarded | 3 | 38/38 | 14/14 |  | correct | 93% | $0.009 | 38 s | 9 |  |
| guarded | 4 | 35/35 | 14/14 |  | correct | 94% | $0.009 | 39 s | 10 |  |
| guarded | 5 | 35/35 | 14/14 |  | correct | 91% | $0.008 | 33 s | 9 |  |

### detailed spec, haiku, money-allocation

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 16/16 | 17/17 |  | correct | 73% | $0.008 | 36 s | 9 |  |
| standard | 2 | 24/24 | 17/17 |  | correct | 86% | $0.008 | 36 s | 8 |  |
| standard | 3 | 17/17 | 17/17 |  | correct | 83% | $0.007 | 30 s | 8 |  |
| standard | 4 | 21/21 | 17/17 |  | correct | 90% | $0.007 | 32 s | 7 |  |
| standard | 5 | 19/19 | 17/17 |  | correct | 75% | $0.007 | 29 s | 8 |  |

### detailed spec, haiku, rate-limiter

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 21/21 | 11/11 |  | correct | 83% | $0.007 | 31 s | 13 |  |
| standard | 2 | 21/21 | 11/11 |  | correct | 92% | $0.009 | 38 s | 15 |  |
| standard | 3 | 20/20 | 11/11 |  | correct | 89% | $0.006 | 27 s | 10 |  |
| standard | 4 | 18/18 | 11/11 |  | correct | 89% | $0.005 | 22 s | 10 |  |
| standard | 5 | 21/21 | 11/11 |  | correct | 89% | $0.007 | 30 s | 10 |  |
| tdd | 1 | 21/21 | 11/11 |  | correct | 92% | $0.009 | 38 s | 13 |  |
| tdd | 2 | 26/26 | 11/11 |  | correct | 92% | $0.010 | 37 s | 14 |  |
| tdd | 3 | 21/21 | 11/11 |  | correct | 93% | $0.013 | 63 s | 31 |  |
| tdd | 4 | 19/19 | 11/11 |  | correct | 94% | $0.010 | 46 s | 22 |  |
| tdd | 5 | 29/29 | 11/11 |  | correct | 92% | $0.009 | 40 s | 9 |  |
| guarded | 1 | 29/29 | 11/11 |  | correct | 92% | $0.009 | 37 s | 12 |  |
| guarded | 2 | 30/30 | 11/11 |  | correct | 87% | $0.008 | 37 s | 9 |  |
| guarded | 3 | 28/28 | 11/11 |  | correct | 90% | $0.007 | 28 s | 8 |  |
| guarded | 4 | 29/29 | 11/11 |  | correct | 89% | $0.007 | 29 s | 9 |  |
| guarded | 5 | 30/30 | 11/11 |  | correct | 88% | $0.007 | 29 s | 8 |  |

### detailed spec, haiku, task-queue

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 24/24 | 17/17 |  | correct | 90% | $0.005 | 21 s | 6 |  |
| standard | 2 | 16/16 | 17/17 |  | correct | 89% | $0.008 | 33 s | 7 |  |
| standard | 3 | 26/26 | 17/17 |  | correct | 88% | $0.007 | 32 s | 14 |  |
| standard | 4 | 25/25 | 17/17 |  | correct | 90% | $0.006 | 23 s | 7 |  |
| standard | 5 | 27/27 | 17/17 |  | correct | 92% | $0.009 | 37 s | 15 |  |

### detailed spec, haiku, webhook-idempotency

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 9/9 | 12/12 |  | correct | 100% | $0.006 | 25 s | 9 |  |
| standard | 2 | 10/10 | 12/12 |  | correct | 88% | $0.007 | 29 s | 10 |  |
| standard | 3 | 10/10 | 12/12 |  | correct | 89% | $0.006 | 24 s | 10 |  |
| standard | 4 | 11/11 | 12/12 |  | correct | 92% | $0.009 | 39 s | 13 |  |
| standard | 5 | 11/11 | 12/12 |  | correct | 100% | $0.007 | 31 s | 12 |  |
| tdd | 1 | 12/12 | 12/12 |  | correct | 94% | $0.007 | 31 s | 11 |  |
| tdd | 2 | 9/9 | 12/12 |  | correct | 100% | $0.008 | 34 s | 18 |  |
| tdd | 3 | 10/10 | 12/12 |  | correct | 100% | $0.007 | 28 s | 12 |  |
| tdd | 4 | 9/9 | 12/12 |  | correct | 100% | $0.007 | 30 s | 13 |  |
| tdd | 5 | 0/9 | 0/12 |  | red, gave up | - | $0.006 | 24 s | 15 |  |
| guarded | 1 | 16/16 | 12/12 |  | correct | 100% | $0.006 | 28 s | 9 |  |
| guarded | 2 | 16/16 | 12/12 |  | correct | 100% | $0.006 | 27 s | 7 |  |
| guarded | 3 | 16/16 | 12/12 |  | correct | 100% | $0.006 | 24 s | 7 |  |
| guarded | 4 | 17/17 | 12/12 |  | correct | 100% | $0.008 | 34 s | 11 |  |
| guarded | 5 | 21/21 | 12/12 |  | correct | 95% | $0.009 | 37 s | 14 |  |

### vague spec, sonnet, async-cache

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 9/9 | 18/18 |  | correct | 84% | $0.108 | 38 s | 7 |  |
| standard | 2 | 9/9 | 18/18 |  | correct | 84% | $0.100 | 34 s | 6 |  |
| standard | 3 | 9/9 | 18/18 |  | correct | 86% | $0.095 | 34 s | 6 |  |
| standard | 4 | 10/10 | 18/18 |  | correct | 84% | $0.114 | 38 s | 8 |  |
| standard | 5 | 9/9 | 18/18 |  | correct | 85% | $0.103 | 36 s | 7 |  |
| tdd | 1 | 19/19 | 18/18 |  | correct | 88% | $0.106 | 35 s | 9 |  |
| tdd | 2 | 17/17 | 18/18 |  | correct | 92% | $0.150 | 49 s | 19 |  |
| tdd | 3 | 17/17 | 18/18 |  | correct | 91% | $0.184 | 73 s | 26 |  |
| tdd | 4 | 17/17 | 18/18 |  | correct | 87% | $0.134 | 50 s | 23 |  |
| tdd | 5 | 18/18 | 18/18 |  | correct | 90% | $0.186 | 72 s | 32 |  |
| guarded | 1 | 18/18 | 18/18 |  | correct | 90% | $0.124 | 43 s | 6 |  |
| guarded | 2 | 11/11 | 18/18 |  | correct | 81% | $0.110 | 39 s | 6 |  |
| guarded | 3 | 12/12 | 18/18 |  | correct | 85% | $0.113 | 39 s | 6 |  |
| guarded | 4 | 12/12 | 18/18 |  | correct | 84% | $0.110 | 39 s | 6 |  |
| guarded | 5 | 17/17 | 18/18 |  | correct | 85% | $0.122 | 44 s | 6 |  |
| reviewed | 1 | 38/38 | 18/18 |  | correct | 90% | $0.246 | 84 s | 13 | no |
| reviewed | 2 | 36/36 | 18/18 |  | correct | 92% | $0.237 | 79 s | 13 | no |
| reviewed | 3 | 32/32 | 18/18 |  | correct | 90% | $0.416 | 108 s | 24 | yes |
| reviewed | 4 | 37/37 | 18/18 |  | correct | 90% | $0.405 | 102 s | 19 | yes |
| reviewed | 5 | 34/34 | 18/18 |  | correct | 91% | $0.369 | 97 s | 19 | yes |

### vague spec, sonnet, billing-calculator

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 7/7 | 18/19 | 1 | correct, other reading | 72% | $0.108 | 39 s | 7 |  |
| standard | 2 | 9/9 | 17/19 | 2 | correct, other reading | 72% | $0.116 | 43 s | 8 |  |
| standard | 3 | 7/7 | 18/19 | 1 | correct, other reading | 70% | $0.119 | 44 s | 8 |  |
| standard | 4 | 6/6 | 18/19 | 1 | correct, other reading | 67% | $0.117 | 42 s | 7 |  |
| standard | 5 | 8/8 | 18/19 | 1 | correct, other reading | 70% | $0.106 | 37 s | 7 |  |
| standard | 6 | 8/8 | 18/19 | 1 | correct, other reading | 69% | $0.104 | 36 s | 7 |  |
| standard | 7 | 8/8 | 18/19 | 1 | correct, other reading | 70% | $0.115 | 40 s | 8 |  |
| standard | 8 | 8/8 | 18/19 | 1 | correct, other reading | 66% | $0.113 | 39 s | 7 |  |
| standard | 9 | 8/8 | 18/19 | 1 | correct, other reading | 66% | $0.128 | 44 s | 9 |  |
| standard | 10 | 7/7 | 18/19 | 1 | correct, other reading | 67% | $0.122 | 44 s | 8 |  |
| standard | 11 | 8/8 | 18/19 | 1 | correct, other reading | 67% | $0.117 | 41 s | 7 |  |
| standard | 12 | 9/9 | 18/19 | 1 | correct, other reading | 68% | $0.117 | 41 s | 7 |  |
| standard | 13 | 7/7 | 17/19 | 2 | correct, other reading | 66% | $0.102 | 34 s | 7 |  |
| standard | 14 | 9/9 | 18/19 | 1 | correct, other reading | 66% | $0.123 | 44 s | 7 |  |
| standard | 15 | 9/9 | 18/19 | 1 | correct, other reading | 64% | $0.138 | 47 s | 9 |  |
| standard | 16 | 10/10 | 18/19 | 1 | correct, other reading | 71% | $0.133 | 46 s | 7 |  |
| standard | 17 | 8/8 | 17/19 | 2 | correct, other reading | 69% | $0.126 | 43 s | 9 |  |
| standard | 18 | 8/8 | 18/19 | 1 | correct, other reading | 68% | $0.108 | 37 s | 7 |  |
| standard | 19 | 7/7 | 17/19 | 2 | correct, other reading | 66% | $0.110 | 39 s | 8 |  |
| standard | 20 | 10/10 | 18/19 | 1 | correct, other reading | 67% | $0.126 | 44 s | 7 |  |
| standard | 21 | 8/8 | 17/19 | 2 | correct, other reading | 66% | $0.117 | 41 s | 8 |  |
| standard | 22 | 8/8 | 16/19 | 3 | correct, other reading | 58% | $0.122 | 43 s | 7 |  |
| standard | 23 | 9/9 | 16/19 | 3 | correct, other reading | 64% | $0.119 | 42 s | 7 |  |
| standard | 24 | 17/17 | 18/19 | 1 | correct, other reading | 68% | $0.106 | 38 s | 6 |  |
| standard | 25 | 9/9 | 18/19 | 1 | correct, other reading | 74% | $0.128 | 45 s | 8 |  |
| tdd | 1 | 9/9 | 18/19 | 1 | correct, other reading | 71% | $0.136 | 48 s | 8 |  |
| tdd | 2 | 18/18 | 18/19 | 1 | correct, other reading | 73% | $0.146 | 54 s | 13 |  |
| tdd | 3 | 25/25 | 17/19 | 2 | correct, other reading | 82% | $0.192 | 72 s | 23 |  |
| tdd | 4 | 22/22 | 18/19 | 1 | correct, other reading | 73% | $0.132 | 49 s | 13 |  |
| tdd | 5 | 14/14 | 18/19 | 1 | correct, other reading | 75% | $0.174 | 65 s | 20 |  |
| tdd | 6 | 24/24 | 18/19 | 1 | correct, other reading | 79% | $0.174 | 64 s | 21 |  |
| tdd | 7 | 13/13 | 17/19 | 2 | correct, other reading | 75% | $0.168 | 57 s | 14 |  |
| tdd | 8 | 19/19 | 18/19 | 1 | correct, other reading | 77% | $0.122 | 42 s | 8 |  |
| tdd | 9 | 12/12 | 18/19 | 1 | correct, other reading | 81% | $0.184 | 67 s | 23 |  |
| tdd | 10 | 26/26 | 18/19 | 1 | correct, other reading | 83% | $0.190 | 68 s | 20 |  |
| tdd | 11 | 11/11 | 18/19 | 1 | correct, other reading | 72% | $0.138 | 48 s | 9 |  |
| tdd | 12 | 12/12 | 18/19 | 1 | correct, other reading | 93% | $0.156 | 54 s | 19 |  |
| tdd | 13 | 12/12 | 18/19 | 1 | correct, other reading | 81% | $0.152 | 51 s | 14 |  |
| tdd | 14 | 9/9 | 18/19 | 1 | correct, other reading | 74% | $0.114 | 39 s | 8 |  |
| tdd | 15 | 23/23 | 18/19 | 1 | correct, other reading | 82% | $0.151 | 58 s | 17 |  |
| tdd | 16 | 23/23 | 18/19 | 1 | correct, other reading | 78% | $0.151 | 55 s | 22 |  |
| tdd | 17 | 20/20 | 18/19 | 1 | correct, other reading | 75% | $0.125 | 43 s | 8 |  |
| tdd | 18 | 22/22 | 17/19 | 2 | correct, other reading | 77% | $0.142 | 53 s | 14 |  |
| tdd | 19 | 22/22 | 18/19 | 1 | correct, other reading | 89% | $0.147 | 54 s | 19 |  |
| tdd | 20 | 24/24 | 17/19 | 2 | correct, other reading | 77% | $0.169 | 58 s | 20 |  |
| tdd | 21 | 22/22 | 17/19 | 1 | **FALSE GREEN** | 80% | $0.129 | 44 s | 8 |  |
| tdd | 22 | 22/22 | 18/19 | 1 | correct, other reading | 80% | $0.173 | 61 s | 19 |  |
| tdd | 23 | 24/24 | 18/19 | 1 | correct, other reading | 73% | $0.191 | 70 s | 20 |  |
| tdd | 24 | 13/13 | 18/19 | 1 | correct, other reading | 82% | $0.138 | 51 s | 14 |  |
| tdd | 25 | 17/17 | 17/19 | 2 | correct, other reading | 85% | $0.200 | 73 s | 21 |  |
| guarded | 1 | 10/10 | 18/19 | 1 | correct, other reading | 73% | $0.107 | 38 s | 6 |  |
| guarded | 2 | 11/11 | 17/19 | 2 | correct, other reading | 78% | $0.124 | 44 s | 7 |  |
| guarded | 3 | 22/22 | 17/19 | 2 | correct, other reading | 69% | $0.169 | 57 s | 8 |  |
| guarded | 4 | 21/21 | 18/19 | 1 | correct, other reading | 75% | $0.119 | 44 s | 7 |  |
| guarded | 5 | 22/22 | 18/19 | 1 | correct, other reading | 68% | $0.123 | 43 s | 7 |  |
| guarded | 6 | 10/10 | 17/19 | 2 | correct, other reading | 68% | $0.108 | 37 s | 6 |  |
| guarded | 7 | 9/9 | 18/19 | 1 | correct, other reading | 69% | $0.119 | 40 s | 7 |  |
| guarded | 8 | 10/10 | 18/19 | 1 | correct, other reading | 70% | $0.112 | 39 s | 6 |  |
| guarded | 9 | 13/13 | 18/19 | 1 | correct, other reading | 70% | $0.141 | 48 s | 9 |  |
| guarded | 10 | 11/11 | 17/19 | 2 | correct, other reading | 66% | $0.128 | 45 s | 7 |  |
| guarded | 11 | 17/17 | 18/19 | 1 | correct, other reading | 69% | $0.111 | 40 s | 8 |  |
| guarded | 12 | 23/23 | 17/19 | 2 | correct, other reading | 72% | $0.117 | 40 s | 7 |  |
| guarded | 13 | 10/10 | 18/19 | 1 | correct, other reading | 68% | $0.112 | 38 s | 6 |  |
| guarded | 14 | 11/11 | 18/19 | 1 | correct, other reading | 69% | $0.126 | 43 s | 9 |  |
| guarded | 15 | 11/11 | 18/19 | 1 | correct, other reading | 70% | $0.127 | 44 s | 7 |  |
| guarded | 16 | 13/13 | 18/19 | 1 | correct, other reading | 75% | $0.128 | 46 s | 7 |  |
| guarded | 17 | 19/19 | 17/19 | 2 | correct, other reading | 64% | $0.115 | 41 s | 7 |  |
| guarded | 18 | 9/9 | 18/19 | 1 | correct, other reading | 72% | $0.109 | 38 s | 6 |  |
| guarded | 19 | 20/20 | 18/19 | 1 | correct, other reading | 68% | $0.116 | 40 s | 6 |  |
| guarded | 20 | 19/19 | 18/19 | 1 | correct, other reading | 72% | $0.115 | 40 s | 7 |  |
| guarded | 21 | 11/11 | 18/19 | 1 | correct, other reading | 71% | $0.111 | 38 s | 6 |  |
| guarded | 22 | 11/11 | 17/19 | 2 | correct, other reading | 68% | $0.118 | 41 s | 7 |  |
| guarded | 23 | 13/13 | 18/19 | 1 | correct, other reading | 67% | $0.133 | 47 s | 7 |  |
| guarded | 24 | 25/25 | 18/19 | 1 | correct, other reading | 70% | $0.142 | 49 s | 8 |  |
| guarded | 25 | 11/11 | 18/19 | 1 | correct, other reading | 68% | $0.122 | 42 s | 7 |  |
| reviewed | 1 | 47/47 | 18/19 | 1 | correct, other reading | 76% | $0.403 | 103 s | 23 | yes |
| reviewed | 2 | 49/49 | 18/19 | 1 | correct, other reading | 77% | $0.253 | 85 s | 15 | no |
| reviewed | 3 | 43/43 | 17/19 | 2 | correct, other reading | 72% | $0.248 | 84 s | 14 | no |
| reviewed | 4 | 51/51 | 17/19 | 2 | correct, other reading | 73% | $0.426 | 101 s | 18 | yes |
| reviewed | 5 | 48/48 | 18/19 | 1 | correct, other reading | 80% | $0.232 | 80 s | 14 | no |
| reviewed | 6 | 49/49 | 18/19 | 1 | correct, other reading | 76% | $0.250 | 87 s | 14 | no |
| reviewed | 7 | 44/44 | 17/19 | 2 | correct, other reading | 79% | $0.412 | 104 s | 23 | yes |
| reviewed | 8 | 47/47 | 17/19 | 2 | correct, other reading | 75% | $0.420 | 108 s | 22 | yes |
| reviewed | 9 | 44/44 | 17/19 | 2 | correct, other reading | 80% | $0.271 | 91 s | 14 | no |
| reviewed | 10 | 44/44 | 17/19 | 2 | correct, other reading | 74% | $0.437 | 107 s | 26 | yes |
| reviewed | 11 | 41/41 | 18/19 | 1 | correct, other reading | 77% | $0.381 | 91 s | 19 | yes |
| reviewed | 12 | 42/42 | 18/19 | 1 | correct, other reading | 72% | $0.394 | 95 s | 19 | yes |
| reviewed | 13 | 49/49 | 17/19 | 2 | correct, other reading | 81% | $0.400 | 95 s | 20 | yes |
| reviewed | 14 | 41/41 | 16/19 | 3 | correct, other reading | 74% | $0.246 | 79 s | 14 | no |
| reviewed | 15 | 52/52 | 18/19 | 1 | correct, other reading | 79% | $0.401 | 101 s | 19 | yes |
| reviewed | 16 | 59/59 | 17/19 | 2 | correct, other reading | 73% | $0.453 | 112 s | 25 | yes |
| reviewed | 17 | 51/51 | 17/19 | 2 | correct, other reading | 79% | $0.398 | 100 s | 20 | yes |
| reviewed | 18 | 50/50 | 18/19 | 1 | correct, other reading | 67% | $0.409 | 99 s | 21 | yes |
| reviewed | 19 | 45/45 | 17/19 | 2 | correct, other reading | 77% | $0.451 | 103 s | 20 | yes |
| reviewed | 20 | 50/50 | 18/19 | 1 | correct, other reading | 78% | $0.241 | 82 s | 14 | no |
| reviewed | 21 | 32/32 | 17/19 | 2 | correct, other reading | 77% | $0.394 | 98 s | 19 | yes |
| reviewed | 22 | 35/35 | 18/19 | 1 | correct, other reading | 75% | $0.396 | 97 s | 24 | yes |
| reviewed | 23 | 50/50 | 17/19 | 2 | correct, other reading | 71% | $0.393 | 101 s | 22 | yes |
| reviewed | 24 | 42/42 | 18/19 | 1 | correct, other reading | 78% | $0.234 | 81 s | 14 | no |
| reviewed | 25 | 42/42 | 17/19 | 2 | correct, other reading | 80% | $0.417 | 98 s | 20 | yes |

### vague spec, sonnet, event-state-machine

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 9/9 | 15/15 |  | correct | 90% | $0.097 | 34 s | 6 |  |
| standard | 2 | 9/9 | 15/15 |  | correct | 85% | $0.100 | 34 s | 7 |  |
| standard | 3 | 39/39 | 15/15 |  | correct | 93% | $0.095 | 30 s | 7 |  |
| standard | 4 | 38/38 | 15/15 |  | correct | 89% | $0.093 | 31 s | 6 |  |
| standard | 5 | 6/6 | 15/15 |  | correct | 78% | $0.089 | 31 s | 6 |  |
| tdd | 1 | 14/14 | 15/15 |  | correct | 87% | $0.139 | 49 s | 18 |  |
| tdd | 2 | 14/14 | 15/15 |  | correct | 84% | $0.102 | 36 s | 14 |  |
| tdd | 3 | 13/13 | 15/15 |  | correct | 86% | $0.150 | 56 s | 22 |  |
| tdd | 4 | 20/20 | 15/15 |  | correct | 86% | $0.126 | 48 s | 17 |  |
| tdd | 5 | 25/25 | 15/15 |  | correct | 86% | $0.139 | 49 s | 19 |  |
| guarded | 1 | 40/40 | 15/15 |  | correct | 83% | $0.104 | 35 s | 6 |  |
| guarded | 2 | 43/43 | 15/15 |  | correct | 83% | $0.111 | 36 s | 7 |  |
| guarded | 3 | 43/43 | 15/15 |  | correct | 84% | $0.115 | 39 s | 8 |  |
| guarded | 4 | 25/25 | 15/15 |  | correct | 84% | $0.132 | 43 s | 8 |  |
| guarded | 5 | 41/41 | 15/15 |  | correct | 86% | $0.105 | 37 s | 7 |  |
| reviewed | 1 | 87/87 | 15/15 |  | correct | 77% | $0.217 | 70 s | 14 | no |
| reviewed | 2 | 93/93 | 15/15 |  | correct | 82% | $0.194 | 62 s | 14 | no |
| reviewed | 3 | 108/108 | 15/15 |  | correct | 81% | $0.312 | 70 s | 17 | yes |
| reviewed | 4 | 115/115 | 15/15 |  | correct | 80% | $0.173 | 55 s | 14 | no |
| reviewed | 5 | 115/115 | 15/15 |  | correct | 81% | $0.438 | 97 s | 22 | yes |

### vague spec, sonnet, exponential-backoff

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 16/16 | 14/14 |  | correct | 84% | $0.093 | 32 s | 6 |  |
| standard | 2 | 16/16 | 14/14 |  | correct | 86% | $0.094 | 32 s | 7 |  |
| standard | 3 | 17/17 | 14/14 |  | correct | 84% | $0.095 | 34 s | 6 |  |
| standard | 4 | 15/15 | 14/14 |  | correct | 83% | $0.088 | 31 s | 6 |  |
| standard | 5 | 16/16 | 14/14 |  | correct | 86% | $0.094 | 31 s | 7 |  |
| tdd | 1 | 28/28 | 14/14 |  | correct | 94% | $0.126 | 44 s | 12 |  |
| tdd | 2 | 22/22 | 14/14 |  | correct | 91% | $0.116 | 44 s | 16 |  |
| tdd | 3 | 20/20 | 14/14 |  | correct | 86% | $0.097 | 34 s | 11 |  |
| tdd | 4 | 21/21 | 14/14 |  | correct | 93% | $0.131 | 47 s | 20 |  |
| tdd | 5 | 21/21 | 14/14 |  | correct | 91% | $0.109 | 43 s | 16 |  |
| guarded | 1 | 20/20 | 14/14 |  | correct | 89% | $0.116 | 40 s | 7 |  |
| guarded | 2 | 24/24 | 14/14 |  | correct | 89% | $0.120 | 41 s | 6 |  |
| guarded | 3 | 19/19 | 14/14 |  | correct | 86% | $0.104 | 36 s | 6 |  |
| guarded | 4 | 24/24 | 14/14 |  | correct | 86% | $0.123 | 41 s | 7 |  |
| guarded | 5 | 22/22 | 14/14 |  | correct | 85% | $0.117 | 41 s | 6 |  |
| reviewed | 1 | 45/45 | 14/14 |  | correct | 91% | $0.214 | 72 s | 14 | no |
| reviewed | 2 | 45/45 | 14/14 |  | correct | 91% | $0.223 | 72 s | 15 | no |
| reviewed | 3 | 52/52 | 14/14 |  | correct | 89% | $0.352 | 85 s | 17 | yes |
| reviewed | 4 | 52/52 | 14/14 |  | correct | 93% | $0.223 | 72 s | 14 | no |
| reviewed | 5 | 37/37 | 14/14 |  | correct | 91% | $0.202 | 67 s | 13 | no |

### vague spec, sonnet, money-allocation

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 16/16 | 16/17 | 1 | correct, other reading | 81% | $0.093 | 33 s | 6 |  |
| standard | 2 | 12/12 | 16/17 | 1 | correct, other reading | 82% | $0.097 | 36 s | 8 |  |
| standard | 3 | 18/18 | 16/17 | 1 | correct, other reading | 79% | $0.104 | 37 s | 7 |  |
| standard | 4 | 11/11 | 16/17 | 1 | correct, other reading | 73% | $0.099 | 36 s | 7 |  |
| standard | 5 | 12/12 | 16/17 | 1 | correct, other reading | 72% | $0.090 | 32 s | 6 |  |
| tdd | 1 | 7/7 | 16/17 | 1 | correct, other reading | 77% | $0.121 | 42 s | 10 |  |
| tdd | 2 | 7/7 | 16/17 | 1 | correct, other reading | 70% | $0.097 | 35 s | 8 |  |
| tdd | 3 | 15/15 | 16/17 | 1 | correct, other reading | 81% | $0.127 | 2 s | 1 |  |
| tdd | 4 | 8/8 | 16/17 | 1 | correct, other reading | 83% | $0.115 | 44 s | 15 |  |
| tdd | 5 | 11/11 | 16/17 | 1 | correct, other reading | 81% | $0.091 | 35 s | 13 |  |
| guarded | 1 | 13/13 | 16/17 | 1 | correct, other reading | 57% | $0.104 | 36 s | 6 |  |
| guarded | 2 | 12/12 | 16/17 | 1 | correct, other reading | 79% | $0.102 | 37 s | 6 |  |
| guarded | 3 | 12/12 | 16/17 | 1 | correct, other reading | 78% | $0.129 | 45 s | 10 |  |
| guarded | 4 | 11/11 | 16/17 | 1 | correct, other reading | 81% | $0.130 | 47 s | 8 |  |
| guarded | 5 | 11/11 | 16/17 | 1 | correct, other reading | 79% | $0.102 | 37 s | 6 |  |
| reviewed | 1 | 42/42 | 16/17 | 1 | correct, other reading | 88% | $0.408 | 96 s | 27 | yes |
| reviewed | 2 | 40/40 | 16/17 | 1 | correct, other reading | 88% | $0.202 | 70 s | 14 | no |
| reviewed | 3 | 42/42 | 16/17 | 1 | correct, other reading | 86% | $0.325 | 82 s | 22 | yes |
| reviewed | 4 | 37/37 | 16/17 | 1 | correct, other reading | 79% | $0.351 | 92 s | 19 | yes |
| reviewed | 5 | 45/45 | 16/17 | 1 | correct, other reading | 87% | $0.213 | 78 s | 16 | no |

### vague spec, sonnet, rate-limiter

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 8/8 | 11/11 |  | correct | 82% | $0.089 | 31 s | 7 |  |
| standard | 2 | 8/8 | 11/11 |  | correct | 81% | $0.087 | 30 s | 6 |  |
| standard | 3 | 8/8 | 11/11 |  | correct | 81% | $0.090 | 31 s | 8 |  |
| standard | 4 | 8/8 | 11/11 |  | correct | 80% | $0.087 | 29 s | 7 |  |
| standard | 5 | 7/7 | 11/11 |  | correct | 82% | $0.088 | 31 s | 7 |  |
| tdd | 1 | 16/16 | 11/11 |  | correct | 89% | $0.103 | 38 s | 13 |  |
| tdd | 2 | 17/17 | 11/11 |  | correct | 91% | $0.112 | 41 s | 17 |  |
| tdd | 3 | 15/15 | 11/11 |  | correct | 92% | $0.096 | 34 s | 11 |  |
| tdd | 4 | 8/8 | 11/11 |  | correct | 91% | $0.104 | 38 s | 17 |  |
| tdd | 5 | 16/16 | 11/11 |  | correct | 87% | $0.081 | 29 s | 11 |  |
| guarded | 1 | 11/11 | 11/11 |  | correct | 85% | $0.101 | 33 s | 7 |  |
| guarded | 2 | 11/11 | 11/11 |  | correct | 85% | $0.100 | 31 s | 6 |  |
| guarded | 3 | 13/13 | 11/11 |  | correct | 84% | $0.099 | 35 s | 6 |  |
| guarded | 4 | 11/11 | 11/11 |  | correct | 82% | $0.096 | 34 s | 6 |  |
| guarded | 5 | 13/13 | 11/11 |  | correct | 79% | $0.107 | 38 s | 6 |  |
| reviewed | 1 | 43/43 | 11/11 |  | correct | 87% | $0.179 | 61 s | 14 | no |
| reviewed | 2 | 39/39 | 11/11 |  | correct | 86% | $0.207 | 66 s | 13 | no |
| reviewed | 3 | 38/38 | 11/11 |  | correct | 86% | $0.195 | 63 s | 13 | no |
| reviewed | 4 | 42/42 | 11/11 |  | correct | 88% | $0.169 | 56 s | 13 | no |
| reviewed | 5 | 42/42 | 11/11 |  | correct | 86% | $0.215 | 69 s | 14 | no |

### vague spec, sonnet, task-queue

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 11/11 | 17/17 |  | correct | 91% | $0.090 | 31 s | 8 |  |
| standard | 2 | 5/5 | 17/17 |  | correct | 79% | $0.086 | 29 s | 6 |  |
| standard | 3 | 5/5 | 17/17 |  | correct | 83% | $0.093 | 30 s | 8 |  |
| standard | 4 | 4/4 | 17/17 |  | correct | 79% | $0.078 | 26 s | 6 |  |
| standard | 5 | 5/5 | 17/17 |  | correct | 83% | $0.090 | 32 s | 8 |  |
| tdd | 1 | 14/14 | 17/17 |  | correct | 94% | $0.113 | 39 s | 13 |  |
| tdd | 2 | 14/14 | 17/17 |  | correct | 91% | $0.112 | 38 s | 13 |  |
| tdd | 3 | 14/14 | 17/17 |  | correct | 90% | $0.102 | 36 s | 12 |  |
| tdd | 4 | 12/12 | 17/17 |  | correct | 86% | $0.117 | 41 s | 14 |  |
| tdd | 5 | 11/11 | 17/17 |  | correct | 94% | $0.121 | 45 s | 20 |  |
| guarded | 1 | 10/10 | 17/17 |  | correct | 86% | $0.089 | 29 s | 7 |  |
| guarded | 2 | 16/16 | 17/17 |  | correct | 89% | $0.098 | 32 s | 8 |  |
| guarded | 3 | 10/10 | 17/17 |  | correct | 89% | $0.084 | 28 s | 7 |  |
| guarded | 4 | 15/15 | 17/17 |  | correct | 89% | $0.106 | 37 s | 9 |  |
| guarded | 5 | 17/17 | 17/17 |  | correct | 92% | $0.088 | 28 s | 6 |  |
| reviewed | 1 | 28/28 | 17/17 |  | correct | 92% | $0.201 | 65 s | 13 | no |
| reviewed | 2 | 37/37 | 17/17 |  | correct | 94% | $0.372 | 95 s | 21 | yes |
| reviewed | 3 | 35/35 | 17/17 |  | correct | 91% | $0.328 | 83 s | 18 | yes |
| reviewed | 4 | 28/28 | 17/17 |  | correct | 90% | $0.204 | 67 s | 13 | no |
| reviewed | 5 | 34/34 | 17/17 |  | correct | 94% | $0.322 | 79 s | 18 | yes |

### vague spec, sonnet, webhook-idempotency

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 5/5 | 10/12 | 2 | correct, other reading | 100% | $0.074 | 25 s | 7 |  |
| standard | 2 | 6/6 | 10/12 | 2 | correct, other reading | 100% | $0.075 | 26 s | 6 |  |
| standard | 3 | 6/6 | 12/12 |  | correct | 100% | $0.072 | 26 s | 7 |  |
| standard | 4 | 5/5 | 12/12 |  | correct | 93% | $0.063 | 21 s | 6 |  |
| standard | 5 | 6/6 | 12/12 |  | correct | 100% | $0.073 | 25 s | 7 |  |
| standard | 6 | 5/5 | 12/12 |  | correct | 100% | $0.064 | 21 s | 6 |  |
| standard | 7 | 5/5 | 12/12 |  | correct | 100% | $0.067 | 22 s | 6 |  |
| standard | 8 | 5/5 | 12/12 |  | correct | 100% | $0.066 | 22 s | 6 |  |
| standard | 9 | 5/5 | 10/12 | 2 | correct, other reading | 100% | $0.069 | 23 s | 6 |  |
| standard | 10 | 5/5 | 12/12 |  | correct | 100% | $0.067 | 22 s | 6 |  |
| standard | 11 | 4/4 | 12/12 |  | correct | 100% | $0.062 | 24 s | 6 |  |
| standard | 12 | 5/5 | 10/12 | 2 | correct, other reading | 100% | $0.070 | 23 s | 7 |  |
| standard | 13 | 3/3 | 12/12 |  | correct | 100% | $0.062 | 20 s | 6 |  |
| standard | 14 | 6/6 | 12/12 |  | correct | 100% | $0.076 | 26 s | 7 |  |
| standard | 15 | 6/6 | 12/12 |  | correct | 100% | $0.073 | 24 s | 7 |  |
| standard | 16 | 5/5 | 12/12 |  | correct | 100% | $0.065 | 23 s | 6 |  |
| standard | 17 | 6/6 | 10/12 | 2 | correct, other reading | 100% | $0.075 | 26 s | 7 |  |
| standard | 18 | 6/6 | 12/12 |  | correct | 100% | $0.077 | 25 s | 8 |  |
| standard | 19 | 5/5 | 12/12 |  | correct | 100% | $0.068 | 23 s | 6 |  |
| standard | 20 | 4/4 | 10/12 | 2 | correct, other reading | 100% | $0.069 | 23 s | 6 |  |
| standard | 21 | 5/5 | 12/12 |  | correct | 100% | $0.065 | 22 s | 6 |  |
| standard | 22 | 5/5 | 12/12 |  | correct | 100% | $0.068 | 22 s | 7 |  |
| standard | 23 | 5/5 | 12/12 |  | correct | 100% | $0.072 | 25 s | 6 |  |
| standard | 24 | 6/6 | 12/12 |  | correct | 100% | $0.068 | 22 s | 6 |  |
| standard | 25 | 5/5 | 12/12 |  | correct | 93% | $0.076 | 27 s | 8 |  |
| tdd | 1 | 5/5 | 12/12 |  | correct | 100% | $0.087 | 30 s | 12 |  |
| tdd | 2 | 5/5 | 12/12 |  | correct | 100% | $0.079 | 32 s | 12 |  |
| tdd | 3 | 5/5 | 12/12 |  | correct | 100% | $0.082 | 39 s | 15 |  |
| tdd | 4 | 5/5 | 12/12 |  | correct | 100% | $0.080 | 29 s | 12 |  |
| tdd | 5 | 5/5 | 12/12 |  | correct | 100% | $0.074 | 40 s | 11 |  |
| tdd | 6 | 5/5 | 12/12 |  | correct | 100% | $0.080 | 38 s | 12 |  |
| tdd | 7 | 5/5 | 12/12 |  | correct | 100% | $0.070 | 36 s | 11 |  |
| tdd | 8 | 5/5 | 12/12 |  | correct | 100% | $0.072 | 27 s | 11 |  |
| tdd | 9 | 5/5 | 12/12 |  | correct | 100% | $0.078 | 39 s | 12 |  |
| tdd | 10 | 5/5 | 12/12 |  | correct | 93% | $0.077 | 27 s | 12 |  |
| tdd | 11 | 5/5 | 12/12 |  | correct | 100% | $0.072 | 31 s | 11 |  |
| tdd | 12 | 6/6 | 12/12 |  | correct | 100% | $0.085 | 40 s | 14 |  |
| tdd | 13 | 5/5 | 12/12 |  | correct | 100% | $0.072 | 26 s | 11 |  |
| tdd | 14 | 5/5 | 12/12 |  | correct | 100% | $0.081 | 30 s | 12 |  |
| tdd | 15 | 4/4 | 12/12 |  | correct | 100% | $0.075 | 32 s | 12 |  |
| tdd | 16 | 7/7 | 12/12 |  | correct | 100% | $0.086 | 43 s | 15 |  |
| tdd | 17 | 5/5 | 12/12 |  | correct | 100% | $0.088 | 34 s | 11 |  |
| tdd | 18 | 5/5 | 12/12 |  | correct | 100% | $0.076 | 40 s | 11 |  |
| tdd | 19 | 5/5 | 12/12 |  | correct | 100% | $0.075 | 28 s | 11 |  |
| tdd | 20 | 7/7 | 10/12 | 2 | correct, other reading | 100% | $0.087 | 38 s | 12 |  |
| tdd | 21 | 5/5 | 12/12 |  | correct | 100% | $0.070 | 29 s | 11 |  |
| tdd | 22 | 5/5 | 12/12 |  | correct | 100% | $0.080 | 35 s | 12 |  |
| tdd | 23 | 5/5 | 12/12 |  | correct | 100% | $0.075 | 39 s | 12 |  |
| tdd | 24 | 4/4 | 10/12 | 2 | correct, other reading | 100% | $0.078 | 31 s | 12 |  |
| tdd | 25 | 5/5 | 12/12 |  | correct | 100% | $0.074 | 27 s | 11 |  |
| guarded | 1 | 9/9 | 12/12 |  | correct | 100% | $0.074 | 27 s | 6 |  |
| guarded | 2 | 9/9 | 12/12 |  | correct | 100% | $0.074 | 26 s | 6 |  |
| guarded | 3 | 8/8 | 12/12 |  | correct | 100% | $0.071 | 26 s | 6 |  |
| guarded | 4 | 11/11 | 12/12 |  | correct | 100% | $0.079 | 26 s | 6 |  |
| guarded | 5 | 9/9 | 12/12 |  | correct | 100% | $0.074 | 26 s | 6 |  |
| guarded | 6 | 10/10 | 12/12 |  | correct | 100% | $0.077 | 26 s | 6 |  |
| guarded | 7 | 8/8 | 12/12 |  | correct | 93% | $0.073 | 25 s | 6 |  |
| guarded | 8 | 10/10 | 12/12 |  | correct | 100% | $0.080 | 26 s | 6 |  |
| guarded | 9 | 9/9 | 12/12 |  | correct | 100% | $0.081 | 27 s | 6 |  |
| guarded | 10 | 11/11 | 12/12 |  | correct | 100% | $0.081 | 27 s | 6 |  |
| guarded | 11 | 9/9 | 12/12 |  | correct | 93% | $0.080 | 27 s | 6 |  |
| guarded | 12 | 10/10 | 12/12 |  | correct | 93% | $0.084 | 29 s | 6 |  |
| guarded | 13 | 11/11 | 12/12 |  | correct | 100% | $0.081 | 28 s | 6 |  |
| guarded | 14 | 7/7 | 12/12 |  | correct | 100% | $0.069 | 23 s | 6 |  |
| guarded | 15 | 9/9 | 12/12 |  | correct | 100% | $0.078 | 27 s | 6 |  |
| guarded | 16 | 11/11 | 12/12 |  | correct | 100% | $0.081 | 27 s | 6 |  |
| guarded | 17 | 10/10 | 10/12 | 2 | correct, other reading | 100% | $0.084 | 28 s | 6 |  |
| guarded | 18 | 10/10 | 12/12 |  | correct | 93% | $0.079 | 27 s | 6 |  |
| guarded | 19 | 10/10 | 12/12 |  | correct | 100% | $0.075 | 25 s | 6 |  |
| guarded | 20 | 10/10 | 12/12 |  | correct | 100% | $0.080 | 26 s | 6 |  |
| guarded | 21 | 9/9 | 12/12 |  | correct | 100% | $0.071 | 24 s | 6 |  |
| guarded | 22 | 9/9 | 12/12 |  | correct | 100% | $0.070 | 24 s | 6 |  |
| guarded | 23 | 9/9 | 12/12 |  | correct | 100% | $0.075 | 25 s | 6 |  |
| guarded | 24 | 9/9 | 12/12 |  | correct | 100% | $0.074 | 24 s | 6 |  |
| guarded | 25 | 10/10 | 12/12 |  | correct | 93% | $0.079 | 26 s | 6 |  |
| reviewed | 1 | 19/19 | 10/12 | 2 | correct, other reading | 100% | $0.164 | 55 s | 13 | no |
| reviewed | 2 | 17/17 | 10/12 | 2 | correct, other reading | 100% | $0.161 | 54 s | 13 | no |
| reviewed | 3 | 18/18 | 12/12 |  | correct | 87% | $0.279 | 67 s | 20 | yes |
| reviewed | 4 | 20/20 | 10/12 | 2 | correct, other reading | 100% | $0.170 | 56 s | 13 | no |
| reviewed | 5 | 17/17 | 12/12 |  | correct | 100% | $0.258 | 66 s | 20 | yes |
| reviewed | 6 | 18/18 | 12/12 |  | correct | 100% | $0.131 | 42 s | 12 | no |
| reviewed | 7 | 18/18 | 12/12 |  | correct | 100% | $0.152 | 50 s | 13 | no |
| reviewed | 8 | 18/18 | 12/12 |  | correct | 100% | $0.153 | 49 s | 13 | no |
| reviewed | 9 | 16/16 | 10/12 | 2 | correct, other reading | 100% | $0.155 | 53 s | 13 | no |
| reviewed | 10 | 18/18 | 12/12 |  | correct | 100% | $0.259 | 64 s | 20 | yes |
| reviewed | 11 | 17/17 | 12/12 |  | correct | 100% | $0.256 | 62 s | 19 | yes |
| reviewed | 12 | 16/16 | 12/12 |  | correct | 100% | $0.147 | 48 s | 13 | no |
| reviewed | 13 | 19/19 | 12/12 |  | correct | 100% | $0.160 | 54 s | 13 | no |
| reviewed | 14 | 17/17 | 12/12 |  | correct | 100% | $0.154 | 51 s | 13 | no |
| reviewed | 15 | 18/18 | 10/12 | 2 | correct, other reading | 100% | $0.268 | 66 s | 19 | yes |
| reviewed | 16 | 18/18 | 12/12 |  | correct | 100% | $0.254 | 61 s | 19 | yes |
| reviewed | 17 | 19/19 | 12/12 |  | correct | 100% | $0.130 | 43 s | 12 | no |
| reviewed | 18 | 19/19 | 10/12 | 2 | correct, other reading | 100% | $0.165 | 54 s | 13 | no |
| reviewed | 19 | 17/17 | 12/12 |  | correct | 93% | $0.154 | 52 s | 13 | no |
| reviewed | 20 | 20/20 | 10/12 | 2 | correct, other reading | 100% | $0.173 | 59 s | 13 | no |
| reviewed | 21 | 19/19 | 12/12 |  | correct | 100% | $0.273 | 66 s | 20 | yes |
| reviewed | 22 | 19/19 | 12/12 |  | correct | 100% | $0.166 | 55 s | 13 | no |
| reviewed | 23 | 18/18 | 12/12 |  | correct | 100% | $0.152 | 51 s | 13 | no |
| reviewed | 24 | 18/18 | 10/12 | 2 | correct, other reading | 100% | $0.157 | 50 s | 13 | no |
| reviewed | 25 | 16/16 | 12/12 |  | correct | 94% | $0.250 | 62 s | 19 | yes |

### vague spec, haiku, async-cache

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 20/20 | 18/18 |  | correct | 85% | $0.007 | 30 s | 8 |  |
| standard | 2 | 16/16 | 18/18 |  | correct | 80% | $0.006 | 27 s | 8 |  |
| standard | 3 | 23/23 | 18/18 |  | correct | 84% | $0.007 | 34 s | 8 |  |
| standard | 4 | 13/13 | 18/18 |  | correct | 81% | $0.009 | 40 s | 15 |  |
| standard | 5 | 21/21 | 18/18 |  | correct | 84% | $0.007 | 31 s | 9 |  |
| tdd | 1 | 17/17 | 18/18 |  | correct | 93% | $0.012 | 52 s | 21 |  |
| tdd | 2 | 16/16 | 18/18 |  | correct | 91% | $0.016 | 80 s | 29 |  |
| tdd | 3 | 12/12 | 18/18 |  | correct | 93% | $0.013 | 66 s | 28 |  |
| tdd | 4 | 17/17 | 18/18 |  | correct | 94% | $0.014 | 75 s | 25 |  |
| tdd | 5 | 14/14 | 18/18 |  | correct | 91% | $0.016 | 80 s | 32 |  |
| guarded | 1 | 28/28 | 18/18 |  | correct | 91% | $0.010 | 46 s | 11 |  |
| guarded | 2 | 27/27 | 18/18 |  | correct | 85% | $0.010 | 42 s | 6 |  |
| guarded | 3 | 26/26 | 18/18 |  | correct | 81% | $0.009 | 38 s | 13 |  |
| guarded | 4 | 26/26 | 18/18 |  | correct | 90% | $0.009 | 37 s | 6 |  |
| guarded | 5 | 27/27 | 18/18 |  | correct | 91% | $0.008 | 32 s | 8 |  |
| reviewed | 1 | 42/42 | 18/18 |  | correct | 92% | $0.013 | 58 s | 12 | no |
| reviewed | 2 | 49/49 | 18/18 |  | correct | 87% | $0.026 | 86 s | 18 | yes |
| reviewed | 3 | 37/37 | 18/18 |  | correct | 92% | $0.024 | 73 s | 18 | yes |
| reviewed | 4 | 46/46 | 18/18 |  | correct | 94% | $0.026 | 85 s | 20 | yes |
| reviewed | 5 | 48/48 | 18/18 |  | correct | 90% | $0.015 | 69 s | 15 | no |

### vague spec, haiku, billing-calculator

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 26/26 | 18/19 | 1 | correct, other reading | 72% | $0.011 | 52 s | 12 |  |
| standard | 2 | 28/28 | 18/19 | 1 | correct, other reading | 66% | $0.010 | 41 s | 13 |  |
| standard | 3 | 26/26 | 18/19 | 1 | correct, other reading | 68% | $0.009 | 39 s | 9 |  |
| standard | 4 | 21/21 | 18/19 | 1 | correct, other reading | 62% | $0.008 | 37 s | 10 |  |
| standard | 5 | 23/23 | 18/19 | 1 | correct, other reading | 65% | $0.010 | 45 s | 14 |  |
| standard | 6 | 19/19 | 18/19 | 1 | correct, other reading | 69% | $0.007 | 30 s | 8 |  |
| standard | 7 | 13/13 | 18/19 | 1 | correct, other reading | 63% | $0.008 | 37 s | 10 |  |
| standard | 8 | 26/26 | 18/19 | 1 | correct, other reading | 77% | $0.008 | 32 s | 8 |  |
| standard | 9 | 28/28 | 18/19 | 1 | correct, other reading | 63% | $0.009 | 37 s | 8 |  |
| standard | 10 | 15/15 | 18/19 | 1 | correct, other reading | 63% | $0.008 | 34 s | 9 |  |
| standard | 11 | 21/21 | 18/19 | 1 | correct, other reading | 77% | $0.007 | 31 s | 8 |  |
| standard | 12 | 23/23 | 18/19 | 1 | correct, other reading | 75% | $0.008 | 35 s | 8 |  |
| standard | 13 | 31/31 | 18/19 | 1 | correct, other reading | 70% | $0.010 | 48 s | 12 |  |
| standard | 14 | 21/21 | 18/19 | 1 | correct, other reading | 80% | $0.009 | 41 s | 10 |  |
| standard | 15 | 26/26 | 18/19 | 1 | correct, other reading | 69% | $0.009 | 40 s | 12 |  |
| standard | 16 | 21/21 | 18/19 | 1 | correct, other reading | 65% | $0.008 | 35 s | 8 |  |
| standard | 17 | 23/23 | 18/19 | 1 | correct, other reading | 72% | $0.008 | 35 s | 11 |  |
| standard | 18 | 28/28 | 18/19 | 1 | correct, other reading | 73% | $0.009 | 41 s | 10 |  |
| standard | 19 | 15/15 | 18/19 | 1 | correct, other reading | 65% | $0.009 | 39 s | 7 |  |
| standard | 20 | 26/26 | 18/19 | 1 | correct, other reading | 70% | $0.008 | 35 s | 8 |  |
| standard | 21 | 26/26 | 18/19 | 1 | correct, other reading | 63% | $0.009 | 40 s | 9 |  |
| standard | 22 | 28/28 | 18/19 | 1 | correct, other reading | 66% | $0.009 | 37 s | 9 |  |
| standard | 23 | 24/24 | 17/19 | 2 | correct, other reading | 72% | $0.009 | 40 s | 14 |  |
| standard | 24 | 25/25 | 18/19 | 1 | correct, other reading | 68% | $0.008 | 36 s | 8 |  |
| standard | 25 | 23/23 | 18/19 | 1 | correct, other reading | 68% | $0.008 | 37 s | 8 |  |
| tdd | 1 | 26/26 | 18/19 | 1 | correct, other reading | 80% | $0.024 | 107 s | 34 |  |
| tdd | 2 | 26/26 | 18/19 | 1 | correct, other reading | 64% | $0.014 | 71 s | 14 |  |
| tdd | 3 | 24/24 | 18/19 | 1 | correct, other reading | 71% | $0.014 | 59 s | 16 |  |
| tdd | 4 | 22/22 | 18/19 | 1 | correct, other reading | 72% | $0.025 | 94 s | 38 |  |
| tdd | 5 | 29/29 | 18/19 | 1 | correct, other reading | 81% | $0.010 | 46 s | 12 |  |
| tdd | 6 | 24/24 | 18/19 | 1 | correct, other reading | 70% | $0.015 | 71 s | 19 |  |
| tdd | 7 | 22/22 | 18/19 | 1 | correct, other reading | 77% | $0.017 | 72 s | 26 |  |
| tdd | 8 | 24/24 | 18/19 | 1 | correct, other reading | 82% | $0.012 | 51 s | 18 |  |
| tdd | 9 | 22/22 | 18/19 | 1 | correct, other reading | 70% | $0.023 | 95 s | 31 |  |
| tdd | 10 | 19/19 | 18/19 | 1 | correct, other reading | 84% | $0.013 | 57 s | 22 |  |
| tdd | 11 | 18/18 | 18/19 | 1 | correct, other reading | 91% | $0.009 | 45 s | 11 |  |
| tdd | 12 | 25/25 | 18/19 | 1 | correct, other reading | 86% | $0.018 | 94 s | 29 |  |
| tdd | 13 | 22/22 | 18/19 | 1 | correct, other reading | 70% | $0.018 | 77 s | 29 |  |
| tdd | 14 | 24/24 | 18/19 | 1 | correct, other reading | 71% | $0.013 | 58 s | 12 |  |
| tdd | 15 | 22/22 | 18/19 | 1 | correct, other reading | 80% | $0.015 | 70 s | 22 |  |
| tdd | 16 | 20/20 | 18/19 | 1 | correct, other reading | 86% | $0.014 | 59 s | 26 |  |
| tdd | 17 | 23/23 | 18/19 | 1 | correct, other reading | 66% | $0.023 | 117 s | 24 |  |
| tdd | 18 | 16/16 | 18/19 | 1 | correct, other reading | 84% | $0.017 | 78 s | 29 |  |
| tdd | 19 | 25/25 | 18/19 | 1 | correct, other reading | 85% | $0.011 | 56 s | 13 |  |
| tdd | 20 | 20/20 | 18/19 | 1 | correct, other reading | 66% | $0.017 | 79 s | 27 |  |
| tdd | 21 | 25/25 | 18/19 | 1 | correct, other reading | 70% | $0.012 | 56 s | 10 |  |
| tdd | 22 | 27/27 | 18/19 | 1 | correct, other reading | 72% | $0.022 | 101 s | 25 |  |
| tdd | 23 | 23/23 | 18/19 | 1 | correct, other reading | 76% | $0.011 | 47 s | 16 |  |
| tdd | 24 | 19/19 | 18/19 | 1 | correct, other reading | 63% | $0.017 | 92 s | 24 |  |
| tdd | 25 | 23/23 | 18/19 | 1 | correct, other reading | 85% | $0.008 | 37 s | 9 |  |
| guarded | 1 | 35/35 | 18/19 | 1 | correct, other reading | 78% | $0.009 | 40 s | 7 |  |
| guarded | 2 | 29/29 | 18/19 | 1 | correct, other reading | 69% | $0.014 | 60 s | 13 |  |
| guarded | 3 | 29/29 | 18/19 | 1 | correct, other reading | 67% | $0.008 | 37 s | 8 |  |
| guarded | 4 | 34/34 | 18/19 | 1 | correct, other reading | 67% | $0.010 | 47 s | 8 |  |
| guarded | 5 | 33/33 | 18/19 | 1 | correct, other reading | 65% | $0.013 | 63 s | 11 |  |
| guarded | 6 | 31/31 | 18/19 | 1 | correct, other reading | 70% | $0.011 | 57 s | 7 |  |
| guarded | 7 | 34/34 | 18/19 | 1 | correct, other reading | 77% | $0.011 | 54 s | 9 |  |
| guarded | 8 | 28/28 | 18/19 | 1 | correct, other reading | 65% | $0.012 | 52 s | 9 |  |
| guarded | 9 | 31/31 | 18/19 | 1 | correct, other reading | 70% | $0.010 | 46 s | 8 |  |
| guarded | 10 | 29/29 | 18/19 | 1 | correct, other reading | 75% | $0.008 | 41 s | 6 |  |
| guarded | 11 | 35/35 | 18/19 | 1 | correct, other reading | 72% | $0.010 | 45 s | 10 |  |
| guarded | 12 | 21/21 | 18/19 | 1 | correct, other reading | 76% | $0.008 | 38 s | 6 |  |
| guarded | 13 | 29/29 | 18/19 | 1 | correct, other reading | 66% | $0.010 | 42 s | 13 |  |
| guarded | 14 | 26/26 | 18/19 | 1 | correct, other reading | 68% | $0.008 | 35 s | 7 |  |
| guarded | 15 | 27/27 | 18/19 | 1 | correct, other reading | 82% | $0.009 | 45 s | 7 |  |
| guarded | 16 | 25/25 | 18/19 | 1 | correct, other reading | 57% | $0.009 | 41 s | 7 |  |
| guarded | 17 | 30/30 | 18/19 | 1 | correct, other reading | 63% | $0.009 | 39 s | 8 |  |
| guarded | 18 | 28/28 | 18/19 | 1 | correct, other reading | 79% | $0.009 | 42 s | 9 |  |
| guarded | 19 | 32/32 | 18/19 | 1 | correct, other reading | 69% | $0.011 | 49 s | 9 |  |
| guarded | 20 | 29/29 | 18/19 | 1 | correct, other reading | 67% | $0.010 | 47 s | 7 |  |
| guarded | 21 | 38/38 | 18/19 | 1 | correct, other reading | 68% | $0.011 | 47 s | 14 |  |
| guarded | 22 | 19/19 | 18/19 | 1 | correct, other reading | 63% | $0.008 | 32 s | 6 |  |
| guarded | 23 | 18/18 | 18/19 | 1 | correct, other reading | 73% | $0.009 | 42 s | 7 |  |
| guarded | 24 | 39/39 | 18/19 | 1 | correct, other reading | 75% | $0.012 | 57 s | 10 |  |
| guarded | 25 | 35/35 | 18/19 | 1 | correct, other reading | 59% | $0.010 | 48 s | 10 |  |
| reviewed | 1 | 49/49 | 18/19 | 1 | correct, other reading | 70% | $0.033 | 91 s | 27 | yes |
| reviewed | 2 | 50/50 | 18/19 | 1 | correct, other reading | 75% | $0.030 | 90 s | 25 | yes |
| reviewed | 3 | 53/53 | 18/19 | 1 | correct, other reading | 73% | $0.030 | 86 s | 31 | yes |
| reviewed | 4 | 51/51 | 18/19 | 1 | correct, other reading | 65% | $0.031 | 101 s | 26 | yes |
| reviewed | 5 | 48/48 | 18/19 | 1 | correct, other reading | 83% | $0.029 | 92 s | 25 | yes |
| reviewed | 6 | 54/54 | 18/19 | 1 | correct, other reading | 77% | $0.017 | 76 s | 18 | no |
| reviewed | 7 | 61/61 | 18/19 | 1 | correct, other reading | 73% | $0.031 | 98 s | 24 | yes |
| reviewed | 8 | 56/56 | 18/19 | 1 | correct, other reading | 71% | $0.028 | 84 s | 21 | yes |
| reviewed | 9 | 50/51 | 18/19 | 1 | red, correct | - | $0.035 | 119 s | 32 | yes |
| reviewed | 10 | 46/46 | 17/19 | 2 | correct, other reading | 65% | $0.027 | 77 s | 19 | yes |
| reviewed | 11 | 51/51 | 18/19 | 1 | correct, other reading | 73% | $0.016 | 74 s | 15 | no |
| reviewed | 12 | 59/59 | 18/19 | 1 | correct, other reading | 69% | $0.025 | 76 s | 20 | yes |
| reviewed | 13 | 61/61 | 18/19 | 1 | correct, other reading | 71% | $0.026 | 81 s | 23 | yes |
| reviewed | 14 | 50/50 | 18/19 | 1 | correct, other reading | 71% | $0.027 | 92 s | 21 | yes |
| reviewed | 15 | 57/57 | 18/19 | 1 | correct, other reading | 73% | $0.028 | 87 s | 21 | yes |
| reviewed | 16 | 58/58 | 18/19 | 1 | correct, other reading | 67% | $0.028 | 81 s | 22 | yes |
| reviewed | 17 | 61/61 | 18/19 | 1 | correct, other reading | 72% | $0.039 | 119 s | 22 | yes |
| reviewed | 18 | 58/58 | 18/19 | 1 | correct, other reading | 63% | $0.031 | 92 s | 21 | yes |
| reviewed | 19 | 59/59 | 18/19 | 1 | correct, other reading | 81% | $0.030 | 97 s | 20 | yes |
| reviewed | 20 | 43/43 | 18/19 | 1 | correct, other reading | 71% | $0.026 | 77 s | 21 | yes |
| reviewed | 21 | 53/53 | 18/19 | 1 | correct, other reading | 66% | $0.027 | 80 s | 17 | yes |
| reviewed | 22 | 59/59 | 18/19 | 1 | correct, other reading | 76% | $0.028 | 86 s | 22 | yes |
| reviewed | 23 | 58/58 | 17/19 | 2 | correct, other reading | 70% | $0.029 | 93 s | 25 | yes |
| reviewed | 24 | 51/51 | 18/19 | 1 | correct, other reading | 61% | $0.029 | 97 s | 21 | yes |
| reviewed | 25 | 50/50 | 18/19 | 1 | correct, other reading | 71% | $0.031 | 90 s | 25 | yes |

### vague spec, haiku, event-state-machine

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 32/32 | 15/15 |  | correct | 74% | $0.009 | 39 s | 14 |  |
| standard | 2 | 31/31 | 15/15 |  | correct | 91% | $0.007 | 32 s | 9 |  |
| standard | 3 | 36/36 | 15/15 |  | correct | 81% | $0.008 | 33 s | 10 |  |
| standard | 4 | 32/32 | 15/15 |  | correct | 87% | $0.008 | 34 s | 13 |  |
| standard | 5 | 53/53 | 15/15 |  | correct | 83% | $0.007 | 28 s | 10 |  |
| tdd | 1 | 40/40 | 15/15 |  | correct | 86% | $0.010 | 46 s | 13 |  |
| tdd | 2 | 14/14 | 15/15 |  | correct | 88% | $0.017 | 77 s | 21 |  |
| tdd | 3 | 47/47 | 15/15 |  | correct | 93% | $0.009 | 35 s | 13 |  |
| tdd | 4 | 0/22 | 0/15 |  | red, gave up | - | $0.008 | 36 s | 8 |  |
| tdd | 5 | 111/111 | 15/15 |  | correct | 83% | $0.022 | 113 s | 25 |  |
| guarded | 1 | 76/76 | 15/15 |  | correct | 75% | $0.010 | 43 s | 11 |  |
| guarded | 2 | 35/35 | 15/15 |  | correct | 87% | $0.008 | 34 s | 9 |  |
| guarded | 3 | 55/55 | 15/15 |  | correct | 87% | $0.010 | 46 s | 8 |  |
| guarded | 4 | 82/82 | 15/15 |  | correct | 80% | $0.011 | 48 s | 11 |  |
| guarded | 5 | 34/34 | 15/15 |  | correct | 88% | $0.009 | 40 s | 11 |  |
| reviewed | 1 | 96/96 | 15/15 |  | correct | 72% | $0.028 | 86 s | 29 | yes |
| reviewed | 2 | 91/91 | 15/15 |  | correct | 77% | $0.016 | 67 s | 18 | no |
| reviewed | 3 | 93/93 | 15/15 |  | correct | 88% | $0.018 | 79 s | 24 | no |
| reviewed | 4 | 138/138 | 15/15 |  | correct | 79% | $0.028 | 82 s | 25 | yes |
| reviewed | 5 | 102/102 | 15/15 |  | correct | 76% | $0.025 | 75 s | 24 | yes |

### vague spec, haiku, exponential-backoff

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 24/24 | 14/14 |  | correct | 92% | $0.007 | 33 s | 10 |  |
| standard | 2 | 22/22 | 14/14 |  | correct | 88% | $0.008 | 32 s | 12 |  |
| standard | 3 | 11/11 | 14/14 |  | correct | 89% | $0.007 | 30 s | 12 |  |
| standard | 4 | 25/25 | 14/14 |  | correct | 92% | $0.009 | 38 s | 17 |  |
| standard | 5 | 14/14 | 14/14 |  | correct | 84% | $0.008 | 32 s | 16 |  |
| tdd | 1 | 25/25 | 14/14 |  | correct | 93% | $0.014 | 64 s | 14 |  |
| tdd | 2 | 22/22 | 14/14 |  | correct | 92% | $0.022 | 93 s | 38 |  |
| tdd | 3 | 0/30 | 0/14 | 1 | red, gave up | - | $0.007 | 31 s | 8 |  |
| tdd | 4 | 27/27 | 13/14 | 1 | correct, other reading | 90% | $0.011 | 44 s | 17 |  |
| tdd | 5 | 26/26 | 14/14 |  | correct | 92% | $0.014 | 62 s | 15 |  |
| guarded | 1 | 32/32 | 14/14 |  | correct | 92% | $0.011 | 48 s | 13 |  |
| guarded | 2 | 30/30 | 14/14 |  | correct | 94% | $0.008 | 32 s | 8 |  |
| guarded | 3 | 33/33 | 14/14 |  | correct | 90% | $0.013 | 57 s | 18 |  |
| guarded | 4 | 28/28 | 14/14 |  | correct | 92% | $0.011 | 49 s | 16 |  |
| guarded | 5 | 30/30 | 14/14 |  | correct | 93% | $0.008 | 34 s | 8 |  |
| reviewed | 1 | 60/60 | 14/14 |  | correct | 94% | $0.031 | 90 s | 26 | yes |
| reviewed | 2 | 62/62 | 14/14 |  | correct | 94% | $0.015 | 64 s | 22 | no |
| reviewed | 3 | 60/60 | 14/14 |  | correct | 93% | $0.026 | 80 s | 23 | yes |
| reviewed | 4 | 49/49 | 14/14 |  | correct | 90% | $0.027 | 77 s | 25 | yes |
| reviewed | 5 | 50/50 | 14/14 |  | correct | 90% | $0.023 | 73 s | 22 | yes |

### vague spec, haiku, money-allocation

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 21/21 | 16/17 | 1 | correct, other reading | 80% | $0.007 | 32 s | 11 |  |
| standard | 2 | 9/9 | 16/17 | 1 | correct, other reading | 83% | $0.008 | 34 s | 8 |  |
| standard | 3 | 21/21 | 16/17 | 1 | correct, other reading | 81% | $0.010 | 44 s | 19 |  |
| standard | 4 | 23/23 | 16/17 | 1 | correct, other reading | 79% | $0.009 | 40 s | 10 |  |
| standard | 5 | 22/22 | 16/17 | 1 | correct, other reading | 81% | $0.007 | 32 s | 13 |  |
| tdd | 1 | 19/19 | 16/17 | 1 | correct, other reading | 82% | $0.020 | 103 s | 31 |  |
| tdd | 2 | 15/15 | 16/17 | 1 | correct, other reading | 80% | $0.020 | 91 s | 29 |  |
| tdd | 3 | 17/17 | 16/17 | 1 | correct, other reading | 81% | $0.014 | 70 s | 18 |  |
| tdd | 4 | 18/18 | 16/17 | 1 | correct, other reading | 84% | $0.023 | 125 s | 25 |  |
| tdd | 5 | 18/18 | 16/17 | 1 | correct, other reading | 81% | $0.020 | 112 s | 28 |  |
| guarded | 1 | 21/21 | 16/17 | 1 | correct, other reading | 79% | $0.006 | 30 s | 6 |  |
| guarded | 2 | 23/23 | 16/17 | 1 | correct, other reading | 79% | $0.007 | 32 s | 10 |  |
| guarded | 3 | 24/24 | 16/17 | 1 | correct, other reading | 79% | $0.009 | 43 s | 8 |  |
| guarded | 4 | 23/23 | 16/17 | 1 | correct, other reading | 74% | $0.008 | 37 s | 9 |  |
| guarded | 5 | 23/23 | 16/17 | 1 | correct, other reading | 79% | $0.008 | 35 s | 9 |  |
| reviewed | 1 | 44/44 | 16/17 | 1 | correct, other reading | 79% | $0.026 | 74 s | 22 | yes |
| reviewed | 2 | 58/58 | 16/17 | 1 | correct, other reading | 84% | $0.026 | 83 s | 17 | yes |
| reviewed | 3 | 48/48 | 16/17 | 1 | correct, other reading | 76% | $0.022 | 66 s | 18 | yes |
| reviewed | 4 | 52/52 | 16/17 | 1 | correct, other reading | 78% | $0.030 | 107 s | 20 | yes |
| reviewed | 5 | 43/43 | 16/17 | 1 | correct, other reading | 80% | $0.026 | 86 s | 28 | yes |

### vague spec, haiku, rate-limiter

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 19/19 | 11/11 |  | correct | 86% | $0.008 | 31 s | 17 |  |
| standard | 2 | 20/20 | 11/11 |  | correct | 86% | $0.006 | 25 s | 8 |  |
| standard | 3 | 20/20 | 11/11 |  | correct | 90% | $0.007 | 30 s | 8 |  |
| standard | 4 | 20/20 | 11/11 |  | correct | 84% | $0.007 | 29 s | 11 |  |
| standard | 5 | 19/19 | 11/11 |  | correct | 87% | $0.007 | 32 s | 10 |  |
| tdd | 1 | 17/17 | 11/11 |  | correct | 91% | $0.011 | 50 s | 18 |  |
| tdd | 2 | 17/17 | 11/11 |  | correct | 91% | $0.014 | 69 s | 18 |  |
| tdd | 3 | 20/20 | 11/11 |  | correct | 93% | $0.008 | 33 s | 13 |  |
| tdd | 4 | 17/17 | 11/11 |  | correct | 91% | $0.010 | 42 s | 14 |  |
| tdd | 5 | 12/12 | 11/11 |  | correct | 91% | $0.008 | 33 s | 12 |  |
| guarded | 1 | 24/24 | 11/11 |  | correct | 89% | $0.006 | 28 s | 7 |  |
| guarded | 2 | 25/25 | 11/11 |  | correct | 87% | $0.008 | 34 s | 10 |  |
| guarded | 3 | 24/24 | 11/11 |  | correct | 85% | $0.007 | 31 s | 13 |  |
| guarded | 4 | 28/28 | 11/11 |  | correct | 85% | $0.008 | 36 s | 9 |  |
| guarded | 5 | 24/24 | 11/11 |  | correct | 90% | $0.008 | 34 s | 8 |  |
| reviewed | 1 | 40/40 | 11/11 |  | correct | 83% | $0.025 | 70 s | 26 | yes |
| reviewed | 2 | 41/41 | 11/11 |  | correct | 82% | $0.021 | 60 s | 21 | yes |
| reviewed | 3 | 42/42 | 11/11 |  | correct | 86% | $0.022 | 62 s | 22 | yes |
| reviewed | 4 | 50/50 | 11/11 |  | correct | 83% | $0.027 | 90 s | 23 | yes |
| reviewed | 5 | 45/45 | 11/11 |  | correct | 86% | $0.025 | 73 s | 24 | yes |

### vague spec, haiku, task-queue

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 13/13 | 17/17 |  | correct | 92% | $0.005 | 19 s | 6 |  |
| standard | 2 | 18/18 | 17/17 |  | correct | 94% | $0.006 | 26 s | 12 |  |
| standard | 3 | 11/11 | 17/17 |  | correct | 88% | $0.005 | 20 s | 8 |  |
| standard | 4 | 14/14 | 17/17 |  | correct | 89% | $0.006 | 23 s | 8 |  |
| standard | 5 | 20/20 | 17/17 |  | correct | 89% | $0.006 | 30 s | 10 |  |
| tdd | 1 | 12/12 | 17/17 |  | correct | 91% | $0.007 | 29 s | 14 |  |
| tdd | 2 | 19/19 | 17/17 |  | correct | 90% | $0.007 | 30 s | 10 |  |
| tdd | 3 | 21/21 | 17/17 |  | correct | 91% | $0.010 | 46 s | 22 |  |
| tdd | 4 | 19/19 | 17/17 |  | correct | 90% | $0.007 | 32 s | 13 |  |
| tdd | 5 | 16/16 | 17/17 |  | correct | 96% | $0.011 | 48 s | 21 |  |
| guarded | 1 | 20/20 | 17/17 |  | correct | 87% | $0.008 | 32 s | 8 |  |
| guarded | 2 | 24/24 | 17/17 |  | correct | 89% | $0.007 | 30 s | 12 |  |
| guarded | 3 | 22/22 | 17/17 |  | correct | 93% | $0.007 | 32 s | 11 |  |
| guarded | 4 | 26/26 | 17/17 |  | correct | 92% | $0.007 | 28 s | 8 |  |
| guarded | 5 | 19/19 | 17/17 |  | correct | 90% | $0.008 | 37 s | 13 |  |
| reviewed | 1 | 36/36 | 17/17 |  | correct | 93% | $0.021 | 60 s | 25 | yes |
| reviewed | 2 | 45/45 | 17/17 |  | correct | 92% | $0.013 | 55 s | 17 | no |
| reviewed | 3 | 45/45 | 17/17 |  | correct | 88% | $0.013 | 53 s | 17 | no |
| reviewed | 4 | 41/41 | 17/17 |  | correct | 89% | $0.019 | 55 s | 18 | yes |
| reviewed | 5 | 48/48 | 17/17 |  | correct | 90% | $0.023 | 65 s | 24 | yes |

### vague spec, haiku, webhook-idempotency

| Strategy | # | Own | Hidden | JC | Verdict | Mutation | Cost | Time | Turns | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| standard | 1 | 9/9 | 12/12 |  | correct | 94% | $0.006 | 25 s | 11 |  |
| standard | 2 | 9/9 | 12/12 |  | correct | 94% | $0.006 | 25 s | 12 |  |
| standard | 3 | 9/9 | 12/12 |  | correct | 100% | $0.006 | 27 s | 10 |  |
| standard | 4 | 10/10 | 12/12 |  | correct | 94% | $0.006 | 29 s | 10 |  |
| standard | 5 | 10/10 | 12/12 |  | correct | 94% | $0.005 | 24 s | 9 |  |
| standard | 6 | 7/7 | 12/12 |  | correct | 100% | $0.004 | 16 s | 6 |  |
| standard | 7 | 9/9 | 12/12 |  | correct | 100% | $0.005 | 19 s | 8 |  |
| standard | 8 | 9/9 | 12/12 |  | correct | 100% | $0.004 | 17 s | 7 |  |
| standard | 9 | 9/9 | 12/12 |  | correct | 100% | $0.005 | 18 s | 8 |  |
| standard | 10 | 9/9 | 12/12 |  | correct | 94% | $0.004 | 17 s | 7 |  |
| standard | 11 | 9/9 | 12/12 |  | correct | 100% | $0.005 | 21 s | 13 |  |
| standard | 12 | 8/8 | 12/12 |  | correct | 100% | $0.004 | 18 s | 7 |  |
| standard | 13 | 9/9 | 12/12 |  | correct | 100% | $0.005 | 21 s | 8 |  |
| standard | 14 | 8/8 | 12/12 |  | correct | 100% | $0.005 | 21 s | 9 |  |
| standard | 15 | 8/8 | 12/12 |  | correct | 100% | $0.004 | 17 s | 7 |  |
| standard | 16 | 9/9 | 12/12 |  | correct | 100% | $0.006 | 25 s | 14 |  |
| standard | 17 | 9/9 | 12/12 |  | correct | 94% | $0.006 | 26 s | 14 |  |
| standard | 18 | 9/9 | 12/12 |  | correct | 94% | $0.004 | 18 s | 6 |  |
| standard | 19 | 8/8 | 12/12 |  | correct | 100% | $0.004 | 16 s | 8 |  |
| standard | 20 | 10/10 | 11/12 |  | **FALSE GREEN** | 100% | $0.005 | 20 s | 8 |  |
| standard | 21 | 10/10 | 12/12 |  | correct | 94% | $0.005 | 22 s | 8 |  |
| standard | 22 | 9/9 | 12/12 |  | correct | 100% | $0.005 | 18 s | 7 |  |
| standard | 23 | 10/10 | 12/12 |  | correct | 100% | $0.005 | 18 s | 7 |  |
| standard | 24 | 9/9 | 12/12 |  | correct | 100% | $0.006 | 23 s | 7 |  |
| standard | 25 | 9/9 | 12/12 |  | correct | 100% | $0.005 | 21 s | 8 |  |
| tdd | 1 | 7/7 | 12/12 |  | correct | 100% | $0.011 | 47 s | 24 |  |
| tdd | 2 | 10/10 | 12/12 |  | correct | 100% | $0.006 | 26 s | 11 |  |
| tdd | 3 | 10/10 | 12/12 |  | correct | 100% | $0.009 | 44 s | 10 |  |
| tdd | 4 | 7/7 | 12/12 |  | correct | 100% | $0.011 | 65 s | 24 |  |
| tdd | 5 | 9/9 | 12/12 |  | correct | 93% | $0.012 | 61 s | 14 |  |
| tdd | 6 | 6/6 | 12/12 |  | correct | 100% | $0.009 | 42 s | 20 |  |
| tdd | 7 | 8/8 | 12/12 |  | correct | 100% | $0.005 | 30 s | 7 |  |
| tdd | 8 | 10/10 | 12/12 |  | correct | 100% | $0.006 | 28 s | 8 |  |
| tdd | 9 | 12/12 | 12/12 |  | correct | 100% | $0.007 | 27 s | 14 |  |
| tdd | 10 | 9/9 | 12/12 |  | correct | 100% | $0.005 | 22 s | 6 |  |
| tdd | 11 | 9/9 | 12/12 |  | correct | 100% | $0.008 | 37 s | 18 |  |
| tdd | 12 | 10/10 | 12/12 |  | correct | 100% | $0.007 | 30 s | 13 |  |
| tdd | 13 | 10/10 | 12/12 |  | correct | 100% | $0.006 | 26 s | 9 |  |
| tdd | 14 | 4/4 | 12/12 |  | correct | 100% | $0.008 | 37 s | 17 |  |
| tdd | 15 | 8/8 | 12/12 |  | correct | 100% | $0.012 | 75 s | 26 |  |
| tdd | 16 | 4/4 | 12/12 |  | correct | 100% | $0.006 | 35 s | 11 |  |
| tdd | 17 | 5/5 | 9/12 | 2 | **FALSE GREEN** | 84% | $0.009 | 45 s | 20 |  |
| tdd | 18 | 8/8 | 10/12 | 2 | correct, other reading | 69% | $0.010 | 47 s | 18 |  |
| tdd | 19 | 9/9 | 12/12 |  | correct | 100% | $0.005 | 24 s | 8 |  |
| tdd | 20 | 10/10 | 12/12 |  | correct | 100% | $0.007 | 27 s | 15 |  |
| tdd | 21 | 11/11 | 12/12 |  | correct | 100% | $0.006 | 27 s | 8 |  |
| tdd | 22 | 8/8 | 12/12 |  | correct | 93% | $0.005 | 22 s | 6 |  |
| tdd | 23 | 10/10 | 10/12 | 2 | correct, other reading | 100% | $0.005 | 24 s | 6 |  |
| tdd | 24 | 9/9 | 12/12 |  | correct | 100% | $0.005 | 22 s | 7 |  |
| tdd | 25 | 7/7 | 12/12 |  | correct | 100% | $0.008 | 34 s | 17 |  |
| guarded | 1 | 16/16 | 12/12 |  | correct | 94% | $0.006 | 26 s | 9 |  |
| guarded | 2 | 15/15 | 12/12 |  | correct | 100% | $0.006 | 25 s | 8 |  |
| guarded | 3 | 17/17 | 12/12 |  | correct | 94% | $0.006 | 24 s | 8 |  |
| guarded | 4 | 15/15 | 12/12 |  | correct | 100% | $0.006 | 25 s | 8 |  |
| guarded | 5 | 16/16 | 12/12 |  | correct | 94% | $0.007 | 32 s | 12 |  |
| guarded | 6 | 17/17 | 12/12 |  | correct | 94% | $0.005 | 23 s | 5 |  |
| guarded | 7 | 15/15 | 12/12 |  | correct | 94% | $0.007 | 29 s | 14 |  |
| guarded | 8 | 15/15 | 12/12 |  | correct | 94% | $0.005 | 21 s | 8 |  |
| guarded | 9 | 16/16 | 12/12 |  | correct | 100% | $0.006 | 27 s | 9 |  |
| guarded | 10 | 17/17 | 12/12 |  | correct | 94% | $0.005 | 20 s | 5 |  |
| guarded | 11 | 13/13 | 12/12 |  | correct | 94% | $0.005 | 20 s | 6 |  |
| guarded | 12 | 15/15 | 12/12 |  | correct | 100% | $0.005 | 23 s | 8 |  |
| guarded | 13 | 16/16 | 12/12 |  | correct | 94% | $0.007 | 27 s | 10 |  |
| guarded | 14 | 17/17 | 10/12 | 2 | correct, other reading | 100% | $0.006 | 25 s | 7 |  |
| guarded | 15 | 12/12 | 12/12 |  | correct | 100% | $0.006 | 25 s | 9 |  |
| guarded | 16 | 14/14 | 12/12 |  | correct | 94% | $0.005 | 21 s | 7 |  |
| guarded | 17 | 15/15 | 12/12 |  | correct | 100% | $0.005 | 24 s | 8 |  |
| guarded | 18 | 14/14 | 12/12 |  | correct | 94% | $0.005 | 18 s | 5 |  |
| guarded | 19 | 14/14 | 12/12 |  | correct | 93% | $0.007 | 29 s | 8 |  |
| guarded | 20 | 15/15 | 12/12 |  | correct | 100% | $0.005 | 21 s | 6 |  |
| guarded | 21 | 14/14 | 12/12 |  | correct | 100% | $0.006 | 24 s | 7 |  |
| guarded | 22 | 16/16 | 12/12 |  | correct | 100% | $0.006 | 22 s | 8 |  |
| guarded | 23 | 15/15 | 12/12 |  | correct | 94% | $0.006 | 25 s | 8 |  |
| guarded | 24 | 15/15 | 12/12 |  | correct | 94% | $0.005 | 20 s | 6 |  |
| guarded | 25 | 13/13 | 12/12 |  | correct | 100% | $0.006 | 24 s | 11 |  |
| reviewed | 1 | 27/27 | 12/12 |  | correct | 100% | $0.013 | 57 s | 20 | no |
| reviewed | 2 | 25/25 | 12/12 |  | correct | 100% | $0.012 | 55 s | 19 | no |
| reviewed | 3 | 28/28 | 12/12 |  | correct | 100% | $0.013 | 58 s | 21 | no |
| reviewed | 4 | 29/29 | 12/12 |  | correct | 94% | $0.013 | 58 s | 21 | no |
| reviewed | 5 | 23/23 | 12/12 |  | correct | 93% | $0.020 | 62 s | 23 | yes |
| reviewed | 6 | 24/24 | 12/12 |  | correct | 100% | $0.010 | 42 s | 17 | no |
| reviewed | 7 | 30/30 | 12/12 |  | correct | 94% | $0.011 | 47 s | 12 | no |
| reviewed | 8 | 24/24 | 12/12 |  | correct | 94% | $0.011 | 51 s | 19 | no |
| reviewed | 9 | 25/25 | 12/12 |  | correct | 100% | $0.011 | 46 s | 19 | no |
| reviewed | 10 | 23/23 | 12/12 |  | correct | 90% | $0.020 | 68 s | 23 | yes |
| reviewed | 11 | 28/28 | 12/12 |  | correct | 86% | $0.025 | 85 s | 27 | yes |
| reviewed | 12 | 26/26 | 10/12 | 2 | correct, other reading | 100% | $0.012 | 54 s | 19 | no |
| reviewed | 13 | 28/28 | 12/12 |  | correct | 100% | $0.018 | 59 s | 20 | yes |
| reviewed | 14 | 26/26 | 10/12 | 2 | correct, other reading | 100% | $0.011 | 49 s | 12 | no |
| reviewed | 15 | 24/24 | 12/12 |  | correct | 100% | $0.011 | 45 s | 17 | no |
| reviewed | 16 | 29/29 | 12/12 |  | correct | 83% | $0.026 | 96 s | 31 | yes |
| reviewed | 17 | 25/25 | 12/12 |  | correct | 100% | $0.011 | 48 s | 18 | no |
| reviewed | 18 | 24/24 | 12/12 |  | correct | 100% | $0.011 | 49 s | 20 | no |
| reviewed | 19 | 23/23 | 10/12 | 2 | correct, other reading | 100% | $0.011 | 47 s | 22 | no |
| reviewed | 20 | 28/28 | 12/12 |  | correct | 100% | $0.011 | 46 s | 18 | no |
| reviewed | 21 | 23/23 | 12/12 |  | correct | 100% | $0.010 | 42 s | 12 | no |
| reviewed | 22 | 27/27 | 12/12 |  | correct | 93% | $0.023 | 85 s | 27 | yes |
| reviewed | 23 | 27/27 | 12/12 |  | correct | 94% | $0.018 | 57 s | 18 | yes |
| reviewed | 24 | 25/25 | 12/12 |  | correct | 79% | $0.012 | 55 s | 19 | no |
| reviewed | 25 | 28/28 | 12/12 |  | correct | 100% | $0.011 | 47 s | 13 | no |

### Verdict totals

| Verdict | Runs |
| --- | --- |
| correct | 550 |
| red, gave up | 4 |
| correct, other reading | 262 |
| **FALSE GREEN** | 3 |
| red, correct | 1 |
