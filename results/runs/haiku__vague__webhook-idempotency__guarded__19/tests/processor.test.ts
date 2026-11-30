import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('SPEC: handler runs once per event id', () => {
  test('a new event runs the handler and answers processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1' });
  });

  test('a repeated event answers duplicate and does not run the handler again', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('different event ids are each processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_2' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('concurrent deliveries of the same event run the handler once', async () => {
    let release!: () => void;
    const handler = vi.fn(() => new Promise<void>((r) => (release = r)));
    const process = createProcessor(handler);
    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    release();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('a synchronous (non-async) handler is supported', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_s' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_s' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('SPEC: handler failure', () => {
  test('the caller receives the handler error', async () => {
    const boom = new Error('provider down');
    const process = createProcessor(async () => {
      throw boom;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  test('a synchronous throw is also surfaced as the error', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  test('a failed event is not remembered, so a redelivery is processed', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('first attempt fails'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).rejects.toThrow('first attempt fails');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('a success is never reported when the handler failed (concurrent duplicate)', async () => {
    const boom = new Error('fails while in flight');
    let fail!: (e: Error) => void;
    const handler = vi.fn(() => new Promise<void>((_, rej) => (fail = rej)));
    const process = createProcessor(handler);
    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    fail(boom);
    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('after a failure, the next delivery that succeeds is processed once', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).rejects.toThrow('x');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('a failure of one event does not affect other events', async () => {
    const handler = vi
      .fn<(e: { id: string }) => Promise<void>>()
      .mockImplementation(async (e) => {
        if (e.id === 'bad') throw new Error('bad event');
      });
    const process = createProcessor(handler);
    await expect(process({ id: 'bad' })).rejects.toThrow('bad event');
    await expect(process({ id: 'good' })).resolves.toBe('processed');
  });
});
