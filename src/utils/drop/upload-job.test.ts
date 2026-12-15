// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import type { UploadCommit, UploadFileRequest } from '../../api/node-mp3stream';
import type { UploadItem } from './upload';
import type { UploadDeps } from './upload-job';

vi.mock('idb-keyval', () => ({
  get: async () => undefined,
  set: async () => undefined,
}));

const { uploadService } = await import('../../services/upload-service');
const { dropped } = await import('./test-helpers');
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
    create: vi.fn(async (_server: string, files: UploadFileRequest[]) => ({
      uploadId: 'u1',
      createdAt: '',
      expiresAt: '',
      files: files.map((file, index) => ({
        fileId: `f${index + 1}`,
        relativePath: file.relativePath,
        kind: file.kind,
        size: file.size,
        received: 0,
        exists: exists.includes(file.relativePath),
      })),
    })) as unknown as UploadDeps['create'],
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
  };
  return { deps, received };
};

describe('UploadJob', () => {
  it('hashes the files and asks where they go, then waits', async () => {
    const { deps } = fakeServer();
    const job = new UploadJob([item('a.flac', 3), item('b.flac', 4)], deps);
    await job.prepare();
    expect(job.phase).toBe('ready');
    expect(deps.create).toHaveBeenCalledWith('https://music.test', [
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
    ]);
    expect(deps.commit).toHaveBeenCalledWith('https://music.test', 'u1', true);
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
    );
    expect(job.phase).toBe('scanning');
    expect(job.files.every(file => file.item.tracks[0].local.uploaded)).toBe(
      true,
    );
    // the header shows it until the collection is matched again
    expect(uploadService.progress?.label).toBe('Saving in your collection');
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

  it('lets the server forget a cancelled upload', async () => {
    const { deps } = fakeServer();
    const job = new UploadJob([item('a.flac', 3)], deps);
    await job.prepare();
    await job.cancel();
    expect(job.phase).toBe('cancelled');
    expect(deps.cancel).toHaveBeenCalledWith('https://music.test', 'u1');
  });
});
