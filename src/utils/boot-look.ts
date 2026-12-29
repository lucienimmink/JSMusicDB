declare global {
  interface Window {
    /**
     * The skin that the script in index.html started with; null once the app
     * has its own, after which that script leaves it alone.
     */
    bootSkin?: CSSStyleSheet | null;
  }
}

/** The app has its skin by now, or none: what it started with goes. */
export const dropBootSkin = () => {
  const { bootSkin } = window;
  window.bootSkin = null;
  if (!bootSkin) return;
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
    sheet => sheet !== bootSkin,
  );
};
