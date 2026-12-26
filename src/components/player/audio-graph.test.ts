import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioGraph } from './audio-graph';
import type { Band, EqPreset } from '../../utils/eq/model';

/* A stand-in for the Web Audio API: nodes that remember what they connect
   to, and parameters that remember their value. */
class Param {
  value: number;
  constructor(value = 0) {
    this.value = value;
  }
  setTargetAtTime(value: number) {
    this.value = value;
  }
  cancelScheduledValues() {}
}

class Node {
  outputs: Node[] = [];
  constructor(readonly kind: string) {}
  connect(node: Node) {
    this.outputs.push(node);
    return node;
  }
  disconnect() {
    this.outputs = [];
  }
}

class Gain extends Node {
  gain = new Param(1);
  channelCount = 2;
  channelCountMode = 'max';
  channelInterpretation = 'speakers';
  constructor() {
    super('gain');
  }
}

class Biquad extends Node {
  type = 'lowpass';
  frequency = new Param(350);
  Q = new Param(1);
  gain = new Param(0);
  constructor() {
    super('biquad');
  }
}

class Iir extends Node {
  constructor(
    readonly b: number[],
    readonly a: number[],
  ) {
    super('iir');
  }
}

const contexts: FakeContext[] = [];
class FakeContext {
  state = 'running';
  currentTime = 0;
  destination = new Node('destination');
  gains: Gain[] = [];
  constructor(readonly options: { sampleRate?: number } = {}) {
    contexts.push(this);
  }
  get sampleRate() {
    return this.options.sampleRate ?? 48_000;
  }
  sources: Node[] = [];
  createMediaElementSource() {
    const source = new Node('source');
    this.sources.push(source);
    return source;
  }
  createGain() {
    const gain = new Gain();
    this.gains.push(gain);
    return gain;
  }
  createBiquadFilter() {
    return new Biquad();
  }
  createIIRFilter(b: number[], a: number[]) {
    return new Iir(b, a);
  }
  createChannelSplitter() {
    return new Node('splitter');
  }
  createChannelMerger() {
    return new Node('merger');
  }
  resume = async () => {};
  close = async () => {};
}

/** The nodes from the gain to the speakers, along the first output. */
const path = (context: FakeContext) => {
  const kinds: string[] = [];
  let node: Node | undefined = context.gains[0];
  while (node) {
    kinds.push(node.kind);
    node = node.outputs[0];
  }
  return kinds;
};
/** The node after the gain, at this place. */
const nth = (context: FakeContext, index: number) => {
  let node: Node = context.gains[0];
  for (let i = 0; i < index; i++) node = node.outputs[0];
  return node;
};

const band = (type: Band['type'], frequency: number, gain = 0, q = 1) => ({
  type,
  frequency,
  q,
  gain,
  enabled: true,
});
const preset = (bands: Band[], preamp?: number): EqPreset => ({
  id: 'test',
  name: 'Test',
  autoPreamp: preamp === undefined,
  preamp: preamp ?? 0,
  bands,
});

/** An <audio>, as far as the graph sees it. */
const element = () =>
  Object.assign(new EventTarget(), { paused: true }) as HTMLAudioElement & {
    paused: boolean;
  };

describe('AudioGraph', () => {
  let graph: AudioGraph;
  let audio: ReturnType<typeof element>;
  const prepare = async (rate = 48_000) => {
    await graph.prepare(rate);
    return contexts.at(-1)!;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('AudioContext', FakeContext);
    contexts.length = 0;
    audio = element();
    graph = new AudioGraph({
      audio: () => audio,
      sourceChanged: () => {},
      renewAudio: async () => {},
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('goes straight from the gain to the speakers without equalizer', async () => {
    const context = await prepare();
    expect(path(context)).toEqual(['gain', 'destination']);
  });

  it('puts the bands after the gain: shelves as IIR filters', async () => {
    graph.setEq(
      preset([
        band('low-shelf', 100, 4, 0.7),
        band('peak', 1000, -3, 2),
        { ...band('peak', 2000, 6), enabled: false },
        band('low-pass', 18_000, 0, Math.SQRT1_2),
      ]),
    );
    const context = await prepare();
    expect(path(context)).toEqual([
      'gain',
      'iir',
      'biquad',
      'biquad',
      'destination',
    ]);
    const peak = nth(context, 2) as Biquad;
    expect(peak.type).toBe('peaking');
    expect(peak.frequency.value).toBe(1000);
    expect(peak.Q.value).toBe(2);
    expect(peak.gain.value).toBe(-3);
    // Web Audio takes a low-pass Q in dB
    expect((nth(context, 3) as Biquad).Q.value).toBeCloseTo(-3.0103, 3);
  });

  it('adds the preamp to the gain: automatic or set', async () => {
    const context = await prepare();
    graph.setGain(-6);
    expect(context.gains[0].gain.value).toBeCloseTo(Math.pow(10, -6 / 20), 9);
    graph.setEq(preset([band('peak', 1000, 6)]));
    vi.runAllTimers();
    expect(context.gains[0].gain.value).toBeCloseTo(Math.pow(10, -12 / 20), 9);
    graph.setEq(preset([band('peak', 1000, 6)], -2));
    expect(context.gains[0].gain.value).toBeCloseTo(Math.pow(10, -8 / 20), 9);
  });

  it('glides a band that keeps its type, without new nodes', async () => {
    graph.setEq(preset([band('peak', 1000, 3)]));
    const context = await prepare();
    const peak = nth(context, 1) as Biquad;
    graph.setEq(preset([band('peak', 250, -4, 3)]));
    expect(nth(context, 1)).toBe(peak);
    expect(peak.frequency.value).toBe(250);
    expect(peak.gain.value).toBe(-4);
    expect(peak.Q.value).toBe(3);
  });

  it('fades out, swaps the nodes and fades in when the bands change', async () => {
    graph.setEq(preset([band('peak', 1000, 3)], 0));
    const context = await prepare();
    graph.setEq(preset([band('peak', 1000, 3), band('notch', 50, 0, 30)], 0));
    // fading out: the old nodes still play
    expect(context.gains[0].gain.value).toBe(0);
    expect(path(context)).toEqual(['gain', 'biquad', 'destination']);
    // the newest settings win
    graph.setEq(preset([band('high-pass', 30)], 0));
    vi.runAllTimers();
    expect(path(context)).toEqual(['gain', 'biquad', 'destination']);
    expect((nth(context, 1) as Biquad).type).toBe('highpass');
    expect(context.gains[0].gain.value).toBe(1);
  });

  it('swaps at once while the audio is not playing', async () => {
    const context = await prepare();
    context.state = 'suspended';
    graph.setEq(preset([band('peak', 1000, 3)]));
    expect(path(context)).toEqual(['gain', 'biquad', 'destination']);
    graph.setEq(null);
    expect(path(context)).toEqual(['gain', 'destination']);
  });

  it('turns the far channel down off centre, and leaves the graph in the centre', async () => {
    graph.setBalance(0.5);
    const context = await prepare();
    expect(path(context)).toEqual([
      'gain',
      'gain',
      'splitter',
      'gain',
      'merger',
      'destination',
    ]);
    const upmix = nth(context, 1) as Gain;
    expect(upmix.channelCountMode).toBe('explicit');
    const splitter = nth(context, 2);
    const [left, right] = splitter.outputs as Gain[];
    expect(left.gain.value).toBeCloseTo(Math.SQRT1_2, 9);
    expect(right.gain.value).toBe(1);
    graph.setBalance(-1);
    expect(left.gain.value).toBe(1);
    expect(right.gain.value).toBeCloseTo(0, 9);
    graph.setBalance(0);
    vi.runAllTimers();
    expect(path(context)).toEqual(['gain', 'destination']);
  });

  it('plays at the volume, on top of the gain, also in a new context', async () => {
    graph.setGain(-20);
    graph.setVolume(0.5);
    const context = await prepare(44_100);
    const gain = nth(context, 0) as Gain;
    expect(gain.gain.value).toBeCloseTo(0.05, 9);
    graph.setVolume(0);
    expect(gain.gain.value).toBe(0);
    const second = await prepare(96_000);
    expect((nth(second, 0) as Gain).gain.value).toBe(0);
  });

  it('builds the same graph again in a context at a new sample rate', async () => {
    graph.setEq(preset([band('low-shelf', 100, 4, 0.7)]));
    graph.setBalance(0.2);
    const first = await prepare(44_100);
    const firstShelf = nth(first, 1) as Iir;
    const second = await prepare(96_000);
    expect(second).not.toBe(first);
    expect(path(second)).toEqual([
      'gain',
      'iir',
      'gain',
      'splitter',
      'gain',
      'merger',
      'destination',
    ]);
    // the shelf's coefficients follow the rate
    expect((nth(second, 1) as Iir).b).not.toEqual(firstShelf.b);
  });

  it('plays a second element into the same input, tied once', async () => {
    const context = await prepare();
    const tap = graph.audioSource!;
    const spare = element();
    graph.connect(spare);
    graph.connect(spare);
    await prepare();
    expect(context.sources).toHaveLength(2);
    for (const source of context.sources) expect(source.outputs).toEqual([tap]);
    expect((tap as unknown as Node).outputs).toEqual([context.gains[0]]);
  });

  it('plays while one of its elements plays, and tells when one starts', async () => {
    await prepare();
    const spare = element();
    graph.connect(spare);
    const media = graph.audioSource!.media;
    const started = vi.fn();
    media.addEventListener('play', started);
    expect(media.paused).toBe(true);
    spare.paused = false;
    spare.dispatchEvent(new Event('play'));
    expect(media.paused).toBe(false);
    expect(started).toHaveBeenCalledOnce();
    spare.paused = true;
    audio.paused = false;
    expect(media.paused).toBe(false);
  });

  it('has a new input, without the elements, in a new context', async () => {
    await prepare(44_100);
    const first = graph.audioSource;
    audio.paused = false;
    await prepare(96_000);
    expect(graph.audioSource).not.toBe(first);
    expect(contexts.at(-1)!.sources).toHaveLength(1);
  });
});
