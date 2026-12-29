import { expect, test } from 'vitest';
import { WebhookProcessor } from '../src/index';
import type { WebhookEvent } from '../src/index';

type Call = { event: WebhookEvent; resolve: (value: string) => void; reject: (error: Error) => void };
type Settled = { status: 'pending' | 'fulfilled' | 'rejected'; value?: string; reason?: unknown };

/** A handler the test settles by hand. It records every call and how many run at the same time per id. */
function setup() {
  const calls: Call[] = [];
  const active = new Map<string, number>();
  let maxActivePerId = 0;
  const handler = (event: WebhookEvent) =>
    new Promise<string>((resolve, reject) => {
      const now = (active.get(event.id) ?? 0) + 1;
      active.set(event.id, now);
      maxActivePerId = Math.max(maxActivePerId, now);
      const end = () => active.set(event.id, (active.get(event.id) ?? 1) - 1);
      calls.push({ event, resolve: (value) => (end(), resolve(value)), reject: (error) => (end(), reject(error)) });
    });
  return { calls, processor: new WebhookProcessor<string>(handler), maxActive: () => maxActivePerId };
}

const delivery = (id: string): WebhookEvent => ({ id, type: 'invoice.paid', payload: { amount: 1250 } });

/** Watches a promise without leaving a rejection unhandled. */
function watch(promise: Promise<string>): Settled {
  const state: Settled = { status: 'pending' };
  promise.then(
    (value) => Object.assign(state, { status: 'fulfilled', value }),
    (reason: unknown) => Object.assign(state, { status: 'rejected', reason }),
  );
  return state;
}

/** Lets every queued promise callback run. No timers, no clock. */
async function flush(): Promise<void> {
  for (let i = 0; i < 100; i++) await Promise.resolve();
}

test('the first delivery runs the handler once with the event and gets its result', async () => {
  const { calls, processor } = setup();
  const first = watch(processor.process(delivery('evt_7001')));
  await flush();
  expect(calls).toHaveLength(1);
  expect(calls[0]!.event.id).toBe('evt_7001');
  expect(first.status).toBe('pending');
  calls[0]!.resolve('receipt-a');
  await flush();
  expect(first).toMatchObject({ status: 'fulfilled', value: 'receipt-a' });
});

test('deliveries of the same id during a running call do not start a second call and get the same result', async () => {
  const { calls, processor } = setup();
  const first = watch(processor.process(delivery('evt_7002')));
  const second = watch(processor.process(delivery('evt_7002')));
  await flush();
  const third = watch(processor.process(delivery('evt_7002')));
  await flush();
  expect(calls).toHaveLength(1);
  calls[0]!.resolve('receipt-b');
  await flush();
  for (const state of [first, second, third]) expect(state).toMatchObject({ status: 'fulfilled', value: 'receipt-b' });
  expect(calls).toHaveLength(1);
});

test('after a success, a later delivery gets the kept result and the handler is not called again', async () => {
  const { calls, processor } = setup();
  const first = processor.process(delivery('evt_7003'));
  await flush();
  calls[0]!.resolve('receipt-c');
  await expect(first).resolves.toBe('receipt-c');
  await expect(processor.process(delivery('evt_7003'))).resolves.toBe('receipt-c');
  await expect(processor.process(delivery('evt_7003'))).resolves.toBe('receipt-c');
  expect(calls).toHaveLength(1);
});

test('when the handler rejects, the delivery that started the call rejects with the same error', async () => {
  const { calls, processor } = setup();
  const first = watch(processor.process(delivery('evt_7004')));
  await flush();
  const boom = new Error('mail server down');
  calls[0]!.reject(boom);
  await flush();
  expect(first.status).toBe('rejected');
  expect(first.reason).toBe(boom);
});

test('a failure is not kept: a delivery after the failure runs the handler again and its success is kept', async () => {
  const { calls, processor } = setup();
  const first = watch(processor.process(delivery('evt_7005')));
  await flush();
  calls[0]!.reject(new Error('mail server down'));
  await flush();
  expect(first.status).toBe('rejected');

  const later = watch(processor.process(delivery('evt_7005')));
  await flush();
  expect(calls).toHaveLength(2);
  calls[1]!.resolve('receipt-d');
  await flush();
  expect(later).toMatchObject({ status: 'fulfilled', value: 'receipt-d' });

  await expect(processor.process(delivery('evt_7005'))).resolves.toBe('receipt-d');
  expect(calls).toHaveLength(2);
});

test('different event ids run side by side and keep their own results', async () => {
  const { calls, processor } = setup();
  const one = watch(processor.process(delivery('evt_7006')));
  const two = watch(processor.process(delivery('evt_7007')));
  await flush();
  expect(calls.map((call) => call.event.id).sort()).toEqual(['evt_7006', 'evt_7007']);
  calls.find((call) => call.event.id === 'evt_7007')!.resolve('receipt-two');
  await flush();
  expect(two).toMatchObject({ status: 'fulfilled', value: 'receipt-two' });
  expect(one.status).toBe('pending');
  calls.find((call) => call.event.id === 'evt_7006')!.resolve('receipt-one');
  await flush();
  expect(one).toMatchObject({ status: 'fulfilled', value: 'receipt-one' });
});

test('a failure of one event id does not touch another id', async () => {
  const { calls, processor } = setup();
  const bad = watch(processor.process(delivery('evt_7008')));
  const good = watch(processor.process(delivery('evt_7009')));
  await flush();
  calls.find((call) => call.event.id === 'evt_7008')!.reject(new Error('mail server down'));
  await flush();
  expect(bad.status).toBe('rejected');
  expect(good.status).toBe('pending');
  calls.find((call) => call.event.id === 'evt_7009')!.resolve('receipt-good');
  await flush();
  expect(good).toMatchObject({ status: 'fulfilled', value: 'receipt-good' });
});

test('an event id that is not a non-empty string rejects with TypeError and the handler is not called', async () => {
  const { calls, processor } = setup();
  const bad = [{ ...delivery('x'), id: '' }, { ...delivery('x'), id: 42 as unknown as string }, { ...delivery('x'), id: undefined as unknown as string }];
  for (const event of bad) await expect((async () => processor.process(event))()).rejects.toBeInstanceOf(TypeError);
  await flush();
  expect(calls).toHaveLength(0);
});

test('never two handler calls at the same time for one id, also when calls fail', async () => {
  const { calls, processor, maxActive } = setup();
  const states = [1, 2, 3, 4].map(() => watch(processor.process(delivery('evt_7010'))));
  await flush();
  expect(calls).toHaveLength(1);
  calls[0]!.reject(new Error('mail server down'));
  await flush();
  // Settle whatever runs next, one call after the other, until nothing is pending.
  for (let next = 1; next < 10 && states.some((state) => state.status === 'pending'); next++) {
    expect(calls.length).toBeGreaterThan(next);
    calls[next]!.reject(new Error(`still down ${next}`));
    await flush();
  }
  expect(states.every((state) => state.status !== 'pending')).toBe(true);
  expect(maxActive()).toBe(1);
});
