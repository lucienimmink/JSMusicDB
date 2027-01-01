import { LitElement } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import type {
  PlaybackNowPlaying,
  PlaybackRemoteCommand,
} from '../../api/node-mp3stream/playback';
import {
  followContext,
  navigationContext,
  playerContext,
  targetsContext,
} from '../../services/contexts';
import type { FollowedQueue } from '../../services/follow-service';
import { ServiceConsumer } from '../../services/service-consumer';
import { SettingWatch } from '../../services/setting-watch';
import buttons from '../../styles/buttons';
import controls from '../../styles/controls';
import dropped from '../../styles/dropped';
import motion from '../../styles/motion';
import pausedArt from '../../styles/paused-art';
import player from '../../styles/player';
import progress from '../../styles/progress-bar';
import responsive from '../../styles/responsive';
import seekbar from '../../styles/seekbar';
import { announceTrack } from '../../utils/announce-track';
import smallMuted from '../../styles/small-muted';
import type { SlideDirection } from '../../utils/animations';
import { clearAccentArt, playingAccentArt } from '../../utils/colour';
import { CANT_QUEUE, setFollowedMusic } from '../../utils/followed-music';
import { getTrackInfo } from '../../utils/lastfm';
import { sendHeart } from '../../utils/unsent';
import {
  PAUSE_PLAYER,
  PLAY_PLAYER,
  PLAY_PLAYER_START,
  shuffle,
  type Playlist,
} from '../../utils/player';
import { getLastFMUserName } from '../../utils/lastfm';
import { TrackChange } from '../../utils/track-change';
import musicdb, { type Track } from '../musicdb';
import { standInAlbum, standInArtist } from '../musicdb/local';
import { ToastEvent } from '../toast/toast-event';
import {
  handleMediaSession,
  mediaMetadata,
  showPosition,
  type MediaSessionActions,
} from './media-session';
import { handlePlaybackKeys } from './playback-keys';
import { renderFollowing, renderPlayerBar } from './player-view';
import { SilentLoop } from './remote-output';

/** The most tracks of a playlist the server takes: the spec's limit. */
const PLAYLIST_LIMIT = 10_000;

/** Why a button didn't work there, for the user. */
/** The most tracks one command takes: the spec's limit. */
const MAX_TRACKS = 10_000;

const failureText = (error: unknown, name: string) => {
  switch ((error as { code?: unknown } | undefined)?.code) {
    case 'AUTOPLAY_BLOCKED':
      return `Click in JSMusicDB on ${name} once to allow sound there`;
    case 'QUEUE_CHANGED':
      return `The playlist on ${name} just changed: choose again`;
    case 'MEDIA_NOT_FOUND':
    case 'MEDIA_NOT_REACHABLE':
      return `${name} can't play this track`;
    default:
      return `${name} doesn't respond`;
  }
};

/** A track that isn't in the collection here, such as a file dropped there. */
const standInTrack = ({
  trackId,
  title = 'Unknown track',
  artist = '',
  durationMs = 0,
}: PlaybackNowPlaying): Track => {
  const by = standInArtist(artist);
  return {
    id: trackId ?? `followed:${artist}:${title}`,
    title,
    credit: artist,
    artist: by,
    artists: [by],
    album: standInAlbum('', by),
    duration: durationMs,
    disc: 1,
    number: 1,
  } as unknown as Track;
};

/** The music a playlist starts there: the order it plays in, from `index`. */
const orderFrom = ({ tracks, index = 0 }: Playlist, shuffled: boolean) => {
  if (shuffled)
    return {
      tracks: [
        tracks[index],
        ...shuffle(tracks.filter((_track, at) => at !== index)),
      ].slice(0, PLAYLIST_LIMIT),
      index: 0,
    };
  const start = Math.max(
    0,
    Math.min(index - PLAYLIST_LIMIT / 2, tracks.length - PLAYLIST_LIMIT),
  );
  return {
    tracks: tracks.slice(start, start + PLAYLIST_LIMIT),
    index: index - start,
  };
};

/**
 * The player while this device follows another: it shows what plays there,
 * and its buttons are pressed there. It takes the place of the player, for
 * the pages too: they see the same events, and the playlist that plays
 * there as the current one. It makes no sound, and scrobbles nothing.
 */
@customElement('lit-follow-player')
export class FollowPlayer extends LitElement {
  @state()
  private track: Track | null = null;
  @state()
  private playlist: Playlist | undefined;
  @state()
  private isPlaying = false;
  @state()
  private isLoved = false;
  @state()
  private isShuffled = false;
  @state()
  private name: string | undefined;

  private readonly change = new TrackChange();
  private direction: SlideDirection = 'up';
  private art = '';
  private useDynamicAccentColor = false;
  private listenbrainzToken = '';
  /** The queue `playlist` was made of. */
  private queue: FollowedQueue | undefined;
  /** Where each track of `playlist` is in it. */
  private positions: number[] = [];
  /** Chosen here, until it is started. */
  private chosen: Playlist | undefined;
  /** Ends what follows the device; undefined while none is followed. */
  private session: AbortController | undefined;
  private syncs = 0;
  /** The lock screen shows the buttons only while the page plays something. */
  private readonly silence = new SilentLoop();

  private readonly targets = new ServiceConsumer(this, targetsContext);
  private readonly navigation = new ServiceConsumer(this, navigationContext);
  private readonly playback = new ServiceConsumer(this, playerContext);
  /* after the others: it uses them */
  private readonly follow = new ServiceConsumer(
    this,
    followContext,
    (follow, signal) => {
      const followed = () => (follow.followed ? this._start() : this._end());
      follow.on('followed-change', followed, { signal });
      follow.on('state-change', () => void this._sync(), { signal });
      signal.addEventListener('abort', () => this._end());
      followed();
    },
  );
  protected readonly dynamicThemeSetting = new SettingWatch(
    this,
    'dynamicTheme',
    (dynamicTheme, initial) => {
      this.useDynamicAccentColor = !!dynamicTheme;
      if (this.useDynamicAccentColor) playingAccentArt(this.art || null);
      else if (!initial) clearAccentArt();
    },
  );
  protected readonly listenBrainzSetting = new SettingWatch(
    this,
    'listenbrainzToken',
    token => (this.listenbrainzToken = token ?? ''),
  );

  static styles = [
    progress,
    seekbar,
    controls,
    responsive,
    buttons,
    player,
    pausedArt,
    smallMuted,
    motion,
    dropped,
  ];

  private readonly actions: MediaSessionActions = {
    togglePlayPause: () =>
      void this._send({ type: this.isPlaying ? 'pause' : 'play' }),
    // the bar stays, to play on from
    stop: () => void this._send({ type: 'pause' }),
    previous: () => void this._send({ type: 'previous' }),
    next: () => void this._send({ type: 'next' }),
    seek: seconds => this._seek(seconds),
  };

  private _start() {
    this.name = this.follow.value?.followed?.name;
    const playback = this.playback.value;
    if (this.session || !playback) return void this._sync();
    this.session = new AbortController();
    const { signal } = this.session;
    setFollowedMusic({
      playlist: () => this.playlist,
      choose: playlist => (this.chosen = playlist),
      append: tracks => this._append(tracks),
      leave: () => this.follow.value?.stop(),
    });
    playback.attachController(
      {
        startCurrentPlaylist: () => this._startChosen(),
        togglePlayPause: () => this.actions.togglePlayPause(),
        toggleLoved: () => this._toggleLoved(),
        previous: () => this.actions.previous(),
        next: () => this.actions.next(),
        setPosition: seconds => this._seek(seconds),
        toggleShuffle: () => this._toggleShuffled(),
        currentTime: () => (this.follow.value?.positionMs ?? 0) / 1000,
        refreshTrack: () => this.track ?? undefined,
      },
      signal,
    );
    playback.setAudioSource(undefined);
    playback.setError(false);
    handleMediaSession(this.actions);
    handlePlaybackKeys(this.actions, signal);
    // back from a locked phone or a hidden tab: where it is by now
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.visibilityState === 'visible')
          void this.targets.value?.refresh();
      },
      { signal },
    );
    const ticks = setInterval(() => this._tick(), 1000);
    signal.addEventListener('abort', () => clearInterval(ticks));
    void this._sync();
  }

  /** Not followed any more: the player of this device takes over again. */
  private _end() {
    if (!this.session) return;
    this.session.abort();
    this.session = undefined;
    this.syncs++;
    setFollowedMusic(undefined);
    this.silence.dispose();
    playingAccentArt(null);
    navigator.mediaSession.playbackState = 'none';
    this.navigation.value?.setNowPlayingTitle({ title: null, artist: null });
    const { track } = this;
    if (track) {
      track.isPlaying = false;
      track.isPaused = false;
      this.playback.value?.publishTrackUpdate({ track, type: PAUSE_PLAYER });
    }
    this.playback.value?.setShuffled(false);
  }

  /** Shows what the device plays now. The last one counts: tracks are looked up. */
  private async _sync(force = false) {
    const follow = this.follow.value;
    const state = follow?.state;
    if (!this.session || !follow || !state) return;
    const sync = ++this.syncs;
    const { queue } = follow;
    const mdb = await musicdb;
    let next: { playlist: Playlist; positions: number[] } | undefined;
    if (queue && queue !== this.queue) {
      const found = await Promise.all(
        queue.trackIds.map(id => mdb.findTrackById(id)),
      );
      const positions: number[] = [];
      const tracks = found.filter((track, at): track is Track => {
        if (track) positions.push(at);
        return !!track;
      });
      next = {
        positions,
        playlist: {
          name: queue.name ?? 'Playlist',
          type: 'remote',
          tracks,
          // it is in the order it plays already
          shuffledIndices: tracks.map((_track, at) => at),
        },
      };
    }
    const found = state.trackId && (await mdb.findTrackById(state.trackId));
    if (sync !== this.syncs) return;
    if (next && queue) {
      this.queue = queue;
      this.playlist = next.playlist;
      this.positions = next.positions;
    }

    const before = this.track;
    const stands = standInTrack(state);
    const track = found || (before?.id === stands.id ? before : stands);
    const wasAt = this.playlist?.index ?? 0;
    const at =
      state.index === undefined ||
      state.revision !== (this.queue?.revision ?? state.revision)
        ? -1
        : this.positions.indexOf(state.index);
    if (this.playlist && at >= 0) this.playlist.index = at;

    const isNew = track.id !== before?.id;
    const wasPlaying = this.isPlaying;
    const { isPlaying, positionMs } = follow;
    const jumped =
      !isNew && Math.abs((track.position ?? 0) - positionMs) > 2000;
    this.direction = !next && at >= 0 && at < wasAt ? 'down' : 'up';
    if (before && isNew) {
      before.isPlaying = false;
      before.isPaused = false;
    }
    this.track = track;
    this.isPlaying = isPlaying;
    track.isPlaying = isPlaying;
    track.isPaused = !isPlaying;
    track.position = positionMs;
    track.buffered = undefined;
    if (!track.duration && state.durationMs) track.duration = state.durationMs;
    this.requestUpdate();

    const playback = this.playback.value;
    const isShuffled = !!state.shuffled;
    if (isShuffled !== playback?.isShuffled) playback?.setShuffled(isShuffled);
    this.isShuffled = isShuffled;
    if (jumped) playback?.publishSeek(positionMs / 1000);
    if (isNew || next || force || wasPlaying !== isPlaying) {
      const update = {
        track,
        type: isPlaying ? PLAY_PLAYER_START : PAUSE_PLAYER,
        direction: this.direction,
      } as const;
      playback?.publishTrackUpdate(update);
      playback?.publishTrackChange(update);
    } else playback?.publishTrackUpdate({ track, type: PLAY_PLAYER });
    if (isNew) void this._findLoved(track);
    if (isPlaying) announceTrack(track);
    this._tellSystem(track, isPlaying);
  }

  private _tellSystem(track: Track, isPlaying: boolean) {
    const { mediaSession } = navigator;
    mediaSession.metadata = mediaMetadata(track, this.art);
    mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    if (isPlaying) this.silence.play();
    else this.silence.pause();
    this._showPosition(track);
    this.navigation.value?.setNowPlayingTitle(
      isPlaying
        ? { title: track.title, artist: track.credit }
        : { title: null, artist: null },
    );
  }

  private _showPosition(track: Track) {
    if (track.duration)
      showPosition((track.position ?? 0) / 1000, track.duration / 1000);
  }

  /** It moves on by itself between the messages, a second at a time. */
  private _tick() {
    const { track } = this;
    if (!track || !this.isPlaying) return;
    track.position = this.follow.value?.positionMs ?? 0;
    this.playback.value?.publishTrackUpdate({ track, type: PLAY_PLAYER });
    this._showPosition(track);
    this.requestUpdate();
  }

  private async _send(command: PlaybackRemoteCommand) {
    const name = this.name ?? 'The device';
    try {
      await this.follow.value?.send(command);
    } catch (error) {
      if (!this.session) return;
      console.warn('Unable to control the device:', error);
      this.dispatchEvent(new ToastEvent(failureText(error, name)));
      // the pages may be ahead of it
      void this._sync(true);
    }
  }

  private async _append(tracks: Track[]) {
    const name = this.name ?? 'the device';
    const follow = this.follow.value;
    if (!follow?.canAppend) throw new Error(CANT_QUEUE);
    try {
      await follow.send({
        type: 'append',
        trackIds: tracks.slice(0, MAX_TRACKS).map(({ id }) => id),
      });
    } catch (error) {
      console.warn('Unable to add to the playlist of the device:', error);
      throw new Error(
        (error as { code?: unknown } | undefined)?.code === 'MEDIA_NOT_FOUND'
          ? `${name} doesn't have this music`
          : failureText(error, name),
        { cause: error },
      );
    }
    return name;
  }

  private _seek(seconds: number) {
    void this._send({
      type: 'seek',
      positionMs: Math.max(0, Math.round(seconds * 1000)),
    });
  }

  private _toggleShuffled() {
    void this._send({ type: 'shuffle', shuffled: !this.isShuffled });
  }

  /** Plays what was chosen here on the device: a track of its queue, or other music. */
  private _startChosen() {
    const { chosen, queue } = this;
    this.chosen = undefined;
    if (!chosen) return void this._send({ type: 'play' });
    const at = chosen.index ?? 0;
    if (queue && chosen.tracks === this.playlist?.tracks) {
      const index = this.positions[at];
      if (index === undefined) return;
      void this._send({ type: 'jump', revision: queue.revision, index });
      return;
    }
    if (!chosen.tracks[at]) return;
    const { tracks, index } = orderFrom(chosen, this.isShuffled);
    void this._send({
      type: 'start',
      playlist: {
        name: chosen.name.slice(0, 200),
        trackIds: tracks.map(({ id }) => id),
        index,
      },
    });
  }

  private async _findLoved(track: Track) {
    this.isLoved = !!track.isLoved;
    try {
      const info = await getTrackInfo(track, await getLastFMUserName());
      if (this.track !== track) return;
      this.isLoved = info?.track?.userloved === '1';
      track.isLoved = this.isLoved;
    } catch (error) {
      console.warn('Unable to read whether the track is loved:', error);
    }
  }

  private _toggleLoved() {
    const { track } = this;
    if (!track) return;
    const isLoved = !this.isLoved;
    this.isLoved = isLoved;
    track.isLoved = isLoved;
    void sendHeart(track, isLoved, this.listenbrainzToken).then(taken => {
      if (taken || track.isLoved !== isLoved) return;
      track.isLoved = !isLoved;
      if (this.track === track) this.isLoved = !isLoved;
    });
  }

  private _setArt(event: CustomEvent<{ art: string }>) {
    this.art = event.detail.art;
    this.playback.value?.setArt(this.art || undefined);
    if (this.useDynamicAccentColor) playingAccentArt(this.art || null);
    if (this.track && this.session)
      navigator.mediaSession.metadata = mediaMetadata(this.track, this.art);
  }

  protected willUpdate() {
    this.change.show(this.track, this.direction);
  }

  render() {
    const stop = () => this.follow.value?.stop();
    return renderPlayerBar({
      change: this.change,
      track: this.track,
      playlist: this.playlist,
      isPlaying: this.isPlaying,
      isLoved: this.isLoved,
      isShuffled: this.isShuffled,
      hasErrorWhilePlaying: false,
      where: renderFollowing(this.name, stop),
      closeLabel: 'Stop following',
      onSeek: seconds => this._seek(seconds),
      onPrevious: () => this.actions.previous(),
      onTogglePlayPause: () => this.actions.togglePlayPause(),
      onNext: () => this.actions.next(),
      onToggleLoved: () => this._toggleLoved(),
      onToggleShuffled: () => this._toggleShuffled(),
      onClose: stop,
      onArt: event => this._setArt(event),
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lit-follow-player': FollowPlayer;
  }
}
