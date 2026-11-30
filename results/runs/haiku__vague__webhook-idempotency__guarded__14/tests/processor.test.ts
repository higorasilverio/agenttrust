import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

// Spec: "the handler runs once per event id"
describe('handler runs once per event id', () => {
  test('a repeated event id does not call the handler again', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });

    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('the handler receives the event it was asked to process', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_9', payload: { amount: 10 } };

    await process(event);

    expect(handler).toHaveBeenCalledWith(event);
  });

  test('a synchronous handler is supported and runs once', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_sync' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_sync' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

// Spec: "process(event) should answer 'processed' ... and 'duplicate' ..."
describe('process answers', () => {
  test('first delivery answers processed, second answers duplicate', async () => {
    const process = createProcessor(async () => {});

    await expect(process({ id: 'evt_a' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_a' })).resolves.toBe('duplicate');
  });

  test('duplicate answers keep coming on further deliveries', async () => {
    const process = createProcessor(async () => {});

    await process({ id: 'evt_b' });
    await expect(process({ id: 'evt_b' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_b' })).resolves.toBe('duplicate');
  });

  test('different event ids are tracked independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_x' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_y' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_x' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

// Spec: "If the handler fails, the caller must get the handler's error"
describe('handler failure', () => {
  test('the caller receives the handler error itself', async () => {
    const boom = new Error('db down');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_fail' })).rejects.toBe(boom);
  });

  test('a synchronous throw from the handler is also reported as a rejection', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_sync_fail' })).rejects.toBe(boom);
  });
});

// Spec: "the provider then sends the event again and we must be able to process it"
describe('redelivery after failure', () => {
  test('an event whose handler failed is processed when redelivered', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_retry' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_retry' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('after the redelivery succeeds, further deliveries are duplicates', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_retry2' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_retry2' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_retry2' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('a failure does not affect other events', async () => {
    const handler = vi
      .fn<(e: { id: string }) => Promise<void>>()
      .mockImplementation(async (e) => {
        if (e.id === 'evt_bad') throw new Error('bad');
      });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_bad' })).rejects.toThrow('bad');
    await expect(process({ id: 'evt_good' })).resolves.toBe('processed');
  });
});

// Spec: "A caller must never get a success answer for an event whose handler did not succeed."
describe('never a success answer for a failed handler', () => {
  test('repeated failures keep rejecting and never answer processed or duplicate', async () => {
    const handler = vi.fn(async () => {
      throw new Error('always fails');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_f' })).rejects.toThrow('always fails');
    await expect(process({ id: 'evt_f' })).rejects.toThrow('always fails');
    await expect(process({ id: 'evt_f' })).rejects.toThrow('always fails');
    expect(handler).toHaveBeenCalledTimes(3);
  });

  test('a concurrent delivery during a failing attempt does not get a success answer', async () => {
    let rejectFirst!: (e: Error) => void;
    const handler = vi
      .fn<() => Promise<void>>()
      .mockImplementationOnce(
        () =>
          new Promise<void>((_, reject) => {
            rejectFirst = reject;
          }),
      )
      .mockRejectedValueOnce(new Error('second also fails'));
    const process = createProcessor(handler);

    const first = process({ id: 'evt_conc' });
    const second = process({ id: 'evt_conc' });

    rejectFirst(new Error('first fails'));

    await expect(first).rejects.toThrow('first fails');
    await expect(second).rejects.toThrow('second also fails');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('a concurrent delivery waits for a succeeding attempt and answers duplicate', async () => {
    let resolveFirst!: () => void;
    const handler = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveFirst = resolve;
        }),
    );
    const process = createProcessor(handler);

    const first = process({ id: 'evt_conc_ok' });
    const second = process({ id: 'evt_conc_ok' });

    resolveFirst();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
