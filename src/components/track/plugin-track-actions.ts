import type { TemplateResult } from 'lit';
import { toPluginTrack } from '../../plugins/convert.js';
import type { PluginPageAction, PluginTrack } from '../../plugins/api.js';
import type { Contribution } from '../../services/plugin-service';
import { telemetry } from '../../services/telemetry';
import type { Track } from '../musicdb';
import { renderPluginIcon } from '../plugins/plugin-icon';
import { ToastEvent } from '../toast/toast-event';

/** An item of a plugin in a track's menu (`trackActions`). */
export interface PluginTrackAction {
  title: string;
  /** Its own icon, else the plugin's. */
  icon: TemplateResult;
  /** Runs it; a toast from `source` says it when that fails. */
  run(source: EventTarget): Promise<void>;
}

type Action = Contribution<{
  id: string;
  title: string;
  icon?: string;
  action: PluginPageAction<PluginTrack>;
}>;

const failed = (title: string, error: unknown) => {
  console.error(`${title} failed:`, error);
  telemetry.plugin(`${title} failed`, error);
};

/**
 * Asks every action whether it has something for the track. `show` gets those
 * that do, in their order, again with each answer.
 */
export const offered = async (
  actions: Action[],
  track: Track,
  signal: AbortSignal,
  show: (found: PluginTrackAction[]) => void,
) => {
  const subject = toPluginTrack(track);
  const available = new Set<Action>();
  const update = () => {
    if (signal.aborted) return;
    show(
      actions
        .filter(action => available.has(action))
        .map(({ entry, item: { title, icon, action } }) => ({
          title,
          icon: renderPluginIcon(entry, icon),
          async run(source) {
            try {
              await action.run(structuredClone(subject));
            } catch (error) {
              failed(title, error);
              source.dispatchEvent(new ToastEvent(`${title} failed`));
            }
          },
        })),
    );
  };
  await Promise.all(
    actions.map(async contribution => {
      const { title, action } = contribution.item;
      try {
        const has =
          (await action.available?.(structuredClone(subject), signal)) ?? true;
        if (has) available.add(contribution);
      } catch (error) {
        if (!signal.aborted) failed(title, error);
      }
    }),
  );
  update();
};
