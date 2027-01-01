// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../drop/upload-action', () => ({
  uploadable: () => [],
  showUpload: vi.fn(),
}));
vi.mock('../../services/upload-service', () => ({
  uploadService: { canUpload: false, on: () => () => {} },
}));
vi.mock('../../utils/drop/upload-capabilities', () => ({
  refreshUploadCapabilities: async () => {},
}));
vi.mock('../musicdb', () => ({ default: Promise.resolve({}) }));
vi.mock('../../plugins/host.js', () => ({ toPluginTrack: (t: unknown) => t }));

const {
  followContext,
  navigationContext,
  playerContext,
  pluginContext,
  targetsContext,
} = await import('../../services/contexts');
const { FollowService } = await import('../../services/follow-service');
const { TargetsService } = await import('../../services/targets-service');
await import('./now-playing-menu');

const tv = {
  id: 'cast:tv',
  type: 'cast' as const,
  name: 'Living room',
  available: true,
  formats: ['audio/mpeg', 'audio/flac'],
  capabilities: {
    play: true,
    pause: true,
    stop: true,
    seek: true,
    volume: false,
    mute: false,
  },
};

const mount = async ({
  open,
  player = false,
  devices = false,
  file = 'a.flac',
}: {
  open?: string;
  player?: boolean;
  devices?: boolean;
  file?: string;
} = {}) => {
  const navigate = vi.fn();
  const run = vi.fn();
  const entry = {
    base: 'https://music.example/plugins/demo/',
    plugin: { manifest: { icon: 'demo.svg' } },
  };
  const plugins = {
    on: () => () => {},
    nowPlayingOverlays: () => [
      { entry, item: { key: 'lyrics/l', title: 'Lyrics', onTop: false } },
      {
        entry,
        item: {
          key: 'volume/v',
          title: 'Volume',
          onTop: true,
          render: vi.fn(),
        },
      },
    ],
    nowPlayingActions: () => [
      { entry, item: { title: 'Remember', icon: 'star.svg', action: { run } } },
    ],
    openOverlay: (onTop?: boolean) =>
      open && !onTop ? { item: { key: open } } : undefined,
    setOverlay: vi.fn(),
  };
  const track = { id: 't' };
  const root = document.createElement('div');
  new ContextProvider(root, {
    context: pluginContext,
    initialValue: plugins as never,
  });
  new ContextProvider(root, {
    context: playerContext,
    initialValue: { currentTrack: track } as never,
  });
  new ContextProvider(root, {
    context: navigationContext,
    initialValue: { navigate } as never,
  });
  const targets = new TargetsService();
  if (devices) targets.handle({ type: 'target-added', target: tv });
  const select = vi.spyOn(targets, 'select').mockResolvedValue();
  new ContextProvider(root, { context: targetsContext, initialValue: targets });
  if (devices)
    new ContextProvider(root, {
      context: followContext,
      initialValue: new FollowService({ targets }),
    });
  document.body.append(root);
  const menu = document.createElement('now-playing-menu');
  menu.player = player;
  menu.track = { id: 't', source: { url: file } } as never;
  root.append(menu);
  // Play on is loaded apart
  if (devices)
    await vi.waitFor(() =>
      expect(menu.shadowRoot!.querySelector('[role=group]')).not.toBeNull(),
    );
  await menu.updateComplete;
  const items = () => [
    ...menu.shadowRoot!.querySelectorAll<HTMLElement>('[role^=menuitem]'),
  ];
  return {
    menu,
    navigate,
    plugins,
    run,
    select,
    track,
    labels: () => items().map(item => item.textContent!.trim()),
    item: (label: string) =>
      items().find(item => item.textContent!.trim() === label)!,
  };
};

describe('<now-playing-menu>', () => {
  afterEach(() => document.body.replaceChildren());

  it('has every button but play, previous, next and the playlist', async () => {
    const { menu, labels } = await mount();
    expect(labels()).toEqual([
      'Love track',
      'Shuffle',
      'Lyrics',
      'Volume',
      'Remember',
    ]);
    menu.loved = true;
    await menu.updateComplete;
    expect(labels()).toContain('Unlove track');
  });

  it('has Play on in it once the server has a device', async () => {
    const none = await mount();
    expect(none.menu.shadowRoot!.querySelector('[role=group]')).toBeNull();
    document.body.replaceChildren();

    const { menu, labels, item, select } = await mount({ devices: true });
    const group = menu.shadowRoot!.querySelector('[role=group]')!;
    expect(group.textContent).toContain('Play on');
    expect(labels()).toEqual([
      'Love track',
      'Shuffle',
      'This device',
      'Living room',
      'Lyrics',
      'Volume',
      'Remember',
    ]);
    expect(item('This device').getAttribute('aria-checked')).toBe('true');
    item('Living room').click();
    expect(select).toHaveBeenCalledWith('cast:tv');
  });

  it("can't send a track to a device that can't play it", async () => {
    const { menu, select } = await mount({ devices: true, file: 'a.ape' });
    const tv = [
      ...menu.shadowRoot!.querySelectorAll<HTMLElement>('[role=menuitemradio]'),
    ].find(item => item.textContent!.includes('Living room'))!;
    expect(tv.textContent).toContain("Can't play APE");
    expect(tv.getAttribute('aria-disabled')).toBe('true');
    tv.click();
    expect(select).not.toHaveBeenCalled();
  });

  it('has an icon before each label, a plugin its own', async () => {
    const { labels, item } = await mount();
    const icon = (label: string) =>
      item(label).querySelector('.icon[aria-hidden=true]')!;
    for (const label of labels()) {
      expect(icon(label).querySelector('svg, .plugin-icon')).not.toBeNull();
    }
    expect(icon('Lyrics').innerHTML).toContain('/plugins/demo/demo.svg');
    expect(icon('Remember').innerHTML).toContain('/plugins/demo/star.svg');
  });

  it('has previous, next and closing the player on the player bar', async () => {
    const { menu, labels } = await mount({ player: true });
    expect(labels()).not.toContain('Stop and close player');
    menu.onClose = vi.fn();
    await menu.updateComplete;
    expect(labels()).toEqual([
      'Previous track',
      'Next track',
      'Love track',
      'Shuffle',
      'Lyrics',
      'Volume',
      'Remember',
      'Stop and close player',
    ]);
  });

  it('tells on the player bar what has a button on wide screens', async () => {
    const { menu, labels, item } = await mount({ player: true, devices: true });
    menu.onClose = vi.fn();
    await menu.updateComplete;
    expect(
      labels().filter(label => !item(label).closest('.has-button')),
    ).toEqual(['Lyrics', 'Volume', 'Remember']);
    expect(
      menu.shadowRoot!.querySelector('.menu-button.has-button'),
    ).toBeNull();
  });

  it('is away on a wide player bar without plugins', async () => {
    const { menu, plugins } = await mount({ player: true });
    plugins.nowPlayingOverlays = () => [];
    plugins.nowPlayingActions = () => [];
    menu.requestUpdate();
    await menu.updateComplete;
    expect(
      menu.shadowRoot!.querySelector('.menu-button.has-button'),
    ).not.toBeNull();
  });

  it('does what the buttons do', async () => {
    const { menu, item, run, track } = await mount({ player: true });
    menu.onNext = vi.fn();
    menu.onToggleShuffle = vi.fn();
    menu.onClose = vi.fn();
    await menu.updateComplete;
    item('Next track').click();
    item('Shuffle').click();
    item('Stop and close player').click();
    item('Remember').click();
    expect(menu.onNext).toHaveBeenCalledOnce();
    expect(menu.onClose).toHaveBeenCalledOnce();
    expect(menu.onToggleShuffle).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(run).toHaveBeenCalledWith(track));
  });

  it('marks what is on, and turns an overlay on and off', async () => {
    const off = await mount();
    expect(off.item('Lyrics').getAttribute('aria-checked')).toBe('false');
    off.item('Lyrics').click();
    expect(off.plugins.setOverlay).toHaveBeenCalledWith('lyrics/l', false);

    const on = await mount({ open: 'lyrics/l' });
    expect(on.item('Lyrics').getAttribute('aria-checked')).toBe('true');
    expect(on.item('Love track').hasAttribute('aria-checked')).toBe(false);
    on.item('Lyrics').click();
    expect(on.plugins.setOverlay).toHaveBeenCalledWith(undefined, false);
    expect(on.navigate).not.toHaveBeenCalled();
  });

  it('opens Now playing with an overlay from the player bar', async () => {
    const { item, navigate, plugins } = await mount({
      open: 'lyrics/l',
      player: true,
    });
    expect(item('Lyrics').hasAttribute('aria-checked')).toBe(false);
    item('Lyrics').click();
    expect(plugins.setOverlay).toHaveBeenCalledWith('lyrics/l', false);
    expect(navigate).toHaveBeenCalledWith('/playing');
  });

  it('opens a small overlay at its button on the player bar', async () => {
    const { item, menu, navigate, plugins } = await mount({ player: true });
    const popover = menu.shadowRoot!.querySelector('plugin-popover')!;
    popover.showPopover = vi.fn();
    item('Volume').click();
    expect(popover.showPopover).toHaveBeenCalled();
    expect(plugins.setOverlay).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });
});
