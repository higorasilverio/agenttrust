import { describe, expect, it, vi } from 'vitest';
import { retry, type RetryOptions } from '../src/retry';

const options = (overrides: Partial<RetryOptions> = {}) => ({
  maxAttempts: 3,
  baseDelayMs: 50,
  factor: 3,
  maxDelayMs: 1000,
  sleep: vi.fn(async (_ms: number) => {}),
  ...overrides,
});

const failing = () => vi.fn(async (): Promise<string> => {
  throw new Error('fail');
});

const waits = (o: ReturnType<typeof options>) => vi.mocked(o.sleep).mock.calls.map(([ms]) => ms);

describe('retry', () => {
  it('stops at the first success', async () => {
    const operation = vi.fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('once'))
      .mockResolvedValue('ok');
    const o = options();

    await expect(retry(operation, o)).resolves.toBe('ok');
    expect(operation).toHaveBeenCalledTimes(2);
    expect(waits(o)).toEqual([50]);
  });

  it('backs off with a cap and no wait after the last attempt', async () => {
    const operation = failing();
    const o = options({ maxAttempts: 6 });

    await expect(retry(operation, o)).rejects.toThrow('fail');
    expect(operation).toHaveBeenCalledTimes(6);
    expect(waits(o)).toEqual([50, 150, 450, 1000, 1000]);
  });

  it('applies a cap below the base delay without rounding', async () => {
    const o = options({ baseDelayMs: 50, maxDelayMs: 10.5 });

    await expect(retry(failing(), o)).rejects.toThrow('fail');
    expect(waits(o)).toEqual([10.5, 10.5]);
  });

  it('sleeps with 0, also when the power overflows', async () => {
    const o = options({ baseDelayMs: 0, factor: 1e308 });

    await expect(retry(failing(), { ...o, maxAttempts: 4 })).rejects.toThrow('fail');
    expect(waits(o)).toEqual([0, 0, 0]);
  });

  it('rejects with the last error, unwrapped', async () => {
    const last = { code: 'last' };
    const operation = vi.fn<() => Promise<string>>()
      .mockRejectedValueOnce('first')
      .mockRejectedValueOnce(last);

    await expect(retry(operation, options({ maxAttempts: 2 }))).rejects.toBe(last);
  });

  it('asks shouldRetry after each failure except the last', async () => {
    const shouldRetry = vi.fn(() => true);

    await expect(retry(failing(), options({ shouldRetry }))).rejects.toThrow('fail');
    expect(shouldRetry.mock.calls).toEqual([
      [expect.any(Error), 1],
      [expect.any(Error), 2],
    ]);
  });

  it('stops at once when shouldRetry returns false', async () => {
    const operation = failing();
    const o = options({ shouldRetry: () => false });

    await expect(retry(operation, o)).rejects.toThrow('fail');
    expect(operation).toHaveBeenCalledTimes(1);
    expect(o.sleep).not.toHaveBeenCalled();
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
  ])('rejects invalid options %o without calling the operation', async (invalid) => {
    const operation = failing();

    await expect(retry(operation, options(invalid))).rejects.toThrow(RangeError);
    expect(operation).not.toHaveBeenCalled();
  });
});
