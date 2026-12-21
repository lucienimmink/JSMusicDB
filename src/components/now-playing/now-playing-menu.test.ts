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
vi.mock('../../plugins/host.js', () => ({ toPluginTrack: (t: unknown) => t }));

const { navigationContext, playerContext, pluginContext } =
  await import('../../services/contexts');
await import('./now-playing-menu');

const mount = async ({
  open,
  player = false,
}: { open?: string; player?: boolean } = {}) => {
  const navigate = vi.fn();
  const run = vi.fn();
  const entry = {
    base: 'https://music.example/plugins/demo/',
    plugin: { manifest: { icon: 'demo.svg' } },
  };
  const plugins = {
    on: () => () => {},
    nowPlayingOverlays: () => [
      { entry, item: { key: 'lyrics/l', title: 'Lyrics' } },
    ],
    nowPlayingActions: () => [
      { entry, item: { title: 'Remember', icon: 'star.svg', action: { run } } },
    ],
    openOverlay: () => (open ? { item: { key: open } } : undefined),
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
  document.body.append(root);
  const menu = document.createElement('now-playing-menu');
  menu.player = player;
  root.append(menu);
  await menu.updateComplete;
  const items = () => [
    ...menu.shadowRoot!.querySelectorAll<HTMLElement>('[role^=menuitem]'),
  ];
  return {
    menu,
    navigate,
    plugins,
    run,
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
    expect(labels()).toEqual(['Love track', 'Shuffle', 'Lyrics', 'Remember']);
    menu.loved = true;
    await menu.updateComplete;
    expect(labels()).toContain('Unlove track');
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
      'Remember',
      'Stop and close player',
    ]);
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
    expect(off.plugins.setOverlay).toHaveBeenCalledWith('lyrics/l');

    const on = await mount({ open: 'lyrics/l' });
    expect(on.item('Lyrics').getAttribute('aria-checked')).toBe('true');
    expect(on.item('Love track').hasAttribute('aria-checked')).toBe(false);
    on.item('Lyrics').click();
    expect(on.plugins.setOverlay).toHaveBeenCalledWith(undefined);
    expect(on.navigate).not.toHaveBeenCalled();
  });

  it('opens Now playing with an overlay from the player bar', async () => {
    const { item, navigate, plugins } = await mount({
      open: 'lyrics/l',
      player: true,
    });
    expect(item('Lyrics').hasAttribute('aria-checked')).toBe(false);
    item('Lyrics').click();
    expect(plugins.setOverlay).toHaveBeenCalledWith('lyrics/l');
    expect(navigate).toHaveBeenCalledWith('/playing');
  });
});
