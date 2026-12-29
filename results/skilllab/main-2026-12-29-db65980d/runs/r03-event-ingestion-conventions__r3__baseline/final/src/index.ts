export { Inventory } from './inventory';
export { ProcessedEvents } from './processedEvents';
export { failure } from './types';
export type { ErrorCode, Failure, IngestDeps, IngestResult } from './types';
export { handleOrderPlaced } from './handlers/orderPlaced';
export type { OrderPlaced, OrderPlacedResult } from './handlers/orderPlaced';
export { handleStockReceived } from './handlers/stockReceived';
export type { StockReceivedResult } from './handlers/stockReceived';
