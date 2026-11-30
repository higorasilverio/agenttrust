import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const ev = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('runs the handler once and returns processed for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(ev('a'));
  });

  it('returns duplicate and skips the handler for an already handled event', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await process(ev('a'));
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('tracks event ids independently', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates the handler error and does not mark the event as handled', async () => {
    const err = new Error('boom');
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockRejectedValueOnce(err)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(ev('a'))).rejects.toBe(err);
    // Provider redelivers: the event must be processed now.
    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates synchronous handler throws as errors', async () => {
    const err = new Error('sync boom');
    const handler = vi.fn((): void => {
      throw err;
    });
    const process = createProcessor(handler);

    await expect(process(ev('a'))).rejects.toBe(err);
    await expect(process(ev('a'))).rejects.toBe(err);
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never answers success for an event whose handler failed, even when deliveries overlap', async () => {
    const err = new Error('fail');
    let calls = 0;
    let rejectFirst!: (e: Error) => void;
    const handler = vi.fn(
      () =>
        new Promise<void>((_resolve, reject) => {
          calls++;
          if (calls === 1) rejectFirst = reject;
          else _resolve();
        }),
    );
    const process = createProcessor(handler);

    const first = process(ev('a'));
    const second = process(ev('a'));
    rejectFirst(err);

    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('runs the handler only once for concurrent deliveries that succeed', async () => {
    let release!: () => void;
    const handler = vi.fn(
      () => new Promise<void>((resolve) => (release = resolve)),
    );
    const process = createProcessor(handler);

    const first = process(ev('a'));
    const second = process(ev('a'));
    release();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('keeps the handler error when the in-flight attempt fails and a later delivery succeeds', async () => {
    const err = new Error('first fails');
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockRejectedValueOnce(err)
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);

    const results = await Promise.allSettled([process(ev('a')), process(ev('a'))]);
    expect(results[0]).toEqual({ status: 'rejected', reason: err });
    expect(results[1]).toEqual({ status: 'rejected', reason: err });

    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
