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
  return { waits, options };
};

const failing = (error: unknown = new Error('fail')) =>
  vi.fn(async (): Promise<string> => {
    throw error;
  });

describe('retry', () => {
  it('resolves with the first success and stops calling', async () => {
    const { waits, options } = setup();
    const op = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error('x')).mockResolvedValue('ok');
    await expect(retry(op, options)).resolves.toBe('ok');
    expect(op).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([50]);
  });

  it('uses capped exponential waits, none after the last attempt', async () => {
    const { waits, options } = setup({ maxAttempts: 6 });
    const op = failing();
    await expect(retry(op, options)).rejects.toThrow('fail');
    expect(op).toHaveBeenCalledTimes(6);
    expect(waits).toEqual([50, 150, 450, 1000, 1000]);
  });

  it('does not round the delay', async () => {
    const { waits, options } = setup({ baseDelayMs: 1.5, factor: 1.5 });
    await expect(retry(failing(), options)).rejects.toThrow();
    expect(waits).toEqual([1.5, 2.25]);
  });

  it('caps when maxDelayMs is below baseDelayMs', async () => {
    const { waits, options } = setup({ maxDelayMs: 10 });
    await expect(retry(failing(), options)).rejects.toThrow();
    expect(waits).toEqual([10, 10]);
  });

  it('rejects with the last error, unwrapped', async () => {
    const last = { code: 2 };
    const op = vi.fn<() => Promise<string>>().mockRejectedValueOnce({ code: 1 }).mockRejectedValue(last);
    await expect(retry(op, setup({ maxAttempts: 2 }).options)).rejects.toBe(last);
  });

  it('calls shouldRetry after each failure except the last', async () => {
    const shouldRetry = vi.fn((_error: unknown, _attempt: number) => true);
    const error = new Error('e');
    await expect(retry(failing(error), setup({ shouldRetry }).options)).rejects.toBe(error);
    expect(shouldRetry.mock.calls).toEqual([[error, 1], [error, 2]]);
  });

  it('stops at once when shouldRetry returns false', async () => {
    const { waits, options } = setup({ shouldRetry: () => false });
    const error = new Error('fatal');
    const op = failing(error);
    await expect(retry(op, options)).rejects.toBe(error);
    expect(op).toHaveBeenCalledTimes(1);
    expect(waits).toEqual([]);
  });

  it('sleeps even when the delay is 0, also after the factor overflows', async () => {
    const { waits, options } = setup({ maxAttempts: 4, baseDelayMs: 0, factor: 1e308 });
    await expect(retry(failing(), options)).rejects.toThrow();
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
  ])('rejects %o with RangeError without calling', async (bad) => {
    const op = failing();
    await expect(retry(op, setup(bad).options)).rejects.toThrow(RangeError);
    expect(op).not.toHaveBeenCalled();
  });
});
