// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '../components/musicdb';
import { PlayerService } from '../services/player-service';
import { UpdateService } from '../services/update-service';
import { IDLE_BEFORE_RELOAD, PwaReloadScheduler } from './pwa-update';

const setVisibility = (state: DocumentVisibilityState) => {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => state,
  });
  document.dispatchEvent(new Event('visibilitychange'));
};

const publish = (player: PlayerService, isPlaying: boolean) =>
  player.publishTrackUpdate({ track: { isPlaying } as Track });

describe('PwaReloadScheduler', () => {
  let player: PlayerService;
  let reload: ReturnType<typeof vi.fn<() => void>>;
  let time: number;
  let scheduler: PwaReloadScheduler;
  let updates: UpdateService;

  beforeEach(() => {
    vi.useFakeTimers();
    setVisibility('visible');
    player = new PlayerService();
    reload = vi.fn<() => void>();
    time = 0;
    updates = new UpdateService();
    scheduler = new PwaReloadScheduler({
      player,
      updates,
      reload,
      now: () => time,
    });
  });
  afterEach(() => {
    scheduler.dispose();
    vi.useRealTimers();
  });

  it('does nothing until an update is waiting', () => {
    setVisibility('hidden');
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads at once when hidden and not playing', () => {
    setVisibility('hidden');
    scheduler.requestReload();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('waits until playback stops', () => {
    setVisibility('hidden');
    publish(player, true);
    scheduler.requestReload();
    expect(reload).not.toHaveBeenCalled();
    publish(player, false);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('waits for a visible app to be hidden', () => {
    scheduler.requestReload();
    expect(reload).not.toHaveBeenCalled();
    setVisibility('hidden');
    expect(reload).toHaveBeenCalledOnce();
  });

  it('reloads a visible app after it has been idle', () => {
    scheduler.requestReload();
    time = IDLE_BEFORE_RELOAD - 1;
    vi.advanceTimersByTime(60_000);
    expect(reload).not.toHaveBeenCalled();
    time = IDLE_BEFORE_RELOAD;
    vi.advanceTimersByTime(60_000);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('treats user input as activity', () => {
    scheduler.requestReload();
    time = IDLE_BEFORE_RELOAD - 1000;
    window.dispatchEvent(new Event('pointerdown'));
    time = IDLE_BEFORE_RELOAD;
    vi.advanceTimersByTime(60_000);
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads only once', () => {
    setVisibility('hidden');
    scheduler.requestReload();
    publish(player, false);
    setVisibility('hidden');
    expect(reload).toHaveBeenCalledOnce();
  });

  it('announces an update that is on hold while playing', () => {
    publish(player, true);
    scheduler.requestReload();
    expect(updates.available).toBe(true);
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not announce an update it applies at once', () => {
    setVisibility('hidden');
    scheduler.requestReload();
    expect(updates.available).toBe(false);
  });

  it('reloads when the user asks, even while playing', () => {
    publish(player, true);
    scheduler.requestReload();
    updates.applyUpdate();
    expect(reload).toHaveBeenCalledOnce();
    expect(updates.available).toBe(false);
  });

  it('clears the announcement after an automatic reload', () => {
    publish(player, true);
    scheduler.requestReload();
    setVisibility('hidden');
    publish(player, false);
    expect(reload).toHaveBeenCalledOnce();
    expect(updates.available).toBe(false);
  });
});
