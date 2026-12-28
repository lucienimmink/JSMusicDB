// @vitest-environment happy-dom
import { render } from 'lit';
import { describe, expect, it, vi } from 'vitest';
import type { Track } from '../musicdb';
import {
  cannotPlay,
  followChoices,
  renderTargetChoice,
  targetChoices,
} from './play-on-menu';
import { castIcon } from '../icons/cast';
import { computerIcon } from '../icons/computer';
import { dacIcon } from '../icons/dac';
import { phoneIcon } from '../icons/phone';
import { speakerIcon } from '../icons/speaker';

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

describe('a DAC player', () => {
  const dac = (output: object) => ({
    id: 'jsmusicdb:dac',
    name: 'DAC',
    type: 'jsmusicdb',
    kind: 'computer',
    available: true,
    output,
  });
  const show = (output: object, more: object = {}) => {
    const setOutputMode = vi.fn();
    const service = { targets: [dac(output)], setOutputMode, ...more } as never;
    const [, choice] = targetChoices(service, file('a.flac'));
    const box = document.body.appendChild(document.createElement('div'));
    render(
      renderTargetChoice(choice, () => {}, service),
      box,
    );
    const toggle = box.querySelector('input');
    return { choice, toggle, setOutputMode, text: box.textContent };
  };

  it('says how it uses its device, with an icon of its own', () => {
    const alone = show({ mode: 'exclusive' });
    expect(alone.choice.icon).toBe(dacIcon);
    expect(alone.text).toContain('Exclusive');
    const shared = show({ mode: 'shared' });
    expect(shared.choice.icon).toBe(speakerIcon);
    expect(shared.text).toContain('Shared');
    expect(shared.toggle, 'it has no other way').toBeNull();
  });

  it('is switched, and says why that failed', () => {
    const { toggle, setOutputMode } = show({
      mode: 'exclusive',
      canSwitch: true,
    });
    expect(toggle!.checked).toBe(true);
    toggle!.click();
    expect(setOutputMode).toHaveBeenCalledWith('jsmusicdb:dac', 'shared');
    const failed = show(
      { mode: 'shared', canSwitch: true, problem: 'In use.' },
      { switchingId: 'jsmusicdb:dac' },
    );
    expect(failed.toggle!.checked).toBe(false);
    expect(failed.toggle!.disabled).toBe(true);
    expect(failed.text).toContain('Shared. In use.');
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
