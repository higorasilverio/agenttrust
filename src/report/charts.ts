import type { RunRecord } from '../types.ts';
import { esc, VERDICT_LABELS, VERDICTS, verdictOf, type Verdict } from './data.ts';

/**
 * Charts without a library. The waffle is inline SVG (no text inside, so it scales on a phone).
 * Bars and dots are HTML, so their labels stay readable at any width.
 * Every mark has a data-tip for the hover tooltip (see TOOLTIP_SCRIPT).
 */

const tip = (text: string) => `data-tip="${esc(text)}"`;

export function verdictLegend(counts?: Record<Verdict, number>): string {
  return `<ul class="legend">${VERDICTS.map(
    (verdict) => `<li><span class="swatch v-${verdict}"></span>${VERDICT_LABELS[verdict]}${counts ? ` <strong>${counts[verdict]}</strong>` : ''}</li>`,
  ).join('')}</ul>`;
}

/** One dot per run, grouped by verdict, filled row by row. */
export function waffle(runs: RunRecord[], label: string, columns = 40): string {
  const cell = 12;
  const radius = 4.5;
  const order = (run: RunRecord) => VERDICTS.indexOf(verdictOf(run));
  const sorted = [...runs].sort((a, b) => order(a) - order(b) || a.id.localeCompare(b.id));
  const rows = Math.ceil(sorted.length / columns);
  const dots = sorted
    .map((run, index) => {
      const verdict = verdictOf(run);
      const x = (index % columns) * cell + cell / 2;
      const y = Math.floor(index / columns) * cell + cell / 2;
      const r = verdict === 'falseGreen' ? radius + 1 : radius;
      return `<circle class="v-${verdict}" cx="${x}" cy="${y}" r="${r}" ${tip(`${VERDICT_LABELS[verdict]} · ${run.model} · ${run.challenge} · ${run.strategy} #${run.attempt}`)}/>`;
    })
    .join('');
  return `<svg class="waffle" viewBox="0 0 ${columns * cell} ${rows * cell}" role="img" aria-label="${esc(label)}">${dots}</svg>`;
}

export type Bar = { label: string; value: number; display: string; tip: string; verdict?: Verdict; note?: string };

/** Horizontal bars. `max` sets the full width of the track. */
export function hbars(bars: Bar[], max = 1): string {
  return `<div class="hbars">${bars
    .map(
      (bar) => `<div class="hbar" ${tip(bar.tip)}>
      <span class="hbar-label">${esc(bar.label)}${bar.note ? `<small>${esc(bar.note)}</small>` : ''}</span>
      <span class="hbar-track"><span class="hbar-fill${bar.verdict ? ` v-${bar.verdict}` : ''}" style="width:${Math.max((bar.value / max) * 100, bar.value > 0 ? 1.5 : 0)}%"></span></span>
      <span class="hbar-value">${esc(bar.display)}</span>
    </div>`,
    )
    .join('')}</div>`;
}

export type DotRow = { label: string; note?: string; dots: { series: number; value: number; tip: string }[] };

/** Dot plot on a shared axis from `min` to `max` (a dot encodes position, not length, so the axis may start above 0). */
export function dotPlot(rows: DotRow[], series: string[], min: number, max: number, format: (value: number) => string): string {
  const x = (value: number) => ((value - min) / (max - min)) * 100;
  const ticks = [0, 0.5, 1].map((step) => min + step * (max - min));
  const legend = `<ul class="legend">${series.map((name, index) => `<li><span class="swatch s-${index + 1} round"></span>${esc(name)}</li>`).join('')}</ul>`;
  const body = rows
    .map(
      (row) => `<div class="dotrow">
      <span class="hbar-label">${esc(row.label)}${row.note ? `<small>${esc(row.note)}</small>` : ''}</span>
      <span class="dot-track">${row.dots.map((dot) => `<span class="dot s-${dot.series + 1}" style="left:${x(dot.value)}%" ${tip(dot.tip)}></span>`).join('')}</span>
    </div>`,
    )
    .join('');
  const axis = `<div class="dotrow axis"><span></span><span class="dot-track bare">${ticks.map((tick) => `<span class="tick" style="left:${x(tick)}%">${format(tick)}</span>`).join('')}</span></div>`;
  return `${legend}<div class="dots">${body}${axis}</div>`;
}

/** Shared hover tooltip for every [data-tip] mark. Works with mouse and touch. The same numbers are in the data tables. */
export const TOOLTIP_SCRIPT = `
(() => {
  const box = document.createElement('div');
  box.className = 'tooltip';
  box.setAttribute('role', 'status');
  document.body.appendChild(box);
  const show = (target, x, y) => {
    box.textContent = target.getAttribute('data-tip');
    box.style.display = 'block';
    const w = box.offsetWidth, h = box.offsetHeight;
    box.style.left = Math.min(Math.max(8, x - w / 2), window.innerWidth - w - 8) + 'px';
    box.style.top = (y - h - 12 < 8 ? y + 16 : y - h - 12) + 'px';
  };
  document.addEventListener('pointerover', (event) => {
    const target = event.target.closest && event.target.closest('[data-tip]');
    if (!target) { box.style.display = 'none'; return; }
    show(target, event.clientX, event.clientY);
  });
  document.addEventListener('pointermove', (event) => {
    if (box.style.display === 'block' && event.target.closest && event.target.closest('[data-tip]')) show(event.target.closest('[data-tip]'), event.clientX, event.clientY);
  });
  document.addEventListener('scroll', () => { box.style.display = 'none'; }, { passive: true });
})();
`;
