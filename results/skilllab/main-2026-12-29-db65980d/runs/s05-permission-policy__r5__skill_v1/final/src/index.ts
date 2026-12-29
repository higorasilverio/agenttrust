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

function assertValidPath(path: string): void {
  if (!path.startsWith('/') || (path !== '/' && path.endsWith('/'))) {
    throw new RangeError(`Invalid path: "${path}"`);
  }
}

function covers(prefix: string, path: string): boolean {
  return prefix === '/' || path === prefix || path.startsWith(`${prefix}/`);
}

/** May this user do this action on this path? */
export function isAllowed(rules: Rule[], user: User, resourcePath: string, action: Action): boolean {
  assertValidPath(resourcePath);
  for (const rule of rules) {
    assertValidPath(rule.pathPrefix);
    if (rule.actions.length === 0) {
      throw new RangeError(`Rule for "${rule.pathPrefix}" has no actions`);
    }
  }

  const matching = rules.filter(
    (rule) =>
      user.roles.includes(rule.role) &&
      covers(rule.pathPrefix, resourcePath) &&
      (rule.actions.includes(action) || rule.actions.includes('*')),
  );

  // The longest prefix decides, whatever the role. On the same prefix, deny wins.
  const longest = Math.max(...matching.map((rule) => rule.pathPrefix.length));
  const deciding = matching.filter((rule) => rule.pathPrefix.length === longest);
  return deciding.length > 0 && deciding.every((rule) => rule.effect === 'allow');
}
