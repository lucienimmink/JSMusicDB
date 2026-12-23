import type { PlayerService } from '../services/player-service';
import type { UpdateService } from '../services/update-service';
import { telemetry } from '../services/telemetry';

/** How often a running app asks the server for a new service worker. */
export const UPDATE_CHECK_INTERVAL = 60 * 60 * 1000;
/** How long the user must be inactive before a visible app may reload. */
export const IDLE_BEFORE_RELOAD = 5 * 60 * 1000;
const IDLE_POLL_INTERVAL = 60 * 1000;
/** How long a page waits for the new worker to take over before reloading anyway. */
export const APPLY_TIMEOUT = 5 * 1000;

export interface PwaUpdateOptions {
  player: PlayerService;
  updates?: UpdateService;
  reload?: () => void;
  now?: () => number;
}

/**
 * Decides when a waiting service worker may take over and reload the page.
 * Music must never be interrupted, so that waits until nothing is playing and
 * the app is either in the background or left idle. Meanwhile the update is
 * announced, so the user can choose to update right away.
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

  /** Called once a new service worker is waiting (or already took over). */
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

/** Whether a new version was found, now installing or waiting; undefined when it couldn't ask. */
const checkForUpdate = async (
  swUrl: string,
  registration: ServiceWorkerRegistration,
): Promise<boolean | undefined> => {
  if (registration.installing) return true;
  if (!navigator.onLine) return undefined;
  // Skip the update when the server is unreachable, so an offline-ish app does
  // not throw on every check.
  try {
    const response = await fetch(swUrl, {
      cache: 'no-store',
      headers: { cache: 'no-store', 'cache-control': 'no-cache' },
    });
    if (response.status !== 200) return undefined;
    await registration.update();
    return !!(registration.installing || registration.waiting);
  } catch {
    // Ignore network failures; the next check will try again.
    return undefined;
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

export interface PwaUpdateHooks {
  /** For tests: replaces window.location.reload. */
  reloadPage?: () => void;
}

/**
 * Registers the service worker, checks for new versions while the app runs
 * (every hour, when it comes back to the foreground and when the settings page
 * opens), and reloads into a new version once that will not disturb the user.
 */
export async function initPwaUpdates(
  player: PlayerService,
  updates?: UpdateService,
  { reloadPage = () => window.location.reload() }: PwaUpdateHooks = {},
) {
  if (import.meta.env.DEV && updates) fakeUpdateInDev(updates);
  if (!('serviceWorker' in navigator)) return;
  const { registerSW } = await import('virtual:pwa-register');
  // true once this page asked the waiting worker to take over
  let applying = false;
  // true once a new worker controls this page, e.g. activated from another tab
  let takenOver = false;
  const scheduler = new PwaReloadScheduler({
    player,
    updates,
    reload: () => {
      if (takenOver) {
        reloadPage();
        return;
      }
      applying = true;
      // Sends SKIP_WAITING; onNeedReload follows once the new worker controls.
      void updateServiceWorker();
      // Should the worker never take over, reload anyway so the action is not lost.
      setTimeout(reloadPage, APPLY_TIMEOUT);
    },
  });
  const updateServiceWorker = registerSW({
    immediate: true,
    // A new version is installed and waiting for this page to let it in.
    onNeedRefresh: () => scheduler.requestReload(),
    // The new version controls this page now.
    onNeedReload: () => {
      takenOver = true;
      if (applying) reloadPage();
      // Another tab let it in: reload here too, but only at a safe moment.
      else scheduler.requestReload();
    },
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
    onRegisterError: error => {
      console.error('Service worker registration failed', error);
      telemetry.problem({
        kind: 'worker',
        message: `Service worker registration failed: ${error}`,
        error,
      });
    },
  });
}
