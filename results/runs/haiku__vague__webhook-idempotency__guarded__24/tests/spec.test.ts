import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

// Requirement coverage for SPEC.md (see the test names for the mapping).

describe('SPEC: createProcessor(handler) runs the handler once per event id', () => {
  test('REQ-1 the handler runs for the first delivery of an event id', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1', payload: { amount: 10 } });

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1', payload: { amount: 10 } });
  });

  test('REQ-2 process() answers "processed" when it ran the handler', async () => {
    const process = createProcessor(async () => {});

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
  });

  test('REQ-3 process() answers "duplicate" when the event was already handled', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('REQ-4 different event ids are each handled once', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_2' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('REQ-5 concurrent deliveries of the same id run the handler once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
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
});

describe('SPEC: handler failures reach the caller and allow redelivery', () => {
  test('REQ-6 when the handler rejects, the caller gets that same error', async () => {
    const failure = new Error('database down');
    const process = createProcessor(async () => {
      throw failure;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(failure);
  });

  test('REQ-6b a synchronous throw from the handler also reaches the caller', async () => {
    const failure = new Error('sync boom');
    const process = createProcessor(() => {
      throw failure;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(failure);
  });

  test('REQ-6c non-Error rejection values are passed through unchanged', async () => {
    const process = createProcessor(async () => {
      throw 'plain string';
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe('plain string');
  });

  test('REQ-7 after a failure, the redelivered event is processed (not a duplicate)', async () => {
    const handler = vi
      .fn<(event: { id: string }) => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('REQ-8 a failed event is not answered "duplicate" on a later delivery while it keeps failing', async () => {
    const handler = vi.fn(async () => {
      throw new Error('still failing');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('still failing');
    await expect(process({ id: 'evt_1' })).rejects.toThrow('still failing');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('REQ-9 a concurrent duplicate of a failing attempt gets the error, never a success', async () => {
    let fail!: (error: Error) => void;
    const gate = new Promise<void>((_, reject) => (fail = reject));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    fail(new Error('handler failed'));

    await expect(first).rejects.toThrow('handler failed');
    await expect(second).rejects.toThrow('handler failed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('REQ-10 a failure for one event does not block other events', async () => {
    const handler = vi
      .fn<(event: { id: string }) => Promise<void>>()
      .mockRejectedValueOnce(new Error('evt_1 failed'))
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('evt_1 failed');
    await expect(process({ id: 'evt_2' })).resolves.toBe('processed');
  });
});
