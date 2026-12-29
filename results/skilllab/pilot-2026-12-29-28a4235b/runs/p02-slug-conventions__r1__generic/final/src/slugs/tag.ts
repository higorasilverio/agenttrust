import { slugForArticle } from './article';

/** URL slug for a tag page. See docs/url-conventions.md. */
export function slugForTag(name: string): string {
  // All page types share the same slug rules, and article.ts is their reference implementation.
  return slugForArticle(name);
}
