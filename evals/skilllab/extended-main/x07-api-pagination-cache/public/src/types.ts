export type Part = {
  /** Unique part number, for example "BRK-0042". */
  sku: string;
  name: string;
  category: string;
  priceCents: number;
  /** Shown as a hint only. The warehouse service has the real number. */
  stock: number;
  supplierId: string;
};

export type Supplier = {
  id: string;
  name: string;
  country: string;
};

/** The data of the service. Tests build it in memory. */
export type Store = {
  parts: Part[];
  suppliers: Supplier[];
};

export type ListQuery = {
  /** How many items the page should have. */
  limit?: number;
  /** The `nextToken` of the page before. Leave it out for the first page. */
  token?: string;
};

export type Page<T> = {
  items: T[];
  /** Send it back as `token` to get the next page. null = this is the last page. */
  nextToken: string | null;
};
