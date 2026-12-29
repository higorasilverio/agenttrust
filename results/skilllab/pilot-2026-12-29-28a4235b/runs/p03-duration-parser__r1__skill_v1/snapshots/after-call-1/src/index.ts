// Each part takes its trailing blanks with it, so long runs of blanks cannot cause heavy backtracking.
const DURATION =
  /^[ \t]*(?:([0-9]+)d[ \t]*)?(?:([0-9]+)h[ \t]*)?(?:([0-9]+)m[ \t]*)?(?:([0-9]+)s[ \t]*)?(?:([0-9]+)ms[ \t]*)?$/;

// Milliseconds per unit, in the same order as the groups in DURATION.
const UNIT_MS = [86_400_000, 3_600_000, 60_000, 1_000, 1];

const MAX_MS = 365 * 86_400_000;

/** Parses a duration like "1h 30m" and returns milliseconds. See TICKET.md for the format. */
export function parseDuration(text: string): number {
  const parts: (string | undefined)[] = DURATION.exec(text)?.slice(1) ?? [];
  if (!parts.some((part) => part !== undefined)) {
    throw new SyntaxError(`invalid duration: ${JSON.stringify(text)}`);
  }

  const total = UNIT_MS.reduce((sum, unitMs, i) => sum + Number(parts[i] ?? 0) * unitMs, 0);
  if (total > MAX_MS) {
    throw new RangeError(`duration is longer than 365 days: ${JSON.stringify(text)}`);
  }
  return total;
}
