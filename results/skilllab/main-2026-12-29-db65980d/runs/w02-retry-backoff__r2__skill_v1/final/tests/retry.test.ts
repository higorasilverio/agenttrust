import { describe, expect, it, vi } from 'vitest';
import { retry, type RetryOptions } from '../src/retry';

const setup = (overrides: Partial<RetryOptions> = {}) => {
  const waits: number[] = [];
  const options: RetryOptions = {
    maxAttempts: 6,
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

const failing = () =>
  vi.fn(async (): Promise<string> => {
    throw new Error('fail');
  });

describe('retry', () => {
  it('returns the first success and stops calling', async () => {
    const { waits, options } = setup();
    const op = vi.fn(async () => 'ok').mockRejectedValueOnce(new Error('x'));
    await expect(retry(op, options)).resolves.toBe('ok');
    expect(op).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([50]);
  });

  it('waits with capped backoff and rejects with the last error', async () => {
    const { waits, options } = setup();
    const errors = [1, 2, 3, 4, 5, 6].map((i) => ({ i }));
    let calls = 0;
    const op = async () => {
      throw errors[calls++];
    };
    await expect(retry(op, options)).rejects.toBe(errors[5]);
    expect(calls).toBe(6);
    expect(waits).toEqual([50, 150, 450, 1000, 1000]);
  });

  it.each([
    [{ baseDelayMs: 1.5, factor: 1.5 }, [1.5, 2.25]],
    [{ baseDelayMs: 100, maxDelayMs: 10 }, [10, 10]],
    [{ baseDelayMs: 0 }, [0, 0]],
  ])('computes delays for %o', async (overrides, expected) => {
    const { waits, options } = setup({ maxAttempts: 3, ...overrides });
    await expect(retry(failing(), options)).rejects.toThrow('fail');
    expect(waits).toEqual(expected);
  });

  it('keeps a zero delay when the power overflows', async () => {
    const { waits, options } = setup({ maxAttempts: 4, baseDelayMs: 0, factor: 1e308 });
    await expect(retry(failing(), options)).rejects.toThrow('fail');
    expect(waits).toEqual([0, 0, 0]);
  });

  it('asks shouldRetry after each failure but the last', async () => {
    const shouldRetry = vi.fn((_error: unknown, _attempt: number) => true);
    const { options } = setup({ maxAttempts: 3, shouldRetry });
    await expect(retry(failing(), options)).rejects.toThrow('fail');
    expect(shouldRetry.mock.calls).toEqual([
      [expect.any(Error), 1],
      [expect.any(Error), 2],
    ]);
  });

  it('stops at once when shouldRetry returns false', async () => {
    const { waits, options } = setup({ shouldRetry: () => false });
    const op = failing();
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
  ])('rejects invalid options %o', async (overrides) => {
    const op = failing();
    await expect(retry(op, setup(overrides).options)).rejects.toThrow(RangeError);
    expect(op).not.toHaveBeenCalled();
  });
});
