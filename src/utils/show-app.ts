import { navigationService } from '../services/navigation-service';
import { currentRoute } from './base-path';

/**
 * Brings the app's own window to the front, also when it is minimized, and goes
 * to `path` in it. Only right after a click in the floating window: the browser
 * does not let a page do so by itself.
 */
export const showApp = (path?: string) => {
  window.focus();
  if (path && path !== currentRoute()) navigationService.navigate(path);
};
