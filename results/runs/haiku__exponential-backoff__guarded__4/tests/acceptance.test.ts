import { expect, test, vi } from 'vitest';
import { retry } from '../src/index';

const sleep = async () => {};

test('acceptance: returns the value when the first attempt succeeds', async () => {
  const fn = vi.fn(async () => 'ok');

  await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep })).resolves.toBe('ok');
  expect(fn).toHaveBeenCalledTimes(1);
});

test('acceptance: retries until the operation succeeds', async () => {
  const fn = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error('1')).mockRejectedValueOnce(new Error('2')).mockResolvedValue('ok');

  await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 10, maxDelayMs: 100, sleep })).resolves.toBe('ok');
  expect(fn).toHaveBeenCalledTimes(3);
});

test('acceptance: rejects when all attempts fail', async () => {
  const fn = vi.fn(async () => {
    throw new Error('down');
  });

  await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep })).rejects.toThrow('down');
  expect(fn).toHaveBeenCalledTimes(3);
});
