// @vitest-environment happy-dom
import type { RegisterSWOptions } from 'vite-plugin-pwa/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '../components/musicdb';
import { PlayerService } from '../services/player-service';
import { UpdateService } from '../services/update-service';
import { APPLY_TIMEOUT, initPwaUpdates } from './pwa-update';

const sw = vi.hoisted(() => ({
  options: undefined as RegisterSWOptions | undefined,
  updateServiceWorker: vi.fn(async () => {}),
}));

vi.mock('virtual:pwa-register', () => ({
  registerSW: (options: RegisterSWOptions) => {
    sw.options = options;
    return sw.updateServiceWorker;
  },
}));

const setVisibility = (state: DocumentVisibilityState) => {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => state,
  });
  document.dispatchEvent(new Event('visibilitychange'));
};

describe('initPwaUpdates', () => {
  let player: PlayerService;
  let updates: UpdateService;
  let reloadPage: ReturnType<typeof vi.fn<() => void>>;

  const play = (isPlaying: boolean) =>
    player.publishTrackUpdate({ track: { isPlaying } as Track });

  beforeEach(async () => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {},
    });
    setVisibility('visible');
    sw.updateServiceWorker.mockClear();
    player = new PlayerService();
    updates = new UpdateService();
    reloadPage = vi.fn<() => void>();
    await initPwaUpdates(player, updates, { reloadPage });
  });
  afterEach(() => {
    updates.setAvailable(undefined);
    vi.useRealTimers();
  });

  it('keeps a new version waiting while music plays', () => {
    play(true);
    sw.options!.onNeedRefresh!();
    setVisibility('hidden');
    expect(updates.available).toBe(true);
    expect(sw.updateServiceWorker).not.toHaveBeenCalled();
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it('lets the new version in once it is safe, then reloads', () => {
    play(true);
    sw.options!.onNeedRefresh!();
    setVisibility('hidden');
    play(false);
    expect(sw.updateServiceWorker).toHaveBeenCalledOnce();
    expect(reloadPage).not.toHaveBeenCalled();

    sw.options!.onNeedReload!();
    expect(reloadPage).toHaveBeenCalledOnce();
  });

  it('updates at once when the user asks, even while playing', () => {
    play(true);
    sw.options!.onNeedRefresh!();
    updates.applyUpdate();
    expect(sw.updateServiceWorker).toHaveBeenCalledOnce();
    sw.options!.onNeedReload!();
    expect(reloadPage).toHaveBeenCalledOnce();
  });

  it('reloads anyway when the new worker never takes over', () => {
    sw.options!.onNeedRefresh!();
    updates.applyUpdate();
    vi.advanceTimersByTime(APPLY_TIMEOUT);
    expect(reloadPage).toHaveBeenCalledOnce();
  });

  it('waits for a safe moment when another tab let the new version in', () => {
    play(true);
    sw.options!.onNeedRefresh!();
    sw.options!.onNeedReload!();
    expect(reloadPage).not.toHaveBeenCalled();

    setVisibility('hidden');
    play(false);
    expect(reloadPage).toHaveBeenCalledOnce();
    // the worker already took over: no second SKIP_WAITING is needed
    expect(sw.updateServiceWorker).not.toHaveBeenCalled();
  });
});
