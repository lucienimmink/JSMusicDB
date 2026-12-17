import type { ServerPlugin } from '../../api/node-mp3stream/index.js';

/**
 * Where a plugin is:
 * - `off`: turned off on the server, for everyone. Only plugin managers
 *   see these: for other accounts the server leaves them out of the list,
 *   so turning one off stops it as removing it does;
 * - `device-off`: turned off on this device;
 * - `incompatible`: its `jsmusicdb` range does not include this app;
 * - `idle`: may run, and waits to be loaded;
 * - `loading`, `active`, `failed`.
 */
export type PluginStatus =
  | 'off'
  | 'device-off'
  | 'incompatible'
  | 'idle'
  | 'loading'
  | 'active'
  | 'failed';

export interface PluginEntry {
  plugin: ServerPlugin;
  /** Where its files are, ending in `/`. */
  base: string;
  status: PluginStatus;
  /** Why it failed to load. */
  error?: string;
  /** Loaded from a dev server with loadPlugin(); not on the server. */
  dev?: boolean;
}

/** What a plugin contributes, with its plugin, for the app to show. */
export interface Contribution<T> {
  entry: PluginEntry;
  item: T;
}

/** An error's message, or the thrown value as text. */
export const message = (error: unknown) =>
  error instanceof Error ? error.message : String(error);
