import type { PluginAction } from '../../plugins/api.js';
import type { PlayerService } from '../../services/player-service';
import type { PluginEntry } from '../../services/plugin-service';
import { telemetry } from '../../services/telemetry';
import { usePluginIn } from '../../utils/plugin-window';
import { ToastEvent } from '../toast/toast-event';

/** Runs a plugin's Now playing action for the playing track; says so in a
 *  toast when it fails. `view` is the window it was chosen in. */
export const runPluginAction = async (
  entry: PluginEntry,
  { title, action }: { title: string; action: PluginAction },
  player: PlayerService | undefined,
  view: Window = window,
) => {
  usePluginIn(entry.plugin.manifest.id, view);
  const { toPluginTrack } = await import('../../plugins/host.js');
  const track = player?.currentTrack;
  try {
    await action.run(track ? toPluginTrack(track) : undefined);
  } catch (error) {
    console.error(`${title} failed:`, error);
    telemetry.plugin(`${title} failed`, error);
    view.dispatchEvent(new ToastEvent(`${title} failed`));
  }
};
