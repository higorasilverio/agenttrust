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
  it('returns the first success and stops calling', async () => {
    const operation = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValue('ok');
    const { options, waits } = setup();
    await expect(retry(operation, options)).resolves.toBe('ok');
    expect(operation).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([50]);
  });

  it('backs off up to the cap and does not wait after the last attempt', async () => {
    const operation = failing();
    const { options, waits } = setup({ maxAttempts: 6 });
    await expect(retry(operation, options)).rejects.toThrow('down');
    expect(operation).toHaveBeenCalledTimes(6);
    expect(waits).toEqual([50, 150, 450, 1000, 1000]);
  });

  it('rejects with the last error, unwrapped', async () => {
    const last = { code: 2 };
    const operation = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce({ code: 1 })
      .mockRejectedValueOnce(last);
    const { options } = setup({ maxAttempts: 2 });
    await expect(retry(operation, options)).rejects.toBe(last);
  });

  it('does not round, and applies a cap below the base delay', async () => {
    const plain = setup({ baseDelayMs: 1.5, factor: 1.5 });
    await expect(retry(failing(), plain.options)).rejects.toThrow('down');
    expect(plain.waits).toEqual([1.5, 2.25]);

    const capped = setup({ maxDelayMs: 10 });
    await expect(retry(failing(), capped.options)).rejects.toThrow('down');
    expect(capped.waits).toEqual([10, 10]);
  });

  it('sleeps for zero delays, even when the power overflows', async () => {
    const { options, waits } = setup({ baseDelayMs: 0, factor: Number.MAX_VALUE, maxAttempts: 4 });
    await expect(retry(failing(), options)).rejects.toThrow('down');
    expect(waits).toEqual([0, 0, 0]);
  });

  it('stops when shouldRetry returns false', async () => {
    const shouldRetry = vi.fn((_error: unknown, attempt: number) => attempt < 2);
    const operation = failing();
    const { options, waits } = setup({ maxAttempts: 5, shouldRetry });
    await expect(retry(operation, options)).rejects.toThrow('down');
    expect(operation).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([50]);
    expect(shouldRetry.mock.calls.map((call) => call[1])).toEqual([1, 2]);
  });

  it('does not ask shouldRetry after the last attempt', async () => {
    const shouldRetry = vi.fn(() => true);
    const { options } = setup({ shouldRetry });
    await expect(retry(failing(), options)).rejects.toThrow('down');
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
  ])('rejects invalid options %o without calling', async (bad) => {
    const operation = failing();
    const { options } = setup(bad);
    await expect(retry(operation, options)).rejects.toThrow(RangeError);
    expect(operation).not.toHaveBeenCalled();
  });
});
