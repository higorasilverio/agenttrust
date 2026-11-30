import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

// SPEC R1: createProcessor(handler) returns a process(event) function; the handler runs once per event id.
describe('handler runs once per event id', () => {
  test('R1 handler is called exactly once for a repeated event id', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1' });
  });

  test('R1 different event ids each run the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'a' });
    await process({ id: 'b' });

    expect(handler).toHaveBeenCalledTimes(2);
  });
});

// SPEC R2: 'processed' when the handler ran.
test('R2 first delivery resolves to "processed"', async () => {
  const process = createProcessor(async () => {});
  await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
});

// SPEC R3: 'duplicate' when the event was already handled.
test('R3 second delivery of a successful event resolves to "duplicate"', async () => {
  const process = createProcessor(async () => {});
  await process({ id: 'evt_1' });
  await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
});

// SPEC R4: if the handler fails, the caller gets the handler's error.
describe('handler failure', () => {
  test('R4 caller receives the same error the handler threw', async () => {
    const boom = new Error('charge failed');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  test('R4 a synchronous throw from the handler also rejects instead of throwing', async () => {
    const boom = new Error('sync failure');
    const process = createProcessor(() => {
      throw boom;
    });

    let caught: unknown;
    try {
      await process({ id: 'evt_1' });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBe(boom);
  });

  // SPEC R5 (implied by "the provider sends the event again and we must be able to process it"):
  test('R5 a failed event is processed when the provider re-sends it', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('temporary'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('temporary');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('R5 after a successful retry, further sends are duplicates', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('temporary'))
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow();
    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

// SPEC R6: a caller must never get a success answer for an event whose handler did not succeed.
describe('no success answer without a successful handler', () => {
  test('R6 a duplicate arriving while the first copy is running waits and gets the error if it fails', async () => {
    let fail!: (e: Error) => void;
    const boom = new Error('late failure');
    const handler = vi.fn(
      () =>
        new Promise<void>((_, reject) => {
          fail = reject;
        }),
    );
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });

    fail(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('R6 a duplicate arriving while the first copy is running gets "duplicate" once it succeeds', async () => {
    let succeed!: () => void;
    const handler = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          succeed = resolve;
        }),
    );
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });

    succeed();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('R6 concurrent first deliveries run the handler only once', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    const results = await Promise.all([
      process({ id: 'evt_1' }),
      process({ id: 'evt_1' }),
      process({ id: 'evt_1' }),
    ]);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
  });

  test('R6 a handler that resolves to undefined after failing elsewhere never yields a success for the failed id', async () => {
    const handler = vi
      .fn<(e: { id: string }) => Promise<void>>()
      .mockImplementation(async (e) => {
        if (e.id === 'bad') throw new Error('bad event');
      });
    const process = createProcessor(handler);

    await expect(process({ id: 'bad' })).rejects.toThrow('bad event');
    await expect(process({ id: 'good' })).resolves.toBe('processed');
  });
});
