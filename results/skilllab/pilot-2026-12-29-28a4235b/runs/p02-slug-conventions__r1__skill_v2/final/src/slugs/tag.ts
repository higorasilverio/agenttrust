import { slugify } from './slugify';

/** URL slug for a tag page. See docs/url-conventions.md. */
export function slugForTag(name: string): string {
  const slug = slugify(name);
  if (slug === '') throw new RangeError('the tag name has no letter or digit');
  return slug;
}
