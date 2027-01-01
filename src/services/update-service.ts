import { TypedEventTarget } from './typed-event-target';

export interface UpdateEvents {
  'available-change': { available: boolean };
}

/**
 * Tells the UI that a new app version is installed but the reload into it is
 * on hold, and lets the user start that reload or ask for a check right away.
 */
export class UpdateService extends TypedEventTarget<UpdateEvents> {
  private apply: (() => void) | undefined;
  private checker: (() => Promise<boolean | undefined>) | undefined;

  get available() {
    return this.apply !== undefined;
  }

  setAvailable(apply: (() => void) | undefined) {
    const wasAvailable = this.available;
    this.apply = apply;
    if (wasAvailable !== this.available) {
      this.emit('available-change', { available: this.available });
    }
  }

  applyUpdate() {
    this.apply?.();
  }

  /** Reloads into the new version now, or as soon as it is installed. */
  applyWhenInstalled() {
    if (this.available) return this.applyUpdate();
    this.on('available-change', () => this.applyUpdate(), { once: true });
  }

  /** Set once the service worker is registered; until then a check does nothing. */
  setChecker(check: (() => Promise<boolean | undefined>) | undefined) {
    this.checker = check;
  }

  /**
   * Asks the server for a new version. A found update is announced as usual.
   * Resolves with whether it found one; undefined when it couldn't ask, such
   * as offline or without a service worker.
   */
  async checkForUpdate(): Promise<boolean | undefined> {
    if (this.available) return true;
    return this.checker?.();
  }
}

export const updateService = new UpdateService();
