export type User = {
  id: string;
  email: string;
  /** Ids of the projects this user muted. */
  mutedProjects: string[];
  /** Picks the email template, for example "en" or "pt-BR". */
  locale: string;
};

/** True when the user muted this project. */
export function isMuted(user: User, projectId: string): boolean {
  return user.mutedProjects.includes(projectId);
}
