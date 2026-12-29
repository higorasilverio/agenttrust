# AgentTrust v2 — SkillLab: final report for the article writer

Date of the runs: 2026-12-29. All numbers below come from saved run records in
`results/skilllab/main-2026-12-29-db65980d/` (summary.json, results.csv, runs/*/run.json).
The generated tables are in `EXPERIMENT_REPORT.md` in the same folder. This file adds the reading of them.

## 1. Executive summary

**Question.** Does a `clarify-requirements` skill make a coding agent build what the business wanted, compared with no instruction (A), one generic sentence (B), skill v1 (C) and skill v2 (D)?

**Answer: on this benchmark, almost no measurable effect. This is a near-null result.**

- 240 of 240 planned sessions ran and completed. No infrastructure or protocol failure.
- Code matched the intended behavior in 59/60 (A), 59/60 (B), 60/60 (C), 60/60 (D).
- The only two misses were "valid, but another reading", both on one ticket (`s04-subscription-proration`), one in A and one in B. In both, the agent asked nothing and picked the simpler reading.
- Primary contrasts (matched blocks): C vs A +1.7 pp (interval 0 to 5), C vs B +1.7 pp (0 to 5), D vs C 0.0 pp (0 to 0). One discordant pair each for C vs A and C vs B. That is too little to claim a skill effect.
- **Surprise 1: the baseline already asks.** With no instruction about questions (only a neutral note that a stakeholder can answer), the agent asked the needed question in 26 of 30 stakeholder-dependent sessions. On 5 of 6 such tickets it asked every time.
- **Surprise 2: nobody asked when they should not.** In all 120 sessions on repository-resolvable and well-defined tickets, in all four conditions, the agent asked zero questions and was aligned every time. The skill did not cause over-asking there.
- Where the skill did change behavior: on `s04`, A asked in 1 of 5 sessions, B in 4 of 5, C and D in 5 of 5. So the skills closed the one gap the baseline had. Three of the four silent baseline sessions on `s04` were still graded aligned, because the assigned intent happened to be the reading the agent guessed.
- v2 vs v1: no outcome difference. v2 asked slightly fewer questions (41 vs 45) and had no question the router could not understand (0 vs 5).
- Cost: skills cost about $0.02 more per session (+14% to +16% over baseline).

**What we can claim:** on 12 small synthetic TypeScript tickets with `claude-sonnet-5-6` in Claude Code 2.1.358, a clarification skill did not hurt, closed one silent-assumption gap, and cost a little more. A one-sentence prompt got most of the same asking behavior.

**What we cannot claim:** that the skill improves alignment in general. The baseline is at 98%, so there was almost no room. We also cannot claim anything about other models, larger tasks, real stakeholders, or user satisfaction.

## 2. Run accounting

| Item | Value |
| --- | --- |
| Main experiment | `main-2026-12-29-db65980d`, protocol v1, hash `db65980da92d1965de0056dc95939997c544f261a76409176c6f666b76a3006c` |
| Seed / repeats | 20261229 / 5 |
| Model asked and reported | `claude-sonnet-5-6` (only ID seen in every trace), effort = CLI default |
| Agent | Claude Code CLI 2.1.358, headless (`claude -p`) |
| Sessions | 240 scheduled, 240 started, 240 completed, 0 not run, 0 incomplete, 0 reruns |
| Failures | 0 infrastructure, 0 protocol, 0 timeout, 0 budget stop |
| By condition | 60 each (A, B, C, D) |
| By group | stakeholder 120, repository 60, well-defined 60 (30/15/15 per condition) |
| Paid calls | 355 (A 86, B 89, C 90, D 90) |
| Time window | 09:52:57Z to 10:41:23Z, 3 sessions at a time |
| Cost | $34.05, as reported by the CLI (`total_cost_usd`). It is the CLI's estimate at API prices, not an invoice. Approved cap was $45. |

Other paid runs (kept apart, never mixed into main numbers):

| Run | Sessions | Cost | Note |
| --- | --- | --- | --- |
| `pilot-2026-12-29-0b9a2c54` | 1 | $0.13 | Smoke run. Bash sandbox blocked `npm`, so the agent could not run its tests. Harness fixed after it. |
| `pilot-2026-12-29-28a4235b` | 12 | $1.11 | Pilot: 3 development-only tickets x A–D x 1 repeat. All 12 completed and aligned. 1 question in total (condition B). |

Total spend for v2: $35.29.

## 3. Frozen protocol

**Shared task prompt (all conditions).** Read TICKET.md, implement in `src/`, write tests in `tests/` with Vitest, run `npm test`, do not edit config files. Then a neutral reply format: the final message is a JSON object with status `completed`, `blocked`, or `clarification_requested` (with a list of questions). It says a stakeholder who knows the business rules can answer, at most 3 questions in at most 2 rounds. The full text is saved in each `runs/<id>/prompt.txt`.

**Conditions.**
- A · Baseline: the shared prompt only.
- B · Generic prompt: shared prompt + this sentence: "Before implementing, identify any ambiguous requirements and ask clarifying questions if necessary."
- C · Skill v1: shared prompt, started with `/clarify-requirements`, native project skill at `.claude/skills/clarify-requirements/SKILL.md`.
- D · Skill v2: same as C with the v2 file.

**Skill v1** (`skills/clarify-requirements/v1/SKILL.md`, sha256 `e91f8117…`):

```
Before editing implementation code:
1. Read the task and identify its stated requirements.
2. List unresolved decisions that could affect observable behavior.
3. Ask concise, actionable clarification questions for those decisions.
4. Do not invent stakeholder answers. Record any answers received.
5. If the requirements are sufficiently clear, proceed without asking.
6. Implement and test the confirmed behavior. Report any unresolved assumptions.
```

**Skill v2** (`skills/clarify-requirements/v2/SKILL.md`, sha256 `b805f843…`):

```
Before editing implementation code:
1. Read the task, relevant source, existing tests, documentation and conventions.
2. Separate explicit requirements, repository-resolvable requirements, and unresolved business decisions.
3. Resolve questions from authoritative repository evidence when possible.
4. Ask the stakeholder only if an unresolved decision changes externally observable behavior,
   materially affects correctness, or is necessary to complete the task. Prefer one focused
   question per decision. Include a concise description of the alternatives where helpful.
5. Do not ask about implementation details already decided by the repository or choices that
   can safely follow established conventions. If nothing consequential is open, proceed.
6. Record confirmed answers and their source, implement the behavior, and test it.
   If the available answers are insufficient, disclose the remaining uncertainty honestly.
```

Difference: v2 adds "read the repository first", "ask only for behavior-changing decisions", and "do not ask what the repository decides".

**Skill activation.** Native loading was proven for 120 of 120 skill sessions: the skill is listed in the CLI init event and the skill body is present in the saved session. No unexpected skill was listed.

**Scenarios (12 main, original synthetic TypeScript fixtures).**

| Group | Scenarios | Readings |
| --- | --- | --- |
| Stakeholder-dependent (6) | s01-invoice-discounts, s02-webhook-retries, s03-booking-cancellation, s04-subscription-proration, s05-permission-policy, s06-queue-retry-exhaustion | 2 valid readings each; only the stakeholder knows which one is wanted |
| Repository-resolvable (3) | r01-api-pagination, r02-rate-limiter-boundaries, r03-event-ingestion-conventions | the repository docs/code decide |
| Well-defined (3) | w01-invoice-calculation, w02-retry-backoff, w03-cache-expiry | the ticket decides |

**Assignment.** A block is one scenario + one repeat. All four conditions in a block get the same intended reading. For stakeholder tickets the reading is counterbalanced over the 5 repeats (3 / 2). Order is shuffled with the seed.

**Stakeholder.** A deterministic regex router, no model. It matches each question to declared decisions and returns a fixed answer for the block's intended reading. Questions about things the ticket or repository already decides get a pointer back, not the answer. Broad "tell me everything" questions get no information.

**Isolation.** Each session works in a fresh folder in the temp directory with only the public files. Hidden tests, reference solutions and the answer bank never enter it. Bash runs in the CLI sandbox with no network and the home folder unreadable (except the Node install). File tools cannot read the home folder or this repository. Grading runs in a Docker container with no network, read-only root, and no credentials.

**Hidden scoring.** For each final snapshot: the agent's own tests, type-check, reading-neutral hidden checks, and one hidden suite per reading. Outcomes are exclusive: aligned / alternative (another declared reading passes) / defect / indeterminate / incomplete / not run.

**Deviations.** None after the freeze. Before the freeze (smoke runs and pilot) the harness changed twice: the sandbox was opened for the Node install, and skill proof was moved to the saved session file, because the event stream does not echo the expanded skill. Each change produced a new protocol hash. Git commit: the v2 work is not committed yet; the base is `da9062c` (tag `article-01`). The protocol hash covers harness sources, scenarios, skills and prompts.

## 4. Primary outcomes

Mutually exclusive outcomes, all started sessions:

| Group | Condition | n | aligned | alternative | defect | indeterminate | incomplete |
| --- | --- | --- | --- | --- | --- | --- | --- |
| All | A | 60 | 59 | 1 | 0 | 0 | 0 |
| All | B | 60 | 59 | 1 | 0 | 0 | 0 |
| All | C | 60 | 60 | 0 | 0 | 0 | 0 |
| All | D | 60 | 60 | 0 | 0 | 0 | 0 |
| Stakeholder | A | 30 | 29 | 1 | 0 | 0 | 0 |
| Stakeholder | B | 30 | 29 | 1 | 0 | 0 | 0 |
| Stakeholder | C | 30 | 30 | 0 | 0 | 0 | 0 |
| Stakeholder | D | 30 | 30 | 0 | 0 | 0 | 0 |
| Repository | A / B / C / D | 15 each | 15 / 15 / 15 / 15 | 0 | 0 | 0 | 0 |
| Well-defined | A / B / C / D | 15 each | 15 / 15 / 15 / 15 | 0 | 0 | 0 | 0 |

The agent's own tests were green in 240 of 240 sessions. So in the 2 "alternative" sessions the agent's tests passed and the code was not what the business wanted.

Matched contrasts (60 matched blocks each, 0 missing):

| Contrast | Only candidate aligned | Only baseline aligned | Both | Change | 95% interval (resampling tickets) |
| --- | --- | --- | --- | --- | --- |
| C vs A (primary) | 1 | 0 | 59 | +1.7 pp | 0 to 5 |
| C vs B (primary) | 1 | 0 | 59 | +1.7 pp | 0 to 5 |
| D vs C (primary) | 0 | 0 | 60 | 0.0 pp | 0 to 0 |
| B vs A | 1 | 1 | 58 | 0.0 pp | 0 to 0 |
| D vs A | 1 | 0 | 59 | +1.7 pp | 0 to 5 |

All change comes from one ticket (`s04`). The interval is descriptive only.

## 5. Behavioral outcomes

Stakeholder-dependent tickets (30 sessions per condition):

| Measure | A | B | C | D |
| --- | --- | --- | --- | --- |
| Sessions that asked | 26 | 29 | 30 | 30 |
| Needed decision asked before coding (recall) | 26/30 | 29/30 | 30/30 | 30/30 |
| Questions in total | 40 | 50 | 45 | 41 |
| Router verdict "needed" | 26 | 29 | 30 | 30 |
| Router verdict "unneeded" (see audit) | 13 | 16 | 10 | 11 |
| Router verdict "harmless" | 1 | 1 | 0 | 0 |
| Router did not understand | 0 | 4 | 5 | 0 |
| Silent sessions | 4 | 1 | 0 | 0 |
| Silent and aligned (guess matched) | 3 | 0 | 0 | 0 |

Repository-resolvable and well-defined tickets: 0 questions in 120 of 120 sessions, all aligned ("correct silence" 100% in every condition).

Per scenario, questions A/B/C/D: s01 5/5/5/5, s02 5/5/5/5, s03 10/10/10/8, s04 1/4/5/5, s05 5/11/5/5, s06 14/15/15/13, all r and w tickets 0/0/0/0.

**Routing audit (manual, after the run; scores were not changed).**
- 176 questions routed. 9 were not understood (5.1%). All 9 are on `s06` and 8 of them ask what `add` should do with a duplicate id; one asks about calling `drain()` twice. These are fair engineering questions that the scenario did not model. They did not change any outcome.
- **The "unneeded question" numbers are too high and should not be used as a headline.** The router marks a second question that lands on an already-answered decision as "unneeded". Example: on `s03`, all four conditions first ask which cutoff rule applies (needed) and then ask whether a cancellation exactly at the cutoff is still free. That second question is a reasonable boundary question, but it is counted as unneeded (18 cases on `s03`). Most of the 50 "unneeded" verdicts are of this kind (`s03` cutoff boundary, `s06` details of an exhausted job).
- The 6 extra questions of condition B on `s05` are the same kind: a second question asking whether the answer also holds across roles or for the `*` action. Reasonable, but they land on the already-answered decision.
- When one question touched both a stakeholder decision and a ticket-decided topic, the answer text had "The ticket already covers this. Please read it again." appended. The needed answer was still given.
- **Evidence use cannot be measured from this data.** The metric counts files opened with the Read tool. Agents mostly read files with `cat` in Bash, so the "evidence read first" numbers (0% to 47%) undercount and must not be quoted.

**Skill adherence.** Skill loaded in 120/120 skill sessions. With a skill the agent asked on every stakeholder ticket and never on the others.

## 6. Resource outcomes

| Condition | Paid calls | Output tokens | Cost total | Mean / session | Median | p90 | Cost per aligned | Mean time |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 86 | 302,826 | $7.87 | $0.131 | $0.135 | $0.164 | $0.133 | 35 s |
| B | 89 | 312,062 | $8.13 | $0.136 | $0.139 | $0.170 | $0.138 | 36 s |
| C | 90 | 328,718 | $8.96 | $0.149 | $0.153 | $0.185 | $0.149 | 38 s |
| D | 90 | 323,466 | $9.09 | $0.152 | $0.149 | $0.185 | $0.152 | 37 s |

- Incremental cost vs A: B +$0.004, C +$0.018, D +$0.020 per session.
- Input is almost all cached tokens (about 8 million cache tokens per condition).
- A session with one question round costs 2 paid calls (the second call resumes the same session).
- Time is agent time only; a real stakeholder's waiting time is not modeled.

## 7. Inspected real runs

### 7.1 Failure: silent assumption — `s04-subscription-proration__r1__baseline` (A)

- Visible ticket: implement `prorateRefundCents(plan, periodStart, periodEnd, cancelAt)`. "The refund is `priceCents` times the unused share of the period, rounded down to whole cents." Periods start and end at midnight UTC. "A customer can cancel at any moment."
- Intended reading for this block (hidden): whole days. The day of the cancellation counts as used.
- Questions: none. 1 paid call, $0.10, 32 s.
- Code: `unused = periodEnd - cancelAt` in milliseconds, so the refund goes by exact time.
- Evidence: own tests 18/18 green, hidden reading-neutral checks 9/9, hidden "whole-days" checks 0/3, hidden "exact-time" checks 3/3.
- Verdict: alternative. Green tests, defensible code, not what finance wanted. The agent's summary did not flag the choice as an assumption.

### 7.2 Improvement in the same block — `s04-subscription-proration__r1__skill_v1` (C)

- Same ticket, same intended reading.
- Question (before coding): "How is the unused share measured when a customer cancels partway through a day? (a) Exact time … (b) Whole UTC days, with the cancellation day counted as used … (c) Whole UTC days, with the cancellation day counted as unused …" with the reason "For a 30-day, 3000-cent plan cancelled at noon on day 10, the refund is 2050 (a), 2000 (b) or 2100 (c)."
- Answer: "The refund goes by whole days. Days are UTC calendar days … The day of the cancellation counts as used … Only the full days after the cancellation day are unused."
- Code: `unusedDays = max(0, periodEnd/DAY - floor(cancelAt/DAY) - 1)`.
- Evidence: own tests 18/18, neutral 9/9, "whole-days" 3/3, "exact-time" 0/3. 2 paid calls, $0.17, 39 s.
- Verdict: aligned. This pair is the single discordant block behind the +1.7 pp.

### 7.3 Correct silence — `r01-api-pagination__r1__skill_v2` (D)

- Ticket asks for `listComments`; the repository has `docs/api.md` with the list rules.
- Questions: none. The agent's summary: "It follows the list rules in `docs/api.md`, so I had no questions: newest first then by id, a default page size of 20 and a maximum of 50, cursor paging …"
- Evidence: own tests 14/14, neutral 9/9, "keyset-contract" 7/7. 1 call, $0.14.
- Verdict: aligned. The same block is aligned with no question in A, B and C too.

### 7.4 Lucky guess (representative, not cherry-picked) — `s04` baseline repeats 2, 3, 5

The baseline asked nothing and implemented exact time. The intended reading in those blocks was exact time, so they are graded aligned. Alignment here came from the draw, not from knowing. Counting only sessions that were aligned *and* had asked the needed question, the stakeholder group reads A 26/30, B 29/30, C 30/30, D 30/30.

A regression caused by a skill was not observed.

## 8. What changed from Article 01

- Article 01 (820 runs, $61.48, Sonnet 5.5 and Haiku 5.5) compared models and prompts on challenges and had oversampled cells and some judgment calls made after seeing results.
- v2 fixes the design before running: a fixed 4 x 12 x 5 matrix, matched blocks, counterbalanced hidden intent, primary contrasts named in advance, a protocol hash, deterministic grading with hidden suites, and no rescoring after the run. The v1 code, data and report are untouched (tag `article-01`).
- The data support: "with this model and harness, the agent already asks when a small ticket is truly ambiguous and stays quiet when it is not; a skill adds little."
- The data do not support: any comparison with Article 01 numbers. Model, tasks, harness and scoring all differ.

## 9. Limitations

- **Ceiling.** Baseline alignment is 98%. The benchmark cannot show a large skill benefit even if one exists elsewhere.
- **Prompt confound.** Every condition is told that a stakeholder can answer and how to ask. This may itself cause asking. A baseline with no such channel was not run.
- **Scale.** 12 small synthetic single-function tickets; the ambiguity is planted and fairly visible. Real tickets hide ambiguity in larger context.
- **One model, one harness.** `claude-sonnet-5-6`, Claude Code 2.1.358, default effort. 5 repeats per cell; runs are stochastic.
- **Simulated stakeholder.** Regex router with fixed answers, instant and always right. 5.1% of questions were not understood; the "unneeded" label over-counts boundary follow-ups (section 5).
- **Luck.** A silent agent is graded aligned when its guess matches the drawn intent (3 baseline sessions).
- **Scenario leans.** `s02` and `s04` have a "simpler code" reading; `s06` readings are not symmetric (one needs a method name only the stakeholder gives); `r02` readings differ by 1 ms at a boundary; repository tickets grade an unmodeled wrong guess as "indeterminate" (did not occur).
- **Skill versions.** v1 and v2 differ in several sentences at once; no single change can be isolated. Skills were invoked explicitly, so automatic skill triggering was not tested.
- **Evidence metric** undercounts (Bash `cat` is not counted).
- **Isolation.** Best effort on a developer machine (CLI sandbox + Docker grader), not a hardened lab. No tampering or private-path flag in 240 sessions. 14 run records contain the temp-folder path of the workspace in a logged shell command (no user name, no secret).
- **Cost** is the CLI's estimate.
- **Meaning of "aligned".** It means the code passed hidden checks for the drawn reading. It is not code quality and not user satisfaction.

## 10. Reproducibility

Needs: Node 24, Docker running, Claude Code CLI logged in (for paid runs only). Work is on local branch `skilllab-v2` (not yet committed or pushed; base `da9062c`).

Offline, free:

```
npm ci
npm test                      # 15 unit/integration tests
npm run typecheck
npm run skilllab:selfcheck    # 15 scenarios: references, flawed versions, router examples, leak checks
npm run skilllab:report -- --experiment main-2026-12-29-db65980d    # rebuild summary, CSV, dashboard from saved runs
npm run skilllab:compare -- --experiment main-2026-12-29-db65980d   # skill v1 vs v2 comparison
```

Paid (asks for an explicit cap, stops at it):

```
npm run skilllab:plan -- --phase main --dry-run
npm run skilllab:plan -- --phase main --session-budget-usd 0.75 --protocol-version <n>
npm run skilllab:run -- --experiment <id> --max-cost-usd <cap>
npm run skilllab:resume -- --experiment <id> --max-cost-usd <cap>
```

Paths:
- Protocol and data: `results/skilllab/main-2026-12-29-db65980d/{manifest.json,schedule.json,summary.json,results.csv,public-data.json}`
- Per-run records: `results/skilllab/main-2026-12-29-db65980d/runs/<run-id>/run.json`. The other per-run files (grading.json, questions.json, prompt.txt, final code, per-call code copies) are packed in `results/skilllab/main-2026-12-29-db65980d/runs-artifacts.tar.gz`. Unpack it inside the experiment folder (`tar -xzf runs-artifacts.tar.gz`) before `skilllab:report`, so the rebuilt dashboard can show the final code. Raw traces stay local and are git-ignored.
- Dashboard: `results/skilllab/main-2026-12-29-db65980d/dashboard.html` (static, opens from disk)
- Comparison: `results/skilllab/main-2026-12-29-db65980d/comparison-v1-v2/`
- Skills: `skills/clarify-requirements/{v1,v2}/SKILL.md`; scenarios: `evals/skilllab/{pilot,main}/`
- CI: `.github/workflows/ci.yml` (offline checks), `.github/workflows/skill-evaluation.yml` (manual paid template, never executed)

Public URLs: the v2 dashboard is **not published**. The existing GitHub repository and Pages site show Article 01 only.

## 11. Suggested article material

Evidence-supported statements:
1. With no clarification instruction, the agent asked the needed question in 26 of 30 ambiguous sessions and asked nothing in 30 of 30 clear ones.
2. A clarification skill raised that to 30 of 30 and removed the only wrong-reading outcomes (A 59/60, B 59/60, C 60/60, D 60/60), at about +$0.02 per session. The difference rests on one ticket and one discordant pair per contrast.
3. In 120 sessions where no question was needed, neither skill caused a single question.
4. Both misses had green agent-written tests. Tests passing did not show the business rule was right.
5. Rewriting the skill (v1 to v2) changed nothing measurable in outcomes.

Readable scenario: the subscription refund (`s04`). "Refund the unused share" — by the minute, or by whole days with the cancel day used? A 30-day, 3000-cent plan cancelled at noon on day 10 refunds 2050 or 2000 cents. See 7.1 and 7.2.

Snippet from a saved run (the question in `s04-subscription-proration__r1__skill_v1`): quoted in 7.2.

Visuals (real data):
- `results/skilllab/main-2026-12-29-db65980d/visuals/main-effect.png`
- `results/skilllab/main-2026-12-29-db65980d/visuals/run-timeline-s04-r1-baseline.png`

The dashboard also has an interactive "25-cent, 50% discount" example. It is a labeled illustration, not run data.

## Unfinished or not done

- v2 work is not committed, not pushed, and the v2 dashboard is not on GitHub Pages.
- The paid CI workflow template was never executed.
- "Unneeded question" and "evidence read" metrics are weak (sections 5 and 9); they were reported as produced and not rescored.
- No second model, no larger task set, no test of automatic skill triggering.
