import type { ReactiveController, ReactiveControllerHost } from 'lit';
import {
  FETCHERS,
  isFresh,
  readCached,
  writeCached,
  type HistoryPeriod,
  type HistorySource,
  type HistoryView,
  type HistoryViews,
} from '../../utils/history';

/**
 * One view of the listening history (the overview, the timeline or the
 * clock): shows the cached answer at once, and fetches a newer one when it
 * is more than an hour old. A failure stays in this view: with a cached
 * answer it is only marked out of date.
 */
export class HistoryResource<
  V extends HistoryView,
> implements ReactiveController {
  value: HistoryViews[V] | undefined;
  loading = false;
  error = false;
  /** Shown from the cache because a newer answer could not be fetched. */
  outdated = false;

  private request = 0;

  constructor(
    private readonly host: ReactiveControllerHost,
    private readonly view: V,
  ) {
    host.addController(this);
  }

  hostDisconnected() {
    this.request++;
    this.loading = false;
  }

  async load(
    source: HistorySource | undefined,
    period: HistoryPeriod,
    force = false,
  ) {
    const request = ++this.request;
    const current = () => request === this.request;
    this.error = false;
    this.outdated = false;
    this.loading = false;
    if (!source) {
      this.value = undefined;
      this.host.requestUpdate();
      return;
    }
    const cached = await readCached(this.view, source, period).catch(
      () => undefined,
    );
    if (!current()) return;
    this.value = cached?.value;
    if (cached && isFresh(cached) && !force) {
      this.host.requestUpdate();
      return;
    }
    this.loading = true;
    this.host.requestUpdate();
    try {
      const fresh = await FETCHERS[this.view](source, period);
      if (!current()) return;
      this.value = fresh;
      await writeCached(this.view, source, period, fresh).catch(() => {});
    } catch (error) {
      if (!current()) return;
      console.error(`Unable to load the listening ${this.view}:`, error);
      if (cached) this.outdated = true;
      else this.error = true;
    } finally {
      if (current()) {
        this.loading = false;
        this.host.requestUpdate();
      }
    }
  }
}
