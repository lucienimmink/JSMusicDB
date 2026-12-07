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
  private checker: (() => Promise<void>) | undefined;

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

  /** Set once the service worker is registered; until then a check does nothing. */
  setChecker(check: (() => Promise<void>) | undefined) {
    this.checker = check;
  }

  /** Asks the server for a new version. A found update is announced as usual. */
  async checkForUpdate() {
    await this.checker?.();
  }
}

export const updateService = new UpdateService();
