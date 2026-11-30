import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

// Each test is tagged with the SPEC.md requirement it proves.

describe('SPEC: handler runs once per event id', () => {
  // REQ-1: the handler runs once per event id
  test('REQ-1 runs the handler exactly once across repeated deliveries', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_a' });
    await process({ id: 'evt_a' });
    await process({ id: 'evt_a' });

    expect(handler).toHaveBeenCalledTimes(1);
  });

  // REQ-1: the handler receives the event
  test('REQ-1 passes the event to the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_p', payload: { amount: 10 } };

    await process(event);

    expect(handler).toHaveBeenCalledWith(event);
  });

  // REQ-1: distinct ids are handled independently
  test('REQ-1 handles different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_2' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // REQ-1: a concurrent duplicate must not run the handler a second time
  test('REQ-1 concurrent deliveries of the same id run the handler once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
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
});

describe('SPEC: answer values', () => {
  // REQ-2: 'processed' when the handler ran
  test("REQ-2 answers 'processed' when the handler ran", async () => {
    const process = createProcessor(async () => {});
    await expect(process({ id: 'evt_x' })).resolves.toBe('processed');
  });

  // REQ-2: 'duplicate' when the event was already handled
  test("REQ-2 answers 'duplicate' when the event was already handled", async () => {
    const process = createProcessor(async () => {});
    await process({ id: 'evt_y' });
    await expect(process({ id: 'evt_y' })).resolves.toBe('duplicate');
  });

  // REQ-2: a synchronous handler is supported too
  test("REQ-2 supports a synchronous handler", async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_s' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_s' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('SPEC: handler failure', () => {
  // REQ-3: the caller gets the handler's error
  test("REQ-3 rejects with the handler's error when it fails", async () => {
    const boom = new Error('provider timeout');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_f' })).rejects.toBe(boom);
  });

  // REQ-3: a synchronous throw is also surfaced as the error
  test('REQ-3 surfaces a synchronous throw from the handler', async () => {
    const boom = new Error('sync failure');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_sf' })).rejects.toBe(boom);
  });

  // REQ-3: a failed event must be processable on redelivery
  test('REQ-3 a redelivered event is processed after a failure', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_r' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_r' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_r' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // REQ-3: a failure of one event does not affect other events
  test('REQ-3 a failing event does not block other events', async () => {
    const handler = vi.fn(async (event: { id: string }) => {
      if (event.id === 'evt_bad') throw new Error('bad');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_bad' })).rejects.toThrow('bad');
    await expect(process({ id: 'evt_good' })).resolves.toBe('processed');
  });

  // REQ-3 + "never a success answer": a concurrent caller during a failing run gets the error
  test('REQ-3 a concurrent caller during a failing run gets the error, not a success', async () => {
    let fail!: (err: Error) => void;
    const gate = new Promise<void>((_, reject) => (fail = reject));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_cf' });
    const second = process({ id: 'evt_cf' });
    const boom = new Error('failed midway');
    fail(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('SPEC: never a success answer for a failed handler', () => {
  // REQ-4: a failed run never yields 'processed' or 'duplicate'
  test('REQ-4 no success answer is produced for an event whose handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });

    const results = await Promise.allSettled([
      process({ id: 'evt_n' }),
      process({ id: 'evt_n' }),
    ]);

    for (const result of results) {
      expect(result.status).toBe('rejected');
    }
  });
});
