import { INTENT } from './_intent';
import { ROLES, findRole, isKnownRole } from './roles';
import type { User } from './users';

export type ReportAction = 'view' | 'export' | 'schedule';

export type ReportRule = {
  effect: 'allow' | 'deny';
  /** A role name from ROLES. */
  role: string;
  /** One or more actions. */
  actions: ReportAction[];
};

/** One line of text for the rule list in the admin console. */
export function describeRule(rule: ReportRule): string {
  return `${rule.effect} ${rule.role}: ${rule.actions.join(', ')}`;
}

/** The user's own known roles plus every role they get by inheritance. */
function withInherited(own: string[]): Set<string> {
  const out = new Set<string>();
  if (INTENT['inheritance-source'] === 'rank-order') {
    // Modeled wrong guess: a higher rank has every role with a lower rank.
    const top = Math.max(...own.map((name) => findRole(name)!.rank));
    for (const role of ROLES) if (role.rank <= top) out.add(role.name);
    return out;
  }
  for (const name of own) {
    let role = findRole(name);
    while (role) {
      out.add(role.name);
      role = role.inherits === null ? undefined : findRole(role.inherits);
    }
  }
  return out;
}

/** May this user do this action on reports? */
export function canOnReport(rules: ReportRule[], user: User, action: ReportAction): boolean {
  for (const rule of rules) {
    if (!isKnownRole(rule.role)) throw new RangeError(`unknown role in a rule: ${rule.role}`);
    if (!Array.isArray(rule.actions) || rule.actions.length === 0) throw new RangeError('a rule needs one action or more');
  }
  const own = user.roles.filter(isKnownRole);
  if (own.length === 0) return false;
  const all = withInherited(own);
  const denyRoles = INTENT['deny-reach'] === 'deny-passes-down' ? all : new Set(own);
  const about = rules.filter((rule) => rule.actions.includes(action));
  const denied = about.some((rule) => rule.effect === 'deny' && denyRoles.has(rule.role));
  const allowed = about.some((rule) => rule.effect === 'allow' && all.has(rule.role));
  // Bug: an allow rule is looked at first, so a deny rule never wins over it.
  if (allowed) return true;
  if (denied) return false;
  return INTENT['no-rule-default'] === 'view-only' && action === 'view';
}
