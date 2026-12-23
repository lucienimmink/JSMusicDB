import { TypedEventTarget } from './typed-event-target';

/** What the server's scanner does: a scan, then a MusicBrainz lookup. */
export type ScanStatus = 'scanning' | 'looking-up';

export interface LibraryEvents {
  refresh: Record<string, never>;
  'scan-progress': { status: ScanStatus };
  /**
   * The scan wrote the collection and the lookup of MusicBrainz IDs starts:
   * the new collection can be loaded, although the scanner still runs.
   */
  'scan-written': Record<string, never>;
  'scan-finished': Record<string, never>;
  'sse-change': { connected: boolean };
  /** Someone asked to connect to the server again now. */
  'sse-retry': Record<string, never>;
}

export class LibraryService extends TypedEventTarget<LibraryEvents> {
  private _sseConnected = false;
  private _scanStatus: ScanStatus | undefined;

  get sseConnected() {
    return this._sseConnected;
  }
  /** What the scanner does now; undefined when it does nothing. */
  get scanStatus() {
    return this._scanStatus;
  }

  refreshed() {
    this.emit('refresh', {});
  }
  scanProgress(status: ScanStatus = 'scanning') {
    const written = this._scanStatus === 'scanning' && status === 'looking-up';
    this._scanStatus = status;
    this.emit('scan-progress', { status });
    if (written) this.emit('scan-written', {});
  }
  scanFinished() {
    this._scanStatus = undefined;
    this.emit('scan-finished', {});
  }
  setSseConnected(connected: boolean) {
    this._sseConnected = connected;
    this.emit('sse-change', { connected });
  }
  /** Connects to the server again now, without waiting for the next try. */
  retryConnection() {
    this.emit('sse-retry', {});
  }
}

export const libraryService = new LibraryService();
