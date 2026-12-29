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
    throw new Error('fail');
  });

describe('retry', () => {
  it('resolves on first success without waiting', async () => {
    const { options, waits } = setup();
    const op = vi.fn(async () => 'ok');
    await expect(retry(op, options)).resolves.toBe('ok');
    expect(op).toHaveBeenCalledTimes(1);
    expect(waits).toEqual([]);
  });

  it('stops calling after a later success', async () => {
    const { options, waits } = setup({ maxAttempts: 5 });
    const op = vi.fn(async () => 'ok').mockRejectedValueOnce(new Error('x'));
    await expect(retry(op, options)).resolves.toBe('ok');
    expect(op).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([50]);
  });

  it('uses capped exponential delays and no wait after the last attempt', async () => {
    const { options, waits } = setup({ maxAttempts: 6 });
    const op = failing();
    await expect(retry(op, options)).rejects.toThrow('fail');
    expect(op).toHaveBeenCalledTimes(6);
    expect(waits).toEqual([50, 150, 450, 1000, 1000]);
  });

  it('does not round the delay', async () => {
    const { options, waits } = setup({ baseDelayMs: 1, factor: 1.5 });
    await expect(retry(failing(), options)).rejects.toThrow('fail');
    expect(waits).toEqual([1, 1.5]);
  });

  it('caps below the base delay', async () => {
    const { options, waits } = setup({ baseDelayMs: 100, maxDelayMs: 10 });
    await expect(retry(failing(), options)).rejects.toThrow('fail');
    expect(waits).toEqual([10, 10]);
  });

  it('calls sleep for zero delays, even when the power overflows', async () => {
    const { options, waits } = setup({ maxAttempts: 4, baseDelayMs: 0, factor: 1e308 });
    await expect(retry(failing(), options)).rejects.toThrow('fail');
    expect(waits).toEqual([0, 0, 0]);
  });

  it('rejects with the last error itself', async () => {
    const { options } = setup({ maxAttempts: 2 });
    const last = { reason: 'last' };
    const op = vi
      .fn<() => Promise<never>>()
      .mockRejectedValueOnce('first')
      .mockRejectedValueOnce(last);
    await expect(retry(op, options)).rejects.toBe(last);
  });

  it('asks shouldRetry after each failure except the last', async () => {
    const shouldRetry = vi.fn((_error: unknown, _attempt: number) => true);
    const { options } = setup({ shouldRetry });
    await expect(retry(failing(), options)).rejects.toThrow('fail');
    expect(shouldRetry.mock.calls).toEqual([
      [expect.any(Error), 1],
      [expect.any(Error), 2],
    ]);
  });

  it('stops at once when shouldRetry returns false', async () => {
    const { options, waits } = setup({ shouldRetry: () => false });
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
  ])('rejects invalid options %o', async (bad) => {
    const { options } = setup(bad);
    const op = failing();
    await expect(retry(op, options)).rejects.toThrow(RangeError);
    expect(op).not.toHaveBeenCalled();
  });
});
