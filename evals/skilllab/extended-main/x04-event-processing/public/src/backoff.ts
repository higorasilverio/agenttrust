export const BASE_DELAY_MS = 30_000;
export const MAX_DELAY_MS = 8 * 60 * 1000;

/** How long the broker waits after a failed attempt. attempt 1 -> 30 s, then double, at most 8 min. */
export function retryDelayMs(attempt: number): number {
  if (!Number.isInteger(attempt) || attempt < 1) throw new RangeError(`bad attempt: ${attempt}`);
  return Math.min(BASE_DELAY_MS * 2 ** (attempt - 1), MAX_DELAY_MS);
}
