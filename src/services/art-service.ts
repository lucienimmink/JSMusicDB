import { ToastEvent } from '../components/toast/toast-event';
import { LOCALE } from '../utils/date';
import { TypedEventTarget } from './typed-event-target';

/** How far the preparation of all art is. */
export interface ArtProgress {
  done: number;
  /** 0 until the collection is there. */
  total: number;
  /** What is prepared now. */
  current: string;
}

/** What came of it: `busy` and `offline` when it had to end early. */
export interface ArtOutcome {
  /** Art that is ready. */
  found: number;
  /** Art that Cloudinary couldn't get, also not later. */
  failed: number;
  total: number;
  ended?: 'busy' | 'offline';
}

/**
 * Every JSMusicDB shares one Cloudinary account, and that is over its limit.
 * It counts the last 30 days: from this day on there is room again. Until
 * then no one can prepare all art; art that is shown is still made.
 */
const PAUSED_UNTIL = new Date(2027, 0, 29);

const NUMBER = new Intl.NumberFormat(LOCALE);

const message = ({ found, failed, total, ended }: ArtOutcome) => {
  if (ended === 'busy')
    return 'Cloudinary has no room for more album art now: try again later';
  if (ended === 'offline')
    return 'Preparing album art stopped: this device is offline';
  if (failed)
    return `Album art is prepared, but ${NUMBER.format(failed)} did not load: prepare it again later`;
  return `Album art is prepared: ${NUMBER.format(found)} of ${NUMBER.format(total)} have art`;
};

/**
 * Prepares the art of the whole collection (see prepare-art.ts), when the user
 * asks for it in Preferences. It goes on when that dialog closes; the header
 * shows how far it is.
 */
export class ArtService extends TypedEventTarget<{
  change: { progress: ArtProgress | undefined };
}> {
  private _progress: ArtProgress | undefined;
  private running?: AbortController;

  /** Undefined when nothing runs. */
  get progress() {
    return this._progress;
  }

  /** The day it can be asked for again; undefined when that is now. */
  get pausedUntil(): Date | undefined {
    return Date.now() < PAUSED_UNTIL.getTime() ? PAUSED_UNTIL : undefined;
  }

  async prepare() {
    if (this.running || this.pausedUntil) return;
    const running = (this.running = new AbortController());
    this.show({ done: 0, total: 0, current: '' });
    let text: string;
    try {
      const { prepareArt } =
        await import('../components/album-art/prepare-art');
      const outcome = await prepareArt(running.signal, progress => {
        if (!running.signal.aborted) this.show(progress);
      });
      text = message(outcome);
    } catch (error) {
      if (running.signal.aborted) return;
      console.error('Unable to prepare album art:', error);
      text = 'Unable to prepare album art';
    }
    if (running.signal.aborted) return;
    this.running = undefined;
    this.show(undefined);
    window.dispatchEvent(new ToastEvent(text));
  }

  stop() {
    this.running?.abort();
    this.running = undefined;
    this.show(undefined);
  }

  private show(progress: ArtProgress | undefined) {
    this._progress = progress;
    this.emit('change', { progress });
  }
}

export const artService = new ArtService();
