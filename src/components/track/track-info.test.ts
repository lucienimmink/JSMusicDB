// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import type { Track } from '../musicdb';
import { channelsText } from './track-info';
import type { TrackInfoModal } from './track-info';

vi.mock('../album-art/album-art', () => ({}));

// happy-dom may lack the modal dialog API
HTMLDialogElement.prototype.showModal ??= function () {};
HTMLDialogElement.prototype.close ??= function () {};

const track = (extra: Partial<Track> = {}) =>
  ({
    title: 'The Day That Never Comes',
    trackArtist: 'Metallica',
    disc: 1,
    number: 2,
    duration: 476_000,
    type: 'flac',
    trackGain: -8.1,
    samplerate: 44100,
    bitrate: 1024 * 900,
    bits_per_sample: 16,
    channels: 2,
    source: { url: 'M/Metallica/Death Magnetic/02.flac' },
    album: {
      name: 'Death Magnetic',
      year: 2008,
      mbid: '',
      albumGain: -7.5,
      artist: { name: 'Metallica', albumArtist: '' },
    },
    ...extra,
  }) as unknown as Track;

const rows = (modal: TrackInfoModal) =>
  Object.fromEntries(
    [...modal.shadowRoot!.querySelectorAll('.row')].map(row => [
      row.querySelector('dt')!.textContent!.trim(),
      row.querySelector('dd')!.textContent!.trim(),
    ]),
  );

describe('<track-info-modal>', () => {
  it('shows the track as property rows in a dialog with a close button', async () => {
    const modal = document.createElement('track-info-modal') as TrackInfoModal;
    document.body.append(modal);
    await modal.open(track());

    const dialog = modal.shadowRoot!.querySelector('dialog')!;
    expect(dialog.getAttribute('closedby')).toBe('any');
    expect(modal.shadowRoot!.querySelector('.dialog-title')!.textContent).toBe(
      'Properties',
    );
    const close = modal.shadowRoot!.querySelector('.close-button')!;
    expect(close.getAttribute('aria-label')).toBe('Close');

    expect(rows(modal)).toMatchObject({
      Title: 'The Day That Never Comes',
      Artist: 'Metallica',
      Album: 'Death Magnetic',
      Length: '07:56',
      'File type': '.flac',
      'Sample rate': '44.1 kHz',
      'Bit rate': '900 kbps',
      'Bit depth': '16 bit',
      Channels: 'Stereo',
      Location: 'M/Metallica/Death Magnetic/02.flac',
    });
    // no album artist of its own: no row for it
    expect(rows(modal)).not.toHaveProperty('Album artist');
    modal.remove();
  });

  it('leaves out the stream details a file does not have', async () => {
    const modal = document.createElement('track-info-modal') as TrackInfoModal;
    document.body.append(modal);
    await modal.open(track({ samplerate: 0 }));
    expect(rows(modal)).not.toHaveProperty('Sample rate');
    expect(rows(modal)).not.toHaveProperty('Channels');
    modal.remove();
  });

  it('names the channels', () => {
    expect(channelsText(1)).toBe('Mono');
    expect(channelsText(2)).toBe('Stereo');
    expect(channelsText(6)).toBe('6 channels');
    expect(channelsText(0)).toBe('');
  });
});
