import type { Playlist } from '../../utils/player';
import type { Track } from '../musicdb';

/** The gain for a track without ReplayGain tags, in dB. */
const UNTAGGED_GAIN = -11;

const dbToGain = (db: number) => Math.pow(10, db / 20);

/**
 * The ReplayGain to play a track at, in dB, never louder than it is: the
 * album gain for an album, or a dropped playlist of one album; else the
 * track gain.
 */
export const replayGain = (
  playlist: Playlist | undefined,
  track: Track | null,
) => {
  const albumGain =
    playlist?.type === 'album' ||
    (playlist?.type === 'dropped' && !!playlist.album);
  const tagged = Number(albumGain ? track?.album?.albumGain : track?.trackGain);
  return Math.min(
    Number.isFinite(tagged) && tagged !== 0 ? tagged : UNTAGGED_GAIN,
    0,
  );
};

/** What the audio graph needs of the player. */
export interface AudioGraphHost {
  audio(): HTMLAudioElement | null;
  /** The source that the visualisers listen to changed. */
  sourceChanged(source: MediaElementAudioSourceNode | undefined): void;
  /**
   * Puts a new audio element in place of the old one, and resolves once it
   * is: an element stays tied to the context it was first connected to.
   */
  renewAudio(): Promise<unknown>;
}

/**
 * The audio element through a gain node to the speakers, in an
 * AudioContext at the track's sample rate: a track at another rate gets a
 * new context, and with it a new audio element.
 */
export class AudioGraph {
  private context?: AudioContext;
  private gainNode?: GainNode;
  private source?: MediaElementAudioSourceNode;
  /** The gain, in dB. */
  private gain = 0;

  constructor(private readonly host: AudioGraphHost) {}

  /** The source the audio plays from, for the visualisers. */
  get audioSource() {
    return this.source;
  }

  /** Readies the graph for a track at this sample rate, in Hz. */
  async prepare(sampleRate: number) {
    const requested =
      Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : undefined;
    if (!this.context || (requested && this.context.sampleRate !== requested)) {
      const previous = this.context;
      this.context = requested
        ? new AudioContext({ sampleRate: requested })
        : new AudioContext();
      this.gainNode = undefined;
      this.setSource(undefined);
      if (previous)
        await Promise.all([previous.close(), this.host.renewAudio()]);
    }
    const player = this.host.audio();
    if (!player || !this.context) {
      throw new Error('Unable to initialize audio playback');
    }
    if (!this.source) {
      const source = this.context.createMediaElementSource(player);
      this.gainNode = this.context.createGain();
      this.gainNode.gain.value = dbToGain(this.gain);
      source.connect(this.gainNode).connect(this.context.destination);
      this.setSource(source);
    }
    await this.context.resume();
  }

  /** Sets the gain, in dB. */
  setGain(db: number) {
    this.gain = db;
    if (this.gainNode) this.gainNode.gain.value = dbToGain(db);
  }

  private setSource(source: MediaElementAudioSourceNode | undefined) {
    this.source = source;
    this.host.sourceChanged(source);
  }
}
