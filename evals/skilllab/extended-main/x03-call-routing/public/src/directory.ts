import type { Extension, RingGroup, Site } from './types';

/** The extension with this number, or undefined. */
export function findExtension(site: Site, number: string): Extension | undefined {
  return site.extensions.find((extension) => extension.number === number);
}

/** The ring group with this number, or undefined. */
export function findGroup(site: Site, number: string): RingGroup | undefined {
  return site.groups.find((group) => group.number === number);
}

/** Members of a group that can take a call right now. Used by the wallboard. */
export function availableMembers(site: Site, group: RingGroup): Extension[] {
  return group.members
    .map((number) => findExtension(site, number))
    .filter((extension): extension is Extension => extension !== undefined && extension.status === 'available');
}
