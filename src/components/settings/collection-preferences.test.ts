// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { libraryContext } from '../../services/contexts';
import { LibraryService } from '../../services/library-service';

const api = vi.hoisted(() => ({
  getRescan: vi.fn(async () => {}),
  lookUpMusicBrainzIds: vi.fn(async () => {}),
}));
vi.mock('../../utils/node-mp3stream', () => ({
  getJwt: async () => 'jwt',
  getServer: async () => 'https://music.example',
  ...api,
}));
vi.mock('../../utils/settings', () => ({
  getLastParsed: async () => undefined,
}));
vi.mock('../musicdb', () => ({
  default: Promise.resolve({
    totals: {
      artists: 1,
      albums: 2,
      tracks: 3,
      playingTime: 0,
      parsingTime: 0,
    },
  }),
}));

await import('./collection-preferences');

const mount = async (library = new LibraryService()) => {
  const root = document.createElement('div');
  new ContextProvider(root, { context: libraryContext, initialValue: library });
  document.body.append(root);
  const element = document.createElement('collection-preferences');
  root.append(element);
  await element.updateComplete;
  const button = (name: string) =>
    [...element.shadowRoot!.querySelectorAll('button')].find(button =>
      button.textContent!.includes(name),
    )!;
  return { element, library, button };
};

describe('<collection-preferences>', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.clearAllMocks();
  });

  it('starts a lookup of MusicBrainz IDs on the server', async () => {
    const { element, button } = await mount();
    expect(element.shadowRoot!.textContent).toContain(
      'Find missing MusicBrainz IDs for artists and albums',
    );
    button('Look up').click();
    await vi.waitFor(() =>
      expect(api.lookUpMusicBrainzIds).toHaveBeenCalledWith(
        'https://music.example',
      ),
    );
    await element.updateComplete;
    expect(button('Looking up…').disabled).toBe(true);
    expect(button('Rescan').disabled).toBe(true);
  });

  it('disables both while the server scans or looks up', async () => {
    const { element, library, button } = await mount();
    expect(button('Rescan').disabled).toBe(false);
    expect(button('Look up').disabled).toBe(false);

    library.scanProgress('scanning');
    await element.updateComplete;
    expect(button('Rescanning…').disabled).toBe(true);
    expect(button('Look up').disabled).toBe(true);

    library.scanProgress('looking-up');
    await element.updateComplete;
    expect(button('Rescan').disabled).toBe(true);
    expect(button('Looking up…').disabled).toBe(true);

    library.scanFinished();
    await element.updateComplete;
    expect(button('Rescan').disabled).toBe(false);
    expect(button('Look up').disabled).toBe(false);
  });

  it('knows a scan that runs when it opens', async () => {
    const library = new LibraryService();
    library.scanProgress('looking-up');
    const { button } = await mount(library);
    expect(button('Looking up…').disabled).toBe(true);
  });
});
