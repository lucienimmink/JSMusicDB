const PLUGIN_ROUTE = /^\/plugins\/([a-z0-9-]+)(\/.*)?$/;

/** The route of a plugin's page: /plugins/{id}{path}. */
export const pluginRoute = (id: string, path = '/') =>
  `/plugins/${id}${path === '/' ? '' : path}`;

/** The plugin id and page path of a route, or null. */
export const parsePluginRoute = (route: string) => {
  const match = PLUGIN_ROUTE.exec(route.split(/[?#]/)[0]);
  if (!match) return null;
  return { id: match[1], path: match[2] && match[2] !== '/' ? match[2] : '/' };
};

/** What makes a page's path a URLPattern, such as `/{:period}?`. */
const PATTERN = /[{}:*?+()\\]/;

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

/** The params of a path in a pattern, or undefined when it does not match. */
const matchPattern = (pattern: string, path: string) => {
  let groups: Record<string, string | undefined> | undefined;
  try {
    groups = new URLPattern({ pathname: pattern }).exec({ pathname: path })
      ?.pathname.groups;
  } catch {
    // not a valid pattern: no address matches it
  }
  return (
    groups &&
    Object.fromEntries(
      Object.entries(groups).flatMap(([name, value]) =>
        value === undefined ? [] : [[name, decode(value)]],
      ),
    )
  );
};

/**
 * The page at `path`: the one with exactly that path, else the first whose
 * pattern matches, with the values of its params. Params are undefined for
 * a path that is no pattern.
 */
export const matchPage = <T extends { path: string }>(
  pages: readonly T[] = [],
  path: string,
): { page: T; params?: Record<string, string> } | undefined => {
  const exact = pages.find(
    page => page.path === path && !PATTERN.test(page.path),
  );
  if (exact) return { page: exact };
  for (const page of pages) {
    if (!PATTERN.test(page.path)) continue;
    const params = matchPattern(page.path, path);
    if (params) return { page, params };
  }
  return undefined;
};

/**
 * The address to link to a page with: its path without the variable part,
 * such as `/plays` for `/plays{/:year}?`. Undefined when that is not one of
 * its addresses, as for `/track/:id`.
 */
export const pageAddress = (path: string): string | undefined => {
  const start = path.search(PATTERN);
  if (start < 0) return path;
  const address = path.slice(0, start).replace(/(?<=.)\/$/, '');
  return matchPattern(path, address) ? address : undefined;
};
