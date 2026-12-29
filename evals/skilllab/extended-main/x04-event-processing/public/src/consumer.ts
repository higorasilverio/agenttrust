import type { ConsumerConfig } from './config';
import type { Consumer, Handler } from './types';

/** Makes a consumer that runs `handler` for the events it gets. */
export function createConsumer(handler: Handler, config: ConsumerConfig): Consumer {
  throw new Error('not implemented');
}
