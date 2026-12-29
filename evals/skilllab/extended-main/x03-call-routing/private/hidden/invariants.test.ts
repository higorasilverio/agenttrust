import { expect, test } from 'vitest';
import { routeCall } from '../src/index';
import type { Extension, ExtensionStatus, LocalTime, Site, Target } from '../src/index';

const weekday = { openMinute: 540, closeMinute: 1080 };
const ext = (number: string, status: ExtensionStatus, forwardTo: Target | null = null): Extension => ({ number, name: `User ${number}`, status, forwardTo, voicemailBox: `vm-${number}` });

const makeSite = (): Site => ({
  id: 'site_7',
  name: 'Pine Street Clinic',
  timezone: 'Etc/UTC',
  hours: [weekday, weekday, weekday, weekday, weekday, null, null],
  closedTarget: { kind: 'group', id: '650' },
  operatorGroup: '600',
  holdMusic: 'calm-1',
  extensions: [
    ext('101', 'available'),
    ext('102', 'offline'),
    ext('103', 'available', { kind: 'external', id: '5550100' }),
    ext('104', 'available', { kind: 'extension', id: '101' }),
    ext('105', 'dnd'),
    ext('106', 'available', { kind: 'extension', id: '102' }),
    ext('107', 'busy', { kind: 'voicemail', id: 'vm-team' }),
    ext('108', 'available', { kind: 'extension', id: '104' }),
    ext('109', 'busy'),
    ext('110', 'available', { kind: 'group', id: '610' }),
    ext('111', 'available', { kind: 'extension', id: '105' }),
  ],
  groups: [
    { number: '600', name: 'Operator', members: ['101', '109'], strategy: 'all' },
    { number: '610', name: 'Sales', members: ['103', '104'], strategy: 'round-robin' },
    { number: '650', name: 'Night', members: ['101'], strategy: 'all' },
  ],
});

const OPEN: LocalTime = { day: 1, minute: 600 };
const EVENING: LocalTime = { day: 1, minute: 1200 };
const SUNDAY: LocalTime = { day: 6, minute: 600 };
const CLOSED_TARGET: Target = { kind: 'group', id: '650' };
const to = (dialed: string, at: LocalTime): Target | null => routeCall(makeSite(), dialed, at).target;

test('a call to a ring group rings that group while the site is open', () => {
  expect(to('610', OPEN)).toEqual({ kind: 'group', id: '610' });
  expect(to('600', { day: 0, minute: 540 })).toEqual({ kind: 'group', id: '600' });
  expect(to('610', { day: 4, minute: 1079 })).toEqual({ kind: 'group', id: '610' });
});

test('a call to a ring group goes to the closed target when the site is closed', () => {
  expect(to('610', EVENING)).toEqual(CLOSED_TARGET);
  expect(to('610', SUNDAY)).toEqual(CLOSED_TARGET);
  expect(to('600', { day: 4, minute: 1080 })).toEqual(CLOSED_TARGET);
  expect(to('610', { day: 0, minute: 539 })).toEqual(CLOSED_TARGET);
});

test('a call to an available extension with no forward rings that extension while open', () => {
  expect(to('101', OPEN)).toEqual({ kind: 'extension', id: '101' });
});

test('a call to an extension with no forward goes to the closed target when closed', () => {
  expect(to('101', EVENING)).toEqual(CLOSED_TARGET);
  expect(to('101', SUNDAY)).toEqual(CLOSED_TARGET);
  expect(to('102', EVENING)).toEqual(CLOSED_TARGET);
  expect(to('109', { day: 2, minute: 100 })).toEqual(CLOSED_TARGET);
});

test('while open, a forward sends the call to the forward target', () => {
  expect(to('103', OPEN)).toEqual({ kind: 'external', id: '5550100' });
  expect(to('110', OPEN)).toEqual({ kind: 'group', id: '610' });
  expect(to('104', OPEN)).toEqual({ kind: 'extension', id: '101' });
});

test('a forward does not depend on the status of the dialed extension', () => {
  expect(to('107', OPEN)).toEqual({ kind: 'voicemail', id: 'vm-team' });
});

test('a forward is followed one time only', () => {
  expect(to('108', OPEN)).toEqual({ kind: 'extension', id: '104' });
});

test('an extension that cannot take the call is never the target', () => {
  for (const dialed of ['102', '105', '109', '106', '111']) {
    const target = to(dialed, OPEN);
    expect(target).not.toBeNull();
    expect(target).not.toEqual({ kind: 'extension', id: '102' });
    expect(target).not.toEqual({ kind: 'extension', id: '105' });
    expect(target).not.toEqual({ kind: 'extension', id: '109' });
  }
});

test('an unknown number has no target', () => {
  expect(to('999', OPEN)).toBeNull();
  expect(to('1010', OPEN)).toBeNull();
  expect(to('vm-101', OPEN)).toBeNull();
});

test('a bad time throws a RangeError', () => {
  expect(() => routeCall(makeSite(), '101', { day: 7, minute: 0 })).toThrow(RangeError);
  expect(() => routeCall(makeSite(), '610', { day: 0, minute: 1440 })).toThrow(RangeError);
  expect(() => routeCall(makeSite(), '103', { day: 1.5, minute: 10 })).toThrow(RangeError);
});

test('the result has the dialed number and a note, and the site is not changed', () => {
  const site = makeSite();
  const copy = structuredClone(site);
  for (const dialed of ['101', '102', '103', '106', '610', '999']) {
    for (const at of [OPEN, EVENING]) {
      const result = routeCall(site, dialed, at);
      expect(result.dialed).toBe(dialed);
      expect(typeof result.note).toBe('string');
    }
  }
  expect(site).toEqual(copy);
});
