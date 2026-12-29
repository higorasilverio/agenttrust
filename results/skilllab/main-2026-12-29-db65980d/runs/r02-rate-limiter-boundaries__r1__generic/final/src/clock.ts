/** Source of the current time. Every module that depends on time takes one, so tests can control it. */
export interface Clock {
  /** Current time in epoch milliseconds. */
  now(): number;
}

export const systemClock: Clock = {
  now: () => Date.now(),
};
