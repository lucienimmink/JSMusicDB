import { TypedEventTarget } from './typed-event-target';

export interface LibraryEvents {
  refresh: Record<string, never>;
  'scan-progress': Record<string, never>;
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
