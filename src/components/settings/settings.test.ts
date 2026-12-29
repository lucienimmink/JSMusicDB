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

const { sessionContext, settingsContext, targetsContext } =
  await import('../../services/contexts');
const { SessionService } = await import('../../services/session-service');
const { PreferencesDialog, skinChoices } = await import('./settings');
const { SubpageEvent } = await import('./subpage-event');
const { TargetsService } = await import('../../services/targets-service');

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

  it('moves with the arrow keys along the tabs, also when a skin has them in a list', async () => {
    const { dialog } = await mount();
    const tabs = dialog.querySelector<HTMLElement>('.switcher')!;
    const press = async (key: string) => {
      tabs.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await new Promise(resolve => setTimeout(resolve));
      return tabs.querySelector('[aria-selected="true"]')!.id;
    };
    expect(tabs.ariaOrientation).toBe('horizontal');
    expect(await press('ArrowDown')).toBe('tab-accounts');
    expect(await press('ArrowRight')).toBe('tab-playback');
    tabs.style.flexDirection = 'column';
    tabs.dispatchEvent(new FocusEvent('focusin'));
    expect(tabs.ariaOrientation).toBe('vertical');
    expect(await press('ArrowRight')).toBe('tab-playback');
    expect(await press('ArrowDown')).toBe('tab-appearance');
    expect(await press('ArrowUp')).toBe('tab-playback');
  });

  it('starts with a list of the pages where a skin has one', async () => {
    const { dialog } = await mount();
    const host = (dialog.getRootNode() as ShadowRoot).host as InstanceType<
      typeof PreferencesDialog
    >;
    host.close();
    dialog.style.setProperty('--starts-with-list', '1');
    await host.show();
    await host.updateComplete;
    expect(dialog.dataset.picked).toBeUndefined();
    const tabs = dialog.querySelector<HTMLElement>('.switcher')!;
    tabs.style.flexDirection = 'column';
    // the arrows only move along the list
    const selected = () => tabs.querySelector('[aria-selected="true"]')!.id;
    const before = selected();
    dialog
      .querySelector(`#${before}`)!
      .dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
      );
    await host.updateComplete;
    expect(selected()).toBe(before);
    dialog.querySelector<HTMLElement>('#tab-library')!.click();
    await host.updateComplete;
    expect(dialog.dataset.picked).toBe('');
    expect(dialog.querySelector('.this-page')!.textContent).toBe('Library');
    // back to the list, then out of the dialog
    const goBack = () => (host as unknown as { goBack(): boolean }).goBack();
    expect(goBack()).toBe(true);
    await host.updateComplete;
    expect(dialog.dataset.picked).toBeUndefined();
    expect(goBack()).toBe(false);
  });

  it('leaves a sub-page when a tab beside it is chosen', async () => {
    const { dialog } = await mount();
    const close = vi.fn();
    dialog
      .querySelector('.preferences-page')!
      .dispatchEvent(
        new SubpageEvent({ title: 'Deeper', depth: 1, back: vi.fn(), close }),
      );
    await vi.waitFor(() =>
      expect(dialog.querySelector('.subpage-title')).toBeTruthy(),
    );
    dialog.querySelector<HTMLElement>('#tab-library')!.click();
    await vi.waitFor(() =>
      expect(dialog.querySelector('.subpage-title')).toBeNull(),
    );
    expect(close).toHaveBeenCalledOnce();
  });
});

describe('<preferences-dialog> appearance', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('saves what the headings of lists do', async () => {
    const set = vi.fn(async () => {});
    const root = document.createElement('div');
    new ContextProvider(root, {
      context: settingsContext,
      initialValue: { set } as never,
    });
    document.body.append(root);
    const preferences = new PreferencesDialog();
    root.append(preferences);
    await preferences.show('appearance');
    const select = await vi.waitFor(() => {
      const found = preferences.shadowRoot!.querySelector<HTMLSelectElement>(
        'select[name=headings]',
      );
      expect(found).toBeTruthy();
      return found!;
    });
    expect(select.value).toBe('');
    select.value = 'scroll';
    select.dispatchEvent(new Event('change'));
    await vi.waitFor(() =>
      expect(set).toHaveBeenCalledWith('headings', 'scroll', preferences),
    );
  });
});

describe('<preferences-dialog> a DAC player', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  const dac = (output: object) =>
    ({
      id: 'jsmusicdb:dac',
      type: 'jsmusicdb',
      name: 'Headphone DAC',
      available: true,
      capabilities: {},
      output,
    }) as never;

  it('is exclusive or shared, and shows what came of a choice', async () => {
    const targets = new TargetsService();
    targets.handle({
      type: 'target-added',
      target: dac({ mode: 'shared', canSwitch: true }),
    });
    const setOutputMode = vi
      .spyOn(targets, 'setOutputMode')
      .mockResolvedValue(undefined);
    const root = document.createElement('div');
    new ContextProvider(root, {
      context: targetsContext,
      initialValue: targets,
    });
    document.body.append(root);
    const preferences = new PreferencesDialog();
    root.append(preferences);
    await preferences.show('playback');
    await preferences.updateComplete;
    const select = () =>
      preferences.shadowRoot!.querySelector<HTMLSelectElement>(
        'select[name="output-jsmusicdb:dac"]',
      );
    expect(select()!.value).toBe('shared');

    select()!.value = 'exclusive';
    select()!.dispatchEvent(new Event('change'));
    expect(setOutputMode).toHaveBeenCalledWith('jsmusicdb:dac', 'exclusive');

    // it did not work: still shared, and it says why
    targets.handle({
      type: 'target-updated',
      target: dac({ mode: 'shared', canSwitch: true, problem: 'In use.' }),
    });
    await preferences.updateComplete;
    expect(select()!.value).toBe('shared');
    expect(select()!.closest('.row')!.textContent).toContain('In use.');

    // one that has no choice is not there
    targets.handle({
      type: 'target-updated',
      target: dac({ mode: 'shared' }),
    });
    await preferences.updateComplete;
    expect(select()).toBeNull();
  });
});

describe('the skins to choose from', () => {
  const skin = (key: string, look: object) =>
    ({
      entry: { plugin: { manifest: { name: key } } },
      item: { key, title: key, ...look },
    }) as never;
  const system = skin('system', { uses: null });
  const dusk = skin('dusk', { address: '/dusk.css', modern: true });
  const dawn = skin('dawn', { address: '/dawn.css', modern: false });

  it('are in groups once one says that it is modern', () => {
    expect(skinChoices([dawn, system, dusk])).toEqual({
      choices: { system: 'system' },
      groups: [
        { title: 'Modern', choices: { '': 'Default', dusk: 'dusk' } },
        { title: 'Classic', choices: { dawn: 'dawn' } },
      ],
    });
    expect(skinChoices([dusk]).groups).toHaveLength(1);
  });

  it('are one list before that', () => {
    expect(skinChoices([dawn, system])).toEqual({
      choices: { '': 'Default', dawn: 'dawn', system: 'system' },
    });
  });
});
