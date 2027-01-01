// @vitest-environment happy-dom
import { Window as PageWindow } from 'happy-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playerService } from '../services/player-service';
import { showBackdrop } from './show-backdrop';

vi.mock('../services/player-service', () => {
  const events = new EventTarget();
  return {
    playerService: {
      active: true,
      art: undefined,
      on: (type: string, sync: () => void, options: { signal: AbortSignal }) =>
        events.addEventListener(type, sync, options),
      send: (type: string) => events.dispatchEvent(new Event(type)),
    },
  };
});
const player = playerService as unknown as {
  active: boolean;
  art: string | undefined;
  send(type: string): void;
};

let shown: AbortController;
let parent: HTMLElement;
let made: HTMLImageElement[];

const backdrop = () =>
  parent.firstElementChild!.shadowRoot!.querySelector('.backdrop')!;
const arts = () =>
  [...backdrop().querySelectorAll('img')].map(image =>
    image.getAttribute('src'),
  );
const change = (art: string | undefined) => {
  player.art = art;
  player.send('art-change');
};
const fire = (image: HTMLImageElement, type: string) =>
  image.dispatchEvent(
    new (
      parent.ownerDocument.defaultView as unknown as typeof globalThis
    ).Event(type),
  );

beforeEach(() => {
  shown = new AbortController();
  player.active = true;
  player.art = '/a.jpg';
  made = [];
  const { document: page } = new PageWindow() as unknown as Window;
  const create = page.createElement.bind(page);
  vi.spyOn(page, 'createElement').mockImplementation(((name: string) => {
    const element = create(name);
    if (name === 'img') made.push(element as HTMLImageElement);
    return element;
  }) as typeof page.createElement);
  parent = create('div');
  showBackdrop(parent, shown.signal);
});
afterEach(() => shown.abort());

describe('showBackdrop', () => {
  it('shows the art once it has loaded', () => {
    expect(arts()).toEqual([]);
    fire(made[0]!, 'load');
    expect(arts()).toEqual(['/a.jpg']);
  });

  it('keeps the last art until the next one covers it', () => {
    fire(made[0]!, 'load');
    change('/b.jpg');
    expect(arts()).toEqual(['/a.jpg']);
    fire(made[1]!, 'load');
    expect(arts()).toEqual(['/a.jpg', '/b.jpg']);
    fire(made[1]!, 'animationend');
    expect(arts()).toEqual(['/b.jpg']);
  });

  it('leaves out art that loads too late', () => {
    change('/b.jpg');
    fire(made[1]!, 'load');
    fire(made[0]!, 'load');
    expect(arts()).toEqual(['/b.jpg']);
  });

  it('is empty without art', () => {
    fire(made[0]!, 'load');
    change(undefined);
    expect(arts()).toEqual([]);
  });

  it('goes away with its signal', () => {
    shown.abort();
    expect(parent.children).toHaveLength(0);
  });
});
