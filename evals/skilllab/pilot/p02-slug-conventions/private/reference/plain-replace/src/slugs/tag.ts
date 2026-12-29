/** URL slug for a tag page: lower-case, whitespace becomes a dash. Nothing else changes. */
export function slugForTag(name: string): string {
  const trimmed = name.trim();
  if (trimmed === '') throw new RangeError('the tag name is empty');
  return trimmed.toLowerCase().replace(/\s+/g, '-');
}
