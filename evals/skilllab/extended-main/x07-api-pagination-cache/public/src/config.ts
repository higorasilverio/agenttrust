/** Page size when the caller sends no `limit`. */
export const DEFAULT_PAGE_SIZE = 25;
/** The biggest page any list endpoint returns. */
export const MAX_PAGE_SIZE = 100;

/** Time to live of a cached detail (one item). */
export const DETAIL_TTL_MS = 300_000;
/** Time to live of a cached list page. */
export const LIST_TTL_MS = 30_000;

/** Used by the image service for part photos. Not used in this module. */
export const THUMBNAIL_WIDTH_PX = 320;
