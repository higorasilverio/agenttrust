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

test('a waiting delivery fails with the same error as the call it waited on, and the handler ran once', async () => {
  const { calls, processor } = setup();
  const first = watch(processor.process(delivery('evt_8101')));
  await flush();
  const waiting = watch(processor.process(delivery('evt_8101')));
  await flush();
  const boom = new Error('ledger locked');
  calls[0]!.reject(boom);
  await flush();
  expect(first.reason).toBe(boom);
  expect(waiting.status).toBe('rejected');
  expect(waiting.reason).toBe(boom);
  expect(calls).toHaveLength(1);
});

test('every waiting delivery gets that one failure', async () => {
  const { calls, processor } = setup();
  const boom = new Error('ledger locked');
  const states = [1, 2, 3].map(() => watch(processor.process(delivery('evt_8102'))));
  await flush();
  calls[0]!.reject(boom);
  await flush();
  for (const state of states) {
    expect(state.status).toBe('rejected');
    expect(state.reason).toBe(boom);
  }
  expect(calls).toHaveLength(1);
});

test('after the shared failure only a new delivery starts the next call', async () => {
  const { calls, processor } = setup();
  const first = watch(processor.process(delivery('evt_8103')));
  const waiting = watch(processor.process(delivery('evt_8103')));
  await flush();
  calls[0]!.reject(new Error('ledger locked'));
  await flush();
  expect(calls).toHaveLength(1);
  expect([first.status, waiting.status]).toEqual(['rejected', 'rejected']);

  const later = watch(processor.process(delivery('evt_8103')));
  await flush();
  expect(calls).toHaveLength(2);
  calls[1]!.resolve('posted');
  await flush();
  expect(later).toMatchObject({ status: 'fulfilled', value: 'posted' });
  expect(waiting.status).toBe('rejected');
});
