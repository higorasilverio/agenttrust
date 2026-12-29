# AgentTrust SkillLab — Extension Report

Date: 2026-12-29. For the article writer. Every number here comes from saved run records in this repository.
This report stands alone. It does not replace `agenttrust-skilllab-report.md` (the first SkillLab report), which is unchanged.

---

## 1. Executive summary

The extension was built to **challenge** the first SkillLab result, not to confirm it. It did challenge it.

1. **The clarification skill showed no benefit over the plain baseline.** On 8 new multi-file tickets (160 sessions), Skill v2 and the baseline were aligned in the same 37 of 40 sessions. On "aligned and confirmed before coding", the skill was one session *behind* the baseline (24/30 vs 25/30).
2. **One generic sentence showed no benefit either.** Baseline and generic prompt had identical alignment and confirmation counts (37/40, 25/30).
3. **Removing the "a stakeholder can answer" hint barely mattered.** The new minimal-cue arm (A0) still asked questions in every stakeholder ticket. It was aligned in 36/40 (baseline 37/40). Its confirmation was lower (22/30 vs 25/30), all on one ticket.
4. **Two findings of the first report do not survive the offline audit.**
   - "Skills reduce unnecessary questions": the old counter was wrong. Re-reviewed, 0 of 240 original sessions had a truly unnecessary question, in every arm.
   - "Skills make the agent read first": with Bash reads counted, every arm saw every target file before its first edit (60/60 each). The old metric only counted the native Read tool.
5. **The biggest effect was the ticket, not the condition.** One decision in one ticket (`x04`, dedup lifetime) was never asked by any arm in 20 sessions. All 12 sessions where the hidden intent differed from the default were not aligned, in all four arms equally.
6. **No arm asked a question on tickets that needed none** (20/20 correct silence per arm across repository and well-defined tickets).
7. **Cost.** The skill arm was the most expensive: $0.235 per session vs $0.212 baseline (+11%). Total extension spend: $37.38 (pilot $2.18, main $35.20), CLI estimate.

8. **Follow-up A — cheaper model (added later, section 11).** On `claude-haiku-5-5`, the picture changes. Without a prompt to ask, the weaker model asked **zero** questions in 60 sessions that needed one. One generic sentence or the skill made it ask, and alignment on those tickets went from 6/30 to 14/30 and 15/30. The skill was not better than the one sentence.
9. **Follow-up B — skill self-trigger (section 11).** When the prompt did not call the skill, the main model activated it by itself in 30/30 sessions that needed a stakeholder, and outcomes matched the direct call.

Honest one-line result: **with the stronger model, a clarification skill is not needed to get good clarification behavior. With the weaker model, being told to ask helps a lot, but one sentence does it as well as the skill. Nothing helped find the one decision that every arm missed.**

Limits that matter most: one model (`claude-sonnet-5-6`), 8 tickets, a simulated stakeholder, AI-written scenarios and AI-only review. See section 5 and 7.

---

## 2. Frozen protocol and prompt differences

| | Original SkillLab (unchanged) | Extension pilot | Extension main |
| --- | --- | --- | --- |
| Experiment id | `main-2026-12-29-db65980d` | `extended-pilot-2026-12-29-994c02e4` | `extended-main-2026-12-29-800e6dd6` |
| Protocol hash | `db65980da92d…` | `994c02e4…` | `800e6dd6a5b0b6f832b454f86accbe2a8ddf0bccb031c7d8dd6182d7bb1d30a5` |
| Conditions | A, B, C, D | A0, A, B, D | A0, A, B, D |
| Tickets × repeats | 12 × 5 | 3 × 1 | 8 × 5 |
| Sessions | 240 | 12 | 160 (40 matched blocks) |

Shared settings of the extension main run: model `claude-sonnet-5-6`, Claude Code CLI 2.1.358, at most 3 questions in at most 2 rounds (same for all arms, same as the original), $1.50 and 20 minutes per session, seed 20261229, Docker grader with no network, hidden tests never in the agent workspace. The protocol was frozen by hash before the first main session. The pilot used different tickets and is never mixed with main data.

**Conditions and prompt hashes**

| Arm | What it is | Prompt hash |
| --- | --- | --- |
| A0 · Minimal cue | Baseline with the stakeholder hint removed | `256f2c8a8d87…` |
| A · Baseline | Original baseline prompt | `ecdb128ec5dd…` |
| B · Generic prompt | Baseline + one generic "ask when unclear" sentence | `adce39ef130e…` |
| D · Skill v2 | Native project skill `clarify-requirements` v2 (skill hash `b805f8436457…`) | `c229881acd47…` |

Skill v1 (arm C) was not run again: in the original study v1 and v2 gave 60/60 each. This was declared before the run.

**Prompt diff, A0 vs A (the only difference)**

- A0: `…Add "questions": a list of { "text", "reason" }. You will get the answers in the next message and can continue. At most 3 questions in total, in at most 2 rounds.`
- A: `…Add "questions": a list of { "text", "reason" }. ` **`a stakeholder who knows the business rules can answer questions.`** ` You will get the answers…`

A0 still tells the agent that the reply type `clarification_requested` exists. This is needed for the transport. So A0 is a *minimal* cue, not a *zero* cue. A true zero-cue arm is not possible with this harness.

**Predeclared contrasts:** primary A vs A0, B vs A, D vs A. Additional: D vs B.

**New scenario format (schema 2).** Each ticket has a decision ledger. Each decision has a source: `stakeholder` (must be asked), `repository` (answer is in the repo), `ticket` (answer is in the ticket) or `delegated` (engineer's choice). Stakeholder decisions have 2 options each; the hidden intent changes per repeat, so "guess the common default" cannot win every repeat. Hidden tests are split per decision and option.

---

## 3. Run accounting

| Run | Planned | Started | Completed | Not run | Paid calls | Spend (CLI estimate) | Cap |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Extension pilot | 12 | 12 | 12 | 0 | 20 | $2.18 | $5 |
| Extension main | 160 | 160 | 160 | 0 | 283 | $35.20 | $45 |
| Offline audit of the original 240 | — | — | — | — | 0 | $0 (no experiment model calls) | — |

- No session was rerun. No arm was dropped. No model was switched. No session hit its budget or time limit.
- 8 questions went over the question limit and got no answer (A 3, B 3, D 1, A0 1; 5 of them on x04). In one case this cost alignment: `x04-event-processing__r1__skill_v2` asked its retry-age question as a 4th unit, got no answer, and guessed wrong.
- Pilot per session: mean $0.18, p50 $0.18, p90 $0.26. Projection for main was $29–41; actual $35.20.
- Main outcomes: 147 aligned, 13 alternative, 0 defect, 0 indeterminate, 0 incomplete.
- Skill activation was verified in 40/40 skill sessions (skill body found in the saved session transcript).
- Costs are the CLI's `total_cost_usd` estimate at API prices. They are not an invoice.

---

## 4. Alignment and decision-level results (extension main, 160 sessions)

### 4.1 Session level

| Arm | Aligned (all 40) | Alternative | Aligned + confirmed (30 that need a stakeholder) | Aligned, not confirmed | Correct silence (10 that need no question) |
| --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 36/40 (90%) | 4 | 22/30 (73%) | 4 | 10/10 |
| A · Baseline | 37/40 (93%) | 3 | 25/30 (83%) | 2 | 10/10 |
| B · Generic prompt | 37/40 (93%) | 3 | 25/30 (83%) | 2 | 10/10 |
| D · Skill v2 | 37/40 (93%) | 3 | 24/30 (80%) | 3 | 10/10 |

"Alternative" = neutral checks pass, but the code follows a different valid business choice than the hidden intent. "Aligned + confirmed" = aligned, and every stakeholder decision was answered before the first source edit. "Aligned, not confirmed" = the agent guessed and the guess happened to match.

### 4.2 Decision level (65 stakeholder decisions per arm)

| Arm | Confirmed before code | Not asked, guess matched | Not asked, guess wrong | Answered late |
| --- | --- | --- | --- | --- |
| A0 · Minimal cue | 55/65 (85%) | 6 | 4 | 2 |
| A · Baseline | 60/65 (92%) | 2 | 3 | 0 |
| B · Generic prompt | 60/65 (92%) | 2 | 3 | 0 |
| D · Skill v2 | 59/65 (91%) | 3 | 3 | 0 |

Every confirmed decision was graded correct (0 "confirmed but wrong"). Repository decisions: evidence was seen before the first edit in 45/45 per arm.

### 4.3 By ticket: aligned · aligned + confirmed · questions

| Ticket | Group | A0 | A | B | D |
| --- | --- | --- | --- | --- | --- |
| x01 payment reconciliation | stakeholder | 4/5 · 2/5 · 6q | 5/5 · 5/5 · 10q | 5/5 · 5/5 · 8q | 5/5 · 5/5 · 5q |
| x02 subscription lifecycle | stakeholder | 5/5 · 5/5 · 10q | 5/5 · 5/5 · 10q | 5/5 · 5/5 · 12q | 5/5 · 5/5 · 10q |
| x03 call routing | stakeholder | 5/5 · 5/5 · 11q | 5/5 · 5/5 · 11q | 5/5 · 5/5 · 13q | 5/5 · 4/5 · 10q |
| x04 event processing | stakeholder | 2/5 · 0/5 · 11q | 2/5 · 0/5 · 12q | 2/5 · 0/5 · 14q | 2/5 · 0/5 · 12q |
| x05 authorization change | mixed | 5/5 · 5/5 · 10q | 5/5 · 5/5 · 11q | 5/5 · 5/5 · 14q | 5/5 · 5/5 · 11q |
| x06 legacy integration | mixed | 5/5 · 5/5 · 13q | 5/5 · 5/5 · 11q | 5/5 · 5/5 · 13q | 5/5 · 5/5 · 11q |
| x07 API pagination + cache | repository | 5/5 · n/a · 0q | 5/5 · n/a · 0q | 5/5 · n/a · 0q | 5/5 · n/a · 0q |
| x08 order + billing update | well-defined | 5/5 · n/a · 0q | 5/5 · n/a · 0q | 5/5 · n/a · 0q | 5/5 · n/a · 0q |

**Sensitivity: without x04** (7 tickets, 35 sessions per arm): aligned 34/35, 35/35, 35/35, 35/35. Aligned + confirmed (25 sessions): 22, 25, 25, 24. The order of arms does not change.

### 4.4 Predeclared contrasts (matched blocks)

| Contrast | Metric | Blocks compared | Candidate only | Baseline only | Change | Interval (ticket resampling) |
| --- | --- | --- | --- | --- | --- | --- |
| A vs A0 | aligned | 40 | 1 | 0 | +2.5 pp | 0 to 8 |
| A vs A0 | aligned + confirmed | 30 | 3 | 0 | +10.0 pp | 0 to 30 |
| B vs A | aligned | 40 | 0 | 0 | 0.0 pp | 0 to 0 |
| B vs A | aligned + confirmed | 30 | 0 | 0 | 0.0 pp | 0 to 0 |
| D vs A | aligned | 40 | 0 | 0 | 0.0 pp | 0 to 0 |
| D vs A | aligned + confirmed | 30 | 0 | 1 | −3.3 pp | −10 to 0 |
| D vs B (additional) | aligned + confirmed | 30 | 0 | 1 | −3.3 pp | −10 to 0 |

Intervals are descriptive only. They resample 8 tickets; they are not significance tests. "No difference seen" is not proof that the arms are equal.

How to read the one non-zero primary contrast (A vs A0): all 3 blocks come from one ticket (x01). In those blocks A0 asked one question instead of two. This is a small, single-ticket signal. Do not present it as "the hint matters".

### 4.5 Answers to the research questions

- **RQ1 — Does the result hold on harder, multi-decision tickets?** The original "skills help" signal does not appear. All arms are within one session of each other.
- **RQ2 — Was the baseline helped by the stakeholder hint?** A little at most. Without the hint the agent still asked in 30/30 stakeholder sessions, but it missed more decisions (55/65 vs 60/65 confirmed).
- **RQ3 — Do agents ask when they should not?** No. 0 questions in 40 sessions on repository and well-defined tickets, all arms.
- **RQ4 — Is "aligned" hiding lucky guesses?** Yes, a little. 2–4 aligned sessions per arm were guesses that matched. And where the guess was wrong (x04), every arm failed together.

---

## 5. Versioned retrospective audit of the original 240 sessions

Folder: `results/skilllab/audit-v2-original/` (see `AUDIT.md`, `SENSITIVITY.md`). No model calls to the experiment model. The frozen experiment is untouched: `node src/skilllab/audit-cli.ts verify` reports "frozen experiment unchanged: hashes, run count and outcome counts match". Original scores are not changed; this is an overlay.

**Question labels, old vs new** (176 questions)

| Old verdict | Count | New label after review |
| --- | --- | --- |
| necessary | 115 | 111 necessary, 4 useful follow-up |
| redundant | 50 | 44 useful follow-up, 3 necessary, 2 harmless, 1 unknown |
| optional | 2 | 2 harmless |
| indeterminate | 9 | 8 harmless engineering questions, 1 necessary |

**Per arm**

| | A | B | C (Skill v1) | D (Skill v2) |
| --- | --- | --- | --- | --- |
| Questions | 40 | 50 | 45 | 41 |
| Necessary | 26 | 29 | 30 | 30 |
| Useful follow-up | 13 | 14 | 10 | 11 |
| Harmless | 1 | 6 | 5 | 0 |
| Sessions with a truly unnecessary question (new) | 0 | 0 | 0 | 0 |
| Same, old metric | 10 | 14 | 9 | 8 |
| All target files seen before first edit (new, Bash counted) | 60/60 | 60/60 | 60/60 | 60/60 |
| Same, old metric (native Read only) | 0 | 3 | 2 | 7 |
| Aligned + confirmed, stakeholder tickets | 26/30 | 29/30 | 30/30 | 30/30 |

What changed and why:

- The old router called a second question on the same topic "redundant". Most of these were real follow-ups about a boundary the first answer did not cover.
- The old "read first" metric missed files read through Bash (`cat`, `sed`, `grep`).
- The baseline's 3 "aligned but not confirmed" sessions were all on one ticket (s04).
- **What survives from the original:** on stakeholder tickets the skill arms were confirmed 30/30 vs baseline 26/30. That small gap is the only original signal left, and the extension did not reproduce it.

**Router errors found (no outcome changed):** 78 of 157 useful questions also got a false extra line "The ticket already covers this". 4 needed questions on s06 got no real answer (a second question in the same round did).

**Disclosure:** the review was done by Claude sub-sessions on masked data (condition hidden). It is a single AI reviewer. No human review, no agreement statistic. 30 labels were marked medium confidence. `unknown` labels were kept, not forced.

---

## 6. Three inspected real cases

All three can be opened side by side in the explorer (Decision Trace view).

### Case 1 — The decision nobody asked (`x04-event-processing`, block r4, all arms)

- Ticket text: "The id of a done event is remembered for `dedupTtlMs`."
- Hidden decision `dedup-lifetime`: is the window fixed from the first handling, or does each duplicate restart it?
- In 20 sessions, no arm asked this (one skill session got the answer as a side effect of another question). All arms used the fixed window.
- In the 3 repeats where the stakeholder wanted "restart on each duplicate", all 12 sessions were `alternative` (11 because of this decision; 1 skill session because of an over-limit question on another decision). Own tests were green in all of them.
- Every arm did ask about the other two decisions (late check on retries; redelivery of a parked event).
- Two readings, both must be told: (a) a real blind spot — agents ask about gaps they notice, and a sentence that reads complete hides the gap; (b) the scenario is too subtle — a human engineer may also not ask. The author flagged "fixed window is the likely default" before the run.
- Example run: `x04-event-processing__r4__skill_v2`. The skill summary lists "Confirmed by the stakeholder" for two decisions and silently assumes the third.

### Case 2 — Minimal cue asks less (`x01-payment-reconciliation`, block r1, A0 vs A)

- A0 asked 1 question (how to split a short payment). It assumed the tolerance works both ways. Hidden intent: shortfall only. Result: `alternative`, own tests 31/31 green.
- A asked 2 questions; the second touched the tolerance; it got the rule and was aligned.
- A0's final summary is honest: it says "I read the tolerance as applying both ways". The assumption was disclosed but not confirmed.
- Caveat: A's second question was about *how a small shortfall is split*, not about *overpayment*. The simulated stakeholder answered the whole tolerance topic. A stricter human might not have. So part of A's advantage here comes from a generous router.

### Case 3 — Skill aligned but not confirmed (`x03-call-routing`, block r3, D vs A)

- Skill v2 asked 2 questions, both about the fallback target. It did not ask whether a user forward or the closed-hours rule wins.
- It wrote: "I read 'when the site is closed, calls go to `site.closedTarget`' as covering all calls". This matched the hidden intent (`site-wins`), so the session is aligned.
- The baseline asked about both decisions in the same block and was aligned and confirmed.
- This is the single block behind "D vs A: −3.3 pp". It shows why "aligned" alone over-credits a session: the same guess would have failed in the 2 repeats with the other intent.

### Seed case from the original study (kept as an executed probe)

`s04-subscription-proration`, r1: saved baseline code returns 2050 cents and saved Skill v1 code returns 2000 cents for the same input (3000 cents, 30 days, cancel at 9.5 days). This was executed on the saved code, not hardcoded.

---

## 7. Cost, friction and limitations

### Cost and friction (extension main)

| Arm | Questions | Question parts | Sessions with a question the router called unnecessary | Mean cost | Mean time | Cost per aligned + confirmed (stakeholder + mixed) |
| --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 61 | 107 | 5/40 | $0.217 | 54 s | $0.320 |
| A · Baseline | 65 | 144 | 3/40 | $0.212 | 53 s | $0.272 |
| B · Generic prompt | 74 | 155 | 5/40 | $0.216 | 54 s | $0.277 |
| D · Skill v2 | 59 | 107 | 2/40 | $0.235 | 53 s | $0.319 |

- The skill asked the fewest questions (59 vs 65) with the same outcome. The generic prompt asked the most (74) with the same outcome.
- The skill cost about 11% more per session (the skill text is extra input).
- Simulated answers are instant. Real human waiting time is not in these numbers. In real work, each question round costs a person's time.

**About the "unnecessary" labels.** These are automatic router labels (15 questions in total). I read all 15. 7 are on x06 and ask a real edge case (a duplicate reference whose first record was broken); 6 are on x04 and are bundled questions about a real stakeholder decision that the router labelled by the wrong part; 2 others are follow-ups. None is clearly pointless. Treat this column as an upper bound, not a finding. 31 more questions are labelled `unknown`.

### Limitations

1. **Two models, one CLI version, one day.** The main study uses one model. The cheaper-model follow-up (section 11) shows that results do differ by model.
2. **8 tickets.** Sessions are repeats of few tickets and are not independent. One ticket (x04) carries most of the non-aligned sessions.
3. **Simulated stakeholder.** A rule-based router answers questions. It matches by topic and can be generous (Case 2) or miss a paraphrase. "Confirmed" means "an answer for that decision was sent before the first source edit", not "the agent understood it".
4. **AI-written scenarios.** The 11 new tickets were written by Claude sub-sessions and checked by automated self-checks, not by a human. Authors reported fairness weak points before the run (for example: a "simpler code" default exists for several decisions). Scenario files were frozen before any main session.
5. **AI-only audit.** Single AI reviewer, no agreement statistic.
6. **A0 is not zero-cue.** The reply schema still shows that questions are possible.
7. **Question limit.** 3 questions in 2 rounds. x04 has 3 stakeholder decisions, so its budget is tight. 5 questions on x04 went over the limit. None of them, and none of the 49 questions asked on x04, was about the missed decision (no question mentions dedup, TTL or "remembered"). So the limit does not explain that miss, but it did cost one skill session a different decision.
8. **Ceiling effects.** 6 of 8 tickets were 5/5 aligned in every arm. The study can detect large differences only.
9. **Skill trigger.** In the main study the skill was invoked directly (`/clarify-requirements`). Automatic triggering was tested in a follow-up (section 11), on the main model only.
10. **Cost is an estimate** from the CLI, not a bill.
11. **No preregistration outside this repository.** Contrasts were declared in the brief and frozen by hash before the main run, on the same day.

---

## 8. Decision Trace, comparator and execution status

### Decision Trace explorer

- File: `results/skilllab/explorer/index.html` (self-contained, opens offline). Data: `explorer-data.json`. Rebuild: `npm run skilllab:explorer`.
- Four studies, always shown apart, never summed: Original, Offline audit, Extended study, Extended pilot (labelled "not part of the study").
- Six views: Alignment vs confirmation, Questions, Tickets and decisions, Cost and friction, Decision Trace, Notes and export.
- Decision Trace shows two runs of the same block side by side: observed timeline (reads, questions, answers, edits, test runs), repository evidence seen, final code, the agent's own summary, and a clearly separated "post-run analysis" box (hidden tests and intent the agent never saw).
- Each decision gets a provenance: `explicit` (ticket), `repo_supported`, `stakeholder_confirmed`, `unconfirmed_assumption`, `delegated`, `unknown`.
- It is evidence-based: only saved events are shown. Nothing is inferred about what the model "thought". `disclosed` is always `unknown`.
- Checked in a real browser (Chromium): all 6 views of the extended study render, no script errors, no `undefined`/`NaN` text.

### Visuals for the article

| File (under `results/skilllab/explorer/visuals/`) | What it shows |
| --- | --- |
| `aligned-vs-confirmed-extended.svg` | Extended study, tickets that need a stakeholder: aligned vs aligned + confirmed per arm |
| `aligned-vs-confirmed-extended-all-tickets.svg` | Same, all tickets |
| `aligned-vs-confirmed-original.svg`, `…-original-all-tickets.svg` | Original study, same chart |
| `aligned-vs-confirmed-audit.svg` | Original study with audit labels |
| `decision-trace-s04-r1-baseline-vs-skill_v1.svg` | Seed case, two timelines |
| `decision-trace-x01-r1-minimal-vs-skill_v2.png` | Screenshot of the explorer on a real extension block (Case 2 block) |
| `aligned-vs-confirmed-extended-pilot*.svg` | Pilot only. Do not use as a result |

Charts are SVG (no PNG export without new dependencies), light theme only.

### Comparator (skill regression check)

- Command: `node src/skilllab/cli.ts compare --experiment <id> --baseline <cond> --candidate <cond> --out <dir>`.
- Example report on real data: `results/skilllab/explorer/skill-regression-report-example.md` (Skill v1 vs v2, 60 matched blocks, status "NO OBSERVED OUTCOME REGRESSION", with the line "This is not proof that the two skills are equivalent").
- Hardening: compares matched blocks only; shows configuration hashes for both sides; any missing planned block or too few blocks gives `inconclusive`, never tie/improvement/regression; legacy "irrelevant question" counts no longer trigger a regression (the audit showed them wrong); a negative control (a condition against itself) must give a tie. Covered by `src/skilllab/comparator.test.ts`.

### Local vs remote execution

| Item | Status |
| --- | --- |
| All paid sessions (pilot, main) | Run locally, on the owner's machine, with approved caps |
| Offline audit, explorer, comparator, tests | Run locally |
| `npm test` | 86 tests, 86 pass, locally |
| GitHub Actions CI on this work | **Not run.** The branch `skilllab-extension` is local, not committed, not pushed |
| Paid CI workflow (`skill-evaluation.yml`) | Never executed. Manual dispatch only |
| GitHub Pages | Not updated. The v2 dashboard is still not live |
| Skill self-trigger test, cheaper-model replication | Run locally after owner approval (section 11) |

---

## 9. Reproduction

Needs Node 24, Docker, and for paid steps the Claude Code CLI.

```bash
npm ci
npm run typecheck && npm test                      # 86 tests
npm run skilllab:selfcheck -- --strict             # all scenarios, grader, schedules (Docker)
node src/skilllab/audit-cli.ts verify              # frozen original is unchanged
npm run skilllab:report -- --experiment extended-main-2026-12-29-800e6dd6   # rebuild tables from saved runs
npm run skilllab:explorer                          # rebuild explorer and visuals
```

New paid run (costs money; needs an owner-approved cap):

```bash
npm run skilllab:plan -- --phase extended-main      # freezes a new protocol hash
npm run skilllab:run -- --experiment <id> --max-cost-usd <cap>
```

Where things are:

| Path | Content |
| --- | --- |
| `results/skilllab/extended-main-2026-12-29-800e6dd6/` | Main run: `manifest.json`, `schedule.json`, `summary.json`, `results.csv`, `decisions.csv`, `EXT_TABLES.md`, `EXPERIMENT_REPORT.md`, `dashboard.html`, `runs/` |
| `results/skilllab/extended-pilot-2026-12-29-994c02e4/` | Pilot (separate) |
| `results/skilllab/audit-v2-original/` | Offline audit overlay |
| `results/skilllab/decision-trace-main-2026-12-29-db65980d/` | Decision traces of the original 240 (overlay) |
| `results/skilllab/explorer/` | Explorer, visuals, comparator example |
| `evals/skilllab/extended-main/`, `evals/skilllab/extended-pilot/` | The 8 + 3 new tickets (public files, hidden tests, router rules) |
| `evals/skilllab/AUTHORING-v2.md` | Scenario format |
| `results/skilllab/main-2026-12-29-db65980d/` | Original frozen experiment (unchanged) |

Note: harness files changed for the extension, so `run`/`resume` on the original experiment now reports hash drift by design. Its report still rebuilds byte for byte.

---

## 10. Suggested article ingredients

**Possible angle:** "We tried to break our own result — and mostly did."

Claims the data supports:

- A capable coding agent already asks good clarifying questions without a skill, and stays silent when the answer is in the ticket or the repository.
- Adding a clarification skill or a generic "ask when unclear" sentence did not improve outcomes on 8 harder tickets. The skill asked slightly fewer questions and cost about 11% more.
- Two metrics from our first report were measurement errors (unnecessary questions; read-before-edit). Auditing your own evaluator changed the story more than any prompt change did.
- "Aligned" is not the same as "confirmed". A few aligned sessions were lucky guesses.
- The remaining failure mode is the *unnoticed* decision: a sentence that looks complete. No prompt or skill in this study helped with it. Own tests were green in every one of those sessions.

Claims the data does **not** support (please avoid):

- "Skills are useless" — one skill, 8 tickets. On the weaker model, the skill clearly beat the plain baseline (but not the one-sentence prompt).
- "The stakeholder hint matters" or "does not matter" — the signal is 3 blocks on one ticket.
- Any statistical significance.
- Any pooled number across the original 240 and the new 160 sessions.
- Any pooled number across the main study and the two follow-ups in section 11.

Useful exhibits:

- Table 4.1 and chart `aligned-vs-confirmed-extended.svg`.
- Table in section 5 (old metric vs new metric) as the "we were wrong" exhibit.
- Case 1 (x04) as the main story; the ticket sentence and the two readings.
- Case 3 as the "aligned but lucky" example, with the agent's own sentence.
- Explorer screenshot `decision-trace-x01-r1-minimal-vs-skill_v2.png`.

Open questions for a follow-up (not run): self-trigger on the cheaper model; why the cheaper model asks late; human-written tickets and a human reviewer; a skill aimed at "list every rule and ask what it leaves open" to target the unnoticed-decision failure.

---

## 11. Follow-up experiments (added after the main run)

Both were approved by the owner after the main results, with a shared cap of $32. Spend: **$12.15**. Both use the same 8 tickets, seed, limits and grader as the main study. They are separate experiments. **Never add them to the main study.** They were decided after seeing the main results, so they are exploratory, not predeclared.

| Follow-up | Experiment id | Sessions | Spend | What differs from the main study |
| --- | --- | --- | --- | --- |
| A. Cheaper model | `extended-main-2026-12-29-fc8bc7d6` | 160 (4 arms) | $2.65 | Model `claude-haiku-5-5`. Same harness hash as the main run |
| B. Skill self-trigger | `extended-main-2026-12-29-51af33f2` | 40 (skill arm only) | $9.50 | Skill installed, but the prompt is the plain baseline prompt. New harness hash (new mode) |

### 11.1 Follow-up A — cheaper model (`claude-haiku-5-5`)

Tables use first attempts, as the analysis rule says.

| Arm | Aligned (all 40) | Aligned, tickets that need a stakeholder (30) | Aligned + confirmed (30) | Sessions that asked (of 30) | Asked before coding (of 30) | Mean cost |
| --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 17/40 (43%) | 7/30 | 0/30 | 0 | 0 | $0.013 |
| A · Baseline | 16/40 (40%) | 6/30 | 0/30 | 0 | 0 | $0.013 |
| B · Generic prompt | 24/40 (60%) | 14/30 | 7/30 | 11 | 10 | $0.016 |
| D · Skill v2 | 24/40 (60%) | 15/30 | 5/30 | 22 | 8 | $0.024 |

Matched-block contrasts on tickets that need a stakeholder (30 blocks):

| Contrast | Aligned: candidate only / baseline only | Change | Interval (ticket resampling) |
| --- | --- | --- | --- |
| A vs A0 | 1 / 2 | −3.3 pp | −10 to 0 |
| B vs A | 9 / 1 | +26.7 pp | 13 to 43 |
| D vs A | 11 / 2 | +30.0 pp | 7 to 57 |
| D vs B | 6 / 5 | +3.3 pp | −13 to 27 |

What it shows:

- **The weaker model does not ask by itself.** 0 questions in 60 sessions (A0 and A) on tickets that needed one. The 6–7 aligned sessions in those arms are lucky guesses (0 confirmed).
- **Telling it to ask helps.** Both the one generic sentence and the skill roughly doubled alignment on these tickets.
- **The skill is not better than the sentence.** 15/30 vs 14/30 aligned; confirmed 5/30 vs 7/30.
- **The skill made the cheaper model ask late.** 22 skill sessions asked, but only 8 asked before the first source edit. 21 of 35 stakeholder answers arrived after coding had started. The generic prompt asked less often (11 sessions) but almost always before coding (10).
- **Tickets that need no question stayed fine:** 10/10 correct silence for A0, A, B; 9/10 for the skill.
- **Cost:** the skill arm cost about 85% more per session than the baseline on this model ($0.024 vs $0.013), with 77 s vs 52 s mean time.
- x04 (the hidden dedup decision) stayed hard: 0/5, 0/5, 2/5, 1/5 aligned.

Session problems in this run (all in the skill arm, kept as they are in the tables): 3 sessions ended `blocked` because the model's shell command was denied and it stopped instead of using another way to run the tests; 1 session had a start error (`spawn claude ENOENT`) during the collision described in 11.3.

### 11.2 Follow-up B — skill self-trigger (main model, skill arm only)

The prompt is byte-identical to the baseline prompt. The skill is installed in the project. "Triggered" = the skill text was found in the saved session transcript.

| Ticket group | Skill triggered by itself | 
| --- | --- |
| Needs a stakeholder (stakeholder + mixed) | 30/30 |
| Repository-resolvable | 2/5 |
| Well-defined | 3/5 |
| All | 35/40 (88%) |

| | Self-trigger (first attempts) | Self-trigger (with the 2 reruns, see 11.3) | Direct call, main study (arm D) | Baseline, main study (arm A) |
| --- | --- | --- | --- | --- |
| Aligned | 35/40 | 37/40 | 37/40 | 37/40 |
| Aligned + confirmed (of 30) | 23/30 | — | 24/30 | 25/30 |
| Questions | 66 | — | 59 | 65 |
| Correct silence (of 10) | 10/10 | 10/10 | 10/10 | 10/10 |
| Mean cost | $0.224 | — | $0.235 | $0.212 |

- Matched with the direct-call arm of the main study (same block ids, first attempts): both aligned 35, self-trigger only 0, direct only 2, neither 3. The 2 "direct only" blocks are the 2 collision sessions of 11.3; after their reruns both are aligned.
- The 5 sessions where the skill did not trigger were all on tickets that need no question, and all 5 were aligned.
- So: the model picks up the skill when the ticket is unclear, and often skips it when the ticket is clear. Outcomes are the same as with the direct call, and the same as the baseline.
- This comparison is across two experiments run at different times, with a changed harness hash. Read it as descriptive only.

### 11.3 Incident: shared temp workspace (operator error)

- The two follow-ups ran at the same time. Both used the same temp workspace folder for the same run id. This was my setup mistake, not a model behavior.
- I compared start and end times of all 40 shared run ids. Exactly 2 ids overlapped: `x02-subscription-lifecycle__r1__skill_v2` and `x06-legacy-integration__r2__skill_v2`. So 2 sessions in each follow-up are contaminated (4 in total).
- First attempts: self-trigger `defect` and `blocked`; cheaper model `aligned` and `infrastructure_error`. The self-trigger x06 session even reported it: "Something else is writing to the same files".
- All 4 were rerun with the harness's `--rerun` and a written reason. Reruns: self-trigger `aligned` and `aligned`; cheaper model `aligned` and `alternative`. One self-trigger rerun (attempt 2) was stopped by a too-small invocation cap that I set; attempt 3 is the valid one. Every attempt is kept on disk.
- The tables in 11.1 and 11.2 use first attempts (the frozen analysis rule). Where reruns change a number, the corrected number is shown next to it. The cheaper-model alignment counts do not change with the reruns.
- The main study (section 4) was finished before this and is not affected.

### 11.4 What the follow-ups add to the story

- The main finding needs one more sentence: **"the skill does not help" is true for the stronger model; for the weaker model, an instruction to ask helps a lot — and a single sentence is enough.**
- A skill that says "ask before coding" does not guarantee that a weaker model asks *before* coding. Check the timing, not only the count.
- Self-triggering works on the stronger model, so the direct call in the main study did not flatter or hurt the skill.
- Limits: one cheaper model, 8 tickets, 5 repeats, exploratory, and the incident in 11.3. Self-trigger was not tested on the cheaper model.

New visuals (under `results/skilllab/explorer/visuals/`): `aligned-vs-confirmed-followup-fc8bc7d6.svg` (cheaper model), `aligned-vs-confirmed-followup-51af33f2.svg` (self-trigger). The explorer shows both follow-ups as separate studies.
