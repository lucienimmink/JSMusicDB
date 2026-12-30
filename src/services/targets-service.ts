import { del, get, set } from 'idb-keyval';
import type {
  PlaybackEvent,
  PlaybackOutputMode,
  PlaybackTarget,
} from '../api/node-mp3stream/playback';
import { getServer } from '../utils/node-mp3stream';
import { getSettingByName } from '../utils/settings';
import { TypedEventTarget } from './typed-event-target';

/** Where the chosen device is kept, so a reload plays on there still. */
const SELECTED_KEY = 'playback-target';

/** How long the chosen device may be away when the server restarted: it signs up again. */
const AWAY_MS = 15_000;

/** The kinds of device, in the order of the list: each kind stays together. */
const KINDS = ['dac', 'jsmusicdb', 'cast', 'dlna'];
const kindOf = ({ type, output }: PlaybackTarget) =>
  KINDS.indexOf(output ? 'dac' : type);

export interface TargetsEvents {
  /** The list of devices changed. */
  'targets-change': { targets: PlaybackTarget[] };
  /** Music plays on another device now: undefined for this one. */
  'selected-change': { target: PlaybackTarget | undefined };
  /** The chosen device is there after the stream was away: what it did meanwhile is not known. */
  'selected-back': { target: PlaybackTarget };
  /** What a device does: its state, position, end, error and volume. */
  playback: Exclude<
    PlaybackEvent,
    {
      type:
        | 'target-added'
        | 'target-updated'
        | 'target-removed'
        | 'now-playing'
        | 'command'
        | 'remote';
    }
  >;
}

/**
 * The devices on the network that node-mp3stream plays on (TVs, speakers),
 * and the one the music plays on. The server's event stream keeps the list
 * up to date; the header hands its `playback.*` events here. With Play on
 * turned off (Preferences › Playback) there are none.
 */
export class TargetsService extends TypedEventTarget<TargetsEvents> {
  private _targets: PlaybackTarget[] = [];
  private _selectedId: string | undefined;
  private restored: Promise<void> | undefined;
  /** This window's own target, left out of the list. */
  private ownWindowId: string | undefined;
  /** Whether other JSMusicDB windows are listed: in the installed app only. */
  private listsWindows = true;
  private _controllerId: string | undefined;
  private _switchingId: string | undefined;
  /** Play on is turned off: no devices. */
  private isOff = false;
  private settingRead: Promise<void> | undefined;
  /** Runs while the chosen device is waited for: it is still in the list. */
  private away: ReturnType<typeof setTimeout> | undefined;
  /** For each list being read, the events that came in meanwhile. */
  private readonly reading = new Set<PlaybackEvent[]>();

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
    this.restored ??= Promise.all([
      get<string>(SELECTED_KEY),
      this.readSetting(),
    ]).then(
      ([id]) => {
        if (id && !this.isOff && this._selectedId === undefined)
          this._selectedId = id;
      },
      () => {},
    );
    return this.restored;
  }

  /** Turns Play on on or off: off, the music comes back to this device. */
  async setEnabled(enabled: boolean) {
    this.settingRead = Promise.resolve();
    this.isOff = !enabled;
    if (enabled) return this.refresh();
    await this.select(undefined);
    // turned on again meanwhile
    if (this.isOff) this.setTargets([]);
  }

  /** The setting as the app starts; setEnabled() has it after that. */
  private readSetting(): Promise<void> {
    this.settingRead ??= getSettingByName('playOn').then(
      playOn => {
        // turned on or off meanwhile: that is newer
        const read = this.settingRead;
        if (read !== reading) return;
        this.isOff = playOn === false;
        if (this.isOff) this.setTargets([]);
      },
      () => {},
    );
    const reading = this.settingRead;
    return reading;
  }

  /**
   * Reads the list from the server: when the app starts, and after the stream
   * was away. After that the chosen device may take a moment to be back.
   */
  async refresh({ reconnected = false } = {}) {
    await this.readSetting();
    if (this.isOff) return;
    const server = await getServer();
    if (!server) return;
    const { listPlaybackTargets } =
      await import('../api/node-mp3stream/playback');
    const meanwhile: PlaybackEvent[] = [];
    this.reading.add(meanwhile);
    try {
      const targets = await listPlaybackTargets(server);
      this.reading.delete(meanwhile);
      const { selected } = this;
      const isListed = targets.some(({ id }) => id === selected?.id);
      if (isListed) this.stopWaiting();
      else if (selected && reconnected) this.waitFor(selected.id);
      this.setTargets(
        selected && !isListed && this.away ? [...targets, selected] : targets,
      );
      // the list may be from before them: a device that just came would go
      for (const event of meanwhile) this.handle(event);
      if (reconnected && isListed && this.selected)
        this.emit('selected-back', { target: this.selected });
    } catch (error) {
      console.warn('Unable to list playback devices:', error);
    } finally {
      this.reading.delete(meanwhile);
    }
  }

  /** Keeps the device in the list for a while: the music stays on it. */
  private waitFor(targetId: string) {
    this.stopWaiting();
    this.away = setTimeout(() => {
      this.away = undefined;
      this.setTargets(this._targets.filter(({ id }) => id !== targetId));
    }, AWAY_MS);
  }

  private stopWaiting() {
    clearTimeout(this.away);
    this.away = undefined;
  }

  /**
   * Leaves this window out of the list, and in a tab every JSMusicDB
   * window: only the installed app plays on another one.
   */
  setOwnWindow(clientId: string | undefined, isApp: boolean) {
    this.ownWindowId = clientId && `jsmusicdb:${clientId}`;
    this.listsWindows = isApp;
    this.setTargets(this._targets);
  }

  /**
   * The device that plays on this one: picking it here would make each
   * play on the other.
   */
  get controllerId() {
    return this._controllerId;
  }

  setController(targetId: string | undefined) {
    if (targetId === this._controllerId) return;
    this._controllerId = targetId;
    this.emit('targets-change', { targets: this._targets });
  }

  /** Asks the server to look for devices now; they come in as events. */
  async discover() {
    if (this.isOff) return;
    const server = await getServer();
    if (!server) return;
    const { discoverPlaybackTargets } =
      await import('../api/node-mp3stream/playback');
    await discoverPlaybackTargets(server);
  }

  /** Plays on `targetId` from now on, or on this device when undefined. */
  async select(targetId: string | undefined) {
    if (targetId === this._selectedId) return;
    this.stopWaiting();
    this._selectedId = targetId;
    this.restored = Promise.resolve();
    await (targetId ? set(SELECTED_KEY, targetId) : del(SELECTED_KEY)).catch(
      () => {},
    );
    this.emit('selected-change', { target: this.selected });
  }

  /** The device that is asked to switch now. */
  get switchingId() {
    return this._switchingId;
  }

  /** Has a DAC player its device to itself, or shares it. The list says what came of it. */
  async setOutputMode(targetId: string, mode: PlaybackOutputMode) {
    const server = await getServer();
    if (!server || this._switchingId) return;
    this._switchingId = targetId;
    this.emit('targets-change', { targets: this._targets });
    try {
      const { setPlaybackOutput } =
        await import('../api/node-mp3stream/playback');
      await setPlaybackOutput(server, targetId, mode);
    } catch (error) {
      console.warn('Unable to switch the device:', error);
    } finally {
      this._switchingId = undefined;
      this.emit('targets-change', { targets: this._targets });
    }
  }

  /** A `playback.*` event from the server's stream. */
  handle(event: PlaybackEvent) {
    if (this.isOff) return;
    if (event.type.startsWith('target-') || event.type === 'now-playing')
      for (const meanwhile of this.reading) meanwhile.push(event);
    switch (event.type) {
      case 'target-added':
      case 'target-updated': {
        const others = this._targets.filter(
          target => target.id !== event.target.id,
        );
        // the event doesn't say what it plays: that comes on its own
        const nowPlaying = this._targets.find(
          target => target.id === event.target.id,
        )?.nowPlaying;
        this.setTargets([
          ...others,
          { ...(nowPlaying && { nowPlaying }), ...event.target },
        ]);
        if (this.away && this.selected?.id === event.target.id) {
          this.stopWaiting();
          this.emit('selected-back', { target: this.selected });
        }
        return;
      }
      case 'now-playing': {
        const target = this._targets.find(({ id }) => id === event.targetId);
        if (!target) return;
        // in place: it is still the same device, also when it is the chosen one
        target.nowPlaying = event.data;
        this.emit('targets-change', { targets: this._targets });
        return;
      }
      case 'target-removed':
        this.setTargets(
          this._targets.filter(target => target.id !== event.targetId),
        );
        return;
      case 'command':
      case 'remote':
        // to this window, not about a device: the receiver takes it
        return;
      default:
        this.emit('playback', event);
    }
  }

  private setTargets(targets: PlaybackTarget[]) {
    const selected = this.selected;
    this._targets = (this.isOff ? [] : targets)
      .filter(
        target =>
          target.type !== 'jsmusicdb' ||
          (this.listsWindows && target.id !== this.ownWindowId),
      )
      .sort((a, b) => kindOf(a) - kindOf(b) || a.name.localeCompare(b.name));
    this.emit('targets-change', { targets: this._targets });
    // the chosen device came back, or went away
    if (this.selected !== selected)
      this.emit('selected-change', { target: this.selected });
  }
}

export const targetsService = new TargetsService();
