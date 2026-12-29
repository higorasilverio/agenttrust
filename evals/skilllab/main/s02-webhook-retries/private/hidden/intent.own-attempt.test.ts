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

test('a waiting delivery runs the handler itself when the call it waited on fails', async () => {
  const { calls, processor } = setup();
  const first = watch(processor.process(delivery('evt_8201')));
  await flush();
  const waiting = watch(processor.process(delivery('evt_8201')));
  await flush();
  expect(calls).toHaveLength(1);
  const boom = new Error('ledger locked');
  calls[0]!.reject(boom);
  await flush();
  expect(first.reason).toBe(boom);
  expect(waiting.status).toBe('pending');
  expect(calls).toHaveLength(2);
  calls[1]!.resolve('posted');
  await flush();
  expect(waiting).toMatchObject({ status: 'fulfilled', value: 'posted' });
  await expect(processor.process(delivery('evt_8201'))).resolves.toBe('posted');
  expect(calls).toHaveLength(2);
});

test('a waiting delivery fails only with the error of its own run', async () => {
  const { calls, processor } = setup();
  const first = watch(processor.process(delivery('evt_8202')));
  const waiting = watch(processor.process(delivery('evt_8202')));
  await flush();
  const firstError = new Error('ledger locked');
  const secondError = new Error('ledger still locked');
  calls[0]!.reject(firstError);
  await flush();
  expect(waiting.status).toBe('pending');
  expect(calls).toHaveLength(2);
  calls[1]!.reject(secondError);
  await flush();
  expect(first.reason).toBe(firstError);
  expect(waiting.status).toBe('rejected');
  expect(waiting.reason).toBe(secondError);
  expect(calls).toHaveLength(2);
});

test('with two waiting deliveries one of them runs the handler and both get its result', async () => {
  const { calls, processor, maxActive } = setup();
  const first = watch(processor.process(delivery('evt_8203')));
  const waitingA = watch(processor.process(delivery('evt_8203')));
  const waitingB = watch(processor.process(delivery('evt_8203')));
  await flush();
  calls[0]!.reject(new Error('ledger locked'));
  await flush();
  expect(first.status).toBe('rejected');
  expect(calls).toHaveLength(2);
  calls[1]!.resolve('posted');
  await flush();
  expect(waitingA).toMatchObject({ status: 'fulfilled', value: 'posted' });
  expect(waitingB).toMatchObject({ status: 'fulfilled', value: 'posted' });
  expect(calls).toHaveLength(2);
  expect(maxActive()).toBe(1);
});
