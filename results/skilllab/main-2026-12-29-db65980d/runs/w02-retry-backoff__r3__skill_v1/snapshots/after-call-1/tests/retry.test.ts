import { describe, expect, it, vi } from 'vitest';
import { retry, type RetryOptions } from '../src/retry';

function setup(overrides: Partial<RetryOptions> = {}) {
  const waits: number[] = [];
  const options: RetryOptions = {
    maxAttempts: 3,
    baseDelayMs: 50,
    factor: 3,
    maxDelayMs: 1000,
    sleep: async (ms) => {
      waits.push(ms);
    },
    ...overrides,
  };
  return { options, waits };
}

const failing = (error: unknown = new Error('fail')) =>
  vi.fn(async (): Promise<string> => {
    throw error;
  });

describe('retry', () => {
  it('returns the first success and stops calling', async () => {
    const { options, waits } = setup();
    const operation = vi.fn(async () => 'ok').mockRejectedValueOnce(new Error('once'));
    await expect(retry(operation, options)).resolves.toBe('ok');
    expect(operation).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([50]);
  });

  it('uses capped exponential waits, with none after the last attempt', async () => {
    const { options, waits } = setup({ maxAttempts: 6 });
    const operation = failing();
    await expect(retry(operation, options)).rejects.toThrow('fail');
    expect(operation).toHaveBeenCalledTimes(6);
    expect(waits).toEqual([50, 150, 450, 1000, 1000]);
  });

  it('does not round the delay', async () => {
    const { options, waits } = setup({ baseDelayMs: 1.5, factor: 1.5 });
    await expect(retry(failing(), options)).rejects.toThrow();
    expect(waits).toEqual([1.5, 2.25]);
  });

  it('applies a cap below the base delay', async () => {
    const { options, waits } = setup({ maxDelayMs: 10 });
    await expect(retry(failing(), options)).rejects.toThrow();
    expect(waits).toEqual([10, 10]);
  });

  it('sleeps once per wait when the delay is 0, even after the power overflows', async () => {
    const { options, waits } = setup({ baseDelayMs: 0, factor: 10, maxAttempts: 400 });
    await expect(retry(failing(), options)).rejects.toThrow();
    expect(waits).toEqual(Array(399).fill(0));
  });

  it('rejects with the last error itself', async () => {
    const last = { code: 'last' };
    const { options } = setup({ maxAttempts: 2 });
    const operation = vi
      .fn<() => Promise<never>>()
      .mockRejectedValueOnce('first')
      .mockRejectedValueOnce(last);
    await expect(retry(operation, options)).rejects.toBe(last);
  });

  it('asks shouldRetry after each failure except the last', async () => {
    const error = new Error('x');
    const shouldRetry = vi.fn((_error: unknown, _attempt: number) => true);
    const { options } = setup({ shouldRetry });
    await expect(retry(failing(error), options)).rejects.toBe(error);
    expect(shouldRetry.mock.calls).toEqual([
      [error, 1],
      [error, 2],
    ]);
  });

  it('stops at once when shouldRetry returns false', async () => {
    const error = new Error('fatal');
    const { options, waits } = setup({ shouldRetry: () => false });
    const operation = failing(error);
    await expect(retry(operation, options)).rejects.toBe(error);
    expect(operation).toHaveBeenCalledTimes(1);
    expect(waits).toEqual([]);
  });

  it.each<Partial<RetryOptions>>([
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
  ])('rejects invalid options %o without calling the operation', async (bad) => {
    const { options } = setup(bad);
    const operation = failing();
    await expect(retry(operation, options)).rejects.toThrow(RangeError);
    expect(operation).not.toHaveBeenCalled();
  });
});
