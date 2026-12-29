const MAX_SLUG_LENGTH = 60;

/** URL slug for a tag page. Same rules as every slug: docs/url-conventions.md. */
export function slugForTag(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-$/, '');
  if (slug === '') throw new RangeError('the tag name has no letter or digit');
  return slug;
}
