import type { TemplateResult } from 'lit';
import type { PluginPageAction } from '../../plugins/api.js';
import type { Contribution } from '../../services/plugin-service';
import { telemetry } from '../../services/telemetry';
import { ToastEvent } from '../toast/toast-event';
import { renderPluginIcon } from './plugin-icon';

/** An item of a plugin in a menu. */
export interface OfferedAction {
  title: string;
  /** Its own icon, else the plugin's. */
  icon: TemplateResult;
  /** Runs it; a toast from `source` says it when that fails. */
  run(source: EventTarget): Promise<void>;
}

export type SubjectAction<T> = Contribution<{
  id: string;
  title: string;
  icon?: string;
  action: PluginPageAction<T>;
}>;

const failed = (title: string, error: unknown) => {
  console.error(`${title} failed:`, error);
  telemetry.plugin(`${title} failed`, error);
};

/**
 * Asks every action whether it has something for the subject. Gives those that
 * do, in their order: at once when none has to look it up first, so that a
 * menu knows whether there is anything to open for.
 */
export const offeredActions = <T>(
  actions: SubjectAction<T>[],
  subject: T,
  signal: AbortSignal,
): OfferedAction[] | Promise<OfferedAction[]> => {
  const ask = ({
    item: { title, action },
  }: SubjectAction<T>): boolean | Promise<boolean> => {
    const no = (error: unknown) => {
      if (!signal.aborted) failed(title, error);
      return false;
    };
    try {
      const has = action.available?.(structuredClone(subject), signal) ?? true;
      return typeof has === 'boolean'
        ? has
        : Promise.resolve(has).then(Boolean, no);
    } catch (error) {
      return no(error);
    }
  };
  const pick = (available: boolean[]) =>
    actions
      .filter((_, i) => available[i])
      .map(({ entry, item: { title, icon, action } }) => ({
        title,
        icon: renderPluginIcon(entry, icon),
        async run(source: EventTarget) {
          try {
            await action.run(structuredClone(subject));
          } catch (error) {
            failed(title, error);
            source.dispatchEvent(new ToastEvent(`${title} failed`));
          }
        },
      }));
  const answers = actions.map(ask);
  return answers.every(answer => typeof answer === 'boolean')
    ? pick(answers)
    : Promise.all(answers).then(pick);
};
