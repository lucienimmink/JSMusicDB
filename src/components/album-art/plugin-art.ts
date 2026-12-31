import { createStore, del, get, set } from 'idb-keyval';
import type { PluginArtQuery } from '../../plugins/api.js';
import type { PluginService } from '../../services/plugin-service';
import type { ArtRequestOptions } from './art-requests';
import { markDirect } from './direct-art';

type Plugins = Pick<
  PluginService,
  'artSources' | 'list' | 'listed' | 'on' | 'toLoad'
>;

/** Whether a plugin gave art the last time: only then art waits for it. */
const HINT = 'has-art-source';
const hintStore = () => createStore('jsmusicdb-art-sources', 'hints');
/** At most this long after a start, art waits for the plugins to load. */
const WAIT = 5000;
/** How long one source may take. */
const SOURCE_TIMEOUT = 10_000;
/** As node-mp3stream takes a track's art address. */
const MAX_URL = 2048;

const connected = Promise.withResolvers<Plugins>();
let plugins: Plugins | undefined;
let loaded: Promise<unknown> | undefined;

/** Called once the plugin service is there: art is looked up with it. */
export const connectPluginArt = (service: Plugins) => {
  plugins = service;
  connected.resolve(service);
  let had: boolean | undefined;
  const remember = () => {
    const has = service.artSources().length > 0;
    // none yet does not mean none: they may still load
    if (has === had || (!has && !isSettled(service))) return;
    had = has;
    void (has ? set(HINT, true, hintStore()) : del(HINT, hintStore())).catch(
      () => {},
    );
  };
  service.on('change', remember);
  remember();
};

/** Every plugin that is to run has loaded. */
const isSettled = (service: Plugins) =>
  service.listed &&
  !service.list().some(({ plugin }) => service.toLoad(plugin.manifest.id));

const whenLoaded = async () => {
  if (!(await get(HINT, hintStore()).catch(() => false))) return;
  const settled = async () => {
    const service = await connected.promise;
    if (isSettled(service)) return;
    await new Promise<void>(resolve => {
      const stop = new AbortController();
      service.on(
        'change',
        () => {
          if (!isSettled(service)) return;
          stop.abort();
          resolve();
        },
        { signal: stop.signal },
      );
    });
  };
  await Promise.race([
    settled(),
    new Promise(resolve => setTimeout(resolve, WAIT)),
  ]);
};

/** An address the app shows: https, and not too long. */
const checked = (url: unknown) => {
  if (typeof url !== 'string' || url.length > MAX_URL) return undefined;
  try {
    return new URL(url).protocol === 'https:' ? url : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Art from the first plugin that has it, before the app looks itself; empty
 * without any. A plugin that fails is passed over.
 */
export const findPluginArt = async (
  query: Omit<PluginArtQuery, 'signal'>,
  { signal, avoid }: ArtRequestOptions = {},
): Promise<string> => {
  await (loaded ??= whenLoaded());
  signal?.throwIfAborted();
  for (const { item } of plugins?.artSources() ?? []) {
    try {
      const timeout = AbortSignal.timeout(SOURCE_TIMEOUT);
      const answer = await item.source.find({
        ...query,
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      const { url: raw, direct = false } =
        typeof answer === 'string' ? { url: answer } : (answer ?? {});
      const url = checked(raw);
      const art = url && (direct ? markDirect(url) : url);
      if (art && art !== avoid) return art;
    } catch (error) {
      signal?.throwIfAborted();
      console.error(`${item.title} has no art:`, error);
    }
  }
  return '';
};
