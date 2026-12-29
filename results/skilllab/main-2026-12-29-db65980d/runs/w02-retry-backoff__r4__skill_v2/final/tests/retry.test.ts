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
  return { waits, options };
}

const failing = () =>
  vi.fn(async (): Promise<never> => {
    throw new Error('fail');
  });

describe('retry', () => {
  it('resolves with the first success and stops calling', async () => {
    const operation = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValue('ok');
    const { options, waits } = setup();
    await expect(retry(operation, options)).resolves.toBe('ok');
    expect(operation).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([50]);
  });

  it('follows the capped backoff and does not wait after the last attempt', async () => {
    const operation = failing();
    const { options, waits } = setup({ maxAttempts: 6 });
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

  it('sleeps for 0 even when the power overflows', async () => {
    const { options, waits } = setup({ maxAttempts: 4, baseDelayMs: 0, factor: 1e200 });
    await expect(retry(failing(), options)).rejects.toThrow();
    expect(waits).toEqual([0, 0, 0]);
  });

  it('rejects with the last error, unwrapped', async () => {
    const last = { code: 3 };
    const operation = vi
      .fn<() => Promise<never>>()
      .mockRejectedValueOnce(1)
      .mockRejectedValueOnce(2)
      .mockRejectedValueOnce(last);
    await expect(retry(operation, setup().options)).rejects.toBe(last);
  });

  it('asks shouldRetry after each failure except the last', async () => {
    const shouldRetry = vi.fn((_error: unknown, _attempt: number) => true);
    await expect(retry(failing(), setup({ shouldRetry }).options)).rejects.toThrow();
    expect(shouldRetry.mock.calls.map((call) => call[1])).toEqual([1, 2]);
  });

  it('stops at once when shouldRetry returns false', async () => {
    const operation = failing();
    const { options, waits } = setup({ shouldRetry: () => false });
    await expect(retry(operation, options)).rejects.toThrow('fail');
    expect(operation).toHaveBeenCalledTimes(1);
    expect(waits).toEqual([]);
  });

  it.each([
    { maxAttempts: 0 },
    { maxAttempts: 1.5 },
    { maxAttempts: Infinity },
    { baseDelayMs: -1 },
    { baseDelayMs: NaN },
    { maxDelayMs: -1 },
    { maxDelayMs: Infinity },
    { factor: 0.5 },
    { factor: Infinity },
  ])('rejects invalid options %o without calling', async (bad) => {
    const operation = failing();
    await expect(retry(operation, setup(bad).options)).rejects.toThrow(RangeError);
    expect(operation).not.toHaveBeenCalled();
  });
});
