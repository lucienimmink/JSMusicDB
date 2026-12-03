/**
 * Platform APIs the app uses that TypeScript's DOM library does not ship yet.
 */

/** Window Controls Overlay (installed PWA with `display_override`). */
interface WindowControlsOverlay extends EventTarget {
  readonly visible: boolean;
  getTitlebarAreaRect(): DOMRect;
}

interface Navigator {
  readonly windowControlsOverlay?: WindowControlsOverlay;
}

/** Launch Handler API (`launch_handler` in the web app manifest). */
interface LaunchParams {
  readonly targetURL?: string;
}

interface LaunchQueue {
  setConsumer(consumer: (params: LaunchParams) => void): void;
}

interface Window {
  readonly launchQueue?: LaunchQueue;
  readonly LaunchParams?: { readonly prototype: LaunchParams };
}
