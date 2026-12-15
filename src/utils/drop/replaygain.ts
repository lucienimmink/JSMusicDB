import type { UploadMetadata } from '../../api/node-mp3stream';
import type {
  LoudnessRequest,
  LoudnessResponse,
} from '../../workers/loudness.worker';
import { integratedLoudness, replayGainOf, type Measurement } from './loudness';
import type { UploadItem } from './upload';

/** Longer than this is not decoded: an hour of audio takes over a gigabyte. */
export const MAX_MEASURED_SECONDS = 40 * 60;

let worker: Worker | undefined;
let nextId = 0;

const measureInWorker = (channels: Float32Array[], rate: number) =>
  new Promise<Measurement>((resolve, reject) => {
    worker ??= new Worker(
      new URL('../../workers/loudness.worker.ts', import.meta.url),
      { type: 'module' },
    );
    const id = nextId++;
    const listen = (event: MessageEvent<LoudnessResponse>) => {
      if (event.data.id !== id) return;
      worker?.removeEventListener('message', listen);
      if ('error' in event.data) reject(new Error(event.data.error));
      else resolve(event.data.measurement);
    };
    worker.addEventListener('message', listen);
    worker.postMessage(
      { id, channels, rate } satisfies LoudnessRequest,
      channels.map(channel => channel.buffer),
    );
  });

/**
 * Decodes a file at its own sample rate and measures it. The browser
 * decodes; the worker measures, so the page stays responsive.
 */
export const measureFile = async (
  file: Blob,
  rate?: number,
): Promise<Measurement> => {
  const sampleRate = rate && rate >= 8000 && rate <= 384000 ? rate : 48000;
  const context = new OfflineAudioContext(1, 1, sampleRate);
  const audio = await context.decodeAudioData(await file.arrayBuffer());
  const channels = Array.from(
    { length: audio.numberOfChannels },
    (_, index) => {
      const samples = new Float32Array(audio.length);
      audio.copyFromChannel(samples, index);
      return samples;
    },
  );
  return measureInWorker(channels, audio.sampleRate);
};

type Measured = 'trackGain' | 'trackPeak' | 'albumGain' | 'albumPeak';

const has = (item: UploadItem, field: Measured) =>
  item.request.metadata?.[field] !== undefined;

/** An album needs measuring when a file of it has no track or album gain. */
const needsMeasuring = (items: UploadItem[]) =>
  items.some(
    item =>
      (!item.tracks.some(track => track.segment) && !has(item, 'trackGain')) ||
      !has(item, 'albumGain'),
  );

const seconds = (item: UploadItem) =>
  item.tracks.reduce((sum, track) => sum + (track.duration ?? 0), 0) / 1000;

export interface ReplayGainDeps {
  measure: (file: Blob, rate?: number) => Promise<Measurement>;
  /** After each file, how many of how many are measured. */
  progress?: (done: number, total: number) => void;
  /** Stops between files. */
  cancelled?: () => boolean;
}

/**
 * Measures the albums of an upload that miss ReplayGain, and adds what
 * they miss to the files' details: a gain and peak per file, and one for
 * the album, from all its files together. A file of a cue sheet holds
 * several tracks, so it gets only the album's. An album with a file that
 * cannot be measured gets no album gain; its other files keep theirs.
 */
export const addReplayGain = async (
  items: UploadItem[],
  { measure, progress, cancelled }: ReplayGainDeps,
) => {
  const albums = new Map<unknown, UploadItem[]>();
  for (const item of items) {
    if (item.request.kind !== 'audio' || item.request.replaces) continue;
    albums.set(item.album, [...(albums.get(item.album) ?? []), item]);
  }
  const todo = [...albums.values()].filter(needsMeasuring);
  const total = todo.reduce((sum, album) => sum + album.length, 0);
  let done = 0;
  progress?.(done, total);
  for (const album of todo) {
    const measured: Measurement[] = [];
    let complete = true;
    for (const item of album) {
      if (cancelled?.()) return;
      const measurement =
        seconds(item) <= MAX_MEASURED_SECONDS
          ? await item
              .file()
              .then(file => measure(file, item.tracks[0]?.samplerate))
              .catch(() => undefined)
          : undefined;
      progress?.(++done, total);
      if (!measurement) {
        complete = false;
        continue;
      }
      measured.push(measurement);
      if (!item.tracks.some(track => track.segment)) {
        set(item, {
          trackGain: replayGainOf(integratedLoudness([measurement.blocks])),
          trackPeak: measurement.peak,
        });
      }
    }
    if (!complete || !measured.length) continue;
    const albumGain = replayGainOf(
      integratedLoudness(measured.map(measurement => measurement.blocks)),
    );
    const albumPeak = Math.max(
      ...measured.map(measurement => measurement.peak),
    );
    for (const item of album) set(item, { albumGain, albumPeak });
  }
};

/** Adds what a file does not have yet, as measured; a gain and its peak go together. */
const set = (item: UploadItem, values: Pick<UploadMetadata, Measured>) => {
  const metadata = { ...item.request.metadata };
  const sources = { ...item.request.sources };
  for (const [gain, peak] of [
    ['trackGain', 'trackPeak'],
    ['albumGain', 'albumPeak'],
  ] as const) {
    if (values[gain] === undefined || metadata[gain] !== undefined) continue;
    metadata[gain] = values[gain];
    sources[gain] = 'calculated';
    if (values[peak] !== undefined) {
      metadata[peak] = Math.round(values[peak] * 1e6) / 1e6;
      sources[peak] = 'calculated';
    }
  }
  item.request.metadata = metadata;
  item.request.sources = sources;
};
