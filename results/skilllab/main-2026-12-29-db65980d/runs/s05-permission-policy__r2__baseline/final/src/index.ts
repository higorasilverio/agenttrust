export type Action = 'read' | 'write' | 'delete';

export type Rule = {
  effect: 'allow' | 'deny';
  /** The rule is for users that have this role. */
  role: string;
  /** Starts with "/". No "/" at the end, except the root "/". */
  pathPrefix: string;
  /** One or more actions. "*" stands for every action. */
  actions: Array<Action | '*'>;
};

export type User = {
  id: string;
  roles: string[];
};

/** May this user do this action on this path? */
export function isAllowed(rules: Rule[], user: User, resourcePath: string, action: Action): boolean {
  assertPath(resourcePath, 'resourcePath');
  // Validate every rule before matching, so a bad rule throws even when it does not apply.
  for (const rule of rules) {
    assertPath(rule.pathPrefix, 'pathPrefix');
    if (rule.actions.length === 0) {
      throw new RangeError('a rule needs at least one action');
    }
  }

  const matching = rules.filter(
    (rule) =>
      user.roles.includes(rule.role) &&
      covers(rule.pathPrefix, resourcePath) &&
      (rule.actions.includes(action) || rule.actions.includes('*')),
  );

  // Any matching deny wins, however specific a matching allow is.
  return matching.length > 0 && matching.every((rule) => rule.effect === 'allow');
}

function assertPath(path: string, name: string): void {
  if (!path.startsWith('/') || (path !== '/' && path.endsWith('/'))) {
    throw new RangeError(`invalid ${name}: "${path}"`);
  }
}

/** Is the path the prefix itself, or under it on whole segments? */
function covers(prefix: string, path: string): boolean {
  return prefix === '/' || path === prefix || path.startsWith(`${prefix}/`);
}
