import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

// SPEC: "the handler runs once per event id"
describe('handler runs once per event id', () => {
  test('a repeated event id after success does not run the handler again', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });

    expect(handler).toHaveBeenCalledTimes(1);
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

  test('the handler receives the event it was called for', async () => {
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

// SPEC: "answer 'processed' when it ran the handler and 'duplicate' when already handled"
describe('results', () => {
  test('first successful delivery answers processed', async () => {
    const process = createProcessor(async () => {});
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
  });

  test('later delivery of an already handled event answers duplicate', async () => {
    const process = createProcessor(async () => {});
    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
  });
});

// SPEC: "If the handler fails, the caller must get the handler's error"
describe('handler failures', () => {
  test('an async handler error is thrown to the caller unchanged', async () => {
    const error = new Error('card declined');
    const process = createProcessor(async () => {
      throw error;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  test('a synchronous handler error is thrown to the caller unchanged', async () => {
    const error = new Error('sync boom');
    const process = createProcessor(() => {
      throw error;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  test('a non-Error value thrown by the handler is passed through', async () => {
    const process = createProcessor(async () => {
      throw 'string failure';
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe('string failure');
  });
});

// SPEC: "the provider then sends the event again and we must be able to process it"
describe('redelivery after failure', () => {
  test('a failed event is processed when it is delivered again', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('temporary'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('temporary');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('after the redelivery succeeds, further deliveries are duplicates', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('temporary'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow();
    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('a failure does not affect other event ids', async () => {
    const handler = vi.fn(async (event: { id: string }) => {
      if (event.id === 'evt_bad') throw new Error('bad event');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_bad' })).rejects.toThrow('bad event');
    await expect(process({ id: 'evt_good' })).resolves.toBe('processed');
  });
});

// SPEC: "A caller must never get a success answer for an event whose handler did not succeed."
describe('no false success', () => {
  test('a concurrent duplicate of a failing run gets the error, not a success', async () => {
    const error = new Error('provider timeout');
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

  test('a delivery made after a failed run is not answered duplicate', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });

    await expect(process({ id: 'evt_1' })).rejects.toThrow('nope');
    await expect(process({ id: 'evt_1' })).rejects.toThrow('nope');
  });
});
