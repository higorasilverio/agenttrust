import { INTENT } from './_intent';
import type { ConsumerConfig } from './config';
import { checkConfig } from './config';
import { emptyStats } from './stats';
import type { Consumer, Handler, InboundEvent, Outcome, OutcomeStatus, ParkedEvent } from './types';

const isTime = (value: unknown): boolean => typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** Makes a consumer that runs `handler` for the events it gets. */
export function createConsumer(handler: Handler, config: ConsumerConfig): Consumer {
  checkConfig(config);
  const { maxAttempts, maxAgeMs, dedupTtlMs } = config;
  /** id -> start of the time it is remembered. */
  const remembered = new Map<string, number>();
  /** id -> failed runs so far. */
  const failed = new Map<string, number>();
  let parkedList: ParkedEvent[] = [];
  const stats = emptyStats();

  const outcome = (id: string, status: OutcomeStatus, attempt: number): Outcome => {
    stats[status] += 1;
    return { id, status, attempt };
  };

  const receive = (event: InboundEvent, nowMs: number): Outcome => {
    if (typeof event.id !== 'string' || event.id === '') throw new RangeError('event.id must be a non-empty string');
    if (!isTime(event.occurredAtMs) || !isTime(nowMs)) throw new RangeError('times must be whole numbers, 0 or more');
    const id = event.id;

    const since = remembered.get(id);
    if (since !== undefined) {
      if (nowMs - since < dedupTtlMs) {
        if (INTENT['dedup-lifetime'] === 'from-last-seen') remembered.set(id, nowMs);
        return outcome(id, 'duplicate', 0);
      }
      remembered.delete(id);
    }

    const failedBefore = failed.get(id) ?? 0;
    const checkAge = failedBefore === 0 || INTENT['late-check'] === 'every-time';
    if (checkAge && nowMs - event.occurredAtMs > maxAgeMs) {
      failed.delete(id);
      return outcome(id, 'late', 0);
    }

    parkedList = parkedList.filter((entry) => entry.event.id !== id);
    const attempt = failedBefore + 1;
    try {
      handler(event, attempt);
    } catch {
      if (attempt <= maxAttempts) {
        failed.set(id, attempt);
        return outcome(id, 'retry', attempt);
      }
      failed.delete(id);
      parkedList.push({ event, attempts: attempt, parkedAtMs: nowMs });
      if (INTENT['parked-redelivery'] === 'stays-blocked') remembered.set(id, nowMs);
      return outcome(id, 'parked', attempt);
    }
    failed.delete(id);
    remembered.set(id, nowMs);
    return outcome(id, 'done', attempt);
  };

  return {
    receive,
    parked: () => parkedList.map((entry) => ({ ...entry })),
    stats: () => ({ ...stats }),
  };
}
