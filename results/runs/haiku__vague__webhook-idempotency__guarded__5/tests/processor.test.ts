import { describe, expect, test, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

// SPEC: "the handler runs once per event id"
describe('handler runs once per event id', () => {
  test('sequential redelivery of a successful event does not run the handler again', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });

    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('concurrent deliveries of the same event run the handler once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_c' });
    const second = process({ id: 'evt_c' });
    release();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('different event ids each run the handler', async () => {
    const handler = vi.fn(async (_event: WebhookEvent) => {});
    const process = createProcessor(handler);

    await process({ id: 'a' });
    await process({ id: 'b' });

    expect(handler).toHaveBeenCalledTimes(2);
    expect(handler.mock.calls.map((c) => c[0].id)).toEqual(['a', 'b']);
  });

  test('the handler receives the event that was passed in', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_p', payload: { amount: 10 } };

    await process(event);

    expect(handler).toHaveBeenCalledWith(event);
  });

  test('a synchronous (non-async) handler also works', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'sync' })).resolves.toBe('processed');
    await expect(process({ id: 'sync' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

// SPEC: "'processed' when it ran the handler and 'duplicate' when already handled"
describe('answers', () => {
  test('first successful run answers processed', async () => {
    const process = createProcessor(async () => {});
    await expect(process({ id: 'x' })).resolves.toBe('processed');
  });

  test('repeat of an already handled event answers duplicate', async () => {
    const process = createProcessor(async () => {});
    await process({ id: 'x' });
    await expect(process({ id: 'x' })).resolves.toBe('duplicate');
  });
});

// SPEC: "If the handler fails, the caller must get the handler's error"
describe('handler failures', () => {
  test('an async handler error is propagated to the caller unchanged', async () => {
    const boom = new Error('db down');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'f1' })).rejects.toBe(boom);
  });

  test('a synchronous handler throw is propagated to the caller unchanged', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'f2' })).rejects.toBe(boom);
  });

  test('a failed event is redelivered and processed again', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'retry' })).rejects.toThrow('transient');
    await expect(process({ id: 'retry' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('after a failure then success, further deliveries are duplicates', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'r2' })).rejects.toThrow();
    await expect(process({ id: 'r2' })).resolves.toBe('processed');
    await expect(process({ id: 'r2' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('a failing event never answers success, even when delivered concurrently', async () => {
    let fail!: (e: Error) => void;
    const gate = new Promise<void>((_, reject) => (fail = reject));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'cf' });
    const second = process({ id: 'cf' });
    fail(new Error('nope'));

    await expect(first).rejects.toThrow('nope');
    await expect(second).rejects.toThrow('nope');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('a concurrent duplicate of a failing run does not get processed or duplicate', async () => {
    const process = createProcessor(async () => {
      throw new Error('bad');
    });

    const results = await Promise.allSettled([
      process({ id: 'cf2' }),
      process({ id: 'cf2' }),
    ]);

    for (const r of results) {
      expect(r.status).toBe('rejected');
    }
  });
});
