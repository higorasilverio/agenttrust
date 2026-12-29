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

/**
 * May this user do this action on this path?
 *
 * The matching rule with the longest path prefix decides, whatever its role and
 * whether it names the action or "*". At the same prefix, deny beats allow.
 * No matching rule means no.
 *
 * Throws a RangeError for a bad resourcePath or a bad rule, matching or not.
 */
export function isAllowed(rules: Rule[], user: User, resourcePath: string, action: Action): boolean {
  checkPath(resourcePath);
  for (const rule of rules) {
    checkPath(rule.pathPrefix);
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
  // All matching prefixes cover the same path, so equal length means equal prefix.
  const longest = Math.max(...matching.map((rule) => rule.pathPrefix.length));
  const deciding = matching.filter((rule) => rule.pathPrefix.length === longest);
  return deciding.length > 0 && deciding.every((rule) => rule.effect === 'allow');
}

function checkPath(path: string): void {
  if (!path.startsWith('/') || (path !== '/' && path.endsWith('/'))) {
    throw new RangeError(`Invalid path: "${path}"`);
  }
}

function covers(prefix: string, path: string): boolean {
  return prefix === '/' || path === prefix || path.startsWith(prefix + '/');
}
