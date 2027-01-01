import { documentStyleEvents } from './document-styles';

/*
 * The look of the app in a window of its own, such as one that floats over
 * other apps. That is another document: it has none of the page's styles, and
 * the browser does not let two documents share a stylesheet, so it gets copies.
 */

type AppWindow = Window & typeof globalThis;

const textOf = (sheet: CSSStyleSheet) => {
  try {
    return [...sheet.cssRules].map(rule => rule.cssText).join('\n');
  } catch {
    // from another site: not one of the app's
    return '';
  }
};

/** A stylesheet for the document of another window, with the same rules. */
export const copySheet = (sheet: CSSStyleSheet, view: AppWindow) => {
  const copy = new view.CSSStyleSheet();
  copy.replaceSync(textOf(sheet));
  return copy;
};

/** The element itself and all in it with a shadow root that can be reached. */
const shadowRoots = (root: Element | ShadowRoot): ShadowRoot[] => {
  const elements = [root, ...root.querySelectorAll('*')];
  return elements.flatMap(element => {
    const shadow = element instanceof Element ? element.shadowRoot : null;
    return shadow ? [shadow, ...shadowRoots(shadow)] : [];
  });
};

/**
 * Puts an element of the page in `parent`, which may be in another window: its
 * shadow roots would lose their stylesheets there, and get copies.
 */
export const moveWithStyles = (element: Element, parent: Element) => {
  const view = parent.ownerDocument.defaultView;
  if (!view || parent.ownerDocument === element.ownerDocument) {
    parent.append(element);
    return;
  }
  const styled = shadowRoots(element).map(
    root =>
      [root, root.adoptedStyleSheets.map(s => copySheet(s, view))] as const,
  );
  parent.append(element);
  for (const [root, sheets] of styled) root.adoptedStyleSheets = sheets;
};

/** What the root says about the look: see base.css. */
const ATTRIBUTES = ['lang', 'dir', 'data-theme', 'data-headings'];
/** Only real in an installed app, which another window does not know it is. */
const SYSTEM_ACCENT = '--system-accent';

/**
 * Gives a window the look of the app, with its skin, theme and accent, and
 * keeps it that way until the signal aborts. `changed` is called after each
 * change.
 */
export const followLook = (
  view: AppWindow,
  signal: AbortSignal,
  changed: () => void,
) => {
  const from = document.documentElement;
  const to = view.document.documentElement;
  const page = [...document.styleSheets].map(sheet => copySheet(sheet, view));
  const sync = () => {
    for (const name of ATTRIBUTES) {
      const value = from.getAttribute(name);
      if (value === null) to.removeAttribute(name);
      else to.setAttribute(name, value);
    }
    to.style.setProperty(
      SYSTEM_ACCENT,
      getComputedStyle(from).getPropertyValue(SYSTEM_ACCENT),
    );
    view.document.adoptedStyleSheets = [
      ...page,
      ...document.adoptedStyleSheets.map(sheet => copySheet(sheet, view)),
    ];
    changed();
  };
  documentStyleEvents.addEventListener('change', sync, { signal });
  const attributes = new MutationObserver(sync);
  attributes.observe(from, { attributeFilter: ATTRIBUTES });
  signal.addEventListener('abort', () => attributes.disconnect(), {
    once: true,
  });
  sync();
};
