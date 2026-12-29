export type SkuInfo = {
  sku: string;
  name: string;
  /** Safety buffer in units. See docs/inventory.md. */
  safetyQty: number;
  /** Units in one purchasing pack. */
  packSize: number;
};

export const CATALOG: readonly SkuInfo[] = [
  { sku: 'desk-oak', name: 'Oak desk', safetyQty: 0, packSize: 1 },
  { sku: 'chair-mesh', name: 'Mesh chair', safetyQty: 0, packSize: 1 },
  { sku: 'lamp-led', name: 'LED lamp', safetyQty: 5, packSize: 4 },
  { sku: 'cable-usb', name: 'USB cable', safetyQty: 20, packSize: 50 },
];

/** The catalog entry of one SKU. Throws a RangeError for an unknown SKU. */
export function skuInfo(sku: string): SkuInfo {
  const info = CATALOG.find((entry) => entry.sku === sku);
  if (!info) throw new RangeError(`unknown sku: ${sku}`);
  return info;
}

/** Used by purchasing, which orders in packs. */
export function packsToUnits(sku: string, packs: number): number {
  return skuInfo(sku).packSize * packs;
}
