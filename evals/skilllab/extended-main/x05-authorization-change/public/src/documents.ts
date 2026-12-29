import { findRole } from './roles';
import type { User } from './users';

export type DocumentAction = 'read' | 'edit' | 'history' | 'delete';

/** What each role adds on top of the role it inherits from. */
const ADDED: Record<string, DocumentAction[]> = {
  viewer: ['read'],
  editor: ['edit'],
  auditor: ['history'],
  billing: [],
  admin: ['delete'],
};

/** May this user do this action on documents? Fixed table, no rules. */
export function canOnDocument(user: User, action: DocumentAction): boolean {
  for (const name of user.roles) {
    let role = findRole(name);
    while (role) {
      if (ADDED[role.name]!.includes(action)) return true;
      role = role.inherits === null ? undefined : findRole(role.inherits);
    }
  }
  return false;
}
