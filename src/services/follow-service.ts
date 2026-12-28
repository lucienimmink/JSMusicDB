import type {
  PlaybackNowPlaying,
  PlaybackRemoteCommand,
  PlaybackTarget,
} from '../api/node-mp3stream/playback';
import musicdb from '../components/musicdb';
import { getServer } from '../utils/node-mp3stream';
import { targetsService, type TargetsService } from './targets-service';
import { TypedEventTarget } from './typed-event-target';

/** How long it may play nothing, as between two playlists, before it isn't followed any more. */
const IDLE_MS = 3000;
/** How long the device may be away, as when the server restarts. */
const AWAY_MS = 15_000;

/** The tracks a device plays, in the order they play. */
export interface FollowedQueue {
  revision: string;
  name?: string;
  trackIds: string[];
}

/** A device that plays music of its own. */
export interface PlayingDevice {
  target: PlaybackTarget;
  /** Unknown until the collection is there, or when it lacks the track. */
  title?: string;
  artist?: string;
}

export interface FollowEvents {
  /** What the other devices play changed. */
  'playing-change': Record<string, never>;
  /** Another device is followed now, or none: undefined. */
  'followed-change': { target: PlaybackTarget | undefined };
  /** What the followed device plays, or its queue, changed. */
  'state-change': Record<string, never>;
  /** The followed device stopped playing or went away: it isn't followed any more. */
  ended: { name: string };
}

interface TrackNames {
  title: string;
  artist: string;
}

export interface FollowOptions {
  targets?: TargetsService;
  server?: () => Promise<string | undefined>;
  read?: (
    server: string,
    targetId: string,
  ) => Promise<PlaybackNowPlaying | undefined>;
  send?: (
    server: string,
    targetId: string,
    command: PlaybackRemoteCommand,
  ) => Promise<void>;
  /** The names of a track in the collection. */
  names?: (trackId: string) => Promise<TrackNames | undefined>;
  now?: () => number;
}

const api = () => import('../api/node-mp3stream/playback');

const PLAYS = new Set<PlaybackNowPlaying['transport']>([
  'playing',
  'loading',
  'transitioning',
]);

const hasMusic = (
  state: PlaybackNowPlaying | undefined,
): state is PlaybackNowPlaying =>
  !!state && (PLAYS.has(state.transport) || state.transport === 'paused');

/** Whether it plays now: not when it is paused. */
export const isPlaying = ({ nowPlaying }: PlaybackTarget) =>
  !!nowPlaying && PLAYS.has(nowPlaying.transport);

/**
 * What the account's other JSMusicDB apps play, and following one of them:
 * its music shows here, and the buttons here are pressed there. The music
 * stays that device's own. Who shows it is the player's business.
 */
export class FollowService extends TypedEventTarget<FollowEvents> {
  private readonly options: Required<FollowOptions>;
  private _followed: PlaybackTarget | undefined;
  private _state: PlaybackNowPlaying | undefined;
  private stateAt = 0;
  private _queue: FollowedQueue | undefined;
  private reading = false;
  private leaving:
    { timer: ReturnType<typeof setTimeout>; why: 'idle' | 'away' } | undefined;
  /** Offers put away, each until its device stops; one put away while it was paused, until it plays. */
  private readonly dismissed = new Map<string, 'playing' | 'paused'>();
  private readonly names = new Map<string, TrackNames | undefined>();

  constructor(options: FollowOptions = {}) {
    super();
    this.options = {
      targets: targetsService,
      server: getServer,
      read: async (...args) => (await api()).getNowPlaying(...args),
      send: async (...args) => (await api()).sendPlaybackRemote(...args),
      names: async trackId => {
        const track = await (await musicdb).findTrackById(trackId);
        return track && { title: track.title, artist: track.credit };
      },
      now: () => performance.now(),
      ...options,
    };
    this.options.targets.on('targets-change', () => this.targetsChanged());
    this.options.targets.on('selected-change', () =>
      this.emit('playing-change', {}),
    );
  }

  /** The devices to follow; not the one this device plays on, or that plays on it. */
  get playing(): PlayingDevice[] {
    const { targets } = this.options;
    return targets.targets
      .filter(
        ({ id, nowPlaying }) =>
          hasMusic(nowPlaying) &&
          id !== targets.selectedId &&
          id !== targets.controllerId,
      )
      .map(target => {
        const { trackId, title, artist } = target.nowPlaying!;
        return {
          target,
          ...(trackId ? this.names.get(trackId) : { title, artist }),
        };
      });
  }

  /** The device to offer when nothing plays here: one that plays, or else one that is paused. */
  get offer(): PlayingDevice | undefined {
    const offers = this.playing.filter(
      ({ target }) => !this.dismissed.has(target.id),
    );
    return offers.find(({ target }) => isPlaying(target)) ?? offers[0];
  }

  /** Doesn't offer this device any more, until it starts to play again. */
  dismiss(targetId: string) {
    const target = this.options.targets.targets.find(
      ({ id }) => id === targetId,
    );
    this.dismissed.set(
      targetId,
      target && isPlaying(target) ? 'playing' : 'paused',
    );
    this.emit('playing-change', {});
  }

  get followed() {
    return this._followed;
  }

  /** Whether tracks can be added there: not with an older JSMusicDB or server. */
  get canAppend() {
    return !!this._followed?.capabilities.append;
  }

  /** What the followed device plays. */
  get state() {
    return this._state;
  }

  /** Its queue: not there until it is read. */
  get queue() {
    return this._queue;
  }

  get isPlaying() {
    return !!this._state && PLAYS.has(this._state.transport);
  }

  /** Where it is by now: between two messages it moves on by itself. */
  get positionMs() {
    const state = this._state;
    if (!state) return 0;
    const position =
      (state.positionMs ?? 0) +
      (this.isPlaying ? this.options.now() - this.stateAt : 0);
    return Math.min(position, state.durationMs ?? Infinity);
  }

  follow(targetId: string) {
    if (targetId === this._followed?.id) return;
    const target = this.options.targets.targets.find(
      ({ id }) => id === targetId,
    );
    if (!target || !hasMusic(target.nowPlaying)) return;
    this.forget();
    this._followed = target;
    this._state = target.nowPlaying;
    this.stateAt = this.options.now();
    this.emit('followed-change', { target });
    this.emit('state-change', {});
    // the list may be a while old: this is where it is now
    void this.options.targets.refresh();
    void this.readQueue();
  }

  /** The music plays on there. */
  stop() {
    if (!this._followed) return;
    this.forget();
    this.emit('followed-change', { target: undefined });
  }

  /** Presses a button there. Fails with the server's `code`. */
  async send(command: PlaybackRemoteCommand) {
    const target = this._followed;
    const server = await this.options.server();
    if (!target || !server) return;
    await this.options.send(server, target.id, command);
  }

  private forget() {
    this.stay();
    this._followed = undefined;
    this._state = undefined;
    this._queue = undefined;
  }

  private targetsChanged() {
    void this.findNames();
    for (const [id, was] of this.dismissed) {
      const target = this.options.targets.targets.find(
        target => target.id === id,
      );
      if (
        !target ||
        !hasMusic(target.nowPlaying) ||
        (was === 'paused' && isPlaying(target))
      )
        this.dismissed.delete(id);
    }
    this.emit('playing-change', {});
    const id = this._followed?.id;
    if (!id) return;
    const target = this.options.targets.targets.find(
      target => target.id === id,
    );
    if (!target) {
      this.leaveAfter(AWAY_MS, 'away');
      return;
    }
    this._followed = target;
    const { nowPlaying } = target;
    if (!hasMusic(nowPlaying)) {
      // back after it was away: it says what it plays any moment
      if (this.leaving?.why !== 'away') this.leaveAfter(IDLE_MS, 'idle');
      return;
    }
    this.stay();
    // the list changed for another device
    if (nowPlaying === this._state) return;
    this._state = nowPlaying;
    this.stateAt = this.options.now();
    this.emit('state-change', {});
    void this.readQueue();
  }

  private leaveAfter(ms: number, why: 'idle' | 'away') {
    if (this.leaving?.why === why) return;
    this.stay();
    this.leaving = {
      why,
      timer: setTimeout(() => {
        const name = this._followed?.name;
        this.stop();
        if (name !== undefined) this.emit('ended', { name });
      }, ms),
    };
  }

  private stay() {
    clearTimeout(this.leaving?.timer);
    this.leaving = undefined;
  }

  /** Reads the queue, when it is another one than was read last. */
  private async readQueue() {
    if (this.reading) return;
    this.reading = true;
    try {
      // it may change again while it is read
      for (let attempt = 0; attempt < 3; attempt++) {
        const target = this._followed;
        const wanted = this._state?.revision;
        if (!target || !wanted || wanted === this._queue?.revision) return;
        const server = await this.options.server();
        if (!server) return;
        const read = await this.options.read(server, target.id);
        if (this._followed?.id !== target.id) continue;
        if (!read?.queue || !read.revision) return;
        this._queue = { revision: read.revision, ...read.queue };
        this.emit('state-change', {});
      }
    } catch (error) {
      // the next message of the device tries again
      console.warn('Unable to read the queue of the device:', error);
    } finally {
      this.reading = false;
    }
  }

  /** Looks up the names of the tracks the devices play, for the menus. */
  private async findNames() {
    const ids = this.options.targets.targets
      .map(({ nowPlaying }) => nowPlaying?.trackId)
      .filter(id => id !== undefined && !this.names.has(id)) as string[];
    if (!ids.length) return;
    try {
      const found = await Promise.all(
        ids.map(async id => [id, await this.options.names(id)] as const),
      );
      for (const [id, names] of found) this.names.set(id, names);
      this.emit('playing-change', {});
    } catch {
      // no collection yet: the next change looks again
    }
  }
}

export const followService = new FollowService();
