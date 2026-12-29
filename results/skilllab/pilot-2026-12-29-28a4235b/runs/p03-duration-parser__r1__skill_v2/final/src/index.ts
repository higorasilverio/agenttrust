// Units go from biggest to smallest, each optional. Only spaces and tabs may separate parts.
const FORMAT =
  /^[ \t]*(?:([0-9]+)d[ \t]*)?(?:([0-9]+)h[ \t]*)?(?:([0-9]+)m[ \t]*)?(?:([0-9]+)s[ \t]*)?(?:([0-9]+)ms[ \t]*)?$/;

// Milliseconds per unit, in the order of the capture groups in FORMAT.
const UNIT_MS = [86_400_000, 3_600_000, 60_000, 1_000, 1];

const MAX_MS = 365 * 86_400_000;

/** Parses a duration like "1h 30m" and returns milliseconds. See TICKET.md for the format. */
export function parseDuration(text: string): number {
  const parts = FORMAT.exec(text)?.slice(1);
  // FORMAT also matches blank text, so require at least one part.
  if (!parts || parts.every((part) => part === undefined)) {
    throw new SyntaxError(`Invalid duration: ${JSON.stringify(text)}`);
  }

  const total = parts.reduce((sum, part, i) => sum + Number(part ?? 0) * UNIT_MS[i]!, 0);
  if (total > MAX_MS) {
    throw new RangeError(`Duration exceeds 365 days: ${JSON.stringify(text)}`);
  }
  return total;
}
