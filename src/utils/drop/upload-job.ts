import {
  cancelUpload,
  commitUpload,
  createUpload,
  getUploadOffset,
  uploadFileBytes,
  type Upload,
  type UploadCommit,
} from '../../api/node-mp3stream';
import { isLocalTrack, type LocalTrack } from '../../components/musicdb/local';
import { libraryService } from '../../services/library-service';
import { playerService } from '../../services/player-service';
import { uploadService } from '../../services/upload-service';
import { getServer } from '../node-mp3stream';
import { getCurrentPlaylist, setCurrentPlaylist } from '../player';
import { currentDroppedPlaylist } from './current';
import { matchTracks } from './match';
import { addReplayGain, measureFile } from './replaygain';
import { hashFile } from './tags';
import { getSettingByName } from '../settings';
import type { UploadItem } from './upload';
import musicdb from '../../components/musicdb';

/** The size of one request: large enough to be quick, small to resume. */
export const PART_SIZE = 8 * 1024 * 1024;
const RETRIES = 3;

export type UploadPhase =
  | 'reading'
  | 'measuring'
  | 'ready'
  | 'sending'
  | 'saving'
  | 'scanning'
  | 'done'
  | 'failed'
  | 'cancelled';

export interface FileProgress {
  item: UploadItem;
  fileId?: string;
  /** The server has it already: it is not sent. */
  exists: boolean;
  sent: number;
}

/** Every step can be swapped in tests. */
export interface UploadDeps {
  server: () => Promise<string | undefined>;
  hash: typeof hashFile;
  create: typeof createUpload;
  send: typeof uploadFileBytes;
  offset: typeof getUploadOffset;
  commit: typeof commitUpload;
  cancel: typeof cancelUpload;
  /** Whether to measure ReplayGain: the user's ReplayGain setting. */
  replayGain: () => Promise<boolean>;
  measure: typeof measureFile;
}

const defaults: UploadDeps = {
  server: getServer,
  hash: hashFile,
  create: createUpload,
  send: uploadFileBytes,
  offset: getUploadOffset,
  commit: commitUpload,
  cancel: cancelUpload,
  replayGain: async () => !!(await getSettingByName('replaygain')),
  measure: measureFile,
};

/**
 * One upload, from reading the files to the rescan: it reads and hashes
 * them, shows where they will go, sends them, and saves them in the
 * collection. Each step tells `change` listeners.
 */
export class UploadJob extends EventTarget {
  phase: UploadPhase = 'reading';
  error?: Error;
  files: FileProgress[];
  upload?: Upload;
  preview?: UploadCommit;
  result?: UploadCommit;
  /** Files whose name is taken in the collection take the place of those. */
  overwrite = false;
  /** Whether the server takes every file, also those it has. */
  private sendAll = false;
  /** The files' SHA-256, read once. */
  private hashes: string[] = [];
  /** Bytes read while hashing, or sent. */
  done = 0;
  total = 0;
  private readonly deps: UploadDeps;
  private server = '';

  constructor(items: UploadItem[], deps: Partial<UploadDeps> = {}) {
    super();
    this.deps = { ...defaults, ...deps };
    this.files = items.map(item => ({ item, exists: false, sent: 0 }));
  }

  /** Read anew each time: cancel() changes it while a step awaits. */
  private get cancelled() {
    return this.phase === 'cancelled';
  }

  private changed() {
    const label =
      this.phase === 'reading'
        ? 'Reading files'
        : this.phase === 'measuring'
          ? 'Measuring loudness'
          : this.phase === 'sending'
            ? 'Uploading'
            : this.phase === 'saving' || this.phase === 'scanning'
              ? 'Saving in your collection'
              : '';
    if (
      ['reading', 'measuring', 'sending', 'saving', 'scanning'].includes(
        this.phase,
      )
    ) {
      uploadService.show({ label, done: this.done, total: this.total });
    } else {
      uploadService.hide();
    }
    this.dispatchEvent(new Event('change'));
  }

  private fail(error: unknown) {
    this.phase = 'failed';
    this.error = error instanceof Error ? error : new Error(String(error));
    this.changed();
  }

  /** Reads and hashes the files, starts the upload, and asks where they go. */
  async prepare() {
    try {
      this.server = (await this.deps.server()) ?? '';
      if (!this.server) throw new Error('No server to upload to');
      const blobs = await Promise.all(this.files.map(file => file.item.file()));
      this.total = blobs.reduce((sum, blob) => sum + blob.size, 0);
      this.done = 0;
      this.changed();
      const hashes: string[] = [];
      for (const [index, blob] of blobs.entries()) {
        const before = this.done;
        hashes.push(
          await this.deps.hash(blob, read => {
            this.done = before + read;
            this.changed();
          }),
        );
        this.done = before + blob.size;
        if (this.phase === 'cancelled') return;
        // the size is the file's own, read now
        this.files[index].item.request.size = blob.size;
      }
      if (await this.deps.replayGain().catch(() => false)) {
        this.phase = 'measuring';
        await addReplayGain(
          this.files.map(file => file.item),
          {
            measure: this.deps.measure,
            progress: (done, total) => {
              this.done = done;
              this.total = total;
              this.changed();
            },
            cancelled: () => this.cancelled,
          },
        );
        if (this.cancelled) return;
      }
      this.hashes = hashes;
      // overwriting sends every file, also those the server has
      await this.start(this.overwrite);
      this.phase = 'ready';
      this.changed();
    } catch (error) {
      this.fail(error);
    }
  }

  /** Starts the upload on the server, and asks where the files go. */
  private async start(sendAll: boolean) {
    const upload = await this.deps.create(
      this.server,
      this.files.map((file, index) => ({
        ...file.item.request,
        sha256: this.hashes[index],
      })),
      { sendAll },
    );
    this.sendAll = sendAll;
    upload.files.forEach((status, index) => {
      this.files[index].fileId = status.fileId;
      this.files[index].exists = status.exists;
      this.files[index].sent = status.received;
    });
    // the server reads a cue sheet to know where its files go, so it has to
    // have the sheet before it says: cue sheets are small, and go first
    for (const file of this.files) {
      if (file.item.request.kind !== 'cue' || file.exists) continue;
      await this.sendFile(upload.uploadId, file, true);
      if (this.cancelled) return;
    }
    this.preview = await this.deps.commit(
      this.server,
      upload.uploadId,
      true,
      this.overwrite,
    );
    this.upload = upload;
  }

  /** Files whose name is taken: kept next to them, or in their place. */
  get namesTaken() {
    return (this.preview?.files ?? []).filter(file => file.nameTaken);
  }

  /**
   * Whether files take the place of those with their names, and asks where
   * they go again. Overwriting sends every file, also those the server has:
   * the upload starts again on the server, without reading the files again.
   */
  async setOverwrite(overwrite: boolean) {
    const upload = this.upload;
    if (!upload || this.phase !== 'ready') return;
    this.overwrite = overwrite;
    try {
      const sendAll =
        overwrite && (this.sendAll || this.files.some(file => file.exists));
      if (sendAll !== this.sendAll) {
        await this.start(sendAll);
        // the server forgets the one it replaces
        await this.deps
          .cancel(this.server, upload.uploadId)
          .catch(() => undefined);
      } else {
        this.preview = await this.deps.commit(
          this.server,
          upload.uploadId,
          true,
          overwrite,
        );
      }
      this.changed();
    } catch (error) {
      this.fail(error);
    }
  }

  /** Sends what the server does not have, then saves it in the collection. */
  async save() {
    const upload = this.upload;
    if (!upload || this.phase !== 'ready') return;
    try {
      this.phase = 'sending';
      const sending = this.files.filter(file => !file.exists);
      this.total = sending.reduce(
        (sum, file) => sum + file.item.request.size,
        0,
      );
      this.done = sending.reduce((sum, file) => sum + file.sent, 0);
      this.changed();
      for (const file of sending) {
        await this.sendFile(upload.uploadId, file);
        if (this.phase !== 'sending') return;
      }
      this.phase = 'saving';
      this.changed();
      // the scan can be done before the server answers
      let refreshed = false;
      const stopWaiting = libraryService.on(
        'refresh',
        () => (refreshed = true),
      );
      this.result = await this.deps
        .commit(this.server, upload.uploadId, false, this.overwrite)
        .finally(stopWaiting);
      this.markUploaded(this.result);
      this.phase = 'scanning';
      this.changed();
      // the server rescans; once the collection is loaded again, match
      const match = () =>
        void matchUploads().finally(() => {
          if (this.phase === 'done') return;
          this.phase = 'done';
          this.changed();
        });
      if (refreshed) match();
      else libraryService.on('refresh', match, { once: true });
    } catch (error) {
      this.fail(error);
    }
  }

  /** Notes on the tracks that they are uploaded, and where their file is. */
  private markUploaded({ files }: UploadCommit) {
    const paths = new Map(files.map(({ fileId, path }) => [fileId, path]));
    for (const { item, fileId } of this.files) {
      for (const track of item.tracks) {
        track.local.uploaded = true;
        // the tracks of a cue sheet share a file: those go by name
        if (item.tracks.length === 1 && !track.segment && fileId)
          track.local.savedAs = paths.get(fileId);
      }
    }
  }

  /** Sends a file, from what the server has; `early`, before Save, for a cue sheet. */
  private async sendFile(uploadId: string, file: FileProgress, early = false) {
    const blob = await file.item.file();
    const fileId = file.fileId!;
    const size = blob.size;
    let failures = 0;
    while (file.sent < size || size === 0) {
      if (this.cancelled || (!early && this.phase !== 'sending')) return;
      const part = blob.slice(file.sent, file.sent + PART_SIZE);
      try {
        const status = await this.deps.send(
          this.server,
          uploadId,
          fileId,
          part,
          file.sent,
          size,
        );
        this.done += status.received - file.sent;
        file.sent = status.received;
        failures = 0;
        this.changed();
        if (size === 0) return;
      } catch (error) {
        if (++failures > RETRIES) throw error;
        // what reached the server counts: go on from there
        const offset = await this.deps
          .offset(this.server, uploadId, fileId)
          .catch(() => file.sent);
        this.done += offset - file.sent;
        file.sent = offset;
      }
    }
  }

  /** Stops, and the server forgets what it received. */
  async cancel() {
    const was = this.phase;
    this.phase = 'cancelled';
    this.changed();
    if (this.upload && was !== 'done' && was !== 'scanning') {
      await this.deps
        .cancel(this.server, this.upload.uploadId)
        .catch(() => undefined);
    }
  }
}

let stopMatching: (() => void) | undefined;

/**
 * Matches what was uploaded, now and each time the collection loads again,
 * until all of it is there: the first time can be another scan's.
 */
const matchUploads = async () => {
  stopMatching ??= libraryService.on('refresh', () => void matchUploads());
  if (await rematchDropped()) return;
  stopMatching?.();
  stopMatching = undefined;
};

/**
 * Matches the dropped playlist to the collection again, after uploads: the
 * uploaded tracks become collection tracks and lose their label. What
 * plays keeps playing its dropped file. Gives whether uploaded tracks are
 * still missing.
 */
export const rematchDropped = async () => {
  const playlist = currentDroppedPlaylist() ?? (await getCurrentPlaylist());
  if (!playlist || playlist.type !== 'dropped') return false;
  const mdb = await musicdb.catch(() => undefined);
  if (!mdb) return true;
  const local = playlist.tracks.filter(isLocalTrack);
  // a replaced file is a new collection track: match it afresh
  const before = new Map(local.map(track => [track, track.local.match]));
  for (const track of local) {
    if (track.local.uploaded) track.local.match = undefined;
  }
  const matched: LocalTrack[] = matchTracks(mdb, local);
  const missing = local.some(
    ({ local: { uploaded, hidden, match } }) => uploaded && !hidden && !match,
  );
  // not there yet: what it matched before still holds
  for (const [track, match] of before) track.local.match ??= match;
  if (matched.length) {
    await setCurrentPlaylist(playlist);
    playerService.playlistLoaded();
    playerService.trackDetailsChanged();
  }
  return missing;
};
