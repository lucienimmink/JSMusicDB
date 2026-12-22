import { del, get, set } from 'idb-keyval';
import type {
  PlaybackEvent,
  PlaybackTarget,
} from '../api/node-mp3stream/playback';
import { getServer } from '../utils/node-mp3stream';
import { TypedEventTarget } from './typed-event-target';

/** Where the chosen device is kept, so a reload plays on there still. */
const SELECTED_KEY = 'playback-target';

export interface TargetsEvents {
  /** The list of devices changed. */
  'targets-change': { targets: PlaybackTarget[] };
  /** Music plays on another device now: undefined for this one. */
  'selected-change': { target: PlaybackTarget | undefined };
  /** What a device does: its state, position, end, error and volume. */
  playback: Exclude<
    PlaybackEvent,
    { type: 'target-added' | 'target-updated' | 'target-removed' }
  >;
}

/**
 * The devices on the network that node-mp3stream plays on (TVs, speakers),
 * and the one the music plays on. The server's event stream keeps the list
 * up to date; the header hands its `playback.*` events here.
 */
export class TargetsService extends TypedEventTarget<TargetsEvents> {
  private _targets: PlaybackTarget[] = [];
  private _selectedId: string | undefined;
  private restored: Promise<void> | undefined;

  get targets(): readonly PlaybackTarget[] {
    return this._targets;
  }

  /** The device the music plays on; undefined for this device. */
  get selected(): PlaybackTarget | undefined {
    return this._targets.find(target => target.id === this._selectedId);
  }

  /** The chosen device's id, also while the list is not there yet. */
  get selectedId() {
    return this._selectedId;
  }

  /** The device chosen before the app last closed. */
  restore(): Promise<void> {
    this.restored ??= get<string>(SELECTED_KEY).then(
      id => {
        if (id && this._selectedId === undefined) this._selectedId = id;
      },
      () => {},
    );
    return this.restored;
  }

  /** Reads the list from the server: when the app starts, and after the stream was away. */
  async refresh() {
    const server = await getServer();
    if (!server) return;
    const { listPlaybackTargets } =
      await import('../api/node-mp3stream/playback');
    try {
      this.setTargets(await listPlaybackTargets(server));
    } catch (error) {
      console.warn('Unable to list playback devices:', error);
    }
  }

  /** Asks the server to look for devices now; they come in as events. */
  async discover() {
    const server = await getServer();
    if (!server) return;
    const { discoverPlaybackTargets } =
      await import('../api/node-mp3stream/playback');
    await discoverPlaybackTargets(server);
  }

  /** Plays on `targetId` from now on, or on this device when undefined. */
  async select(targetId: string | undefined) {
    if (targetId === this._selectedId) return;
    this._selectedId = targetId;
    this.restored = Promise.resolve();
    await (targetId ? set(SELECTED_KEY, targetId) : del(SELECTED_KEY)).catch(
      () => {},
    );
    this.emit('selected-change', { target: this.selected });
  }

  /** A `playback.*` event from the server's stream. */
  handle(event: PlaybackEvent) {
    switch (event.type) {
      case 'target-added':
      case 'target-updated': {
        const others = this._targets.filter(
          target => target.id !== event.target.id,
        );
        this.setTargets([...others, event.target]);
        return;
      }
      case 'target-removed':
        this.setTargets(
          this._targets.filter(target => target.id !== event.targetId),
        );
        return;
      default:
        this.emit('playback', event);
    }
  }

  private setTargets(targets: PlaybackTarget[]) {
    const selected = this.selected;
    this._targets = [...targets].sort((a, b) => a.name.localeCompare(b.name));
    this.emit('targets-change', { targets: this._targets });
    // the chosen device came back, or went away
    if (this.selected !== selected)
      this.emit('selected-change', { target: this.selected });
  }
}

export const targetsService = new TargetsService();
