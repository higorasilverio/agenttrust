/** Colors: dataviz reference palette. Verdicts use status colors and always come with a label. */
const LIGHT = `--bg:#f6f7f9; --panel:#fff; --text:#16181d; --muted:#626a76; --line:#e2e5ea; --track:#eef0f3; --accent:#2f6fed;
  --v-same:#0aac23; --v-other:#257de0; --v-falseGreen:#dc3c3d; --v-red:#8a8a8a;
  --s-1:#257de0; --s-2:#f47230; --good-text:#006c10; --bad-text:#b42324; --bad-bg:#fdecec; --other-bg:#eaf2fd; --same-bg:#e8f6ea; --code-bg:#f1f3f6;`;
const DARK = `--bg:#0f1115; --panel:#181b21; --text:#e8eaee; --muted:#9aa3b0; --line:#2a2f38; --track:#242830; --accent:#6f9bff;
  --v-same:#0aac23; --v-other:#338ced; --v-falseGreen:#dc3c3d; --v-red:#8a8a8a;
  --s-1:#338ced; --s-2:#e76624; --good-text:#53c556; --bad-text:#ff8a8a; --bad-bg:#3a1c1c; --other-bg:#16253a; --same-bg:#14291a; --code-bg:#11141a;`;

export const STYLE = `
:root { ${LIGHT} color-scheme: light; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ${DARK} color-scheme: dark; } }
:root[data-theme="dark"] { ${DARK} color-scheme: dark; }
* { box-sizing: border-box; }
body { margin:0; background:var(--bg); color:var(--text); font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif; }
main { max-width:1040px; margin:0 auto; padding:40px 16px 64px; }
h1 { margin:0; font-size:clamp(28px,5vw,42px); line-height:1.15; letter-spacing:-0.02em; }
h2 { margin:56px 0 8px; font-size:24px; letter-spacing:-0.01em; }
h3 { margin:28px 0 12px; font-size:13px; text-transform:uppercase; letter-spacing:0.06em; color:var(--muted); }
h4 { margin:20px 0 8px; font-size:14px; }
code { font:13px ui-monospace,Menlo,monospace; }
.kicker { font:600 12px/1 ui-monospace,Menlo,monospace; letter-spacing:0.1em; color:var(--accent); text-transform:uppercase; margin-bottom:12px; }
.lead { color:var(--muted); max-width:68ch; margin:0 0 20px; }
.small, .muted { color:var(--muted); font-size:14px; }
.small { margin:8px 0; }

/* Hero */
.answer { font-size:clamp(18px,2.4vw,21px); max-width:60ch; margin:16px 0 28px; }
.tiles { display:grid; grid-template-columns:repeat(auto-fit,minmax(240px,1fr)); gap:14px; }
.tile { position:relative; background:var(--panel); border:1px solid var(--line); border-left:6px solid var(--line); border-radius:14px; padding:18px 18px 16px; display:flex; flex-direction:column; gap:2px; }
.tile.t-same { border-left-color:var(--v-same); } .tile.t-other { border-left-color:var(--v-other); } .tile.t-bug { border-left-color:var(--v-falseGreen); }
.tile-icon { position:absolute; top:14px; right:16px; width:28px; height:28px; border-radius:50%; display:grid; place-items:center; font-weight:700; color:#fff; }
.t-same .tile-icon { background:var(--v-same); } .t-other .tile-icon { background:var(--v-other); } .t-bug .tile-icon { background:var(--v-falseGreen); }
.tile-value { font-size:44px; font-weight:750; letter-spacing:-0.03em; line-height:1.1; }
.tile-label { font-weight:650; }
.tile-note { color:var(--muted); font-size:14px; }
.meta { color:var(--muted); font-size:14px; margin-top:16px; }

/* How it works */
.flow { list-style:none; padding:0; margin:20px 0; display:grid; grid-template-columns:repeat(4,1fr); gap:28px; counter-reset:none; }
.step { position:relative; background:var(--panel); border:1px solid var(--line); border-radius:14px; padding:16px; display:flex; flex-direction:column; gap:4px; font-size:14px; color:var(--muted); }
.step strong { color:var(--text); font-size:16px; }
.step:not(:last-child)::after { content:"→"; position:absolute; right:-22px; top:50%; transform:translateY(-50%); color:var(--muted); font-size:18px; }
.step-n { width:26px; height:26px; border-radius:50%; background:var(--accent); color:#fff; display:grid; place-items:center; font-size:13px; font-weight:700; margin-bottom:4px; }
.verdicts { display:grid; grid-template-columns:repeat(auto-fit,minmax(240px,1fr)); gap:12px; }
.verdict { display:flex; gap:12px; align-items:flex-start; background:var(--panel); border:1px solid var(--line); border-radius:12px; padding:14px; font-size:14px; }
.verdict div { display:flex; flex-direction:column; } .verdict span:not(.swatch) { color:var(--muted); }
.verdict .swatch { margin-top:4px; }

/* Panels, legends, callouts */
.panel { margin:0 0 16px; background:var(--panel); border:1px solid var(--line); border-radius:14px; padding:18px; min-width:0; }
figcaption { display:flex; flex-direction:column; margin-bottom:14px; }
figcaption span { color:var(--muted); font-size:14px; }
.grid-2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(300px,1fr)); gap:16px; align-items:start; }
.grid-2 > .panel { margin:0; }
.grid-2 + .panel, .grid-2 + .callout { margin-top:16px; }
.legend { list-style:none; padding:0; margin:0 0 12px; display:flex; flex-wrap:wrap; gap:6px 18px; font-size:14px; color:var(--muted); }
.legend li { display:flex; align-items:center; gap:6px; } .legend strong { color:var(--text); }
.swatch { display:inline-block; flex:none; width:12px; height:12px; border-radius:3px; }
.swatch.round { border-radius:50%; }
.callout { background:var(--other-bg); border-radius:12px; padding:14px 16px; margin:16px 0 0; font-weight:550; }

/* Verdict + series fills (shared by swatches, waffle dots and bars) */
.v-same { background:var(--v-same); fill:var(--v-same); } .v-other { background:var(--v-other); fill:var(--v-other); }
.v-falseGreen { background:var(--v-falseGreen); fill:var(--v-falseGreen); } .v-red { background:var(--v-red); fill:var(--v-red); }
.s-1 { background:var(--s-1); } .s-2 { background:var(--s-2); }

/* Waffle */
.waffle { display:block; width:100%; height:auto; }
.waffle circle { stroke:var(--panel); stroke-width:1.5; cursor:default; }
.waffle circle:hover { stroke:var(--text); }
.waffle circle.v-falseGreen { stroke:var(--text); stroke-width:1.5; }

/* Bars */
.hbars, .dots { display:grid; gap:12px; }
.hbar, .dotrow { display:grid; grid-template-columns:minmax(110px,32%) 1fr 64px; gap:12px; align-items:center; font-size:14px; }
.dotrow { grid-template-columns:minmax(110px,32%) 1fr; }
.hbar-label { display:flex; flex-direction:column; line-height:1.3; } .hbar-label small { color:var(--muted); font-size:12px; }
.hbar-track { height:16px; background:var(--track); border-radius:4px; overflow:hidden; }
.hbar-fill { display:block; height:100%; border-radius:0 4px 4px 0; background:var(--accent); }
.hbar-fill.v-other { background:var(--v-other); } .hbar-fill.v-same { background:var(--v-same); } .hbar-fill.v-falseGreen { background:var(--v-falseGreen); }
.hbar-value { font-weight:700; text-align:right; font-variant-numeric:tabular-nums; }
.dot-track { position:relative; height:30px; border-bottom:1px solid var(--line); }
.dot-track.bare { border:0; height:16px; }
.dot { position:absolute; width:12px; height:12px; border-radius:50%; transform:translate(-50%,-50%); box-shadow:0 0 0 2px var(--panel); }
.dot.s-1 { top:30%; } .dot.s-2 { top:70%; }
.tick { position:absolute; transform:translateX(-50%); font-size:12px; color:var(--muted); font-variant-numeric:tabular-nums; }
.tick:first-child { transform:none; } .tick:last-child { transform:translateX(-100%); }

/* One-cent example */
.cents { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
.cent { border-radius:10px; padding:12px; display:flex; flex-direction:column; font-size:14px; }
.cent strong { font-size:26px; } .cent small { color:var(--muted); }
.cent.ours { background:var(--same-bg); } .cent.theirs { background:var(--other-bg); }

/* Examples */
.examples { display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:12px; }
.example { background:var(--panel); border:1px solid var(--line); border-radius:12px; padding:14px; display:flex; flex-direction:column; gap:6px; font-size:14px; }
.example-tag { font:600 11px ui-monospace,Menlo,monospace; color:var(--muted); text-transform:uppercase; letter-spacing:0.05em; }
.example-agent { border-left:3px solid var(--v-other); padding-left:8px; }
.example-spec { border-left:3px solid var(--v-same); padding-left:8px; color:var(--muted); }

/* Models */
.model-card { background:var(--panel); border:1px solid var(--line); border-radius:14px; padding:18px; }
.model-head { display:flex; flex-wrap:wrap; align-items:baseline; gap:8px; margin-bottom:12px; font-size:18px; }
.model-head code { color:var(--muted); font-size:12px; }
.stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(110px,1fr)); gap:12px; }
.stat { display:flex; flex-direction:column; } .stat-value { font-size:26px; font-weight:700; } .stat-label { color:var(--muted); font-size:13px; }

/* Bugs */
.bugs { display:grid; gap:16px; }
.bug { background:var(--panel); border:1px solid var(--line); border-left:6px solid var(--v-falseGreen); border-radius:14px; padding:18px; }
.bug p { margin:10px 0; max-width:75ch; }
.bug-head { display:flex; gap:12px; align-items:flex-start; }
.bug-n { flex:none; width:30px; height:30px; border-radius:50%; background:var(--v-falseGreen); color:#fff; display:grid; place-items:center; font-weight:700; }
.bug-title { margin:0; font-size:18px; text-transform:none; letter-spacing:0; color:var(--text); }
.bug-badges { display:flex; flex-wrap:wrap; gap:8px; margin:12px 0 4px; }
.badge { font-size:13px; border:1px solid var(--line); border-radius:999px; padding:2px 10px; color:var(--muted); }
.badge.ok { color:var(--good-text); background:var(--same-bg); border-color:transparent; }
.badge.bad { color:var(--bad-text); background:var(--bad-bg); border-color:transparent; }
pre { background:var(--code-bg); border-radius:10px; padding:12px; overflow-x:auto; margin:8px 0; }

/* Takeaways */
.takeaways { display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:12px; }
.takeaway { background:var(--panel); border:1px solid var(--line); border-radius:14px; padding:16px; display:flex; flex-direction:column; gap:4px; font-size:14px; color:var(--muted); }
.takeaway strong { color:var(--text); font-size:16px; }

/* Accordions + data tables */
.acc { background:var(--panel); border:1px solid var(--line); border-radius:12px; margin-top:12px; }
.acc > summary { cursor:pointer; padding:14px 16px; font-weight:600; list-style-position:inside; }
.acc[open] > summary { border-bottom:1px solid var(--line); }
.acc-body { padding:4px 16px 16px; }
.acc.inner { margin-top:12px; } .acc.inner > summary { padding:10px 12px; font-weight:500; color:var(--muted); }
.acc.inner > :not(summary) { margin-left:12px; margin-right:12px; }
.scroll { overflow-x:auto; border:1px solid var(--line); border-radius:10px; }
table { width:100%; border-collapse:collapse; font-variant-numeric:tabular-nums; font-size:14px; }
th, td { padding:8px 12px; text-align:left; border-bottom:1px solid var(--line); white-space:nowrap; }
thead th { font-size:12px; color:var(--muted); font-weight:600; }
tbody tr:last-child > * { border-bottom:0; }
.good { color:var(--good-text); font-weight:600; } .mid { color:var(--muted); font-weight:600; } .bad { color:var(--bad-text); font-weight:700; }
.tag { font-size:11px; color:var(--muted); border:1px solid var(--line); border-radius:6px; padding:1px 6px; margin-left:6px; }
dl.glossary { margin:8px 0; } .glossary dt { font-weight:600; margin-top:10px; } .glossary dd { margin:2px 0 0; color:var(--muted); }

.tooltip { position:fixed; z-index:10; display:none; pointer-events:none; max-width:280px; background:var(--text); color:var(--bg); font-size:13px; padding:6px 10px; border-radius:8px; }
footer { margin-top:48px; color:var(--muted); font-size:13px; }

@media (max-width:760px) {
  .flow { grid-template-columns:1fr; gap:22px; }
  .step:not(:last-child)::after { content:"↓"; right:auto; left:24px; top:auto; bottom:-22px; transform:none; }
  .hbar { grid-template-columns:1fr 56px; } .hbar .hbar-label { grid-column:1 / -1; }
  .dotrow { grid-template-columns:1fr; gap:4px; }
  .dotrow.axis > span:first-child { display:none; }
}
`;
