import { getFollowing, isFollowed } from '../../utils/following';
import { isBrowse } from '../../utils/views';
import { LitElement } from 'lit';
import { SettingWatch } from '../../services/setting-watch';
import { volumeService } from '../../services/volume-service';
import { customElement, property, state } from 'lit/decorators.js';
import buttons from '../../styles/buttons';
import controls from '../../styles/controls';
import player from '../../styles/player';
import progress from '../../styles/progress-bar';
import seekbar from '../../styles/seekbar';
import { announceTrack } from '../../utils/announce-track';
import responsive from '../../styles/responsive';
import pausedArt from '../../styles/paused-art';
import smallMuted from '../../styles/small-muted';
import motion from '../../styles/motion';
import dropped from '../../styles/dropped';
import {
  navigationContext,
  playerContext,
  pluginContext,
  receiverContext,
  targetsContext,
} from '../../services/contexts';
import type { NowPlayingSource } from '../../services/now-playing-publisher';
import { ReceiverError } from '../../services/receiver-error';
import type {
  FollowedController,
  HandoverPlaylist,
  LoadCommand,
  UpcomingCommand,
  ReceiverState,
} from '../../services/receiver-service';
import musicdb from '../musicdb';
import { get as getStored, set as setStored } from 'idb-keyval';
import type {
  PlaybackSound,
  PlaybackTarget,
} from '../../api/node-mp3stream/playback';
import { ServiceConsumer } from '../../services/service-consumer';
import type { SlideDirection } from '../../utils/animations';
import { TrackChange } from '../../utils/track-change';
import { clearAccentArt, playingAccentArt } from '../../utils/colour';
import { getLastFMUserName, getTrackInfo } from '../../utils/lastfm';
import {
  appendToCurrentPlaylist,
  PAUSE_PLAYER,
  PLAY_PLAYER,
  PLAY_PLAYER_START,
  currentDroppedPlaylist,
  getCurrentPlaylist,
  getCurrentTime,
  getIsShuffled,
  setCurrentPlaylist,
  setCurrentTime,
  setIsShuffled,
  shuffle,
  type Playlist,
} from '../../utils/player';
import type { Track } from '../musicdb';
import { hasCollectionAlbum, isLocalTrack } from '../musicdb/local';
import { getSettingByName } from '../../utils/settings';
import { flushUnsent, sendHeart } from '../../utils/unsent';
import {
  activePreset,
  sanitizeBalance,
  sanitizeEqSettings,
} from '../../utils/eq/model';
import { equalizerSound, takesEqualizer } from '../../utils/eq/target-sound';
import { ToastEvent } from '../toast/toast-event';
import { replayGain } from './audio-graph';
import { CANT_RESUME, LocalFileUrls } from './local-files';
import { LocalOutput } from './local-output';
import { NEXT_COUNT, type OutputEvents, type PlayerOutput } from './output';
import type { RemoteOutput } from './remote-output';
import type { ShadowAudio } from './shadow-audio';
import {
  handleMediaSession,
  mediaMetadata,
  showPosition,
  type MediaSessionActions,
} from './media-session';
import { handlePlaybackKeys } from './playback-keys';
import { renderPlayer } from './player-view';
import { PRELOAD_SECONDS } from './next-track';
import { PositionStore } from './position-store';
import { announcePlaying, sendScrobble, shouldScrobble } from './scrobbling';
import { sameFile, trackLength } from './segment';

/** Now playing shows a visualizer from this width (now-playing.ts in styles). */
const SHOWS_VISUALIZER = matchMedia('(min-width: 768px)');

/** Plays on another device: loaded with the first one that is chosen. */
let RemoteOutputClass: typeof RemoteOutput | undefined;
const loadRemoteOutput = async () => {
  RemoteOutputClass ??= (await import('./remote-output')).RemoteOutput;
};

/** Which end of a playlist this is, while its last track plays; else ''. */
const endOf = ({ type, index = 0, tracks }: Playlist) => {
  const last = tracks.at(-1);
  return last && index >= tracks.length - 1
    ? `${type} ${tracks.length} ${keyOf(last)}`
    : '';
};
/** Making the next playlist takes longer than this, in ms: a toast says so. */
const NEXT_PLAYLIST_TOAST_DELAY = 300;
const NO_NEXT_PLAYLIST = 'Unable to get the next playlist';
/** Playlists that another follows when they end (Preferences › Playback). */

/** A key for a track that stays the same once a dropped track matched. */
const keyOf = (track: Track) =>
  isLocalTrack(track) ? `local:${track.local.key}` : track.id;

/** How long music another device starts may take before a blocked browser is why, in ms. */
const BLOCKED_AFTER_MS = 1000;
const notAllowed = () =>
  new DOMException('Sound needs a click first.', 'NotAllowedError');

/** The start of the last play on a device that was scrobbled, in ms. */
const SCROBBLED_KEY = 'remote-scrobbled-at';
/**
 * A play scrobbled as it plays on a device started about then; the
 * server's play log has it a little later. Less than any track that counts.
 */
const LIVE_SCROBBLE_MARGIN_MS = 10_000;
/** Transports in which a device has a track. */
const HAS_TRACK = new Set(['playing', 'paused', 'loading', 'transitioning']);

export { CANT_RESUME } from './local-files';

@customElement('lit-player')
export class Album extends LitElement {
  @property()
  route = '';
  @state()
  playlist: Playlist | undefined;
  /* a state, so a resumed track shows at once, before the browser lets its
     audio start (after the first click on the page) */
  @state()
  track: Track | null = null;
  @state()
  isPlaying = false;
  hasScrobbled = false;
  @state()
  isLoved = false;
  art = '';
  @state()
  isShuffled = false;
  useDynamicAccentColor = false;
  @state()
  hasErrorWhilePlaying = false;
  doNavigateToAlbum = false;
  listenbrainzToken = '';
  @state()
  private audioGeneration = 0;
  private listeners: AbortController | undefined;

  private readonly change = new TrackChange();
  /** Which way the titles slide when the track changes. */
  private titleDirection: SlideDirection = 'up';

  /** Plays on this device. */
  private readonly localOutput: LocalOutput = new LocalOutput(
    {
      ...this._outputEvents(() => this.output === this.localOutput),
      element: deck =>
        this.renderRoot?.querySelector<HTMLAudioElement>(
          `audio[data-deck="${deck}"]`,
        ) ?? null,
      renewAudio: () => {
        this.audioGeneration++;
        return this.updateComplete;
      },
      sourceChanged: source => this.playback.value?.setAudioSource(source),
      localUrl: track =>
        this.localFiles.url(track, this.playlist?.tracks ?? [track], () =>
          this._dropUnreadable(),
        ),
      gain: async track => {
        this.replayGainOn = !!(await getSettingByName('replaygain'));
        return this.replayGainOn ? replayGain(this.playlist, track) : 0;
      },
    },
    keyOf,
  );
  /** Where the track plays: this device, or a device on the network. */
  private output: PlayerOutput = this.localOutput;
  /** The device on the network the music plays on, by name. */
  @state()
  private playingOn: string | undefined;
  /** The device that plays on this one, by name ('' without one); undefined while none does. */
  @state()
  private controlledBy: string | undefined;
  /** A command from another device waits for the track to play. */
  private remoteStart:
    { resolve: () => void; reject: (error: Error) => void } | undefined;
  /** A track played from another device ended: it waits for the next one. */
  private remoteEnded = false;
  /** Switching to a device: where the music played before, to go back if it fails. */
  private switching:
    { from: PlaybackTarget | undefined; wasPlaying: boolean } | undefined;
  /** Taking over the music from another device, until it is this one's own. */
  private takingOver: Promise<void> = Promise.resolve();
  /** The output while another device plays the music. */
  private get remote() {
    return this.output === this.localOutput
      ? undefined
      : (this.output as RemoteOutput);
  }
  /**
   * What an output tells the player, while it is the output that plays: an
   * output that was switched away from may still be finishing.
   */
  private _outputEvents(isCurrent: () => boolean): OutputEvents {
    const live =
      <A extends unknown[]>(handler: (...args: A) => void) =>
      (...args: A) => {
        // replaced by the player that follows another device: not heard any more
        if (this.isConnected && isCurrent()) handler(...args);
      };
    return {
      started: live(position => void this._onstarted(position)),
      playing: live(() => this._onplay()),
      paused: live(ended => this._onpause(ended)),
      time: live((position, duration) =>
        this._ontimeupdate(position, duration),
      ),
      ended: live(atSegmentEnd => this._onended(atSegmentEnd)),
      buffered: live((start, end) => this._onprogress(start, end)),
      loadStart: live(() => this._onloadstart()),
      seeked: live(position => this._onseeked(position)),
      failed: live(error => this._handlePlaybackError(error)),
      reload: live(track => void this._play(0, track)),
    };
  }
  /** The whole second last published: positions go out once a second, and
   *  the progress bars glide in between (CSS). */
  private publishedSecond = -1;
  private readonly position = new PositionStore();
  /** Stopped, not paused: no track is playing or paused until it plays again. */
  private isStopped = false;
  private readonly localFiles = new LocalFileUrls();
  /** The playlist that ended, while the one that follows it is being made. */
  private continuing: Playlist | undefined;
  /**
   * The playlist that follows, made while the last track of this one plays.
   * `after` is what it follows; it has no `playlist` while it is being made,
   * when that failed, and when nothing is to follow.
   */
  private prepared:
    | {
        after: string;
        made: Promise<Playlist | undefined>;
        playlist?: Playlist;
      }
    | undefined;
  /** A restored dropped file waits for the user to allow its folder. */
  private waitingForAccess: number | undefined;
  /** What plays along for the visualisers, and with which device. */
  private shadow: ShadowAudio | undefined;
  private shadowed: RemoteOutput | undefined;
  /** Whether ReplayGain is on, as last read: a track that follows needs it at once. */
  private replayGainOn = false;
  /* before the player service: restoring needs to know the device */
  private readonly targets = new ServiceConsumer(
    this,
    targetsContext,
    (targets, signal) => {
      targets.on(
        'selected-change',
        ({ target }) => void this._setTarget(target),
        {
          signal,
        },
      );
      // the server restarted, or the network was away: the device played on
      targets.on(
        'selected-back',
        ({ target }) => {
          const { remote } = this;
          if (remote?.target.id === target.id) void this._catchUp(remote);
        },
        { signal },
      );
    },
  );
  private readonly playback = new ServiceConsumer(
    this,
    playerContext,
    (playback, signal) => {
      playback.setAudioSource(
        this.output === this.localOutput
          ? this.localOutput.audioSource
          : this.shadow?.source,
      );
      playback.on('visualizing-change', () => void this._syncShadow(), {
        signal,
      });
      playback.attachController(
        {
          startCurrentPlaylist: () => this._startCurrentPlaylist(),
          loadCurrentPlaylist: () => this._loadCurrentPlaylist(),
          togglePlayPause: () => this._togglePlayPause(),
          toggleLoved: () => this._toggleLoved(),
          previous: () => void this._previous(),
          next: () => void this._next(),
          setPosition: seconds => void this._play(seconds),
          toggleShuffle: () => this._toggleShuffled(),
          currentTime: () => this._currentTime(),
          refreshTrack: () => this._refreshTrack(),
          replaceTrack: (track, replacement) =>
            void this._replaceTrack(track, replacement),
          playlistExtended: () => this._extended(),
        },
        signal,
      );
      if (!this.restoring)
        this.restoring = this._restore(playback.takePending());
    },
  );
  /** The buttons here, for a device that follows this one. */
  private readonly followed: FollowedController = {
    play: async () => {
      if (this.isPlaying) return;
      if (this.waitingForAccess !== undefined || this._isBlocked)
        throw new ReceiverError(
          'AUTOPLAY_BLOCKED',
          'The music plays only after a click in the app.',
        );
      await this._startsWith(() => this._togglePlayPause());
    },
    pause: async () => {
      if (this.isPlaying) this.output.pause();
    },
    next: () => this._startsWith(() => this._next()),
    previous: () => this._startsWith(() => this._previous()),
    seek: positionMs =>
      this._play(positionMs / 1000, null, { paused: !this.isPlaying }),
    shuffle: shuffled => {
      if (shuffled !== this.isShuffled) this._toggleShuffled();
    },
    jump: index => this._startsWith(() => this._jump(index)),
    start: playlist => this._startsWith(() => this._startFor(playlist)),
    append: trackIds => this._append(trackIds),
    nowPlaying: () => this._nowPlaying(),
  };
  /** Another device of the account plays on this one, through the server. */
  private readonly receiver = new ServiceConsumer(
    this,
    receiverContext,
    (receiver, signal) => {
      this.controlledBy = receiver.controlledBy;
      receiver.on(
        'controlled-change',
        ({ controlledBy }) => (this.controlledBy = controlledBy),
        { signal },
      );
      receiver.attachController(
        {
          load: command => this._loadFromRemote(command),
          upcoming: command => void this._remoteUpcoming(command),
          play: () => this._remotePlay(),
          pause: async () => this.output.pause(),
          stop: async () => this._stop(),
          seek: async positionMs => {
            this.remoteEnded = false;
            await this._play(positionMs / 1000, null, {
              paused: !this.isPlaying,
            });
          },
          state: () => this._receiverState(),
          followed: this.followed,
          takeOver: keep => (this.takingOver = this._takeOver(keep)),
        },
        signal,
      );
    },
  );
  /** Restoring the playlist, once, when the player starts. */
  private restoring: Promise<void> | undefined;
  private readonly navigation = new ServiceConsumer(this, navigationContext);
  private readonly plugins = new ServiceConsumer(this, pluginContext);
  protected readonly dynamicThemeSetting = new SettingWatch(
    this,
    'dynamicTheme',
    (dynamicTheme, initial) => {
      this.useDynamicAccentColor = !!dynamicTheme;
      if (initial) return;
      if (this.useDynamicAccentColor) this._setDynamicAccentColor();
      else clearAccentArt();
    },
  );
  protected readonly replayGainSetting = new SettingWatch(
    this,
    'replaygain',
    () => void this._setGain(),
    { read: false },
  );
  protected readonly followSetting = new SettingWatch(
    this,
    'followTrack',
    followTrack => (this.doNavigateToAlbum = !!followTrack),
  );
  protected readonly listenBrainzSetting = new SettingWatch(
    this,
    'listenbrainzToken',
    token => (this.listenbrainzToken = token ?? ''),
  );
  // a change carries its value: the equalizer page sends changes before
  // it stores them, so they are heard at once
  protected readonly eqSetting = new SettingWatch(this, 'eq', eq =>
    this._setEq(eq),
  );
  protected readonly balanceSetting = new SettingWatch(
    this,
    'balance',
    balance => {
      this.localOutput.setBalance(sanitizeBalance(balance));
      this.sound.balance = balance;
      this.remote?.soundChanged();
    },
  );
  protected readonly soundTargetsSetting = new SettingWatch(
    this,
    'soundTargets',
    targets => {
      this.sound.targets = targets ?? [];
      this.remote?.soundChanged();
    },
  );
  /** As they are heard here now, which can be before they are stored. */
  private readonly sound: {
    eq?: unknown;
    balance?: unknown;
    targets: string[];
  } = { targets: [] };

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
  constructor() {
    super();
    getIsShuffled().then(isShuffled => {
      if (isShuffled) {
        this._toggleShuffled();
      }
    });
    handleMediaSession(this.keyActions);
  }
  /** What the media keys do, and the shortcuts for keyboards without them. */
  private readonly keyActions: MediaSessionActions = {
    togglePlayPause: () => this._togglePlayPause(),
    stop: () => this._stop(),
    previous: () => void this._previous(),
    next: () => void this._next(),
    // what is paused stays paused
    seek: seconds =>
      void this._play(seconds, null, { paused: !this.isPlaying }),
  };
  _shuffleCollection(playlist = this.playlist) {
    if (playlist && !playlist.shuffledIndices) {
      playlist.shuffledIndices = shuffle(
        playlist.tracks.map((_track, index) => index),
      );
    }
  }
  connectedCallback() {
    super.connectedCallback();
    this.listeners = new AbortController();
    const { signal } = this.listeners;
    handlePlaybackKeys(this.keyActions, signal);
    const setVolume = () => this.localOutput.setVolume(volumeService.gain);
    volumeService.on('change', setVolume, { signal });
    setVolume();
    window.addEventListener('pagehide', this._flushPosition, { signal });
    document.addEventListener('visibilitychange', this._flushPosition, {
      signal,
    });
    // scrobbles and hearts a service missed: when it may answer again
    void flushUnsent();
    window.addEventListener('online', () => void flushUnsent(), { signal });
    // what plays along costs data: not while nobody sees it
    document.addEventListener('visibilitychange', this._syncShadow, { signal });
    SHOWS_VISUALIZER.addEventListener('change', this._syncShadow, { signal });
    // back from a locked phone or a hidden tab: what the device did meanwhile
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.visibilityState !== 'visible') return;
        void flushUnsent();
        const { remote } = this;
        if (remote) void this._catchUp(remote);
      },
      { signal },
    );
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.listeners?.abort();
    this.listeners = undefined;
    this._flushPosition();
    this.output.detach();
    void this._syncShadow();
    this.playback.value?.setAudioSource(undefined);
    playingAccentArt(null);
  }
  private _flushPosition = () => {
    const position = this.output.position();
    if (position !== undefined && this.track)
      this.position.save(position, true);
  };
  /**
   * A dropped playlist after a restart: the tracks that could not be saved
   * are gone, and the user is told so (the playlists page says it too).
   */
  private _restored(playlist: Playlist | undefined) {
    if (playlist?.dropped?.unresumable) {
      this.dispatchEvent(new ToastEvent(CANT_RESUME));
    }
    return playlist;
  }
  /**
   * The player starts: it does what it was asked before it was there, or
   * resumes the playlist where it was. A drop asks it to load, and waits.
   */
  private async _restore(
    pending: 'start' | 'load' | 'remote' | 'paused' | undefined,
  ) {
    // another device sends a track: that takes the place of the playlist
    if (pending === 'remote') return;
    if (pending === 'start') return this._startCurrentPlaylist();
    if (pending === 'load') return this._readyCurrentPlaylist();
    this.playlist = await this._restored(await getCurrentPlaylist());
    if (!this.playlist?.tracks.length) return;
    const time = Number((await getCurrentTime()) || 0);
    // a device on the network: what it plays, or the track ready there
    const remote = await this._restoreTarget();
    if (remote && (await this._catchUp(remote))) return;
    await this._play(time, null, { paused: !!remote || pending === 'paused' });
    // the pages still show what the device played that was followed
    if (pending === 'paused' && this.track)
      this.playback.value?.publishTrackUpdate({
        track: this.track,
        type: PAUSE_PLAYER,
      });
  }
  /** The device chosen before, when it is there: it plays there again. */
  private async _restoreTarget() {
    const targets = this.targets.value;
    if (!targets) return undefined;
    await targets.restore();
    if (!targets.selectedId) return undefined;
    if (!targets.selected) await targets.refresh();
    const target = targets.selected;
    if (!target?.available) return undefined;
    await loadRemoteOutput();
    // the list coming in may have switched to it already
    if (this.remote?.target.id !== target.id) this._useOutput(target);
    return this.remote;
  }
  /**
   * Plays on `target` from now on, or on this device when undefined: the
   * track moves along, from where it is.
   */
  private async _setTarget(target: PlaybackTarget | undefined) {
    if (target && !RemoteOutputClass) {
      await loadRemoteOutput();
      // another one was chosen meanwhile, or the music is there already
      if (this.targets.value?.selected?.id !== target.id) return;
    }
    const { remote } = this;
    if (target?.id === remote?.target.id) return;
    // played from another device: it is this one's own from now on
    if (target) await this._ownMusic();
    const position = this.output.position() ?? 0;
    const wasPlaying = this.isPlaying;
    const previous = this.output;
    this._useOutput(target);
    // after the switch: what it tells now is not heard
    previous.stop();
    if (previous !== this.localOutput) previous.detach();
    const track = this.track;
    if (!track) return;
    this.switching = target && { from: remote?.target, wasPlaying };
    try {
      await this._play(position, track, { paused: !wasPlaying });
    } finally {
      this.switching = undefined;
    }
  }
  /** The device chosen didn't play: the music goes back to where it played. */
  private async _switchBack(
    failed: PlaybackTarget,
    { from, wasPlaying }: NonNullable<typeof this.switching>,
  ) {
    this.hasErrorWhilePlaying = false;
    this.playback.value?.setError(false);
    this.isPlaying = wasPlaying;
    this.dispatchEvent(
      new ToastEvent(
        `${failed.name} didn't play the music: back to ${from?.name ?? 'this device'}`,
      ),
    );
    await this.targets.value?.select(from?.id);
  }
  /** A device can't play a dropped file: from now on it plays here. */
  private _playHere(remote: RemoteOutput) {
    this._useOutput(undefined);
    // after the switch: what it tells now is not heard
    remote.stop();
    remote.detach();
    this.dispatchEvent(
      new ToastEvent(
        `${remote.target.name} can't play a dropped file: it plays on this device`,
      ),
    );
    void this.targets.value?.select(undefined);
  }
  private _useOutput(target: PlaybackTarget | undefined) {
    const targets = this.targets.value;
    if (target && targets && RemoteOutputClass) {
      const remote: RemoteOutput = new RemoteOutputClass(
        target,
        targets,
        {
          ...this._outputEvents(() => this.output === remote),
          upcoming: () => this._upcomingTracks(NEXT_COUNT),
          playlist: () => this._playOrder(),
          sound: () => this._soundFor(target.id),
          takenOver: () => {
            if (this.output === remote) void this._takenOver(remote);
          },
          displaced: () => {
            if (this.output !== remote) return;
            this.dispatchEvent(
              new ToastEvent(`Another app plays on ${target.name} now`),
            );
          },
        },
        keyOf,
      );
      this.output = remote;
      this.playingOn = target.name;
      // the visualisers get no audio, unless it plays along here
      this.playback.value?.setAudioSource(undefined);
      void this._syncShadow();
      void this._markScrobbled();
    } else {
      this.output = this.localOutput;
      this.playingOn = undefined;
      void this._syncShadow();
      this.playback.value?.setAudioSource(this.localOutput.audioSource);
    }
  }
  /**
   * While a DAC player plays and a visualizer shows, the music plays along
   * here without a sound, for the visualizer to listen to.
   */
  private _syncShadow = async () => {
    const wanted = () => {
      const { remote } = this;
      return this.isConnected &&
        remote?.target.output &&
        (this.playback.value?.visualizingApart ||
          (this.playback.value?.visualizing &&
            SHOWS_VISUALIZER.matches &&
            document.visibilityState === 'visible'))
        ? remote
        : undefined;
    };
    if (this.shadow && wanted() !== this.shadowed) {
      this.shadow.dispose();
      this.shadow = undefined;
      if (this.output !== this.localOutput)
        this.playback.value?.setAudioSource(undefined);
    }
    if (this.shadow || !wanted()) return;
    const { ShadowAudio } = await import('./shadow-audio');
    const remote = wanted();
    if (!remote || this.shadow) return;
    this.shadowed = remote;
    this.shadow = new ShadowAudio(() => remote.followed);
    this.playback.value?.setAudioSource(this.shadow.source);
  };
  /**
   * The JSMusicDB app that played took the music over: what it played is
   * scrobbled from the log, and this one goes back to itself, paused.
   */
  private async _takenOver(remote: RemoteOutput) {
    this.isPlaying = false;
    this.dispatchEvent(
      new ToastEvent(`${remote.target.name} plays the music now`),
    );
    await this._scrobblePlaysOn(remote);
    await this.targets.value?.select(undefined);
  }
  /** The tracks after this one, as they play: for a device, to go on by itself. */
  private _upcomingTracks(count: number): Track[] {
    const { playlist } = this;
    if (!playlist) return [];
    const tracks: Track[] = [];
    const first = (playlist.index ?? 0) + 1;
    for (let index = first; index < first + count; index++) {
      if (index >= playlist.tracks.length) break;
      const track = this._trackAt(index);
      if (track) tracks.push(track);
    }
    return tracks;
  }
  /** The whole playlist in the order it plays, for a JSMusicDB app that plays it. */
  private _playOrder() {
    const { playlist } = this;
    if (!playlist) return undefined;
    const tracks: Track[] = [];
    let index = 0;
    for (let at = 0; at < playlist.tracks.length; at++) {
      const track = this._trackAt(at);
      if (!track) continue;
      if (at === (playlist.index ?? 0)) index = tracks.length;
      tracks.push(track);
    }
    return { name: playlist.name, tracks, index };
  }
  /**
   * The app is back, or opens, while a device plays: it follows what the
   * device plays, and scrobbles what played meanwhile. False when the
   * device plays nothing of the playlist.
   */
  private async _catchUp(remote: RemoteOutput): Promise<boolean> {
    const state = await remote.state();
    if (this.output !== remote) return false;
    await this._scrobblePlaysOn(remote);
    if (!state?.trackId || !HAS_TRACK.has(state.transport)) return false;
    const playlist = this.playlist;
    if (!playlist) return false;
    let index = -1;
    for (let at = 0; at < playlist.tracks.length; at++) {
      const track = this._trackAt(at);
      if (track && keyOf(track) === state.trackId) {
        index = at;
        break;
      }
    }
    const track = index < 0 ? undefined : this._trackAt(index);
    // the music of another app
    if (!track && remote.isForeign(state)) remote.displace();
    if (!track || this.output !== remote) return false;
    const changed = !this.track || keyOf(this.track) !== keyOf(track);
    playlist.index = index;
    this.track = track;
    this.isStopped = false;
    this.position.closed = false;
    this.waitingForAccess = undefined;
    remote.adopt(track, state);
    track.position = state.positionMs ?? 0;
    if (changed) {
      this.hasScrobbled = false;
      this.publishedSecond = -1;
      void setCurrentPlaylist(playlist);
      this._onloadstart();
      this._scheduleTrackUpdate();
    }
    if (state.transport === 'playing') this._onplay();
    else this._onpause();
    return true;
  }
  /** Starts the device's play log from now, the first time it plays there. */
  private async _markScrobbled() {
    if (!(await getStored<number>(SCROBBLED_KEY)))
      await setStored(SCROBBLED_KEY, Date.now()).catch(() => {});
  }
  /**
   * Scrobbles the plays on the device since the last one scrobbled, each
   * with the time it started: they played while the app slept.
   */
  private async _scrobblePlaysOn(remote: RemoteOutput) {
    const since = await getStored<number>(SCROBBLED_KEY).catch(() => undefined);
    if (!since) return this._markScrobbled();
    let last = since;
    for (const entry of await remote.log(new Date(since))) {
      const startedAt = Date.parse(entry.startedAt);
      if (!(startedAt > last)) continue;
      last = startedAt;
      const track = this.playlist?.tracks.find(
        other => keyOf(other) === entry.trackId,
      );
      if (!track) continue;
      const played = {
        ...track,
        duration: entry.durationMs ?? track.duration,
        position: entry.playedMs,
      };
      if (!shouldScrobble(played)) continue;
      await this._sendScrobble(
        track,
        this.listenbrainzToken,
        !!track.isLoved,
        new Date(startedAt),
      );
    }
    if (last !== since) await setStored(SCROBBLED_KEY, last).catch(() => {});
  }
  /** Whether what plays was sent from another device. */
  private get _isRemote() {
    return this.playlist?.type === 'remote';
  }
  /**
   * Plays a track another device sent, from this device's collection, as a
   * playlist of its own that is not remembered; what played here stops.
   */
  private async _loadFromRemote({
    trackId,
    positionMs,
    autoplay,
    next,
    playlist,
  }: LoadCommand) {
    const mdb = await musicdb;
    const track = await mdb.findTrackById(trackId);
    if (!track)
      throw new ReceiverError(
        'MEDIA_NOT_FOUND',
        'This track is not in the collection here.',
      );
    // plays here, not on a device on the network
    if (this.targets.value?.selected)
      await this.targets.value.select(undefined);
    const { tracks, index } = await this._remoteTracks(track, next, playlist);
    this.playlist = {
      name:
        playlist?.name ||
        `Played from ${this.controlledBy || 'another device'}`,
      type: 'remote',
      tracks,
      index,
      shuffledIndices: tracks.map((_track, index) => index),
    };
    this.position.held = true;
    this.remoteEnded = false;
    this.hasScrobbled = false;
    if (!autoplay) {
      await this._play(positionMs / 1000, track, { paused: true });
      return;
    }
    const started = this._awaitRemoteStart();
    await this._play(positionMs / 1000, track);
    await started;
  }
  /**
   * The tracks of a playlist another device plays here, in play order, and
   * where `track` is in it: its whole playlist when it sends it, else the
   * track and the few after it. Tracks not in this collection are left out.
   */
  private async _remoteTracks(
    track: Track,
    next: readonly string[],
    playlist: HandoverPlaylist | undefined,
  ) {
    const mdb = await musicdb;
    if (playlist) {
      const found = await Promise.all(
        playlist.trackIds.map(id => mdb.findTrackById(id)),
      );
      const tracks: Track[] = [];
      let index = -1;
      found.forEach((other, at) => {
        if (!other) return;
        if (at === playlist.index && other.id === track.id)
          index = tracks.length;
        tracks.push(at === playlist.index ? track : other);
      });
      if (index >= 0) return { tracks, index };
    }
    return { tracks: [track, ...(await mdb.findTracksByIds(next))], index: 0 };
  }
  /** What plays after the track changed on the device that plays here. */
  private async _remoteUpcoming({ next, playlist }: UpcomingCommand) {
    const current = this.playlist;
    const track = this.track;
    if (current?.type !== 'remote' || !track) return;
    const { tracks, index } = await this._remoteTracks(track, next, playlist);
    // a track of its own was chosen here meanwhile
    if (this.playlist !== current) return;
    current.tracks = tracks;
    current.index = index;
    current.shuffledIndices = tracks.map((_track, index) => index);
    if (playlist?.name) current.name = playlist.name;
  }
  /**
   * The end of a track another device plays here: the next of its playlist
   * follows, as gapless as here. At the end it stops, and that device hears.
   */
  private _remoteAdvance(atSegmentEnd: boolean) {
    const playlist = this.playlist;
    const index = playlist?.index ?? 0;
    if (!playlist || index >= playlist.tracks.length - 1) {
      this.output.pause();
      this.remoteEnded = true;
      this.receiver.value?.changed();
      return;
    }
    const current = playlist.tracks[index];
    if (current) {
      current.isPlaying = false;
      current.isPaused = false;
    }
    playlist.index = index + 1;
    const track = this._getTrackAtCurrentIndex();
    if (!track) return;
    track.isPlaying = false;
    this.titleDirection = 'up';
    const followed = this.output.advance(track, {
      atSegmentEnd,
      gain: this.replayGainOn ? replayGain(playlist, track) : 0,
    });
    if (followed === 'continued') this._continueInFile(track);
    else if (followed === 'switched') this._switchTo(track);
    else void this._play(0, track);
    this.receiver.value?.changed();
  }
  /** Plays on after a pause, for another device. */
  private async _remotePlay() {
    if (this.remoteEnded) return;
    const started = this._awaitRemoteStart();
    this.output.resume();
    await started;
  }
  /** Resolves once the audio plays; fails as the browser refused it. */
  private _awaitRemoteStart() {
    this.remoteStart?.resolve();
    return new Promise<void>((resolve, reject) => {
      const waiting = { resolve, reject };
      this.remoteStart = waiting;
      // the audio waits for a click without a word: that device hears why
      setTimeout(() => {
        if (this.remoteStart === waiting && this._isBlocked)
          this._remoteStarted(notAllowed());
      }, BLOCKED_AFTER_MS);
    });
  }
  /** Whether this device makes no sound before a first click in the app. */
  private get _isBlocked() {
    return this.output === this.localOutput && this.localOutput.isBlocked;
  }
  private _remoteStarted(error?: unknown) {
    const waiting = this.remoteStart;
    if (!waiting) return;
    this.remoteStart = undefined;
    if (error === undefined) waiting.resolve();
    else
      waiting.reject(
        error instanceof DOMException && error.name === 'NotAllowedError'
          ? new ReceiverError(
              'AUTOPLAY_BLOCKED',
              'The browser plays sound only after a click in the app.',
            )
          : new ReceiverError(
              'MEDIA_NOT_REACHABLE',
              error instanceof Error ? error.message : String(error),
            ),
      );
  }
  /** Does what starts music, and waits for it to play; fails as the browser refused it. */
  private async _startsWith(action: () => unknown) {
    const started = this._awaitRemoteStart();
    // it may fail before the action is done: it is heard after that
    started.catch(() => {});
    await action();
    // the end of the playlist: nothing starts
    if (this.isStopped || !this.track) return;
    await started;
  }
  /** The track that played makes room for another one, in the lists as well. */
  private _leaveTrack() {
    if (!this.track) return;
    this.track.isPlaying = false;
    this.track.isPaused = false;
  }
  /** Plays the track at this place in the playlist, in the order it plays. */
  private async _jump(index: number) {
    await this._ownMusic();
    const playlist = this.playlist;
    if (!playlist) return;
    this._leaveTrack();
    playlist.index = index;
    await this._play(0, this._trackAt(index) ?? null);
  }
  /** Plays what a device that follows this one chose, as this one's own playlist. */
  private async _startFor({ name, trackIds, index }: HandoverPlaylist) {
    const chosen = trackIds[index];
    const track =
      chosen === undefined
        ? undefined
        : await (await musicdb).findTrackById(chosen);
    if (!track)
      throw new ReceiverError(
        'MEDIA_NOT_FOUND',
        'This track is not in the collection here.',
      );
    const found = await this._remoteTracks(track, [], {
      trackIds,
      index,
    });
    this._letGo();
    this._leaveTrack();
    this.hasScrobbled = false;
    const playlist: Playlist = {
      name: name || 'Playlist',
      type: 'playlist',
      ...found,
      // it is in the order it plays already
      shuffledIndices: found.tracks.map((_track, at) => at),
    };
    this.playlist = playlist;
    await setCurrentPlaylist(playlist);
    await this._play(0, track);
  }
  /** Adds what a device that follows this one chose, as the Queue button here does. */
  private async _append(trackIds: string[]) {
    if (!this.track || this.isStopped)
      throw new ReceiverError('TARGET_UNAVAILABLE', 'Nothing plays here.');
    const tracks = await (await musicdb).findTracksByIds(trackIds);
    if (!tracks.length)
      throw new ReceiverError(
        'MEDIA_NOT_FOUND',
        'None of these tracks is in the collection here.',
      );
    await this._ownMusic();
    await appendToCurrentPlaylist(tracks);
  }
  /** The current playlist got longer, while its track plays on. */
  private async _extended() {
    // what another device plays here is not the current playlist
    if (this._isRemote) return;
    const playlist = await getCurrentPlaylist();
    if (!playlist) return;
    const ended = this.continuing;
    this.playlist = playlist;
    this.receiver.value?.queueChanged();
    // it ended, and waits for one to follow it: these tracks do
    if (!ended) return;
    this.continuing = undefined;
    await this._next();
  }
  /** What plays here, for the devices that follow this one. */
  private _nowPlaying(): NowPlayingSource | undefined {
    const { track, playlist } = this;
    if (!track || !playlist || this.isStopped) return undefined;
    const position = this.output.position() ?? (track.position ?? 0) / 1000;
    return {
      transport: this.isPlaying ? 'playing' : 'paused',
      key: keyOf(track),
      track: isLocalTrack(track)
        ? {
            title: track.title.slice(0, 500),
            ...(track.credit && { artist: track.credit.slice(0, 500) }),
          }
        : { trackId: track.id },
      positionMs: Math.max(0, Math.round(position * 1000)),
      ...(track.duration > 0 && { durationMs: Math.round(track.duration) }),
      shuffled: this.isShuffled,
      queue: () => {
        const tracks = playlist.tracks.map((_track, at) => this._trackAt(at));
        const at = playlist.index ?? 0;
        const isCurrent = (other: Track | undefined) =>
          !!other && keyOf(other) === keyOf(track);
        return {
          name: playlist.name,
          trackIds: tracks.map(other =>
            !other || isLocalTrack(other) ? undefined : other.id,
          ),
          // shuffle leaves the track that plays where it was
          index: isCurrent(tracks[at]) ? at : tracks.findIndex(isCurrent),
        };
      },
    };
  }
  /** What the player does, for the device that controls it; positions in the track. */
  private _receiverState(): ReceiverState {
    const track = this.track;
    if (!track || this.isStopped) return { transport: 'stopped' };
    const position = this.output.position();
    return {
      transport: this.remoteEnded
        ? 'stopped'
        : this.isPlaying
          ? 'playing'
          : 'paused',
      trackId: track.id,
      ...(position !== undefined && {
        positionMs: Math.max(0, Math.round(position * 1000)),
      }),
      ...(track.duration > 0 && { durationMs: Math.round(track.duration) }),
    };
  }
  /**
   * Another device no longer plays on this one. With `keep` the music plays
   * on as this one's own: remembered, and resumed from here.
   */
  private async _takeOver(keep: boolean) {
    // what plays here next decides (_letGo); following another device, the
    // position of this one's own playlist still stays
    if (!keep) return;
    this.position.held = false;
    const playlist = this.playlist;
    if (playlist?.type !== 'remote') return;
    playlist.type = 'playlist';
    // the server's play log has it: the other device scrobbles it
    this.hasScrobbled = true;
    await setCurrentPlaylist(playlist);
    this.position.save(this.output.position() ?? 0, true);
  }
  /** Something else plays here: the device that played on this one lets go. */
  private _letGo() {
    if (this.controlledBy !== undefined) this.receiver.value?.takeOver(false);
    this.position.held = false;
  }
  _startCurrentPlaylist() {
    this._letGo();
    getCurrentPlaylist().then(playlist => {
      this.playlist = playlist;
      this._play(0);
    });
  }
  /** Stops what plays, and readies the current playlist's track without playing it. */
  _loadCurrentPlaylist() {
    this._letGo();
    this._stop();
    void this._readyCurrentPlaylist();
  }
  /** Without stopping first: that closes a player that just opened. */
  private async _readyCurrentPlaylist() {
    this.playlist = await getCurrentPlaylist();
    await this._play(0, null, { paused: true });
  }
  /** Plays a track; `paused` readies it, and Play starts it. */
  async _play(
    startPosition = 0,
    track: Track | null = null,
    { paused = false } = {},
  ) {
    this.position.closed = false;
    this.isStopped = false;
    this.track = this._selectTrack(track);
    this.waitingForAccess = undefined;
    const current = this.track;
    if (!current) {
      this.output.cancel();
      return;
    }
    if (this.remote && isLocalTrack(current)) this._playHere(this.remote);
    const result = await this.output.load(current, startPosition, { paused });
    if (result === 'waiting') {
      // a click on Play asks for it
      this.waitingForAccess = startPosition;
      this._isReady(current);
      return;
    }
    if (result === 'ready') {
      // ready, as after a restart: Play starts it
      this._isReady(current);
      this._scheduleTrackUpdate();
      return;
    }
    if (result !== 'playing') return;
    this._navigateToCurrentAlbum();
    this._scheduleTrackUpdate();
  }
  /** It waits for Play: that is paused too, though it never played. */
  private _isReady(track: Track) {
    this.isPlaying = false;
    track.isPlaying = false;
    track.isPaused = true;
    this.receiver.value?.changed();
    this.requestUpdate();
  }
  private _selectTrack(track: Track | null): Track | null {
    if (track) return track;
    if (!this.playlist) return null;
    return this._getTrackAtCurrentIndex() ?? null;
  }
  /** Leaves out the dropped files that may not be read again. */
  private async _dropUnreadable() {
    const playlist = this.playlist;
    this.dispatchEvent(new ToastEvent(CANT_RESUME));
    if (!playlist) return;
    playlist.tracks = playlist.tracks.filter(
      track => !isLocalTrack(track) || !!track.local.file,
    );
    playlist.index = 0;
    playlist.shuffledIndices = undefined;
    await setCurrentPlaylist(playlist);
  }
  /** The track started to play: it is where the playlist resumes. */
  private async _onstarted(startPosition: number) {
    const { track, playlist } = this;
    if (!track || !playlist) return;
    this.hasErrorWhilePlaying = false;
    this.playback.value?.setError(false);
    this.position.save(startPosition, true);
    // files dropped just as this started are the current playlist by now
    const dropped = currentDroppedPlaylist();
    if (dropped && dropped !== playlist) return;
    await setCurrentPlaylist(playlist);

    const username = await getLastFMUserName();
    const trackInfo = await getTrackInfo(track, username);
    this.isLoved = trackInfo?.track?.userloved === '1';
    track.isLoved = this.isLoved;
  }
  /** The output could not play the track; it told why already. */
  private _handlePlaybackError(error?: unknown) {
    this._remoteStarted(error ?? new Error('The track could not play.'));
    // a JSMusicDB app that wasn't touched yet: a click there allows sound
    const { remote } = this;
    if (
      remote &&
      (error as { code?: unknown } | undefined)?.code === 'AUTOPLAY_BLOCKED'
    ) {
      this.isPlaying = false;
      this.dispatchEvent(
        new ToastEvent(
          `Click in JSMusicDB on ${remote.target.name} once to allow sound there`,
        ),
      );
      return;
    }
    // just switched to it: back to where the music played
    const { switching } = this;
    if (remote && switching) {
      this.switching = undefined;
      void this._switchBack(remote.target, switching);
      return;
    }
    this.hasErrorWhilePlaying = true;
    this.playback.value?.setError(true);
    // the browser refused to start it: it is there, paused
    this.receiver.value?.changed();
  }
  private _navigateToCurrentAlbum() {
    const track = this.track;
    // a dropped track that is not in the collection has no album page
    if (!track || !hasCollectionAlbum(track)) return;
    if (
      this.doNavigateToAlbum &&
      this.playlist?.type !== 'album' &&
      this.route !== '/playing' &&
      // that page follows by itself, unless someone is browsing
      !isBrowse(this.route)
    ) {
      this.navigation.value?.showTrackAlbum(track);
    }
  }
  private _scheduleTrackUpdate() {
    setTimeout(() => {
      if (!this.track) return;
      this.playback.value?.publishTrackChange({
        track: this.track,
        type: PLAY_PLAYER_START,
      });
    }, 100);
  }
  /** The track ended; `atSegmentEnd` for a cue sheet's track, inside its file. */
  _onended(atSegmentEnd = false) {
    this.hasScrobbled = false;
    if (this._isRemote) {
      this._remoteAdvance(atSegmentEnd);
      return;
    }
    void this._next(atSegmentEnd);
  }
  /** Where the track is, in seconds; `duration` is its file's. */
  _ontimeupdate(time: number, duration: number) {
    const track = this.track;
    if (!track) return;
    // a dropped file without a length in its tags: the audio knows it
    if (!track.duration && duration) {
      track.duration = Math.round(trackLength(track, duration) * 1000);
    }
    track.position = time * 1000;
    this.position.save(time);
    if (!this.output.paused) {
      this._prepareFollowing();
      this._prepareNext(track, time, duration);
    }
    const second = Math.floor(time);
    if (second !== this.publishedSecond) {
      this.publishedSecond = second;
      this.playback.value?.publishTrackUpdate({
        track: track,
        type: PLAY_PLAYER,
      });
      // the position is on the track object, which changing does not
      // redraw this player's own bar and time: ask for it
      this.requestUpdate();
    }
    if (!this.hasScrobbled) this._scrobble();
    this.receiver.value?.changed();
    if (duration) showPosition(time, trackLength(track, duration));
  }
  /**
   * While the last track plays, the playlist that follows is made: that can
   * take a while, and the music would stop for it.
   */
  private _prepareFollowing() {
    const { playlist } = this;
    // played from another device: what follows is up to that one
    if (!playlist || this._isRemote) return;
    // on its way already
    if (this.continuing === playlist) return;
    const after = endOf(playlist);
    if (!after || this.prepared?.after === after) return;
    const make = async () => {
      const plugins = this.plugins.value;
      if (!(await isFollowed(playlist, plugins))) return undefined;
      const next = await getFollowing(playlist, plugins);
      return next.tracks.length ? next : undefined;
    };
    const prepared: NonNullable<typeof this.prepared> = {
      after,
      made: make().catch(error => {
        // once the track ends it is tried again
        console.error('Unable to prepare the next playlist:', error);
        return undefined;
      }),
    };
    this.prepared = prepared;
    void prepared.made.then(next => (prepared.playlist = next));
  }
  /** The playlist to follow this one: the one prepared, or else a new one. */
  private async _following(playlist: Playlist) {
    const { prepared } = this;
    this.prepared = undefined;
    const ready =
      prepared && prepared.after === endOf(playlist)
        ? await prepared.made
        : undefined;
    return ready ?? getFollowing(playlist, this.plugins.value);
  }
  /** Near the end of a track, the next one loads, to follow without a pause. */
  private _prepareNext(track: Track, time: number, duration: number) {
    const length =
      Number.isFinite(duration) && duration > 0
        ? trackLength(track, duration)
        : track.duration / 1000;
    if (!length || length - time > PRELOAD_SECONDS) return;
    const next = this._upcoming();
    if (next) this.output.preload(next);
  }
  /**
   * The track after this one, also in the playlist that follows, if it can
   * load beforehand: not a dropped file, which is there already, nor a track
   * of the same file.
   */
  private _upcoming() {
    const { playlist, track } = this;
    if (!playlist || !track) return undefined;
    const index = (playlist.index ?? 0) + 1;
    const following =
      this.prepared?.after === endOf(playlist)
        ? this.prepared?.playlist
        : undefined;
    const next =
      index < playlist.tracks.length
        ? this._trackAt(index)
        : following && this._trackAt(following.index ?? 0, following);
    if (!next || isLocalTrack(next) || !next.source?.url) return undefined;
    return sameFile(track, next) ? undefined : next;
  }
  _scrobble() {
    const track = this.track;
    // played from another device: that one scrobbles it, from the play log
    if (!track || this._isRemote || !shouldScrobble(track)) return;
    this.hasScrobbled = true;
    void this._sendScrobble(track, this.listenbrainzToken, this.isLoved);
    // on a device: the play log need not scrobble it again
    if (this.remote) {
      const startedAt =
        Date.now() - (track.position ?? 0) + LIVE_SCROBBLE_MARGIN_MS;
      void setStored(SCROBBLED_KEY, startedAt).catch(() => {});
    }
  }
  /** Sends a play to the services, and tells the app it did. */
  private async _sendScrobble(
    track: Track,
    listenbrainzToken: string,
    loved: boolean,
    at?: Date,
  ) {
    await sendScrobble(track, listenbrainzToken, this.plugins.value, at);
    this.playback.value?.publishScrobble(track, loved);
  }
  /** Tells the system what plays. */
  _onloadstart() {
    const track = this.track;
    if (!track) return;
    this.publishedSecond = -1;
    navigator.mediaSession.metadata = mediaMetadata(track, this.art);
  }
  _onplay() {
    const track = this.track;
    if (!track) return;
    this.isStopped = false;
    this.isPlaying = true;
    track.isPlaying = true;
    track.isPaused = false;
    this._remoteStarted();
    this.remoteEnded = false;
    this.receiver.value?.changed();
    // played from another device: that one says what plays
    if (!this._isRemote) {
      void announcePlaying(track, this.listenbrainzToken);
    }

    this.playback.value?.publishTrackUpdate({
      track: track,
      type: PLAY_PLAYER_START,
      direction: this.titleDirection,
    });
    this.playback.value?.publishTrackChange({
      track: track,
      type: PLAY_PLAYER_START,
    });
    navigator.mediaSession.playbackState = 'playing';
    announceTrack(track);
    this.navigation.value?.setNowPlayingTitle({
      title: track.title,
      artist: track.credit,
    });
    this.titleDirection = 'up';
  }
  _onpause(ended = false) {
    const track = this.track;
    if (!track) return;
    this._flushPosition();
    // the end of a track: the next one follows, or _next stops
    if (ended) return;
    this.isPlaying = false;
    this.receiver.value?.changed();
    // the pause that stopping causes: _stop already cleared the tracks
    if (this.isStopped) return;
    track.isPlaying = false;
    track.isPaused = true;
    this.playback.value?.publishTrackUpdate({
      track: track,
      type: PAUSE_PLAYER,
    });
    this.playback.value?.publishTrackChange({
      track: track,
      type: PAUSE_PLAYER,
    });
    navigator.mediaSession.playbackState = 'paused';
    this.navigation.value?.setNowPlayingTitle({ title: null, artist: null });
  }
  /** What of the file has loaded, in ms. */
  _onprogress(start: number, end: number) {
    const track = this.track;
    if (!track) return;
    track.buffered = { start, end };
    this.playback.value?.publishTrackUpdate({ track: track });
    this.requestUpdate();
  }
  _togglePlayPause() {
    // played from another device, which let go: it is this one's own now
    if (this._isRemote && this.controlledBy === undefined)
      void this._ownMusic();
    // a restored dropped file: this click lets the browser ask for access
    if (this.waitingForAccess !== undefined) {
      void this._play(this.waitingForAccess);
      return;
    }
    if (this.isPlaying) {
      this.output.pause();
      return;
    }
    this.output.resume();
  }
  /** Another track, chosen here: the music is this device's own from now on. */
  private async _ownMusic() {
    if (!this._isRemote) return;
    // still controlled: the other device lets go; else it let go already
    if (this.controlledBy !== undefined) this.receiver.value?.takeOver();
    else this.takingOver = this._takeOver(true);
    await this.takingOver;
  }
  async _previous() {
    await this._ownMusic();
    const playlist = await getCurrentPlaylist();
    this.playlist = playlist;
    if (!playlist) return;
    const index = playlist.index ?? 0;
    const current = playlist.tracks[index];
    if (current) {
      current.isPlaying = false;
      current.isPaused = false;
    }
    playlist.index = Math.max(index - 1, 0);
    const track = this._getTrackAtCurrentIndex();
    if (!track) return;
    this.titleDirection = 'down';
    track.isPlaying = false;
    this._play(0, track);
  }
  async _next(atSegmentEnd = false) {
    // the playlist that follows is on its way already
    if (this.continuing && this.continuing === this.playlist) return;
    await this._ownMusic();
    const playlist = await getCurrentPlaylist();
    this.playlist = playlist;
    if (!playlist) return;
    const index = playlist.index ?? 0;
    const current = playlist.tracks[index];
    if (current) {
      current.isPlaying = false;
      current.isPaused = false;
    }
    if (index >= playlist.tracks.length - 1) {
      if (await isFollowed(playlist, this.plugins.value)) {
        await this._continueAfter(playlist);
        return;
      }
      this.navigation.value?.setNowPlayingTitle({ title: null, artist: null });
      this._stop();
      return;
    }
    playlist.index = index + 1;
    const track = this._getTrackAtCurrentIndex();
    if (track) {
      track.isPlaying = false;
    }
    this.titleDirection = 'up';
    const followed =
      track &&
      this.output.advance(track, {
        atSegmentEnd,
        gain: this.replayGainOn ? replayGain(playlist, track) : 0,
      });
    if (followed === 'continued') {
      this._continueInFile(track!);
      return;
    }
    if (followed === 'switched') {
      this._switchTo(track!);
      return;
    }
    this._play(0, track ?? null);
  }
  /**
   * Plays the playlist that follows this one. Mostly it is there already; else
   * making it can take a while, as it may ask Last.fm about many artists: a
   * toast says so until it is there.
   */
  private async _continueAfter(playlist: Playlist) {
    this.continuing = playlist;
    this.isStopped = false;
    this.playback.value?.playlistLoading();
    // closed, or something else was chosen in the meantime
    const isOver = () => this.isStopped || this.playlist !== playlist;
    const make = async () => {
      try {
        const next = await this._following(playlist);
        if (isOver()) return;
        if (!next.tracks.length) throw new Error('The next playlist is empty');
        return next;
      } catch (error) {
        if (!isOver()) throw error;
      }
    };
    const following = make();
    let told = false;
    // the next album is there at once: no toast for that
    const toast = setTimeout(() => {
      if (isOver()) return;
      told = true;
      const pending = following.then(next =>
        next ? `Playing ${next.name}` : '',
      );
      this.dispatchEvent(
        new ToastEvent('Getting the next playlist', {
          pending,
          failure: NO_NEXT_PLAYLIST,
        }),
      );
    }, NEXT_PLAYLIST_TOAST_DELAY);
    try {
      const next = await following;
      if (!next) return;
      next.index ||= 0;
      this.playlist = next;
      await setCurrentPlaylist(next);
      const track = this._getTrackAtCurrentIndex();
      const followed =
        track &&
        this.output.advance(track, {
          atSegmentEnd: false,
          gain: this.replayGainOn ? replayGain(next, track) : 0,
        });
      this.titleDirection = 'up';
      if (followed === 'switched') this._switchTo(track!);
      else void this._play(0, track ?? null);
    } catch (error) {
      console.error('Unable to get the next playlist:', error);
      // a toast that waits says it itself
      if (!told) this.dispatchEvent(new ToastEvent(NO_NEXT_PLAYLIST));
      // the last track ended: Play plays it again
      if (this.output.paused) this._onpause();
    } finally {
      clearTimeout(toast);
      if (this.continuing === playlist) this.continuing = undefined;
      this.playback.value?.playlistLoaded();
    }
  }
  /** The next track plays at once, from where the output loaded it. */
  private _switchTo(track: Track) {
    this.position.closed = false;
    this.isStopped = false;
    this.track = track;
    this.waitingForAccess = undefined;
    this._onloadstart();
    this._navigateToCurrentAlbum();
    this._scheduleTrackUpdate();
  }
  /**
   * The next track of a cue sheet goes on where this one ends, in the same
   * file: the audio plays on, and only the track changes.
   */
  private _continueInFile(track: Track) {
    this.track = track;
    this.hasScrobbled = false;
    this.publishedSecond = -1;
    void setCurrentPlaylist(this.playlist!);
    this.position.save(0, true);
    this._onloadstart();
    this._onplay();
    this._scheduleTrackUpdate();
  }
  /** Shows the current track's details again, once they changed. */
  private _refreshTrack(): Track | undefined {
    const track = this.track;
    const fresh = track
      ? this.playlist?.tracks.find(other => keyOf(other) === keyOf(track))
      : undefined;
    if (track && fresh && fresh !== track) {
      fresh.isPlaying = track.isPlaying;
      fresh.isPaused = track.isPaused;
      fresh.position = track.position;
      fresh.buffered = track.buffered;
      this.track = fresh;
    } else {
      this.requestUpdate();
    }
    void this._setGain();
    this._onloadstart();
    this.receiver.value?.changed();
    return this.track ?? undefined;
  }
  /**
   * Plays `replacement` in place of the track that plays, from where it
   * is: a dropped file that gives way to the collection's copy.
   */
  private async _replaceTrack(track: Track, replacement: Track) {
    const current = this.track;
    if (!current || keyOf(current) !== keyOf(track)) return;
    const position = this.output.position() ?? 0;
    const wasPlaying = this.isPlaying;
    this.localFiles.revoke();
    await this._play(position, replacement);
    if (!wasPlaying) this.output.pause();
  }
  private _getTrackAtCurrentIndex(): Track | undefined {
    return this._trackAt(this.playlist?.index ?? 0);
  }
  /** The track at this place in the playlist, shuffled or not. */
  private _trackAt(index: number, playlist = this.playlist): Track | undefined {
    if (!playlist) return undefined;
    if (!this.isShuffled) return playlist.tracks[index];
    this._shuffleCollection(playlist);
    return playlist.tracks[playlist.shuffledIndices?.[index] ?? 0];
  }
  /**
   * Stops playing: no track of the playlist is playing or paused any more,
   * and the lists that show one are told so. The pause it causes leaves
   * that as it is (see _onpause).
   */
  _stop() {
    this.isStopped = true;
    this.isPlaying = false;
    for (const track of this.playlist?.tracks ?? []) {
      track.isPlaying = false;
      track.isPaused = false;
    }
    const track = this.track;
    if (track) {
      track.isPlaying = false;
      track.isPaused = false;
      this.playback.value?.publishTrackUpdate({ track, type: PAUSE_PLAYER });
      this.playback.value?.publishTrackChange({ track, type: PAUSE_PLAYER });
    }
    this.output.stop();
    this.receiver.value?.changed();
    navigator.mediaSession.playbackState = 'none';
    playingAccentArt(null);
    this.playback.value?.stopped();
  }
  /**
   * Closes the player: stops playing, and resets the stored position, so the
   * playlist starts from the beginning of its track next time.
   */
  async _close() {
    this.position.closed = true;
    this.navigation.value?.setNowPlayingTitle({ title: null, artist: null });
    this._stop();
    await setCurrentTime(0);
  }
  /** Where the audio is in the track; undefined when it has none yet. */
  private _currentTime() {
    return this.output.currentTime();
  }
  /** The audio moved to `position`, in seconds of the track. */
  _onseeked(position: number) {
    this.playback.value?.publishSeek(position);
    this.receiver.value?.changed();
  }
  _toggleLoved() {
    const track = this.track;
    if (!track) return;
    const loved = !this.isLoved;
    this.isLoved = loved;
    track.isLoved = loved;
    void sendHeart(track, loved, this.listenbrainzToken).then(taken => {
      if (taken || track.isLoved !== loved) return;
      track.isLoved = !loved;
      if (this.track === track) this.isLoved = !loved;
    });
  }
  _toggleShuffled() {
    this.isShuffled = !this.isShuffled;
    this.playback.value?.setShuffled(this.isShuffled);
    setIsShuffled(this.isShuffled);
    this.receiver.value?.changed();
  }
  _setArt(e: CustomEvent<{ art: string }>) {
    this.art = e.detail.art;
    this.playback.value?.setArt(this.art || undefined);
    if (this.useDynamicAccentColor) {
      this._setDynamicAccentColor();
    }
    this._onloadstart();
  }
  _setDynamicAccentColor() {
    playingAccentArt(this.art || null);
  }
  /** The active preset to the audio graph, or nothing when it is off. */
  private _setEq(value: unknown) {
    const eq = sanitizeEqSettings(value);
    this.localOutput.setEq(eq.enabled ? activePreset(eq) : null);
    this.sound.eq = eq;
    this.remote?.soundChanged();
  }
  /** How the music sounds on a device: with the equalizer when it is to. */
  private async _soundFor(targetId: string): Promise<PlaybackSound> {
    const replayGain = !!(await getSettingByName('replaygain'));
    const { eq, balance, targets } = this.sound;
    const target = this.targets.value?.targets.find(
      ({ id }) => id === targetId,
    );
    return {
      replayGain,
      ...(targets.includes(targetId) &&
        takesEqualizer(target) &&
        equalizerSound(eq, balance)),
    };
  }
  async _setGain() {
    this.replayGainOn = !!(await getSettingByName('replaygain'));
    this.output.setGain(
      this.replayGainOn ? replayGain(this.playlist, this.track) : 0,
    );
  }
  protected willUpdate() {
    this.change.show(this.track, this.titleDirection);
  }
  render() {
    const audio = this.localOutput.events;
    return renderPlayer({
      change: this.change,
      audioGeneration: this.audioGeneration,
      track: this.track,
      playlist: this.playlist,
      isPlaying: this.isPlaying,
      isLoved: this.isLoved,
      isShuffled: this.isShuffled,
      hasErrorWhilePlaying: this.hasErrorWhilePlaying,
      playingOn: this.playingOn,
      controlledBy: this.controlledBy,
      onTakeOver: () => this.receiver.value?.takeOver(),
      onEnded: audio.ended,
      onTimeUpdate: audio.timeupdate,
      onPlay: audio.play,
      onPause: audio.pause,
      onProgress: audio.progress,
      onWaiting: audio.waiting,
      onError: audio.error,
      onCanPlay: audio.canplay,
      onPlaying: audio.playing,
      onClockChange: audio.ratechange,
      onSeeked: audio.seeked,
      onLoadStart: audio.loadstart,
      onSeek: seconds => void this._play(seconds),
      onPrevious: () => this._previous(),
      onTogglePlayPause: () => this._togglePlayPause(),
      onNext: () => this._next(),
      onToggleLoved: () => this._toggleLoved(),
      onToggleShuffled: () => this._toggleShuffled(),
      onClose: () => void this._close(),
      onArt: event => this._setArt(event),
    });
  }
}
