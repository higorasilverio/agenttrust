import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('SPEC: createProcessor runs the handler once per event id', () => {
  test('REQ-1: first delivery runs the handler and answers processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1' });
  });

  test('REQ-1: a repeated delivery of a handled event answers duplicate without rerunning the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('REQ-1: different event ids are each processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_2' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('REQ-1: a synchronous handler is supported', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_s' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_s' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('REQ-1: concurrent deliveries of the same id run the handler once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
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

describe('SPEC: handler failures are surfaced and allow redelivery', () => {
  test('REQ-2: a failing handler rejects with the handler error', async () => {
    const boom = new Error('charge failed');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_f' })).rejects.toBe(boom);
  });

  test('REQ-2: a synchronously throwing handler rejects with the handler error', async () => {
    const boom = new Error('sync failure');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_sf' })).rejects.toBe(boom);
  });

  test('REQ-2: after a failure, the redelivered event is processed', async () => {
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

  test('REQ-3: a caller never gets processed or duplicate for a failed run', async () => {
    const handler = vi.fn(async () => {
      throw new Error('nope');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_n' })).rejects.toThrow('nope');
    // Still failing: every answer must be an error, never a success.
    await expect(process({ id: 'evt_n' })).rejects.toThrow('nope');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('REQ-3: a concurrent duplicate of a failing run receives the error, not duplicate', async () => {
    let fail!: (e: Error) => void;
    const gate = new Promise<void>((_, reject) => (fail = reject));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_cf' });
    const second = process({ id: 'evt_cf' });
    fail(new Error('late failure'));

    await expect(first).rejects.toThrow('late failure');
    await expect(second).rejects.toThrow('late failure');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
