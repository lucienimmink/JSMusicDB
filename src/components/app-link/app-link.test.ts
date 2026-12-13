// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import './app-link';

describe('app-link', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('is a plain link: the app shell intercepts its navigation', async () => {
    const link = document.createElement('app-link') as any;
    link.href = '/artists';
    link.current = 'page';
    document.body.append(link);
    await link.updateComplete;
    const anchor = link.shadowRoot.querySelector('a');
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    // keep happy-dom from following it
    anchor.addEventListener('click', (e: Event) => e.stopPropagation(), {
      capture: true,
    });

    anchor.dispatchEvent(click);

    expect(anchor.getAttribute('href')).toBe('/artists');
    expect(anchor.getAttribute('aria-current')).toBe('page');
    // Ctrl+click and the like are left to the browser
    expect(click.defaultPrevented).toBe(false);
  });
});
