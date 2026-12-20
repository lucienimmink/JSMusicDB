import { AudioAnimation } from './audio-animation';
import { peakHeight, type Peak } from './peak';

/** The loudness (RMS, in dB below full scale) that reads as 0 VU. */
const REFERENCE_DB = -10;
/** The end of the scale, in VU. */
export const MAX_VU = 3;
/** The needle goes a little past the end of the scale, against its stop. */
const STOP = 1.04;
/** A VU meter gets to 99% of a change in 300 ms, up and down alike. */
const TIME_CONSTANT_MS = 300 / Math.log(100);
/** The sound that a reading is taken over, in samples. */
const WINDOW = 2048;

/** Where a level in VU is on the scale: 0 is at rest, 1 is +3 VU. The scale
 * follows the voltage, which is why it is tighter at the low end. */
export const vuPosition = (vu: number) => 10 ** ((vu - MAX_VU) / 20);

/** Where the needle goes to for this sound. */
export const needleTarget = (samples: Float32Array) => {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  const db = 10 * Math.log10(sum / samples.length);
  return Math.min(vuPosition(db - REFERENCE_DB), STOP);
};

/** Where the needle is, `elapsed` ms on its way from `from` to `to`. */
export const needlePosition = (from: number, to: number, elapsed: number) =>
  to + (from - to) * Math.exp(-elapsed / TIME_CONSTANT_MS);

/**
 * Measures the left and the right channel: the first two `readings` get
 * where the needle is on the scale as --level, and its highest of late as
 * --peak. A mono track moves both.
 */
export class VuLevels extends AudioAnimation {
  private readonly channels: {
    analyser: AnalyserNode;
    reading: SVGElement;
    level: number;
    peak: Peak;
  }[];
  private readonly samples = new Float32Array(WINDOW);
  private drawnAt = 0;

  constructor(
    source: MediaElementAudioSourceNode,
    element: HTMLElement,
    readings: SVGElement[],
  ) {
    const { context } = source;
    const stereo = new GainNode(context, {
      channelCount: 2,
      channelCountMode: 'explicit',
      channelInterpretation: 'speakers',
    });
    super(source, stereo, element);
    const splitter = new ChannelSplitterNode(context, { numberOfOutputs: 2 });
    stereo.connect(splitter);
    this.channels = readings.slice(0, 2).map((reading, channel) => {
      const analyser = new AnalyserNode(context, { fftSize: WINDOW });
      splitter.connect(analyser, channel);
      return { analyser, reading, level: 0, peak: { level: 0, since: 0 } };
    });
  }

  destroy() {
    super.destroy();
    for (const { reading } of this.channels) {
      reading.style.removeProperty('--level');
      reading.style.removeProperty('--peak');
    }
  }

  protected draw(now: number) {
    const elapsed = now - this.drawnAt;
    this.drawnAt = now;
    let moving = false;
    for (const channel of this.channels) {
      channel.analyser.getFloatTimeDomainData(this.samples);
      const target = needleTarget(this.samples);
      const level = needlePosition(channel.level, target, elapsed);
      channel.level = level < 0.001 ? 0 : level;
      let peak = peakHeight(channel.peak, now);
      if (channel.level >= peak) {
        peak = channel.level;
        channel.peak = { level: peak, since: now };
      }
      const { style } = channel.reading;
      style.setProperty('--level', channel.level.toFixed(4));
      style.setProperty('--peak', peak.toFixed(4));
      if (peak) moving = true;
    }
    return moving;
  }
}
