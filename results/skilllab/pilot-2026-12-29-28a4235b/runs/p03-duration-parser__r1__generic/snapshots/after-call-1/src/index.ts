// Each part takes its own trailing blanks, so long runs of blanks cannot cause heavy backtracking.
const DURATION =
  /^[ \t]*(?:(\d+)d[ \t]*)?(?:(\d+)h[ \t]*)?(?:(\d+)m[ \t]*)?(?:(\d+)s[ \t]*)?(?:(\d+)ms[ \t]*)?$/;

// Milliseconds per unit, in the order of the capture groups above: d, h, m, s, ms.
const UNIT_MS = [86_400_000, 3_600_000, 60_000, 1_000, 1];

const MAX_MS = 365 * 86_400_000;

/** Parses a duration like "1h 30m" and returns milliseconds. See TICKET.md for the format. */
export function parseDuration(text: string): number {
  const parts = DURATION.exec(text)?.slice(1);
  // Every group is optional, so also require at least one part.
  if (!parts || parts.every((part) => part === undefined)) {
    throw new SyntaxError(`Invalid duration: ${JSON.stringify(text)}`);
  }
  const total = parts.reduce((sum, part, i) => sum + Number(part ?? 0) * UNIT_MS[i], 0);
  if (total > MAX_MS) {
    throw new RangeError(`Duration is longer than 365 days: ${JSON.stringify(text)}`);
  }
  return total;
}
