import { AudioAnimation } from './audio-animation';
import { peakHeight, type Peak } from './peak';

/** The quietest and loudest level that shows, in dB. */
const MIN_DB = -85;
const MAX_DB = -20.5;
/** The bands start here, in Hz, and go up this many octaves (to 20480 Hz). */
const MIN_FREQUENCY = 20;
const OCTAVES = 10;

const FFT_SIZE = 8192;
const SMOOTHING = 0.7;
/** The analyser smooths per read, so faster screens must not read more. */
const FRAME_MS = 1000 / 60;

/** From which level the LEDs are in the middle and the high colour. */
const LED_MID = 0.475;
const LED_HIGH = 0.85;

/** The two looks: bars in the accent colour, or classic LEDs. */
const LOOKS = {
  bars: { bandsPerOctave: 6, barWidth: 0.9 },
  led: { bandsPerOctave: 4, barWidth: 0.875 },
};

export type SpectrumLook = keyof typeof LOOKS;

/** The part of the spectrum that a bar shows, in (fractional) FFT bins. */
export interface BandRange {
  from: number;
  to: number;
}

/** Divides the spectrum in bands that are equally wide to the ear. */
export const bandRanges = (
  bandsPerOctave: number,
  sampleRate: number,
  fftSize: number,
): BandRange[] => {
  const bin = (band: number) =>
    (MIN_FREQUENCY * 2 ** (band / bandsPerOctave) * fftSize) / sampleRate;
  return Array.from({ length: OCTAVES * bandsPerOctave }, (_, band) => ({
    from: bin(band),
    to: bin(band + 1),
  }));
};

/**
 * The loudest point of a band, from 0 to 1. The lowest bands are narrower
 * than a bin, so their edges are interpolated. Silence is -Infinity dB, and
 * what is above the sample rate's reach is not in `bins`: both give 0.
 */
export const bandLevel = (
  bins: Float32Array,
  { from, to }: BandRange,
): number => {
  let max = MIN_DB;
  const take = (db: number) => {
    // also false for NaN and undefined
    if (db > max) max = db;
  };
  for (const edge of [from, to]) {
    const bin = Math.floor(edge);
    take(bins[bin] + (bins[bin + 1] - bins[bin]) * (edge - bin));
  }
  for (let bin = Math.ceil(from); bin <= to; bin++) take(bins[bin]);
  return Math.min((max - MIN_DB) / (MAX_DB - MIN_DB), 1);
};

/**
 * Draws the spectrum of what plays on a canvas, as bars or as LEDs.
 *
 * Only the bars and their peaks are drawn. How they look is up to the
 * canvas's CSS: `color` for the bars; for LEDs --led-low, --led-mid and
 * --led-high, the --led-size and --led-gap in px that its mask cuts the bars
 * up by, and the unlit LEDs. It gets --bands and --bar-width to place those.
 */
export class SpectrumBars extends AudioAnimation {
  private readonly context: CanvasRenderingContext2D;
  private readonly analyser: AnalyserNode;
  private readonly bins: Float32Array<ArrayBuffer>;
  private readonly bands: BandRange[];
  private readonly peaks: Peak[];
  private readonly barWidth: number;
  private fill: string | CanvasGradient = '';
  /** The LEDs' height and distance, in the canvas's own pixels. */
  private ledSize = 0;
  private ledPitch = 0;
  private moving = false;
  private drawnAt = 0;

  constructor(
    source: MediaElementAudioSourceNode,
    private readonly canvas: HTMLCanvasElement,
    private readonly look: SpectrumLook,
  ) {
    const analyser = new AnalyserNode(source.context, {
      fftSize: FFT_SIZE,
      smoothingTimeConstant: SMOOTHING,
    });
    super(source, analyser, canvas);
    const { bandsPerOctave, barWidth } = LOOKS[look];
    this.context = canvas.getContext('2d')!;
    this.analyser = analyser;
    this.bins = new Float32Array(analyser.frequencyBinCount);
    this.bands = bandRanges(
      bandsPerOctave,
      source.context.sampleRate,
      FFT_SIZE,
    );
    this.peaks = this.bands.map(() => ({ level: 0, since: 0 }));
    this.barWidth = barWidth;
    canvas.style.setProperty('--bands', String(this.bands.length));
    canvas.style.setProperty('--bar-width', String(barWidth));
  }

  destroy() {
    super.destroy();
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /** Takes over the size, the colours and the LEDs' size from the CSS. */
  refreshStyle() {
    const { canvas } = this;
    const width = Math.round(canvas.clientWidth * devicePixelRatio);
    const height = Math.round(canvas.clientHeight * devicePixelRatio);
    // setting the size clears the canvas
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const style = getComputedStyle(canvas);
    this.fill = style.color;
    if (this.look === 'led') {
      const value = (name: string) => style.getPropertyValue(name).trim();
      const ratio = height / (canvas.clientHeight || 1);
      this.ledSize = parseFloat(value('--led-size')) * ratio;
      this.ledPitch = this.ledSize + parseFloat(value('--led-gap')) * ratio;
      this.fill = this.ledGradient(
        value('--led-low'),
        value('--led-mid'),
        value('--led-high'),
      );
    }
    super.refreshStyle();
  }

  /** The colours by height, which change between two rows of LEDs. */
  private ledGradient(low: string, mid: string, high: string) {
    const { height } = this.canvas;
    const gradient = this.context.createLinearGradient(0, height, 0, 0);
    if (!height) return gradient;
    const rowAt = (level: number) =>
      Math.min((Math.ceil(level * this.ledRows) * this.ledPitch) / height, 1);
    gradient.addColorStop(0, low);
    gradient.addColorStop(rowAt(LED_MID), low);
    gradient.addColorStop(rowAt(LED_MID), mid);
    gradient.addColorStop(rowAt(LED_HIGH), mid);
    gradient.addColorStop(rowAt(LED_HIGH), high);
    return gradient;
  }

  /** How many whole LEDs fit above each other. */
  private get ledRows() {
    const gap = this.ledPitch - this.ledSize;
    return Math.floor((this.canvas.height + gap) / this.ledPitch);
  }

  protected draw(now: number) {
    const elapsed = now - this.drawnAt;
    // a frame may come a little early
    if (elapsed < FRAME_MS - 1) return this.moving;
    this.drawnAt = elapsed > FRAME_MS ? now - (elapsed % FRAME_MS) : now;
    const { context, canvas, bins } = this;
    const bandWidth = canvas.width / this.bands.length;
    const width = bandWidth * this.barWidth;
    this.moving = false;
    this.analyser.getFloatFrequencyData(bins);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = this.fill;
    this.bands.forEach((band, i) => {
      const level = bandLevel(bins, band);
      let peak = peakHeight(this.peaks[i], now);
      if (level >= peak) {
        this.peaks[i] = { level, since: now };
        peak = level;
      }
      if (peak <= 0) return;
      this.moving = true;
      const x = i * bandWidth;
      if (this.look === 'led') this.drawLeds(x, width, level, peak);
      else this.drawBar(x, width, level, peak);
    });
    context.globalAlpha = 1;
    return this.moving;
  }

  private drawBar(x: number, width: number, level: number, peak: number) {
    const { context } = this;
    const { height } = this.canvas;
    context.globalAlpha = level;
    context.fillRect(x, height, width, -level * height);
    context.globalAlpha = peak;
    context.fillRect(x, height * (1 - peak), width, 2 * devicePixelRatio);
  }

  /** The bar up to a whole LED, and one LED for the peak: the CSS mask makes
   * the gaps. */
  private drawLeds(x: number, width: number, level: number, peak: number) {
    const { context, ledPitch } = this;
    const { height } = this.canvas;
    const lit = Math.round(level * this.ledRows);
    const top = Math.round(peak * this.ledRows);
    context.fillRect(x, height, width, -lit * ledPitch);
    if (top > lit) {
      context.fillRect(x, height - top * ledPitch, width, ledPitch);
    }
  }
}
