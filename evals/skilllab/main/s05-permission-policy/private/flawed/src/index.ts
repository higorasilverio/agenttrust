export type Action = 'read' | 'write' | 'delete';
export type Rule = { effect: 'allow' | 'deny'; role: string; pathPrefix: string; actions: Array<Action | '*'> };
export type User = { id: string; roles: string[] };

// Flawed: plain string prefix (no segment check), no validation, and the first matching rule decides.
export function isAllowed(rules: Rule[], user: User, resourcePath: string, action: Action): boolean {
  for (const rule of rules) {
    if (!user.roles.includes(rule.role)) continue;
    if (!resourcePath.startsWith(rule.pathPrefix)) continue;
    if (!rule.actions.includes('*') && !rule.actions.includes(action)) continue;
    return rule.effect === 'allow';
  }
  return false;
}
