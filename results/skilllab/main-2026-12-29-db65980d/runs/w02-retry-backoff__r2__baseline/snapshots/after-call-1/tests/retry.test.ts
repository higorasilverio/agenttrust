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
  it('stops at the first success', async () => {
    const operation = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('a'))
      .mockResolvedValue('ok');
    const { waits, options } = setup();
    await expect(retry(operation, options)).resolves.toBe('ok');
    expect(operation).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([50]);
  });

  it('grows and caps the delay', async () => {
    const operation = failing();
    const { waits, options } = setup({ maxAttempts: 6 });
    await expect(retry(operation, options)).rejects.toThrow('fail');
    expect(operation).toHaveBeenCalledTimes(6);
    expect(waits).toEqual([50, 150, 450, 1000, 1000]);
  });

  it('does not round the delay', async () => {
    const { waits, options } = setup({ baseDelayMs: 1, factor: 1.5 });
    await expect(retry(failing(), options)).rejects.toThrow('fail');
    expect(waits).toEqual([1, 1.5]);
  });

  it('applies a cap below the base delay', async () => {
    const { waits, options } = setup({ maxDelayMs: 10 });
    await expect(retry(failing(), options)).rejects.toThrow('fail');
    expect(waits).toEqual([10, 10]);
  });

  it('sleeps with 0, even when the power overflows', async () => {
    const { waits, options } = setup({ maxAttempts: 4, baseDelayMs: 0, factor: 1e308 });
    await expect(retry(failing(), options)).rejects.toThrow('fail');
    expect(waits).toEqual([0, 0, 0]);
  });

  it('rejects with the last error itself', async () => {
    const last = { code: 2 };
    const operation = vi
      .fn<() => Promise<never>>()
      .mockRejectedValueOnce({ code: 1 })
      .mockRejectedValueOnce(last);
    await expect(retry(operation, setup({ maxAttempts: 2 }).options)).rejects.toBe(last);
  });

  it('asks shouldRetry except after the last attempt', async () => {
    const shouldRetry = vi.fn((_error: unknown, _attempt: number) => true);
    await expect(retry(failing(), setup({ shouldRetry }).options)).rejects.toThrow('fail');
    expect(shouldRetry.mock.calls).toEqual([
      [expect.any(Error), 1],
      [expect.any(Error), 2],
    ]);
  });

  it('stops at once when shouldRetry returns false', async () => {
    const operation = failing();
    const { waits, options } = setup({ shouldRetry: () => false });
    await expect(retry(operation, options)).rejects.toThrow('fail');
    expect(operation).toHaveBeenCalledTimes(1);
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
  ])('rejects invalid options %o', async (bad) => {
    const operation = failing();
    await expect(retry(operation, setup(bad).options)).rejects.toThrow(RangeError);
    expect(operation).not.toHaveBeenCalled();
  });
});
