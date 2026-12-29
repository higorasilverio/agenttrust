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

const failing = () =>
  vi.fn(async (): Promise<string> => {
    throw new Error('down');
  });

describe('retry', () => {
  it('stops at the first success', async () => {
    const op = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error('x')).mockResolvedValue('ok');
    const { options, waits } = setup();
    await expect(retry(op, options)).resolves.toBe('ok');
    expect(op).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([50]);
  });

  it('waits with capped backoff and not after the last attempt', async () => {
    const op = failing();
    const { options, waits } = setup({ maxAttempts: 6 });
    await expect(retry(op, options)).rejects.toThrow('down');
    expect(op).toHaveBeenCalledTimes(6);
    expect(waits).toEqual([50, 150, 450, 1000, 1000]);
  });

  it('does not round the delay', async () => {
    const { options, waits } = setup({ baseDelayMs: 1, factor: 1.5 });
    await expect(retry(failing(), options)).rejects.toThrow('down');
    expect(waits).toEqual([1, 1.5]);
  });

  it('applies a cap smaller than the base delay', async () => {
    const { options, waits } = setup({ maxDelayMs: 10 });
    await expect(retry(failing(), options)).rejects.toThrow('down');
    expect(waits).toEqual([10, 10]);
  });

  it('rejects with the last error itself', async () => {
    const last = { code: 'last' };
    const op = vi.fn<() => Promise<never>>().mockRejectedValueOnce('first').mockRejectedValue(last);
    await expect(retry(op, setup({ maxAttempts: 2 }).options)).rejects.toBe(last);
  });

  it('asks shouldRetry after each failure except the last', async () => {
    const shouldRetry = vi.fn(() => true);
    const error = new Error('e');
    await expect(retry(() => Promise.reject(error), setup({ shouldRetry }).options)).rejects.toBe(error);
    expect(shouldRetry.mock.calls).toEqual([[error, 1], [error, 2]]);
  });

  it('stops at once when shouldRetry returns false', async () => {
    const op = failing();
    const { options, waits } = setup({ shouldRetry: () => false });
    await expect(retry(op, options)).rejects.toThrow('down');
    expect(op).toHaveBeenCalledTimes(1);
    expect(waits).toEqual([]);
  });

  it('sleeps for zero delays, even when the power overflows', async () => {
    const { options, waits } = setup({ maxAttempts: 4, baseDelayMs: 0, factor: 1e308 });
    await expect(retry(failing(), options)).rejects.toThrow('down');
    expect(waits).toEqual([0, 0, 0]);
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
    const op = failing();
    await expect(retry(op, setup(bad).options)).rejects.toThrow(RangeError);
    expect(op).not.toHaveBeenCalled();
  });
});
