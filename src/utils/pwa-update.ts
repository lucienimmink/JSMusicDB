import type { PlayerService } from '../services/player-service';
import type { UpdateService } from '../services/update-service';

/** How often a running app asks the server for a new service worker. */
export const UPDATE_CHECK_INTERVAL = 60 * 60 * 1000;
/** How long the user must be inactive before a visible app may reload. */
export const IDLE_BEFORE_RELOAD = 5 * 60 * 1000;
const IDLE_POLL_INTERVAL = 60 * 1000;

export interface PwaUpdateOptions {
  player: PlayerService;
  updates?: UpdateService;
  reload?: () => void;
  now?: () => number;
}

/**
 * Decides when a new, already activated service worker may reload the page.
 * Music must never be interrupted, so the reload waits until nothing is
 * playing and the app is either in the background or left idle. Meanwhile the
 * update is announced, so the user can choose to reload right away.
 */
export class PwaReloadScheduler {
  private pending = false;
  private lastInteraction: number;
  private readonly controller = new AbortController();
  private idleTimer: ReturnType<typeof setInterval> | undefined;
  private readonly player: PlayerService;
  private readonly updates: UpdateService | undefined;
  private readonly reload: () => void;
  private readonly now: () => number;

  constructor({
    player,
    updates,
    reload = () => window.location.reload(),
    now = () => Date.now(),
  }: PwaUpdateOptions) {
    this.player = player;
    this.updates = updates;
    this.reload = reload;
    this.now = now;
    this.lastInteraction = now();
    const { signal } = this.controller;
    const markActive = () => (this.lastInteraction = this.now());
    for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart']) {
      window.addEventListener(type, markActive, { passive: true, signal });
    }
    document.addEventListener('visibilitychange', () => this.tryReload(), {
      signal,
    });
    player.on('track-update', () => this.tryReload(), { signal });
    player.on('active-change', () => this.tryReload(), { signal });
  }

  get isPending() {
    return this.pending;
  }

  /** Called once the new service worker controls the page. */
  requestReload() {
    this.pending = true;
    if (this.tryReload()) return;
    this.updates?.setAvailable(() => this.reloadNow());
    this.idleTimer ??= setInterval(() => this.tryReload(), IDLE_POLL_INTERVAL);
  }

  tryReload() {
    if (!this.pending || !this.isSafeToReload()) return false;
    this.reloadNow();
    return true;
  }

  /** Reloads regardless of playback; used when the user asks for it. */
  reloadNow() {
    this.dispose();
    this.reload();
  }

  private isSafeToReload() {
    if (this.player.currentTrack?.isPlaying) return false;
    if (document.visibilityState === 'hidden') return true;
    return this.now() - this.lastInteraction >= IDLE_BEFORE_RELOAD;
  }

  dispose() {
    this.pending = false;
    this.updates?.setAvailable(undefined);
    this.controller.abort();
    if (this.idleTimer) clearInterval(this.idleTimer);
    this.idleTimer = undefined;
  }
}

const checkForUpdate = async (
  swUrl: string,
  registration: ServiceWorkerRegistration,
) => {
  if (registration.installing || !navigator.onLine) return;
  // Skip the update when the server is unreachable, so an offline-ish app does
  // not throw on every check.
  try {
    const response = await fetch(swUrl, {
      cache: 'no-store',
      headers: { cache: 'no-store', 'cache-control': 'no-cache' },
    });
    if (response.status === 200) await registration.update();
  } catch {
    // Ignore network failures; the next check will try again.
  }
};

const FAKE_UPDATE_PARAM = 'fake-update';

/**
 * Development only: open the app with `?fake-update`, or call
 * `fakeUpdate()` in the console, to announce an update that is not there.
 * "Update now" reloads the page without the parameter, as a real update would.
 */
function fakeUpdateInDev(updates: UpdateService) {
  const announce = () =>
    updates.setAvailable(() => {
      const url = new URL(window.location.href);
      url.searchParams.delete(FAKE_UPDATE_PARAM);
      window.location.replace(url);
    });
  Object.assign(window, { fakeUpdate: announce });
  if (new URL(window.location.href).searchParams.has(FAKE_UPDATE_PARAM)) {
    announce();
  }
}

/**
 * Registers the service worker, checks for new versions while the app runs
 * (every hour, when it comes back to the foreground and when the settings page
 * opens), and reloads into a new version once that will not disturb the user.
 */
export async function initPwaUpdates(
  player: PlayerService,
  updates?: UpdateService,
) {
  if (import.meta.env.DEV && updates) fakeUpdateInDev(updates);
  if (!('serviceWorker' in navigator)) return;
  const { registerSW } = await import('virtual:pwa-register');
  const scheduler = new PwaReloadScheduler({ player, updates });
  registerSW({
    immediate: true,
    onNeedReload: () => scheduler.requestReload(),
    onRegisteredSW(swUrl, registration) {
      if (!registration) return;
      updates?.setChecker(() => checkForUpdate(swUrl, registration));
      setInterval(
        () => void checkForUpdate(swUrl, registration),
        UPDATE_CHECK_INTERVAL,
      );
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          void checkForUpdate(swUrl, registration);
        }
      });
    },
    onRegisterError: error =>
      console.error('Service worker registration failed', error),
  });
}
