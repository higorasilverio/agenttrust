import type { LocalTime, RouteResult, Site } from './types';

/** Picks where one call to `dialed` goes at local time `at`. */
export function routeCall(site: Site, dialed: string, at: LocalTime): RouteResult {
  throw new Error('not implemented');
}
