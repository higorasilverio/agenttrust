import { describe, expect, it, vi } from 'vitest';
import { retry, type RetryOptions } from '../src/retry';

function setup(overrides: Partial<RetryOptions> = {}) {
  const sleep = vi.fn(async (_ms: number) => {});
  const options: RetryOptions = {
    maxAttempts: 3, baseDelayMs: 50, factor: 3, maxDelayMs: 1000, sleep, ...overrides,
  };
  return { sleep, options };
}
const failing = (error: unknown = new Error('down')) =>
  vi.fn(async (): Promise<string> => { throw error; });
const waits = (sleep: ReturnType<typeof setup>['sleep']) => sleep.mock.calls.map(([ms]) => ms);

describe('retry', () => {
  it('stops at the first success', async () => {
    const { sleep, options } = setup({ maxAttempts: 5 });
    const op = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue('ok');
    await expect(retry(op, options)).resolves.toBe('ok');
    expect(op).toHaveBeenCalledTimes(2);
    expect(waits(sleep)).toEqual([50]);
  });

  it('applies backoff and the cap, with no wait after the last attempt', async () => {
    const { sleep, options } = setup({ maxAttempts: 6 });
    const op = failing();
    await expect(retry(op, options)).rejects.toThrow('down');
    expect(op).toHaveBeenCalledTimes(6);
    expect(waits(sleep)).toEqual([50, 150, 450, 1000, 1000]);
  });

  it('does not round, and caps below the base delay', async () => {
    const a = setup({ baseDelayMs: 1.5, factor: 1.5 });
    await expect(retry(failing(), a.options)).rejects.toThrow();
    expect(waits(a.sleep)).toEqual([1.5, 2.25]);
    const b = setup({ maxDelayMs: 10 });
    await expect(retry(failing(), b.options)).rejects.toThrow();
    expect(waits(b.sleep)).toEqual([10, 10]);
  });

  it('waits 0 even when the power overflows', async () => {
    const { sleep, options } = setup({ baseDelayMs: 0, factor: 1e308, maxAttempts: 4 });
    await expect(retry(failing(), options)).rejects.toThrow();
    expect(waits(sleep)).toEqual([0, 0, 0]);
  });

  it('rejects with the last error unwrapped', async () => {
    const op = vi.fn().mockRejectedValueOnce('first').mockRejectedValueOnce('second').mockRejectedValue('last');
    await expect(retry(op, setup().options)).rejects.toBe('last');
  });

  it('calls shouldRetry after each failure except the last', async () => {
    const shouldRetry = vi.fn(() => true);
    const error = new Error('e');
    await expect(retry(failing(error), setup({ shouldRetry }).options)).rejects.toBe(error);
    expect(shouldRetry.mock.calls).toEqual([[error, 1], [error, 2]]);
  });

  it('stops at once when shouldRetry returns false', async () => {
    const { sleep, options } = setup({ shouldRetry: () => false });
    const op = failing();
    await expect(retry(op, options)).rejects.toThrow('down');
    expect(op).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it.each<Partial<RetryOptions>>([
    { maxAttempts: 0 }, { maxAttempts: 1.5 }, { maxAttempts: Infinity },
    { baseDelayMs: -1 }, { baseDelayMs: NaN },
    { maxDelayMs: -1 }, { maxDelayMs: Infinity },
    { factor: 0.5 }, { factor: Infinity },
  ])('rejects invalid options %o', async (bad) => {
    const op = failing();
    await expect(retry(op, setup(bad).options)).rejects.toBeInstanceOf(RangeError);
    expect(op).not.toHaveBeenCalled();
  });
});
