/**
 * Where the app lives on its server: `/`, or a folder such as `/app/`, set by
 * the build (APP_BASE, in vite.config.js).
 *
 * Within the app a route never has that folder: Albums is `/albums`, wherever
 * the app is. It is added to an address on its way to the browser, and taken
 * off one that comes from it.
 */
const folder = () => import.meta.env.BASE_URL.replace(/\/+$/, '');

const isIn = (path: string, base: string) =>
  path.startsWith(base) && /^(?:[/?#]|$)/.test(path.slice(base.length));

/** The address of a route or a file of the app: `/albums` is `/app/albums`.
 *  An address that has the folder already, or is elsewhere, stays as it is. */
export const toAddress = (route: string) => {
  const base = folder();
  if (!base || !/^\/(?!\/)/.test(route) || isIn(route, base)) return route;
  return `${base}${route}`;
};

/** The route of an address's path, or undefined when it is not the app's. */
export const toRoute = (pathname: string) => {
  const base = folder();
  if (!isIn(pathname, base)) return undefined;
  return pathname.slice(base.length) || '/';
};

/** The route the browser is at. */
export const currentRoute = () =>
  toRoute(globalThis.location?.pathname ?? '/') ?? '/';
