import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

// SPEC: handler runs once per event id; 'processed' when it ran; 'duplicate' when already handled.
describe('SPEC: once per event id', () => {
  test('the handler receives the event it was called with', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_9', payload: { amount: 10 } };

    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });

  test('a third delivery of the same event is still a duplicate and does not rerun the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('concurrent deliveries of the same event run the handler only once', async () => {
    let release!: () => void;
    const handler = vi.fn(() => new Promise<void>((resolve) => { release = resolve; }));
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    release();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('a synchronous handler works', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_s' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_s' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

// SPEC: if the handler fails, the caller gets the handler's error so the provider can redeliver.
describe('SPEC: handler failure', () => {
  test('an async handler error is rethrown to the caller unchanged', async () => {
    const error = new Error('db down');
    const process = createProcessor(async () => {
      throw error;
    });

    await expect(process({ id: 'evt_f' })).rejects.toBe(error);
  });

  test('a synchronous handler throw is rethrown to the caller as a rejection', async () => {
    const error = new Error('sync boom');
    const process = createProcessor(() => {
      throw error;
    });

    await expect(process({ id: 'evt_sync' })).rejects.toBe(error);
  });

  test('a redelivery after a failure runs the handler again and can succeed', async () => {
    const error = new Error('transient');
    const handler = vi.fn()
      .mockImplementationOnce(async () => { throw error; })
      .mockImplementationOnce(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_r' })).rejects.toBe(error);
    await expect(process({ id: 'evt_r' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_r' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('a caller never gets a success for an event whose handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });

    await expect(process({ id: 'evt_n' })).rejects.toThrow('nope');
    // Nothing was recorded as handled, so this must not be 'duplicate'.
    await expect(process({ id: 'evt_n' })).rejects.toThrow('nope');
  });

  test('a concurrent duplicate of a failing run gets the error, not a success', async () => {
    const error = new Error('fail during flight');
    let fail!: (e: Error) => void;
    const handler = vi.fn(() => new Promise<void>((_, reject) => { fail = reject; }));
    const process = createProcessor(handler);

    const first = process({ id: 'evt_c' });
    const second = process({ id: 'evt_c' });
    fail(error);

    await expect(first).rejects.toBe(error);
    await expect(second).rejects.toBe(error);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('failure of one event does not block other events', async () => {
    const handler = vi.fn(async (event: { id: string }) => {
      if (event.id === 'bad') throw new Error('bad event');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'bad' })).rejects.toThrow('bad event');
    await expect(process({ id: 'good' })).resolves.toBe('processed');
  });
});
