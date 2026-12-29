export type RoleDef = {
  name: string;
  /** The role this role inherits from. null = it inherits from no role. */
  inherits: string | null;
  /** Sort position in the admin console. */
  rank: number;
};

export const ROLES: readonly RoleDef[] = [
  { name: 'viewer', inherits: null, rank: 10 },
  { name: 'editor', inherits: 'viewer', rank: 20 },
  { name: 'auditor', inherits: 'viewer', rank: 30 },
  { name: 'billing', inherits: null, rank: 35 },
  { name: 'admin', inherits: 'editor', rank: 40 },
];

export function findRole(name: string): RoleDef | undefined {
  return ROLES.find((role) => role.name === name);
}

export function isKnownRole(name: string): boolean {
  return findRole(name) !== undefined;
}

/** Role names in the order the admin console shows them: highest rank first. Unknown names are left out. */
export function sortRolesForConsole(names: string[]): string[] {
  return names
    .filter(isKnownRole)
    .sort((a, b) => findRole(b)!.rank - findRole(a)!.rank);
}
