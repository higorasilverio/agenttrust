import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  // Rule 1: first time an event id is seen, run the handler and resolve 'processed'.
  it('runs the handler once for a new event and resolves processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    const result = await process({ id: 'evt_1', payload: { amount: 10 } });

    expect(result).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1', payload: { amount: 10 } });
  });

  // Rule 2: an id already processed with success is not run again and resolves 'duplicate'.
  it('does not run the handler again for an already processed event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    expect(await process({ id: 'evt_2' })).toBe('processed');
    expect(await process({ id: 'evt_2' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Rule 3: a concurrent call waits for the in-progress attempt.
  it('makes a concurrent call wait and resolve duplicate when the attempt succeeds', async () => {
    let release!: () => void;
    const handler = vi.fn(
      () => new Promise<void>((resolve) => { release = resolve; }),
    );
    const process = createProcessor(handler);

    const first = process({ id: 'evt_3' });
    const second = process({ id: 'evt_3' });
    release();

    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('makes a concurrent call reject with the same error when the in-progress attempt fails', async () => {
    const error = new Error('boom');
    let fail!: (e: Error) => void;
    const handler = vi.fn(
      () => new Promise<void>((_resolve, reject) => { fail = reject; }),
    );
    const process = createProcessor(handler);

    const first = process({ id: 'evt_4' });
    const second = process({ id: 'evt_4' });
    fail(error);

    await expect(first).rejects.toBe(error);
    await expect(second).rejects.toBe(error);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Rule 4: a failed event is not marked processed; the handler runs again on a later call.
  it('rejects with the handler error and runs the handler again on a later call', async () => {
    const error = new Error('temporary');
    const handler = vi.fn()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_5' })).rejects.toBe(error);
    expect(await process({ id: 'evt_5' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // Rule 5: a synchronous throw is a failure, and process() returns a rejected promise, never throws.
  it('turns a synchronous throw into a rejected promise', async () => {
    const error = new Error('sync boom');
    const handler = vi.fn(() => { throw error; });
    const process = createProcessor(handler);

    let returned: Promise<unknown> | undefined;
    expect(() => { returned = process({ id: 'evt_6' }); }).not.toThrow();
    await expect(returned).rejects.toBe(error);
  });

  // Rule 6: a slow event must not block a different event.
  it('does not let a slow event block a different event', async () => {
    let releaseSlow!: () => void;
    const handler = vi.fn((event: { id: string }) => {
      if (event.id === 'slow') {
        return new Promise<void>((resolve) => { releaseSlow = resolve; });
      }
      return Promise.resolve();
    });
    const process = createProcessor(handler);

    const slow = process({ id: 'slow' });
    const fast = await process({ id: 'fast' });

    expect(fast).toBe('processed');
    releaseSlow();
    expect(await slow).toBe('processed');
  });

  // Rule 7: each processor has its own state.
  it('keeps state separate between processors', async () => {
    const handler = vi.fn(async () => {});
    const processA = createProcessor(handler);
    const processB = createProcessor(handler);

    expect(await processA({ id: 'evt_7' })).toBe('processed');
    expect(await processB({ id: 'evt_7' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
