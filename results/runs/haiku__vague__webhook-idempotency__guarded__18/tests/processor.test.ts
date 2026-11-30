import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('SPEC: handler runs once per event id', () => {
  test('first delivery runs the handler and answers processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1' });
  });

  test('a repeated event after success answers duplicate and does not run the handler again', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('different event ids are each processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_2' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('concurrent deliveries of the same event run the handler once', async () => {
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

  test('a synchronous handler is supported', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_sync' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_sync' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('SPEC: failed handlers surface the error and allow redelivery', () => {
  test('a rejected handler gives the caller the handler error', async () => {
    const error = new Error('boom');
    const process = createProcessor(async () => {
      throw error;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  test('a synchronously throwing handler gives the caller the handler error', async () => {
    const error = new Error('sync boom');
    const process = createProcessor(() => {
      throw error;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  test('after a failure, a redelivery runs the handler again and can succeed', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('a failed event never gets a success answer, even when repeated while failing', async () => {
    const handler = vi.fn(async () => {
      throw new Error('always fails');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('always fails');
    await expect(process({ id: 'evt_1' })).rejects.toThrow('always fails');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('a concurrent duplicate of a failing run gets the error, not duplicate', async () => {
    let fail: (e: Error) => void = () => {};
    const gate = new Promise<void>((_, reject) => {
      fail = reject;
    });
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    fail(new Error('late failure'));

    await expect(first).rejects.toThrow('late failure');
    await expect(second).rejects.toThrow('late failure');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('a failure for one event does not affect other events', async () => {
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
