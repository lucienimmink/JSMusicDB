import { Players, type AudioTap } from '../../utils/audio-tap';
import {
  createMediaResource,
  getServer,
  resolveMediaResourceUrl,
} from '../../utils/node-mp3stream';
import type { Track } from '../musicdb';
import { segmentStart } from './segment';

/** How often the audio is held against the device, in ms. */
const CHECK_MS = 250;
/** Further off than this, in seconds, it jumps: nearer, it plays a little faster or slower. */
const JUMP_S = 0.25;
/** Near enough to leave alone, in seconds. */
const CLOSE_S = 0.01;
/** The most its speed changes: 4% closes 40 ms in a second. */
const MAX_BEND = 0.04;
/** How long a jump gets to load before another one, in ms. */
const JUMP_WAIT_MS = 1500;
/** The same while it still loads: another jump would start that all over. */
const LANDING_WAIT_MS = 6000;
/** The device's position moved by this much, in seconds: it was a seek. */
const SEEK_S = 0.4;
/** Over how many checks the device's clock is estimated. */
const SAMPLES = 40;
/** The next track loads when this much of the one that plays is left, in seconds. */
const NEXT_S = 20;

/** What the device plays, and where it is as far as this app knows. */
export interface Followed {
  track: Track | null;
  /** In the track, in seconds; undefined while it is not known. */
  position: number | undefined;
  paused: boolean;
  /** The track after this one; undefined when there is none, or it can't play. */
  next(): Track | undefined;
}

/** An audio element, and the file that it has or that is on its way. */
interface Deck {
  audio: HTMLAudioElement;
  file?: string;
}

/**
 * Where the device is. News of it is late by however long it was on its way,
 * never early, so the furthest that any of the last reports says is the
 * nearest to the truth.
 */
export class DeviceClock {
  private offsets: number[] = [];

  /** Takes a position as known at `now`, both in seconds, and returns the better one. */
  at(position: number, now: number) {
    const offset = position - now;
    if (
      this.offsets.length &&
      Math.abs(offset - Math.max(...this.offsets)) > SEEK_S
    )
      this.offsets = [];
    this.offsets.push(offset);
    if (this.offsets.length > SAMPLES) this.offsets.shift();
    return Math.max(...this.offsets) + now;
  }

  reset() {
    this.offsets = [];
  }
}

/** What brings audio to where it should be: a jump, or another speed. */
export const correction = (behind: number): { jump: boolean; rate: number } => {
  if (Math.abs(behind) > JUMP_S) return { jump: true, rate: 1 };
  if (Math.abs(behind) < CLOSE_S) return { jump: false, rate: 1 };
  return {
    jump: false,
    rate: 1 + Math.max(-MAX_BEND, Math.min(MAX_BEND, behind)),
  };
};

/**
 * The music that a device plays, played along here without a sound, for the
 * visualisers to listen to. It follows the device: a bit faster or slower to
 * stay with it, and a jump after a seek or a new track. It downloads the
 * music a second time, so it only runs while a visualiser shows.
 */
export class ShadowAudio {
  /** What plays along. */
  private deck: Deck = { audio: new Audio() };
  /** Has the next track before it plays, so that the picture goes on. */
  private spare: Deck = { audio: new Audio() };
  private readonly context: AudioContext;
  readonly source: AudioTap;
  private readonly clock = new DeviceClock();
  private readonly timer: ReturnType<typeof setInterval>;
  private readonly media = new Players();
  private jumpedAt = -Infinity;
  /** How long a jump took to play again, in seconds: the next one lands ahead by it. */
  private jumpCost = 0.1;
  private landing = false;
  private disposed = false;

  constructor(private readonly followed: () => Followed) {
    // no audio device where the browser can do without: it is silent, and a
    // DAC on this computer stays free for the player
    this.context = new AudioContext({
      sinkId: { type: 'none' },
    } as AudioContextOptions);
    const input = this.context.createGain();
    this.source = Object.assign(input, { media: this.media });
    const silence = this.context.createGain();
    silence.gain.value = 0;
    input.connect(silence).connect(this.context.destination);
    for (const { audio } of [this.deck, this.spare]) {
      audio.crossOrigin = 'anonymous';
      audio.preload = 'auto';
      // a changed speed may change the pitch: nobody hears it, and keeping the
      // pitch would smear what the visualisers show
      audio.preservesPitch = false;
      this.context.createMediaElementSource(audio).connect(input);
      this.media.add(audio);
      audio.addEventListener('playing', this.landed);
    }
    void this.context.resume().catch(() => {});
    this.timer = setInterval(this.check, CHECK_MS);
    this.check();
  }

  dispose() {
    this.disposed = true;
    clearInterval(this.timer);
    for (const deck of [this.deck, this.spare]) {
      deck.audio.removeEventListener('playing', this.landed);
      this.empty(deck);
    }
    void this.context.close().catch(() => {});
  }

  /** Where in the file the device is now. */
  private target() {
    const { track, position, paused } = this.followed();
    if (!track || position === undefined) return undefined;
    const now = performance.now() / 1000;
    if (paused) {
      this.clock.reset();
      return segmentStart(track) + position;
    }
    return segmentStart(track) + this.clock.at(position, now);
  }

  private readonly landed = (event: Event) => {
    if (!this.landing || event.target !== this.deck.audio) return;
    this.landing = false;
    const took = (performance.now() - this.jumpedAt) / 1000;
    this.jumpCost = Math.min(1, took);
  };

  private readonly check = () => {
    const { track, paused } = this.followed();
    const file = track?.source?.url;
    if (file !== this.deck.file) this.change(file);
    const { audio } = this.deck;
    if (!file || !audio.src) return;
    const target = this.target();
    if (paused || target === undefined) {
      audio.pause();
      return;
    }
    if (audio.paused) {
      this.jump(target);
      void audio.play().catch(() => {});
      return;
    }
    const since = performance.now() - this.jumpedAt;
    if (this.landing && since < LANDING_WAIT_MS) return;
    const { jump, rate } = correction(target - audio.currentTime);
    if (jump && since > JUMP_WAIT_MS) this.jump(target);
    audio.playbackRate = rate;
    this.prepare();
  };

  /** Another file plays: the spare one has it, or it still has to load. */
  private change(file: string | undefined) {
    this.clock.reset();
    this.landing = false;
    const old = this.deck;
    if (file && this.spare.file === file) {
      this.deck = this.spare;
      this.spare = old;
      this.empty(old);
      return;
    }
    this.empty(old);
    if (file) void this.load(old, file);
  }

  /** Loads the next track when this one is almost over. */
  private prepare() {
    const { track, position, next } = this.followed();
    if (!track?.duration || position === undefined) return;
    if (track.duration / 1000 - position > NEXT_S) return;
    const file = next()?.source?.url;
    if (!file || file === this.deck.file || file === this.spare.file) return;
    this.empty(this.spare);
    void this.load(this.spare, file);
  }

  private empty(deck: Deck) {
    deck.file = undefined;
    deck.audio.pause();
    if (!deck.audio.hasAttribute('src')) return;
    deck.audio.removeAttribute('src');
    deck.audio.load();
  }

  private jump(target: number) {
    this.jumpedAt = performance.now();
    this.landing = true;
    this.deck.audio.currentTime = target + this.jumpCost;
  }

  private async load(deck: Deck, file: string) {
    deck.file = file;
    try {
      const server = await getServer();
      if (!server) return;
      const { url } = await createMediaResource(server, file, 'browser');
      if (this.disposed || deck.file !== file) return;
      deck.audio.src = resolveMediaResourceUrl(url, server);
      this.check();
    } catch (error) {
      // no visualisation for this track: the music itself plays elsewhere
      console.warn('Unable to play along for the visualisation:', error);
    }
  }
}
