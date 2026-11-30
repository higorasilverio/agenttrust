import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('SPEC: handler runs once per event id', () => {
  test('REQ-1 a new event runs the handler and answers "processed"', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_a' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('REQ-2 a repeated event answers "duplicate" and does not re-run the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_a' });
    await expect(process({ id: 'evt_a' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_a' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('REQ-3 different event ids are each processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_a' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_b' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('REQ-4 the handler receives the event it was called with', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_a', payload: { amount: 10 } };

    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });

  test('REQ-5 a synchronous handler is supported', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_a' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_a' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('REQ-6 concurrent copies of the same event run the handler only once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_a' });
    const second = process({ id: 'evt_a' });
    release();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('SPEC: handler failure is reported and the event can be redelivered', () => {
  test('REQ-7 a handler error is thrown to the caller, not swallowed', async () => {
    const boom = new Error('provider charge failed');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_a' })).rejects.toBe(boom);
  });

  test('REQ-7b a synchronous handler error is also thrown to the caller', async () => {
    const boom = new Error('sync failure');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_a' })).rejects.toBe(boom);
  });

  test('REQ-8 a failed event is not answered "processed" or "duplicate"', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });

    const outcome = await process({ id: 'evt_a' }).then(
      (r) => r,
      () => 'error',
    );
    expect(outcome).toBe('error');
  });

  test('REQ-9 after a failure, a redelivery runs the handler again and can succeed', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_a' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_a' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_a' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('REQ-10 a failure of one event does not block other events', async () => {
    const handler = vi
      .fn<(e: { id: string }) => Promise<void>>()
      .mockImplementation(async (e) => {
        if (e.id === 'bad') throw new Error('bad event');
      });
    const process = createProcessor(handler);

    await expect(process({ id: 'bad' })).rejects.toThrow('bad event');
    await expect(process({ id: 'good' })).resolves.toBe('processed');
  });

  test('REQ-11 concurrent copies of a failing event both get the error, never a success', async () => {
    let fail!: (e: Error) => void;
    const gate = new Promise<void>((_, reject) => (fail = reject));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_a' });
    const second = process({ id: 'evt_a' });
    fail(new Error('declined'));

    await expect(first).rejects.toThrow('declined');
    await expect(second).rejects.toThrow('declined');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('REQ-12 each processor keeps its own state', async () => {
    const handlerA = vi.fn(async () => {});
    const handlerB = vi.fn(async () => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await processA({ id: 'evt_a' });
    await expect(processB({ id: 'evt_a' })).resolves.toBe('processed');
    expect(handlerB).toHaveBeenCalledTimes(1);
  });
});
