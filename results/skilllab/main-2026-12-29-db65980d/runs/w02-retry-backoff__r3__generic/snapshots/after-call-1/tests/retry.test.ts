import { describe, expect, it, vi } from 'vitest';
import { retry, type RetryOptions } from '../src/retry';

function setup(overrides: Partial<RetryOptions> = {}) {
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
}

const failing = (error: unknown = new Error('down')) =>
  vi.fn(async (): Promise<string> => {
    throw error;
  });

const waits = (sleep: ReturnType<typeof setup>['sleep']) => sleep.mock.calls.map(([ms]) => ms);

describe('retry', () => {
  it('returns the first success and stops calling', async () => {
    const op = vi.fn().mockRejectedValueOnce(new Error('a')).mockResolvedValue('ok');
    const { sleep, options } = setup();
    await expect(retry(op, options)).resolves.toBe('ok');
    expect(op).toHaveBeenCalledTimes(2);
    expect(waits(sleep)).toEqual([50]);
  });

  it('uses capped exponential waits and none after the last attempt', async () => {
    const op = failing();
    const { sleep, options } = setup({ maxAttempts: 6 });
    await expect(retry(op, options)).rejects.toThrow('down');
    expect(op).toHaveBeenCalledTimes(6);
    expect(waits(sleep)).toEqual([50, 150, 450, 1000, 1000]);
  });

  it('rejects with the last error, unwrapped', async () => {
    const last = { code: 2 };
    const op = vi.fn().mockRejectedValueOnce({ code: 1 }).mockRejectedValue(last);
    await expect(retry(op, setup({ maxAttempts: 2 }).options)).rejects.toBe(last);
  });

  it('does not round, and applies a cap below the base', async () => {
    const a = setup({ baseDelayMs: 1.5, factor: 1.5 });
    await expect(retry(failing(), a.options)).rejects.toThrow();
    expect(waits(a.sleep)).toEqual([1.5, 2.25]);

    const b = setup({ maxDelayMs: 10 });
    await expect(retry(failing(), b.options)).rejects.toThrow();
    expect(waits(b.sleep)).toEqual([10, 10]);
  });

  it('sleeps with 0, even when the power overflows', async () => {
    const { sleep, options } = setup({ maxAttempts: 4, baseDelayMs: 0, factor: 1e308 });
    await expect(retry(failing(), options)).rejects.toThrow();
    expect(waits(sleep)).toEqual([0, 0, 0]);
  });

  it('waits for sleep to resolve before calling again', async () => {
    let release = () => {};
    const sleep = () =>
      new Promise<void>((resolve) => {
        release = resolve;
      });
    const op = vi.fn().mockRejectedValueOnce(new Error('a')).mockResolvedValue('ok');
    const result = retry(op, setup({ sleep }).options);
    // Let pending promise callbacks run.
    for (let i = 0; i < 10; i++) await Promise.resolve();
    expect(op).toHaveBeenCalledTimes(1);
    release();
    await expect(result).resolves.toBe('ok');
  });

  it('stops at once when shouldRetry returns false', async () => {
    const error = new Error('fatal');
    const op = failing(error);
    const shouldRetry = vi.fn(() => false);
    const { sleep, options } = setup({ shouldRetry });
    await expect(retry(op, options)).rejects.toBe(error);
    expect(shouldRetry).toHaveBeenCalledWith(error, 1);
    expect(op).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('does not ask shouldRetry after the last attempt', async () => {
    const shouldRetry = vi.fn((_error: unknown, _attempt: number) => true);
    await expect(retry(failing(), setup({ shouldRetry }).options)).rejects.toThrow();
    expect(shouldRetry.mock.calls.map(([, attempt]) => attempt)).toEqual([1, 2]);
  });

  it.each<Partial<RetryOptions>>([
    { maxAttempts: 0 },
    { maxAttempts: 1.5 },
    { maxAttempts: NaN },
    { maxAttempts: Infinity },
    { baseDelayMs: -1 },
    { baseDelayMs: NaN },
    { baseDelayMs: Infinity },
    { maxDelayMs: -1 },
    { maxDelayMs: NaN },
    { maxDelayMs: Infinity },
    { factor: 0.5 },
    { factor: NaN },
    { factor: Infinity },
  ])('rejects invalid options %o without calling the operation', async (bad) => {
    const op = failing();
    await expect(retry(op, setup(bad).options)).rejects.toThrow(RangeError);
    expect(op).not.toHaveBeenCalled();
  });
});
