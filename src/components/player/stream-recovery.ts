import { telemetry } from '../../services/telemetry';
import { getServer } from '../../utils/node-mp3stream';
import type { Track } from '../musicdb';
import { isLocalTrack } from '../musicdb/local';

const STALL_TIMEOUT_MS = 15000;
const MAX_RECOVERIES = 2;

/** What recovering a stream needs of the player. */
export interface StreamHost {
  audio(): HTMLAudioElement | null;
  track(): Track | null;
  /** Counts up with each track played: a recovery of an older one stops. */
  generation(): number;
  /** Whether the user wants it to play, not paused or stopped. */
  shouldResume(): boolean;
  hasError(): boolean;
  /** Where the track was last, in seconds, for when the audio lost it. */
  lastPosition(): number;
  /** A fresh URL for the track's stream. */
  trackUrl(server: string): Promise<string>;
  fail(error: unknown): void;
}

/** Resolves once the audio has loaded its metadata, or rejects. */
const loadedMetadata = (player: HTMLAudioElement) =>
  new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('Timed out reloading stalled audio stream'));
    }, STALL_TIMEOUT_MS);
    const cleanup = () => {
      window.clearTimeout(timeout);
      player.removeEventListener('loadedmetadata', onLoaded);
      player.removeEventListener('error', onError);
    };
    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Unable to reload stalled audio stream'));
    };
    player.addEventListener('loadedmetadata', onLoaded, { once: true });
    player.addEventListener('error', onError, { once: true });
  });

/**
 * A stream from the server that stops coming (waiting for too long), or
 * fails, is loaded again from where it was: twice, then it is an error.
 * Progress resets the count. A dropped file on this computer cannot stall.
 */
export class StreamRecovery {
  private timer?: number;
  private recoveries = 0;
  private recovering = false;

  constructor(private readonly host: StreamHost) {}

  /** The audio waits for data: recover if none comes in time. */
  watch() {
    const audio = this.host.audio();
    if (isLocalTrack(this.host.track())) return;
    if (
      !audio ||
      audio.paused ||
      this.recovering ||
      this.timer !== undefined ||
      this.host.hasError()
    ) {
      return;
    }
    const generation = this.host.generation();
    this.timer = window.setTimeout(() => {
      this.timer = undefined;
      void this.recover(generation);
    }, STALL_TIMEOUT_MS);
  }

  /** Stops waiting for a stall, as when pausing. */
  stopWatching() {
    if (this.timer === undefined) return;
    window.clearTimeout(this.timer);
    this.timer = undefined;
  }

  /** The stream moves: stop waiting, and count afresh. */
  reset() {
    this.stopWatching();
    this.recoveries = 0;
  }

  /** A new track plays: nothing of the last one is being recovered. */
  restart() {
    this.reset();
    this.recovering = false;
  }

  /**
   * Loads the stream again and plays on from where it was. `force` when the
   * audio failed, rather than stalled: then it recovers even when paused.
   */
  async recover(generation: number, force = false) {
    const host = this.host;
    const player = host.audio();
    if (isLocalTrack(host.track())) {
      if (force && player?.error) host.fail(player.error);
      return;
    }
    if (
      !player ||
      (!force && player.paused) ||
      !host.shouldResume() ||
      generation !== host.generation() ||
      !host.track()
    ) {
      return;
    }
    if (this.recoveries >= MAX_RECOVERIES) {
      host.fail(
        new Error('Audio stream remained stalled after recovery attempts'),
      );
      return;
    }
    this.recoveries++;
    this.recovering = true;
    const position = Math.max(player.currentTime, host.lastPosition());
    const details = { attempt: this.recoveries, position };
    telemetry.playback(
      player.error
        ? 'Audio failed; loading it again'
        : 'Audio stalled; loading it again',
      player,
      { level: 'warn', ...details },
    );
    try {
      const server = await getServer();
      if (!server) throw new Error('No node-mp3stream server configured');
      const url = await host.trackUrl(server);
      if (
        generation !== host.generation() ||
        !host.shouldResume() ||
        player !== host.audio()
      ) {
        return;
      }
      const loaded = loadedMetadata(player);
      player.src = url;
      player.load();
      await loaded;
      if (generation !== host.generation()) return;
      player.currentTime = position;
      if (host.shouldResume()) await player.play();
      telemetry.playback('Audio plays again', player, {
        level: 'info',
        ...details,
      });
    } catch (error) {
      if (generation === host.generation()) host.fail(error);
    } finally {
      if (generation === host.generation()) this.recovering = false;
    }
  }
}
