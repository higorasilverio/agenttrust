import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('SPEC: handler runs once per event id', () => {
  test('passes the event object to the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_9', payload: { amount: 10 } };

    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });

  test('processed for a first success, duplicate for the same id afterwards', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('handler may be synchronous', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_sync' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_sync' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('concurrent calls with the same id run the handler once', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_c' });
    const second = process({ id: 'evt_c' });
    release();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('SPEC: handler failure is reported and the event can be redelivered', () => {
  test('the caller gets the handler error, not a success', async () => {
    const error = new Error('card declined');
    const process = createProcessor(async () => {
      throw error;
    });

    await expect(process({ id: 'evt_f' })).rejects.toBe(error);
  });

  test('a synchronous handler throw is also reported to the caller', async () => {
    const error = new Error('sync boom');
    const process = createProcessor(() => {
      throw error;
    });

    await expect(process({ id: 'evt_sf' })).rejects.toBe(error);
  });

  test('a redelivery after a failure runs the handler again and can succeed', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('temporary'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_r' })).rejects.toThrow('temporary');
    await expect(process({ id: 'evt_r' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_r' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('a failed event is never answered as duplicate or processed while the handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('always fails');
    });

    for (let i = 0; i < 3; i++) {
      await expect(process({ id: 'evt_always' })).rejects.toThrow('always fails');
    }
  });

  test('concurrent callers of a failing run all receive the error', async () => {
    let fail: (e: Error) => void = () => {};
    const gate = new Promise<void>((_, reject) => {
      fail = reject;
    });
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_cf' });
    const second = process({ id: 'evt_cf' });
    fail(new Error('downstream down'));

    await expect(first).rejects.toThrow('downstream down');
    await expect(second).rejects.toThrow('downstream down');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('SPEC: separate processors and ids are independent', () => {
  test('different event ids are each processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'a' })).resolves.toBe('processed');
    await expect(process({ id: 'b' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('each processor keeps its own record of seen events', async () => {
    const handler = vi.fn(async () => {});
    const processA = createProcessor(handler);
    const processB = createProcessor(handler);

    await expect(processA({ id: 'same' })).resolves.toBe('processed');
    await expect(processB({ id: 'same' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
