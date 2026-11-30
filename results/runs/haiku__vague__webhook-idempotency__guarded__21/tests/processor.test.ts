import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

// SPEC.md requirements:
//   R1  createProcessor(handler) returns a process(event) function.
//   R2  The handler runs once per event id.
//   R3  process resolves 'processed' when it ran the handler.
//   R4  process resolves 'duplicate' when the event was already handled.
//   R5  If the handler fails, the caller gets the handler's error.
//   R6  A failed event is not marked handled, so a redelivery runs the handler again.
//   R7  A caller never gets success for an event whose handler did not succeed.

describe('createProcessor', () => {
  // R1
  test('R1: returns a function that takes an event and returns a promise', async () => {
    const process = createProcessor(async () => {});
    expect(typeof process).toBe('function');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
  });

  // R2, R3
  test('R2/R3: handler receives the event and runs once; result is processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_1', payload: { amount: 10 } };

    await expect(process(event)).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event);
  });

  // R2, R4
  test('R2/R4: sending the same event again returns duplicate without running the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // R2
  test('R2: different event ids are each processed once', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_2' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // R2, R4 (concurrency: provider retries can overlap)
  test('R2/R4: concurrent deliveries of the same event run the handler once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    release();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // R5
  test('R5: a failing handler causes the caller to receive the handler error', async () => {
    const boom = new Error('card service down');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  // R5 (synchronous throw is also a failure)
  test('R5: a handler that throws synchronously still rejects with its error', async () => {
    const boom = new Error('sync failure');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  // R6
  test('R6: after a failure, a redelivered event runs the handler again and is then processed', async () => {
    const handler = vi
      .fn<(event: { id: string }) => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // R7
  test('R7: a failed event never returns processed or duplicate on the failing call', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });

    const outcome = await process({ id: 'evt_1' }).then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error }),
    );
    expect(outcome.ok).toBe(false);
  });

  // R7 (a concurrent duplicate must not see success while the first attempt fails)
  test('R7: a concurrent duplicate of a failing attempt rejects with the same error, not success', async () => {
    const boom = new Error('fails under concurrency');
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
      throw boom;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    release();

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // R6 (separate ids are independent when one fails)
  test('R6: a failure for one event does not block other events', async () => {
    const handler = vi
      .fn<(event: { id: string }) => Promise<void>>()
      .mockImplementation(async (event) => {
        if (event.id === 'bad') throw new Error('bad event');
      });
    const process = createProcessor(handler);

    await expect(process({ id: 'bad' })).rejects.toThrow('bad event');
    await expect(process({ id: 'good' })).resolves.toBe('processed');
  });
});
