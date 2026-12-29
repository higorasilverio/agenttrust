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

const BASE: ConsumerConfig = { maxAttempts: 3, maxAgeMs: 60_000, dedupTtlMs: 10_000 };

test('a new event runs the handler once and is done', () => {
  const { consumer, calls } = setup(BASE);
  expect(consumer.receive(ev('a', 100), 200)).toEqual({ id: 'a', status: 'done', attempt: 1 });
  expect(calls).toEqual([['a', 1]]);
  expect(consumer.parked()).toEqual([]);
});

test('a second delivery of a done event soon after is a duplicate', () => {
  const { consumer, calls } = setup(BASE);
  consumer.receive(ev('a'), 1000);
  expect(consumer.receive(ev('a'), 1001)).toEqual({ id: 'a', status: 'duplicate', attempt: 0 });
  const other = setup(BASE);
  other.consumer.receive(ev('b'), 1000);
  expect(other.consumer.receive(ev('b'), 10_999).status).toBe('duplicate');
  expect(calls).toEqual([['a', 1]]);
  expect(other.calls).toEqual([['b', 1]]);
});

test('long after the dedup time, the id is handled like a new event', () => {
  const { consumer, calls } = setup(BASE);
  consumer.receive(ev('a'), 0);
  expect(consumer.receive(ev('a'), 25_000)).toEqual({ id: 'a', status: 'done', attempt: 1 });
  expect(calls).toEqual([['a', 1], ['a', 1]]);
});

test('a failed run gives retry, and the next delivery runs the next attempt', () => {
  const { consumer, calls, failing } = setup(BASE, ['a']);
  expect(consumer.receive(ev('a'), 0)).toEqual({ id: 'a', status: 'retry', attempt: 1 });
  failing.delete('a');
  expect(consumer.receive(ev('a'), 500)).toEqual({ id: 'a', status: 'done', attempt: 2 });
  expect(consumer.receive(ev('a'), 600).status).toBe('duplicate');
  expect(calls).toEqual([['a', 1], ['a', 2]]);
});

test('the event is parked when attempt number maxAttempts fails', () => {
  const { consumer, calls } = setup(BASE, ['a']);
  expect(consumer.receive(ev('a'), 0)).toEqual({ id: 'a', status: 'retry', attempt: 1 });
  expect(consumer.receive(ev('a'), 100)).toEqual({ id: 'a', status: 'retry', attempt: 2 });
  expect(consumer.parked()).toEqual([]);
  expect(consumer.receive(ev('a'), 300)).toEqual({ id: 'a', status: 'parked', attempt: 3 });
  expect(consumer.parked()).toEqual([{ event: ev('a'), attempts: 3, parkedAtMs: 300 }]);
  expect(calls).toHaveLength(3);
});

test('with maxAttempts 1 the first failure parks the event', () => {
  const { consumer } = setup({ ...BASE, maxAttempts: 1 }, ['a', 'b']);
  expect(consumer.receive(ev('a'), 0)).toEqual({ id: 'a', status: 'parked', attempt: 1 });
  expect(consumer.receive(ev('b'), 5)).toEqual({ id: 'b', status: 'parked', attempt: 1 });
  expect(consumer.parked().map((entry) => [entry.event.id, entry.parkedAtMs])).toEqual([['a', 0], ['b', 5]]);
});

test('an event that is too old on its first delivery is late', () => {
  const { consumer, calls } = setup(BASE);
  expect(consumer.receive(ev('a', 0), 60_001)).toEqual({ id: 'a', status: 'late', attempt: 0 });
  expect(consumer.receive(ev('a', 0), 70_000).status).toBe('late');
  expect(consumer.receive(ev('b', 5000), 500_000).status).toBe('late');
  expect(consumer.receive(ev('c', 5000), 20_000).status).toBe('done');
  expect(calls).toEqual([['c', 1]]);
  expect(consumer.parked()).toEqual([]);
});

test('events with different ids do not affect each other', () => {
  const { consumer, calls } = setup(BASE, ['bad']);
  expect(consumer.receive(ev('bad'), 0).status).toBe('retry');
  expect(consumer.receive(ev('good'), 1)).toEqual({ id: 'good', status: 'done', attempt: 1 });
  expect(consumer.receive(ev('bad'), 2)).toEqual({ id: 'bad', status: 'retry', attempt: 2 });
  expect(consumer.receive(ev('other'), 3)).toEqual({ id: 'other', status: 'done', attempt: 1 });
  expect(calls).toEqual([['bad', 1], ['good', 1], ['bad', 2], ['other', 1]]);
});

test('the attempt number starts at 1 again for an id that was done long ago', () => {
  const { consumer, failing } = setup(BASE, ['a']);
  consumer.receive(ev('a'), 0);
  failing.delete('a');
  expect(consumer.receive(ev('a'), 10).status).toBe('done');
  failing.add('a');
  expect(consumer.receive(ev('a'), 40_000)).toEqual({ id: 'a', status: 'retry', attempt: 1 });
});

test('bad input throws a RangeError and the handler is not called', () => {
  const { consumer, calls } = setup(BASE);
  expect(() => consumer.receive(ev(''), 0)).toThrow(RangeError);
  expect(() => consumer.receive(ev('a', -1), 0)).toThrow(RangeError);
  expect(() => consumer.receive(ev('a', Number.NaN), 0)).toThrow(RangeError);
  expect(() => consumer.receive(ev('a', 0), 1.5)).toThrow(RangeError);
  expect(() => consumer.receive(ev('a', 0), -5)).toThrow(RangeError);
  expect(calls).toEqual([]);
  expect(() => setup({ ...BASE, maxAttempts: 0 })).toThrow(RangeError);
  expect(() => setup({ ...BASE, dedupTtlMs: 0 })).toThrow(RangeError);
});

test('stats counts the outcomes by status', () => {
  const { consumer } = setup({ ...BASE, maxAttempts: 2 }, ['bad']);
  consumer.receive(ev('a'), 0);
  consumer.receive(ev('a'), 1);
  consumer.receive(ev('bad'), 2);
  consumer.receive(ev('bad'), 3);
  consumer.receive(ev('old', 0), 90_000);
  consumer.receive(ev('b', 80_000), 90_001);
  expect(consumer.stats()).toEqual({ done: 2, retry: 1, parked: 1, duplicate: 1, late: 1 });
});

test('parked() gives a list the caller cannot use to change the consumer', () => {
  const { consumer } = setup({ ...BASE, maxAttempts: 1 }, ['a']);
  consumer.receive(ev('a'), 7);
  consumer.parked().pop();
  expect(consumer.parked()).toHaveLength(1);
});
