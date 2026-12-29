import type { Extension } from './types';

/** Text shown on the phone that rings, for example "Ana Lima <101>". The media server calls this. */
export function formatCallerId(extension: Extension): string {
  return `${extension.name.trim()} <${extension.number}>`;
}
