// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  history: undefined as unknown,
  error: undefined as Error | undefined,
}));

vi.mock('../../utils/history', async () => {
  const model = await import('../../utils/history/model');
  return {
    ...model,
    getHistorySource: async () => ({ kind: 'lastfm', user: 'me' }),
    loadHistory: async () => {
      if (state.error) throw state.error;
      return state.history;
    },
    change: (now?: number, before?: number) =>
      now === undefined || !before
        ? undefined
        : Math.round(((now - before) / before) * 100),
  };
});
vi.mock('../album-art/album-art', () => ({}));
vi.mock('../musicdb', () => ({
  default: Promise.resolve({
    getArtistByName: (name: string) =>
      name === 'Sirenia'
        ? {
            name: 'Sirenia',
            albumArtist: '',
            escapedName: 'SIRENIA',
            mbid: 'sirenia-mbid',
            letter: { escapedLetter: 'S' },
          }
        : undefined,
    getAlbumByArtistAndName: () => ({}),
  }),
}));

const { HistoryPanel } = await import('./history-panel');

const mount = async () => {
  const panel = new HistoryPanel();
  document.body.append(panel);
  for (let i = 0; i < 3; i++) {
    await new Promise(resolve => setTimeout(resolve, 0));
    await panel.updateComplete;
  }
  return panel;
};

const text = (panel: InstanceType<typeof HistoryPanel>, selector: string) =>
  [...panel.shadowRoot!.querySelectorAll(selector)].map(element =>
    element.textContent?.replace(/\s+/g, ' ').trim(),
  );

const week = {
  scrobbles: 120,
  previousScrobbles: 100,
  artists: [{ name: 'Sirenia', plays: 40 }],
  albums: [{ name: 'Riddles', artist: 'Sirenia', plays: 12 }],
  tracks: [],
};

afterEach(() => {
  state.error = undefined;
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('<history-panel>', () => {
  it('shows the top artist and album of the week under a heading', async () => {
    state.history = week;
    const panel = await mount();
    expect(text(panel, 'h2')).toEqual(['This week']);
    expect(text(panel, '.name')).toEqual(['Sirenia', 'Riddles']);
    // the artist is in the collection: its art as the artist page has it
    expect(
      panel.shadowRoot!.querySelector('album-art')?.getAttribute('mbid'),
    ).toBe('sirenia-mbid');
    expect(text(panel, '.cards > li:first-child .text')).toEqual([
      'Top artist Sirenia 40 scrobbles',
    ]);
    expect(text(panel, '.total')).toEqual(['120 scrobbles+20% on last week']);
    expect(panel.shadowRoot!.querySelectorAll('.cards > li')).toHaveLength(3);
  });

  it('leaves the album card out without a top album', async () => {
    state.history = { ...week, albums: [] };
    const panel = await mount();
    expect(text(panel, '.name')).toEqual(['Sirenia']);
    expect(panel.shadowRoot!.querySelectorAll('.cards > li')).toHaveLength(2);
  });

  it('holds its place with cards while it loads', async () => {
    state.history = week;
    const panel = new HistoryPanel();
    document.body.append(panel);
    await panel.updateComplete;
    expect(text(panel, 'h2')).toEqual(['This week']);
    const cards = panel.shadowRoot!.querySelector('.cards.loading');
    expect(cards?.querySelectorAll('li')).toHaveLength(3);
    expect(cards?.getAttribute('aria-hidden')).toBe('true');
    expect(cards?.querySelector('[href]')).toBeNull();

    await vi.waitFor(() =>
      expect(text(panel, '.name')).toEqual(['Sirenia', 'Riddles']),
    );
    expect(panel.shadowRoot!.querySelector('.loading')).toBeNull();
  });

  it('gives its place up when loading fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    state.error = new Error('HTTP 502');
    const panel = await mount();
    expect(panel.shadowRoot!.querySelector('h2')).toBeNull();
    expect(panel.shadowRoot!.querySelector('.cards')).toBeNull();
  });

  it('shows nothing, not even its heading, without a week to show', async () => {
    state.history = { ...week, artists: [] };
    const panel = await mount();
    expect(panel.shadowRoot!.querySelector('h2')).toBeNull();
  });
});
