import type { Change, Subscription } from './types';

/** The customer moves the subscription to another plan on day `today`. */
export function changePlan(sub: Subscription, newPlanId: string, today: number): Change {
  throw new Error('not implemented');
}
