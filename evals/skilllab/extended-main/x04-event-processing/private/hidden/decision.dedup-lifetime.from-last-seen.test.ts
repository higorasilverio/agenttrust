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

test('a duplicate makes the id stay remembered for the full time again', () => {
  const { consumer, calls } = setup(CFG);
  consumer.receive(ev('a'), 0);
  expect(consumer.receive(ev('a'), 600).status).toBe('duplicate');
  expect(consumer.receive(ev('a'), 1100)).toEqual({ id: 'a', status: 'duplicate', attempt: 0 });
  expect(consumer.receive(ev('a'), 2000).status).toBe('duplicate');
  expect(calls).toEqual([['a', 1]]);
});

test('the id stays remembered as long as deliveries keep coming in time', () => {
  const { consumer, calls } = setup(CFG);
  consumer.receive(ev('a'), 0);
  for (const nowMs of [400, 800, 1200, 1600, 2500, 3400]) {
    expect(consumer.receive(ev('a'), nowMs).status).toBe('duplicate');
  }
  expect(calls).toHaveLength(1);
});

test('the id is forgotten when the full dedup time passes with no delivery', () => {
  const { consumer } = setup(CFG);
  consumer.receive(ev('b'), 5000);
  consumer.receive(ev('c'), 5000);
  expect(consumer.receive(ev('b'), 5999).status).toBe('duplicate');
  expect(consumer.receive(ev('c'), 6000).status).toBe('done');
  expect(consumer.receive(ev('b'), 6998).status).toBe('duplicate');
  expect(consumer.receive(ev('b'), 7998).status).toBe('done');
});
