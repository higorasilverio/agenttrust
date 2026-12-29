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

const failing = () => vi.fn(async (): Promise<string> => { throw new Error('fail'); });
const waits = (sleep: ReturnType<typeof setup>['sleep']) => sleep.mock.calls.map(([ms]) => ms);

describe('retry', () => {
  it('resolves with the first success and stops calling', async () => {
    const operation = vi.fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('one'))
      .mockResolvedValue('ok');
    const { sleep, options } = setup();

    await expect(retry(operation, options)).resolves.toBe('ok');
    expect(operation).toHaveBeenCalledTimes(2);
    expect(waits(sleep)).toEqual([50]);
  });

  it('caps the exponential waits and does not wait after the last attempt', async () => {
    const operation = failing();
    const { sleep, options } = setup({ maxAttempts: 6 });

    await expect(retry(operation, options)).rejects.toThrow('fail');
    expect(operation).toHaveBeenCalledTimes(6);
    expect(waits(sleep)).toEqual([50, 150, 450, 1000, 1000]);
  });

  it('does not round, and applies a cap below the base delay', async () => {
    const fractional = setup({ baseDelayMs: 1.5, factor: 1.5 });
    await expect(retry(failing(), fractional.options)).rejects.toThrow();
    expect(waits(fractional.sleep)).toEqual([1.5, 2.25]);

    const capped = setup({ maxDelayMs: 10 });
    await expect(retry(failing(), capped.options)).rejects.toThrow();
    expect(waits(capped.sleep)).toEqual([10, 10]);
  });

  it('sleeps for zero delays, even after the power overflows', async () => {
    const { sleep, options } = setup({ baseDelayMs: 0, factor: 1e308 });

    await expect(retry(failing(), { ...options, maxAttempts: 4 })).rejects.toThrow();
    expect(waits(sleep)).toEqual([0, 0, 0]);
  });

  it('rejects with the last error, unwrapped', async () => {
    const last = { code: 'last' };
    const operation = vi.fn<() => Promise<never>>()
      .mockRejectedValueOnce('first')
      .mockRejectedValue(last);

    await expect(retry(operation, setup().options)).rejects.toBe(last);
  });

  it('asks shouldRetry after each failure except the last', async () => {
    const shouldRetry = vi.fn(() => true);
    const error = new Error('x');

    await expect(retry(() => Promise.reject(error), setup({ shouldRetry }).options)).rejects.toBe(error);
    expect(shouldRetry.mock.calls).toEqual([[error, 1], [error, 2]]);
  });

  it('stops at once when shouldRetry returns false', async () => {
    const operation = failing();
    const { sleep, options } = setup({ shouldRetry: () => false });

    await expect(retry(operation, options)).rejects.toThrow('fail');
    expect(operation).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it.each<Partial<RetryOptions>>([
    { maxAttempts: 0 },
    { maxAttempts: 1.5 },
    { maxAttempts: Infinity },
    { baseDelayMs: -1 },
    { baseDelayMs: NaN },
    { factor: 0.5 },
    { factor: Infinity },
    { maxDelayMs: -1 },
    { maxDelayMs: Infinity },
  ])('rejects %o with RangeError without calling the operation', async (overrides) => {
    const operation = failing();

    await expect(retry(operation, setup(overrides).options)).rejects.toThrow(RangeError);
    expect(operation).not.toHaveBeenCalled();
  });
});
