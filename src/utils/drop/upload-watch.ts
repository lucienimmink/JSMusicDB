import type { ReactiveController, ReactiveControllerHost } from 'lit';
import {
  uploadService,
  type UploadEvents,
} from '../../services/upload-service';
import { refreshUploadCapabilities } from './upload-capabilities';

interface UploadWatchOptions {
  /** What to follow: what the account may upload, a running upload, or both. */
  events?: (keyof UploadEvents)[];
  /** What happens on each; by default the host renders again. */
  onChange?: () => void;
  /** Ask the server what this account may upload when that is not known yet. */
  ask?: boolean;
}

/**
 * Follows the upload service while its element is on the page: for
 * actions that show only when this account may upload, or wait while an
 * upload runs.
 */
export class UploadWatch implements ReactiveController {
  private readonly events: (keyof UploadEvents)[];
  private readonly onChange: () => void;
  private readonly ask: boolean;
  private stops: (() => void)[] = [];

  constructor(
    host: ReactiveControllerHost,
    {
      events = ['capabilities', 'change'],
      onChange = () => host.requestUpdate(),
      ask = true,
    }: UploadWatchOptions = {},
  ) {
    this.events = events;
    this.onChange = onChange;
    this.ask = ask;
    host.addController(this);
  }

  hostConnected() {
    this.stops = this.events.map(event =>
      uploadService.on(event, () => this.onChange()),
    );
    if (this.ask && !uploadService.capabilities) {
      void refreshUploadCapabilities();
    }
  }

  hostDisconnected() {
    for (const stop of this.stops) stop();
    this.stops = [];
  }
}
