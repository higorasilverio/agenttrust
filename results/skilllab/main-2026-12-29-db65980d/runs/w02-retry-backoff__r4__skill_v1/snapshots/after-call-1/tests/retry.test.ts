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
  vi.fn(async (): Promise<never> => {
    throw error;
  });

describe('retry', () => {
  it('stops at the first success', async () => {
    const op = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValue('ok');
    const { options, waits } = setup();
    await expect(retry(op, options)).resolves.toBe('ok');
    expect(op).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([50]);
  });

  it('caps exponential waits and does not wait after the last attempt', async () => {
    const op = failing();
    const { options, waits } = setup({ maxAttempts: 6 });
    await expect(retry(op, options)).rejects.toThrow('fail');
    expect(op).toHaveBeenCalledTimes(6);
    expect(waits).toEqual([50, 150, 450, 1000, 1000]);
  });

  it('does not round, and applies a cap below the base', async () => {
    const a = setup({ baseDelayMs: 1.5, factor: 1.5 });
    await expect(retry(failing(), a.options)).rejects.toThrow();
    expect(a.waits).toEqual([1.5, 2.25]);
    const b = setup({ maxDelayMs: 10 });
    await expect(retry(failing(), b.options)).rejects.toThrow();
    expect(b.waits).toEqual([10, 10]);
  });

  it('sleeps with 0, even when the power overflows', async () => {
    const { options, waits } = setup({ baseDelayMs: 0, factor: 1e308, maxAttempts: 4 });
    await expect(retry(failing(), options)).rejects.toThrow();
    expect(waits).toEqual([0, 0, 0]);
  });

  it('rejects with the last error, unwrapped', async () => {
    const last = { code: 'last' };
    const op = vi
      .fn<() => Promise<never>>()
      .mockRejectedValueOnce('a')
      .mockRejectedValueOnce('b')
      .mockRejectedValue(last);
    await expect(retry(op, setup().options)).rejects.toBe(last);
  });

  it('asks shouldRetry after each failure except the last', async () => {
    const error = new Error('e');
    const shouldRetry = vi.fn(() => true);
    await expect(retry(failing(error), setup({ shouldRetry }).options)).rejects.toBe(error);
    expect(shouldRetry.mock.calls).toEqual([
      [error, 1],
      [error, 2],
    ]);
  });

  it('stops at once when shouldRetry returns false', async () => {
    const error = new Error('permanent');
    const op = failing(error);
    const { options, waits } = setup({ shouldRetry: () => false });
    await expect(retry(op, options)).rejects.toBe(error);
    expect(op).toHaveBeenCalledTimes(1);
    expect(waits).toEqual([]);
  });

  it.each([
    ['maxAttempts', 0],
    ['maxAttempts', 1.5],
    ['maxAttempts', Infinity],
    ['maxAttempts', NaN],
    ['baseDelayMs', -1],
    ['baseDelayMs', Infinity],
    ['maxDelayMs', -1],
    ['maxDelayMs', NaN],
    ['factor', 0.5],
    ['factor', Infinity],
  ])('rejects %s = %s without calling the operation', async (name, value) => {
    const op = failing();
    await expect(retry(op, setup({ [name]: value }).options)).rejects.toThrow(RangeError);
    expect(op).not.toHaveBeenCalled();
  });
});
