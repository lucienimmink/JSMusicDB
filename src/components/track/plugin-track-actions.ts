import { toPluginTrack } from '../../plugins/convert.js';
import type { PluginTrack } from '../../plugins/api.js';
import type { Track } from '../musicdb';
import {
  offeredActions,
  type OfferedAction,
  type SubjectAction,
} from '../plugins/offered-actions';

/** An item of a plugin in a track's menu (`trackActions`). */
export type PluginTrackAction = OfferedAction;

/** Asks every action whether it has something for the track; `show` gets
 *  those that do. */
export const offered = async (
  actions: SubjectAction<PluginTrack>[],
  track: Track,
  signal: AbortSignal,
  show: (found: PluginTrackAction[]) => void,
) => {
  const found = await offeredActions(actions, toPluginTrack(track), signal);
  if (!signal.aborted) show(found);
};
