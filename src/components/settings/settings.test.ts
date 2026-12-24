// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ confirmed: true }));

vi.mock('idb-keyval', () => ({
  get: async () => undefined,
  set: async () => {},
  del: async () => {},
  clear: async () => {},
  createStore: () => ({}),
}));
vi.mock('../dialog/alert-dialog', () => ({
  confirmAction: async () => state.confirmed,
}));
vi.mock('../../utils/node-mp3stream', async importOriginal => ({
  ...(await importOriginal<object>()),
  getServer: async () => 'https://music.example',
  resetServer: async () => {},
}));
vi.mock('../../utils/lastfm', async importOriginal => ({
  ...(await importOriginal<object>()),
  getLastFMUserName: async () => 'someone',
  removeLastFMLink: async () => {},
}));
vi.mock('../../utils/listenbrainz-session', () => ({
  getLinkedListenBrainzUser: async () => undefined,
  isListenBrainzSkipped: async () => true,
  resetListenBrainzSetUp: async () => {},
  setLinkedListenBrainzUser: async () => {},
}));
vi.mock('./collection-preferences', () => ({}));
vi.mock('./plugins-preferences', () => ({}));
vi.mock('./naming-scheme-preferences', () => ({}));
vi.mock('./equalizer-preferences', () => ({}));
vi.mock('../alerts/update-alert', () => ({}));

const { sessionContext } = await import('../../services/contexts');
const { SessionService } = await import('../../services/session-service');
const { PreferencesDialog } = await import('./settings');

const changed = vi.fn();

const mount = async () => {
  const session = new SessionService();
  session.on('account-change', ({ account }) => changed(account));
  const root = document.createElement('div');
  new ContextProvider(root, { context: sessionContext, initialValue: session });
  document.body.append(root);
  const preferences = new PreferencesDialog();
  root.append(preferences);
  await preferences.show('accounts');
  const dialog = preferences.shadowRoot!.querySelector('dialog')!;
  const button = (name: string) =>
    [...preferences.shadowRoot!.querySelectorAll('.row')]
      .find(row => row.textContent?.includes(name))
      ?.querySelector('button');
  await vi.waitFor(() => expect(button('ListenBrainz')).toBeTruthy());
  return { dialog, button };
};

describe('<preferences-dialog> accounts', () => {
  beforeEach(() => {
    state.confirmed = true;
    changed.mockReset();
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it.each([
    ['node-mp3stream', 'mp3stream'],
    ['Last.fm', 'lastfm'],
    ['ListenBrainz', 'listenbrainz'],
  ])('closes when %s is logged out, unlinked or linked', async (name, id) => {
    const { dialog, button } = await mount();
    expect(dialog.open).toBe(true);
    button(name)!.click();
    await vi.waitFor(() => expect(changed).toHaveBeenCalledWith(id));
    expect(dialog.open).toBe(false);
  });

  it('stays open when logging out is cancelled', async () => {
    state.confirmed = false;
    const { dialog, button } = await mount();
    button('node-mp3stream')!.click();
    await new Promise(resolve => setTimeout(resolve));
    expect(dialog.open).toBe(true);
    expect(changed).not.toHaveBeenCalled();
  });
});

describe('<preferences-dialog> pages', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('keeps every page while it is open, and shows the chosen one', async () => {
    const { dialog } = await mount();
    const library = dialog.querySelector('collection-preferences')!;
    expect(library.closest<HTMLElement>('.preferences-page')!.hidden).toBe(
      true,
    );
    dialog.querySelector<HTMLElement>('#tab-library')!.click();
    await vi.waitFor(() =>
      expect(library.closest<HTMLElement>('.preferences-page')!.hidden).toBe(
        false,
      ),
    );
    // the same one: it does not load again
    expect(dialog.querySelector('collection-preferences')).toBe(library);
    expect(
      dialog.querySelectorAll('.preferences-page:not([hidden])'),
    ).toHaveLength(1);
  });
});
