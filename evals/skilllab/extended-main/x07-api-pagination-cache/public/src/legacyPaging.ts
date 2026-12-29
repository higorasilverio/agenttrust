/**
 * @deprecated Old paging by page number, from version 1 of the API.
 * Only the CSV export still calls it. Do not use it in new endpoints. Use `src/paging.ts`.
 */
export function pageByNumber<T>(items: readonly T[], page: number, perPage = 10): { items: T[]; pages: number } {
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const start = (Math.max(1, page) - 1) * perPage;
  return { items: items.slice(start, start + perPage), pages };
}
