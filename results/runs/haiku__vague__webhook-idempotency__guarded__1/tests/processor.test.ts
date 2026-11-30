import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

// SPEC requirement tests. Each test name is tagged with the requirement it proves.

describe('SPEC: createProcessor(handler) runs the handler once per event id', () => {
  test('REQ-1a: the handler runs exactly once across repeated deliveries of one id', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });

    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('REQ-1b: the handler receives the event it was asked to process', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_9', payload: { amount: 10 } };

    await process(event);

    expect(handler).toHaveBeenCalledWith(event);
  });

  test('REQ-1c: a concurrent duplicate does not run the handler a second time', async () => {
    let release!: () => void;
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

  test('REQ-1d: a synchronous (non-async) handler is also run once', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_s' });
    await process({ id: 'evt_s' });

    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('SPEC: process(event) answers "processed" or "duplicate"', () => {
  test('REQ-2: a new event that the handler handles resolves to "processed"', async () => {
    const process = createProcessor(async () => {});

    await expect(process({ id: 'evt_new' })).resolves.toBe('processed');
  });

  test('REQ-3: an event already handled resolves to "duplicate"', async () => {
    const process = createProcessor(async () => {});

    await process({ id: 'evt_done' });

    await expect(process({ id: 'evt_done' })).resolves.toBe('duplicate');
  });

  test('REQ-3b: different event ids are tracked independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_a' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_b' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_a' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe('SPEC: handler failure is passed to the caller', () => {
  test('REQ-4a: when the handler rejects, the caller gets that same error', async () => {
    const boom = new Error('payment backend down');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_f' })).rejects.toBe(boom);
  });

  test('REQ-4b: when the handler throws synchronously, the caller gets that same error', async () => {
    const boom = new Error('sync failure');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_sync' })).rejects.toBe(boom);
  });

  test('REQ-4c: a failed event is not recorded as handled, so redelivery is processed', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_r' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_r' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('REQ-4d: after a successful redelivery, further deliveries are duplicates', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_rr' })).rejects.toThrow('transient');
    await process({ id: 'evt_rr' });
    await expect(process({ id: 'evt_rr' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe('SPEC: a caller never gets success for an event whose handler did not succeed', () => {
  test('REQ-5a: a concurrent duplicate of a failing run gets the error, not "duplicate"', async () => {
    const boom = new Error('fail while in flight');
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const process = createProcessor(async () => {
      await gate;
      throw boom;
    });

    const first = process({ id: 'evt_inflight' });
    const second = process({ id: 'evt_inflight' });
    release();

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
  });

  test('REQ-5b: a rejected handler never yields "processed" or "duplicate"', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });

    const outcome = await process({ id: 'evt_never' }).then(
      (value) => ({ ok: true as const, value }),
      () => ({ ok: false as const }),
    );

    expect(outcome.ok).toBe(false);
  });
});
