import {
  cancelUpload,
  commitUpload,
  createMediaResource,
  createUpload,
  getUploadOffset,
  getUploads,
  NodeMp3StreamApiError,
  uploadFileBytes,
  type UploadCommit,
  type UploadFileRequest,
} from '../../api/node-mp3stream';
import type { Track } from '../../components/musicdb';
import { playerService } from '../../services/player-service';
import { uploadService } from '../../services/upload-service';
import {
  integratedLoudness,
  replayGainOf,
  type Measurement,
} from '../drop/loudness';
import { MAX_MEASURED_SECONDS, measureFile } from '../drop/replaygain';
import { hashFile } from '../drop/tags';
import { getServer, resolveMediaResourceUrl } from '../node-mp3stream';
import { pathOf } from './eligible';

/*
 * ReplayGain for collection tracks that have none: the app measures their
 * files, and saves the result by sending each file back to the server as
 * its own replacement. The server writes only the ReplayGain the file does
 * not have yet, and keeps the file as it was for 30 days.
 */

/** The size of one request, as an upload sends it. */
const PART_SIZE = 8 * 1024 * 1024;
const RETRIES = 3;
/** How often, and how long, to ask whether a commit that lost its answer is done. */
const POLL_MS = 3000;
const POLL_FOR_MS = 15 * 60 * 1000;

/** One measured file. */
export interface MeasuredTrack {
  track: Track;
  file: Blob;
  sha256: string;
  trackGain?: number;
  trackPeak: number;
}

/** What was measured, to show before it is applied and saved. */
export interface ReplayGainResult {
  scope: 'album' | 'track';
  tracks: MeasuredTrack[];
  albumGain?: number;
  albumPeak?: number;
}

/** Every step can be swapped in tests. */
export interface ReplayGainDeps {
  server: () => Promise<string | undefined>;
  /** A track's file, as the server has it. */
  download: (server: string, track: Track) => Promise<Blob>;
  measure: (file: Blob, rate?: number) => Promise<Measurement>;
  hash: (file: Blob) => Promise<string>;
  create: typeof createUpload;
  send: typeof uploadFileBytes;
  offset: typeof getUploadOffset;
  commit: typeof commitUpload;
  cancel: typeof cancelUpload;
  uploads: typeof getUploads;
  wait: (ms: number) => Promise<unknown>;
  /** How far it is, for the header's progress ring. */
  progress: (label: string, done: number, total: number) => void;
}

const download = async (server: string, track: Track) => {
  const resource = await createMediaResource(server, pathOf(track), 'browser');
  const response = await fetch(resolveMediaResourceUrl(resource.url, server));
  if (!response.ok) {
    throw new Error(`Unable to read ${track.title}: HTTP ${response.status}`);
  }
  return response.blob();
};

const defaults: ReplayGainDeps = {
  server: getServer,
  download,
  measure: measureFile,
  hash: file => hashFile(file),
  create: createUpload,
  send: uploadFileBytes,
  offset: getUploadOffset,
  commit: commitUpload,
  cancel: cancelUpload,
  uploads: getUploads,
  wait: ms => new Promise(resolve => setTimeout(resolve, ms)),
  progress: (label, done, total) => uploadService.show({ label, done, total }),
};

const REPLAYGAIN_FIELDS = ['trackGain', 'trackPeak', 'albumGain', 'albumPeak'];

const round = (peak: number) => Math.round(peak * 1e6) / 1e6;

/**
 * Downloads and measures the tracks. An album gets an album gain from all
 * of them together; it needs every track, so one that fails stops it.
 */
export const measureTracks = async (
  tracks: Track[],
  scope: 'album' | 'track',
  deps: Partial<ReplayGainDeps> = {},
): Promise<ReplayGainResult> => {
  const { server, download, measure, hash, progress } = {
    ...defaults,
    ...deps,
  };
  const at = await server();
  if (!at) throw new Error('Not connected to a server');
  const measured: MeasuredTrack[] = [];
  const blocks: Float64Array[] = [];
  try {
    for (const [index, track] of tracks.entries()) {
      progress('Measuring loudness', index, tracks.length);
      if (track.duration / 1000 > MAX_MEASURED_SECONDS) {
        throw new Error(`${track.title} is too long to measure`);
      }
      const file = await download(at, track);
      const measurement = await measure(file, track.samplerate || undefined);
      measured.push({
        track,
        file,
        sha256: await hash(file),
        trackGain: replayGainOf(integratedLoudness([measurement.blocks])),
        trackPeak: round(measurement.peak),
      });
      blocks.push(measurement.blocks);
    }
  } finally {
    uploadService.hide();
  }
  const result: ReplayGainResult = {
    scope,
    tracks: measured,
  };
  if (scope === 'album' && measured.length) {
    result.albumGain = replayGainOf(integratedLoudness(blocks));
    result.albumPeak = round(Math.max(...measured.map(t => t.trackPeak)));
  }
  return result;
};

const dB = (gain: number) => `${gain.toFixed(2)} dB`;

/** The question to ask before the result is applied and saved. */
export const describeResult = (result: ReplayGainResult) => {
  const count = result.tracks.length;
  if (result.scope === 'album') {
    return {
      heading: 'Apply ReplayGain?',
      body:
        `Album gain ${result.albumGain === undefined ? 'unknown' : dB(result.albumGain)}, ` +
        `with a track gain for each of its ${count} track${count === 1 ? '' : 's'}. ` +
        `To save it, the files go back to your server with these tags. ` +
        `The server keeps the files as they are now for 30 days.`,
      action: 'Apply and Save',
    };
  }
  const gain = result.tracks[0]?.trackGain;
  return {
    heading: 'Apply ReplayGain?',
    body:
      `Track gain ${gain === undefined ? 'unknown' : dB(gain)}. ` +
      `To save it, the file goes back to your server with this tag. ` +
      `The server keeps the file as it is now for 30 days.`,
    action: 'Apply and Save',
  };
};

/**
 * Uses the measured gains at once: on the collection's tracks and album, and
 * on the track that plays. Only gains a track or album does not have.
 */
export const applyResult = (result: ReplayGainResult) => {
  const playing = playerService.currentTrack;
  for (const { track, trackGain } of result.tracks) {
    const targets = [track, ...(playing?.id === track.id ? [playing] : [])];
    for (const target of targets) {
      if (!target.trackGain && trackGain !== undefined) {
        target.trackGain = trackGain;
      }
      if (
        target.album &&
        !target.album.albumGain &&
        result.albumGain !== undefined
      ) {
        target.album.albumGain = result.albumGain;
      }
    }
  }
  playerService.trackDetailsChanged();
};

/** The upload that saves the result: each file replaces itself. */
export const uploadRequests = (result: ReplayGainResult): UploadFileRequest[] =>
  result.tracks.map(({ track, file, sha256, trackGain, trackPeak }) => {
    const path = pathOf(track);
    const metadata: UploadFileRequest['metadata'] = {};
    if (trackGain !== undefined) {
      metadata.trackGain = trackGain;
      metadata.trackPeak = trackPeak;
    }
    if (result.albumGain !== undefined) {
      metadata.albumGain = result.albumGain;
      metadata.albumPeak = result.albumPeak;
    }
    return {
      relativePath: path,
      kind: 'audio',
      size: file.size,
      sha256,
      replaces: path,
      metadata,
      sources: Object.fromEntries(
        Object.keys(metadata).map(field => [field, 'calculated']),
      ),
    };
  });

/**
 * Whether a request failed without the server's answer: the connection
 * dropped, or a proxy in front of the server gave up waiting (502, 503,
 * 504). The server may have done it all the same.
 */
const lostAnswer = (error: unknown) =>
  error instanceof TypeError ||
  (error instanceof NodeMp3StreamApiError &&
    [0, 502, 503, 504].includes(error.status));

/** The upload was saved, but the server wrote no ReplayGain into any file. */
export class NothingWritten extends Error {}

/** A commit that may still finish: it is not cancelled. */
class StillSaving extends Error {}

/**
 * Waits for a commit whose answer was lost. The server removes an upload
 * once it is saved, and keeps it when saving fails; so an upload that is
 * no longer listed was saved.
 */
const savedAfterAll = async (
  server: string,
  uploadId: string,
  { uploads, wait }: ReplayGainDeps,
) => {
  for (let waited = 0; waited < POLL_FOR_MS; waited += POLL_MS) {
    const open = await uploads(server).catch(() => undefined);
    if (open && !open.uploads.some(upload => upload.uploadId === uploadId)) {
      return;
    }
    await wait(POLL_MS);
  }
  throw new StillSaving(
    'The server did not say it was done: check the album again later',
  );
};

/**
 * Saves the result on the server: the same files go back, each as its own
 * replacement, so the server writes the ReplayGain they miss, keeps them as
 * they were for 30 days, and scans their folders again.
 */
export const saveResult = async (
  result: ReplayGainResult,
  deps: Partial<ReplayGainDeps> = {},
) => {
  const all = { ...defaults, ...deps };
  const { server, create, send, offset, commit, cancel, progress } = all;
  const at = await server();
  if (!at) throw new Error('Not connected to a server');
  const maxFileSize = uploadService.capabilities?.maxFileSize;
  const tooLarge = result.tracks.find(
    ({ file }) => maxFileSize !== undefined && file.size > maxFileSize,
  );
  if (tooLarge) {
    throw new Error(`${tooLarge.track.title} is larger than the server takes`);
  }
  // the server has these files: it is asked to take them all the same
  const upload = await create(at, uploadRequests(result), { sendAll: true });
  let committed = false;
  try {
    const total = result.tracks.reduce((sum, { file }) => sum + file.size, 0);
    let done = 0;
    for (const [index, status] of upload.files.entries()) {
      const { file } = result.tracks[index];
      let sent = status.received;
      done += sent;
      let failures = 0;
      while (sent < file.size) {
        progress('Saving ReplayGain', done, total);
        try {
          const answer = await send(
            at,
            upload.uploadId,
            status.fileId,
            file.slice(sent, sent + PART_SIZE),
            sent,
            file.size,
          );
          done += answer.received - sent;
          sent = answer.received;
          failures = 0;
        } catch (error) {
          if (++failures > RETRIES) throw error;
          // what reached the server counts: go on from there
          const reached = await offset(
            at,
            upload.uploadId,
            status.fileId,
          ).catch(() => sent);
          done += reached - sent;
          sent = reached;
        }
      }
    }
    progress('Saving ReplayGain', total, total);
    let saved: UploadCommit;
    try {
      saved = await commit(at, upload.uploadId, false);
      committed = true;
    } catch (error) {
      if (!lostAnswer(error)) throw error;
      // the server may still be saving: a proxy gave up waiting for it
      progress('Saving ReplayGain', total, total);
      await savedAfterAll(at, upload.uploadId, all);
      return undefined;
    }
    // the server keeps the ReplayGain a file has; and a server before
    // ReplayGain in replacements takes the files, but writes no gain
    const written = saved.files.some(file =>
      file.tagsAdded.some(change => REPLAYGAIN_FIELDS.includes(change.field)),
    );
    if (!written) {
      throw new NothingWritten(
        'the files have ReplayGain already, which the collection does not show yet, or node-mp3stream is too old to write it',
      );
    }
    return saved;
  } catch (error) {
    // a saved upload is gone, and one that may still be saving is left be
    if (!committed && !(error instanceof StillSaving)) {
      await cancel(at, upload.uploadId).catch(() => undefined);
    }
    throw error;
  } finally {
    uploadService.hide();
  }
};
