import { describe, expect, it, vi } from 'vitest';
import { retry, type RetryOptions } from '../src/retry';

const setup = (overrides: Partial<RetryOptions> = {}) => {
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
};

const failing = () =>
  vi.fn(async (): Promise<string> => {
    throw new Error('fail');
  });

describe('retry', () => {
  it('resolves with the first success and stops calling', async () => {
    const op = vi.fn().mockRejectedValueOnce(new Error('a')).mockResolvedValue('ok');
    const { options, waits } = setup();
    await expect(retry(op, options)).resolves.toBe('ok');
    expect(op).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([50]);
  });

  it('grows the delay, caps it, and does not wait after the last attempt', async () => {
    const op = failing();
    const { options, waits } = setup({ maxAttempts: 6 });
    await expect(retry(op, options)).rejects.toThrow('fail');
    expect(op).toHaveBeenCalledTimes(6);
    expect(waits).toEqual([50, 150, 450, 1000, 1000]);
  });

  it('does not round the delay', async () => {
    const { options, waits } = setup({ baseDelayMs: 1.5, factor: 1.5 });
    await expect(retry(failing(), options)).rejects.toThrow('fail');
    expect(waits).toEqual([1.5, 2.25]);
  });

  it('applies a cap below the base delay', async () => {
    const { options, waits } = setup({ maxDelayMs: 10 });
    await expect(retry(failing(), options)).rejects.toThrow('fail');
    expect(waits).toEqual([10, 10]);
  });

  it('sleeps once per wait with 0, even when the power overflows', async () => {
    const { options, waits } = setup({ baseDelayMs: 0, factor: Number.MAX_VALUE, maxAttempts: 4 });
    await expect(retry(failing(), options)).rejects.toThrow('fail');
    expect(waits).toEqual([0, 0, 0]);
  });

  it('rejects with the last error, unwrapped', async () => {
    const last = { code: 'last' };
    const op = vi.fn().mockRejectedValueOnce('first').mockRejectedValueOnce('second').mockRejectedValue(last);
    await expect(retry(op, setup().options)).rejects.toBe(last);
  });

  it('passes error and attempt to shouldRetry, except after the last attempt', async () => {
    const error = new Error('same');
    const shouldRetry = vi.fn(() => true);
    await expect(retry(() => Promise.reject(error), setup({ shouldRetry }).options)).rejects.toBe(error);
    expect(shouldRetry.mock.calls).toEqual([
      [error, 1],
      [error, 2],
    ]);
  });

  it('stops at once when shouldRetry returns false', async () => {
    const op = failing();
    const { options, waits } = setup({ shouldRetry: () => false });
    await expect(retry(op, options)).rejects.toThrow('fail');
    expect(op).toHaveBeenCalledTimes(1);
    expect(waits).toEqual([]);
  });

  it.each<Partial<RetryOptions>>([
    { maxAttempts: 0 },
    { maxAttempts: 1.5 },
    { maxAttempts: Infinity },
    { baseDelayMs: -1 },
    { baseDelayMs: NaN },
    { maxDelayMs: -1 },
    { maxDelayMs: Infinity },
    { factor: 0.5 },
    { factor: Infinity },
  ])('rejects invalid options %o without calling the operation', async (bad) => {
    const op = failing();
    await expect(retry(op, setup(bad).options)).rejects.toThrow(RangeError);
    expect(op).not.toHaveBeenCalled();
  });
});
