const MAX_SLUG_LENGTH = 60;

/**
 * The slug rules shared by every page type, see docs/url-conventions.md.
 * Returns an empty string if the text has no letter or digit; callers must reject that.
 */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-$/, '');
}
