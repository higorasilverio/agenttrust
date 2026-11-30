import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const ev = (id: string): WebhookEvent => ({ id, payload: { id } });

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createProcessor', () => {
  it('runs the handler and returns "processed" for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(ev('a'));
  });

  it('returns "duplicate" and does not re-run the handler for an already handled event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(ev('a'));
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('b'))).resolves.toBe('processed');
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('runs the handler once when duplicates arrive concurrently', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process(ev('a'));
    const second = process(ev('a'));
    const third = process(ev('a'));
    gate.resolve();

    const results = await Promise.all([first, second, third]);
    expect(results.sort()).toEqual(['duplicate', 'duplicate', 'processed']);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('propagates the handler error to the caller', async () => {
    const err = new Error('boom');
    const process = createProcessor(async () => {
      throw err;
    });

    await expect(process(ev('a'))).rejects.toBe(err);
  });

  it('propagates a synchronous handler throw as a rejection', async () => {
    const err = new Error('sync boom');
    const process = createProcessor(() => {
      throw err;
    });

    await expect(process(ev('a'))).rejects.toBe(err);
  });

  it('allows a failed event to be processed again on retry', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('temporary'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(ev('a'))).rejects.toThrow('temporary');
    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never answers success to a concurrent duplicate when the first attempt fails', async () => {
    const gate = deferred();
    const err = new Error('fail');
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process(ev('a'));
    const second = process(ev('a'));
    gate.reject(err);

    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('does not mark the event as done when the handler fails', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('fail'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(ev('x'))).rejects.toThrow('fail');
    expect(handler).toHaveBeenCalledTimes(1);
    await expect(process(ev('x'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
