import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('SPEC: handler runs once per event id', () => {
  test('a repeated event id does not run the handler again', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });

    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('concurrent deliveries of the same id run the handler once', async () => {
    let release!: () => void;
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

  test('the handler receives the event it was called with', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_9', payload: { amount: 10 } };

    await process(event);

    expect(handler).toHaveBeenCalledWith(event);
  });

  test('a synchronous handler is supported', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('SPEC: process() answers processed / duplicate', () => {
  test('answers "processed" when the handler ran', async () => {
    const process = createProcessor(async () => {});
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
  });

  test('answers "duplicate" when the event was already handled', async () => {
    const process = createProcessor(async () => {});
    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
  });
});

describe('SPEC: handler failure is surfaced and the event can be retried', () => {
  test('the caller receives the handler error itself', async () => {
    const boom = new Error('card declined');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  test('a synchronous throw from the handler is also surfaced', async () => {
    const boom = new Error('sync failure');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  test('after a failure, the provider redelivery is processed', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('temporary'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('temporary');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('a failed event is never reported as processed', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });

    const outcome = await process({ id: 'evt_1' }).then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error }),
    );

    expect(outcome.ok).toBe(false);
  });

  test('a concurrent duplicate of a failing event gets the error, not success', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const boom = new Error('fails later');
    const process = createProcessor(async () => {
      await gate;
      throw boom;
    });

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    release();

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
  });

  test('failures do not block other events', async () => {
    const process = createProcessor(async (event) => {
      if (event.id === 'evt_bad') throw new Error('bad');
    });

    await expect(process({ id: 'evt_bad' })).rejects.toThrow('bad');
    await expect(process({ id: 'evt_good' })).resolves.toBe('processed');
  });
});
