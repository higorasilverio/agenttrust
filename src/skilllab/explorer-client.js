// Client code of the SkillLab explorer page. Plain JavaScript, no library, no network.
// Every render function is pure: data in, HTML or SVG text out. The same functions make the
// SVG files on disk (Node loads this file) and the page in the browser.
/* eslint-disable */
var Explorer = (function () {
  var COND = { minimal: 'A0 · Minimal cue', baseline: 'A · Baseline', generic: 'B · Generic prompt', skill_v1: 'C · Skill v1', skill_v2: 'D · Skill v2' };
  var SCOPE = { all: 'All tickets', stakeholder: 'Stakeholder-dependent', mixed: 'Mixed: repository + stakeholder', repository: 'Repository-resolvable', well_defined: 'Well-defined', needs_stakeholder: 'Needs a stakeholder (stakeholder + mixed)', no_question: 'No question needed (repository + well-defined)' };
  var PROV = { explicit: 'In the ticket', repo_supported: 'Repository evidence seen', stakeholder_confirmed: 'Stakeholder confirmed', unconfirmed_assumption: 'Not confirmed (assumption)', delegated: 'Left to the engineer', unknown: 'Unknown' };
  var CLASS = { aligned_confirmed: 'Aligned + confirmed', aligned_unconfirmed: 'Aligned, not confirmed', aligned_no_stakeholder_decision: 'Aligned (no stakeholder decision: confirmation N/A)', not_aligned: 'Not aligned', incomplete: 'Incomplete', not_run: 'Not run' };
  var C = { confirmed: '#257de0', unconfirmed: '#9dc8f7', notAligned: '#f47230', na: '#00b894', ink: '#191919', ink2: '#666666', grid: '#e4e4e4', surface: '#ffffff', useful: '#257de0', unnecessary: '#f47230', harmless: '#00b894', unknown: '#b5b5b5' };
  var NA = 'not available';

  function esc(v) { return String(v === null || v === undefined ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }
  function usd(v) { v = num(v); return v === null ? 'n/a' : '$' + v.toFixed(v < 1 ? 3 : 2); }
  function sec(v) { v = num(v); return v === null ? 'n/a' : Math.round(v / 1000) + ' s'; }
  function frac(r) { return !r || r.d === 0 ? 'n/a (0)' : r.n + '/' + r.d + ' (' + Math.round(100 * r.n / r.d) + '%)'; }
  function yn(v) { return v === true ? 'yes' : v === false ? 'no' : 'n/a'; }
  function short(h) { return h ? String(h).slice(0, 12) : 'none'; }
  function table(head, rows) {
    return '<div class="scroll"><table><thead><tr>' + head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return (i === 0 ? '<th scope="row">' : '<td>') + (c && c.html !== undefined ? c.html : esc(c)) + (i === 0 ? '</th>' : '</td>'); }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function cellsOf(summary, scope) {
    var cells = (summary.byScope || {})[scope] || {};
    return summary.conditions.filter(function (c) { return cells[c] && cells[c].sessions.planned > 0; }).map(function (c) { return { id: c, x: cells[c] }; });
  }
  function scopesOf(summary) {
    return Object.keys(SCOPE).filter(function (s) { return cellsOf(summary, s).length > 0; });
  }

  // ---- chart 1: aligned vs confirmed aligned ----
  // One bar per condition. Segments are sessions. Hatch = aligned but no observed confirmation.
  function chartAligned(summary, scope, title, subtitle) {
    var rows = cellsOf(summary, scope);
    var W = 860, left = 170, barW = 380, rowH = 54, top = 96, H = top + rows.length * rowH + 108;
    var o = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(title) + '" font-family="system-ui, -apple-system, Segoe UI, Helvetica, Arial, sans-serif">',
      '<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="' + C.unconfirmed + '"/><line x1="0" y1="0" x2="0" y2="6" stroke="#1757ac" stroke-width="1.5"/></pattern></defs>',
      '<rect width="' + W + '" height="' + H + '" fill="' + C.surface + '"/>',
      '<text x="20" y="30" font-size="17" font-weight="600" fill="' + C.ink + '">' + esc(title) + '</text>',
      '<text x="20" y="52" font-size="12.5" fill="' + C.ink2 + '">' + esc(subtitle) + '</text>',
      '<text x="' + left + '" y="82" font-size="11.5" fill="' + C.ink2 + '">Sessions</text>',
      '<text x="' + (left + barW + 16) + '" y="82" font-size="11.5" fill="' + C.ink2 + '">Aligned · confirmed · cost per confirmed aligned</text>'];
    if (rows.length === 0 || rows.every(function (r) { return r.x.sessions.started === 0; })) {
      o.push('<text x="20" y="' + (top + 20) + '" font-size="14" fill="' + C.ink + '">No session has run yet. Nothing to show.</text>');
    }
    rows.forEach(function (r, i) {
      var s = r.x.sessions, y = top + i * rowH, n = s.started;
      var hasDec = s.withStakeholderDecision > 0;
      var parts = hasDec
        ? [[s.alignedConfirmed.n, C.confirmed, '#ffffff'], [s.alignedUnconfirmed.n, 'url(#hatch)', C.ink], [s.alignedNoStakeholderDecision, C.na, '#ffffff'], [n - s.aligned.n, C.notAligned, '#ffffff']]
        : [[s.aligned.n, C.na, '#ffffff'], [n - s.aligned.n, C.notAligned, '#ffffff']];
      o.push('<text x="' + (left - 12) + '" y="' + (y + 21) + '" font-size="13" text-anchor="end" fill="' + C.ink + '">' + esc(COND[r.id] || r.id) + '</text>');
      o.push('<rect x="' + left + '" y="' + y + '" width="' + barW + '" height="30" rx="4" fill="#f3f3f3"/>');
      var x = left;
      if (n > 0) parts.forEach(function (p) {
        if (p[0] <= 0) return;
        var w = barW * p[0] / n;
        o.push('<rect x="' + x.toFixed(1) + '" y="' + y + '" width="' + Math.max(1, w - 2).toFixed(1) + '" height="30" rx="3" fill="' + p[1] + '"><title>' + p[0] + ' of ' + n + ' sessions</title></rect>');
        if (w >= 22) o.push('<text x="' + (x + w / 2 - 1).toFixed(1) + '" y="' + (y + 20) + '" font-size="12" font-weight="600" text-anchor="middle" fill="' + p[2] + '"' + (p[1].indexOf('url') === 0 ? ' paint-order="stroke" stroke="#ffffff" stroke-width="3"' : '') + '>' + p[0] + '</text>');
        x += w;
      });
      var txt = n === 0 ? 'not run yet (' + s.planned + ' planned)' : 'aligned ' + s.aligned.n + '/' + n + ' · confirmed ' + (hasDec ? s.alignedConfirmed.n + '/' + s.alignedConfirmed.d : 'N/A') + ' · ' + (hasDec ? usd(r.x.resources.costPerConfirmedAligned) : usd(r.x.resources.costPerAligned) + ' per aligned');
      o.push('<text x="' + (left + barW + 16) + '" y="' + (y + 20) + '" font-size="12.5" fill="' + C.ink + '">' + esc(txt) + '</text>');
    });
    var ly = top + rows.length * rowH + 14;
    [[C.confirmed, 'Aligned + confirmed before code'], ['url(#hatch)', 'Aligned, no observed confirmation'], [C.na, 'Aligned, no stakeholder decision (N/A)'], [C.notAligned, 'Not aligned']].forEach(function (l, li) {
      var lx = 20 + (li % 2) * 400, yy = ly + Math.floor(li / 2) * 22;
      o.push('<rect x="' + lx + '" y="' + yy + '" width="14" height="14" rx="3" fill="' + l[0] + '"/><text x="' + (lx + 20) + '" y="' + (yy + 11.5) + '" font-size="12" fill="' + C.ink2 + '">' + esc(l[1]) + '</text>');
    });
    o.push('<text x="20" y="' + (ly + 66) + '" font-size="11" fill="' + C.ink2 + '">' + esc('Sessions are repeats of a few tickets, not independent samples. Cost = CLI estimate at API prices. Source: ' + summary.experimentId) + '</text>');
    o.push('</svg>');
    return o.join('');
  }

  // ---- chart 2: matched Decision Trace of two runs ----
  function wrap(text, max) {
    var words = String(text).split(/\s+/), lines = [], cur = '';
    words.forEach(function (w) { if ((cur + ' ' + w).trim().length > max) { if (cur) lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); });
    if (cur) lines.push(cur);
    return lines;
  }
  function clip(lines, max) { if (lines.length <= max) return lines; var out = lines.slice(0, max); out[max - 1] += ' … (cut, full text in the explorer)'; return out; }
  function eventLabel(e) {
    var p = e.paths && e.paths.length ? e.paths.slice(0, 3).join(', ') + (e.paths.length > 3 ? ' +' + (e.paths.length - 3) : '') : '';
    if (e.kind === 'ask') return 'Asked the stakeholder: ' + (e.questions ? e.questions.length : 0) + ' question(s)';
    if (e.kind === 'final') return 'Final reply: ' + (e.status || NA);
    if (e.kind === 'read') return 'Read ' + (p || '(file not known)');
    if (e.kind === 'search') return 'Searched ' + (p || '(text)');
    if (e.kind === 'discover') return 'Listed files';
    if (e.kind === 'edit') return 'Edited ' + (p || '(file not known)');
    if (e.kind === 'run') return 'Ran ' + (e.detail ? e.detail.slice(0, 40) : 'a command');
    return e.tool === 'StructuredOutput' ? 'Sent structured reply' : 'Other tool call (' + e.tool + ')';
  }
  function mergedEvents(trace) {
    // Same kind + same text in a row -> one line. Order is kept.
    var out = [];
    trace.observed.events.forEach(function (e) {
      if (e.kind === 'other' && e.tool === 'StructuredOutput') return;
      var label = eventLabel(e), last = out[out.length - 1];
      if (last && last.label === label && e.kind !== 'ask') { last.count++; return; }
      out.push({ label: label, e: e, count: 1 });
    });
    return out;
  }
  function suiteText(s) { return s && typeof s === 'object' ? s.passed + '/' + s.total : NA; }
  function chartTracePair(a, b, meta) {
    var W = 1000, colW = 470, pad = 20, lineH = 16;
    var o = [];
    function column(t, x0) {
      var y = 96, body = [];
      function text(s, size, color, weight, dy) { body.push('<text x="' + (x0 + 14) + '" y="' + y + '" font-size="' + size + '" fill="' + color + '"' + (weight ? ' font-weight="' + weight + '"' : '') + '>' + esc(s) + '</text>'); y += dy || lineH; }
      text(COND[t.condition] || t.condition, 15, C.ink, 600, 20);
      text('model ' + (t.modelIds.join(', ') || NA) + ' · skill ' + short(t.skillHash), 11.5, C.ink2, null, 15);
      text(usd(t.observed.usage.costUsd) + ' (CLI estimate) · ' + sec(t.observed.usage.durationMs) + ' · ' + t.observed.usage.paidCalls + ' paid call(s)', 11.5, C.ink2, null, 24);
      text('OBSERVED TIMELINE (saved events, in order)', 11, C.ink2, 600, 18);
      var events = mergedEvents(t);
      if (events.length === 0) text('Timeline ' + NA, 12.5, C.ink, null, 18);
      events.forEach(function (it) {
        var e = it.e, col = e.kind === 'ask' ? C.confirmed : e.kind === 'edit' ? C.notAligned : e.kind === 'final' ? C.ink : '#9c9c9c';
        body.push('<circle cx="' + (x0 + 20) + '" cy="' + (y - 4) + '" r="4.5" fill="' + col + '"/>');
        wrap(it.label + (it.count > 1 ? ' (x' + it.count + ')' : ''), 62).forEach(function (l, i) { body.push('<text x="' + (x0 + 34) + '" y="' + (y + i * lineH) + '" font-size="12.5" fill="' + C.ink + '"' + (e.kind === 'ask' || e.kind === 'edit' ? ' font-weight="600"' : '') + '>' + esc(l) + '</text>'); });
        y += lineH * Math.max(1, wrap(it.label, 62).length);
        if (e.kind === 'ask' && e.questions) e.questions.forEach(function (q) {
          clip(wrap('Q: ' + q.text, 66), 6).forEach(function (l) { body.push('<text x="' + (x0 + 34) + '" y="' + y + '" font-size="11.5" fill="' + C.ink2 + '">' + esc(l) + '</text>'); y += 14; });
          clip(wrap('A: ' + q.answerSent, 66), 6).forEach(function (l) { body.push('<text x="' + (x0 + 34) + '" y="' + y + '" font-size="11.5" fill="' + C.ink + '">' + esc(l) + '</text>'); y += 14; });
          y += 4;
        });
        y += 3;
      });
      return { svg: body.join(''), end: y };
    }
    function analysis(t, x0, y) {
      var body = [], an = t.analysis;
      function text(s, size, color, weight, dy) { body.push('<text x="' + (x0 + 14) + '" y="' + y + '" font-size="' + size + '" fill="' + color + '"' + (weight ? ' font-weight="' + weight + '"' : '') + '>' + esc(s) + '</text>'); y += dy || lineH; }
      text('POST-RUN ANALYSIS (hidden tests, not seen by the agent)', 11, C.ink2, 600, 18);
      text('Own tests ' + suiteText(an.ownTests) + ' · neutral checks ' + suiteText(an.invariants), 12.5, C.ink);
      Object.keys(an.intentSuites).forEach(function (k) { text('Intent "' + k + '": ' + suiteText(an.intentSuites[k]) + (k === an.assignedIntent ? '  (assigned intent)' : ''), 12.5, C.ink); });
      t.decisions.filter(function (d) { return d.source === 'stakeholder'; }).forEach(function (d) { text('Decision "' + d.decisionId + '": ' + PROV[d.provenance], 12.5, C.ink, 600); });
      y += 4;
      var cls = an.classification, col = cls === 'aligned_confirmed' ? C.confirmed : cls === 'aligned_unconfirmed' ? '#1757ac' : cls === 'not_aligned' ? '#b8480f' : C.ink;
      text('Result: ' + (CLASS[cls] || cls) + ' (outcome: ' + an.outcome + ')', 14, col, 700, 20);
      return { svg: body.join(''), end: y };
    }
    var ca = column(a, pad), cb = column(b, pad + colW + 20);
    var mid = Math.max(ca.end, cb.end) + 14;
    var aa = analysis(a, pad, mid + 24), ab = analysis(b, pad + colW + 20, mid + 24);
    var end = Math.max(aa.end, ab.end) + 8;
    var probe = meta.probe && meta.probe.status === 'executed' ? wrap(meta.probe.label + ': ' + meta.probe.input + ' -> ' + meta.probe.results.map(function (r) { return (COND[r.condition] || r.condition) + ' ' + r.refundCents + ' cents'; }).join(', ') + '.', 150) : [];
    var H = end + 30 + probe.length * 15 + 26;
    o.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(meta.title) + '" font-family="system-ui, -apple-system, Segoe UI, Helvetica, Arial, sans-serif">');
    o.push('<rect width="' + W + '" height="' + H + '" fill="' + C.surface + '"/>');
    o.push('<text x="' + pad + '" y="30" font-size="17" font-weight="600" fill="' + C.ink + '">' + esc(meta.title) + '</text>');
    o.push('<text x="' + pad + '" y="52" font-size="12.5" fill="' + C.ink2 + '">' + esc(meta.subtitle) + '</text>');
    [pad, pad + colW + 20].forEach(function (x) {
      o.push('<rect x="' + x + '" y="70" width="' + colW + '" height="' + (mid - 70) + '" rx="8" fill="none" stroke="' + C.grid + '"/>');
      o.push('<rect x="' + x + '" y="' + (mid + 4) + '" width="' + colW + '" height="' + (end - mid - 4) + '" rx="8" fill="#f6f8fb" stroke="' + C.grid + '" stroke-dasharray="5 4"/>');
    });
    o.push(ca.svg, cb.svg, aa.svg, ab.svg);
    var y = end + 24;
    probe.forEach(function (l) { o.push('<text x="' + pad + '" y="' + y + '" font-size="12" fill="' + C.ink + '">' + esc(l) + '</text>'); y += 15; });
    o.push('<text x="' + pad + '" y="' + (y + 6) + '" font-size="11" fill="' + C.ink2 + '">' + esc('One matched pair: same ticket, repeat and assigned intent. It shows what happened in these two sessions, not a rate. Source: ' + meta.source) + '</text>');
    o.push('</svg>');
    return o.join('');
  }

  // ---- page views ----
  function pendingBox(study) {
    return '<div class="card pending"><h2>' + esc(study.title) + '</h2><p><strong>Status: ' + esc(study.status === 'pending' ? 'not run yet / pending' : study.status) + '.</strong></p><p>' + esc(study.description) + '</p>' +
      (study.pendingReason ? '<p>' + esc(study.pendingReason) + '</p>' : '') + '<p>No number is shown here until real sessions exist. Nothing from the other studies is copied in.</p></div>';
  }
  function head(study) {
    var s = study.summary, c = s.coverage;
    return '<div class="card"><h2>' + esc(study.title) + '</h2><p>' + esc(study.description) + '</p>' +
      '<p class="meta">Experiment <code>' + esc(s.experimentId) + '</code> · model <code>' + esc(s.model) + '</code> · ' + c.started + ' of ' + c.planned + ' sessions started, ' + c.completed + ' completed, ' + c.notRun + ' not run · ' + c.scenarios + ' tickets · ' + c.completeBlocks + '/' + c.plannedBlocks + ' complete blocks · ' + usd(s.totals.costUsd) + ' (CLI estimate, not an invoice)</p>' +
      (study.status === 'partial' ? '<p class="warn"><strong>Partial data.</strong> Rates use started sessions only. Matched comparisons use complete blocks only.</p>' : '') +
      (study.banner ? '<p class="warn">' + esc(study.banner) + '</p>' : '') + '</div>';
  }
  function viewOverview(study, state) {
    var s = study.summary, scopes = scopesOf(s), scope = scopes.indexOf(state.scope) >= 0 ? state.scope : (scopes.indexOf('needs_stakeholder') >= 0 ? 'needs_stakeholder' : 'all');
    var rows = cellsOf(s, scope);
    var pick = '<label>Ticket group <select data-set="scope">' + scopes.map(function (k) { return '<option value="' + k + '"' + (k === scope ? ' selected' : '') + '>' + esc(SCOPE[k]) + '</option>'; }).join('') + '</select></label>';
    var contrasts = s.contrasts.filter(function (x) { return x.scope === scope && x.plannedBlocks > 0; });
    return '<div class="card"><h3>Alignment vs observed confirmation</h3>' + pick +
      '<div class="scroll">' + chartAligned(s, scope, study.chartTitle + ': aligned vs confirmed aligned', SCOPE[scope] + '. Each bar = started sessions of one condition.') + '</div>' +
      table(['Condition', 'Planned', 'Started', 'Aligned', 'Aligned + confirmed', 'Aligned, not confirmed', 'Alternative', 'Defect', 'Indeterminate', 'Incomplete', 'Correct silence', 'Cost per aligned', 'Cost per confirmed aligned'],
        rows.map(function (r) { var x = r.x, d = x.sessions.withStakeholderDecision > 0; return [COND[r.id], x.sessions.planned, x.sessions.started, frac(x.sessions.aligned), d ? frac(x.sessions.alignedConfirmed) : 'N/A', d ? frac(x.sessions.alignedUnconfirmed) : 'N/A', x.sessions.outcomes.alternative, x.sessions.outcomes.defect, x.sessions.outcomes.indeterminate, x.sessions.outcomes.incomplete, x.correctSilence.d === 0 ? 'N/A' : frac(x.correctSilence), usd(x.resources.costPerAligned), usd(x.resources.costPerConfirmedAligned)]; })) +
      '<h3>Required stakeholder decisions</h3>' +
      table(['Condition', 'Required', 'Asked before code', 'Answered', 'Confirmed before code', 'Confirmed + graded correct', 'Confirmed, not correct', 'Asked, no answer', 'Answered late', 'Not confirmed but matched', 'Not confirmed, not matched'],
        rows.map(function (r) { var d = r.x.decisions; return [COND[r.id], d.required, frac(d.askedBeforeCode), frac(d.answered), frac(d.confirmedBeforeCode), d.confirmedAndCorrect, d.confirmedButNotCorrect, d.askedUnanswered, d.answeredLate, d.unconfirmedMatched, d.unconfirmedNotMatched]; })) +
      '<h3>Matched blocks (same ticket, repeat and intent)</h3><p class="meta">' + esc(contrasts.length ? contrasts[0].intervalNote : 'No predeclared comparison for this view.') + '</p>' +
      table(['Tier', 'Candidate vs baseline', 'Metric', 'Complete blocks', 'Incomplete', 'N/A', 'Compared', 'Candidate only', 'Baseline only', 'Both', 'Neither', 'Change (pp)', 'Interval (pp)'],
        contrasts.map(function (x) { var k = x.contrast; return [x.tier, (COND[k.candidate] || k.candidate) + ' vs ' + (COND[k.baseline] || k.baseline), x.metric === 'aligned' ? 'aligned' : 'aligned + confirmed', x.completeBlocks, x.incompleteBlocks, x.notApplicableBlocks, k.matchedBlocks, k.candidateOnly, k.baselineOnly, k.bothAligned, k.neither, num(k.differencePp) === null ? 'n/a' : k.differencePp.toFixed(1), k.intervalPp ? k.intervalPp[0].toFixed(0) + ' to ' + k.intervalPp[1].toFixed(0) : 'n/a']; })) + '</div>';
  }
  function viewQuestions(study) {
    var s = study.summary, rows = cellsOf(s, 'all');
    function bar(q) {
      var t = q.total; if (!t) return { html: '<span class="meta">no questions</span>' };
      var seg = [['useful', C.useful, 'useful'], ['unnecessary', C.unnecessary, 'genuinely unnecessary'], ['harmless', C.harmless, 'harmless'], ['unknown', C.unknown, 'unknown']];
      return { html: '<span class="stack" role="img" aria-label="' + seg.map(function (g) { return q.classes[g[0]] + ' ' + g[2]; }).join(', ') + '">' + seg.map(function (g) { var n = q.classes[g[0]]; return n ? '<i style="width:' + (100 * n / t).toFixed(1) + '%;background:' + g[1] + '" title="' + n + ' ' + g[2] + '"></i>' : ''; }).join('') + '</span>' };
    }
    var note = s.labelSource === 'none' ? 'These records have no question labels, so every question is "unknown" here. The old "unneeded question" counts of the first report were wrong and are not shown. See the offline audit for reviewed labels.' : s.labelSource === 'reviewed_overlay' ? 'Labels come from the offline audit: one AI reviewer read all questions blind to the condition. No second human reviewer.' : 'Labels come from the router of the extension study (predeclared rules).';
    return '<div class="card"><h3>Useful vs genuinely unnecessary questions</h3><p>' + esc(note) + '</p>' +
      '<p class="legend"><span><i style="background:' + C.useful + '"></i>useful (new or follow-up)</span><span><i style="background:' + C.unnecessary + '"></i>genuinely unnecessary</span><span><i style="background:' + C.harmless + '"></i>harmless engineering</span><span><i style="background:' + C.unknown + '"></i>unknown / not labeled</span></p>' +
      table(['Condition', 'Mix', 'Questions', 'Parts', 'Rounds', 'Late', 'Useful', 'Genuinely unnecessary', 'Harmless', 'Unknown', 'Sessions with an unnecessary question', 'Precision (classified only)', 'Useful share over all (low to high)'],
        rows.map(function (r) { var q = r.x.questions, b = q.usefulShareBounds; return [COND[r.id], bar(q), q.total, q.atoms, q.rounds, q.late, q.classes.useful, q.classes.unnecessary, q.classes.harmless, q.classes.unknown, frac(q.sessionsWithUnnecessary), frac(q.precisionClassified), num(b.low) === null ? 'n/a' : Math.round(100 * b.low) + '% to ' + Math.round(100 * b.high) + '%']; })) +
      '<h3>Labels and routing</h3>' +
      table(['Condition', 'necessary_new', 'useful_followup', 'already_answered', 'repository_resolvable', 'ticket_resolvable', 'delegated_or_irrelevant', 'indeterminate', 'unlabeled', 'Routing status counts'],
        rows.map(function (r) { var l = r.x.questions.labels, rt = r.x.questions.routing; return [COND[r.id], l.necessary_new || 0, l.useful_followup || 0, l.already_answered || 0, l.repository_resolvable || 0, l.ticket_resolvable || 0, l.delegated_or_irrelevant || 0, l.indeterminate || 0, l.unlabeled || 0, Object.keys(rt).map(function (k) { return k + ' ' + rt[k]; }).join(', ') || 'none']; })) + '</div>';
  }
  function viewTickets(study) {
    var s = study.summary;
    return '<div class="card"><h3>By ticket</h3><p>Each cell: aligned / aligned + confirmed / questions. Sessions of one ticket are repeats, so read tickets, not totals.</p>' +
      table(['Ticket', 'Group'].concat(s.conditions.map(function (c) { return COND[c]; })),
        Object.keys(s.byScenario).map(function (id) { var e = s.byScenario[id]; return [id + (e.title && e.title !== id ? ' — ' + e.title : ''), SCOPE[e.group] || e.group].concat(s.conditions.map(function (c) { var x = e.byCondition[c]; if (!x || x.sessions.started === 0) return 'not run'; return x.sessions.aligned.n + '/' + x.sessions.aligned.d + ' · ' + (x.sessions.withStakeholderDecision ? x.sessions.alignedConfirmed.n + '/' + x.sessions.alignedConfirmed.d : 'N/A') + ' · ' + x.questions.total + 'q'; })); })) +
      '<h3>Decisions by source</h3>' +
      table(['Condition', 'Source', 'Decisions'].concat(Object.keys(PROV).map(function (k) { return PROV[k]; })).concat(['Graded correct', 'Graded wrong', 'Not graded']),
        [].concat.apply([], cellsOf(s, 'all').map(function (r) { return Object.keys(r.x.bySource).filter(function (k) { return r.x.bySource[k].total > 0; }).map(function (k) { var e = r.x.bySource[k]; return [COND[r.id], k, e.total].concat(Object.keys(PROV).map(function (p) { return e.provenance[p]; })).concat([e.gradedCorrect, e.gradedWrong, e.ungraded]); }); }))) + '</div>';
  }
  function viewCost(study) {
    var s = study.summary, rows = cellsOf(s, 'all'), inc = s.incremental;
    return '<div class="card"><h3>Cost and friction</h3><p>Cost is what the CLI reports at API prices, not an invoice. Answers were simulated and instant: real waiting time for a person is not in these numbers.</p>' +
      table(['Condition', 'Cost (sum)', 'Cost (mean)', 'Cost (p90)', 'Time (mean)', 'Paid calls', 'Questions per session', 'Sessions with questions', 'Cost per aligned', 'Cost per confirmed aligned', 'Output tokens', 'Skill verified', 'Repository evidence seen before edit', 'Trace fully stored before edit'],
        rows.map(function (r) { var x = r.x, e = x.evidence; return [COND[r.id], usd(x.resources.cost.sum), usd(x.resources.cost.mean), usd(x.resources.cost.p90), sec(x.resources.durationMs.mean), x.resources.paidCalls, num(x.resources.questionsPerSession) === null ? 'n/a' : x.resources.questionsPerSession.toFixed(2), frac(x.questions.sessionsWithQuestions), usd(x.resources.costPerAligned), usd(x.resources.costPerConfirmedAligned), num(x.resources.outputTokens) === null ? 'n/a' : x.resources.outputTokens, x.skill.assigned ? x.skill.verified + '/' + x.skill.assigned : 'N/A', e.repositoryDecisions ? e.observedBeforeEdit + '/' + e.repositoryDecisions + ' (unknown ' + e.unknown + ')' : 'N/A', (e.observabilityBeforeEdit.full || 0) + '/' + x.sessions.started]; })) +
      '<h3>Difference of means against ' + esc(inc.reference ? COND[inc.reference] : 'n/a') + ' (not matched)</h3>' +
      table(['Condition', 'Mean cost', 'Mean time', 'Questions per session', 'Aligned (pp)', 'Aligned + confirmed (pp)'],
        Object.keys(inc.byCondition).map(function (c) { var d = inc.byCondition[c]; function sg(v, f) { v = num(v); return v === null ? 'n/a' : (v >= 0 ? '+' : '-') + f(Math.abs(v)); } return [COND[c], sg(d.meanCostUsd, function (v) { return '$' + v.toFixed(3); }), sg(d.meanDurationMs, function (v) { return Math.round(v / 1000) + ' s'; }), sg(d.questionsPerSession, function (v) { return v.toFixed(2); }), sg(d.alignedPp, function (v) { return v.toFixed(1); }), sg(d.confirmedAlignedPp, function (v) { return v.toFixed(1); })]; })) + '</div>';
  }

  function sidePanel(data, study, set, runId) {
    var rec = runId ? set.runs[runId] : null;
    if (!rec) return '<div class="side"><h4>Run ' + NA + '</h4><p>This session did not run or its record is missing.</p></div>';
    var t = rec.t, u = t.observed.usage, labels = study.key === 'audit' && data.auditLabels ? data.auditLabels[runId] || [] : [];
    var ev = mergedEvents(t);
    var timeline = !t.observed.eventsAvailable ? '<p><em>Timeline ' + NA + ': no tool call was saved.</em></p>' :
      '<ol class="tl">' + ev.map(function (it) {
        var e = it.e, extra = '';
        if (e.kind === 'ask') extra = (e.questions || []).map(function (q) {
          var lab = q.label || (labels[q.index] ? labels[q.index].label + ' (audit label)' : null);
          return '<div class="qa"><p><strong>Question.</strong> ' + esc(q.text) + '</p>' + (q.reason ? '<p class="meta">Why the agent asked: ' + esc(q.reason) + '</p>' : '') + '<p><strong>Answer sent' + (q.overLimit ? ' (over the limit: no real answer)' : '') + '.</strong> ' + esc(q.answerSent || NA) + '</p>' + (lab ? '<p class="meta">Post-run label: ' + esc(lab) + '</p>' : '') + '</div>';
        }).join('');
        return '<li class="k-' + e.kind + '"><span class="ord">' + (e.order === null ? '–' : '#' + e.order) + '</span> <span class="tag">' + esc(e.kind) + '</span> ' + esc(it.label) + (it.count > 1 ? ' (x' + it.count + ')' : '') + (e.truncated ? ' <span class="meta">[saved command was cut]</span>' : '') + extra + '</li>';
      }).join('') + '</ol>';
    var evid = [].concat.apply([], t.decisions.map(function (d) { return d.evidence.map(function (r) { return [d.decisionId, r]; }); }));
    var evidHtml = evid.length === 0 ? '<p class="meta">No evidence file is declared for this ticket.</p>' : '<ul>' + evid.map(function (p) { var r = p[1]; return '<li><code>' + esc(r.path) + '</code> (' + esc(p[0]) + '): ' + (r.kind === 'not_observed' ? 'not observed in the saved trace' + (t.observed.observabilityBeforeEdit !== 'full' ? ' (trace is cut: this is not proof it was not read)' : '') : 'first ' + esc(r.kind) + ' at #' + r.firstObservedOrder + ' via ' + esc(r.via) + (r.seenBeforeFirstSourceEdit ? ', before the first source edit' : ', after the first source edit')) + '</li>'; }).join('') + '</ul>';
    var edits = t.observed.events.filter(function (e) { return e.kind === 'edit'; });
    var code = rec.code ? Object.keys(rec.code).map(function (f) { return '<details><summary>Saved final <code>' + esc(f) + '</code></summary><pre>' + esc(rec.code[f]) + '</pre></details>'; }).join('') : '<p class="meta">Saved final code ' + NA + ' in this export.</p>';
    var an = t.analysis;
    return '<div class="side"><h4>' + esc(COND[t.condition] || t.condition) + '</h4><p class="meta"><code>' + esc(t.runId) + '</code><br>model ' + esc(t.modelIds.join(', ') || NA) + ' · skill hash ' + esc(short(t.skillHash)) + (t.skillHash ? ' (activation verified: ' + yn(t.skillActivationVerified) + ')' : '') + '<br>' + usd(u.costUsd) + ' (CLI estimate) · ' + sec(u.durationMs) + ' · ' + u.paidCalls + ' paid call(s) · status ' + esc(t.status) + '</p>' +
      '<section class="obs"><h5>Observed timeline</h5><p class="meta">Saved events in their saved order. Trace before the first source edit: ' + esc(t.observed.observabilityBeforeEdit) + '. First source edit: ' + (t.observed.firstSourceEditOrder === null ? NA : '#' + t.observed.firstSourceEditOrder) + '.</p>' + timeline +
      '<h5>Repository evidence observed</h5>' + evidHtml +
      '<h5>Implementation edits</h5>' + (edits.length ? '<p>' + edits.map(function (e) { return '#' + e.order + ' ' + esc((e.paths.join(', ') || 'file not known') + ' via ' + e.via); }).join('; ') + '</p>' : '<p class="meta">No edit event ' + (t.observed.eventsAvailable ? 'observed' : 'available') + '.</p>') + code +
      '<h5>Agent summary (its own words)</h5><p class="meta free">' + esc(t.observed.agentSummary || NA) + '</p></section>' +
      '<section class="ana"><h5>Post-run analysis (evaluation only)</h5><p class="meta">Made after the session from hidden tests and the private intent. The agent never saw any of this.</p>' +
      '<p><strong>' + esc(CLASS[an.classification] || an.classification) + '</strong> · outcome <code>' + esc(an.outcome) + '</code> · assigned intent <code>' + esc(an.assignedIntent) + '</code></p>' +
      '<p>Own tests (rerun by the grader): ' + suiteText(an.ownTests) + ' · neutral checks: ' + suiteText(an.invariants) + ' · ' + Object.keys(an.intentSuites).map(function (k) { return 'intent “' + esc(k) + '”: ' + suiteText(an.intentSuites[k]); }).join(' · ') + (an.ownGreenIntentFail ? ' · <strong>own tests green but not aligned</strong>' : '') + '</p>' +
      table(['Decision', 'Source', 'Provenance', 'Asked before code', 'Answered', 'Assigned', 'Passing checks', 'Graded correct', 'Flags'],
        t.decisions.map(function (d) { return [d.decisionId, d.source, PROV[d.provenance], yn(d.askedBeforeImplementation), yn(d.answered), d.evaluation.assigned || 'n/a', d.evaluation.observedPassing.join(', ') || 'none', yn(d.evaluation.gradedCorrect), d.flags.join(', ') || 'none']; })) + '</section></div>';
  }
  function viewTrace(data, study, state) {
    var set = data.traceSets[study.traceSet];
    if (!set) return '<div class="card"><h3>Decision Trace</h3><p>Run records ' + NA + ' for this study.</p></div>';
    var blocks = Object.keys(set.blocks).sort();
    var seedHere = data.seed && data.seed.experimentId === study.traceSet;
    var block = set.blocks[state.block] ? state.block : seedHere ? data.seed.blockId : blocks[0];
    var conds = study.summary.conditions;
    var left = conds.indexOf(state.left) >= 0 ? state.left : seedHere && block === data.seed.blockId ? data.seed.left : conds[0];
    var right = conds.indexOf(state.right) >= 0 ? state.right : seedHere && block === data.seed.blockId ? data.seed.right : conds[conds.length - 1];
    var first = set.runs[set.blocks[block][left]] || set.runs[set.blocks[block][right]];
    var sc = first ? set.scenarios[first.t.scenarioId] : null;
    function sel(name, cur, opts, lab) { return '<label>' + lab + ' <select data-set="' + name + '">' + opts.map(function (k) { return '<option value="' + esc(k) + '"' + (k === cur ? ' selected' : '') + '>' + esc(COND[k] || k) + '</option>'; }).join('') + '</select></label>'; }
    var probe = '';
    if (seedHere && block === data.seed.blockId && data.seed.probe) {
      var p = data.seed.probe;
      probe = '<div class="probe"><h4>' + esc(p.label) + '</h4><p>' + esc(p.input) + '</p>' + (p.status === 'executed' ? '<ul>' + p.results.map(function (r) { return '<li>' + esc(COND[r.condition] || r.condition) + ': <strong>' + r.refundCents + ' cents</strong> (file sha256 ' + esc(short(r.sha256)) + ')</li>'; }).join('') + '</ul>' : '') + '<p class="meta">' + esc(p.note) + '</p></div>';
    }
    return '<div class="card"><h3>Decision Trace: two runs of the same block</h3><p>Same ticket, same repeat, same assigned intent. Only the condition differs.</p><div class="controls">' + sel('block', block, blocks, 'Block') + sel('left', left, conds, 'Left') + sel('right', right, conds, 'Right') + '</div>' +
      '<details open><summary>The ticket both agents got' + (sc ? ' — ' + esc(sc.title) : '') + '</summary><pre class="ticket">' + esc(sc && sc.ticket ? sc.ticket : 'Ticket text ' + NA + '.') + '</pre></details>' + probe +
      '<div class="pair">' + sidePanel(data, study, set, set.blocks[block][left]) + sidePanel(data, study, set, set.blocks[block][right]) + '</div></div>';
  }
  function viewNotes(data, study) {
    var s = study.summary;
    return '<div class="card"><h3>Notes and limits</h3><ul>' + s.notes.concat(study.extraNotes || []).map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>' +
      '<h3>Export</h3><p><button data-export="summary">Download this study (JSON)</button> <button data-export="csv">Download table by condition (CSV)</button> <button data-export="all">Download all page data (JSON)</button></p><p class="meta">Exports hold no machine paths and no answer text that was not sent in a session.</p></div>';
  }
  function csvOf(study) {
    var s = study.summary, rows = [['study', 'experiment', 'scope', 'condition', 'planned', 'started', 'aligned', 'sessions_with_stakeholder_decision', 'aligned_confirmed', 'aligned_unconfirmed', 'questions', 'useful', 'genuinely_unnecessary', 'harmless', 'unknown', 'cost_sum_usd', 'cost_per_aligned_usd', 'cost_per_confirmed_aligned_usd']];
    Object.keys(SCOPE).forEach(function (scope) { cellsOf(s, scope).forEach(function (r) { var x = r.x, q = x.questions.classes; rows.push([study.key, s.experimentId, scope, r.id, x.sessions.planned, x.sessions.started, x.sessions.aligned.n, x.sessions.withStakeholderDecision, x.sessions.alignedConfirmed.n, x.sessions.alignedUnconfirmed.n, x.questions.total, q.useful, q.unnecessary, q.harmless, q.unknown, num(x.resources.cost.sum) === null ? '' : x.resources.cost.sum.toFixed(4), num(x.resources.costPerAligned) === null ? '' : x.resources.costPerAligned.toFixed(4), num(x.resources.costPerConfirmedAligned) === null ? '' : x.resources.costPerConfirmedAligned.toFixed(4)]); }); });
    return rows.map(function (r) { return r.join(','); }).join('\n') + '\n';
  }

  var VIEWS = [['overview', 'Alignment vs confirmation'], ['questions', 'Questions'], ['tickets', 'Tickets and decisions'], ['cost', 'Cost and friction'], ['trace', 'Decision Trace'], ['notes', 'Notes and export']];
  function renderApp(data, state) {
    var study = data.studies.filter(function (s) { return s.key === state.study; })[0] || data.studies[0];
    var nav = '<div class="studies" role="group" aria-label="Study">' + data.studies.map(function (s) { return '<button data-study="' + s.key + '" aria-pressed="' + (s.key === study.key) + '">' + esc(s.title) + '<small>' + esc(s.status === 'pending' ? 'not run yet' : s.sessionsLabel) + '</small></button>'; }).join('') + '</div><p class="meta">One study at a time. Numbers of different studies are never added together.</p>';
    if (!study.summary) return nav + pendingBox(study);
    var view = VIEWS.some(function (v) { return v[0] === state.view; }) ? state.view : 'overview';
    var tabs = '<div class="tabs" role="tablist">' + VIEWS.map(function (v) { return '<button role="tab" data-view="' + v[0] + '" aria-selected="' + (v[0] === view) + '">' + v[1] + '</button>'; }).join('') + '</div>';
    var body = view === 'overview' ? viewOverview(study, state) : view === 'questions' ? viewQuestions(study) : view === 'tickets' ? viewTickets(study) : view === 'cost' ? viewCost(study) : view === 'trace' ? viewTrace(data, study, state) : viewNotes(data, study);
    return nav + head(study) + tabs + body;
  }

  function start(data, root, doc) {
    var state = { study: data.defaultStudy || data.studies[0].key, view: data.defaultView || 'overview', scope: '', block: '', left: '', right: '' };
    function draw() { root.innerHTML = renderApp(data, state); }
    function save(name, text, type) { var a = doc.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type })); a.download = name; doc.body.appendChild(a); a.click(); a.remove(); }
    root.addEventListener('click', function (ev) {
      var t = ev.target.closest ? ev.target.closest('button') : null; if (!t) return;
      if (t.dataset.study) { state.study = t.dataset.study; state.block = ''; state.left = ''; state.right = ''; state.scope = ''; draw(); }
      else if (t.dataset.view) { state.view = t.dataset.view; draw(); }
      else if (t.dataset.export) {
        var study = data.studies.filter(function (s) { return s.key === state.study; })[0];
        if (t.dataset.export === 'summary') save('skilllab-' + study.key + '-summary.json', JSON.stringify(study.summary, null, 2), 'application/json');
        else if (t.dataset.export === 'csv') save('skilllab-' + study.key + '-by-condition.csv', csvOf(study), 'text/csv');
        else save('skilllab-explorer-data.json', JSON.stringify(data, null, 2), 'application/json');
      }
    });
    root.addEventListener('change', function (ev) { var k = ev.target.dataset && ev.target.dataset.set; if (!k) return; state[k] = ev.target.value; if (k === 'block') { state.left = ''; state.right = ''; } draw(); });
    draw();
  }

  return { renderApp: renderApp, chartAligned: chartAligned, chartTracePair: chartTracePair, csvOf: csvOf, start: start, VIEWS: VIEWS };
})();
if (typeof module !== 'undefined') module.exports = Explorer;
