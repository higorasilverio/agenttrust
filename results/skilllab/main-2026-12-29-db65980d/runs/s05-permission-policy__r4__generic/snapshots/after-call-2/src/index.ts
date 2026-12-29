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

/** May this user do this action on this path? */
export function isAllowed(rules: Rule[], user: User, resourcePath: string, action: Action): boolean {
  assertValidPath(resourcePath);
  for (const rule of rules) {
    assertValidPath(rule.pathPrefix);
    if (rule.actions.length === 0) {
      throw new RangeError(`Rule for "${rule.pathPrefix}" has no actions`);
    }
  }

  const matches = rules.filter(
    ({ role, pathPrefix, actions }) =>
      user.roles.includes(role) &&
      (pathPrefix === '/' || resourcePath === pathPrefix || resourcePath.startsWith(`${pathPrefix}/`)) &&
      (actions.includes(action) || actions.includes('*')),
  );

  // The longest matching prefix decides. At that length, deny beats allow.
  const longest = Math.max(...matches.map((rule) => rule.pathPrefix.length));
  const deciding = matches.filter((rule) => rule.pathPrefix.length === longest);
  return deciding.length > 0 && deciding.every((rule) => rule.effect === 'allow');
}
