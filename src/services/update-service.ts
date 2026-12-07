import { TypedEventTarget } from './typed-event-target';

export interface UpdateEvents {
  'available-change': { available: boolean };
}

/**
 * Tells the UI that a new app version is installed but the reload into it is
 * on hold, and lets the user start that reload.
 */
export class UpdateService extends TypedEventTarget<UpdateEvents> {
  private apply: (() => void) | undefined;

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
}

export const updateService = new UpdateService();
