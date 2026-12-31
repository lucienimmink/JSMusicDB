// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import type { UploadCommit, UploadFileRequest } from '../../api/node-mp3stream';
import type { UploadItem } from './upload';
import type { UploadDeps } from './upload-job';

const library = vi.hoisted(() => ({ mdb: {} as unknown }));
vi.mock('../../components/musicdb', () => ({
  get default() {
    return Promise.resolve(library.mdb);
  },
}));
vi.mock('idb-keyval', () => ({
  get: async () => undefined,
  set: async () => undefined,
}));

const { uploadService } = await import('../../services/upload-service');
const { libraryService } = await import('../../services/library-service');
const { setDroppedPlaylist } = await import('./current');
const { collection, dropped } = await import('./test-helpers');
const { PART_SIZE, UploadJob } = await import('./upload-job');

const item = (name: string, bytes: number): UploadItem => {
  const track = dropped(name, { title: name });
  const file = new File([new Uint8Array(bytes)], name);
  return {
    request: { relativePath: name, kind: 'audio', size: 0 },
    file: async () => file,
    tracks: [track],
    album: track.album,
  };
};

const commit = (dryRun: boolean): UploadCommit => ({
  dryRun,
  files: [],
});

/** A server that keeps what it receives; `exists` lists the files it has. */
const fakeServer = (exists: string[] = []) => {
  const received = new Map<string, number>();
  const deps: UploadDeps = {
    server: async () => 'https://music.test',
    hash: vi.fn(async (blob: Blob, progress?: (read: number) => void) => {
      progress?.(blob.size);
      return `hash-${blob.size}`;
    }),
    create: vi.fn(
      async (
        _server: string,
        files: UploadFileRequest[],
        { sendAll = false } = {},
      ) => ({
        uploadId: 'u1',
        createdAt: '',
        expiresAt: '',
        files: files.map((file, index) => ({
          fileId: `f${index + 1}`,
          relativePath: file.relativePath,
          kind: file.kind,
          size: file.size,
          received: 0,
          exists: !sendAll && exists.includes(file.relativePath),
        })),
      }),
    ) as unknown as UploadDeps['create'],
    send: vi.fn(async (_server, _upload, fileId, part, start) => {
      const total = start + part.size;
      received.set(fileId, total);
      return { received: total };
    }) as unknown as UploadDeps['send'],
    offset: vi.fn(
      async (_server, _upload, fileId) => received.get(fileId) ?? 0,
    ),
    commit: vi.fn(async (_server, _upload, dryRun) => commit(dryRun)),
    cancel: vi.fn(async () => undefined),
    replayGain: async () => false,
    // a block at -20 LUFS
    measure: vi.fn(async () => ({
      blocks: Float64Array.of(10 ** ((-20 + 0.691) / 10)),
      peak: 0.5,
    })),
  };
  return { deps, received };
};

describe('UploadJob', () => {
  it('hashes the files and asks where they go, then waits', async () => {
    const { deps } = fakeServer();
    const job = new UploadJob([item('a.flac', 3), item('b.flac', 4)], deps);
    await job.prepare();
    expect(job.phase).toBe('ready');
    expect(deps.create).toHaveBeenCalledWith(
      'https://music.test',
      [
        expect.objectContaining({
          relativePath: 'a.flac',
          size: 3,
          sha256: 'hash-3',
        }),
        expect.objectContaining({
          relativePath: 'b.flac',
          size: 4,
          sha256: 'hash-4',
        }),
      ],
      { sendAll: false },
    );
    expect(deps.commit).toHaveBeenCalledWith(
      'https://music.test',
      'u1',
      true,
      false,
    );
    expect(uploadService.progress).toBeUndefined();
  });

  it('sends in parts, skips what the server has, and saves', async () => {
    const { deps, received } = fakeServer(['b.flac']);
    const big = PART_SIZE + 10;
    const job = new UploadJob([item('a.flac', big), item('b.flac', 4)], deps);
    await job.prepare();
    await job.save();
    expect(deps.send).toHaveBeenCalledTimes(2);
    expect(received.get('f1')).toBe(big);
    expect(received.has('f2')).toBe(false);
    expect(deps.commit).toHaveBeenLastCalledWith(
      'https://music.test',
      'u1',
      false,
      false,
    );
    expect(job.phase).toBe('scanning');
    expect(job.files.every(file => file.item.tracks[0].local.uploaded)).toBe(
      true,
    );
    // the header shows it until the collection is matched again
    expect(uploadService.progress?.label).toBe('Saving in your collection');
    await job.cancel();
  });

  it('sends a cue sheet before it asks where files go, and not again', async () => {
    const { deps, received } = fakeServer();
    const cue = item('A/album.cue', 5);
    cue.request.kind = 'cue';
    const job = new UploadJob([item('A/album.flac', 8), cue], deps);
    const sentBeforeDryRun = vi.fn();
    vi.mocked(deps.commit).mockImplementation(async (_s, _u, dryRun) => {
      if (dryRun) sentBeforeDryRun(new Map(received));
      return commit(dryRun);
    });
    await job.prepare();
    // the server has the sheet, which says where its audio goes
    expect(sentBeforeDryRun).toHaveBeenCalledWith(new Map([['f2', 5]]));
    await job.save();
    expect(deps.send).toHaveBeenCalledTimes(2);
    expect(received).toEqual(
      new Map([
        ['f2', 5],
        ['f1', 8],
      ]),
    );
    await job.cancel();
  });

  it('goes on from what reached the server after a failed part', async () => {
    const { deps, received } = fakeServer();
    const send = deps.send;
    let failed = false;
    deps.send = vi.fn(async (...args: Parameters<UploadDeps['send']>) => {
      if (!failed && args[4] > 0) {
        failed = true;
        // the part arrived, but the answer did not
        received.set(args[2], args[4] + args[3].size);
        throw new Error('network');
      }
      return send(...args);
    }) as unknown as UploadDeps['send'];
    const size = PART_SIZE * 2 + 1;
    const job = new UploadJob([item('a.flac', size)], deps);
    await job.prepare();
    await job.save();
    expect(deps.offset).toHaveBeenCalledOnce();
    expect(received.get('f1')).toBe(size);
    expect(job.done).toBe(size);
    expect(job.phase).toBe('scanning');
    await job.cancel();
  });

  it('fails with the error once a part keeps failing', async () => {
    const { deps } = fakeServer();
    deps.send = vi.fn(async () => {
      throw new Error('offline');
    });
    const job = new UploadJob([item('a.flac', 3)], deps);
    await job.prepare();
    await job.save();
    expect(job.phase).toBe('failed');
    expect(job.error?.message).toBe('offline');
    expect(deps.commit).toHaveBeenCalledTimes(1);
  });

  it('measures ReplayGain before it asks where files go, when the setting is on', async () => {
    const { deps } = fakeServer();
    deps.replayGain = async () => true;
    const job = new UploadJob([item('a.flac', 3)], deps);
    const phases: string[] = [];
    job.addEventListener('change', () => phases.push(job.phase));
    await job.prepare();
    expect(deps.measure).toHaveBeenCalledOnce();
    expect(phases).toContain('measuring');
    expect(deps.create).toHaveBeenCalledWith(
      'https://music.test',
      [
        expect.objectContaining({
          sources: expect.objectContaining({ trackPeak: 'calculated' }),
        }),
      ],
      { sendAll: false },
    );
  });

  it('asks again where files go with overwrite, and saves with it', async () => {
    const { deps } = fakeServer();
    const job = new UploadJob([item('a.flac', 3)], deps);
    await job.prepare();
    await job.setOverwrite(true);
    expect(deps.commit).toHaveBeenLastCalledWith(
      'https://music.test',
      'u1',
      true,
      true,
    );
    await job.save();
    expect(deps.commit).toHaveBeenLastCalledWith(
      'https://music.test',
      'u1',
      false,
      true,
    );
    await job.cancel();
  });

  it('sends the files the server has when overwriting, without reading them again', async () => {
    const { deps } = fakeServer(['a.flac']);
    const job = new UploadJob([item('a.flac', 3)], deps);
    await job.prepare();
    expect(job.files[0].exists).toBe(true);
    await job.setOverwrite(true);
    expect(deps.hash).toHaveBeenCalledOnce();
    expect(deps.create).toHaveBeenLastCalledWith(
      'https://music.test',
      [expect.objectContaining({ sha256: 'hash-3' })],
      { sendAll: true },
    );
    // the first upload is forgotten
    expect(deps.cancel).toHaveBeenCalledWith('https://music.test', 'u1');
    await job.setOverwrite(false);
    expect(deps.create).toHaveBeenLastCalledWith(
      'https://music.test',
      expect.anything(),
      { sendAll: false },
    );
  });

  it('lets the server forget a cancelled upload', async () => {
    const { deps } = fakeServer();
    const job = new UploadJob([item('a.flac', 3)], deps);
    await job.prepare();
    await job.cancel();
    expect(job.phase).toBe('cancelled');
    expect(deps.cancel).toHaveBeenCalledWith('https://music.test', 'u1');
  });

  describe('matching what was uploaded', () => {
    const empty = collection([]);
    // the server saved it under other names than the file has
    const scanned = collection([
      {
        artist: 'Opeth',
        name: 'Damnation',
        tracks: [{ title: 'Windowpane', number: 1, seconds: 464 }],
      },
    ]);
    const upload = async (duringSave?: () => void) => {
      library.mdb = empty;
      const { deps } = fakeServer();
      deps.commit = vi.fn(async (_server, _upload, dryRun) => {
        if (!dryRun) duringSave?.();
        return {
          dryRun,
          files: [
            {
              fileId: 'f1',
              relativePath: 'a.flac',
              path: 'Opeth/Damnation/1.mp3',
              tagsAdded: [],
              warnings: [],
            },
          ],
        };
      });
      const file = item('a.flac', 3);
      const [track] = file.tracks;
      setDroppedPlaylist({
        type: 'dropped',
        name: 'Dropped',
        index: 0,
        tracks: [track],
      } as never);
      const job = new UploadJob([file], deps);
      await job.prepare();
      await job.save();
      return { job, track };
    };

    it('goes on until the collection has it', async () => {
      const { job, track } = await upload();
      // the end of another scan
      libraryService.refreshed();
      await vi.waitFor(() => expect(job.phase).toBe('done'));
      expect(track.local.match).toBeUndefined();
      library.mdb = scanned;
      libraryService.refreshed();
      await vi.waitFor(() =>
        expect(track.local.match?.title).toBe('Windowpane'),
      );
    });

    it('matches when the scan was done before the server answered', async () => {
      const { job, track } = await upload(() => {
        library.mdb = scanned;
        libraryService.refreshed();
      });
      await vi.waitFor(() => expect(job.phase).toBe('done'));
      expect(track.local.match?.title).toBe('Windowpane');
    });
  });
});
