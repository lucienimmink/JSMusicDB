// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { libraryContext } from '../../services/contexts';
import { LibraryService } from '../../services/library-service';
import './connection-banner';
import { LOST_AFTER_MS } from './connection-banner';
import type ConnectionBanner from './connection-banner';

class TestRoot extends HTMLElement {}
customElements.define('connection-banner-test-root', TestRoot);

const mount = async () => {
  const root = new TestRoot();
  const library = new LibraryService();
  new ContextProvider(root, { context: libraryContext, initialValue: library });
  document.body.append(root);
  const banner = document.createElement(
    'connection-banner',
  ) as ConnectionBanner;
  root.attachShadow({ mode: 'open' }).append(banner);
  await banner.updateComplete;
  return { banner, library };
};

const text = (banner: ConnectionBanner) =>
  banner.shadowRoot!.querySelector('.banner')?.textContent?.trim();

describe('<connection-banner>', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('says nothing while connected, or before the first connection', async () => {
    const { banner, library } = await mount();
    expect(banner.lost).toBe(false);
    library.setSseConnected(true);
    await banner.updateComplete;
    expect(text(banner)).toBeUndefined();
  });

  it('says so once the connection is gone for a while, and not for a moment', async () => {
    vi.useFakeTimers();
    const { banner, library } = await mount();
    library.setSseConnected(true);
    library.setSseConnected(false);
    await vi.advanceTimersByTimeAsync(LOST_AFTER_MS - 1000);
    // back before the banner showed: it never does
    library.setSseConnected(true);
    await vi.advanceTimersByTimeAsync(LOST_AFTER_MS);
    expect(banner.lost).toBe(false);

    library.setSseConnected(false);
    // the stream tries again meanwhile, and fails again
    await vi.advanceTimersByTimeAsync(3000);
    library.setSseConnected(false);
    await vi.advanceTimersByTimeAsync(LOST_AFTER_MS - 3000);
    await banner.updateComplete;
    expect(banner.lost).toBe(true);
    expect(banner.hasAttribute('lost')).toBe(true);
    expect(text(banner)).toContain("Can't reach your server");

    library.setSseConnected(true);
    await banner.updateComplete;
    expect(banner.lost).toBe(false);
    expect(banner.hasAttribute('lost')).toBe(false);
  });

  it('tries again at once on Retry, and when the device is back online', async () => {
    vi.useFakeTimers();
    const { banner, library } = await mount();
    const retries = vi.fn();
    library.on('sse-retry', retries);
    library.setSseConnected(false);
    await vi.advanceTimersByTimeAsync(LOST_AFTER_MS);
    await banner.updateComplete;

    const button = banner.shadowRoot!.querySelector('button')!;
    button.click();
    await banner.updateComplete;
    expect(retries).toHaveBeenCalledOnce();
    expect(button.disabled).toBe(true);
    expect(button.textContent?.trim()).toBe('Connecting…');
    // it failed again: Retry can be pressed again
    library.setSseConnected(false);
    await banner.updateComplete;
    expect(button.disabled).toBe(false);

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    window.dispatchEvent(new Event('offline'));
    await banner.updateComplete;
    expect(text(banner)).toContain("You're offline");
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    await banner.updateComplete;
    expect(retries).toHaveBeenCalledTimes(2);
    expect(text(banner)).toContain("Can't reach your server");
  });
});
