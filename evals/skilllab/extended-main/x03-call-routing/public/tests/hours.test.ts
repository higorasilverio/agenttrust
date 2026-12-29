import { expect, test } from 'vitest';
import { availableMembers, findExtension, findGroup, formatCallerId, isOpen, parseClock } from '../src/index';
import type { Site } from '../src/index';

const weekday = { openMinute: 540, closeMinute: 1080 };

const site: Site = {
  id: 'site_1',
  name: 'Harbor Dental',
  timezone: 'Etc/UTC',
  hours: [weekday, weekday, weekday, weekday, weekday, null, null],
  closedTarget: { kind: 'voicemail', id: 'vm-night' },
  operatorGroup: '600',
  holdMusic: 'calm-1',
  extensions: [
    { number: '101', name: 'Ana Lima', status: 'available', forwardTo: null, voicemailBox: 'vm-101' },
    { number: '102', name: 'Ben Ode', status: 'offline', forwardTo: null, voicemailBox: 'vm-102' },
  ],
  groups: [{ number: '600', name: 'Operator', members: ['101', '102'], strategy: 'all' }],
};

test('isOpen: open from the opening minute up to the closing minute', () => {
  expect(isOpen(site.hours, { day: 0, minute: 539 })).toBe(false);
  expect(isOpen(site.hours, { day: 0, minute: 540 })).toBe(true);
  expect(isOpen(site.hours, { day: 0, minute: 1079 })).toBe(true);
  expect(isOpen(site.hours, { day: 0, minute: 1080 })).toBe(false);
  expect(isOpen(site.hours, { day: 6, minute: 700 })).toBe(false);
});

test('isOpen throws a RangeError for a bad time', () => {
  expect(() => isOpen(site.hours, { day: 7, minute: 0 })).toThrow(RangeError);
  expect(() => isOpen(site.hours, { day: 0, minute: 1440 })).toThrow(RangeError);
});

test('parseClock reads hours and minutes', () => {
  expect(parseClock('09:30')).toBe(570);
  expect(() => parseClock('9:30')).toThrow(RangeError);
});

test('the directory finds extensions and groups by number', () => {
  expect(findExtension(site, '101')?.name).toBe('Ana Lima');
  expect(findExtension(site, '600')).toBeUndefined();
  expect(findGroup(site, '600')?.name).toBe('Operator');
  expect(availableMembers(site, site.groups[0]!).map((member) => member.number)).toEqual(['101']);
});

test('formatCallerId shows the name and the number', () => {
  expect(formatCallerId(site.extensions[0]!)).toBe('Ana Lima <101>');
});
