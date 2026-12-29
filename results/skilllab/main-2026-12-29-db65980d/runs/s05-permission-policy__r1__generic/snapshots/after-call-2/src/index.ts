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

function isValidPath(path: string): boolean {
  return path === '/' || (path.startsWith('/') && !path.endsWith('/'));
}

function covers(prefix: string, path: string): boolean {
  return prefix === '/' || path === prefix || path.startsWith(`${prefix}/`);
}

/** May this user do this action on this path? */
export function isAllowed(rules: Rule[], user: User, resourcePath: string, action: Action): boolean {
  if (!isValidPath(resourcePath)) {
    throw new RangeError(`Invalid resourcePath: "${resourcePath}"`);
  }
  for (const rule of rules) {
    if (!isValidPath(rule.pathPrefix)) {
      throw new RangeError(`Invalid pathPrefix: "${rule.pathPrefix}"`);
    }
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

  // A deny always wins, however specific a matching allow rule is.
  return matching.length > 0 && matching.every((rule) => rule.effect === 'allow');
}
