import { MemoryCache } from './cache';
import type { Store } from './types';

/** What every endpoint gets: the data and the cache. */
export type Context = {
  store: Store;
  cache: MemoryCache;
};

export function createContext(store: Store): Context {
  return { store, cache: new MemoryCache() };
}
