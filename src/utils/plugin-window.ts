/**
 * The window each plugin was last used in. What it then opens or says, such as
 * a dialog, belongs there: in a floating window the app itself may be hidden.
 */
const windows = new Map<string, Window>();

export const usePluginIn = (id: string, view: Window) => {
  if (view === window) windows.delete(id);
  else windows.set(id, view);
};

/** The app's own window, unless it was last used in another that is open. */
export const pluginWindow = (id: string) => {
  const view = windows.get(id);
  if (view && !view.closed) return view as Window & typeof globalThis;
  windows.delete(id);
  return window;
};
