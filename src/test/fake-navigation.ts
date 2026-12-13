import { vi } from 'vitest';

/** A navigation, as the fake records it. */
export interface FakeEntry {
  url: string;
  type: 'push' | 'replace' | 'traverse';
}

type Handler = () => Promise<void> | void;

/**
 * The bits of the Navigation API the app uses, for happy-dom, which has
 * none: navigate() changes the URL, fires a navigate event that the app can
 * intercept, and runs the handler it gives, as the browser does.
 */
export class FakeNavigation extends EventTarget {
  canGoBack = false;
  readonly entries: FakeEntry[] = [];

  navigate(url: string, { history: mode = 'auto' } = {}) {
    const destination = new URL(url, location.href);
    const type =
      mode === 'replace' ||
      (mode === 'auto' && destination.href === location.href)
        ? 'replace'
        : 'push';
    if (type === 'replace') history.replaceState(null, '', destination);
    else history.pushState(null, '', destination);
    this.entries.push({
      url: `${destination.pathname}${destination.search}`,
      type,
    });
    return { committed: Promise.resolve(), finished: this.fire(type) };
  }

  back() {
    this.entries.push({ url: '', type: 'traverse' });
    return { committed: Promise.resolve(), finished: Promise.resolve() };
  }

  /** The URLs navigated to, in order. */
  get urls() {
    return this.entries.map(({ url }) => url);
  }

  private fire(navigationType: string) {
    let handler: Handler | undefined;
    const event = Object.assign(new Event('navigate', { cancelable: true }), {
      canIntercept: true,
      hashChange: false,
      downloadRequest: null,
      formData: null,
      navigationType,
      destination: { url: location.href },
      intercept: (options: { handler?: Handler } = {}) => {
        handler = options.handler;
      },
    });
    this.dispatchEvent(event);
    return Promise.resolve(handler?.());
  }
}

/** Puts a fake navigation in place of the global one, for this test file. */
export const stubNavigation = () => {
  const navigation = new FakeNavigation();
  vi.stubGlobal('navigation', navigation);
  return navigation;
};
