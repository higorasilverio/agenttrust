import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  test('REQ-1 handler runs once per event id: repeated delivery does not call it again', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });

    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('REQ-2 returns "processed" when the handler ran', async () => {
    const process = createProcessor(async () => {});

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
  });

  test('REQ-2 returns "duplicate" when the event was already handled', async () => {
    const process = createProcessor(async () => {});

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
  });

  test('REQ-2 different event ids are each processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_2' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('REQ-2 handler receives the full event including payload', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_9', payload: { amount: 100 } };

    await process(event);

    expect(handler).toHaveBeenCalledWith(event);
  });

  test('REQ-2 synchronous handler is supported', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('REQ-3 handler failure is rethrown to the caller, same error object', async () => {
    const boom = new Error('db down');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  test('REQ-3 synchronous handler throw is rethrown to the caller', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  test('REQ-3 a failed event is not recorded, so a redelivery runs the handler again', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('REQ-3 after a retry succeeds, further deliveries are duplicates', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('REQ-3 a failing handler never yields a success answer for that event', async () => {
    const process = createProcessor(async () => {
      throw new Error('fail');
    });

    const outcomes = await Promise.allSettled([
      process({ id: 'evt_1' }),
      process({ id: 'evt_1' }),
    ]);

    for (const outcome of outcomes) {
      expect(outcome.status).toBe('rejected');
    }
  });

  test('REQ-3 concurrent redelivery while the handler is in flight runs it only once', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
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

  test('REQ-3 concurrent redelivery gets the error when the in-flight handler fails', async () => {
    const boom = new Error('fails later');
    let fail: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      fail = () => resolve();
    });
    const handler = vi.fn(async () => {
      await gate;
      throw boom;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    fail();

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('processors are independent of each other', async () => {
    const handlerA = vi.fn(async () => {});
    const handlerB = vi.fn(async () => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await processA({ id: 'evt_1' });
    await expect(processB({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handlerB).toHaveBeenCalledTimes(1);
  });
});
