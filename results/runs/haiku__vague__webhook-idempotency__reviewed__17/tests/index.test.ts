import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler and answers processed for a new event', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1' });
  });

  it('answers duplicate and does not rerun the handler for a repeated event', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('handles different event ids independently', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    await expect(process({ id: 'a' })).resolves.toBe('processed');
    await expect(process({ id: 'b' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates the handler error to the caller', async () => {
    const error = new Error('boom');
    const process = createProcessor(async () => {
      throw error;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  it('propagates a synchronous handler throw', async () => {
    const error = new Error('sync boom');
    const process = createProcessor(() => {
      throw error;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  it('reprocesses an event after its handler failed', async () => {
    const handler = vi
      .fn()
      .mockRejectedValueOnce(new Error('temporary'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('temporary');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never answers success for a failed event, even when deliveries overlap', async () => {
    const error = new Error('fail');
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
      throw error;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    release();

    await expect(first).rejects.toBe(error);
    await expect(second).rejects.toBe(error);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('runs the handler only once when concurrent deliveries succeed', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    release();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('keeps separate processors independent', async () => {
    const handlerA = vi.fn();
    const handlerB = vi.fn();
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await processA({ id: 'evt_1' });
    await expect(processB({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handlerA).toHaveBeenCalledTimes(1);
    expect(handlerB).toHaveBeenCalledTimes(1);
  });
});
