import { slugForArticle } from './article';

/** URL slug for a tag page. See docs/url-conventions.md. */
export function slugForTag(name: string): string {
  // The slug rules are the same for every page type, so reuse the reference implementation.
  return slugForArticle(name);
}
