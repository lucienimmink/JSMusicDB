import type { PlaybackNowPlaying } from '../api/node-mp3stream/playback';

/** The most tracks of a queue the server takes: the spec's limit. */
const QUEUE_LIMIT = 10_000;
/** Further off than this from where it should be by now, in ms, it was moved. */
const JUMP_MS = 1500;

/** What plays here, of this device's own; the queue only once it is needed. */
export interface NowPlayingSource {
  transport: 'playing' | 'paused';
  /** Tells the track from any other. */
  key: string;
  /** The track in the collection, or the names of a dropped file. */
  track: { trackId: string } | { title: string; artist?: string };
  positionMs: number;
  durationMs?: number;
  shuffled: boolean;
  queue(): {
    name?: string;
    /** In the order they play; undefined for one others can't play. */
    trackIds: (string | undefined)[];
    /** Where the track is in it. */
    index: number;
  };
}

interface Queue {
  key: string;
  revision: string;
  name?: string;
  trackIds: string[];
  /** Where each of them is in the player's playlist. */
  positions: number[];
}

export interface NowPlayingPublisherOptions {
  source: () => NowPlayingSource | undefined;
  /** Sends it to the server; fails with the server's `code` and `status`. */
  send: (state: PlaybackNowPlaying) => Promise<void>;
  now: () => number;
}

const newRevision = () => crypto.randomUUID();

const failure = (error: unknown) =>
  (error ?? {}) as { status?: unknown; code?: unknown };

/**
 * Tells the server what plays here, for the account's other devices to
 * follow: when it changes, and with each heartbeat, which also corrects the
 * position they count on by themselves.
 */
export class NowPlayingPublisher {
  /** Registered with the server, which takes it only then. */
  private ready = false;
  /** An older server doesn't know it: not asked again on this connection. */
  private unsupported = false;
  private queue: Queue | undefined;
  /** The revision of the queue the server has. */
  private sentRevision: string | undefined;
  private last:
    | (Pick<
        NowPlayingSource,
        'transport' | 'key' | 'shuffled' | 'positionMs'
      > & { at: number })
    | undefined;
  private sending = false;
  private again = false;

  constructor(private readonly options: NowPlayingPublisherOptions) {}

  /** A new connection: the server may have restarted, or be another version. */
  connected() {
    this.stop();
    this.unsupported = false;
  }

  /** Not a device to follow any more, or out of reach. */
  stop() {
    this.ready = false;
    this.sentRevision = undefined;
    this.last = undefined;
  }

  /** The device is registered (again): the server hears where it is. */
  registered(): Promise<void> {
    this.ready = true;
    // nothing plays, and the server knows or never heard otherwise
    if (!this.last && !this.options.source()) return Promise.resolve();
    return this.publish(true);
  }

  /** Something may have changed: called often, it sends only what others can't tell. */
  changed() {
    if (!this.ready || this.unsupported) return;
    const source = this.options.source();
    const { last } = this;
    if (!source && !last) return;
    if (source && last) {
      const expected =
        last.positionMs +
        (last.transport === 'playing' ? this.options.now() - last.at : 0);
      if (
        source.key === last.key &&
        source.transport === last.transport &&
        source.shuffled === last.shuffled &&
        Math.abs(source.positionMs - expected) < JUMP_MS
      )
        return;
    }
    void this.publish();
  }

  /** The queue is another one, while the track and the rest are the same. */
  queueChanged() {
    if (this.options.source()) void this.publish();
  }

  /**
   * Where the track at `index` of the queue `revision` is in the player's
   * playlist; undefined when the queue is another one by now.
   */
  positionOf(revision: string, index: number): number | undefined {
    const source = this.options.source();
    if (!source) return undefined;
    const queue = this.currentQueue(source).queue;
    if (queue.revision === revision) return queue.positions[index];
    // the one that asked gets the new queue
    void this.publish();
    return undefined;
  }

  /** One at a time, and what changed meanwhile after it: the last one counts. */
  private async publish(registered = false) {
    if (!this.ready || this.unsupported) return;
    if (this.sending) {
      this.again = true;
      return;
    }
    this.sending = true;
    try {
      do {
        this.again = false;
        await this.sendState(registered);
      } while (this.again && this.ready && !this.unsupported);
    } finally {
      this.sending = false;
    }
  }

  private async sendState(registered: boolean) {
    try {
      try {
        await this.options.send(this.snapshot());
      } catch (error) {
        if (failure(error).code !== 'QUEUE_CHANGED') throw error;
        // the server forgot the queue: this time with it
        this.sentRevision = undefined;
        await this.options.send(this.snapshot());
      }
    } catch (error) {
      this.sentRevision = undefined;
      if (failure(error).status === 404) {
        // just registered, so it isn't that the server forgot this device
        if (registered) this.unsupported = true;
        return;
      }
      console.warn('Unable to tell what plays here:', error);
    }
  }

  /** What to send now; the queue only when the server doesn't have it. */
  private snapshot(): PlaybackNowPlaying {
    const source = this.options.source();
    if (!source) {
      this.last = undefined;
      return { transport: 'idle' };
    }
    const { key, transport, shuffled, positionMs, durationMs, track } = source;
    this.last = {
      key,
      transport,
      shuffled,
      positionMs,
      at: this.options.now(),
    };
    const { queue, index } = this.currentQueue(source);
    const isNew = queue.revision !== this.sentRevision;
    this.sentRevision = queue.revision;
    return {
      transport,
      ...track,
      positionMs,
      ...(durationMs !== undefined && { durationMs }),
      shuffled,
      revision: queue.revision,
      ...(index !== undefined && { index }),
      ...(isNew && {
        queue: {
          ...(queue.name && { name: queue.name }),
          trackIds: queue.trackIds,
        },
      }),
    };
  }

  /** The queue as others see it, with a new revision once it changed. */
  private currentQueue(source: NowPlayingSource) {
    const { name, trackIds, index } = source.queue();
    let ids: string[] = [];
    let positions: number[] = [];
    trackIds.forEach((id, position) => {
      if (id === undefined) return;
      ids.push(id);
      positions.push(position);
    });
    if (ids.length > QUEUE_LIMIT) {
      // cut around the track: only once it nears an end of the part they have
      const half = QUEUE_LIMIT / 2;
      const at = positions.findIndex(position => position >= index);
      const block = Math.floor(Math.max(0, at) / half) * half;
      const start = Math.max(
        0,
        Math.min(block - half / 2, ids.length - QUEUE_LIMIT),
      );
      ids = ids.slice(start, start + QUEUE_LIMIT);
      positions = positions.slice(start, start + QUEUE_LIMIT);
    }
    const key = `${name ?? ''}\n${ids.join('\n')}`;
    if (this.queue?.key !== key)
      this.queue = {
        key,
        revision: newRevision(),
        ...(name && { name: name.slice(0, 200) }),
        trackIds: ids,
        positions,
      };
    // the same tracks, with a dropped file more or less between them
    else this.queue.positions = positions;
    const at = positions.indexOf(index);
    return { queue: this.queue, index: at < 0 ? undefined : at };
  }
}
