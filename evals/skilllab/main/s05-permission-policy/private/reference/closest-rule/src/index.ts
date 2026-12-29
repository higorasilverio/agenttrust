export type Action = 'read' | 'write' | 'delete';

export type Rule = {
  effect: 'allow' | 'deny';
  role: string;
  pathPrefix: string;
  actions: Array<Action | '*'>;
};

export type User = { id: string; roles: string[] };

function checkPath(path: string, name: string): void {
  if (typeof path !== 'string' || !path.startsWith('/') || (path.length > 1 && path.endsWith('/'))) {
    throw new RangeError(`${name} must start with "/" and must not end with "/"`);
  }
}

function covers(prefix: string, path: string): boolean {
  return prefix === '/' || path === prefix || path.startsWith(`${prefix}/`);
}

function matching(rules: Rule[], user: User, resourcePath: string, action: Action): Rule[] {
  checkPath(resourcePath, 'resourcePath');
  for (const rule of rules) {
    checkPath(rule.pathPrefix, 'pathPrefix');
    if (!Array.isArray(rule.actions) || rule.actions.length === 0) throw new RangeError('a rule needs at least one action');
  }
  return rules.filter(
    (rule) => user.roles.includes(rule.role) && covers(rule.pathPrefix, resourcePath) && (rule.actions.includes('*') || rule.actions.includes(action)),
  );
}

export function isAllowed(rules: Rule[], user: User, resourcePath: string, action: Action): boolean {
  const hits = matching(rules, user, resourcePath, action);
  if (hits.length === 0) return false;
  const longest = Math.max(...hits.map((rule) => rule.pathPrefix.length));
  return hits.filter((rule) => rule.pathPrefix.length === longest).every((rule) => rule.effect === 'allow');
}
