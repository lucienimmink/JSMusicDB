import type { PluginAction } from '../../plugins/api.js';
import type { PlayerService } from '../../services/player-service';
import { telemetry } from '../../services/telemetry';
import { ToastEvent } from '../toast/toast-event';

/** Runs a plugin's Now playing action for the playing track; says so in a
 *  toast when it fails. */
export const runPluginAction = async (
  title: string,
  action: PluginAction,
  player: PlayerService | undefined,
) => {
  const { toPluginTrack } = await import('../../plugins/host.js');
  const track = player?.currentTrack;
  try {
    await action.run(track ? toPluginTrack(track) : undefined);
  } catch (error) {
    console.error(`${title} failed:`, error);
    telemetry.plugin(`${title} failed`, error);
    window.dispatchEvent(new ToastEvent(`${title} failed`));
  }
};
