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
