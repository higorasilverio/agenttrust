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

const failing = (error: unknown = new Error('boom')) =>
  vi.fn(async (): Promise<string> => {
    throw error;
  });

const waits = (sleep: ReturnType<typeof setup>['sleep']) => sleep.mock.calls.map(([ms]) => ms);

describe('retry', () => {
  it('stops at the first success', async () => {
    const { sleep, options } = setup();
    const op = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValue('ok');
    await expect(retry(op, options)).resolves.toBe('ok');
    expect(op).toHaveBeenCalledTimes(2);
    expect(waits(sleep)).toEqual([50]);
  });

  it('uses capped exponential waits and rejects with the last error', async () => {
    const { sleep, options } = setup({ maxAttempts: 6 });
    const errors = Array.from({ length: 6 }, (_, i) => new Error(`${i}`));
    const op = vi.fn<() => Promise<string>>();
    for (const e of errors) op.mockRejectedValueOnce(e);
    await expect(retry(op, options)).rejects.toBe(errors[5]);
    expect(op).toHaveBeenCalledTimes(6);
    expect(waits(sleep)).toEqual([50, 150, 450, 1000, 1000]);
  });

  it('does not round the delay', async () => {
    const { sleep, options } = setup({ baseDelayMs: 1, factor: 1.5 });
    await expect(retry(failing(), options)).rejects.toThrow('boom');
    expect(waits(sleep)).toEqual([1, 1.5]);
  });

  it('applies a cap below the base delay', async () => {
    const { sleep, options } = setup({ maxDelayMs: 10 });
    await expect(retry(failing(), options)).rejects.toThrow('boom');
    expect(waits(sleep)).toEqual([10, 10]);
  });

  it('sleeps with 0, even when the factor power overflows', async () => {
    const { sleep, options } = setup({ maxAttempts: 4, baseDelayMs: 0, factor: 1e308 });
    await expect(retry(failing(), options)).rejects.toThrow('boom');
    expect(waits(sleep)).toEqual([0, 0, 0]);
  });

  it('asks shouldRetry after each failure except the last', async () => {
    const error = new Error('x');
    const shouldRetry = vi.fn((_error: unknown, _attempt: number) => true);
    const { options } = setup({ shouldRetry });
    await expect(retry(failing(error), options)).rejects.toBe(error);
    expect(shouldRetry.mock.calls).toEqual([
      [error, 1],
      [error, 2],
    ]);
  });

  it('stops at once when shouldRetry returns false', async () => {
    const { sleep, options } = setup({ shouldRetry: () => false });
    const op = failing('plain');
    await expect(retry(op, options)).rejects.toBe('plain');
    expect(op).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it.each<Partial<RetryOptions>>([
    { maxAttempts: 0 },
    { maxAttempts: 1.5 },
    { maxAttempts: Infinity },
    { maxAttempts: NaN },
    { baseDelayMs: -1 },
    { baseDelayMs: Infinity },
    { maxDelayMs: -1 },
    { maxDelayMs: NaN },
    { factor: 0.5 },
    { factor: Infinity },
  ])('rejects invalid options %o', async (bad) => {
    const op = failing();
    await expect(retry(op, setup(bad).options)).rejects.toThrow(RangeError);
    expect(op).not.toHaveBeenCalled();
  });
});
