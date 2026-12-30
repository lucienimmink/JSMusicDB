// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

const stored = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  get: async (key: string) => stored.get(key),
  set: async (key: string, value: unknown) => void stored.set(key, value),
  del: async (key: string) => void stored.delete(key),
}));
vi.mock('../utils/node-mp3stream', () => ({
  getServer: async () => 'https://music.example',
}));
const listPlaybackTargets = vi.hoisted(() => vi.fn());
const setPlaybackOutput = vi.hoisted(() => vi.fn());
vi.mock('../api/node-mp3stream/playback', () => ({
  listPlaybackTargets,
  setPlaybackOutput,
}));

const { TargetsService } = await import('./targets-service');

const target = (id: string, name: string) => ({
  id,
  type: 'dlna' as const,
  name,
  available: true,
  capabilities: {
    play: true,
    pause: true,
    stop: true,
    seek: true,
    volume: false,
    mute: false,
  },
});

describe('TargetsService', () => {
  it('keeps the list by name, as the events change it', () => {
    const service = new TargetsService();
    const changes = vi.fn();
    service.on('targets-change', changes);
    service.handle({ type: 'target-added', target: target('b', 'Study') });
    service.handle({
      type: 'target-added',
      target: target('a', 'Living room'),
    });
    expect(service.targets.map(t => t.name)).toEqual(['Living room', 'Study']);
    service.handle({
      type: 'target-updated',
      target: { ...target('b', 'Study'), available: false },
    });
    expect(service.targets[1].available).toBe(false);
    service.handle({ type: 'target-removed', targetId: 'a' });
    expect(service.targets.map(t => t.id)).toEqual(['b']);
    expect(changes).toHaveBeenCalledTimes(4);
  });

  it('keeps the devices of a kind together, whatever their names', () => {
    const service = new TargetsService();
    service.setOwnWindow(undefined, true);
    const add = (
      type: 'cast' | 'dlna' | 'jsmusicdb',
      name: string,
      more = {},
    ) =>
      service.handle({
        type: 'target-added',
        target: { ...target(`${type}:${name}`, name), type, ...more },
      });
    add('dlna', 'Attic');
    add('cast', 'Bedroom');
    add('jsmusicdb', 'Desktop');
    add('jsmusicdb', 'Topping', { output: { mode: 'exclusive' } });
    add('dlna', 'Kitchen');
    add('jsmusicdb', 'Phone');
    add('cast', 'Yard');
    add('jsmusicdb', 'Cyan', { output: { mode: 'shared' } });
    const order = [
      ...['Cyan', 'Topping'],
      ...['Desktop', 'Phone'],
      ...['Bedroom', 'Yard'],
      ...['Attic', 'Kitchen'],
    ];
    expect(service.targets.map(({ name }) => name)).toEqual(order);
    // switching a DAC does not move it
    add('jsmusicdb', 'Topping', { output: { mode: 'shared' } });
    expect(service.targets.map(({ name }) => name)).toEqual(order);
  });

  it('leaves out this window, and in a tab every JSMusicDB window', () => {
    const window = (id: string, name: string) => ({
      ...target(`jsmusicdb:${id}`, name),
      type: 'jsmusicdb' as const,
    });
    const service = new TargetsService();
    for (const added of [
      target('tv', 'TV'),
      window('own', 'Desktop'),
      window('phone', 'Phone'),
    ])
      service.handle({ type: 'target-added', target: added });
    service.setOwnWindow('own', true);
    expect(service.targets.map(t => t.name)).toEqual(['Phone', 'TV']);
    service.handle({ type: 'target-updated', target: window('own', 'Study') });
    expect(service.targets.map(t => t.name)).toEqual(['Phone', 'TV']);

    const tab = new TargetsService();
    tab.setOwnWindow(undefined, false);
    for (const added of [target('tv', 'TV'), window('phone', 'Phone')])
      tab.handle({ type: 'target-added', target: added });
    expect(tab.targets.map(t => t.name)).toEqual(['TV']);
  });

  it('knows the device that plays on this one, and says when it changes', () => {
    const service = new TargetsService();
    const changes = vi.fn();
    service.on('targets-change', changes);
    service.setController('jsmusicdb:p7');
    service.setController('jsmusicdb:p7');
    expect(service.controllerId).toBe('jsmusicdb:p7');
    service.setController(undefined);
    expect(service.controllerId).toBeUndefined();
    expect(changes).toHaveBeenCalledTimes(2);
  });

  it('switches one device at a time, and is ready again when that fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const service = new TargetsService();
    let fail = () => {};
    setPlaybackOutput.mockImplementationOnce(
      () =>
        new Promise<void>((_, reject) => (fail = () => reject(new Error()))),
    );
    const switching = service.setOutputMode('jsmusicdb:dac', 'shared');
    await vi.waitFor(() => expect(setPlaybackOutput).toHaveBeenCalled());
    expect(service.switchingId).toBe('jsmusicdb:dac');
    await service.setOutputMode('jsmusicdb:other', 'shared');
    fail();
    await switching;
    expect(service.switchingId).toBeUndefined();
    expect(setPlaybackOutput.mock.calls).toEqual([
      ['https://music.example', 'jsmusicdb:dac', 'shared'],
    ]);
  });

  it('remembers the chosen device, and says when it goes away', async () => {
    stored.clear();
    const service = new TargetsService();
    service.handle({
      type: 'target-added',
      target: target('a', 'Living room'),
    });
    const selected = vi.fn();
    service.on('selected-change', selected);
    await service.select('a');
    expect(service.selected?.name).toBe('Living room');
    expect(stored.get('playback-target')).toBe('a');
    service.handle({ type: 'target-removed', targetId: 'a' });
    expect(selected).toHaveBeenLastCalledWith(
      { target: undefined },
      expect.anything(),
    );
    // still chosen: it plays there again once it is back
    expect(service.selectedId).toBe('a');
    await service.select(undefined);
    expect(stored.has('playback-target')).toBe(false);
  });

  it('has the device chosen before after a restart', async () => {
    stored.set('playback-target', 'a');
    listPlaybackTargets.mockResolvedValue([target('a', 'Living room')]);
    const service = new TargetsService();
    await service.restore();
    expect(service.selectedId).toBe('a');
    await service.refresh();
    expect(service.selected?.name).toBe('Living room');
  });

  it('keeps a device that comes while the list is read', async () => {
    let answer!: (targets: object[]) => void;
    listPlaybackTargets
      .mockReset()
      .mockReturnValue(new Promise(resolve => (answer = resolve)));
    const service = new TargetsService();
    const refreshed = service.refresh();
    await vi.waitFor(() => expect(listPlaybackTargets).toHaveBeenCalled());
    service.handle({ type: 'target-added', target: target('b', 'Study') });
    service.handle({
      type: 'now-playing',
      targetId: 'b',
      data: { transport: 'playing', trackId: 't1' },
    });
    // from before it came
    answer([target('a', 'Living room')]);
    await refreshed;
    expect(service.targets.map(t => t.name)).toEqual(['Living room', 'Study']);
    expect(service.targets[1].nowPlaying?.trackId).toBe('t1');
  });

  describe('after the server restarted', () => {
    const chosen = async () => {
      vi.useFakeTimers();
      const service = new TargetsService();
      service.handle({ type: 'target-added', target: target('dac', 'DAC') });
      await service.select('dac');
      const selected = vi.fn();
      const back = vi.fn();
      service.on('selected-change', selected);
      service.on('selected-back', back);
      return { service, selected, back };
    };
    afterEach(() => void vi.useRealTimers());

    it('keeps the music on the chosen device until it is back', async () => {
      const { service, selected, back } = await chosen();
      listPlaybackTargets.mockResolvedValueOnce([target('tv', 'TV')]);
      await service.refresh({ reconnected: true });
      expect(service.selected?.name).toBe('DAC');
      // the menu reads the list meanwhile
      listPlaybackTargets.mockResolvedValueOnce([target('tv', 'TV')]);
      await service.refresh();
      expect(service.selected?.name).toBe('DAC');
      expect(back).not.toHaveBeenCalled();
      service.handle({ type: 'target-added', target: target('dac', 'DAC') });
      expect(back).toHaveBeenCalledOnce();
      vi.advanceTimersByTime(60_000);
      expect(service.selected?.name).toBe('DAC');
      expect(selected.mock.calls.every(([{ target }]) => !!target)).toBe(true);
    });

    it('says so when the device was back before this app', async () => {
      const { service, back } = await chosen();
      listPlaybackTargets.mockResolvedValueOnce([target('dac', 'DAC')]);
      await service.refresh({ reconnected: true });
      expect(back).toHaveBeenCalledOnce();
    });

    it('lets go of a device that stays away', async () => {
      const { service, selected, back } = await chosen();
      listPlaybackTargets.mockResolvedValueOnce([]);
      await service.refresh({ reconnected: true });
      vi.advanceTimersByTime(15_000);
      expect(service.selected).toBeUndefined();
      expect(selected.mock.lastCall?.[0]).toEqual({ target: undefined });
      expect(back).not.toHaveBeenCalled();
    });
  });

  it('hands on what a device does', () => {
    const service = new TargetsService();
    const playback = vi.fn();
    service.on('playback', playback);
    service.handle({
      type: 'state',
      targetId: 'a',
      data: { transport: 'playing' },
    });
    expect(playback.mock.calls[0][0]).toMatchObject({
      type: 'state',
      targetId: 'a',
    });
  });

  it('has no devices with Play on turned off, and brings the music back', async () => {
    listPlaybackTargets.mockResolvedValue([target('a', 'Living room')]);
    const service = new TargetsService();
    await service.refresh();
    await service.select('a');
    const selected = vi.fn();
    service.on('selected-change', selected);
    await service.setEnabled(false);
    expect(selected.mock.calls[0][0]).toEqual({ target: undefined });
    expect(stored.has('playback-target')).toBe(false);
    expect(service.targets).toEqual([]);
    listPlaybackTargets.mockClear();
    await service.refresh();
    service.handle({ type: 'target-added', target: target('b', 'Study') });
    expect(listPlaybackTargets).not.toHaveBeenCalled();
    expect(service.targets).toEqual([]);

    await service.setEnabled(true);
    expect(service.targets.map(t => t.name)).toEqual(['Living room']);
  });

  it('starts without devices when Play on was turned off before', async () => {
    stored.set('settings', { playOn: false });
    stored.set('playback-target', 'a');
    vi.resetModules();
    const fresh = await import('./targets-service');
    const service = new fresh.TargetsService();
    listPlaybackTargets.mockClear();
    await service.restore();
    await service.refresh();
    expect(service.selectedId).toBeUndefined();
    expect(listPlaybackTargets).not.toHaveBeenCalled();
    stored.clear();
  });
});
