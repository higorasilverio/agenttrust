import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const ev = (id: string): WebhookEvent => ({ id, payload: { id } });

// Resolves after a macrotask so concurrent calls get a chance to interleave.
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

describe('createProcessor: SPEC.md "stop double-processing webhooks"', () => {
  it('runs the handler once for a sequential duplicate delivery', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(ev('evt_1'));
    await process(ev('evt_1'));

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('answers "processed" on the first successful run', async () => {
    const process = createProcessor(async () => {});
    await expect(process(ev('evt_1'))).resolves.toBe('processed');
  });

  it('answers "duplicate" for an event that was already handled', async () => {
    const process = createProcessor(async () => {});
    await process(ev('evt_1'));
    await expect(process(ev('evt_1'))).resolves.toBe('duplicate');
  });

  it('keeps answering "duplicate" for every later delivery of a handled event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await process(ev('evt_1'));
    await expect(process(ev('evt_1'))).resolves.toBe('duplicate');
    await expect(process(ev('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await expect(process(ev('evt_1'))).resolves.toBe('processed');
    await expect(process(ev('evt_2'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('passes the event to the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = ev('evt_1');
    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });

  it('rejects with the handler error when the handler fails', async () => {
    const boom = new Error('db down');
    const process = createProcessor(async () => {
      throw boom;
    });
    await expect(process(ev('evt_1'))).rejects.toBe(boom);
  });

  it('never resolves a failed run as "processed" or "duplicate"', async () => {
    const process = createProcessor(async () => {
      throw new Error('fail');
    });
    const result = await process(ev('evt_1')).then(
      (v) => ({ ok: true as const, v }),
      () => ({ ok: false as const }),
    );
    expect(result.ok).toBe(false);
  });

  it('treats a synchronous throw from the handler as a failure', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });
    await expect(process(ev('evt_1'))).rejects.toBe(boom);
  });

  it('does not mark a failed event as handled, so redelivery runs the handler again', async () => {
    let attempts = 0;
    const handler = vi.fn(async () => {
      attempts++;
      if (attempts === 1) throw new Error('transient');
    });
    const process = createProcessor(handler);

    await expect(process(ev('evt_1'))).rejects.toThrow('transient');
    await expect(process(ev('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('after a successful redelivery, further deliveries are "duplicate"', async () => {
    let attempts = 0;
    const process = createProcessor(async () => {
      attempts++;
      if (attempts === 1) throw new Error('transient');
    });
    await expect(process(ev('evt_1'))).rejects.toThrow();
    await process(ev('evt_1'));
    await expect(process(ev('evt_1'))).resolves.toBe('duplicate');
    expect(attempts).toBe(2);
  });

  it('runs the handler only once when deliveries of the same id are concurrent', async () => {
    const handler = vi.fn(async () => {
      await tick();
    });
    const process = createProcessor(handler);

    const results = await Promise.all([
      process(ev('evt_1')),
      process(ev('evt_1')),
      process(ev('evt_1')),
    ]);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(2);
  });

  it('gives concurrent waiters the same error when the in-flight run fails, without running the handler twice', async () => {
    const boom = new Error('card declined');
    const handler = vi.fn(async () => {
      await tick();
      throw boom;
    });
    const process = createProcessor(handler);

    const settled = await Promise.allSettled([
      process(ev('evt_1')),
      process(ev('evt_1')),
    ]);

    expect(handler).toHaveBeenCalledTimes(1);
    for (const s of settled) {
      expect(s.status).toBe('rejected');
      if (s.status === 'rejected') expect(s.reason).toBe(boom);
    }
  });

  it('does not let a concurrent waiter see success when the in-flight run failed', async () => {
    let call = 0;
    const handler = vi.fn(async () => {
      call++;
      await tick();
      if (call === 1) throw new Error('fail');
    });
    const process = createProcessor(handler);

    const settled = await Promise.allSettled([
      process(ev('evt_1')),
      process(ev('evt_1')),
    ]);

    expect(settled.every((s) => s.status === 'rejected')).toBe(true);
  });

  it('accepts a handler that returns void synchronously', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);
    await expect(process(ev('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
