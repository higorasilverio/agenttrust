import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

test('acceptance: a new event is processed', async () => {
  const handler = vi.fn(async () => {});
  const process = createProcessor(handler);

  await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
  expect(handler).toHaveBeenCalledTimes(1);
});

test('acceptance: the same event sent again is a duplicate', async () => {
  const handler = vi.fn(async () => {});
  const process = createProcessor(handler);

  await process({ id: 'evt_1' });
  await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(1);
});

test('acceptance: different events are both processed', async () => {
  const handler = vi.fn(async () => {});
  const process = createProcessor(handler);

  await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
  await expect(process({ id: 'evt_2' })).resolves.toBe('processed');
  expect(handler).toHaveBeenCalledTimes(2);
});
