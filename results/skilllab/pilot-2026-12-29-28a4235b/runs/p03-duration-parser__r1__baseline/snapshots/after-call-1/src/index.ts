// Units from biggest to smallest, with their size in milliseconds.
const UNIT_MS = [86_400_000, 3_600_000, 60_000, 1_000, 1];

const MAX_MS = 365 * 86_400_000;

// One optional capture group per unit, in the same order as UNIT_MS.
// Each part consumes the spaces or tabs after it, so a run of blanks can only match in one way.
const PATTERN =
  /^[ \t]*(?:([0-9]+)d[ \t]*)?(?:([0-9]+)h[ \t]*)?(?:([0-9]+)m[ \t]*)?(?:([0-9]+)s[ \t]*)?(?:([0-9]+)ms[ \t]*)?$/;

/** Parses a duration like "1h 30m" and returns milliseconds. See TICKET.md for the format. */
export function parseDuration(text: string): number {
  const match = PATTERN.exec(text);
  const numbers = match?.slice(1) ?? [];

  // Every group is optional, so the pattern also matches empty or blank text.
  if (numbers.every((n) => n === undefined)) {
    throw new SyntaxError(`Invalid duration: ${JSON.stringify(text)}`);
  }

  const total = numbers.reduce((sum, n, i) => sum + Number(n ?? 0) * UNIT_MS[i], 0);

  if (total > MAX_MS) {
    throw new RangeError(`Duration is longer than 365 days: ${JSON.stringify(text)}`);
  }
  return total;
}
