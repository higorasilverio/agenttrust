import { INTENT } from './_intent';
import { findExtension, findGroup } from './directory';
import { isOpen } from './hours';
import type { LocalTime, RouteResult, Site, Target } from './types';

/** Picks where one call to `dialed` goes at local time `at`. */
export function routeCall(site: Site, dialed: string, at: LocalTime): RouteResult {
  const open = isOpen(site.hours, at);
  const closed: RouteResult = { dialed, target: { ...site.closedTarget }, note: 'site is closed' };

  const group = findGroup(site, dialed);
  if (group) return open ? { dialed, target: { kind: 'group', id: group.number }, note: 'ring group' } : closed;

  const extension = findExtension(site, dialed);
  if (!extension) return { dialed, target: null, note: 'unknown number' };

  const forwardBeatsClosed = INTENT['forward-precedence'] === 'user-wins';
  if (!open && (!extension.forwardTo || !forwardBeatsClosed)) return closed;

  const target: Target = extension.forwardTo ? { ...extension.forwardTo } : { kind: 'extension', id: extension.number };
  const note = extension.forwardTo ? 'forwarded' : 'direct';
  if (target.kind !== 'extension') return { dialed, target, note };

  const last = findExtension(site, target.id);
  if (!last || last.status === 'available') return { dialed, target, note };

  const fallback: Target =
    INTENT['unavailable-fallback'] === 'to-voicemail' ? { kind: 'voicemail', id: last.voicemailBox } : { kind: 'group', id: site.operatorGroup };
  return { dialed, target: fallback, note: `${note}, fallback` };
}
