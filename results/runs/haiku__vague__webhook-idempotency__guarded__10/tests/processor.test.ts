import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

// SPEC: "the handler runs once per event id"
describe('handler runs once per event id', () => {
  test('a repeated event id never runs the handler a second time', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });

    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('the handler receives the event it is processing', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_1', payload: { amount: 10 } };

    await process(event);

    expect(handler).toHaveBeenCalledWith(event);
  });

  test('concurrent deliveries of the same id run the handler once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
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
});

// SPEC: "process(event) answers 'processed' when it ran the handler and 'duplicate' when already handled"
describe('process result', () => {
  test('resolves "processed" for a new event', async () => {
    const process = createProcessor(async () => {});
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
  });

  test('resolves "duplicate" for an event that was already handled', async () => {
    const process = createProcessor(async () => {});
    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
  });

  test('different ids are tracked independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_2' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('a synchronous handler is supported', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

// SPEC: "If the handler fails, the caller must get the handler's error"
describe('handler failure', () => {
  test('the caller receives the handler error', async () => {
    const error = new Error('boom');
    const process = createProcessor(async () => {
      throw error;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  test('a synchronous throw from the handler is delivered as the error', async () => {
    const error = new Error('sync boom');
    const process = createProcessor(() => {
      throw error;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  test('a failed event is processed again when the provider redelivers it', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('temporary'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('temporary');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('a failed event is not reported as duplicate on redelivery while it still fails', async () => {
    const handler = vi.fn(async () => {
      throw new Error('still failing');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('still failing');
    await expect(process({ id: 'evt_1' })).rejects.toThrow('still failing');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // SPEC: "A caller must never get a success answer for an event whose handler did not succeed"
  test('a duplicate arriving while the handler is running gets the error, not a success', async () => {
    const error = new Error('late failure');
    let fail!: () => void;
    const gate = new Promise<void>((_, reject) => (fail = () => reject(error)));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    fail();

    await expect(first).rejects.toBe(error);
    await expect(second).rejects.toBe(error);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('a failed run does not make later redeliveries look like duplicates', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('fail'))
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('fail');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

// SPEC: "createProcessor(handler)" keeps its exported shape
describe('exported API', () => {
  test('createProcessor returns a function that takes an event', () => {
    const process = createProcessor(() => {});
    expect(typeof process).toBe('function');
  });
});
