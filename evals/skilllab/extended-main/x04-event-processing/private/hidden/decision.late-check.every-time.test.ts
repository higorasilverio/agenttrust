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

const CFG: ConsumerConfig = { maxAttempts: 3, maxAgeMs: 1000, dedupTtlMs: 500 };

test('a retry that arrives after the max age is late and the handler does not run', () => {
  const { consumer, calls, failing } = setup(CFG, ['a']);
  expect(consumer.receive(ev('a', 0), 900)).toEqual({ id: 'a', status: 'retry', attempt: 1 });
  failing.delete('a');
  expect(consumer.receive(ev('a', 0), 1500)).toEqual({ id: 'a', status: 'late', attempt: 0 });
  expect(calls).toEqual([['a', 1]]);
  expect(consumer.parked()).toEqual([]);
});

test('later deliveries of that event are late too, and it is never parked', () => {
  const { consumer, calls } = setup(CFG, ['a']);
  consumer.receive(ev('a', 0), 900);
  expect(consumer.receive(ev('a', 0), 1500).status).toBe('late');
  expect(consumer.receive(ev('a', 0), 2500)).toEqual({ id: 'a', status: 'late', attempt: 0 });
  expect(calls).toHaveLength(1);
  expect(consumer.parked()).toEqual([]);
});

test('a retry with an age of exactly the max age still runs, and one more is late', () => {
  const { consumer, calls, failing } = setup(CFG, ['b', 'c']);
  consumer.receive(ev('b', 200), 300);
  consumer.receive(ev('c', 200), 300);
  failing.clear();
  expect(consumer.receive(ev('b', 200), 1200)).toEqual({ id: 'b', status: 'done', attempt: 2 });
  expect(consumer.receive(ev('c', 200), 1201)).toEqual({ id: 'c', status: 'late', attempt: 0 });
  expect(calls).toEqual([['b', 1], ['c', 1], ['b', 2]]);
});
