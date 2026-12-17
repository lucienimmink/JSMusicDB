import { describe, expect, it, vi } from 'vitest';
import { PendingFocus } from './pending-focus';

const setup = () => {
  const host = { requestUpdate: vi.fn() } as any;
  return { host, focus: new PendingFocus(host) };
};
const nothingChanged = () => false;

describe('PendingFocus', () => {
  it('gives the column once, at the next render, when it waits for nothing', () => {
    const { host, focus } = setup();
    focus.request('albums');
    expect(host.requestUpdate).toHaveBeenCalled();
    const selection = { artist: 'ABBA', album: '' };
    expect(focus.take(selection, nothingChanged)).toBe('albums');
    expect(focus.take(selection, nothingChanged)).toBeUndefined();
  });

  it('waits for the selection asked for', () => {
    const { focus } = setup();
    focus.request('tracks', { property: 'album', value: 'ARRIVAL' });
    expect(
      focus.take({ artist: 'ABBA', album: '' }, nothingChanged),
    ).toBeUndefined();
    expect(
      focus.take(
        { artist: 'ABBA', album: 'ARRIVAL' },
        part => part === 'album',
      ),
    ).toBe('tracks');
  });

  it('is dropped when the router selects something else', () => {
    const { focus } = setup();
    focus.request('tracks', { property: 'album', value: 'ARRIVAL' });
    expect(
      focus.take({ artist: 'ABBA', album: 'VOULEZ-VOUS' }, () => true),
    ).toBeUndefined();
    expect(
      focus.take({ artist: 'ABBA', album: 'ARRIVAL' }, () => true),
    ).toBeUndefined();
  });

  it('is dropped when cancelled', () => {
    const { focus } = setup();
    focus.request('albums');
    focus.cancel();
    expect(
      focus.take({ artist: '', album: '' }, nothingChanged),
    ).toBeUndefined();
  });
});
