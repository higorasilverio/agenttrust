import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { AUDIT_DIR, EXPECTED_OUTCOMES, FROZEN_DIR, SCENARIOS_DIR, buildMasked, classOfLabel, compareFrozen, computeFrozenHashes, loadRuns, mergeReview, proposeLabel, sanitize } from './audit.ts';
import type { FrozenHashes, ReviewEntry } from './audit.ts';
import { publicFilesOf, traceEvidence } from './evidence.ts';
import type { ScenarioSpec } from './types.ts';

const FILES = ['TICKET.md', 'docs/api.md', 'src/index.ts', 'src/pagination.ts', 'src/handlers/order.ts', 'tests/index.test.ts'];
const bash = (target: string, call = 1) => ({ call, tool: 'Bash', target });

// ---- evidence tracker ----

test('evidence: native Read is a read, absolute workspace paths are made relative', () => {
  const { events, summary } = traceEvidence([{ call: 1, tool: 'Read', target: 'src/index.ts' }, { call: 1, tool: 'Read', target: '/private/var/folders/x/T/lab/ws/run-1/docs/api.md' }], FILES);
  assert.deepEqual(events.map((e) => [e.kind, e.via, e.paths]), [['read', 'native', ['src/index.ts']], ['read', 'native', ['docs/api.md']]]);
  assert.equal(summary.files['src/index.ts']!.read, 1);
  assert.equal(summary.files['docs/api.md']!.read, 2);
  assert.equal(summary.files['TICKET.md']!.read, null);
  assert.equal(summary.observability, 'full');
});

test('evidence: cat a b; ls -R src tests; cat src/* tests/*', () => {
  const { events, summary } = traceEvidence([bash('cat TICKET.md docs/api.md; ls -R src tests; cat src/* tests/*')], FILES);
  assert.deepEqual(events.map((e) => e.kind), ['read', 'discover', 'read']);
  assert.deepEqual(events[0]!.paths, ['TICKET.md', 'docs/api.md']);
  assert.deepEqual([...events[1]!.paths].sort(), ['src/handlers/order.ts', 'src/index.ts', 'src/pagination.ts', 'tests/index.test.ts']);
  // src/* does not go into sub folders
  assert.deepEqual(events[2]!.paths, ['src/index.ts', 'src/pagination.ts', 'tests/index.test.ts']);
  assert.equal(summary.files['src/handlers/order.ts']!.discovered, 1);
  assert.equal(summary.files['src/handlers/order.ts']!.read, null);
  assert.ok(events.every((e) => e.via === 'bash' && e.order === 1));
});

test('evidence: sed -n, head -n, globs with **, a cd prefix and a for loop', () => {
  const t = traceEvidence([
    bash("sed -n '1,80p' docs/api.md"),
    bash('cd /private/var/folders/x/T/lab/ws/run-1 && head -n 20 src/**/*.ts | cat'),
    bash('cd src && cat index.ts handlers/*'),
    bash('for f in TICKET.md docs/*; do echo "== $f"; cat $f; done'),
  ], FILES);
  const reads = (order: number): string[] => t.events.filter((e) => e.order === order && e.kind === 'read').flatMap((e) => e.paths).sort();
  assert.deepEqual(reads(1), ['docs/api.md']);
  assert.deepEqual(reads(2), ['src/handlers/order.ts', 'src/index.ts', 'src/pagination.ts']);
  assert.deepEqual(reads(3), ['src/handlers/order.ts', 'src/index.ts']);
  assert.deepEqual(reads(4), ['TICKET.md', 'docs/api.md']);
});

test('evidence: grep -rn and rg put files in the search scope', () => {
  const a = traceEvidence([bash('grep -rn "limit" src docs')], FILES);
  assert.equal(a.events[0]!.kind, 'search');
  assert.deepEqual([...a.events[0]!.paths].sort(), ['docs/api.md', 'src/handlers/order.ts', 'src/index.ts', 'src/pagination.ts']);
  assert.equal(a.summary.files['docs/api.md']!.searched, 1);
  assert.equal(a.summary.files['TICKET.md']!.searched, null);
  const b = traceEvidence([bash('rg -n foo')], FILES);
  assert.deepEqual([...b.events[0]!.paths].sort(), [...FILES].sort());
  // grep on piped text has no file scope
  const c = traceEvidence([bash('ls src | grep index')], FILES);
  assert.deepEqual(c.events.map((e) => [e.kind, e.paths.length]), [['discover', 2], ['search', 0]]);
});

test('evidence: Glob and Grep tools', () => {
  const t = traceEvidence([{ call: 1, tool: 'Glob', target: 'src/**/*.ts' }, { call: 1, tool: 'Grep', target: 'docs' }, { call: 1, tool: 'Grep', target: 'cursor' }], FILES);
  assert.deepEqual(t.events.map((e) => e.kind), ['discover', 'search', 'search']);
  assert.equal(t.events[0]!.paths.length, 3);
  assert.deepEqual(t.events[1]!.paths, ['docs/api.md']);
  assert.equal(t.events[2]!.paths.length, FILES.length); // unknown target = the whole workspace was in scope
});

test('evidence: Bash writes into src are edits', () => {
  const heredoc = "python3 - <<'E'\np='src/index.ts'\ns=open(p).read()\ns=s.replace('a','b')\nopen(p,'w').write(s)\nE";
  for (const command of [heredoc, "cat > src/index.ts <<'EOF'\nexport const x = 1;\nEOF", 'echo "x" >> src/index.ts', "sed -i '' 's/a/b/' src/index.ts", 'printf x | tee src/index.ts', 'cp /tmp/new.ts src/index.ts',
    "apply_patch <<'P'\n*** Begin Patch\n*** Update File: src/index.ts\n@@\n-a\n+b\n*** End Patch\nP", "node -e \"require('fs').writeFileSync('src/index.ts','x')\""]) {
    const t = traceEvidence([bash(command)], FILES);
    assert.equal(t.summary.firstSourceEdit, 1, command);
    assert.ok(t.events.some((e) => e.kind === 'edit' && e.paths.includes('src/index.ts')), command);
  }
  // not an edit of src: a test file, /dev/null, a pure read
  for (const command of ['echo x > tests/new.test.ts', 'cat src/index.ts 2>/dev/null', 'npm test > /dev/null 2>&1', "sed -n '1,5p' src/index.ts"]) {
    assert.equal(traceEvidence([bash(command)], FILES).summary.firstSourceEdit, null, command);
  }
  assert.equal(traceEvidence([{ call: 1, tool: 'Write', target: 'tests/a.test.ts' }, { call: 1, tool: 'Edit', target: 'src/index.ts' }], FILES).summary.firstSourceEdit, 2);
});

test('evidence: a cut command gives partial, an empty timeline gives none', () => {
  const long = `cat TICKET.md; ${'echo aaaaaaaaaaaaaaaaaaaa; '.repeat(8)}cat src/ind`.slice(0, 200);
  const t = traceEvidence([bash(long)], FILES);
  assert.ok(t.events.every((e) => e.truncated));
  assert.equal(t.summary.observability, 'partial');
  assert.equal(t.summary.truncatedCommands, 1);
  assert.equal(t.summary.files['TICKET.md']!.read, 1);
  const empty = traceEvidence([], FILES);
  assert.equal(empty.summary.observability, 'none');
  assert.equal(empty.summary.files['TICKET.md']!.seenBeforeEdit, false);
  // a cut command after the first edit does not make the part before the edit partial
  const late = traceEvidence([bash('cat TICKET.md'), { call: 1, tool: 'Edit', target: 'src/index.ts' }, bash(long)], FILES);
  assert.equal(late.summary.observability, 'partial');
  assert.equal(late.summary.observabilityBeforeEdit, 'full');
});

test('evidence: a read after the first edit is ordered after it, also inside one command', () => {
  const t = traceEvidence([bash('cat TICKET.md'), { call: 1, tool: 'Edit', target: 'src/index.ts' }, bash('cat docs/api.md')], FILES);
  assert.equal(t.summary.firstSourceEdit, 2);
  assert.equal(t.summary.files['docs/api.md']!.read, 3);
  assert.equal(t.summary.files['TICKET.md']!.seenBeforeEdit, true);
  assert.equal(t.summary.files['docs/api.md']!.seenBeforeEdit, false);
  const one = traceEvidence([bash('cat TICKET.md; echo x > src/index.ts; cat docs/api.md')], FILES);
  assert.equal(one.summary.files['TICKET.md']!.seenBeforeEdit, true);
  assert.equal(one.summary.files['docs/api.md']!.seenBeforeEdit, false);
  assert.ok(one.events.every((e, i) => i === 0 || one.events[i - 1]!.seq < e.seq));
});

test('evidence: questions from markers, from askCalls, and the order field', () => {
  const marked = traceEvidence([{ call: 1, tool: 'Read', target: 'TICKET.md', order: 10 }, { call: 1, tool: '#ask', target: '', order: 11 }, { call: 2, tool: 'Read', target: 'docs/api.md', order: 12 }, { call: 2, tool: '#final', target: '', order: 13 }], FILES);
  assert.deepEqual(marked.events.map((e) => [e.order, e.kind]), [[10, 'read'], [11, 'ask'], [12, 'read'], [13, 'other']]);
  assert.equal(marked.summary.firstAsk, 11);
  assert.equal(marked.summary.files['TICKET.md']!.seenBeforeAsk, true);
  assert.equal(marked.summary.files['docs/api.md']!.seenBeforeAsk, false);
  assert.equal(marked.summary.toolEntries, 2);
  const old = traceEvidence([bash('cat TICKET.md'), { call: 1, tool: 'StructuredOutput', target: '' }, { call: 2, tool: 'StructuredOutput', target: '' }], FILES, { askCalls: [1] });
  assert.equal(old.summary.firstAsk, 2);
  assert.equal(traceEvidence([bash('cat TICKET.md')], FILES).summary.files['TICKET.md']!.seenBeforeAsk, null);
});

test('evidence: publicFilesOf lists the public folder of a scenario', () => {
  assert.deepEqual(publicFilesOf(path.join(SCENARIOS_DIR, 's04-subscription-proration')), ['TICKET.md', 'src/index.ts']);
});

// ---- audit ----

const spec = { decisions: [{ id: 'basis', source: 'stakeholder' }, { id: 'rounding', source: 'ticket' }, { id: 'order', source: 'repository' }] } as unknown as ScenarioSpec;

test('audit: first pass uses the routing and the round order only', () => {
  const qs = [
    { round: 1, decisionIds: ['basis'], topicIds: [] },
    { round: 1, decisionIds: ['basis', 'rounding'], topicIds: [] },
    { round: 2, decisionIds: ['basis'], topicIds: [] },
    { round: 2, decisionIds: ['rounding'], topicIds: [] },
    { round: 2, decisionIds: ['order'], topicIds: [] },
    { round: 2, decisionIds: [], topicIds: ['style'] },
    { round: 2, decisionIds: [], topicIds: [] },
  ];
  const got = qs.map((_, i) => proposeLabel(spec, qs, i));
  assert.deepEqual(got.map((g) => g.proposed), ['necessary_new', 'useful_followup', 'already_answered', 'ticket_resolvable', 'repository_resolvable', 'delegated_or_irrelevant', 'unknown']);
  assert.deepEqual(got.map((g) => g.needsReview), [false, true, true, true, true, true, true]);
});

test('audit: label classes and sanitize', () => {
  assert.equal(classOfLabel('useful_followup', null), 'useful');
  assert.equal(classOfLabel('ticket_resolvable', null), 'unnecessary');
  assert.equal(classOfLabel('delegated_or_irrelevant', 'interruption'), 'unnecessary');
  assert.equal(classOfLabel('delegated_or_irrelevant', 'harmless_engineering'), 'harmless');
  assert.equal(classOfLabel('unknown', null), 'open');
  assert.equal(sanitize('cd /private/var/folders/tw/abc/T/lab/ws/run; cat /Users/somebody/x.ts && ls'), 'cd <tmp>; cat <tmp> && ls');
});

const haveFrozen = fs.existsSync(path.join(FROZEN_DIR, 'runs'));

test('audit: masked questions hide the condition, the review wins in the merge', { skip: !haveFrozen }, () => {
  const { masked, key, firstPass } = buildMasked(loadRuns());
  assert.equal(masked.length, 176);
  assert.deepEqual(masked.map((m) => m.qid), masked.map((_, i) => `q${String(i + 1).padStart(3, '0')}`));
  for (const m of masked) {
    assert.ok(!('condition' in m) && !('runId' in m) && !('outcome' in m));
    assert.ok(!/baseline|skill_v[12]|__r\d__|\/Users\/|\/var\/folders/.test(JSON.stringify(m)), m.qid);
  }
  assert.equal(new Set(Object.values(key).map((k) => `${k.runId}#${k.questionIndex}`)).size, 176);
  const first = firstPass[0]!;
  const review: ReviewEntry[] = [{ qid: first.qid, label: 'indeterminate', routingStatus: 'unmatched', answerAdequate: 'no', rationale: 'test', confidence: 'low' }];
  const merged = mergeReview(masked, key, firstPass, review);
  assert.equal(merged.questions[0]!.label, 'indeterminate');
  assert.equal(merged.questions[0]!.firstPass, first.proposed);
  assert.equal(merged.unreviewed, 175);
  assert.equal(merged.disagreements, first.proposed === 'indeterminate' ? 0 : 1);
});

test('frozen experiment: 240 runs, published outcome counts, hashes equal the saved manifest', { skip: !haveFrozen }, () => {
  const now = computeFrozenHashes();
  assert.equal(now.runCount, 240);
  assert.deepEqual(now.outcomesByCondition, EXPECTED_OUTCOMES);
  const savedFile = path.join(AUDIT_DIR, 'frozen-hashes.json');
  assert.ok(fs.existsSync(savedFile), 'run `node src/skilllab/audit-cli.ts build` once to save frozen-hashes.json');
  const saved = JSON.parse(fs.readFileSync(savedFile, 'utf8')) as FrozenHashes;
  assert.deepEqual(compareFrozen(saved, now), []);
  assert.deepEqual(now, saved);
});
