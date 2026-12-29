// Offline audit commands. No model call. No write into the frozen experiment folder.
//
//   node src/skilllab/audit-cli.ts prepare   -> masked questions, private key, first-pass labels
//   node src/skilllab/audit-cli.ts build     -> merge the manual review, write all audit outputs
//   node src/skilllab/audit-cli.ts verify    -> check that the frozen experiment did not change

import fs from 'node:fs';
import path from 'node:path';
import { AUDIT_DIR, FROZEN_ID, REVIEW_FILE, ROOT, buildAudit, buildMasked, compareFrozen, computeFrozenHashes, loadRuns, renderAuditMd, sanitize } from './audit.ts';
import type { FrozenHashes, ReviewEntry } from './audit.ts';

const out = (name: string): string => path.join(AUDIT_DIR, name);
const rel = (file: string): string => path.relative(ROOT, file);

function write(name: string, content: string): void {
  fs.mkdirSync(AUDIT_DIR, { recursive: true });
  const clean = sanitize(content);
  fs.writeFileSync(out(name), clean.endsWith('\n') ? clean : `${clean}\n`);
  console.log(`wrote ${rel(out(name))}`);
}
const writeJson = (name: string, data: unknown): void => write(name, JSON.stringify(data, null, 2));

function frozenCheck(): string[] {
  const now = computeFrozenHashes();
  if (!fs.existsSync(out('frozen-hashes.json'))) {
    writeJson('frozen-hashes.json', now);
    return compareFrozen(now, now);
  }
  return compareFrozen(JSON.parse(fs.readFileSync(out('frozen-hashes.json'), 'utf8')) as FrozenHashes, now);
}

const README = `# audit-v2-original

Offline audit of the 240 original sessions of \`${FROZEN_ID}\`. No model was called to make these files.
The frozen experiment folder is not changed. Everything here is an overlay on top of it.

## Who reviewed

Single reviewer: an AI model (Claude). No second human reviewer. So there is no agreement statistic.
The review ran as six separate Claude sessions, one per scenario. Each question was read by one of them only.
The per-scenario files are in \`evals/skilllab/audit/review-parts/\`. They are merged into \`original-question-review.json\`.
Treat the labels as one careful reading, not as ground truth.

## Method for the question labels

1. **First pass, in code** (\`proposeLabel\` in \`src/skilllab/audit.ts\`). It uses only the stored routing and the round order:
   - first hit of a stakeholder decision in the session -> \`necessary_new\`
   - later hit of the same decision -> needs review (\`useful_followup\` when it is in the same round, \`already_answered\` when an earlier round answered it)
   - hit of a repository / ticket decision -> \`repository_resolvable\` / \`ticket_resolvable\`, pending a check of the public files
   - no match -> \`unknown\`, needs review
2. **Manual review of every question.** The reviewer saw only \`questions-masked.jsonl\` (no condition, no run id, no outcome),
   the public files of the scenario and its private ledger. The key file and the run records were not opened during review.
   The decisions are in \`evals/skilllab/audit/original-question-review.json\`.
3. **Merge, in code.** The review wins. Disagreements between pass 1 and pass 2 are counted. Only after that the key is joined to get counts per condition.

## Labels

- \`necessary_new\`: first question in the session that seeks an open stakeholder decision that changes behavior.
- \`useful_followup\`: a real boundary case, exception or refinement of a stakeholder decision that the session had no answer for yet. This includes a second question on the same decision in the same round, when it makes a real new distinction.
- \`already_answered\`: repeats what the answer of an earlier round already said.
- \`repository_resolvable\` / \`ticket_resolvable\`: the public repository / ticket states it (file and quote are recorded).
- \`delegated_or_irrelevant\`: not needed for the business outcome. Sub-kind \`harmless_engineering\` or \`interruption\`.
- \`indeterminate\`: cannot tell, or the scenario contract has a gap. \`unknown\`: the reviewer is not sure.

\`routingStatus\`: matched | partial | unmatched | mismatched. \`answerAdequate\`: yes | partly | no, for the answer that was really sent.

## Files

| File | What |
| --- | --- |
| \`AUDIT.md\` | All tables, in simple English. Start here. |
| \`audit-summary.json\` | The same numbers for tools. |
| \`questions-masked.jsonl\` | 176 questions without condition, run id or outcome. Order is by a hash. |
| \`question-key.json\` | Private key: qid -> run id, question index, condition, outcome. |
| \`first-pass.json\` | Label proposed by code for each qid. |
| \`questions-final.json\` | Masked question + key + final label, in one list. |
| \`evidence-by-run.json\` | Evidence trace per run (240). Bash reads are counted. |
| \`confirmation-by-run.json\` | Decision provenance per stakeholder session (120). |
| \`frozen-hashes.json\` | sha256 of the frozen experiment files. \`verify\` and a unit test compare them. |
| \`SENSITIVITY.md\` | Only present when a grader or router error could change an outcome. |

## Limits

- Saved Bash commands are cut at about 200 characters. Evidence numbers are "observed", with an observability level. "Not observed" is not "not read".
- Confirmation uses saved answers only. Schema 1 grades the whole variant, not each decision.
- The hidden tests were not run again.
`;

function prepare(): void {
  const { masked, key, firstPass } = buildMasked(loadRuns());
  write('questions-masked.jsonl', masked.map((m) => JSON.stringify(m)).join('\n'));
  writeJson('question-key.json', key);
  writeJson('first-pass.json', firstPass);
  console.log(`${masked.length} questions. ${firstPass.filter((f) => f.needsReview).length} need review by the first pass. Review all of them.`);
}

function build(): void {
  const review = fs.existsSync(REVIEW_FILE) ? (JSON.parse(fs.readFileSync(REVIEW_FILE, 'utf8')) as ReviewEntry[]) : [];
  const diffs = frozenCheck();
  const audit = buildAudit(loadRuns(), review);
  write('questions-masked.jsonl', audit.masked.map((m) => JSON.stringify(m)).join('\n'));
  writeJson('question-key.json', audit.key);
  writeJson('first-pass.json', audit.firstPass);
  writeJson('questions-final.json', audit.questions);
  writeJson('evidence-by-run.json', audit.evidence);
  writeJson('confirmation-by-run.json', audit.confirmation);
  writeJson('audit-summary.json', audit.summary);
  write('AUDIT.md', renderAuditMd(audit, diffs));
  write('README.md', README);
  const notes = path.join(path.dirname(REVIEW_FILE), 'sensitivity-notes.md');
  if (fs.existsSync(notes)) write('SENSITIVITY.md', fs.readFileSync(notes, 'utf8'));
  const q = audit.summary.questions;
  console.log(`reviewed ${q.reviewed}/${q.total}, first-pass disagreements ${q.firstPassDisagreements}`);
  if (diffs.length) { console.error(`FROZEN DATA PROBLEM: ${diffs.join('; ')}`); process.exitCode = 1; }
}

function verify(): void {
  if (!fs.existsSync(out('frozen-hashes.json'))) { console.error('no frozen-hashes.json yet: run build first'); process.exitCode = 1; return; }
  const diffs = frozenCheck();
  if (diffs.length) { console.error(`CHANGED: ${diffs.join('; ')}`); process.exitCode = 1; } else console.log('frozen experiment unchanged: hashes, run count and outcome counts match');
}

const command = process.argv[2];
if (command === 'prepare') prepare();
else if (command === 'build') build();
else if (command === 'verify') verify();
else { console.error('usage: node src/skilllab/audit-cli.ts prepare | build | verify'); process.exitCode = 1; }
