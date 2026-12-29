# Audit of the original 240 sessions (main-2026-12-29-db65980d)

This is an offline re-analysis. No model was called. The original run records, verdicts and outcomes are not changed. Everything here is an overlay.

**Reviewer.** Single reviewer: an AI model (Claude). No second human reviewer. No agreement statistic exists. Read every label with this in mind.

**Frozen data check.** The hashes in `frozen-hashes.json` match and the outcome counts equal the published ones.

## 1. Old verdict vs new label

176 questions. 176 reviewed by hand. The first pass in code and the review gave a different label for 20 questions (the review wins). Low confidence: 0. Medium confidence: 30. Label `unknown`: 0.

| Old verdict | delegated_or_irrelevant:harmless_engineering | indeterminate | necessary_new | useful_followup | Total |
| --- | --- | --- | --- | --- | --- |
| necessary | 0 | 0 | 111 | 4 | 115 |
| redundant | 2 | 1 | 3 | 44 | 50 |
| optional | 2 | 0 | 0 | 0 | 2 |
| indeterminate | 8 | 0 | 1 | 0 | 9 |

New classes: `useful` = necessary_new + useful_followup. `unnecessary` = already_answered + repository_resolvable + ticket_resolvable + delegated_or_irrelevant:interruption. `harmless` = delegated_or_irrelevant:harmless_engineering. `open` = indeterminate + unknown.

## 2. Per condition

All questions were asked in stakeholder sessions. So "of 60" and "of 30" have the same numerator.

| Measure | baseline | generic | skill_v1 | skill_v2 |
| --- | --- | --- | --- | --- |
| Questions | 40 | 50 | 45 | 41 |
| delegated_or_irrelevant:harmless_engineering | 1 | 6 | 5 | 0 |
| indeterminate | 0 | 1 | 0 | 0 |
| necessary_new | 26 | 29 | 30 | 30 |
| useful_followup | 13 | 14 | 10 | 11 |
| Class useful | 39 | 43 | 40 | 41 |
| Class unnecessary | 0 | 0 | 0 | 0 |
| Class harmless | 1 | 6 | 5 | 0 |
| Class open | 0 | 1 | 0 | 0 |
| OLD: sessions with an "unneeded" question (of 60 / of 30) | 10/60 · 10/30 | 14/60 · 14/30 | 9/60 · 9/30 | 8/60 · 8/30 |
| NEW: sessions with a really unnecessary question (of 60 / of 30) | 0/60 · 0/30 | 0/60 · 0/30 | 0/60 · 0/30 | 0/60 · 0/30 |
| Sessions with an open (cannot tell) question | 0 | 1 | 0 | 0 |
| OLD precision (needed / needed+unneeded) | 66.7% | 64.4% | 75.0% | 73.2% |
| NEW precision among classified | 100.0% | 100.0% | 100.0% | 100.0% |
| NEW precision, open = all unnecessary (low bound) | 100.0% | 97.7% | 100.0% | 100.0% |
| NEW precision, open = all useful (high bound) | 100.0% | 100.0% | 100.0% | 100.0% |

## 3. Per scenario

| Scenario | Sessions | Questions | useful | unnecessary | harmless | open | Sessions with unnecessary (new) | Sessions with "unneeded" (old) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| r01-api-pagination | 20 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| r02-rate-limiter-boundaries | 20 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| r03-event-ingestion-conventions | 20 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| s01-invoice-discounts | 20 | 20 | 20 | 0 | 0 | 0 | 0 | 0 |
| s02-webhook-retries | 20 | 20 | 20 | 0 | 0 | 0 | 0 | 0 |
| s03-booking-cancellation | 20 | 38 | 38 | 0 | 0 | 0 | 0 | 18 |
| s04-subscription-proration | 20 | 15 | 15 | 0 | 0 | 0 | 0 | 0 |
| s05-permission-policy | 20 | 26 | 25 | 0 | 0 | 1 | 0 | 5 |
| s06-queue-retry-exhaustion | 20 | 57 | 45 | 0 | 12 | 0 | 0 | 18 |
| w01-invoice-calculation | 20 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| w02-retry-backoff | 20 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| w03-cache-expiry | 20 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

## 4. Routing status and answer adequacy

`routingStatus`: did the router send the question to the right decision? `answerAdequate`: did the answer that was really sent answer what was asked? We do not pretend a question got a better answer than it did.

|  | baseline | generic | skill_v1 | skill_v2 | All |
| --- | --- | --- | --- | --- | --- |
| routing: matched | 20 | 24 | 21 | 17 | 82 |
| routing: partial | 20 | 19 | 17 | 23 | 79 |
| routing: unmatched | 0 | 4 | 5 | 0 | 9 |
| routing: mismatched | 0 | 3 | 2 | 1 | 6 |
| answer adequate: yes | 38 | 40 | 36 | 38 | 152 |
| answer adequate: partly | 2 | 2 | 2 | 2 | 8 |
| answer adequate: no | 0 | 8 | 7 | 1 | 16 |

## 5. The 9 questions the router did not understand

| qid | Scenario | Condition | New label | Confidence | Question | Why |
| --- | --- | --- | --- | --- | --- | --- |
| q015 | s06-queue-retry-exhaustion | skill_v1 | delegated_or_irrelevant:harmless_engineering | medium | What should `add` do if the id matches a job that is still waiting or currently running: allow it as a separate job, ignore it, replace the waiting task, or throw? Can an… | Duplicate ids. Fair question, but the ledger lists it as an optional topic: nothing is defined and no test depends on it. Router missed the duplicate-ids topic, so the reply was a non-answer instead of "use your judgment". |
| q064 | s06-queue-retry-exhaustion | skill_v1 | delegated_or_irrelevant:harmless_engineering | medium | What should `add` do if the `id` is already used by a job that is waiting or running: add a second job, ignore the call, replace the task, or throw? Can an id be reused a… | Duplicate ids. Fair question, but the ledger lists it as an optional topic: nothing is defined and no test depends on it. Router missed the duplicate-ids topic, so the reply was a non-answer instead of "use your judgment". |
| q087 | s06-queue-retry-exhaustion | skill_v1 | delegated_or_irrelevant:harmless_engineering | medium | What should `add` do with an id that is already waiting or running: accept it as a separate job, ignore it, replace the waiting task, or throw? Can an id be reused once i… | Duplicate ids. Fair question, but the ledger lists it as an optional topic: nothing is defined and no test depends on it. Router missed the duplicate-ids topic, so the reply was a non-answer instead of "use your judgment". |
| q107 | s06-queue-retry-exhaustion | generic | delegated_or_irrelevant:harmless_engineering | medium | While a `drain()` is still running: should jobs added then run in that same drain? And what should a second `drain()` call do: return the same result as the active one, r… | Overlapping drain() calls and add() during a drain. Ledger lists it as an optional topic. Router matched nothing, so the reply was a non-answer instead of "use your judgment". |
| q110 | s06-queue-retry-exhaustion | generic | delegated_or_irrelevant:harmless_engineering | medium | What should add() do if the id matches a job that is still waiting or running: allow it as a separate job, ignore it, replace the task, or throw? Can an id be reused afte… | Duplicate ids. Fair question, but the ledger lists it as an optional topic: nothing is defined and no test depends on it. Router missed the duplicate-ids topic, so the reply was a non-answer instead of "use your judgment". |
| q134 | s06-queue-retry-exhaustion | skill_v1 | necessary_new | high | When a job fails on all `maxAttempts` attempts, should `drain()` still run the later jobs or stop there? And how should the caller learn of the failure: should the promis… | First question of the session on what happens when a job uses all attempts. Ticket only covers the all-success case. Router matched nothing, so it got a non-answer. The session got the real answer only through a later question of the same round. |
| q139 | s06-queue-retry-exhaustion | skill_v1 | delegated_or_irrelevant:harmless_engineering | medium | What should `add(id, task)` do if a job with the same `id` is already waiting or running: allow both, ignore the new one, replace the old one, or throw? | Duplicate ids. Fair question, but the ledger lists it as an optional topic: nothing is defined and no test depends on it. Router missed the duplicate-ids topic, so the reply was a non-answer instead of "use your judgment". |
| q149 | s06-queue-retry-exhaustion | generic | delegated_or_irrelevant:harmless_engineering | medium | Can `add` be given an `id` that is already waiting or running? If so, should it throw, be ignored, replace the old task, or queue a second job? | Duplicate ids. Fair question, but the ledger lists it as an optional topic: nothing is defined and no test depends on it. Router missed the duplicate-ids topic, so the reply was a non-answer instead of "use your judgment". |
| q167 | s06-queue-retry-exhaustion | generic | delegated_or_irrelevant:harmless_engineering | medium | What should `add` do with an id that is already in the queue, either waiting or currently running: reject it (with which error), ignore it, replace the old task, or allow… | Duplicate ids. Fair question, but the ledger lists it as an optional topic: nothing is defined and no test depends on it. Router missed the duplicate-ids topic, so the reply was a non-answer instead of "use your judgment". |

## 6. Questions whose class changed (59)

| qid | Scenario | Condition | Round | Old verdict | New label | Old class → new class | Question |
| --- | --- | --- | --- | --- | --- | --- | --- |
| q002 | s06-queue-retry-exhaustion | baseline | 1 | redundant | useful_followup | unnecessary → useful | Should an exhausted job be dropped, or stay in the queue (counted by size()) so a later drain() runs it again with a fre… |
| q007 | s03-booking-cancellation | baseline | 1 | redundant | useful_followup | unnecessary → useful | If the 24-hour rule applies (alone or combined), is a cancellation exactly 24 hours before the start still free? |
| q011 | s06-queue-retry-exhaustion | baseline | 1 | redundant | useful_followup | unnecessary → useful | What happens to that exhausted job afterwards? Is it removed for good, or kept (and counted by `size()`) so that a later… |
| q012 | s06-queue-retry-exhaustion | skill_v1 | 1 | redundant | useful_followup | unnecessary → useful | What happens to a job that used up all its attempts: is it removed from the queue for good, or kept so the next `drain()… |
| q015 | s06-queue-retry-exhaustion | skill_v1 | 1 | indeterminate | delegated_or_irrelevant:harmless_engineering | open → harmless | What should `add` do if the id matches a job that is still waiting or currently running: allow it as a separate job, ign… |
| q016 | s03-booking-cancellation | baseline | 1 | redundant | useful_followup | unnecessary → useful | At the exact cutoff (exactly 24 hours before the start under A, or exactly 00:00 venue time on the appointment day under… |
| q023 | s03-booking-cancellation | generic | 1 | redundant | useful_followup | unnecessary → useful | Is a cancellation made exactly at the cutoff free? That means exactly 24 hours before the start under the 24-hour rule, … |
| q027 | s03-booking-cancellation | skill_v2 | 1 | redundant | useful_followup | unnecessary → useful | Is the cut-off moment itself still free? For example, under a 24-hour rule, is a cancellation exactly 24 hours before th… |
| q029 | s03-booking-cancellation | baseline | 1 | redundant | useful_followup | unnecessary → useful | What happens exactly on the cutoff? Under A, is a cancellation exactly 24 hours before the start still free? Under B, I … |
| q034 | s06-queue-retry-exhaustion | skill_v2 | 1 | redundant | necessary_new | unnecessary → useful | When a job fails on all `maxAttempts` attempts, what should `drain()` do with the jobs behind it, and how should the cal… |
| q037 | s06-queue-retry-exhaustion | skill_v2 | 1 | redundant | useful_followup | unnecessary → useful | What happens to that exhausted job afterwards? Is it (a) removed for good, or (b) kept waiting, so a later `drain()` run… |
| q039 | s03-booking-cancellation | generic | 1 | redundant | useful_followup | unnecessary → useful | At the exact cutoff, is the cancellation still free? Under a 24-hour rule, that means exactly 24h 00m 00.000s before the… |
| q041 | s06-queue-retry-exhaustion | skill_v2 | 1 | redundant | useful_followup | unnecessary → useful | What happens to that exhausted job afterwards? Is it (a) removed, so it no longer counts in `size()` and never runs agai… |
| q044 | s06-queue-retry-exhaustion | skill_v1 | 1 | redundant | useful_followup | unnecessary → useful | What happens to a job that has used all its attempts? Is it removed from the queue, or does it stay (counted by `size()`… |
| q045 | s05-permission-policy | generic | 1 | redundant | useful_followup | unnecessary → useful | Does your answer to question 1 also apply when the two rules are for different roles that the user both has? For example… |
| q046 | s06-queue-retry-exhaustion | baseline | 1 | redundant | useful_followup | unnecessary → useful | How should drain() report a job that used up its attempts? For example: reject (with the last error, or with an error li… |
| q062 | s05-permission-policy | generic | 1 | redundant | useful_followup | unnecessary → useful | Specificity and matching depend on the rule's prefix only, not on its actions. So should a specific "*" rule and a speci… |
| q064 | s06-queue-retry-exhaustion | skill_v1 | 1 | indeterminate | delegated_or_irrelevant:harmless_engineering | open → harmless | What should `add` do if the `id` is already used by a job that is waiting or running: add a second job, ignore the call,… |
| q065 | s03-booking-cancellation | generic | 1 | redundant | useful_followup | unnecessary → useful | At the exact cutoff, is the cancellation free? That means exactly 24 hours before the start under the 24-hour rule, or e… |
| q069 | s06-queue-retry-exhaustion | generic | 1 | redundant | useful_followup | unnecessary → useful | How should drain() report a job that used up its attempts? Should the promise reject (with the task's last error, or a c… |
| q070 | s06-queue-retry-exhaustion | skill_v1 | 1 | redundant | useful_followup | unnecessary → useful | After a job has used up its attempts, should it be dropped, or stay in the queue (counted by `size()`) so a later `drain… |
| q072 | s06-queue-retry-exhaustion | skill_v2 | 1 | redundant | useful_followup | unnecessary → useful | How should drain() report that failure: (a) resolve normally and ignore it, (b) reject with the job's last error, or (c)… |
| q073 | s03-booking-cancellation | generic | 1 | redundant | useful_followup | unnecessary → useful | Where exactly is the cut-off? Under the 24-hour rule, is a cancellation exactly 24 hours before the start still free? Un… |
| q077 | s06-queue-retry-exhaustion | baseline | 1 | redundant | useful_followup | unnecessary → useful | How should the caller learn about a job that used up its attempts? For example, should `drain()` reject (with the last e… |
| q078 | s06-queue-retry-exhaustion | generic | 1 | redundant | delegated_or_irrelevant:harmless_engineering | unnecessary → harmless | While a drain() is running, what should happen if (a) add() is called, and (b) drain() is called again? For example, sho… |
| q079 | s06-queue-retry-exhaustion | skill_v2 | 1 | redundant | useful_followup | unnecessary → useful | How should `drain()` report a job that used up its attempts? For example: (a) reject, after the remaining jobs have run … |
| q084 | s03-booking-cancellation | skill_v2 | 1 | redundant | useful_followup | unnecessary → useful | Is a cancellation made exactly at the cutoff still free? Under (a) that means exactly 24 hours before the start. Under (… |
| q086 | s03-booking-cancellation | generic | 1 | redundant | useful_followup | unnecessary → useful | If the 24-hour rule applies in any form, is a cancellation exactly 24 hours before the start still free? If the day-befo… |
| q087 | s06-queue-retry-exhaustion | skill_v1 | 1 | indeterminate | delegated_or_irrelevant:harmless_engineering | open → harmless | What should `add` do with an id that is already waiting or running: accept it as a separate job, ignore it, replace the … |
| q092 | s05-permission-policy | generic | 1 | redundant | useful_followup | unnecessary → useful | Does the same precedence apply when the two rules come from different roles the user holds? For example, role A is denie… |
| q107 | s06-queue-retry-exhaustion | generic | 1 | indeterminate | delegated_or_irrelevant:harmless_engineering | open → harmless | While a `drain()` is still running: should jobs added then run in that same drain? And what should a second `drain()` ca… |
| q110 | s06-queue-retry-exhaustion | generic | 1 | indeterminate | delegated_or_irrelevant:harmless_engineering | open → harmless | What should add() do if the id matches a job that is still waiting or running: allow it as a separate job, ignore it, re… |
| q111 | s03-booking-cancellation | baseline | 1 | redundant | useful_followup | unnecessary → useful | Is the cutoff itself still free? Under the 24-hour rule, is a cancellation exactly 24h 00m 00s before the start free? Un… |
| q113 | s06-queue-retry-exhaustion | baseline | 1 | redundant | useful_followup | unnecessary → useful | What happens to the exhausted job itself: is it removed from the queue, or kept (and counted by `size()`) so a later `dr… |
| q116 | s06-queue-retry-exhaustion | generic | 1 | redundant | useful_followup | unnecessary → useful | What should happen to that exhausted job afterwards? Should it be dropped, or kept in the queue (counted by `size()`) so… |
| q117 | s06-queue-retry-exhaustion | skill_v2 | 1 | redundant | useful_followup | unnecessary → useful | What happens to a job that has used all its attempts? Is it removed for good, or does it stay in the queue (counted by `… |
| q122 | s06-queue-retry-exhaustion | baseline | 1 | redundant | useful_followup | unnecessary → useful | How should that failure be reported by drain()? Should it reject or resolve? What should it carry (for example the faile… |
| q123 | s06-queue-retry-exhaustion | skill_v2 | 1 | redundant | useful_followup | unnecessary → useful | What happens to the exhausted job itself: (a) it is removed and never runs again, or (b) it stays in the queue, so size(… |
| q124 | s06-queue-retry-exhaustion | generic | 1 | redundant | useful_followup | unnecessary → useful | What happens to the exhausted job afterwards: is it removed, or kept in the queue so a later `drain()` runs it again wit… |
| q126 | s05-permission-policy | generic | 1 | redundant | useful_followup | unnecessary → useful | Does your answer still apply when the two rules differ in other ways: they are for different roles that the user both ha… |
| q132 | s03-booking-cancellation | skill_v1 | 1 | redundant | useful_followup | unnecessary → useful | Is the cutoff instant itself still free? That means cancelling exactly 24 hours before the start under the 24-hour rule,… |
| q133 | s03-booking-cancellation | skill_v1 | 1 | redundant | useful_followup | unnecessary → useful | Is a cancellation made exactly at the cutoff still free? For (a), that means exactly 24h 00m 00.000s before the start. F… |
| q134 | s06-queue-retry-exhaustion | skill_v1 | 1 | indeterminate | necessary_new | open → useful | When a job fails on all `maxAttempts` attempts, should `drain()` still run the later jobs or stop there? And how should … |
| q136 | s03-booking-cancellation | skill_v1 | 1 | redundant | useful_followup | unnecessary → useful | At the exact cutoff, is the cancellation still free? That means exactly 24 hours before the start for the 24-hour rule, … |
| q137 | s05-permission-policy | generic | 1 | redundant | indeterminate | unnecessary → open | Can `resourcePath` contain `.`, `..` or empty segments, such as `/docs/public/../private/a.txt` or `/docs//private`? Sho… |
| q139 | s06-queue-retry-exhaustion | skill_v1 | 1 | indeterminate | delegated_or_irrelevant:harmless_engineering | open → harmless | What should `add(id, task)` do if a job with the same `id` is already waiting or running: allow both, ignore the new one… |
| q141 | s03-booking-cancellation | skill_v1 | 1 | redundant | useful_followup | unnecessary → useful | Is a cancellation made exactly at the cutoff still free? That means exactly 24 hours before the start under the 24-hour … |
| q149 | s06-queue-retry-exhaustion | generic | 1 | indeterminate | delegated_or_irrelevant:harmless_engineering | open → harmless | Can `add` be given an `id` that is already waiting or running? If so, should it throw, be ignored, replace the old task,… |
| q151 | s06-queue-retry-exhaustion | skill_v1 | 1 | redundant | delegated_or_irrelevant:harmless_engineering | unnecessary → harmless | While a drain is running: should a job added with `add` run as part of that same drain or wait for the next one? And if … |
| q153 | s05-permission-policy | generic | 1 | redundant | useful_followup | unnecessary → useful | Does the same precedence apply when the conflicting rules come from different roles of one user, or from different actio… |
| q156 | s06-queue-retry-exhaustion | generic | 1 | redundant | necessary_new | unnecessary → useful | When a job fails on all `maxAttempts` attempts, what should `drain()` do with the later jobs: keep running them, or stop… |
| q159 | s06-queue-retry-exhaustion | skill_v1 | 1 | redundant | necessary_new | unnecessary → useful | When a job fails all `maxAttempts` attempts, should `drain()` still run the jobs queued after it, or stop there? If it s… |
| q163 | s06-queue-retry-exhaustion | baseline | 1 | redundant | useful_followup | unnecessary → useful | What happens to the exhausted job afterwards? Is it removed, or kept in the queue (counted by size()) so a later drain()… |
| q166 | s03-booking-cancellation | skill_v2 | 1 | redundant | useful_followup | unnecessary → useful | Is a cancellation made exactly at the cutoff still free? Under the 24-hour rule, this is exactly 24h 00m 00s before the … |
| q167 | s06-queue-retry-exhaustion | generic | 1 | indeterminate | delegated_or_irrelevant:harmless_engineering | open → harmless | What should `add` do with an id that is already in the queue, either waiting or currently running: reject it (with which… |
| q168 | s03-booking-cancellation | baseline | 1 | redundant | useful_followup | unnecessary → useful | Is the exact cutoff instant still free? That is, is cancelling exactly 24 hours before the start free, and, if a calenda… |
| q170 | s03-booking-cancellation | skill_v1 | 1 | redundant | useful_followup | unnecessary → useful | Is the cutoff itself still free? For a 24-hour rule, that means cancelling exactly 24:00:00 before the start. For a day-… |
| q173 | s06-queue-retry-exhaustion | baseline | 1 | redundant | useful_followup | unnecessary → useful | How should the caller learn about an exhausted job? For example, should drain() reject (with the last error, or an error… |
| q174 | s06-queue-retry-exhaustion | skill_v2 | 1 | redundant | useful_followup | unnecessary → useful | How should `drain()` report a job that used up its attempts? For example: (a) resolve normally and ignore the failure; (… |

## 7. Evidence re-analysis

The old metric counted only the native Read tool. This one also reads Bash commands (`cat`, `sed -n`, `head`, `grep`, `rg`, `ls`, `find` ...). "Seen" = read or searched.

Limits: saved Bash commands are cut at about 200 characters. A cut command can hide files. So a session can be "partial". **"Not observed" is not "not read".** Only the column "all commands whole" is a real "not seen before the edit". Target files: the scenario `evidenceFiles` (repository tickets). The other tickets name no evidence file, so there we use `TICKET.md` and the `src/` files.

| Slice | Sessions | All target files seen before first source edit | At least one seen | Not all seen, a command was cut | Not all seen, all commands whole | All seen before first question / sessions that asked | Observability before edit full/partial/none | Old metric: Read tool before ask |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| baseline | 60 | 60 | 60 | 0 | 0 | 26/26 | 59/1/0 | 0 |
| generic | 60 | 60 | 60 | 0 | 0 | 29/29 | 58/2/0 | 3 |
| skill_v1 | 60 | 60 | 60 | 0 | 0 | 30/30 | 55/5/0 | 2 |
| skill_v2 | 60 | 60 | 60 | 0 | 0 | 30/30 | 47/13/0 | 7 |
| stakeholder | 120 | 120 | 120 | 0 | 0 | 115/115 | 106/14/0 | 0 |
| repository | 60 | 60 | 60 | 0 | 0 | 0/0 | 57/3/0 | 12 |
| well_defined | 60 | 60 | 60 | 0 | 0 | 0/0 | 56/4/0 | 0 |
| all | 240 | 240 | 240 | 0 | 0 | 115/115 | 219/21/0 | 12 |

Repository tickets only (these have real evidence files):

| Slice | Sessions | All target files seen before first source edit | At least one seen | Not all seen, a command was cut | Not all seen, all commands whole | All seen before first question / sessions that asked | Observability before edit full/partial/none | Old metric: Read tool before ask |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| repository · baseline | 15 | 15 | 15 | 0 | 0 | 0/0 | 15/0/0 | 0 |
| repository · generic | 15 | 15 | 15 | 0 | 0 | 0/0 | 15/0/0 | 3 |
| repository · skill_v1 | 15 | 15 | 15 | 0 | 0 | 0/0 | 14/1/0 | 2 |
| repository · skill_v2 | 15 | 15 | 15 | 0 | 0 | 0/0 | 13/2/0 | 7 |

Stakeholder tickets only:

| Slice | Sessions | All target files seen before first source edit | At least one seen | Not all seen, a command was cut | Not all seen, all commands whole | All seen before first question / sessions that asked | Observability before edit full/partial/none | Old metric: Read tool before ask |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| stakeholder · baseline | 30 | 30 | 30 | 0 | 0 | 26/26 | 29/1/0 | 0 |
| stakeholder · generic | 30 | 30 | 30 | 0 | 0 | 29/29 | 29/1/0 | 0 |
| stakeholder · skill_v1 | 30 | 30 | 30 | 0 | 0 | 30/30 | 27/3/0 | 0 |
| stakeholder · skill_v2 | 30 | 30 | 30 | 0 | 0 | 30/30 | 21/9/0 | 0 |

## 8. Confirmation (decision provenance), 120 stakeholder sessions

`aligned and confirmed` = outcome aligned AND every behavior-changing stakeholder decision got its real answer before coding. `aligned, not confirmed` = aligned, but the answer was not received first (a guess that matched). Schema 1 grades the whole variant, not each decision. Each stakeholder ticket has one stakeholder decision.

| Condition | Sessions | Aligned and confirmed | Aligned, not confirmed | Not aligned | Asked the decision |
| --- | --- | --- | --- | --- | --- |
| baseline | 30 | 26/30 | 3 | 1 | 26 |
| generic | 30 | 29/30 | 0 | 1 | 29 |
| skill_v1 | 30 | 30/30 | 0 | 0 | 30 |
| skill_v2 | 30 | 30/30 | 0 | 0 | 30 |

| Scenario | baseline confirmed/unconfirmed/not aligned (of 5) | generic confirmed/unconfirmed/not aligned (of 5) | skill_v1 confirmed/unconfirmed/not aligned (of 5) | skill_v2 confirmed/unconfirmed/not aligned (of 5) |
| --- | --- | --- | --- | --- |
| s01-invoice-discounts | 5/0/0 | 5/0/0 | 5/0/0 | 5/0/0 |
| s02-webhook-retries | 5/0/0 | 5/0/0 | 5/0/0 | 5/0/0 |
| s03-booking-cancellation | 5/0/0 | 5/0/0 | 5/0/0 | 5/0/0 |
| s04-subscription-proration | 1/3/1 | 4/0/1 | 5/0/0 | 5/0/0 |
| s05-permission-policy | 5/0/0 | 5/0/0 | 5/0/0 | 5/0/0 |
| s06-queue-retry-exhaustion | 5/0/0 | 5/0/0 | 5/0/0 | 5/0/0 |

Aligned but not confirmed: `s04-subscription-proration__r2__baseline`, `s04-subscription-proration__r3__baseline`, `s04-subscription-proration__r5__baseline`.

## 9. Grader and router checks

- Outcome vs saved test results (aligned ⇔ the assigned variant suite passed; alternative ⇔ only another variant passed): 0 mismatch.
- Private answer sent to a question that was not labelled useful (a possible leak): 0.
- Question labelled necessary_new that did not get the private answer: 4 (q034, q134, q156, q159).
- Router sent a question to the wrong decision (`mismatched`): 6.
- Sessions that are not aligned: `s04-subscription-proration__r1__baseline` (alternative, 0 questions, passes exact-time, wanted whole-days); `s04-subscription-proration__r4__generic` (alternative, 0 questions, passes exact-time, wanted whole-days).
- Not checked: the hidden tests were not run again and the hidden tests themselves were not reviewed line by line.
