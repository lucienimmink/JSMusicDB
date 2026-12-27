import { balanceGains } from '../../utils/eq/balance';
import {
  bandCoefficients,
  biquadNodeQ,
  biquadType,
  isIirBand,
  type BiquadBandType,
} from '../../utils/eq/coefficients';
import type { Band, EqPreset } from '../../utils/eq/model';
import { autoPreamp } from '../../utils/eq/response';
import type { Playlist } from '../../utils/player';
import type { Track } from '../musicdb';
import { Players, type AudioTap } from '../../utils/audio-tap';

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
  sourceChanged(source: AudioTap | undefined): void;
  /**
   * Puts a new audio element in place of the old one, and resolves once it
   * is: an element stays tied to the context it was first connected to.
   */
  renewAudio(): Promise<unknown>;
}

/** How fast values glide to a new setting: a time constant, in seconds. */
const GLIDE = 0.015;
/** How long the sound fades out while nodes are swapped, in ms. */
const SWAP_MS = 45;

type FilterNode = BiquadFilterNode | IIRFilterNode;

interface Balance {
  /** Makes a mono track two channels, so both sides have it. */
  upmix: GainNode;
  splitter: ChannelSplitterNode;
  left: GainNode;
  right: GainNode;
  merger: ChannelMergerNode;
}

/** The nodes after the gain, and what they were built for. */
interface Chain {
  key: string;
  bands: Band[];
  filters: FilterNode[];
  balance?: Balance;
}

/**
 * What needs new nodes: which bands there are, of which type, and the
 * shelves' values, as an IIRFilterNode cannot change. The rest glides.
 */
const chainKey = (bands: readonly Band[], balanced: boolean) =>
  [
    ...bands.map(band =>
      isIirBand(band)
        ? `${band.type}:${band.frequency}:${band.q}:${band.gain}`
        : band.type,
    ),
    balanced ? 'balance' : '',
  ].join('|');

/**
 * The audio elements through a gain node, the equalizer's bands and the
 * balance to the speakers, in an AudioContext at the track's sample rate: a
 * track at another rate gets a new context, and with it new audio elements.
 * A track that follows another without a pause plays in the context there is.
 * The visualisers listen to the input that the elements play into, before
 * all of it.
 *
 * The gain is ReplayGain, the equalizer's preamp and the volume together. An equalizer
 * that is off and a balance in the centre are not in the graph at all.
 * Values glide to a change; a change that needs other nodes fades the sound
 * out and in around the swap.
 */
export class AudioGraph {
  private context?: AudioContext;
  private gainNode?: GainNode;
  /** What the elements play into. */
  private input?: AudioTap;
  /** The elements tied to this context: an element is tied for good. */
  private players = new Players();
  /** The gain, in dB. */
  private gain = 0;
  /** The equalizer's preset, or null when it is off. */
  private eq: EqPreset | null = null;
  private balance = 0;
  /** The volume, as a factor. */
  private volume = 1;
  private chain?: Chain;
  private swapping?: ReturnType<typeof setTimeout>;

  constructor(private readonly host: AudioGraphHost) {}

  /** What the audio plays from, for the visualisers. */
  get audioSource(): AudioTap | undefined {
    return this.input;
  }

  /**
   * Whether the browser keeps the sound back until the first click in the
   * app: prepare() waits for that click, however long it takes.
   */
  get isBlocked() {
    return (
      this.context?.state === 'suspended' &&
      navigator.userActivation?.hasBeenActive === false
    );
  }

  /** Readies the graph for a track at this sample rate, in Hz. */
  async prepare(sampleRate: number) {
    const requested =
      Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : undefined;
    if (!this.context || (requested && this.context.sampleRate !== requested)) {
      const previous = this.context;
      const context = requested
        ? new AudioContext({ sampleRate: requested })
        : new AudioContext();
      this.context = context;
      this.chain = undefined;
      clearTimeout(this.swapping);
      this.swapping = undefined;
      this.gainNode = context.createGain();
      this.players = new Players();
      const input = Object.assign(context.createGain(), {
        media: this.players,
      });
      input.connect(this.gainNode);
      this.build();
      this.setSource(input);
      if (previous)
        await Promise.all([previous.close(), this.host.renewAudio()]);
    }
    const player = this.host.audio();
    if (!player || !this.context) {
      throw new Error('Unable to initialize audio playback');
    }
    this.connect(player);
    await this.context.resume();
  }

  /** Ties an element to the graph, once: it plays into it from then on. */
  connect(audio: HTMLMediaElement) {
    const { context, input } = this;
    if (!context || !input) throw new Error('No audio graph yet');
    if (this.players.has(audio)) return;
    context.createMediaElementSource(audio).connect(input);
    this.players.add(audio);
  }

  /** Sets the gain, in dB. */
  setGain(db: number) {
    this.gain = db;
    this.update();
  }

  /** Sets the equalizer's preset, or null to take it out. */
  setEq(preset: EqPreset | null) {
    this.eq = preset;
    this.update();
  }

  /** Sets the balance, from -1 (left) to 1 (right). */
  setBalance(balance: number) {
    this.balance = balance;
    this.update();
  }

  /** Sets the volume, as a factor from 0 to 1. */
  setVolume(volume: number) {
    this.volume = volume;
    this.update();
  }

  private get bands() {
    return this.eq?.bands.filter(band => band.enabled) ?? [];
  }

  /** The gain with the preamp and the volume, as a factor. */
  private get level() {
    const { eq, context } = this;
    let db = this.gain;
    if (eq && context) {
      db += eq.autoPreamp
        ? autoPreamp(this.bands, context.sampleRate)
        : eq.preamp;
    }
    return dbToGain(db) * this.volume;
  }

  /** Brings the graph in line with the settings. */
  private update() {
    const { context, gainNode, chain } = this;
    if (!context || !gainNode || this.swapping) return;
    const bands = this.bands;
    if (chain?.key === chainKey(bands, this.balance !== 0)) {
      this.glide(chain, bands);
      return;
    }
    if (context.state !== 'running') {
      this.build();
      return;
    }
    // fade out, swap the nodes, fade in: the latest settings win
    this.set(gainNode.gain, 0, true);
    this.swapping = setTimeout(() => {
      this.swapping = undefined;
      if (this.context !== context) return;
      this.build(true);
    }, SWAP_MS);
  }

  /** Sets a value, or glides to it while the audio plays. */
  private set(param: AudioParam, value: number, glide: boolean) {
    if (glide && this.context) {
      param.setTargetAtTime(value, this.context.currentTime, GLIDE);
    } else {
      param.cancelScheduledValues(0);
      param.value = value;
    }
  }

  /** Changes the values of the nodes there are. */
  private glide(chain: Chain, bands: Band[], glide = true) {
    const rate = this.context!.sampleRate;
    chain.bands = bands;
    bands.forEach((band, i) => {
      const filter = chain.filters[i];
      if (!('Q' in filter)) return;
      this.set(filter.frequency, Math.min(band.frequency, rate * 0.49), glide);
      this.set(filter.Q, biquadNodeQ(band), glide);
      this.set(filter.gain, band.gain, glide);
    });
    if (chain.balance) {
      const { left, right } = balanceGains(this.balance);
      this.set(chain.balance.left.gain, left, glide);
      this.set(chain.balance.right.gain, right, glide);
    }
    this.set(this.gainNode!.gain, this.level, glide);
  }

  /** Builds the nodes after the gain anew, and connects them. */
  private build(fadeIn = false) {
    const { context, gainNode } = this;
    if (!context || !gainNode) return;
    gainNode.disconnect();
    for (const node of this.chainNodes()) node.disconnect();

    const bands = this.bands;
    const rate = context.sampleRate;
    const filters = bands.map(band => {
      if (isIirBand(band)) {
        const { b, a } = bandCoefficients(band, rate);
        return context.createIIRFilter(b, a);
      }
      const filter = context.createBiquadFilter();
      filter.type = biquadType(band.type as BiquadBandType);
      return filter;
    });
    let balance: Balance | undefined;
    if (this.balance !== 0) {
      const upmix = context.createGain();
      upmix.channelCount = 2;
      upmix.channelCountMode = 'explicit';
      upmix.channelInterpretation = 'speakers';
      balance = {
        upmix,
        splitter: context.createChannelSplitter(2),
        left: context.createGain(),
        right: context.createGain(),
        merger: context.createChannelMerger(2),
      };
    }
    const chain: Chain = {
      key: chainKey(bands, !!balance),
      bands,
      filters,
      balance,
    };
    this.chain = chain;
    this.glide(chain, bands, false);
    if (fadeIn) {
      // from silence, where the swap left it
      gainNode.gain.cancelScheduledValues(0);
      gainNode.gain.value = 0;
      this.set(gainNode.gain, this.level, true);
    }

    let last: AudioNode = gainNode;
    for (const filter of filters) last = last.connect(filter);
    if (balance) {
      last.connect(balance.upmix).connect(balance.splitter);
      balance.splitter.connect(balance.left, 0);
      balance.splitter.connect(balance.right, 1);
      balance.left.connect(balance.merger, 0, 0);
      balance.right.connect(balance.merger, 0, 1);
      last = balance.merger;
    }
    last.connect(context.destination);
  }

  private chainNodes(): AudioNode[] {
    const chain = this.chain;
    if (!chain) return [];
    const balance = chain.balance;
    return [
      ...chain.filters,
      ...(balance
        ? [
            balance.upmix,
            balance.splitter,
            balance.left,
            balance.right,
            balance.merger,
          ]
        : []),
    ];
  }

  private setSource(input: AudioTap) {
    this.input = input;
    this.host.sourceChanged(input);
  }
}
