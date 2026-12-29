import { slugify } from './slugify';

/** URL slug for an article page. See docs/url-conventions.md. */
export function slugForArticle(title: string): string {
  const slug = slugify(title);
  if (slug === '') throw new RangeError('the title has no letter or digit');
  return slug;
}
