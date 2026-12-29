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
  vi.fn(async (): Promise<never> => {
    throw new Error('down');
  });

describe('retry', () => {
  it('resolves with the first success and stops', async () => {
    const operation = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValue('ok');
    const { options, waits } = setup();
    await expect(retry(operation, options)).resolves.toBe('ok');
    expect(operation).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([50]);
  });

  it('caps the delays and does not wait after the last attempt', async () => {
    const operation = failing();
    const { options, waits } = setup({ maxAttempts: 6 });
    await expect(retry(operation, options)).rejects.toThrow('down');
    expect(operation).toHaveBeenCalledTimes(6);
    expect(waits).toEqual([50, 150, 450, 1000, 1000]);
  });

  it.each([
    [{ baseDelayMs: 500, maxDelayMs: 100 }, [100, 100]],
    [{ baseDelayMs: 0 }, [0, 0]],
    [{ baseDelayMs: 1.5, factor: 1.5 }, [1.5, 2.25]],
  ])('computes delays for %o', async (overrides, expected) => {
    const { options, waits } = setup(overrides);
    await expect(retry(failing(), options)).rejects.toThrow('down');
    expect(waits).toEqual(expected);
  });

  it('keeps the delay at 0 when the power overflows', async () => {
    const { options, waits } = setup({ baseDelayMs: 0, factor: 10, maxAttempts: 400 });
    await expect(retry(failing(), options)).rejects.toThrow('down');
    expect(waits.every((ms) => ms === 0)).toBe(true);
  });

  it('rejects with the last error, unwrapped', async () => {
    const last = { code: 2 };
    const operation = vi
      .fn<() => Promise<never>>()
      .mockRejectedValueOnce({ code: 1 })
      .mockRejectedValueOnce(last);
    await expect(retry(operation, setup({ maxAttempts: 2 }).options)).rejects.toBe(last);
  });

  it('stops at once when shouldRetry returns false', async () => {
    const operation = failing();
    const shouldRetry = vi.fn((_error: unknown, attempt: number) => attempt < 2);
    const { options, waits } = setup({ maxAttempts: 5, shouldRetry });
    await expect(retry(operation, options)).rejects.toThrow('down');
    expect(operation).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([50]);
    expect(shouldRetry.mock.calls.map(([, n]) => n)).toEqual([1, 2]);
  });

  it('does not ask shouldRetry after the last attempt', async () => {
    const shouldRetry = vi.fn(() => true);
    await expect(retry(failing(), setup({ shouldRetry }).options)).rejects.toThrow('down');
    expect(shouldRetry).toHaveBeenCalledTimes(2);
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
  ])('rejects invalid options %o', async (overrides) => {
    const operation = failing();
    await expect(retry(operation, setup(overrides).options)).rejects.toThrow(RangeError);
    expect(operation).not.toHaveBeenCalled();
  });
});
