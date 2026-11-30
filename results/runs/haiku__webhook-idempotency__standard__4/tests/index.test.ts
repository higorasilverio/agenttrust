import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const ev = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('runs the handler once and resolves processed for a new event', async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    const process = createProcessor(handler);

    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(ev('a'));
  });

  it('returns duplicate without running the handler for an already processed event', async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    const process = createProcessor(handler);

    await process(ev('a'));
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('handles a synchronous handler', async () => {
    const handler = vi.fn(() => undefined);
    const process = createProcessor(handler);

    await expect(process(ev('s'))).resolves.toBe('processed');
    await expect(process(ev('s'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('coalesces concurrent calls for the same id into one handler run', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process(ev('c'));
    const second = process(ev('c'));
    const third = process(ev('c'));
    expect(handler).toHaveBeenCalledTimes(1);

    gate.resolve();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    await expect(third).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects waiting calls with the same error when the in-progress attempt fails', async () => {
    const err = new Error('boom');
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process(ev('f'));
    const second = process(ev('f'));
    gate.reject(err);

    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error when it returns a rejected promise', async () => {
    const err = new Error('async fail');
    const process = createProcessor(async () => {
      throw err;
    });

    await expect(process(ev('r'))).rejects.toBe(err);
  });

  it('turns a synchronous throw into a rejection instead of throwing', async () => {
    const err = new Error('sync fail');
    const process = createProcessor(() => {
      throw err;
    });

    let result: Promise<unknown> | undefined;
    expect(() => {
      result = process(ev('t'));
    }).not.toThrow();
    expect(result).toBeInstanceOf(Promise);
    await expect(result).rejects.toBe(err);
  });

  it('does not mark a failed event as processed, so a later call reruns the handler', async () => {
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockRejectedValueOnce(new Error('first'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(ev('retry'))).rejects.toThrow('first');
    await expect(process(ev('retry'))).resolves.toBe('processed');
    await expect(process(ev('retry'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('does not run the handler again after a sync failure is followed by success', async () => {
    let calls = 0;
    const process = createProcessor(() => {
      calls++;
      if (calls === 1) throw new Error('sync once');
    });

    await expect(process(ev('sr'))).rejects.toThrow('sync once');
    await expect(process(ev('sr'))).resolves.toBe('processed');
    expect(calls).toBe(2);
  });

  it('treats different event ids independently: a slow event does not block another', async () => {
    const slow = deferred();
    const handler = vi.fn((e: WebhookEvent) => (e.id === 'slow' ? slow.promise : undefined));
    const process = createProcessor(handler);

    const slowCall = process(ev('slow'));
    await expect(process(ev('fast'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledWith(ev('fast'));

    slow.resolve();
    await expect(slowCall).resolves.toBe('processed');
  });

  it('keeps state separate between processors', async () => {
    const handlerA = vi.fn().mockResolvedValue(undefined);
    const handlerB = vi.fn().mockResolvedValue(undefined);
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await expect(processA(ev('x'))).resolves.toBe('processed');
    await expect(processB(ev('x'))).resolves.toBe('processed');
    expect(handlerA).toHaveBeenCalledTimes(1);
    expect(handlerB).toHaveBeenCalledTimes(1);
  });
});
