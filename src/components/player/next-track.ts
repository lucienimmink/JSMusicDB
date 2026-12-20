import type { Track } from '../musicdb';

/** How long before a track ends the next one starts to load, in seconds. */
export const PRELOAD_SECONDS = 30;

/** What loading the next track needs of the player. */
export interface NextTrackHost {
  /** The audio element that does not play now. */
  spare(): HTMLAudioElement | null;
  /** Ties an element to the audio graph, before it plays. */
  connect(audio: HTMLAudioElement): void;
  /** Where the track's audio is. */
  url(track: Track): Promise<string>;
  /** Where in its file the track starts, in seconds. */
  start(track: Track): number;
}

/** Stops an element, and lets go of its audio and its connection. */
export const release = (audio: HTMLAudioElement) => {
  if (!audio.getAttribute('src')) return;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
};

/**
 * The next track, loading in the audio element that does not play, so it
 * starts the moment the track before it ends: without asking the server for
 * it, and without waiting for its first second of audio. Android lets a page
 * with its screen off live as long as it plays, so it may not pause between
 * tracks.
 */
export class NextTrack {
  /** The track that loads; without audio when it could not. */
  private loaded?: { key: string; audio?: HTMLAudioElement };

  constructor(
    private readonly host: NextTrackHost,
    private readonly keyOf: (track: Track) => string,
  ) {}

  /** Starts loading `track`, unless it already does, or could not. */
  async prepare(track: Track) {
    const key = this.keyOf(track);
    if (this.loaded?.key === key) return;
    this.discard();
    const loaded: { key: string; audio?: HTMLAudioElement } = { key };
    this.loaded = loaded;
    let url: string;
    try {
      url = await this.host.url(track);
    } catch {
      // it loads as usual when it is time: not again on every timeupdate
      return;
    }
    const audio = this.host.spare();
    if (this.loaded !== loaded || !audio) return;
    try {
      this.host.connect(audio);
    } catch {
      return;
    }
    audio.crossOrigin = 'anonymous';
    audio.preload = 'auto';
    audio.src = url;
    const start = this.host.start(track);
    if (start) audio.currentTime = start;
    loaded.audio = audio;
  }

  /**
   * The element that loaded `track`, which is the caller's now. Undefined
   * when another track loaded, or none: what loaded is let go of.
   */
  take(track: Track) {
    const loaded = this.loaded;
    this.loaded = undefined;
    const audio = loaded?.audio;
    if (!audio) return undefined;
    // a new audio graph has new elements
    if (
      loaded.key === this.keyOf(track) &&
      audio.isConnected &&
      audio.getAttribute('src') &&
      !audio.error
    )
      return audio;
    release(audio);
    return undefined;
  }

  /** The element could not load its track: that loads as usual then. */
  failed(audio: HTMLAudioElement) {
    if (this.loaded?.audio !== audio) return;
    this.loaded.audio = undefined;
    release(audio);
  }

  /** Stops loading, and lets go of what loaded. */
  discard() {
    const audio = this.loaded?.audio;
    this.loaded = undefined;
    if (audio) release(audio);
  }
}
