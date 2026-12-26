import { css, html, LitElement, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import buttons from '../../styles/buttons';
import { pluginContext } from '../../services/contexts';
import type { PageActionPoint } from '../../services/plugin-service';
import { ServiceConsumer } from '../../services/service-consumer';
import type { PluginAlbum, PluginArtist } from '../../plugins/api.js';
import { pluginIcon } from '../icons/plugin';
import { ToastEvent } from '../toast/toast-event';
import { telemetry } from '../../services/telemetry';

type Subject = PluginArtist | PluginAlbum;

/**
 * The `artistActions` and `albumActions` extension points: an icon button
 * per action of a running plugin, for the artist or album the page shows.
 * A button only shows once its plugin says it has something for this
 * subject (`available`), and fades in then, so nothing shifts while the
 * page is read. When the page shows another subject, the plugins' pending
 * answers are aborted. It has the `has-actions` attribute while it shows a
 * button.
 */
@customElement('plugin-page-actions')
export class PluginPageActions extends LitElement {
  @property()
  point: PageActionPoint = 'artistActions';
  /** The artist or album the page shows, as plugins get it. */
  @property({ attribute: false })
  subject?: Subject;

  /** The keys (`{plugin}:{action}`) of the buttons to show. */
  @state()
  private shown = new Set<string>();
  private checking?: AbortController;
  /** Whether a button is shown, for the `has-actions` attribute. */
  private showing = false;
  /** The subject the shown buttons are for. */
  private checked?: Subject;

  private readonly plugins = new ServiceConsumer(
    this,
    pluginContext,
    (plugins, signal) => {
      plugins.on('change', () => this._recheck(), { signal });
      this._recheck();
    },
  );

  static styles = [
    buttons,
    css`
      :host {
        display: contents;
      }
      .btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        /* as high as a button with text: a line, its padding and border */
        height: calc(2.25rem + 2px);
        aspect-ratio: 1;
        padding: 0;
        animation: fade-in var(--motion-fast) var(--state-easing);
        /* the page around it sets the gap */
        & + .btn {
          margin: 0;
        }
      }
      .plugin-icon,
      svg {
        display: inline-block;
        width: 16px;
        height: 16px;
      }
      .plugin-icon {
        background: currentColor;
        mask: var(--plugin-icon) center / contain no-repeat;
      }
      @keyframes fade-in {
        from {
          opacity: 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .btn {
          animation: none;
        }
      }
    `,
  ];

  /** Asks again at the next update, once for any number of changes. */
  private stale = false;
  private _recheck() {
    this.stale = true;
    this.requestUpdate();
  }

  protected willUpdate(changed: PropertyValues<this>) {
    if (this.stale || changed.has('subject') || changed.has('point')) {
      this.stale = false;
      this._check();
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.checking?.abort();
  }

  private _actions() {
    return this.plugins.value?.pageActions(this.point) ?? [];
  }

  /** Asks every action whether it has something for this subject. */
  private _check() {
    this.checking?.abort();
    const controller = new AbortController();
    this.checking = controller;
    const subject = this.subject;
    const actions = this._actions();
    const keys = new Set(
      actions.map(
        ({ entry, item }) => `${entry.plugin.manifest.id}:${item.id}`,
      ),
    );
    // the same subject keeps its buttons while asking again; another
    // subject starts without any
    this.shown =
      subject === this.checked
        ? new Set([...this.shown].filter(key => keys.has(key)))
        : new Set();
    this.checked = subject;
    if (!subject) return;
    for (const { entry, item } of actions) {
      const key = `${entry.plugin.manifest.id}:${item.id}`;
      const { available } = item.action;
      void (async () => {
        let show: boolean;
        try {
          show = available
            ? await available.call(
                item.action,
                structuredClone(subject) as never,
                controller.signal,
              )
            : true;
        } catch (error) {
          if (!controller.signal.aborted) {
            console.error(`${item.title} failed:`, error);
            telemetry.plugin(`${item.title} failed`, error);
          }
          show = false;
        }
        if (controller.signal.aborted) return;
        const next = new Set(this.shown);
        if (show) next.add(key);
        else next.delete(key);
        this.shown = next;
      })();
    }
  }

  protected updated() {
    // for the page around it, which may leave room for the buttons
    this.toggleAttribute('has-actions', this.showing);
  }

  private async _run(title: string, run: () => unknown) {
    try {
      await run();
    } catch (error) {
      console.error(`${title} failed:`, error);
      telemetry.plugin(`${title} failed`, error);
      this.dispatchEvent(new ToastEvent(`${title} failed`));
    }
  }

  render() {
    const subject = this.subject;
    const actions = subject
      ? this._actions().filter(({ entry, item }) =>
          this.shown.has(`${entry.plugin.manifest.id}:${item.id}`),
        )
      : [];
    this.showing = actions.length > 0;
    if (!subject || !actions.length) return nothing;
    return html`${actions.map(({ entry, item }) => {
      const icon = item.icon ?? entry.plugin.manifest.icon;
      return html`<button
        class="btn btn-secondary plugin-action"
        aria-label=${item.title}
        title=${item.title}
        @click=${() =>
          this._run(item.title, () =>
            item.action.run.call(
              item.action,
              structuredClone(subject) as never,
            ),
          )}
      >
        ${
          icon
            ? html`<span
                class="plugin-icon"
                aria-hidden="true"
                style=${styleMap({
                  '--plugin-icon': `url("${new URL(icon, entry.base).href.replaceAll('"', '%22')}")`,
                })}
              ></span>`
            : pluginIcon
        }
      </button>`;
    })}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'plugin-page-actions': PluginPageActions;
  }
}
