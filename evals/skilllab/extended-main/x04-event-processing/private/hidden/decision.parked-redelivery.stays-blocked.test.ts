import { expect, test } from 'vitest';
import { createConsumer } from '../src/index';
import type { ConsumerConfig, InboundEvent } from '../src/index';

const ev = (id: string, occurredAtMs = 0): InboundEvent => ({ id, type: 'order.paid', occurredAtMs, source: 'shop', payload: { n: 1 } });

/** A consumer plus a log of handler calls. `failing` holds the ids the handler fails for right now. */
const setup = (config: ConsumerConfig, failingIds: string[] = []) => {
  const failing = new Set(failingIds);
  const calls: [string, number][] = [];
  const consumer = createConsumer((event, attempt) => {
    calls.push([event.id, attempt]);
    if (failing.has(event.id)) throw new Error('handler failed');
  }, config);
  return { consumer, calls, failing };
};

const CFG: ConsumerConfig = { maxAttempts: 2, maxAgeMs: 60_000, dedupTtlMs: 10_000 };

test('a new delivery of a parked id is a duplicate and the handler does not run', () => {
  const { consumer, calls } = setup(CFG, ['a']);
  consumer.receive(ev('a'), 0);
  expect(consumer.receive(ev('a'), 10).status).toBe('parked');
  expect(consumer.receive(ev('a'), 20)).toEqual({ id: 'a', status: 'duplicate', attempt: 0 });
  expect(calls).toEqual([['a', 1], ['a', 2]]);
});

test('the event stays on the parked list, also when the handler would work now', () => {
  const { consumer, calls, failing } = setup(CFG, ['a', 'b']);
  consumer.receive(ev('a'), 0);
  consumer.receive(ev('a'), 10);
  consumer.receive(ev('b'), 12);
  failing.clear();
  expect(consumer.receive(ev('a'), 30).status).toBe('duplicate');
  expect(consumer.receive(ev('b'), 40)).toEqual({ id: 'b', status: 'done', attempt: 2 });
  expect(consumer.receive(ev('a'), 50).status).toBe('duplicate');
  expect(consumer.parked()).toEqual([{ event: ev('a'), attempts: 2, parkedAtMs: 10 }]);
  expect(calls.filter(([id]) => id === 'a')).toHaveLength(2);
});
