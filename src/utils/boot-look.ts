const KEY = 'look';

declare global {
  interface Window {
    /** The skin that the script in index.html started with. */
    bootSkin?: CSSStyleSheet;
  }
}

/**
 * What index.html starts with, before the app has read its settings: a skin
 * and a theme that come later would flash. In localStorage, as that can be
 * read at once.
 */
export const saveBootLook = (look: { theme?: string; skin?: string }) => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    localStorage.setItem(KEY, JSON.stringify({ ...saved, ...look }));
  } catch {
    // no room, or not allowed: it starts with its own look
  }
};

/** The app has its skin by now, or none: what it started with goes. */
export const dropBootSkin = () => {
  const { bootSkin } = window;
  if (!bootSkin) return;
  delete window.bootSkin;
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
    sheet => sheet !== bootSkin,
  );
};
