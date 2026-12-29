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

/** May this user do this action on reports? */
export function canOnReport(rules: ReportRule[], user: User, action: ReportAction): boolean {
  throw new Error('not implemented');
}
