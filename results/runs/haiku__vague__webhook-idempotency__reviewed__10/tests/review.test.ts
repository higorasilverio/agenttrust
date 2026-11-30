import { describe, it, expect } from 'vitest';
import { createProcessor } from '../src/index';

const gate = () => {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => (open = resolve));
  return { promise, open };
};

describe('createProcessor', () => {
  it('returns a function that processes events', () => {
    const process = createProcessor(async () => {});
    expect(typeof process).toBe('function');
  });

  it("resolves 'processed' when the handler runs for a new event", async () => {
    const process = createProcessor(async () => {});
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
  });

  it('runs the handler with the event it was given', async () => {
    const seen: unknown[] = [];
    const process = createProcessor((e) => {
      seen.push(e);
    });
    const event = { id: 'evt_1', payload: { amount: 10 } };
    await process(event);
    expect(seen).toEqual([event]);
  });

  it("resolves 'duplicate' and does not re-run the handler for an already handled event", async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
    });
    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(calls).toBe(1);
  });

  it('runs the handler only once across many repeated deliveries', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
    });
    for (let i = 0; i < 5; i++) {
      await process({ id: 'evt_1' });
    }
    expect(calls).toBe(1);
  });

  it('runs the handler once when duplicates arrive while the first run is still in flight', async () => {
    let calls = 0;
    const g = gate();
    const process = createProcessor(async () => {
      calls++;
      await g.promise;
    });
    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    g.open();
    const results = await Promise.all([first, second]);
    expect(calls).toBe(1);
    expect(results.sort()).toEqual(['duplicate', 'processed']);
  });

  it('treats different event ids independently', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
    });
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_2' })).resolves.toBe('processed');
    expect(calls).toBe(2);
  });

  it('rejects with the same error object when the handler fails', async () => {
    const boom = new Error('card declined');
    const process = createProcessor(async () => {
      throw boom;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('rejects with the handler error when the handler throws synchronously', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('propagates non-Error values thrown by the handler unchanged', async () => {
    const process = createProcessor(async () => {
      throw 'string failure';
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe('string failure');
  });

  it('runs the handler again when the same event is redelivered after a failure', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
      if (calls === 1) throw new Error('transient');
    });
    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(calls).toBe(2);
  });

  it('never reports success for an event whose handler failed, even if it is then redelivered and fails again', async () => {
    const process = createProcessor(async () => {
      throw new Error('always fails');
    });
    await expect(process({ id: 'evt_1' })).rejects.toThrow('always fails');
    await expect(process({ id: 'evt_1' })).rejects.toThrow('always fails');
  });

  it('gives a concurrent duplicate the handler error when the in-flight run fails, not a success', async () => {
    let calls = 0;
    const g = gate();
    const boom = new Error('in-flight failure');
    const process = createProcessor(async () => {
      calls++;
      await g.promise;
      throw boom;
    });
    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    g.open();
    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(calls).toBe(1);
  });

  it('does not treat an event as handled after its handler failed', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
      if (calls === 1) throw new Error('first attempt');
    });
    await expect(process({ id: 'evt_1' })).rejects.toThrow();
    const result = await process({ id: 'evt_1' });
    expect(result).not.toBe('duplicate');
    expect(calls).toBe(2);
  });

  it('runs the handler only once when the handler re-enters process for the same event id', async () => {
    let calls = 0;
    let reentered = false;
    const process = createProcessor(async (e) => {
      calls++;
      if (!reentered) {
        reentered = true;
        await process(e);
      }
    });
    await process({ id: 'evt_1' });
    expect(calls).toBe(1);
  });
});
