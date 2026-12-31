// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UploadCapabilities } from '../../api/node-mp3stream';
import type { Playlist } from '../../utils/player';

vi.mock('idb-keyval', () => ({
  createStore: () => ({}),
  get: async () => undefined,
  set: async () => {},
}));
vi.mock('../../utils/drop/upload-capabilities', () => ({
  refreshUploadCapabilities: async () => undefined,
}));

const { uploadService } = await import('../../services/upload-service');
const { dropped } = await import('../../utils/drop/test-helpers');
const { UploadAction } = await import('./upload-action');

const caps = (canUpload: boolean) =>
  ({
    canUpload,
    maxFileSize: 1000,
    acceptedTypes: ['flac'],
    writableTagTypes: ['flac'],
    cueSheets: true,
    uploads: [],
  }) as UploadCapabilities;

const mount = async (playlist: Playlist) => {
  const action = new UploadAction();
  action.playlist = playlist;
  document.body.append(action);
  await action.updateComplete;
  return action;
};

const button = (action: HTMLElement) =>
  action.shadowRoot?.querySelector('button') ?? null;

const droppedPlaylist = (): Playlist => ({
  name: 'Dropped',
  type: 'dropped',
  tracks: [
    dropped('a.flac', { title: 'A' }),
    dropped('b.flac', { title: 'B' }),
  ],
});

afterEach(() => {
  document.body.replaceChildren();
  uploadService.setCapabilities(null);
});

describe('<upload-action>', () => {
  it('shows only to an account that may upload', async () => {
    const action = await mount(droppedPlaylist());
    expect(button(action)).toBeNull();
    uploadService.setCapabilities(caps(true));
    await action.updateComplete;
    expect(button(action)?.textContent).toContain('Upload to collection');
  });

  it('hides once every dropped track is in the collection', async () => {
    uploadService.setCapabilities(caps(true));
    const playlist = droppedPlaylist();
    const action = await mount(playlist);
    for (const track of playlist.tracks) {
      (track as ReturnType<typeof dropped>).local.uploaded = true;
    }
    uploadService.hide();
    uploadService.show({ label: 'Saving', done: 1, total: 1 });
    await action.updateComplete;
    expect(button(action)).toBeNull();
  });

  it('is not there for other playlists', async () => {
    uploadService.setCapabilities(caps(true));
    const action = await mount({
      ...droppedPlaylist(),
      type: 'random',
    } as Playlist);
    expect(button(action)).toBeNull();
  });
});
