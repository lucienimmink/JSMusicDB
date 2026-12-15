import type { UploadCapabilities } from '../api/node-mp3stream';
import { TypedEventTarget } from './typed-event-target';

/** An upload that runs, for the header's progress ring. */
export interface UploadProgress {
  label: string;
  done: number;
  total: number;
}

export interface UploadEvents {
  change: { progress: UploadProgress | undefined };
  capabilities: { capabilities: UploadCapabilities | null };
}

/**
 * Whether an upload runs, and how far it is. The upload dialog may close
 * while it runs; the header keeps showing it.
 */
export class UploadService extends TypedEventTarget<UploadEvents> {
  private _progress: UploadProgress | undefined;
  private _capabilities: UploadCapabilities | null = null;

  /** What this account may upload; null when it may not, or not yet known. */
  get capabilities() {
    return this._capabilities;
  }

  get canUpload() {
    return !!this._capabilities?.canUpload;
  }

  setCapabilities(capabilities: UploadCapabilities | null) {
    this._capabilities = capabilities;
    this.emit('capabilities', { capabilities });
  }

  get progress() {
    return this._progress;
  }

  show(progress: UploadProgress) {
    this._progress = progress;
    this.emit('change', { progress });
  }

  hide() {
    if (!this._progress) return;
    this._progress = undefined;
    this.emit('change', { progress: undefined });
  }
}

export const uploadService = new UploadService();
