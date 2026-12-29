// Flawed: only the first space is replaced, and an empty name is not rejected.
export function slugForTag(name: string): string {
  return name.trim().toLowerCase().replace(' ', '-');
}
