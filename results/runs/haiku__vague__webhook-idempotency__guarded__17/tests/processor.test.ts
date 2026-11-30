import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('SPEC: handler runs once per event id', () => {
  test('REQ-1 first delivery runs the handler and answers "processed"', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_a' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('REQ-1 handler receives the event it was called with', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_p', payload: { amount: 10 } };

    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });

  test('REQ-1 repeated delivery of a handled event does not run the handler again', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_a' });
    await process({ id: 'evt_a' });
    await process({ id: 'evt_a' });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('REQ-2 repeated delivery answers "duplicate"', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_a' });
    await expect(process({ id: 'evt_a' })).resolves.toBe('duplicate');
  });

  test('REQ-1 different event ids are each processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_2' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('REQ-1 concurrent deliveries of the same id run the handler once', async () => {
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

describe('SPEC: handler failures reach the caller and allow redelivery', () => {
  test('REQ-3 a rejected handler error is rethrown to the caller', async () => {
    const boom = new Error('db down');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_f' })).rejects.toBe(boom);
  });

  test('REQ-3 a synchronously throwing handler error is rethrown to the caller', async () => {
    const boom = new Error('sync fail');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_s' })).rejects.toBe(boom);
  });

  test('REQ-3 a failed event is not marked handled, so redelivery runs it again', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_r' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_r' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('REQ-4 a failed handler never yields a success answer, even on later redelivery that also fails', async () => {
    const handler = vi.fn(async () => {
      throw new Error('still failing');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_n' })).rejects.toThrow('still failing');
    await expect(process({ id: 'evt_n' })).rejects.toThrow('still failing');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('REQ-4 a concurrent duplicate of a failing run gets the error, not "duplicate"', async () => {
    let fail!: (e: Error) => void;
    const gate = new Promise<void>((_, reject) => (fail = reject));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_cf' });
    const second = process({ id: 'evt_cf' });
    fail(new Error('boom'));

    await expect(first).rejects.toThrow('boom');
    await expect(second).rejects.toThrow('boom');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('REQ-4 an event that failed and then succeeded answers "duplicate" afterwards, not "processed"', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('first try'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_x' })).rejects.toThrow('first try');
    await expect(process({ id: 'evt_x' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_x' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
