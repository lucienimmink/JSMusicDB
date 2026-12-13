/**
 * How to scroll to the playing track when it changes: smooth, unless the CSS
 * says otherwise. The styles set `--follow-scroll` to `smooth`, and to `auto`
 * with prefers-reduced-motion, so the choice stays in the stylesheet.
 */
export const followScroll = (element: Element): ScrollBehavior =>
  getComputedStyle(element).getPropertyValue('--follow-scroll').trim() ===
  'smooth'
    ? 'smooth'
    : 'auto';
