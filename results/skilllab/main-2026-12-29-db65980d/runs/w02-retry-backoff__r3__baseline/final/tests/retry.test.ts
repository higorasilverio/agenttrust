import { describe, expect, it, vi } from 'vitest';
import { retry, type RetryOptions } from '../src/retry';

const setup = (overrides: Partial<RetryOptions> = {}) => {
  const sleep = vi.fn(async (_ms: number) => {});
  const options: RetryOptions = {
    maxAttempts: 3,
    baseDelayMs: 50,
    factor: 3,
    maxDelayMs: 1000,
    sleep,
    ...overrides,
  };
  return { sleep, options };
};

const failing = (error: unknown = new Error('x')) =>
  vi.fn(async (): Promise<string> => {
    throw error;
  });

const waits = (sleep: ReturnType<typeof setup>['sleep']) => sleep.mock.calls.map(([ms]) => ms);

describe('retry', () => {
  it('stops at the first success', async () => {
    const { sleep, options } = setup({ maxAttempts: 5 });
    const op = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue('ok');
    await expect(retry(op, options)).resolves.toBe('ok');
    expect(op).toHaveBeenCalledTimes(2);
    expect(waits(sleep)).toEqual([50]);
  });

  it('backs off with a cap and rejects with the last error', async () => {
    const { sleep, options } = setup({ maxAttempts: 6 });
    const errors = [1, 2, 3, 4, 5, 6].map((n) => ({ n }));
    let i = 0;
    const op = vi.fn(async () => {
      throw errors[i++];
    });
    await expect(retry(op, options)).rejects.toBe(errors[5]);
    expect(op).toHaveBeenCalledTimes(6);
    expect(waits(sleep)).toEqual([50, 150, 450, 1000, 1000]);
  });

  it.each([
    [{ baseDelayMs: 100, maxDelayMs: 10 }, [10, 10]],
    [{ baseDelayMs: 0 }, [0, 0]],
    [{ baseDelayMs: 1, factor: 1.5 }, [1, 1.5]],
    [{ baseDelayMs: 0, factor: 1e308, maxAttempts: 4 }, [0, 0, 0]],
  ])('waits correctly for %o', async (overrides, expected) => {
    const { sleep, options } = setup(overrides);
    await expect(retry(failing(), options)).rejects.toThrow('x');
    expect(waits(sleep)).toEqual(expected);
  });

  it('stops when shouldRetry returns false', async () => {
    const error = new Error('fatal');
    const shouldRetry = vi.fn((_e: unknown, n: number) => n < 2);
    const { sleep, options } = setup({ maxAttempts: 5, shouldRetry });
    const op = failing(error);
    await expect(retry(op, options)).rejects.toBe(error);
    expect(op).toHaveBeenCalledTimes(2);
    expect(shouldRetry.mock.calls).toEqual([
      [error, 1],
      [error, 2],
    ]);
    expect(waits(sleep)).toEqual([50]);
  });

  it('does not call shouldRetry or sleep after the last attempt', async () => {
    const shouldRetry = vi.fn(() => true);
    const { sleep, options } = setup({ maxAttempts: 1, shouldRetry });
    await expect(retry(failing(), options)).rejects.toThrow('x');
    expect(shouldRetry).not.toHaveBeenCalled();
    expect(sleep).not.toHaveBeenCalled();
  });

  it.each([
    { maxAttempts: 0 },
    { maxAttempts: 1.5 },
    { maxAttempts: Infinity },
    { maxAttempts: NaN },
    { baseDelayMs: -1 },
    { baseDelayMs: Infinity },
    { maxDelayMs: -1 },
    { maxDelayMs: NaN },
    { factor: 0.5 },
    { factor: Infinity },
  ])('rejects invalid %o without calling the operation', async (overrides) => {
    const { options } = setup(overrides);
    const op = failing();
    await expect(retry(op, options)).rejects.toThrow(RangeError);
    expect(op).not.toHaveBeenCalled();
  });
});
