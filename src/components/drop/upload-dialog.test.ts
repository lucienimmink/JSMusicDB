// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UploadCapabilities } from '../../api/node-mp3stream';
import type { UploadItem } from '../../utils/drop/upload';

vi.mock('idb-keyval', () => ({
  createStore: () => ({}),
  get: async () => undefined,
  set: async () => {},
}));
vi.mock('../../utils/drop/upload-capabilities', () => ({
  refreshUploadCapabilities: async () => undefined,
}));

/** A job that stays where the test puts it. */
const jobs: FakeJob[] = [];
class FakeJob extends EventTarget {
  phase = 'reading';
  files: { item: UploadItem; exists: boolean; sent: number }[];
  done = 0;
  total = 0;
  overwrite = false;
  namesTaken = [];
  cancel = vi.fn(async () => {
    this.phase = 'cancelled';
  });
  constructor(items: UploadItem[]) {
    super();
    this.files = items.map(item => ({ item, exists: false, sent: 0 }));
    jobs.push(this);
  }
  async prepare() {
    this.phase = 'ready';
  }
}
vi.mock('../../utils/drop/upload-job', () => ({ UploadJob: FakeJob }));

const { uploadService } = await import('../../services/upload-service');
const { dropped } = await import('../../utils/drop/test-helpers');
const { DropAlbums } = await import('../../utils/drop/build');
const { showUploadDialog } = await import('./upload-dialog');

HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};

const album = (folder: string) => {
  const albums = new DropAlbums();
  return [1, 2].map(number => {
    const track = dropped(
      `${folder}/0${number}.flac`,
      { title: `${folder} ${number}`, album: folder, number },
      albums,
    );
    track.local.file = new File(['x'], `0${number}.flac`);
    return track;
  });
};

const shownFiles = () =>
  [
    ...(document
      .querySelector('upload-dialog')
      ?.shadowRoot?.querySelectorAll('.name') ?? []),
  ].map(name => name.textContent?.trim());

uploadService.setCapabilities({
  canUpload: true,
  maxFileSize: 1000,
  acceptedTypes: ['flac'],
  writableTagTypes: ['flac'],
  cueSheets: true,
  uploads: [],
} as UploadCapabilities);

afterEach(() => {
  document.body.replaceChildren();
  jobs.length = 0;
});

describe('<upload-dialog>', () => {
  it('shows the files of another drop, and the server forgets the unsent upload', async () => {
    await showUploadDialog(album('First'));
    expect(jobs).toHaveLength(1);
    await showUploadDialog(album('Second'));
    expect(jobs).toHaveLength(2);
    expect(jobs[0].cancel).toHaveBeenCalled();
    const dialog = document.querySelector('upload-dialog')!;
    await dialog.updateComplete;
    expect(shownFiles()).toEqual(['01.flac', '02.flac']);
    expect(jobs[1].files.map(file => file.item.request.relativePath)).toEqual([
      'Second/01.flac',
      'Second/02.flac',
    ]);
  });

  it('shows what happens to a file in short, and the rest once opened', async () => {
    await showUploadDialog(album('First'));
    Object.assign(jobs[0].files[0], { fileId: 'f1' });
    Object.assign(jobs[0], {
      preview: {
        files: [
          {
            fileId: 'f1',
            path: 'First/First - 01.flac',
            nameTaken: 'First/First - 01.flac',
            warnings: ['The year is not known'],
            tagsAdded: [
              { field: 'disc', value: '1' },
              { field: 'trackGain', value: '4.2', source: 'calculated' },
              { field: 'trackPeak', value: '0.1', source: 'calculated' },
            ],
          },
        ],
      },
    });
    const dialog = document.querySelector('upload-dialog')!;
    dialog.requestUpdate();
    await dialog.updateComplete;
    const rows = dialog.shadowRoot!.querySelectorAll('details');
    // the second file is not known yet: it does not open
    expect(rows).toHaveLength(1);
    expect(rows[0].open).toBe(false);
    const summary = rows[0].querySelector('summary')!;
    expect(summary.querySelector('.row-title')?.textContent).toBe('First 1');
    expect(
      [...summary.querySelectorAll('.tag')].map(tag => tag.textContent),
    ).toEqual([
      '1 warning',
      'Name taken',
      '1 detail added',
      'ReplayGain added',
    ]);
    const details = rows[0].querySelector('.details')!.textContent;
    expect(details).toContain('First/First - 01.flac');
    expect(details).toContain('The year is not known');
    expect(details).toContain('Track gain');
  });

  it('keeps the upload of the same files', async () => {
    await showUploadDialog(album('First'));
    await showUploadDialog(album('First'));
    expect(jobs).toHaveLength(1);
    expect(jobs[0].cancel).not.toHaveBeenCalled();
  });

  it('adds the tracks the collection has with the one switch', async () => {
    const tracks = album('First');
    tracks[0].local.match = tracks[1];
    await showUploadDialog(tracks);
    expect(jobs[0].files).toHaveLength(1);
    const dialog = document.querySelector('upload-dialog')!;
    await dialog.updateComplete;
    const toggle = dialog.shadowRoot!.querySelector<HTMLInputElement>(
      'input[role="switch"]',
    )!;
    expect(toggle.checked).toBe(false);
    toggle.checked = true;
    toggle.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(jobs).toHaveLength(2));
    expect(jobs[0].cancel).toHaveBeenCalled();
    expect(jobs[1].files).toHaveLength(2);
    // and it overwrites, also what the server has
    expect(jobs[1].overwrite).toBe(true);
  });

  it('only asks the server again when no tracks are added', async () => {
    await showUploadDialog(album('First'));
    const job = jobs[0];
    job.namesTaken = [{ fileId: 'f1' }] as never;
    const setOverwrite = vi.fn(async (on: boolean) => {
      job.overwrite = on;
    });
    Object.assign(job, { setOverwrite });
    const dialog = document.querySelector('upload-dialog')!;
    dialog.requestUpdate();
    await dialog.updateComplete;
    const toggle = dialog.shadowRoot!.querySelector<HTMLInputElement>(
      'input[role="switch"]',
    )!;
    toggle.checked = true;
    toggle.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(setOverwrite).toHaveBeenCalledWith(true));
    expect(jobs).toHaveLength(1);
  });

  it('closes once the upload is saved, and says so', async () => {
    const toasts: string[] = [];
    const listen = (event: Event) =>
      toasts.push((event as Event & { title: string }).title);
    window.addEventListener('show-toast', listen);
    await showUploadDialog(album('First'));
    const dialog = document.querySelector('upload-dialog')!;
    const element = dialog.shadowRoot!.querySelector('dialog')!;
    element.close ??= function (this: HTMLDialogElement) {
      this.open = false;
    };
    expect(element.open).toBe(true);
    jobs[0].phase = 'sending';
    jobs[0].dispatchEvent(new Event('change'));
    expect(element.open).toBe(true);
    jobs[0].phase = 'scanning';
    jobs[0].dispatchEvent(new Event('change'));
    jobs[0].dispatchEvent(new Event('change'));
    expect(element.open).toBe(false);
    expect(toasts).toEqual(['Uploaded to your collection']);
    window.removeEventListener('show-toast', listen);
  });

  it('keeps showing an upload that sends, until it is done', async () => {
    await showUploadDialog(album('First'));
    jobs[0].phase = 'sending';
    await showUploadDialog(album('Second'));
    expect(jobs).toHaveLength(1);
    jobs[0].phase = 'done';
    await showUploadDialog(album('Second'));
    expect(jobs).toHaveLength(2);
  });
});
