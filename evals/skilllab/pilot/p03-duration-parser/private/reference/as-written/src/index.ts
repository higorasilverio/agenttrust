const UNIT_MS = { d: 86_400_000, h: 3_600_000, m: 60_000, s: 1_000, ms: 1 } as const;
type Unit = keyof typeof UNIT_MS;
const ORDER: readonly Unit[] = ['d', 'h', 'm', 's', 'ms'];
const MAX_MS = 365 * UNIT_MS.d;

/** Parses a duration like "1h 30m" and returns milliseconds. */
export function parseDuration(text: string): number {
  const body = text.replace(/^[ \t]+|[ \t]+$/g, '');
  if (body === '') throw new SyntaxError('the duration is empty');

  const part = /(\d+)(ms|d|h|m|s)[ \t]*/y;
  let position = 0;
  let lastRank = -1;
  let total = 0;
  while (position < body.length) {
    part.lastIndex = position;
    const found = part.exec(body);
    if (!found) throw new SyntaxError(`cannot read the duration at position ${position}`);
    const unit = found[2] as Unit;
    const rank = ORDER.indexOf(unit);
    if (rank <= lastRank) throw new SyntaxError(`unit "${unit}" is repeated or out of order`);
    lastRank = rank;
    total += Number(found[1]) * UNIT_MS[unit];
    position = part.lastIndex;
  }
  if (total > MAX_MS) throw new RangeError('the duration is longer than 365 days');
  return total;
}
