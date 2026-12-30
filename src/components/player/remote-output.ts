import type {
  PlaybackLogEntry,
  PlaybackHandoverPlaylist,
  PlaybackQueueItem,
  PlaybackSound,
  PlaybackState,
  PlaybackTarget,
  PlaybackTransport,
} from '../../api/node-mp3stream/playback';
import type {
  TargetsEvents,
  TargetsService,
} from '../../services/targets-service';
import { getServer } from '../../utils/node-mp3stream';
import { artistName } from '../../utils/album-info';
import { artUrlForDevice, shownArtUrl } from '../album-art/art-store';
import type { Track } from '../musicdb';
import type { Followed } from './shadow-audio';
import { isLocalTrack } from '../musicdb/local';
import {
  NEXT_COUNT,
  type Advance,
  type LoadResult,
  type OutputEvents,
  type PlayerOutput,
} from './output';

/** The most tracks of the playlist a JSMusicDB app gets: the spec's limit. */
const PLAYLIST_LIMIT = 10_000;

/** A slider that moves is sent this often at most, in ms: the device fades to each. */
const SOUND_EVERY_MS = 200;

/** What playing on a device needs of the player. */
export interface RemoteOutputHost extends OutputEvents {
  /** The tracks after this one, in the order they play: a few is enough. */
  upcoming(): Track[];
  /** The whole playlist in the order it plays, and where the track is in it. */
  playlist(): { name?: string; tracks: Track[]; index: number } | undefined;
  /** How the music sounds here, for a device that can play it so. */
  sound(): Promise<PlaybackSound>;
  /** The JSMusicDB app that played took the music over: this one lets go. */
  takenOver(): void;
  /** Another app plays its own music on the device now. */
  displaced(): void;
}

/** A playlist as sent, to tell whether it changed. */
/** The art sent with the next tracks: sent again once more of it is found. */
const artKey = (items: PlaybackQueueItem[]) =>
  items.map(item => item.metadata.artUrl ?? '').join('\n');

const playlistKey = (playlist: PlaybackHandoverPlaylist | undefined) =>
  playlist
    ? `${playlist.name ?? ''}\n${playlist.index}\n${playlist.trackIds.join('\n')}`
    : '';

/** Whether a device can play this track: dropped files are not on the server. */
export const playsOnTarget = (track: Track | null | undefined) =>
  !!track && !isLocalTrack(track) && !!track.source?.url;

/** A track as the server plays it: its file, and what the device shows. */
export const queueItem = (
  track: Track,
  keyOf: (track: Track) => string,
): PlaybackQueueItem => ({
  source: { type: 'library', path: track.source!.url },
  metadata: {
    id: keyOf(track),
    title: track.title,
    ...(track.credit && { artist: track.credit }),
    ...(track.album?.name && { album: track.album.name }),
    // for the server to find the album's art, which the device shows
    ...(track.album?.mbid && { albumMbid: track.album.mbid }),
    ...(track.album?.key && { albumKey: track.album.key }),
    ...(track.duration > 0 && { durationMs: Math.round(track.duration) }),
  },
});

/**
 * As queueItem, with the art the app shows for the album: a Cast device
 * shows that rather than the server's cached art. `find` looks the art up
 * when the app has yet to show it, for the track that is to play.
 */
export const queueItemWithArt = async (
  track: Track,
  keyOf: (track: Track) => string,
  { find = false } = {},
): Promise<PlaybackQueueItem> => {
  const item = queueItem(track, keyOf);
  const album = track.album;
  const artist = artistName(album?.artist);
  const artUrl = !album?.name
    ? undefined
    : find
      ? await artUrlForDevice({
          artist,
          album: album.name,
          mbid: album.mbid,
          key: album.key,
        })
      : await shownArtUrl(artist, album.name, album.key);
  return artUrl ? { ...item, metadata: { ...item.metadata, artUrl } } : item;
};

/**
 * Silence, as a WAV file of a few seconds. Chrome on Android shows the
 * lock screen's controls only for media of five seconds or more.
 */
const silentWav = (seconds = 10, rate = 8000) => {
  const samples = seconds * rate;
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const text = (at: number, value: string) =>
    [...value].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate, true); // bytes a second
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true); // 8 bits: silence is 128
  text(36, 'data');
  view.setUint32(40, samples, true);
  bytes.fill(128, 44);
  return URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
};

/**
 * Silence that plays on this device while a device on the network plays:
 * the lock screen shows its controls only while the page plays audio, and
 * a locked phone keeps the page running. It is never a track: not in the
 * audio graph or the decks, never scrobbled.
 */
export class SilentLoop {
  private audio?: HTMLAudioElement;
  private url?: string;

  play() {
    if (!this.audio) {
      this.url = silentWav();
      this.audio = new Audio(this.url);
      this.audio.loop = true;
    }
    if (this.audio.paused) void this.audio.play().catch(() => {});
  }

  pause() {
    this.audio?.pause();
  }

  dispose() {
    this.pause();
    if (this.url) URL.revokeObjectURL(this.url);
    this.audio = undefined;
    this.url = undefined;
  }
}

type PlaybackEvent = TargetsEvents['playback'];
type StateData = Pick<
  PlaybackState,
  | 'transport'
  | 'mediaId'
  | 'trackId'
  | 'positionMs'
  | 'durationMs'
  | 'bufferedMs'
>;

/**
 * Whether a JSMusicDB app or DAC player no longer has the track, as after it
 * restarted: the server still thinks it plays there. It needs the track again.
 */
const isForgotten = (error: unknown) =>
  (error as { code?: unknown } | undefined)?.code === 'TAKEN_OVER';

/**
 * Plays on a device on the network through node-mp3stream: a TV, a
 * receiver or a speaker. The device fetches the music from the server; this
 * sends it what to play, and follows the `playback.*` events of the device.
 * The server has the next few tracks, so the music goes on while the app
 * sleeps.
 */
export class RemoteOutput implements PlayerOutput {
  private track: Track | null = null;
  private mediaId?: string;
  private transport: PlaybackTransport = 'idle';
  /** Where it was last told it is, and when that was (performance.now()). */
  private positionMs = 0;
  private positionAt = 0;
  private durationMs?: number;
  /** How far the device has loaded the track, as last shown. */
  private loadedMs?: number;
  /** Whether `started` went out for this track. */
  private hasStarted = false;
  /** The media that ended: the next track follows, or it stopped. */
  private endedMedia?: string;
  /**
   * Where it was, in seconds, when it was stopped: the device has nothing
   * then, until a track is loaded.
   */
  private stoppedAt?: number;
  /** Another app plays its own music there: what the device says is about that. */
  private isDisplaced = false;
  /** The media this app played before: a late word of it says nothing about now. */
  private lastMedia?: string;
  /** The keys of the tracks the server plays after this one. */
  private queue: string[] = [];
  /** The playlist the JSMusicDB app that plays has, as sent: its ids and index. */
  private sentPlaylist = '';
  private sentArt = '';
  /** The sound as sent; undefined when what the device has is not known. */
  private sentSound?: string;
  /** The sound may have changed since it was last read. */
  private soundStale = false;
  private sendingSound = false;
  /** The latest sendNext: an earlier one, still looking up art, gives way. */
  private nextCall = 0;
  /** What the device said of a track the player has not moved to yet. */
  private ahead?: StateData;
  /** Counts up with each load: an older one's answer is late. */
  private generation = 0;
  private readonly loop = new SilentLoop();
  private readonly unsubscribe: () => void;

  constructor(
    readonly target: PlaybackTarget,
    private readonly targets: TargetsService,
    private readonly host: RemoteOutputHost,
    private readonly keyOf: (track: Track) => string,
  ) {
    const events = targets.on('playback', event => {
      if (event.targetId === target.id) this.onEvent(event);
    });
    let took = this.takesSound;
    // a DAC player takes it on a shared device only, and can be switched
    const list = targets.on('targets-change', () => {
      if (this.takesSound === took) return;
      took = this.takesSound;
      this.sentSound = undefined;
      if (took) void this.sendSound();
    });
    this.unsubscribe = () => {
      events();
      list();
    };
  }

  get paused() {
    return this.transport !== 'playing';
  }

  /** Whether it plays with the sound of this app. It can say so later on. */
  private get takesSound() {
    const { id, capabilities } = this.target;
    const now = this.targets.targets.find(target => target.id === id);
    return !!(now?.capabilities ?? capabilities).sound;
  }

  async load(
    track: Track,
    position: number,
    { paused }: { paused: boolean },
  ): Promise<LoadResult> {
    const generation = ++this.generation;
    if (!playsOnTarget(track)) {
      // Play is for this track, not for the one that was stopped
      if (this.stoppedAt !== undefined) {
        this.stoppedAt = undefined;
        this.track = track;
        this.mediaId = undefined;
      }
      this.fail(new Error(`${this.target.name} can't play a dropped file`));
      return 'failed';
    }
    const server = await getServer();
    if (generation !== this.generation) return 'superseded';
    if (!server) {
      this.fail(new Error('No node-mp3stream server configured'));
      return 'failed';
    }
    // a seek in the track that plays
    if (
      this.track &&
      this.mediaId &&
      !this.endedMedia &&
      this.stoppedAt === undefined &&
      this.keyOf(this.track) === this.keyOf(track)
    ) {
      return this.seek(server, track, position, paused, generation);
    }
    this.track = track;
    this.lastMedia = this.mediaId;
    this.mediaId = undefined;
    this.stoppedAt = undefined;
    this.isDisplaced = false;
    this.hasStarted = false;
    this.endedMedia = undefined;
    this.ahead = undefined;
    this.durationMs = undefined;
    this.loadedMs = undefined;
    this.setPosition(position * 1000);
    this.host.loadStart();
    const [item, next, sound] = await Promise.all([
      // the track that plays has its art, also before the app showed it
      queueItemWithArt(track, this.keyOf, { find: true }),
      // the next ones with the art the app has: sendNext looks the rest up
      this.nextItems(),
      this.takesSound ? this.host.sound() : undefined,
    ]);
    if (generation !== this.generation) return 'superseded';
    const playlist = this.handoverPlaylist();
    const { loadPlaybackMedia } =
      await import('../../api/node-mp3stream/playback');
    try {
      const loaded = await loadPlaybackMedia(server, this.target.id, item, {
        positionMs: Math.round(position * 1000),
        autoplay: !paused,
        next,
        ...(playlist && { playlist }),
        ...(sound && { sound }),
      });
      if (generation !== this.generation) return 'superseded';
      this.mediaId = loaded.mediaId;
      this.queue = next.map(item => item.metadata.id);
      this.sentArt = artKey(next);
      this.sentPlaylist = playlistKey(playlist);
      this.sentSound = sound && JSON.stringify(sound);
      this.onState({
        transport: loaded.state,
        mediaId: loaded.mediaId,
        trackId: this.keyOf(track),
      });
    } catch (error) {
      if (generation !== this.generation) return 'superseded';
      this.fail(error);
      return 'failed';
    }
    // at once, in the click that asked for it: a browser lets audio start then
    if (!paused) this.loop.play();
    void this.sendNext();
    void this.sendSound();
    return paused ? 'ready' : 'playing';
  }

  private async seek(
    server: string,
    track: Track,
    position: number,
    paused: boolean,
    generation: number,
  ): Promise<LoadResult> {
    const { seekPlaybackTarget, sendPlaybackCommand } =
      await import('../../api/node-mp3stream/playback');
    try {
      await seekPlaybackTarget(
        server,
        this.target.id,
        Math.round(position * 1000),
      );
      if (!paused && this.transport !== 'playing') {
        this.loop.play();
        await sendPlaybackCommand(server, this.target.id, 'play');
      }
    } catch (error) {
      if (generation !== this.generation) return 'superseded';
      if (isForgotten(error)) {
        this.mediaId = undefined;
        return this.load(track, position, { paused });
      }
      this.fail(error);
      return 'failed';
    }
    if (generation !== this.generation) return 'superseded';
    this.setPosition(position * 1000);
    this.host.seeked(position);
    return paused ? 'ready' : 'playing';
  }

  resume() {
    const track = this.track;
    if (!track) return;
    // on from where it was stopped
    if (this.stoppedAt !== undefined) {
      this.loop.play();
      void this.load(track, this.stoppedAt, { paused: false });
      return;
    }
    // nothing left on the device to play on: it plays the track again
    if (!this.mediaId || this.endedMedia || this.transport === 'idle') {
      this.host.reload(track);
      return;
    }
    this.loop.play();
    void this.command('play');
  }

  pause() {
    this.loop.pause();
    if (this.isDisplaced) return;
    void this.command('pause');
  }

  stop() {
    this.loop.pause();
    this.queue = [];
    if (this.mediaId && !this.endedMedia) this.stoppedAt ??= this.position();
    // a JSMusicDB app hears it after the last track too: it is let go
    if (this.mediaId && (!this.endedMedia || this.target.type === 'jsmusicdb'))
      void this.command('stop');
  }

  cancel() {
    ++this.generation;
    this.track = null;
  }

  /** The tracks to follow may have changed: the server gets them again. */
  preload() {
    void this.sendNext();
  }

  advance(track: Track): Advance | undefined {
    // the device moved on by itself, to the track the server had next
    if (!this.endedMedia || this.queue[0] !== this.keyOf(track))
      return undefined;
    this.queue.shift();
    this.track = track;
    this.mediaId = undefined;
    this.stoppedAt = undefined;
    this.hasStarted = false;
    this.endedMedia = undefined;
    this.durationMs = undefined;
    this.loadedMs = undefined;
    this.setPosition(0);
    const ahead = this.ahead;
    this.ahead = undefined;
    // once the player has moved to it
    setTimeout(() => {
      if (this.track !== track) return;
      if (ahead?.trackId === this.keyOf(track)) this.onState(ahead);
      void this.sendNext();
      void this.sendSound();
    });
    return 'switched';
  }

  position() {
    if (!this.track) return undefined;
    const elapsed =
      this.transport === 'playing' ? performance.now() - this.positionAt : 0;
    const ms = this.positionMs + elapsed;
    return (this.durationMs ? Math.min(ms, this.durationMs) : ms) / 1000;
  }

  currentTime() {
    return this.mediaId ? this.position() : undefined;
  }

  /** What the device plays, for the audio that plays along for the visualisers. */
  get followed(): Followed {
    return {
      track: this.track,
      position: this.endedMedia ? undefined : this.currentTime(),
      paused: this.paused,
      next: () => {
        const [next] = this.host.upcoming();
        return playsOnTarget(next) ? next : undefined;
      },
    };
  }

  /** The device works out the gain itself: it only hears whether to. */
  setGain() {
    this.soundChanged();
  }

  /** Something of how the music sounds here may have changed. */
  soundChanged() {
    void this.sendSound();
  }

  detach() {
    this.dispose();
  }

  /** This output is done with: it stops following the device. */
  dispose() {
    ++this.generation;
    this.unsubscribe();
    this.loop.dispose();
  }

  /** What the device plays now, asked of it. */
  async state(): Promise<PlaybackState | undefined> {
    const server = await getServer();
    if (!server) return undefined;
    const { getPlaybackState } =
      await import('../../api/node-mp3stream/playback');
    try {
      return await getPlaybackState(server, this.target.id);
    } catch (error) {
      console.warn(`Unable to read ${this.target.name}:`, error);
      return undefined;
    }
  }

  /** The plays on the device since then, oldest first. */
  async log(since?: Date): Promise<PlaybackLogEntry[]> {
    const server = await getServer();
    if (!server) return [];
    const { getPlaybackLog } =
      await import('../../api/node-mp3stream/playback');
    try {
      return await getPlaybackLog(server, this.target.id, since);
    } catch (error) {
      console.warn(`Unable to read the plays on ${this.target.name}:`, error);
      return [];
    }
  }

  /**
   * Takes on what the device plays, without loading it again: when the app
   * comes back, or opens while a device plays.
   */
  adopt(track: Track, state: PlaybackState) {
    ++this.generation;
    this.track = track;
    this.mediaId = state.mediaId;
    this.stoppedAt = undefined;
    this.isDisplaced = false;
    this.hasStarted = true;
    this.endedMedia = undefined;
    this.ahead = undefined;
    this.queue = [];
    this.sentSound = undefined;
    this.transport = state.transport;
    this.durationMs = state.durationMs;
    this.loadedMs = undefined;
    this.showLoaded(state.bufferedMs);
    this.setPosition(state.positionMs ?? 0);
    this.followLoop();
    void this.sendNext();
  }

  /**
   * Another app plays its own music on the device: this one is paused where
   * it was, and Play brings its track back there. Nothing goes to the device
   * until then, for its music is not this app's.
   */
  displace() {
    if (this.isDisplaced || !this.track) return;
    const position = this.position() ?? 0;
    ++this.generation;
    this.isDisplaced = true;
    this.stoppedAt ??= position;
    this.setPosition(position * 1000);
    this.transport = 'stopped';
    this.mediaId = undefined;
    this.ahead = undefined;
    this.queue = [];
    this.followLoop();
    this.host.paused(false);
    this.host.displaced();
  }

  /** Whether this is about media that another app sent to the device. */
  isForeign({ mediaId, trackId }: StateData) {
    return (
      !!mediaId &&
      !!this.mediaId &&
      !this.endedMedia &&
      mediaId !== this.mediaId &&
      mediaId !== this.lastMedia &&
      !!trackId &&
      !this.queue.includes(trackId)
    );
  }

  private onEvent(event: PlaybackEvent) {
    if (this.isDisplaced) return;
    switch (event.type) {
      case 'state':
        this.onState(event.data);
        if (event.data.reason === 'TAKEN_OVER') this.host.takenOver();
        return;
      case 'position': {
        const { mediaId, positionMs, durationMs, bufferedMs } = event.data;
        if (mediaId && mediaId !== this.mediaId) return;
        this.setPosition(positionMs);
        if (durationMs !== undefined) this.durationMs = durationMs;
        this.showLoaded(bufferedMs);
        this.host.time(
          positionMs / 1000,
          this.durationMs ? this.durationMs / 1000 : NaN,
        );
        return;
      }
      case 'ended':
        if (!this.mediaId || event.data.mediaId !== this.mediaId) return;
        this.endedMedia = event.data.mediaId;
        this.host.ended(false);
        return;
      case 'error':
        this.transport = 'error';
        this.followLoop();
        this.fail(new Error(event.data.error.message));
        return;
      case 'volume':
        return;
    }
  }

  private onState(data: StateData) {
    const key = this.track ? this.keyOf(this.track) : undefined;
    // the device plays the next track before the player moved to it
    if (data.trackId && data.trackId !== key) {
      if (this.isForeign(data)) {
        this.displace();
        return;
      }
      this.ahead = data;
      return;
    }
    if (data.mediaId) this.mediaId = data.mediaId;
    if (data.positionMs !== undefined) this.setPosition(data.positionMs);
    if (data.durationMs !== undefined) this.durationMs = data.durationMs;
    this.showLoaded(data.bufferedMs);
    const was = this.transport;
    this.transport = data.transport;
    this.followLoop();
    if (data.transport === 'playing') {
      if (!this.hasStarted) {
        this.hasStarted = true;
        this.host.started(this.positionMs / 1000);
      }
      if (was !== 'playing') this.host.playing();
      return;
    }
    if (
      was === 'playing' &&
      (data.transport === 'paused' ||
        data.transport === 'stopped' ||
        data.transport === 'idle')
    ) {
      const ended = !!this.endedMedia && this.endedMedia === this.mediaId;
      this.host.paused(ended);
    }
  }

  /** The silence on this device plays and pauses with the device. */
  private followLoop() {
    if (this.transport === 'playing') this.loop.play();
    else if (this.transport !== 'loading' && this.transport !== 'transitioning')
      this.loop.pause();
  }

  /** Only a DAC player says how far it has loaded the track. */
  private showLoaded(ms: number | undefined) {
    if (ms === undefined || ms === this.loadedMs) return;
    this.loadedMs = ms;
    this.host.buffered(0, ms);
  }

  private setPosition(ms: number) {
    this.positionMs = ms;
    this.positionAt = performance.now();
  }

  private nextItems({ find = false } = {}): Promise<PlaybackQueueItem[]> {
    const tracks: Track[] = [];
    for (const track of this.host.upcoming()) {
      if (tracks.length === NEXT_COUNT || !playsOnTarget(track)) break;
      tracks.push(track);
    }
    return Promise.all(
      tracks.map(track => queueItemWithArt(track, this.keyOf, { find })),
    );
  }

  /**
   * The whole playlist, for a JSMusicDB app: it plays on through it by
   * itself. Dropped files are left out, which it can't play; a playlist past
   * the limit is cut around the track.
   */
  private handoverPlaylist(): PlaybackHandoverPlaylist | undefined {
    if (this.target.type !== 'jsmusicdb') return undefined;
    const playlist = this.host.playlist();
    const track = playlist?.tracks[playlist.index];
    if (!playlist || !playsOnTarget(track)) return undefined;
    const trackIds: string[] = [];
    let index = 0;
    playlist.tracks.forEach((other, at) => {
      if (at === playlist.index) index = trackIds.length;
      if (playsOnTarget(other)) trackIds.push(this.keyOf(other));
    });
    const start = Math.max(
      0,
      Math.min(index - PLAYLIST_LIMIT / 2, trackIds.length - PLAYLIST_LIMIT),
    );
    return {
      ...(playlist.name && { name: playlist.name.slice(0, 200) }),
      trackIds: trackIds.slice(start, start + PLAYLIST_LIMIT),
      index: index - start,
    };
  }

  private async sendNext() {
    if (!this.mediaId || this.endedMedia) return;
    // the art of the next tracks is looked up now, so that it is there when
    // the device moves on to them
    const call = ++this.nextCall;
    const media = this.mediaId;
    const next = await this.nextItems({ find: true });
    if (call !== this.nextCall || this.mediaId !== media || this.endedMedia)
      return;
    const keys = next.map(item => item.metadata.id);
    const art = artKey(next);
    const playlist = this.handoverPlaylist();
    const sent = playlistKey(playlist);
    if (
      keys.join('\n') === this.queue.join('\n') &&
      art === this.sentArt &&
      sent === this.sentPlaylist
    )
      return;
    this.queue = keys;
    this.sentArt = art;
    this.sentPlaylist = sent;
    const server = await getServer();
    if (!server) return;
    const { setPlaybackNext } =
      await import('../../api/node-mp3stream/playback');
    try {
      await setPlaybackNext(server, this.target.id, next, playlist);
    } catch (error) {
      console.warn(
        `Unable to send the next tracks to ${this.target.name}:`,
        error,
      );
      this.queue = [];
      this.sentArt = '';
      this.sentPlaylist = '';
    }
  }

  /** Sends how the music sounds when that changed: one at a time, the last one last. */
  private async sendSound() {
    this.soundStale = true;
    if (this.sendingSound) return;
    this.sendingSound = true;
    while (this.soundStale) {
      this.soundStale = false;
      try {
        if (await this.sendSoundNow())
          await new Promise(resolve => setTimeout(resolve, SOUND_EVERY_MS));
      } catch (error) {
        this.sentSound = undefined;
        console.warn(`Unable to set the sound of ${this.target.name}:`, error);
      }
    }
    this.sendingSound = false;
  }

  /** Whether there was something to send. */
  private async sendSoundNow(): Promise<boolean> {
    // a load brings its own; `ahead` may be the music of another app
    if (!this.takesSound || !this.mediaId || this.endedMedia || this.ahead)
      return false;
    const media = this.mediaId;
    const [server, sound] = await Promise.all([getServer(), this.host.sound()]);
    const key = JSON.stringify(sound);
    if (!server || this.mediaId !== media || key === this.sentSound)
      return false;
    const { setPlaybackSound } =
      await import('../../api/node-mp3stream/playback');
    this.sentSound = key;
    await setPlaybackSound(server, this.target.id, sound);
    return true;
  }

  private async command(command: 'play' | 'pause' | 'stop') {
    const { generation } = this;
    const server = await getServer();
    if (!server) return;
    const { sendPlaybackCommand } =
      await import('../../api/node-mp3stream/playback');
    try {
      await sendPlaybackCommand(server, this.target.id, command);
    } catch (error) {
      const { track } = this;
      if (command === 'play' && track && isForgotten(error)) {
        // another track is on its way there by now
        if (generation !== this.generation) return;
        const position = this.position() ?? 0;
        this.mediaId = undefined;
        await this.load(track, position, { paused: false });
        return;
      }
      this.fail(error);
    }
  }

  private fail(error: unknown) {
    console.error(error);
    this.loop.pause();
    this.host.failed(error);
  }
}
