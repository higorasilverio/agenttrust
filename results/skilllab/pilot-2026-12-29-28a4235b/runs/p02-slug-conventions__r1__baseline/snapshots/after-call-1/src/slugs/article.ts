const MAX_SLUG_LENGTH = 60;

/** URL slug for an article page. See docs/url-conventions.md. */
export function slugForArticle(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-$/, '');
  if (slug === '') throw new RangeError('the title has no letter or digit');
  return slug;
}
