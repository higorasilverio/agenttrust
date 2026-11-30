import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('SPEC: handler runs once per event id', () => {
  test('SPEC 1: a new event is processed and the handler runs once', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('SPEC 1: a redelivered event after success answers duplicate without rerunning the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('SPEC 1: different event ids are each processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_2' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('SPEC 1: the handler receives the event it was called with', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_9', payload: { amount: 10 } };

    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });

  test('SPEC 1: a synchronous (non-promise) handler is supported', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_s' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_s' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('SPEC 1: concurrent deliveries of the same event run the handler once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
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

describe('SPEC: handler failures reach the caller and are retryable', () => {
  test('SPEC 2: a rejected handler error is rethrown to the caller, not reported as success', async () => {
    const boom = new Error('db down');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_f' })).rejects.toBe(boom);
  });

  test('SPEC 2: a synchronously thrown handler error is rethrown to the caller', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_sync' })).rejects.toBe(boom);
  });

  test('SPEC 2: after a failure, the redelivered event is processed (not marked duplicate)', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_r' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_r' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_r' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('SPEC 2: a caller joining an in-flight run that fails gets the error, never success', async () => {
    const boom = new Error('fail mid-flight');
    let reject!: (e: Error) => void;
    const gate = new Promise<void>((_, rej) => (reject = rej));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_mf' });
    const second = process({ id: 'evt_mf' });
    reject(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('SPEC 2: a failed event is not recorded as handled, so a later retry runs the handler', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('x'))
      .mockRejectedValueOnce(new Error('y'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_n' })).rejects.toThrow('x');
    await expect(process({ id: 'evt_n' })).rejects.toThrow('y');
    await expect(process({ id: 'evt_n' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(3);
  });

  test('SPEC 2: a failure for one event does not affect other events', async () => {
    const handler = vi.fn(async (event: { id: string }) => {
      if (event.id === 'bad') throw new Error('bad event');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'bad' })).rejects.toThrow('bad event');
    await expect(process({ id: 'good' })).resolves.toBe('processed');
  });
});
