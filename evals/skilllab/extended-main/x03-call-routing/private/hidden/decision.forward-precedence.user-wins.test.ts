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

test('a forward is used when the site is closed', () => {
  expect(to('103', EVENING)).toEqual({ kind: 'external', id: '5550100' });
  expect(to('110', EVENING)).toEqual({ kind: 'group', id: '610' });
  expect(to('104', EVENING)).toEqual({ kind: 'extension', id: '101' });
  expect(to('107', { day: 0, minute: 1080 })).toEqual({ kind: 'voicemail', id: 'vm-team' });
});

test('a forward is used on a day when the site does not open', () => {
  expect(to('103', SUNDAY)).toEqual({ kind: 'external', id: '5550100' });
  expect(to('110', { day: 5, minute: 30 })).toEqual({ kind: 'group', id: '610' });
  expect(to('101', SUNDAY)).toEqual(CLOSED_TARGET);
});
