import '../components/plugins/plugin-menu';
import { playerService } from '../services/player-service';
import type { PluginService } from '../services/plugin-service';
import type { PluginHost } from './api.js';

type Options = NonNullable<Parameters<PluginHost['nowPlayingMenu']['show']>[1]>;

/**
 * Shows what other plugins add to Now playing as a button or a menu, in an
 * element of a plugin, also in a window of its own, until the signal aborts.
 */
export const showMenu = (
  service: PluginService,
  owner: string,
  parent: HTMLElement,
  signal: AbortSignal,
  { overlay, onOverlay }: Omit<Options, 'signal'>,
) => {
  const menu = document.createElement('plugin-menu');
  Object.assign(menu, {
    plugins: service,
    player: playerService,
    owner,
    overlay,
    onOverlay,
  });
  service.on('change', () => menu.requestUpdate(), { signal });
  signal.addEventListener('abort', () => menu.remove(), { once: true });
  if (!signal.aborted) parent.append(menu);
  return { open: (event: MouseEvent) => menu.open(event) };
};
