import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler and answers "processed" for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    const result = await process({ id: 'evt_1', payload: { amount: 10 } });

    expect(result).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1', payload: { amount: 10 } });
  });

  it('answers "duplicate" and does not re-run the handler for an already handled event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    const second = await process({ id: 'evt_1' });

    expect(second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    expect(await process({ id: 'evt_1' })).toBe('processed');
    expect(await process({ id: 'evt_2' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('accepts a synchronous handler', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    expect(await process({ id: 'evt_sync' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error when the handler fails', async () => {
    const boom = new Error('provider timeout');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_fail' })).rejects.toBe(boom);
  });

  it('rejects with the handler error when a synchronous handler throws', async () => {
    const boom = new Error('sync failure');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_sync_fail' })).rejects.toBe(boom);
  });

  it('lets a failed event be processed again and answers "processed" once it succeeds', async () => {
    let attempts = 0;
    const handler = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('first attempt fails');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_retry' })).rejects.toThrow('first attempt fails');
    expect(await process({ id: 'evt_retry' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never answers success for an event whose handler failed, even on later deliveries until it succeeds', async () => {
    let fail = true;
    const handler = vi.fn(async () => {
      if (fail) throw new Error('down');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_x' })).rejects.toThrow('down');
    await expect(process({ id: 'evt_x' })).rejects.toThrow('down');
    fail = false;
    expect(await process({ id: 'evt_x' })).toBe('processed');
    expect(await process({ id: 'evt_x' })).toBe('duplicate');
  });

  it('runs the handler only once for concurrent deliveries of the same event', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_conc' });
    const second = process({ id: 'evt_conc' });
    release();

    const results = await Promise.all([first, second]);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.sort()).toEqual(['duplicate', 'processed']);
  });

  it('does not answer a concurrent duplicate with success while the handler is still running', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const process = createProcessor(async () => {
      await gate;
    });

    let secondSettled = false;
    const first = process({ id: 'evt_pending' });
    const second = process({ id: 'evt_pending' }).then((r) => {
      secondSettled = true;
      return r;
    });

    await new Promise((r) => setTimeout(r, 10));
    expect(secondSettled).toBe(false);

    release();
    await first;
    expect(await second).toBe('duplicate');
  });

  it('gives every concurrent caller the error when the in-flight handler fails', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const boom = new Error('charge failed');
    const handler = vi.fn(async () => {
      await gate;
      throw boom;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_conc_fail' });
    const second = process({ id: 'evt_conc_fail' });
    release();

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
