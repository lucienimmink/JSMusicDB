// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  sources: [] as { kind: string; user: string }[],
  settings: {
    historySource: 'lastfm',
    historyPeriod: 'week',
    historyOnlyOwned: false,
  } as Record<string, unknown>,
  overview: undefined as unknown,
  timeline: undefined as unknown,
  clock: undefined as unknown,
  fail: new Set<string>(),
}));

vi.mock('../../utils/settings', () => ({
  getSettings: async () => state.settings,
}));
vi.mock('../../utils/history/listenbrainz', () => ({
  clearSharedAnswers: () => {},
}));
vi.mock('../../utils/history', async () => {
  const model = await import('../../utils/history/model');
  const fetcher = (view: 'overview' | 'timeline' | 'clock') => async () => {
    if (state.fail.has(view)) throw new Error(`${view} failed`);
    return state[view];
  };
  return {
    ...model,
    getHistorySources: async () => state.sources,
    pickSource: (sources: { kind: string }[], preferred?: string) =>
      sources.find(source => source.kind === preferred) ?? sources[0],
    change: (now?: number, before?: number) =>
      now === undefined || !before
        ? undefined
        : Math.round(((now - before) / before) * 100),
    readCached: async () => undefined,
    writeCached: async () => {},
    isFresh: () => false,
    FETCHERS: {
      overview: fetcher('overview'),
      timeline: fetcher('timeline'),
      clock: fetcher('clock'),
    },
  };
});
vi.mock('../musicdb', () => ({
  default: Promise.resolve({
    getArtistByName: (name: string) =>
      name === 'Sirenia'
        ? {
            name,
            escapedName: 'SIRENIA',
            letter: { escapedLetter: 'S' },
            albums: [],
          }
        : undefined,
    getAlbumByArtistAndName: () => ({}),
    getTrackByArtistAndName: () => ({}),
  }),
}));
vi.mock('../album-art/album-art', () => ({}));
vi.mock('../loading-indicator/loading-indicator', () => ({}));

const { HistoryNav } = await import('./history');

const flush = async (page?: InstanceType<typeof HistoryNav>) => {
  for (let i = 0; i < 5; i++) {
    await new Promise(resolve => setTimeout(resolve, 0));
    await page?.updateComplete;
  }
};

const mount = async (period = 'week') => {
  const page = new HistoryNav();
  page.period = period;
  document.body.append(page);
  await flush(page);
  return page;
};

const text = (page: InstanceType<typeof HistoryNav>, selector: string) =>
  [...page.shadowRoot!.querySelectorAll(selector)].map(element =>
    element.textContent?.replace(/\s+/g, ' ').trim(),
  );

beforeEach(() => {
  state.sources = [{ kind: 'lastfm', user: 'me' }];
  state.settings = {
    historySource: 'lastfm',
    historyPeriod: 'week',
    historyOnlyOwned: false,
  };
  state.overview = {
    from: 0,
    to: 7 * 86400,
    scrobbles: 112,
    previousScrobbles: 100,
    artistCount: 2,
    trackCount: 3,
    artists: [
      { name: 'Sirenia', plays: 10 },
      { name: 'Unknown', plays: 5 },
    ],
    albums: [],
    tracks: [],
  };
  state.timeline = {
    unit: 'day',
    buckets: [
      { from: 0, to: 86400, count: 4 },
      { from: 86400, to: 172800, count: 0 },
    ],
  };
  state.clock = {
    counts: Array.from({ length: 7 }, () => Array(24).fill(0)),
  };
  state.fail.clear();
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('<history-nav>', () => {
  it('shows the change from the period before', async () => {
    const page = await mount();
    expect(text(page, '.change')).toEqual(['+12% on last week']);
  });

  it('shows play counts as tags, in the highlights and the rankings', async () => {
    const page = await mount();
    expect(text(page, '.highlights .tag')).toEqual(['10 plays']);
    expect(text(page, '#ranking-artists + ol .tag')).toEqual([
      '10 plays',
      '5 plays',
    ]);
  });

  it('marks the period of the address', async () => {
    const page = await mount('month');
    expect(text(page, '.toggle-group a[aria-current]')).toEqual(['Month']);
  });

  it('opens with the period from the settings', async () => {
    state.settings.historyPeriod = 'year';
    const page = await mount('');
    expect(text(page, '.toggle-group a[aria-current]')).toEqual(['Year']);
  });

  it('switches the source only when both accounts are linked', async () => {
    let page = await mount();
    expect(page.shadowRoot!.querySelector('[aria-label="Source"]')).toBeNull();
    document.body.innerHTML = '';
    state.sources.push({ kind: 'listenbrainz', user: 'lb' });
    page = await mount();
    expect(text(page, '[aria-label="Source"] [aria-pressed="true"]')).toEqual([
      'Last.fm',
    ]);
  });

  it('links what is in the collection, and can leave the rest out', async () => {
    let page = await mount();
    expect(text(page, '#ranking-artists + ol li')).toHaveLength(2);
    expect(
      page
        .shadowRoot!.querySelector('#ranking-artists + ol a')
        ?.getAttribute('href'),
    ).toBe('/letter/S/artist/SIRENIA');
    document.body.innerHTML = '';
    state.settings.historyOnlyOwned = true;
    page = await mount();
    expect(text(page, '#ranking-artists + ol li')).toHaveLength(1);
  });

  it('names each bar of the timeline with its count', async () => {
    const page = await mount();
    expect(text(page, '.bars .count')).toEqual(['4', '0']);
    expect(page.shadowRoot!.querySelectorAll('.bars button')).toHaveLength(0);
    expect(text(page, '.bars .sr-only')[0]).toMatch(/: 4 scrobbles$/);
  });

  it('shows one spinner until every view has loaded', async () => {
    let finish = () => {};
    state.timeline = new Promise(resolve => {
      finish = () =>
        resolve({ unit: 'day', buckets: [{ from: 0, to: 1, count: 1 }] });
    });
    const page = await mount();
    expect(page.shadowRoot!.querySelectorAll('loading-indicator')).toHaveLength(
      1,
    );
    expect(page.shadowRoot!.querySelector('.overview')).toBeNull();
    finish();
    await flush(page);
    expect(page.shadowRoot!.querySelectorAll('loading-indicator')).toHaveLength(
      0,
    );
    expect(page.shadowRoot!.querySelector('.overview')).not.toBeNull();
  });

  it('shows the clock as a table of weekdays and hours', async () => {
    (state.clock as { counts: number[][] }).counts[0][9] = 3;
    const page = await mount();
    const table = page.shadowRoot!.querySelector('table.clock')!;
    expect(table.querySelectorAll('tbody tr')).toHaveLength(7);
    expect(table.querySelectorAll('tbody td')).toHaveLength(7 * 24);
  });

  it('keeps a failure in its own view', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    state.fail.add('timeline');
    const page = await mount();
    expect(text(page, '.failed p')).toEqual([
      'The timeline could not be loaded.',
    ]);
    expect(text(page, '.change')).toEqual(['+12% on last week']);
  });

  it('says how the Last.fm clock works for a year', async () => {
    state.clock = { counts: [], unsupported: true };
    const page = await mount('year');
    expect(text(page, '#clock-title ~ .empty')).toEqual([
      'From Last.fm, the listening clock is for a week or a month.',
    ]);
  });
});
