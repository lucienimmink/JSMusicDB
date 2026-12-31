// @vitest-environment happy-dom
import { render, type TemplateResult } from 'lit';
import { expect, it, vi } from 'vitest';
import type { Track } from '../musicdb';

vi.mock('../../plugins/convert.js', () => ({
  toPluginTrack: ({ id }: Track) => ({ id }),
}));
vi.mock('../../services/telemetry', () => ({ telemetry: { plugin: vi.fn() } }));
const { offered } = await import('./plugin-track-actions');

type Actions = Parameters<typeof offered>[0];
const entry = {
  plugin: { manifest: { icon: 'icon.svg' } },
  base: 'https://server/plugins/radio/1.1.0/',
};
const actions = (...items: object[]) =>
  items.map(item => ({ entry, item })) as unknown as Actions;
const track = { id: 'a' } as Track;

it('offers what plugins have for the track, in their order', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const run = vi.fn();
  const show = vi.fn();
  await offered(
    actions(
      {
        title: 'Radio',
        icon: 'artist.svg',
        action: { available: async () => true, run },
      },
      { title: 'Not this', action: { available: () => false, run } },
      {
        title: 'Broken',
        action: {
          available: () => {
            throw new Error('no');
          },
          run,
        },
      },
      { title: 'Always', action: { run: () => Promise.reject(new Error()) } },
    ),
    track,
    new AbortController().signal,
    show,
  );
  const [found] = show.mock.calls[0];
  expect(found.map(({ title }: { title: string }) => title)).toEqual([
    'Radio',
    'Always',
  ]);
  // its own icon, or else the plugin's
  const icons = found.map(({ icon }: { icon: TemplateResult }) => {
    const container = document.createElement('div');
    render(icon, container);
    return container.querySelector('.plugin-icon')?.getAttribute('style');
  });
  expect(icons[0]).toContain('/radio/1.1.0/artist.svg');
  expect(icons[1]).toContain('/radio/1.1.0/icon.svg');
  const source = new EventTarget();
  const dispatched = vi.fn();
  source.addEventListener('show-toast', dispatched);
  await found[0].run(source);
  expect(run).toHaveBeenCalledWith({ id: 'a' });
  expect(dispatched).not.toHaveBeenCalled();
  await found[1].run(source);
  expect(dispatched).toHaveBeenCalledTimes(1);
});

it('shows nothing once the menu asks for another track', async () => {
  const stop = new AbortController();
  const show = vi.fn();
  const asking = offered(
    actions({ title: 'Radio', action: { run() {} } }),
    track,
    stop.signal,
    show,
  );
  stop.abort();
  await asking;
  expect(show).not.toHaveBeenCalled();
});
