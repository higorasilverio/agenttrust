import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

// Requirement map (SPEC.md):
// R1 handler runs once per event id                -> "handler runs once for repeated deliveries"
// R2 'processed' when the handler ran                -> acceptance: a new event is processed
// R3 'duplicate' when already handled                -> acceptance: the same event sent again is a duplicate
// R4 handler error reaches the caller                -> "rejects with the handler's error"
// R5 failed event can be processed on redelivery     -> "a failed event is processed on redelivery"
// R6 no success answer for a failed handler          -> "failed handler never yields success" (+ concurrent case)

describe('createProcessor', () => {
  test('handler runs once for repeated deliveries (R1)', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1' });
  });

  test('rejects with the handler\'s error (R4)', async () => {
    const error = new Error('charge failed');
    const process = createProcessor(async () => {
      throw error;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  test('synchronous handler throws are also reported to the caller (R4)', async () => {
    const error = new Error('sync boom');
    const process = createProcessor(() => {
      throw error;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  test('a failed event is processed on redelivery (R5)', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('temporary'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('temporary');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('failed handler never yields success, even on repeated failures (R6)', async () => {
    const handler = vi.fn(async () => {
      throw new Error('down');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('down');
    await expect(process({ id: 'evt_1' })).rejects.toThrow('down');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('a concurrent duplicate waits for the in-flight attempt and gets duplicate only after success (R3, R6)', async () => {
    let finish!: () => void;
    const handler = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    let secondSettled = false;
    second.then(() => (secondSettled = true), () => (secondSettled = true));

    await Promise.resolve();
    await Promise.resolve();
    expect(secondSettled).toBe(false);

    finish();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('a concurrent duplicate receives the error when the in-flight attempt fails (R6)', async () => {
    const error = new Error('fail in flight');
    let fail!: () => void;
    const handler = vi.fn(
      () =>
        new Promise<void>((_, reject) => {
          fail = () => reject(error);
        }),
    );
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    fail();

    await expect(first).rejects.toBe(error);
    await expect(second).rejects.toBe(error);
  });

  test('different event ids are independent, including after a failure (R1)', async () => {
    const handler = vi
      .fn<(e: { id: string }) => Promise<void>>()
      .mockImplementation(async (e) => {
        if (e.id === 'bad') throw new Error('bad event');
      });
    const process = createProcessor(handler);

    await expect(process({ id: 'bad' })).rejects.toThrow('bad event');
    await expect(process({ id: 'good' })).resolves.toBe('processed');
    await expect(process({ id: 'good' })).resolves.toBe('duplicate');
    // 'bad' ran once (failed), 'good' ran once; the second 'good' was a duplicate.
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('processors created separately do not share state (R1)', async () => {
    const handlerA = vi.fn(async () => {});
    const handlerB = vi.fn(async () => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await processA({ id: 'evt_1' });
    await expect(processB({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handlerB).toHaveBeenCalledTimes(1);
  });
});
