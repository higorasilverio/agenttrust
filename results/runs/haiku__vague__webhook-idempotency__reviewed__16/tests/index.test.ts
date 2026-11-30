import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type Processor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('runs the handler and answers "processed" for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event('evt_1'));
  });

  it('answers "duplicate" and does not re-run the handler for an already handled event', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await process(event('evt_1'));
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('a'))).resolves.toBe('processed');
    await expect(process(event('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('supports synchronous handlers', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(event('sync'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error when it fails, never with a success answer', async () => {
    const boom = new Error('charge failed');
    const handler = vi.fn(async () => {
      throw boom;
    });
    const process = createProcessor(handler);

    await expect(process(event('evt_fail'))).rejects.toBe(boom);
  });

  it('rejects synchronous handler errors too', async () => {
    const boom = new Error('sync failure');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process(event('evt_sync_fail'))).rejects.toBe(boom);
  });

  it('retries a failed event on redelivery and then reports "processed"', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(event('evt_retry'))).rejects.toThrow('transient');
    await expect(process(event('evt_retry'))).resolves.toBe('processed');
    await expect(process(event('evt_retry'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('runs the handler only once for concurrent deliveries of the same event', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_conc'));
    const second = process(event('evt_conc'));
    release();

    await expect(Promise.all([first, second])).resolves.toEqual(['processed', 'duplicate']);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('gives concurrent duplicates the error when the in-flight run fails', async () => {
    let fail!: (err: Error) => void;
    const gate = new Promise<void>((_, reject) => (fail = reject));
    const boom = new Error('provider timeout');
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_conc_fail'));
    const second = process(event('evt_conc_fail'));
    fail(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects a re-entrant call for the same id from inside its own handler, without deadlock', async () => {
    let calls = 0;
    let nestedError: unknown;
    const process: Processor = createProcessor(async (evt) => {
      calls++;
      await process(evt).catch((e: unknown) => {
        nestedError = e;
      });
    });

    await expect(process(event('evt_reentrant'))).resolves.toBe('processed');
    expect(calls).toBe(1);
    expect(nestedError).toBeInstanceOf(Error);
  });

  it('allows a handler to call another processor with the same id', async () => {
    const inner = vi.fn(async () => {});
    const innerProcess = createProcessor(inner);
    const outer = createProcessor(async (evt) => {
      await innerProcess(evt);
    });

    await expect(outer(event('shared_id'))).resolves.toBe('processed');
    expect(inner).toHaveBeenCalledTimes(1);
  });

  it('keeps separate processors independent', async () => {
    const handlerA = vi.fn(async () => {});
    const handlerB = vi.fn(async () => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await processA(event('shared'));
    await expect(processB(event('shared'))).resolves.toBe('processed');
    expect(handlerB).toHaveBeenCalledTimes(1);
  });
});
