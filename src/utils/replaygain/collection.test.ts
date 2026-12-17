// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  UploadCapabilities,
  UploadFileRequest,
} from '../../api/node-mp3stream';
import type { Album, Track } from '../../components/musicdb';
import { measure as measureAudio, type Measurement } from '../drop/loudness';

vi.mock('idb-keyval', () => ({
  get: async () => undefined,
  set: async () => undefined,
}));

const { uploadService } = await import('../../services/upload-service');
const { playerService } = await import('../../services/player-service');
const { canCalculateAlbum, canCalculateTrack } = await import('./eligible');
const {
  applyResult,
  describeResult,
  measureTracks,
  saveResult,
  uploadRequests,
} = await import('./collection');
type Deps = import('./collection').ReplayGainDeps;

const capabilities = (
  extra: Partial<UploadCapabilities> = {},
): UploadCapabilities => ({
  canUpload: true,
  maxFileSize: 1_000_000,
  acceptedTypes: ['mp3', 'flac', 'm4a', 'ogg'],
  writableTagTypes: ['mp3', 'flac', 'm4a', 'ogg'],
  cueSheets: true,
  uploads: [],
  ...extra,
});

const albumOf = (tracks: Partial<Track>[], albumGain = 0) => {
  const album = {
    name: 'Damnation',
    albumGain,
    tracks: [],
  } as unknown as Album;
  album.tracks = tracks.map(
    (track, index) =>
      ({
        id: `t${index + 1}`,
        title: `Track ${index + 1}`,
        duration: 3000,
        samplerate: 48000,
        trackGain: 0,
        source: { url: `/Opeth/Damnation/0${index + 1}.flac` },
        album,
        ...track,
      }) as unknown as Track,
  );
  return album;
};

/** Each file measures as a 997 Hz sine of its amplitude, for 3 seconds. */
const loudnessOf = new WeakMap<Blob, number>();
const fileFor = (amplitude: number, size = 10) => {
  const file = new Blob([new Uint8Array(size)]);
  loudnessOf.set(file, amplitude);
  return file;
};
const measure = vi.fn(async (file: Blob): Promise<Measurement> => {
  const amplitude = loudnessOf.get(file) ?? 0;
  const wave = Float32Array.from(
    { length: 3 * 48000 },
    (_, index) => amplitude * Math.sin((2 * Math.PI * 997 * index) / 48000),
  );
  return measureAudio([wave, wave], 48000);
});

beforeEach(() => {
  uploadService.setCapabilities(capabilities());
  uploadService.hide();
});

describe('which albums and tracks get ReplayGain calculated', () => {
  it('needs an account that may upload, and a gain that is missing', () => {
    const album = albumOf([{}, { trackGain: -5 }]);
    expect(canCalculateAlbum(album)).toBe(true);
    expect(canCalculateTrack(album.tracks[0])).toBe(true);
    expect(canCalculateTrack(album.tracks[1])).toBe(false);
    expect(canCalculateAlbum(albumOf([{}], -7))).toBe(false);

    uploadService.setCapabilities(capabilities({ canUpload: false }));
    expect(canCalculateAlbum(album)).toBe(false);
    expect(canCalculateTrack(album.tracks[0])).toBe(false);
    uploadService.setCapabilities(null);
    expect(canCalculateAlbum(album)).toBe(false);
  });

  it('needs files the server tags, each a whole file', () => {
    expect(
      canCalculateAlbum(
        albumOf([{}, { source: { url: 'a/02.wav' } } as never]),
      ),
    ).toBe(false);
    expect(canCalculateAlbum(albumOf([{ segment: { start: 0 } }]))).toBe(false);
    uploadService.setCapabilities(capabilities({ writableTagTypes: ['mp3'] }));
    expect(canCalculateAlbum(albumOf([{}]))).toBe(false);
  });
});

describe('measuring', () => {
  it('gives each track its gain and peak, and the album its own', async () => {
    const album = albumOf([{}, {}]);
    const files = [fileFor(0.5), fileFor(0.3)];
    const progress = vi.fn();
    const result = await measureTracks(album.tracks, 'album', {
      server: async () => 'https://music.test',
      download: async (_server, track) => files[album.tracks.indexOf(track)],
      measure,
      hash: async file => `hash-${files.indexOf(file)}`,
      progress,
    });
    const [loud, quiet] = result.tracks;
    expect(loud.trackGain).toBeLessThan(quiet.trackGain!);
    expect(result.albumGain).toBeGreaterThan(loud.trackGain!);
    expect(result.albumGain).toBeLessThan(quiet.trackGain!);
    expect(loud.trackPeak).toBeCloseTo(0.5, 3);
    expect(result.albumPeak).toBe(loud.trackPeak);
    expect(result.tracks.map(track => track.sha256)).toEqual([
      'hash-0',
      'hash-1',
    ]);
    expect(progress).toHaveBeenCalledWith('Measuring loudness', 1, 2);
    expect(uploadService.progress).toBeUndefined();
  });

  it('measures one track without an album gain', async () => {
    const [track] = albumOf([{}]).tracks;
    const result = await measureTracks([track], 'track', {
      server: async () => 'https://music.test',
      download: async () => fileFor(0.5),
      measure,
      hash: async () => 'hash',
      progress: () => undefined,
    });
    expect(result.tracks[0].trackGain).toBeDefined();
    expect(result.albumGain).toBeUndefined();
  });

  it('stops when a file cannot be read', async () => {
    const album = albumOf([{}, {}]);
    await expect(
      measureTracks(album.tracks, 'album', {
        server: async () => 'https://music.test',
        download: async () => {
          throw new Error('HTTP 500');
        },
        measure,
        hash: async () => 'hash',
      }),
    ).rejects.toThrow('HTTP 500');
    expect(uploadService.progress).toBeUndefined();
  });
});

const measured = async (album: Album, scope: 'album' | 'track' = 'album') =>
  measureTracks(scope === 'album' ? album.tracks : [album.tracks[0]], scope, {
    server: async () => 'https://music.test',
    download: async () => fileFor(0.5, 20),
    measure,
    hash: async () => 'hash',
    progress: () => undefined,
  });

describe('saving', () => {
  it('sends each file back as its own replacement, with what was measured', async () => {
    const result = await measured(albumOf([{}, {}]));
    const [first] = uploadRequests(result);
    expect(first).toMatchObject({
      relativePath: 'Opeth/Damnation/01.flac',
      replaces: 'Opeth/Damnation/01.flac',
      kind: 'audio',
      size: 20,
      sha256: 'hash',
      metadata: {
        trackGain: result.tracks[0].trackGain,
        trackPeak: result.tracks[0].trackPeak,
        albumGain: result.albumGain,
        albumPeak: result.albumPeak,
      },
      sources: {
        trackGain: 'calculated',
        trackPeak: 'calculated',
        albumGain: 'calculated',
        albumPeak: 'calculated',
      },
    });
    const [single] = uploadRequests(await measured(albumOf([{}]), 'track'));
    expect(Object.keys(single.metadata ?? {})).toEqual([
      'trackGain',
      'trackPeak',
    ]);
  });

  const fakeServer = (failSends = 0, written = true) => {
    let failures = failSends;
    const received = new Map<string, number>();
    const deps: Partial<Deps> = {
      server: async () => 'https://music.test',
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
          exists: false,
        })),
      })) as unknown as Deps['create'],
      send: vi.fn(async (_server, _upload, fileId, part, start) => {
        if (failures-- > 0) throw new Error('network');
        const total = start + part.size;
        received.set(fileId, total);
        return { fileId, received: total, complete: false };
      }) as unknown as Deps['send'],
      offset: vi.fn(
        async (_server, _upload, fileId) => received.get(fileId) ?? 0,
      ) as unknown as Deps['offset'],
      commit: vi.fn(async () => ({
        dryRun: false,
        files: written
          ? [
              {
                fileId: 'f1',
                relativePath: 'Opeth/Damnation/01.flac',
                path: 'Opeth/Damnation/01.flac',
                tagsAdded: [{ field: 'trackGain', value: '-6.00 dB' }],
                warnings: [],
              },
            ]
          : [],
      })),
      cancel: vi.fn(async () => undefined),
      progress: () => undefined,
    };
    return { deps, received };
  };

  it('sends every file, also those the server has, and saves the upload', async () => {
    const result = await measured(albumOf([{}, {}]));
    const { deps, received } = fakeServer(1);
    await saveResult(result, deps);
    expect(deps.create).toHaveBeenCalledWith(
      'https://music.test',
      expect.any(Array),
      { sendAll: true },
    );
    expect([...received.values()]).toEqual([20, 20]);
    expect(deps.commit).toHaveBeenCalledWith('https://music.test', 'u1', false);
    expect(deps.cancel).not.toHaveBeenCalled();
    expect(uploadService.progress).toBeUndefined();
  });

  it('says why when the server wrote no ReplayGain, and cancels nothing', async () => {
    const result = await measured(albumOf([{}]));
    const { deps } = fakeServer(0, false);
    await expect(saveResult(result, deps)).rejects.toThrow(
      'the files have ReplayGain already',
    );
    // the upload is saved, and gone: there is nothing to cancel
    expect(deps.cancel).not.toHaveBeenCalled();
  });

  it('waits for a commit whose answer a proxy lost, and takes it as saved once the upload is gone', async () => {
    const { NodeMp3StreamApiError } = await import('../../api/node-mp3stream');
    const result = await measured(albumOf([{}]));
    const { deps } = fakeServer();
    let polls = 0;
    const uploads = vi.fn(async () => ({
      ...capabilities(),
      // still saving at first, then gone
      uploads: polls++ < 2 ? [{ uploadId: 'u1' }] : [],
    })) as unknown as Deps['uploads'];
    const wait = vi.fn(async () => undefined);
    await expect(
      saveResult(result, {
        ...deps,
        commit: vi.fn(async () => {
          throw new NodeMp3StreamApiError('Unable to save upload', 504);
        }),
        uploads,
        wait,
      }),
    ).resolves.toBeUndefined();
    expect(uploads).toHaveBeenCalledTimes(3);
    expect(wait).toHaveBeenCalledTimes(2);
    expect(deps.cancel).not.toHaveBeenCalled();
  });

  it('says so when the upload is still open after waiting, and leaves it be', async () => {
    const result = await measured(albumOf([{}]));
    const { deps } = fakeServer();
    await expect(
      saveResult(result, {
        ...deps,
        commit: vi.fn(async () => {
          throw new TypeError('Failed to fetch');
        }),
        uploads: vi.fn(async () => ({
          ...capabilities(),
          uploads: [{ uploadId: 'u1' }],
        })) as unknown as Deps['uploads'],
        wait: async () => undefined,
      }),
    ).rejects.toThrow('did not say it was done');
    expect(deps.cancel).not.toHaveBeenCalled();
  });

  it('fails at once when the server refuses the commit', async () => {
    const { NodeMp3StreamApiError } = await import('../../api/node-mp3stream');
    const result = await measured(albumOf([{}]));
    const { deps } = fakeServer();
    const uploads = vi.fn();
    await expect(
      saveResult(result, {
        ...deps,
        commit: vi.fn(async () => {
          throw new NodeMp3StreamApiError('Unable to save upload', 409);
        }),
        uploads: uploads as unknown as Deps['uploads'],
      }),
    ).rejects.toThrow('Unable to save upload');
    expect(uploads).not.toHaveBeenCalled();
    expect(deps.cancel).toHaveBeenCalled();
  });

  it('stops the upload on the server when sending fails', async () => {
    const result = await measured(albumOf([{}]));
    const { deps } = fakeServer(10);
    await expect(saveResult(result, deps)).rejects.toThrow('network');
    expect(deps.cancel).toHaveBeenCalledWith('https://music.test', 'u1');
    expect(deps.commit).not.toHaveBeenCalled();
  });

  it('sends nothing larger than the server takes', async () => {
    uploadService.setCapabilities(capabilities({ maxFileSize: 10 }));
    const result = await measured(albumOf([{}]));
    const { deps } = fakeServer();
    await expect(saveResult(result, deps)).rejects.toThrow('larger');
    expect(deps.create).not.toHaveBeenCalled();
  });
});

describe('applying', () => {
  it('fills only the gains that are missing, also on the playing track', async () => {
    const album = albumOf([{}, { trackGain: -5 }]);
    const result = await measured(album);
    const playing = { ...album.tracks[0], album: { ...album } } as Track;
    vi.spyOn(playerService, 'currentTrack', 'get').mockReturnValue(playing);
    const changed = vi.spyOn(playerService, 'trackDetailsChanged');
    applyResult(result);
    expect(album.tracks[0].trackGain).toBe(result.tracks[0].trackGain);
    expect(album.tracks[1].trackGain).toBe(-5);
    expect(album.albumGain).toBe(result.albumGain);
    expect(playing.trackGain).toBe(result.tracks[0].trackGain);
    expect(playing.album.albumGain).toBe(result.albumGain);
    expect(changed).toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('asks with what was measured, and says the files are kept', async () => {
    const album = await measured(albumOf([{}, {}]));
    expect(describeResult(album).body).toContain(
      `Album gain ${album.albumGain!.toFixed(2)} dB`,
    );
    expect(describeResult(album).body).toContain('30 days');
    const track = await measured(albumOf([{}]), 'track');
    expect(describeResult(track).body).toContain(
      `Track gain ${track.tracks[0].trackGain!.toFixed(2)} dB`,
    );
  });
});
