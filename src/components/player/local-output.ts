import { telemetry } from '../../services/telemetry';
import type { AudioTap } from '../../utils/audio-tap';
import type { EqPreset } from '../../utils/eq/model';
import {
  createMediaResource,
  getServer,
  resolveMediaResourceUrl,
} from '../../utils/node-mp3stream';
import type { Track } from '../musicdb';
import { isLocalTrack, type LocalTrack } from '../musicdb/local';
import { AudioGraph } from './audio-graph';
import { AccessNeeded } from './local-files';
import { NextTrack, release } from './next-track';
import type { Advance, LoadResult, OutputEvents, PlayerOutput } from './output';
import {
  continuesInto,
  pastEnd,
  SegmentClock,
  segmentStart,
  trackTime,
} from './segment';
import { StreamRecovery } from './stream-recovery';

/** What playing on this device needs of the player. */
export interface LocalOutputHost extends OutputEvents {
  /** One of the player's two audio elements. */
  element(deck: number): HTMLAudioElement | null;
  /**
   * Puts new audio elements in place of the old ones, and resolves once it
   * is: an element stays tied to the audio graph it was first connected to.
   */
  renewAudio(): Promise<unknown>;
  /** The source that the visualisers listen to changed. */
  sourceChanged(source: AudioTap | undefined): void;
  /** A dropped file's URL: AccessNeeded until its folder is allowed. */
  localUrl(track: LocalTrack): Promise<string>;
  /** The track's ReplayGain, in dB: 0 when it is off. */
  gain(track: Track): Promise<number>;
}

/** The handlers of the audio elements' events, for the player's view. */
export interface AudioEvents {
  ended: (event: Event) => void;
  timeupdate: (event: Event) => void;
  play: (event: Event) => void;
  pause: (event: Event) => void;
  progress: (event: Event) => void;
  waiting: (event: Event) => void;
  error: (event: Event) => void;
  canplay: (event: Event) => void;
  playing: (event: Event) => void;
  ratechange: (event: Event) => void;
  seeked: (event: Event) => void;
  loadstart: (event: Event) => void;
}

/**
 * Plays on this device: two audio elements, one that plays and one that
 * loads the next track, through the audio graph (ReplayGain, the equalizer,
 * the balance and the visualisers). A stalled stream loads again, and a
 * track of a cue sheet ends inside its file.
 */
export class LocalOutput implements PlayerOutput {
  /** Which of the two audio elements plays: the other loads the next track. */
  private deck = 0;
  private track: Track | null = null;
  /** Counts up with each track played: work for an older one stops. */
  private generation = 0;
  /** Whether the user wants it to play, not paused or stopped. */
  private shouldResume = false;
  private hasError = false;
  /** Where the track was last, in seconds, for when the audio lost it. */
  private lastPosition = 0;
  /** What it last said has loaded of the track, in seconds. */
  private loaded: { track: Track; start: number; end: number } | undefined;

  private readonly graph: AudioGraph;
  private readonly segmentClock = new SegmentClock(() => this.segmentEnded());
  private readonly stream: StreamRecovery;
  private readonly nextTrack: NextTrack;

  constructor(
    private readonly host: LocalOutputHost,
    private readonly keyOf: (track: Track) => string,
  ) {
    this.graph = new AudioGraph({
      audio: () => this.element,
      sourceChanged: source => host.sourceChanged(source),
      renewAudio: () => host.renewAudio(),
    });
    this.stream = new StreamRecovery({
      audio: () => this.element,
      track: () => this.track,
      generation: () => this.generation,
      shouldResume: () => this.shouldResume,
      hasError: () => this.hasError,
      lastPosition: () => this.lastPosition,
      trackUrl: server => this.serverUrl(server, this.track),
      fail: error => this.fail(error),
    });
    this.nextTrack = new NextTrack(
      {
        spare: () => this.spare,
        connect: audio => this.graph.connect(audio),
        url: async track => this.serverUrl((await getServer()) ?? '', track),
        start: segmentStart,
      },
      keyOf,
    );
  }

  /** The audio element that plays. */
  get element() {
    return this.host.element(this.deck);
  }
  private get spare() {
    return this.host.element(1 - this.deck);
  }
  /** What the audio plays from, for the visualisers. */
  get audioSource() {
    return this.graph.audioSource;
  }
  /** Whether it waits for a first click in the app, before which nothing sounds. */
  get isBlocked() {
    return this.graph.isBlocked;
  }
  get paused() {
    return this.element?.paused ?? true;
  }

  async load(
    track: Track,
    position: number,
    { paused }: { paused: boolean },
  ): Promise<LoadResult> {
    const generation = ++this.generation;
    this.stream.restart();
    // a seek keeps the next track loading
    if (!this.track || this.keyOf(this.track) !== this.keyOf(track))
      this.nextTrack.discard();
    this.track = track;
    this.shouldResume = !paused;
    this.lastPosition = position;
    this.loaded = undefined;
    this.segmentClock.clear();

    try {
      await this.graph.prepare(Number(track.samplerate));
    } catch (error) {
      this.fail(error);
      return 'failed';
    }

    // a dropped file plays without the server
    const local = isLocalTrack(track) ? track : undefined;
    const server = local ? '' : await getServer();
    if (!local && !server) {
      this.fail(new Error('No node-mp3stream server configured'));
      return 'failed';
    }
    const player = this.element;
    this.graph.setGain(await this.host.gain(track));
    if (generation !== this.generation) return 'superseded';
    if (!player) {
      console.warn('no player found :(');
      return 'failed';
    }

    player.crossOrigin = 'anonymous';
    let url: string;
    try {
      url = local
        ? await this.host.localUrl(local)
        : await this.serverUrl(server ?? '', track);
    } catch (error) {
      if (generation !== this.generation) return 'superseded';
      // a click on Play asks for it
      if (error instanceof AccessNeeded) return 'waiting';
      this.fail(error);
      return 'failed';
    }
    if (generation !== this.generation) return 'superseded';
    if (player.src !== url) player.src = url;
    // a track of a cue sheet starts inside its file
    const start = segmentStart(track) + position;
    if (start && Math.abs(player.currentTime - start) > 0.25) {
      player.currentTime = start;
    }
    // ready, as after a restart: Play starts it
    if (paused) return 'ready';
    player
      .play()
      .then(() => this.started(player, position))
      .catch(error => {
        if (player.error) {
          void this.stream.recover(generation, true);
          return;
        }
        this.fail(error);
      });
    return 'playing';
  }

  resume() {
    const player = this.element;
    if (!player) return;
    this.shouldResume = true;
    if (player.error) {
      void this.stream.recover(this.generation, true);
      return;
    }
    player.play().catch(error => {
      if (player.error) {
        void this.stream.recover(this.generation, true);
        return;
      }
      this.fail(error);
    });
  }

  pause() {
    const player = this.element;
    if (!player) return;
    this.shouldResume = false;
    player.pause();
  }

  stop() {
    this.shouldResume = false;
    this.element?.pause();
    this.nextTrack.discard();
  }

  cancel() {
    ++this.generation;
    this.stream.restart();
    this.nextTrack.discard();
    this.track = null;
  }

  preload(track: Track) {
    void this.nextTrack.prepare(track);
  }

  advance(
    track: Track,
    { atSegmentEnd, gain }: { atSegmentEnd: boolean; gain: number },
  ): Advance | undefined {
    const player = this.element;
    if (
      atSegmentEnd &&
      player &&
      !player.paused &&
      continuesInto(this.track, track)
    ) {
      // the next track of a cue sheet goes on where this one ends, in the
      // same file: the audio plays on, and only the track changes
      ++this.generation;
      this.track = track;
      this.segmentClock.schedule(player, track);
      return 'continued';
    }
    const loaded = this.nextTrack.take(track);
    if (!loaded) return undefined;
    this.switchTo(loaded, track, gain);
    return 'switched';
  }

  /**
   * The next track plays from the element that loaded it, at once; the
   * element that played lets go of its track. It plays in the audio graph
   * there is, also at another sample rate: a new one would need new
   * elements, and new elements wait for the next track again.
   */
  private switchTo(audio: HTMLAudioElement, track: Track, gain: number) {
    const previous = this.element;
    const generation = ++this.generation;
    this.deck = Number(audio.dataset.deck);
    this.stream.restart();
    this.track = track;
    this.shouldResume = true;
    this.lastPosition = 0;
    this.segmentClock.clear();
    this.graph.setGain(gain);
    // at once: a skip stops the track before, and the next track will
    // load in this element
    if (previous && previous !== audio) release(previous);
    audio
      .play()
      .then(() => this.started(audio, 0))
      .catch(() => {
        // as usual after all
        if (generation === this.generation) this.host.reload(track);
      });
  }

  position() {
    const player = this.element;
    return player && this.track
      ? trackTime(this.track, player.currentTime)
      : undefined;
  }

  currentTime() {
    const player = this.element;
    return this.track && player?.src
      ? trackTime(this.track, player.currentTime)
      : undefined;
  }

  setGain(db: number) {
    this.graph.setGain(db);
  }
  setEq(preset: EqPreset | null) {
    this.graph.setEq(preset);
  }
  setBalance(balance: number) {
    this.graph.setBalance(balance);
  }
  setVolume(volume: number) {
    this.graph.setVolume(volume);
  }

  detach() {
    this.segmentClock.clear();
    this.nextTrack.discard();
  }

  /** A handler for the events of the element that plays; the other loads. */
  private own(handler: (audio: HTMLAudioElement) => void) {
    return (event: Event) => {
      const audio = this.element;
      if (audio && event.target === audio) handler(audio);
    };
  }

  readonly events: AudioEvents = {
    ended: this.own(() => {
      this.segmentClock.clear();
      this.host.ended(false);
    }),
    timeupdate: this.own(audio => {
      const track = this.track;
      if (!track) return;
      this.stream.reset();
      if (pastEnd(track, audio.currentTime)) {
        this.segmentEnded();
        return;
      }
      const time = trackTime(track, audio.currentTime);
      this.lastPosition = time;
      this.host.time(time, audio.duration);
      this.showLoaded(audio);
    }),
    play: this.own(() => this.host.playing()),
    pause: this.own(audio => {
      this.segmentClock.clear();
      this.stream.stopWatching();
      this.host.paused(audio.ended);
    }),
    progress: this.own(audio => {
      this.showLoaded(audio);
      if (audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
        this.stream.reset();
      }
    }),
    waiting: this.own(() => this.stream.watch()),
    error: event => {
      const audio = event.target as HTMLAudioElement;
      if (audio !== this.element) {
        this.nextTrack.failed(audio);
        return;
      }
      if (this.shouldResume) void this.stream.recover(this.generation, true);
    },
    canplay: this.own(() => this.stream.reset()),
    playing: this.own(audio => {
      this.stream.reset();
      this.segmentClock.schedule(audio, this.track);
    }),
    // the audio changed its rate: a segment's end moves
    ratechange: this.own(audio =>
      this.segmentClock.schedule(audio, this.track),
    ),
    seeked: this.own(audio => {
      this.segmentClock.schedule(audio, this.track);
      const position = this.currentTime();
      if (position !== undefined) this.host.seeked(position);
    }),
    loadstart: this.own(() => this.host.loadStart()),
  };

  private started(player: HTMLAudioElement, position: number) {
    const track = this.track;
    if (!track) return;
    this.hasError = false;
    const start = segmentStart(track) + position;
    if (Math.abs(player.currentTime - start) > 0.25) player.currentTime = start;
    this.lastPosition = position;
    this.segmentClock.schedule(player, track);
    this.host.started(position);
  }

  /**
   * Says how much of the track has loaded, around where it plays: a seek can
   * leave more than one part. Also while it plays, as a track that loaded as
   * the next one has no progress to tell any more once it is its turn.
   */
  private showLoaded({ buffered, currentTime }: HTMLAudioElement) {
    const track = this.track;
    if (!track) return;
    for (let part = 0; part < buffered.length; part++) {
      // a little room: playing starts just before what has loaded
      if (buffered.start(part) > currentTime + 0.25) continue;
      if (buffered.end(part) < currentTime) continue;
      const start = trackTime(track, buffered.start(part));
      const end = trackTime(track, buffered.end(part));
      const last = this.loaded;
      if (last?.track === track && last.start === start && last.end === end)
        return;
      this.loaded = { track, start, end };
      this.host.buffered(start * 1000, end * 1000);
      return;
    }
  }

  /** The end of a cue sheet's track, inside its file. */
  private segmentEnded() {
    this.segmentClock.clear();
    this.host.ended(true);
  }

  private fail(error: unknown) {
    console.error(error);
    telemetry.playback('Playback failed', this.element, { error });
    this.shouldResume = false;
    this.hasError = true;
    this.host.failed(error);
  }

  private async serverUrl(server: string, track: Track | null) {
    const url = track?.source?.url;
    if (!url) throw new Error('The current track has no media source');
    const resource = await createMediaResource(server, url, 'browser');
    return resolveMediaResourceUrl(resource.url, server);
  }
}
