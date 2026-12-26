import type { PlaybackTarget } from '../api/node-mp3stream/playback';
import { getServer } from '../utils/node-mp3stream';
import { targetsService } from './targets-service';
import { TypedEventTarget } from './typed-event-target';

export interface VolumeState {
  /** Whether the volume can be changed where the music plays. */
  available: boolean;
  canMute: boolean;
  /** From 0 to 1; undefined while a device has not said. */
  level: number | undefined;
  muted: boolean;
}

interface Change {
  volume?: number;
  muted?: boolean;
}

interface Remote {
  id: string;
  level: number | undefined;
  muted: boolean;
}

const FULL = { level: 1, muted: false };
/** A device can still tell its old volume this long after a change, in ms. */
const SETTLE_MS = 1000;

/**
 * The volume where the music plays: on this device in the player's audio
 * graph, on another one through the server, if that one allows it. The app
 * itself has no volume control; plugins do, through `host.volume`.
 */
export class VolumeService extends TypedEventTarget<{ change: VolumeState }> {
  private local = { ...FULL };
  private remote: Remote | undefined;
  private following = false;
  /** What to send to the device next: only the last of a drag. */
  private wanted: Change | undefined;
  private sending: Promise<void> | undefined;
  private settling: ReturnType<typeof setTimeout> | undefined;
  private releasing: ReturnType<typeof setTimeout> | undefined;

  /** For the audio on this device, as a factor: even steps to the ear. */
  get gain() {
    return this.local.muted ? 0 : this.local.level ** 3;
  }

  get state(): VolumeState {
    const target = targetsService.selected;
    if (!target) return { available: true, canMute: true, ...this.local };
    const { volume, mute } = target.capabilities;
    return {
      available: volume,
      canMute: mute,
      level: this.remote?.level,
      muted: this.remote?.muted ?? false,
    };
  }

  /** Starts to follow the devices: from the first plugin that asks. */
  follow() {
    if (this.following) return;
    this.following = true;
    targetsService.on('selected-change', ({ target }) => this.select(target));
    targetsService.on('playback', event => {
      if (event.type === 'volume' && !this.sending && !this.settling)
        this.told(event.targetId, event.data);
    });
    this.select(targetsService.selected);
  }

  async setLevel(level: number) {
    if (!Number.isFinite(level)) throw new Error('A volume is from 0 to 1');
    const volume = Math.min(1, Math.max(0, level));
    if (!this.state.available)
      throw new Error('The volume of this device cannot be changed');
    await this.change({ volume });
  }

  async setMuted(muted: boolean) {
    if (!this.state.canMute) throw new Error('This device cannot be muted');
    await this.change({ muted });
  }

  /**
   * The plugin that set the volume here stopped: without a control, the
   * music is not to stay quiet. An update of it sets it again before that.
   */
  release() {
    clearTimeout(this.releasing);
    this.releasing = setTimeout(() => {
      this.local = { ...FULL };
      this.changed();
    }, SETTLE_MS);
  }

  private async change(change: Change) {
    if (!targetsService.selected) {
      clearTimeout(this.releasing);
      this.local = {
        level: change.volume ?? this.local.level,
        muted: change.muted ?? this.local.muted,
      };
      this.changed();
      return;
    }
    const { remote } = this;
    if (!remote) return;
    remote.level = change.volume ?? remote.level;
    remote.muted = change.muted ?? remote.muted;
    this.changed();
    this.wanted = { ...this.wanted, ...change };
    this.sending ??= this.send(remote).finally(() => {
      this.sending = undefined;
      this.wanted = undefined;
      this.settle(remote);
    });
    await this.sending;
  }

  /** One at a time: a drag is many changes, and a device can be slow. */
  private async send(remote: Remote) {
    const server = await getServer();
    if (!server) throw new Error('No node-mp3stream server configured');
    const { setPlaybackVolume } =
      await import('../api/node-mp3stream/playback');
    while (this.wanted && this.remote === remote) {
      const change = this.wanted;
      this.wanted = undefined;
      await setPlaybackVolume(server, remote.id, change);
    }
  }

  /** Reads what became of the change, once the device had time for it. */
  private settle(remote: Remote) {
    clearTimeout(this.settling);
    this.settling = setTimeout(() => {
      this.settling = undefined;
      void this.read(remote);
    }, SETTLE_MS);
  }

  private select(target: PlaybackTarget | undefined) {
    if (!target) this.remote = undefined;
    else if (this.remote?.id !== target.id) {
      clearTimeout(this.settling);
      this.settling = undefined;
      this.remote = { id: target.id, level: undefined, muted: false };
      if (target.capabilities.volume || target.capabilities.mute)
        void this.read(this.remote);
    }
    this.changed();
  }

  private async read(remote: Remote) {
    try {
      const server = await getServer();
      if (!server || this.remote !== remote) return;
      const { getPlaybackState } =
        await import('../api/node-mp3stream/playback');
      const state = await getPlaybackState(server, remote.id);
      if (this.sending || this.settling || this.remote !== remote) return;
      this.told(remote.id, state);
    } catch (error) {
      console.warn('Unable to read the volume of the device:', error);
    }
  }

  private told(id: string, { volume, muted }: Change) {
    const { remote } = this;
    if (remote?.id !== id) return;
    remote.level = volume ?? remote.level;
    remote.muted = muted ?? remote.muted;
    this.changed();
  }

  private changed() {
    this.emit('change', this.state);
  }
}

export const volumeService = new VolumeService();
