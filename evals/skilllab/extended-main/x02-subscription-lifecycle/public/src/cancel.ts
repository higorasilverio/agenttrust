import type { Change, Subscription } from './types';

/** The customer cancels the subscription on day `today`. */
export function cancel(sub: Subscription, today: number): Change {
  throw new Error('not implemented');
}
