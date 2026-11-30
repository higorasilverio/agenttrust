import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

// Requirement: "the handler runs once per event id"
describe('handler runs once per event id', () => {
  test('repeated sequential deliveries run the handler once', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });

    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('the handler receives the event it was called for', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_9', payload: { amount: 10 } };

    await process(event);

    expect(handler).toHaveBeenCalledWith(event);
  });

  test('concurrent deliveries of the same event run the handler once', async () => {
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

  test('a synchronous handler works and is run once', async () => {
    const handler = vi.fn((): void => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_s' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_s' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

// Requirement: "process(event) answers 'processed' when it ran the handler
// and 'duplicate' when the event was already handled"
describe('process answers', () => {
  test("'processed' for a successful first run", async () => {
    const process = createProcessor(async () => {});
    await expect(process({ id: 'evt_p' })).resolves.toBe('processed');
  });

  test("'duplicate' for an event that was already handled", async () => {
    const process = createProcessor(async () => {});
    await process({ id: 'evt_d' });
    await expect(process({ id: 'evt_d' })).resolves.toBe('duplicate');
  });
});

// Requirement: "If the handler fails, the caller must get the handler's error"
describe('handler failure', () => {
  test('the caller gets the handler error (async handler)', async () => {
    const boom = new Error('card service down');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_f' })).rejects.toBe(boom);
  });

  test('the caller gets the handler error (sync handler throwing)', async () => {
    const boom = new Error('sync failure');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_sf' })).rejects.toBe(boom);
  });

  test('a failed event is processed again on redelivery', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_r' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_r' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('a success is never reported for an event whose handler failed', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('fail once'))
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);

    const results = await Promise.allSettled([
      process({ id: 'evt_n' }),
      process({ id: 'evt_n' }),
    ]);

    // The concurrent caller shares the failing run, so it must see the error,
    // not 'duplicate'.
    expect(results[0].status).toBe('rejected');
    expect(results[1].status).toBe('rejected');
    for (const result of results) {
      if (result.status === 'fulfilled') {
        expect(result.value).not.toBe('duplicate');
      }
    }
  });

  test('a failure for one event does not affect other events', async () => {
    const handler = vi.fn(async (event: { id: string }) => {
      if (event.id === 'evt_bad') throw new Error('bad');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_bad' })).rejects.toThrow('bad');
    await expect(process({ id: 'evt_good' })).resolves.toBe('processed');
  });
});

// Requirement: "different events are both processed"
describe('distinct events', () => {
  test('each distinct id runs the handler once', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'a' })).resolves.toBe('processed');
    await expect(process({ id: 'b' })).resolves.toBe('processed');
    await expect(process({ id: 'c' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(3);
  });
});
