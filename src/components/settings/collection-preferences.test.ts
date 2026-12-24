// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { libraryContext } from '../../services/contexts';
import { LibraryService } from '../../services/library-service';

const api = vi.hoisted(() => ({
  getRescan: vi.fn(async () => {}),
  lookUpMusicBrainzIds: vi.fn(async () => {}),
  lookupServices: vi.fn(async (): Promise<Service[] | null> => SERVICES),
  turnLookupService: vi.fn(
    async (_server: string, id: string, enabled: boolean) =>
      SERVICES.map(service =>
        service.id === id ? { ...service, enabled } : service,
      ),
  ),
}));
type Service = {
  id: 'listenbrainz' | 'musicbrainz' | 'lastfm';
  name: string;
  available: boolean;
  enabled: boolean;
};
const SERVICES = vi.hoisted((): Service[] => [
  { id: 'listenbrainz', name: 'ListenBrainz', available: true, enabled: true },
  { id: 'musicbrainz', name: 'MusicBrainz', available: true, enabled: true },
  { id: 'lastfm', name: 'Last.fm', available: false, enabled: true },
]);
vi.mock('../../utils/node-mp3stream', () => ({
  getJwt: async () => 'jwt',
  getServer: async () => 'https://music.example',
  ...api,
}));
vi.mock('../../utils/settings', () => ({
  getLastParsed: async () => undefined,
}));
const scanned = vi.hoisted(() => ({ at: undefined as Date | undefined }));
vi.mock('../musicdb', () => ({
  lastScanned: () => scanned.at,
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
    scanned.at = undefined;
  });

  it('says when the server last scanned the collection', async () => {
    scanned.at = new Date(2026, 11, 22, 14, 30);
    const { element } = await mount();
    await vi.waitFor(() =>
      expect(element.shadowRoot!.textContent).toContain(
        '2 albums • 3 tracks • scanned',
      ),
    );
    element.shadowRoot!.querySelector<HTMLElement>('.statistics-row')!.click();
    await element.updateComplete;
    const text = element.shadowRoot!.textContent!;
    expect(text).toContain('Last scanned');
    expect(text).toContain('2026');
    expect(text).toContain('Last loaded on this device');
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

  it('turns the web services of the lookup on and off', async () => {
    const { element } = await mount();
    const toggle = (id: string) =>
      element.shadowRoot!.querySelector<HTMLInputElement>(
        `input[role=switch][name=${id}]`,
      )!;
    await vi.waitFor(() => expect(toggle('musicbrainz').disabled).toBe(false));
    expect(toggle('musicbrainz').checked).toBe(true);
    // a service without its token or key on the server cannot be turned on or off
    expect(toggle('lastfm').disabled).toBe(true);
    expect(element.shadowRoot!.textContent).toContain(
      'Needs a Last.fm API key on the server',
    );

    toggle('musicbrainz').click();
    await vi.waitFor(() =>
      expect(api.turnLookupService).toHaveBeenCalledWith(
        'https://music.example',
        'musicbrainz',
        false,
      ),
    );
    await element.updateComplete;
    expect(toggle('musicbrainz').checked).toBe(false);
    expect(element.shadowRoot!.textContent).toContain('Not asked');
  });

  it('puts a switch back that could not be saved', async () => {
    api.turnLookupService.mockRejectedValueOnce(new Error('offline'));
    const { element } = await mount();
    const toggle = () =>
      element.shadowRoot!.querySelector<HTMLInputElement>(
        'input[role=switch][name=listenbrainz]',
      )!;
    await vi.waitFor(() => expect(toggle().disabled).toBe(false));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    toggle().click();
    await vi.waitFor(() => expect(api.turnLookupService).toHaveBeenCalled());
    await vi.waitFor(() => expect(toggle().disabled).toBe(false));
    expect(toggle().checked).toBe(true);
  });

  it('has the web services in place, greyed out, until the server answers', async () => {
    const answer = Promise.withResolvers<Service[] | null>();
    api.lookupServices.mockReturnValueOnce(answer.promise);
    const { element } = await mount();
    const toggles = () => [
      ...element.shadowRoot!.querySelectorAll<HTMLInputElement>(
        'input[role=switch]',
      ),
    ];
    expect(toggles().map(({ name }) => name)).toEqual(
      SERVICES.map(({ id }) => id),
    );
    expect(toggles().every(({ disabled }) => disabled)).toBe(true);
    answer.resolve(SERVICES);
    await vi.waitFor(() => expect(toggles()[0].disabled).toBe(false));
    expect(toggles()).toHaveLength(SERVICES.length);
  });

  it('shows no web services for a server that cannot say', async () => {
    api.lookupServices.mockResolvedValueOnce(null);
    const { element } = await mount();
    await new Promise(resolve => setTimeout(resolve));
    await element.updateComplete;
    expect(element.shadowRoot!.querySelector('input[role=switch]')).toBeNull();
    expect(element.shadowRoot!.textContent).not.toContain('Web services');
  });

  it('knows a scan that runs when it opens', async () => {
    const library = new LibraryService();
    library.scanProgress('looking-up');
    const { button } = await mount(library);
    expect(button('Looking up…').disabled).toBe(true);
  });
});
