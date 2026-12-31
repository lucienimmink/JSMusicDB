// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { render } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { playerContext } from '../../services/contexts';
import { PLAY_PLAYER, PlayerService } from '../../services/player-service';
import { uploadService } from '../../services/upload-service';
import type { Track } from '../musicdb';
import './track';
import { renderTrackInList } from './track-in-list-view';

const actions = vi.hoisted(() => ({
  lovedState: vi.fn(async (): Promise<boolean | undefined> => undefined),
  setLoved: vi.fn(async () => {}),
}));
vi.mock('./track-actions', () => actions);

const settings = vi.hoisted(() => ({ replaygain: false }));
vi.mock('../../utils/settings', async importOriginal => ({
  ...(await importOriginal<typeof import('../../utils/settings')>()),
  getSettingByName: async (name: string) =>
    name === 'replaygain' ? settings.replaygain : undefined,
}));
const replayGain = vi.hoisted(() => ({ calculateReplayGain: vi.fn() }));
vi.mock('../replaygain/calculate', () => replayGain);

class TestRoot extends HTMLElement {}
customElements.define('track-test-root', TestRoot);

const mountRows = async (count: number) => {
  const root = new TestRoot();
  const player = new PlayerService();
  new ContextProvider(root, { context: playerContext, initialValue: player });
  document.body.append(root);
  const shadow = root.attachShadow({ mode: 'open' });
  const rows = Array.from({ length: count }, (_, index) => {
    const row = document.createElement('track-in-list') as any;
    row.track = { id: `t${index}`, title: `Track ${index}`, duration: 1000 };
    shadow.append(row);
    return row;
  });
  await Promise.all(rows.map(row => row.updateComplete));

  const renders = new Map<any, number>();
  for (const row of rows) {
    const render = row.render.bind(row);
    row.render = () => {
      renders.set(row, (renders.get(row) ?? 0) + 1);
      return render();
    };
  }
  return { player, rows, renders };
};

const settle = (rows: any[]) =>
  Promise.all(rows.map(row => row.updateComplete));

describe('track-in-list playback updates', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('only re-renders the playing row on playback ticks', async () => {
    const { player, rows, renders } = await mountRows(50);

    for (let tick = 0; tick < 20; tick++) {
      player.publishTrackUpdate({
        track: { ...rows[3].track, isPlaying: true, position: tick * 250 },
        type: PLAY_PLAYER,
      });
      await settle(rows);
    }

    // once per tick: becoming active does not take a render of its own
    expect(renders.get(rows[3])).toBe(20);
    expect(rows.filter(row => renders.has(row) && row !== rows[3])).toEqual([]);
  });

  it('shows details that changed in the track itself, as once it is matched', async () => {
    const { player, rows } = await mountRows(2);
    rows[1].track.title = 'Its real title';
    player.trackDetailsChanged();
    await settle(rows);
    expect(rows[1].shadowRoot.textContent).toContain('Its real title');
  });

  it('re-renders the previous row once when another track starts', async () => {
    const { player, rows, renders } = await mountRows(5);
    player.publishTrackUpdate({ track: { ...rows[1].track, isPlaying: true } });
    await settle(rows);
    expect(rows[1].isActive).toBe(true);
    const rendersWhileActive = renders.get(rows[1]) ?? 0;

    for (let tick = 0; tick < 3; tick++) {
      player.publishTrackUpdate({
        track: { ...rows[2].track, isPlaying: true },
      });
      await settle(rows);
    }

    expect(rows[1].isActive).toBe(false);
    expect(rows[1].track.isPlaying).toBe(false);
    expect(renders.get(rows[1])).toBe(rendersWhileActive + 1);
    expect(rows[2].isActive).toBe(true);
  });
});

describe('track-in-list menu', () => {
  it('opens the properties from its menu, without playing the track', async () => {
    const { rows } = await mountRows(1);
    const [row] = rows;
    const host = vi.fn();
    const info = vi.fn();
    row.addEventListener('click', host);
    row.addEventListener('open-track-info', info);
    const root = row.shadowRoot!;

    const button = root.querySelector('.menu-button')!;
    expect(button.getAttribute('popovertarget')).toBe('track-menu');
    expect(button.getAttribute('aria-haspopup')).toBe('menu');
    button.click();

    const item = root.querySelector('#track-menu [role=menuitem]')!;
    expect(item.textContent!.trim()).toBe('Properties');
    item.click();

    expect(info).toHaveBeenCalledOnce();
    expect(info.mock.calls[0][0].track).toBe(row.track);
    expect(host).not.toHaveBeenCalled();
  });
});

describe('track-in-list row', () => {
  it('is a button over the whole row, which plays as a click on the row does', async () => {
    const { rows } = await mountRows(1);
    const [row] = rows;
    const host = vi.fn();
    row.addEventListener('click', host);
    const activate = row.shadowRoot!.querySelector('button.activate')!;
    expect(activate.textContent!.trim()).toBe('Track 0');
    activate.click();
    expect(host).toHaveBeenCalledOnce();
  });

  it('leaves activation to a listbox around it', async () => {
    const { rows } = await mountRows(1);
    const [row] = rows;
    row.inListbox = true;
    await row.updateComplete;
    const root = row.shadowRoot!;
    expect(root.querySelector('.activate')).toBeNull();
    expect(root.querySelector('.label')!.textContent).toBe('Track 0');
    expect(root.querySelector('.menu-button')!.getAttribute('tabindex')).toBe(
      '-1',
    );
  });

  it('says the playing state in words, and the play count in the subtitle', async () => {
    const { player, rows } = await mountRows(1);
    const [row] = rows;
    row.playcount = 3;
    player.publishTrackUpdate({
      track: { ...row.track, credit: 'Artist', isPlaying: true },
    });
    await row.updateComplete;
    const root = row.shadowRoot!;
    expect(root.querySelector('.num .sr-only')!.textContent).toBe('Playing');
    expect(root.querySelector('.subtitle')!.textContent).toBe(
      'Artist Played 3 times',
    );
  });
});

describe('track-in-list menu items', () => {
  const artist = {
    name: 'Metallica',
    escapedName: 'Metallica',
    letter: { escapedLetter: 'M' },
  };
  const withAlbum = (row: any, type = 'playlist') => {
    row.type = type;
    row.track = {
      ...row.track,
      album: {
        name: 'Death Magnetic',
        escapedName: 'Death%20Magnetic',
        artist,
      },
    };
    return row.updateComplete;
  };
  const items = (row: any) =>
    [...row.shadowRoot!.querySelectorAll('[role=menuitem]')].map(
      (item: Element) => [item.textContent!.trim(), item.getAttribute('href')],
    );
  const open = async (row: any) => {
    const menu = row.shadowRoot!.querySelector('#track-menu')!;
    const toggle = new Event('toggle') as any;
    toggle.newState = 'open';
    menu.dispatchEvent(toggle);
    await new Promise(resolve => setTimeout(resolve));
    await row.updateComplete;
  };

  it('offers the album, the artist and the properties', async () => {
    const { rows } = await mountRows(1);
    await withAlbum(rows[0]);
    expect(items(rows[0])).toEqual([
      [
        'Go to album',
        '/letter/M/artist/Metallica/album/Death%20Magnetic?id=t0',
      ],
      ['Go to artist', '/letter/M/artist/Metallica'],
      ['Properties', null],
    ]);
  });

  it('leaves out the album in a list of that album', async () => {
    const { rows } = await mountRows(1);
    await withAlbum(rows[0], 'album');
    expect(items(rows[0]).map(([label]) => label)).not.toContain('Go to album');
  });

  it('offers to love or unlove, once Last.fm says which', async () => {
    const { player, rows } = await mountRows(1);
    const [row] = rows;
    await withAlbum(row);
    actions.lovedState.mockResolvedValueOnce(true);
    await open(row);
    const unlove = [...row.shadowRoot!.querySelectorAll('[role=menuitem]')][0];
    expect(unlove.textContent.trim()).toBe('Unlove track');

    unlove.click();
    await new Promise(resolve => setTimeout(resolve));
    await row.updateComplete;
    expect(actions.setLoved).toHaveBeenCalledWith(row.track, false, player);
    expect(items(row)[0][0]).toBe('Love track');
  });

  it('has a line only between sections with items', async () => {
    const { rows } = await mountRows(1);
    const [row] = rows as any[];
    const kinds = () =>
      [
        ...row.shadowRoot!.querySelectorAll(
          '[role=menuitem], [role=separator]',
        ),
      ].map(item =>
        item.getAttribute('role') === 'separator'
          ? '-'
          : item.textContent.trim(),
      );
    expect(kinds()).toEqual(['Properties']);

    // without Last.fm: no heart, so the pages come first
    await withAlbum(row);
    row.pluginActions = [{ title: 'Start artist radio', run: async () => {} }];
    await row.updateComplete;
    expect(kinds()).toEqual([
      'Go to album',
      'Go to artist',
      '-',
      'Start artist radio',
      '-',
      'Properties',
    ]);
  });

  it('offers to calculate ReplayGain for a track without it, while ReplayGain is on', async () => {
    uploadService.setCapabilities({
      canUpload: true,
      maxFileSize: 1000,
      acceptedTypes: ['flac'],
      writableTagTypes: ['flac'],
      cueSheets: true,
      uploads: [],
    });
    const { rows } = await mountRows(1);
    const [row] = rows;
    await withAlbum(row);
    row.track = { ...row.track, source: { url: 'Metallica/01.flac' } };
    await row.updateComplete;
    await open(row);
    expect(items(row).map(([label]) => label)).not.toContain(
      'Calculate ReplayGain',
    );

    settings.replaygain = true;
    await open(row);
    const labels = items(row).map(([label]) => label);
    expect(labels.at(-2)).toBe('Calculate ReplayGain');
    [...row.shadowRoot!.querySelectorAll('[role=menuitem]')]
      .find(
        (item: Element) => item.textContent!.trim() === 'Calculate ReplayGain',
      )!
      .click();
    await new Promise(resolve => setTimeout(resolve));
    expect(replayGain.calculateReplayGain).toHaveBeenCalledWith(row, {
      track: row.track,
    });

    // a track with its own gain does not offer it
    row.track = { ...row.track, trackGain: -6 };
    await row.updateComplete;
    await open(row);
    expect(items(row).map(([label]) => label)).not.toContain(
      'Calculate ReplayGain',
    );
    settings.replaygain = false;
    uploadService.setCapabilities(null);
  });
});

describe('track-in-list parts, for a skin to lay out', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });
  const mountRow = async (props: object) => {
    const { rows } = await mountRows(1);
    Object.assign(rows[0], props);
    await settle(rows);
    return rows[0].shadowRoot as ShadowRoot;
  };
  const track = {
    id: 't0',
    title: 'Title',
    credit: 'Artist',
    album: { name: 'Album' },
    type: 'flac',
    duration: 1000,
  };

  it('has the artist, album and file type apart', async () => {
    const root = await mountRow({ track, type: 'playlist', showAlbum: true });
    expect(root.querySelector('.artist')!.textContent).toBe('Artist');
    expect(root.querySelector('.album')!.textContent).toBe('Album');
    expect(root.querySelector('.subtitle')!.textContent).toBe('Artist • Album');
    expect(root.querySelector('.type')!.textContent).not.toBe('');
    expect(root.querySelector('.type')!.textContent).toBe(
      root.querySelector('.time .file-type')!.textContent,
    );
  });

  it('keeps the place of a column without text', async () => {
    const root = await mountRow({
      track: { id: 't0', title: 'Title', duration: 1000 },
      type: 'playlist',
      showAlbum: true,
    });
    for (const part of ['.artist', '.album', '.type']) {
      expect(root.querySelector(part)!.textContent).toBe('');
    }
    expect(root.querySelector('.subtitle')!.classList).toContain('empty');
    expect(root.querySelector('.separator')).toBeNull();
  });

  it('has no album or file type in an album', async () => {
    const root = await mountRow({ track, type: 'album' });
    expect(root.querySelector('.album')).toBeNull();
    expect(root.querySelector('.type')).toBeNull();
    expect(root.querySelector('.file-type')).toBeNull();
  });

  it('has the playing state in the title too, for without a number', async () => {
    const root = await mountRow({
      track: { ...track, isPlaying: true },
      type: 'album',
    });
    expect(root.querySelector('.num .state')).not.toBeNull();
    expect(root.querySelector('.title .state.no-number')).not.toBeNull();
  });
});

describe('renderTrackInList', () => {
  it('marks every other row, for a skin to shade', () => {
    const root = document.createElement('div');
    const row = (index: number) =>
      renderTrackInList(
        { id: `t${index}` } as Track,
        'random',
        () => {},
        undefined,
        true,
        false,
        index,
      );
    render([0, 1, 2, 3].map(row), root);
    expect(
      [...root.children].map(child => child.hasAttribute('striped')),
    ).toEqual([false, true, false, true]);
  });
});

describe('a row with the mouse and the keyboard', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
  });
  const rowWithMenu = async () => {
    const { rows } = await mountRows(1);
    const [row] = rows;
    const menu = row.shadowRoot.querySelector('[popover]');
    menu.showPopover = vi.fn();
    const matches = menu.matches.bind(menu);
    menu.matches = (selector: string) =>
      selector !== ':popover-open' && matches(selector);
    const press = (init: MouseEventInit) => {
      const event = new MouseEvent('contextmenu', {
        bubbles: true,
        composed: true,
        cancelable: true,
        ...init,
      });
      row.shadowRoot.querySelector('.title').dispatchEvent(event);
      return event;
    };
    return { row, menu, press };
  };

  it('opens its menu at the pointer once the right button is let go', async () => {
    vi.useFakeTimers();
    const { row, menu, press } = await rowWithMenu();
    const event = press({ button: 2, buttons: 2, clientX: 40, clientY: 8 });
    expect(event.defaultPrevented).toBe(true);
    expect(menu.showPopover).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('pointerup'));
    vi.runAllTimers();
    expect(menu.showPopover).toHaveBeenCalledOnce();
    expect(menu.classList.contains('at-pointer')).toBe(true);
    const { style } = row.shadowRoot.querySelector('.track');
    expect(style.getPropertyValue('--at-x')).toBe('40px');
  });

  it('opens it at once where the button is up already, as on Windows', async () => {
    const { menu, press } = await rowWithMenu();
    press({ button: 2, buttons: 0 });
    expect(menu.showPopover).toHaveBeenCalledOnce();
  });

  it('opens it at its button with the Menu key', async () => {
    const { menu, press } = await rowWithMenu();
    press({ button: 0 });
    expect(menu.showPopover).toHaveBeenCalledOnce();
    expect(menu.classList.contains('at-pointer')).toBe(false);
  });

  it('leaves the menu of the browser with Shift', async () => {
    const { menu, press } = await rowWithMenu();
    const event = press({ button: 2, shiftKey: true });
    expect(event.defaultPrevented).toBe(false);
    expect(menu.showPopover).not.toHaveBeenCalled();
  });

  it('goes along the rows with the arrow keys, up to the ends', async () => {
    const { rows } = await mountRows(3);
    const button = (index: number) =>
      rows[index].shadowRoot.querySelector('.activate');
    const key = (index: number, name: string, init = {}) => {
      const event = new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true,
        ...init,
      });
      button(index).dispatchEvent(event);
      return event.defaultPrevented;
    };
    let at = 0;
    rows.forEach((_row, index) => {
      button(index).focus = () => (at = index);
    });
    const focused = () => at;
    expect(key(0, 'ArrowDown')).toBe(true);
    expect(focused()).toBe(1);
    expect(key(1, 'ArrowDown', { ctrlKey: true })).toBe(false);
    key(1, 'ArrowUp');
    expect(focused()).toBe(0);
    expect(key(0, 'ArrowUp')).toBe(false);
  });
});
