import { css, nothing, render } from 'lit';
import { renderSeekBar } from '../components/player/seek-bar';
import { playerService } from '../services/player-service';
import progressBar from '../styles/progress-bar';
import seekbar from '../styles/seekbar';

const styles = [
  progressBar,
  seekbar,
  css`
    :host {
      display: block;
    }
  `,
]
  .map(({ cssText }) => cssText)
  .join('\n');

/**
 * Shows the app's own seek bar in an element of a plugin, also in a window of
 * its own. It follows the music until the signal aborts.
 */
export const showSeekBar = (parent: HTMLElement, signal: AbortSignal) => {
  if (signal.aborted) return;
  const page = parent.ownerDocument;
  const host = page.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  // an element, not adoptedStyleSheets: the browser drops those when the plugin
  // moves the bar between documents, as Lit does when it renders in a window
  const style = page.createElement('style');
  style.textContent = styles;
  root.append(style);
  const draw = () => {
    const track = playerService.active ? playerService.currentTrack : undefined;
    render(
      track?.duration
        ? renderSeekBar({
            track,
            onSeek: seconds => playerService.setPosition(seconds),
          })
        : nothing,
      root,
    );
  };
  for (const type of [
    'track-update',
    'track-change',
    'active-change',
  ] as const) {
    playerService.on(type, draw, { signal });
  }
  signal.addEventListener('abort', () => host.remove(), { once: true });
  draw();
  parent.append(host);
};
