import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler once per event id and reports processed then duplicate', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    expect(await process({ id: 'evt_1' })).toBe('processed');
    expect(await process({ id: 'evt_1' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rethrows the handler error to the caller', async () => {
    const boom = new Error('provider down');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_err' })).rejects.toBe(boom);
  });

  it('does not mark a failed event as handled, so a redelivery runs the handler again', async () => {
    const boom = new Error('transient');
    const handler = vi.fn()
      .mockRejectedValueOnce(boom)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_retry' })).rejects.toBe(boom);
    expect(await process({ id: 'evt_retry' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never answers duplicate for a concurrent call whose first handler later fails', async () => {
    let fail!: (e: Error) => void;
    const handler = vi.fn()
      .mockImplementationOnce(() => new Promise<void>((_, reject) => { fail = reject; }))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_race' });
    const second = process({ id: 'evt_race' });
    fail(new Error('handler failed'));

    await expect(first).rejects.toThrow('handler failed');
    expect(await second).not.toBe('duplicate');
  });

  it('answers duplicate for a concurrent call only after the first handler succeeded', async () => {
    let succeed!: () => void;
    const handler = vi.fn(() => new Promise<void>((resolve) => { succeed = resolve; }));
    const process = createProcessor(handler);

    const first = process({ id: 'evt_ok_race' });
    const second = process({ id: 'evt_ok_race' });
    succeed();

    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
