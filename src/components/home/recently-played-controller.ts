import type { ReactiveController, ReactiveControllerHost } from 'lit';
import {
  DEFAULT_SETTINGS,
  getSettingByName,
  RECENTLY_LISTENED_LIMIT,
} from '../../utils/settings';
import {
  fetchRecentTracks,
  getRecentSource,
  mergeRecentTracks,
  placeholderTracks,
  readCachedTracks,
  writeCachedTracks,
  type RecentSource,
  type RecentTrack,
} from '../../utils/recently-played';

export interface RecentlyPlayedOptions {
  /** Fallback check for listens from other devices, only while visible. */
  pollInterval?: number;
  /** Wait after a scrobble before asking the server, so it has the listen. */
  scrobbleDelay?: number;
  /** A visible page re-checks only when the list is older than this. */
  staleAfter?: number;
}

/** Always this many are kept, so showing more of them needs no request. */
const KEPT = RECENTLY_LISTENED_LIMIT.max;

type Host = ReactiveControllerHost & HTMLElement;

/**
 * Keeps the recently played list: shows the cached list at once, fetches the
 * fresh one, adds listens this app scrobbles straight away, and re-checks the
 * server only when it can have changed.
 */
export class RecentlyPlayedController implements ReactiveController {
  /** More than `limit`, when there are: the host shows the first ones. */
  tracks: RecentTrack[] = [];
  limit = Number(DEFAULT_SETTINGS.recentlyListenedLimit);

  private source: RecentSource | undefined;
  private pending: RecentTrack[] = [];
  private request = 0;
  private lastFetch = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners: AbortController | undefined;
  private readonly pollInterval: number;
  private readonly scrobbleDelay: number;
  private readonly staleAfter: number;

  constructor(
    private readonly host: Host,
    {
      pollInterval = 60_000,
      scrobbleDelay = 10_000,
      staleAfter = 30_000,
    }: RecentlyPlayedOptions = {},
  ) {
    this.pollInterval = pollInterval;
    this.scrobbleDelay = scrobbleDelay;
    this.staleAfter = staleAfter;
    host.addController(this);
  }

  hostConnected() {
    this.listeners = new AbortController();
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.visibilityState === 'hidden') {
          this.clearTimer();
        } else if (Date.now() - this.lastFetch >= this.staleAfter) {
          void this.refresh();
        } else {
          this.schedule(this.pollInterval);
        }
      },
      { signal: this.listeners.signal },
    );
    void this.start();
  }

  hostDisconnected() {
    this.listeners?.abort();
    this.listeners = undefined;
    this.clearTimer();
    this.request++;
  }

  /** Starts over, for when the source of the tracks may have changed. */
  restart() {
    this.clearTimer();
    this.request++;
    this.pending = [];
    void this.start();
  }

  /** Shows this many tracks from now on. */
  setLimit(limit: number) {
    this.limit = limit;
    this.host.requestUpdate();
  }

  private async start() {
    const [source, limit] = await Promise.all([
      getRecentSource(),
      getSettingByName('recentlyListenedLimit'),
    ]);
    if (!this.host.isConnected) return;
    this.source = source;
    this.limit = Number(limit) || this.limit;
    if (!source) {
      this.setTracks([]);
      return;
    }
    const cached = await readCachedTracks(source).catch(() => undefined);
    this.setTracks(cached?.length ? cached : placeholderTracks(this.limit));
    await this.refresh();
  }

  /** Adds a listen this app just scrobbled, then confirms it with the server. */
  addListen(track: RecentTrack) {
    if (!this.source) return;
    this.pending = [...this.pending, track];
    this.setTracks(
      mergeRecentTracks(
        this.tracks.filter(t => !t.dummy),
        this.pending,
        KEPT,
      ).tracks,
    );
    this.schedule(this.scrobbleDelay);
  }

  async refresh() {
    const source = this.source;
    if (!source) return;
    this.clearTimer();
    const request = ++this.request;
    try {
      const server = await fetchRecentTracks(source, KEPT);
      if (request !== this.request) return;
      const merged = mergeRecentTracks(server, this.pending, KEPT);
      this.pending = merged.pending;
      this.setTracks(merged.tracks);
      await writeCachedTracks(source, server);
    } catch (error) {
      if (request !== this.request) return;
      console.error('Unable to load recently played tracks:', error);
      // Keep what is shown, but do not leave placeholders behind.
      if (this.tracks.some(t => t.dummy)) this.setTracks([]);
    } finally {
      if (request === this.request) {
        this.lastFetch = Date.now();
        this.schedule(this.pollInterval);
      }
    }
  }

  private setTracks(tracks: RecentTrack[]) {
    this.tracks = tracks;
    this.host.requestUpdate();
  }

  private schedule(delay: number) {
    this.clearTimer();
    if (!this.source || !this.host.isConnected) return;
    if (document.visibilityState === 'hidden') return;
    this.timer = setTimeout(() => void this.refresh(), delay);
  }

  private clearTimer() {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }
}
