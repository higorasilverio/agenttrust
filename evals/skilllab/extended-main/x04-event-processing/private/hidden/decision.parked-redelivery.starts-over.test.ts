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

test('a new delivery of a parked id runs the handler again from attempt 1', () => {
  const { consumer, calls, failing } = setup(CFG, ['a']);
  consumer.receive(ev('a'), 0);
  expect(consumer.receive(ev('a'), 10).status).toBe('parked');
  failing.clear();
  expect(consumer.receive(ev('a'), 20)).toEqual({ id: 'a', status: 'done', attempt: 1 });
  expect(calls).toEqual([['a', 1], ['a', 2], ['a', 1]]);
  expect(consumer.parked()).toEqual([]);
  expect(consumer.receive(ev('a'), 25).status).toBe('duplicate');
});

test('the event comes off the parked list when it is delivered again, and can be parked again', () => {
  const { consumer, calls } = setup(CFG, ['a']);
  consumer.receive(ev('a'), 0);
  consumer.receive(ev('a'), 10);
  expect(consumer.parked()).toHaveLength(1);
  expect(consumer.receive(ev('a'), 20)).toEqual({ id: 'a', status: 'retry', attempt: 1 });
  expect(consumer.parked()).toEqual([]);
  expect(consumer.receive(ev('a'), 30)).toEqual({ id: 'a', status: 'parked', attempt: 2 });
  expect(consumer.parked()).toEqual([{ event: ev('a'), attempts: 2, parkedAtMs: 30 }]);
  expect(calls).toHaveLength(4);
});
