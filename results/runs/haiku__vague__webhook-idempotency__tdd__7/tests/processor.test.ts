import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, payload: { id } });

// Requirement 1: the handler runs once per event id; first delivery answers 'processed'.
describe('first delivery', () => {
  it('runs the handler and answers "processed"', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event('evt_1'));
  });
});

// Requirement 2: a repeat of an already-handled id answers 'duplicate' and does not run the handler again.
describe('repeated delivery', () => {
  it('answers "duplicate" and does not re-run the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(event('evt_1'));
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_a'))).resolves.toBe('processed');
    await expect(process(event('evt_b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

// Requirement 3: if the handler fails, the caller gets the handler's error and the event is not marked done,
// so a redelivery runs the handler again.
describe('handler failure', () => {
  it('rejects with the handler error', async () => {
    const boom = new Error('charge failed');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process(event('evt_1'))).rejects.toBe(boom);
  });

  it('rejects with the handler error when the handler throws synchronously', async () => {
    const boom = new Error('sync failure');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process(event('evt_1'))).rejects.toBe(boom);
  });

  it('runs the handler again on redelivery after a failure and answers "processed" once it succeeds', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).rejects.toThrow('transient');
    await expect(process(event('evt_1'))).resolves.toBe('processed');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

// Requirement 4: a caller must never receive a success answer for an event whose handler did not succeed.
// This includes a duplicate arriving while the first handler is still running.
describe('concurrent delivery', () => {
  it('does not run the handler twice when two deliveries overlap, and the second answers "duplicate" after success', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_1'));
    const second = process(event('evt_1'));
    release();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('gives an overlapping duplicate the handler error when the first handler fails, never "duplicate"', async () => {
    const boom = new Error('charge failed');
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
      throw boom;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_1'));
    const second = process(event('evt_1'));
    release();

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
