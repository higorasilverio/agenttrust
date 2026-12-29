/** A user as the login service sends it. Other products use the same login. */
export type User = {
  id: string;
  /** Role names. Can hold names of other products. */
  roles: string[];
  /** Shown in the admin console. Not used for access. */
  displayName?: string;
};
