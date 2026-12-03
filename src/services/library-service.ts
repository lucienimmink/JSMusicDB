import { TypedEventTarget } from './typed-event-target';

export interface LibraryEvents {
  /** The music collection data was reloaded; views should re-read it. */
  refresh: Record<string, never>;
  /** The server reported progress of a running library scan. */
  'scan-progress': Record<string, never>;
  /** A library scan finished; the collection should be refreshed. */
  'scan-finished': Record<string, never>;
  'sse-change': { connected: boolean };
}

export class LibraryService extends TypedEventTarget<LibraryEvents> {
  private _sseConnected = false;

  get sseConnected() {
    return this._sseConnected;
  }

  refreshed() {
    this.emit('refresh', {});
  }
  scanProgress() {
    this.emit('scan-progress', {});
  }
  scanFinished() {
    this.emit('scan-finished', {});
  }
  setSseConnected(connected: boolean) {
    this._sseConnected = connected;
    this.emit('sse-change', { connected });
  }
}

export const libraryService = new LibraryService();
