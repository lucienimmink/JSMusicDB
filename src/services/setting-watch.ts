import type { ReactiveController, ReactiveControllerHost } from 'lit';
import {
  getSettingByName,
  type SettingName,
  type Settings,
} from '../utils/settings';
import { settingsContext } from './contexts';
import { ServiceConsumer } from './service-consumer';

type Host = ReactiveControllerHost & HTMLElement;

interface SettingWatchOptions {
  /** Read the stored value each time the element is put on the page. */
  read?: boolean;
}

/**
 * One setting for an element: its stored value when the element is put on
 * the page, then each change to it. A change wins over a read that is still
 * on its way, as the change is newer.
 */
export class SettingWatch<K extends SettingName> implements ReactiveController {
  private readonly read: boolean;
  private generation = 0;

  constructor(
    host: Host,
    private readonly name: K,
    private readonly apply: (value: Settings[K], initial: boolean) => void,
    { read = true }: SettingWatchOptions = {},
  ) {
    this.read = read;
    host.addController(this);
    new ServiceConsumer(host, settingsContext, (settings, signal) => {
      settings.on(
        'change',
        change => {
          if (change.setting !== name) return;
          this.generation++;
          apply(change.value as Settings[K], false);
        },
        { signal },
      );
    });
  }

  hostConnected() {
    if (!this.read) return;
    const generation = ++this.generation;
    getSettingByName(this.name).then(
      value => {
        if (generation === this.generation) this.apply(value, true);
      },
      error => console.error(`Unable to read the ${this.name} setting:`, error),
    );
  }

  hostDisconnected() {
    this.generation++;
  }
}
