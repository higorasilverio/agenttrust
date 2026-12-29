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

const CFG: ConsumerConfig = { maxAttempts: 3, maxAgeMs: 10_000_000, dedupTtlMs: 1000 };

test('a duplicate does not make the id stay remembered longer', () => {
  const { consumer, calls } = setup(CFG);
  consumer.receive(ev('a'), 0);
  expect(consumer.receive(ev('a'), 600).status).toBe('duplicate');
  expect(consumer.receive(ev('a'), 1100)).toEqual({ id: 'a', status: 'done', attempt: 1 });
  expect(calls).toEqual([['a', 1], ['a', 1]]);
});

test('the time is counted from the moment the event was handled', () => {
  const { consumer, calls } = setup(CFG);
  consumer.receive(ev('a'), 0);
  expect(consumer.receive(ev('a'), 400).status).toBe('duplicate');
  expect(consumer.receive(ev('a'), 800).status).toBe('duplicate');
  expect(consumer.receive(ev('a'), 1200).status).toBe('done');
  expect(consumer.receive(ev('a'), 2100).status).toBe('duplicate');
  expect(consumer.receive(ev('a'), 2200).status).toBe('done');
  expect(calls).toHaveLength(3);
});

test('at exactly the dedup time the id is forgotten, one millisecond before it is not', () => {
  const { consumer } = setup(CFG);
  consumer.receive(ev('b'), 5000);
  consumer.receive(ev('c'), 5000);
  expect(consumer.receive(ev('b'), 5999).status).toBe('duplicate');
  expect(consumer.receive(ev('c'), 6000).status).toBe('done');
  expect(consumer.receive(ev('b'), 6000).status).toBe('done');
});
