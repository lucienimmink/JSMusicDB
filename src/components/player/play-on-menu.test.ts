// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { Track } from '../musicdb';
import { cannotPlay, followChoices, targetChoices } from './play-on-menu';
import { castIcon } from '../icons/cast';
import { computerIcon } from '../icons/computer';
import { phoneIcon } from '../icons/phone';

const device = (formats?: string[], available = true) =>
  ({ id: 'cast:tv', name: 'TV', type: 'cast', available, formats }) as never;
const file = (url: string) =>
  ({ id: url, source: { url } }) as unknown as Track;

describe('targetChoices', () => {
  it('shows the JSMusicDB app by its kind, and other devices as something to cast to', () => {
    const app = (id: string, kind: string) => ({
      id: `jsmusicdb:${id}`,
      name: id,
      type: 'jsmusicdb',
      kind,
      available: true,
    });
    const service = {
      targets: [
        { id: 'cast:tv', name: 'TV', type: 'cast', available: true },
        app('Desktop', 'computer'),
        app('Phone', 'phone'),
      ],
      selected: undefined,
    } as never;
    const icons = targetChoices(service, file('a.flac'))
      .slice(1)
      .map(choice => choice.icon);
    expect(icons).toEqual([castIcon, computerIcon, phoneIcon]);
  });

  it("can't pick the device that plays on this one", () => {
    const phone = {
      id: 'jsmusicdb:p7',
      name: 'Phone',
      type: 'jsmusicdb',
      kind: 'phone',
      available: true,
    };
    const service = {
      targets: [phone],
      selected: undefined,
      controllerId: 'jsmusicdb:p7',
    } as never;
    expect(targetChoices(service, file('a.flac'))[1].reason).toBe(
      'Plays on this device',
    );
  });
});

describe('followChoices', () => {
  const desktop = { id: 'jsmusicdb:d', name: 'Desktop', type: 'jsmusicdb' };
  it('has the devices that play, with their track, and marks the followed one', () => {
    const playing = [{ target: desktop, title: 'Souvenirs', artist: 'X' }];
    expect(
      followChoices({ playing, followed: desktop } as never),
    ).toMatchObject([
      { label: 'Desktop', detail: 'Souvenirs • X', checked: true },
    ]);
    const places = targetChoices(
      { targets: [desktop], selected: undefined } as never,
      undefined,
      true,
    );
    expect(places.map(place => place.checked)).toEqual([false, false]);
  });
});

describe('cannotPlay', () => {
  it('says why a device cannot play a track', () => {
    expect(cannotPlay(device(undefined, false), file('a.flac'))).toBe(
      'Not available',
    );
    expect(
      cannotPlay(device(), { ...file('a.flac'), local: { key: 'a' } } as never),
    ).toBe('A dropped file plays on this device only');
    expect(
      cannotPlay(device(['audio/mpeg', 'audio/flac']), file('a.ape')),
    ).toBe("Can't play APE");
  });

  it('lets a device play what it names, by any of its names', () => {
    expect(
      cannotPlay(device(['audio/x-flac']), file('a.flac')),
    ).toBeUndefined();
    expect(
      cannotPlay(device(['audio/mpeg;q=1']), file('a.mp3')),
    ).toBeUndefined();
    // a device that lists nothing is tried
    expect(cannotPlay(device(), file('a.ape'))).toBeUndefined();
  });
});
