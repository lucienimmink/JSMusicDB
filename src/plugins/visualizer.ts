import type {
  PluginAnalyser,
  PluginAnalyserOptions,
  PluginVisualizer,
  VisualizerAnimation,
} from './api.js';
import type { AudioTap } from '../utils/audio-tap';

/** Analysers smooth per read, so faster screens must not read more often. */
const FRAME_MS = 1000 / 60;

/** What plays, as far as it plays yet. */
type Source = AudioTap | undefined;

export interface VisualizerView extends PluginVisualizer {
  /** The app's colours changed: take them over, and draw again. */
  restyle(): void;
  /** It is in another place now, which may be another window. */
  moved(): void;
}

/**
 * Reads the audio for one visualizer, until its signal aborts. The nodes stay
 * in here: a plugin can look at the audio, not change it.
 */
const analysers = (source: Source, signal: AbortSignal) => {
  const connect = (node: AudioNode) => {
    source?.connect(node);
    signal.addEventListener('abort', () => source?.disconnect(node), {
      once: true,
    });
  };
  let splitter: ChannelSplitterNode | undefined;
  /** The channels apart; a mono track is in both. */
  const channels = (context: BaseAudioContext) => {
    if (splitter) return splitter;
    const stereo = new GainNode(context, {
      channelCount: 2,
      channelCountMode: 'explicit',
      channelInterpretation: 'speakers',
    });
    splitter = new ChannelSplitterNode(context, { numberOfOutputs: 2 });
    stereo.connect(splitter);
    connect(stereo);
    return splitter;
  };
  return ({
    fftSize = 2048,
    smoothing = 0.8,
    channel = 'mix',
  }: PluginAnalyserOptions = {}): PluginAnalyser => {
    const frequencies = new Float32Array(fftSize / 2).fill(-Infinity);
    const samples = new Float32Array(fftSize);
    let node: AnalyserNode | undefined;
    if (source && !signal.aborted) {
      node = new AnalyserNode(source.context, {
        fftSize,
        smoothingTimeConstant: smoothing,
      });
      if (channel === 'mix') connect(node);
      else channels(source.context).connect(node, channel === 'left' ? 0 : 1);
    }
    return {
      fftSize,
      frequencies() {
        node?.getFloatFrequencyData(frequencies);
        return frequencies;
      },
      samples() {
        node?.getFloatTimeDomainData(samples);
        return samples;
      },
    };
  };
};

/**
 * What a visualizer gets to draw with: analysers of what plays, and the frames
 * to draw in. No frames while `element` does not show, or while the audio is
 * paused and the drawing has come to rest.
 */
export const createVisualizerView = (
  source: Source,
  element: HTMLElement,
  signal: AbortSignal,
  onError: (error: unknown) => void,
): VisualizerView => {
  let animation: VisualizerAnimation | undefined;
  let visible = false;
  let styled = false;
  let frame: number | undefined;
  /** The window it shows in: the frames of one that is hidden stop. */
  const home = () => {
    const { ownerDocument } = element;
    return (
      (ownerDocument !== document && ownerDocument.defaultView) || globalThis
    );
  };
  let drawnAt = 0;

  const start = () => {
    if (animation && visible && !signal.aborted) {
      frame ??= home().requestAnimationFrame(tick);
    }
  };
  /** Draws a frame, and returns whether there is more to draw. */
  const draw = (now: number) => {
    if (!styled) animation?.style?.();
    styled = true;
    const moving = animation?.draw(now);
    // a context that does not run keeps giving the last sound
    return source?.media.paused === false
      ? true
      : moving && source?.context.state === 'running';
  };
  const tick = (now: number) => {
    frame = undefined;
    if (!visible || signal.aborted) return;
    const elapsed = now - drawnAt;
    // a frame may come a little early
    if (elapsed >= FRAME_MS - 1) {
      drawnAt = elapsed > FRAME_MS ? now - (elapsed % FRAME_MS) : now;
      try {
        if (!draw(now)) return;
      } catch (error) {
        animation = undefined;
        onError(error);
        return;
      }
    }
    start();
  };
  const restyle = () => {
    styled = false;
    start();
  };

  source?.media.addEventListener('play', start, { signal });
  // also reports the size there is now, which starts the drawing
  let resizing: ResizeObserver | undefined;
  const watchSize = () => {
    resizing?.disconnect();
    resizing = new (home().ResizeObserver)(() => {
      visible = element.clientWidth > 0 && element.clientHeight > 0;
      restyle();
    });
    resizing.observe(element);
  };
  watchSize();
  signal.addEventListener(
    'abort',
    () => {
      resizing?.disconnect();
      if (frame !== undefined) home().cancelAnimationFrame(frame);
    },
    { once: true },
  );

  return {
    signal,
    sampleRate: source?.context.sampleRate ?? 44100,
    analyser: analysers(source, signal),
    animate(next) {
      animation = next;
      restyle();
    },
    restyle,
    moved: watchSize,
  };
};
