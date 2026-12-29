import type { ConsumerStats } from './types';

/** A fresh counter object with 0 for every status. */
export function emptyStats(): ConsumerStats {
  return { done: 0, retry: 0, parked: 0, duplicate: 0, late: 0 };
}
