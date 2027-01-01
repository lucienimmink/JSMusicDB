import { toAddress } from '../../utils/base-path';
import { isDevVersion } from '../../utils/device';
import { css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { keyed } from 'lit/directives/keyed.js';
import boxedList from '../../styles/boxed-list';
import dialog from '../../styles/dialog';
import dialogRows from '../../styles/dialog-rows';
import { updateContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import { telemetry } from '../../services/telemetry';
import { ToastEvent } from '../toast/toast-event';
import { getServer, getVersion } from '../../utils/node-mp3stream';
import { chevronLeftIcon } from '../icons/chevron-left';
import { chevronRightIcon } from '../icons/chevron-right';
import { externalLinkIcon } from '../icons/external-link';
import { AppDialog, DIALOG_ID, dialogHeader } from '../dialog/app-dialog';
import { focusRing } from '../../styles/focus-ring';

const REPOSITORY = 'https://github.com/lucienimmink/JSMusicDB';
const CHANGELOG = `${REPOSITORY}/blob/main/docs/CHANGELOG.md`;
const LINKS = [
  { title: 'Website', href: 'https://www.jsmusicdb.com' },
  { title: 'Source Code', href: REPOSITORY },
  { title: 'Report an Issue', href: `${REPOSITORY}/issues` },
] as const;
const LICENSE = `${REPOSITORY}/blob/main/LICENSE`;

/** Who helped, and with what; the README has them too. */
const THANKS = [
  {
    name: 'Maarten Van Hoof',
    href: 'https://github.com/mrtnvh',
    what: 'A correction to the English translation',
  },
  {
    name: '@rsb1813',
    href: 'https://github.com/rsb1813',
    what: 'Finding the tracks of artists that share a name',
  },
  {
    name: '@Gary0302',
    href: 'https://github.com/Gary0302',
    what: 'Clearer logs on the server when you skip a track',
  },
] as const;

const PAGES = [
  { id: 'whats-new', title: "What's New" },
  { id: 'credits', title: 'Credits' },
  { id: 'legal', title: 'Legal' },
  { id: 'troubleshooting', title: 'Troubleshooting' },
] as const;
type SubPage = (typeof PAGES)[number];

/** When this version was built, in the reader's own format. */
const BUILT = (() => {
  const built = new Date(import.meta.env.BUILD_TIME ?? '');
  return Number.isNaN(built.getTime())
    ? undefined
    : built.toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
})();

const CHECKING = 'Checking for a new version…';

/**
 * AdwAboutDialog: the app icon, name, developer and version, links to the
 * website, the source and the issue tracker, and What's New, Credits, Legal
 * and Troubleshooting as pages inside it.
 */
@customElement('about-dialog')
export class AboutDialog extends AppDialog {
  @state()
  private page: SubPage | null = null;
  @state()
  private server: string | null = null;
  @state()
  private serverVersion: string | undefined;
  @state()
  private reportsProblems = false;
  @state()
  private checking = false;
  @state()
  private notes: 'loading' | 'ready' | 'failed' = 'loading';
  private readonly updates = new ServiceConsumer(this, updateContext);

  static styles = [
    boxedList,
    dialog,
    dialogRows,
    css`
      /* the name is the link; what it says below is text */
      a .row-subtitle {
        color: var(--text-color);
      }
      :host {
        display: contents;
      }
      dialog {
        --dialog-width: 22.5rem;
        --dialog-height: 48rem;
      }
      .about {
        display: grid;
        justify-items: center;
        gap: 1.5rem;
        padding: 0 1rem 1.5rem;
      }
      .identity {
        display: grid;
        justify-items: center;
        gap: 0.25rem;
        text-align: center;
        img {
          width: 8rem;
          height: 8rem;
          margin-bottom: 0.75rem;
        }
        h2 {
          margin: 0;
          font-size: 1.5rem;
          font-weight: var(--title-weight);
        }
        p {
          margin: 0;
        }
      }
      .version {
        margin-top: 0.5rem;
        padding: 0.25rem 0.75rem;
        border: 0;
        border-radius: var(--radius-control);
        font: inherit;
        cursor: pointer;
        background: var(--button-bg);
        color: var(--primary);
        font-weight: var(--strong-weight);
        text-decoration: none;
        transition: var(--colour-transition);
        &:hover {
          background: var(--button-hover-bg);
        }
        &:active {
          background: var(--button-active-bg);
        }
        &:disabled {
          cursor: progress;
        }
        &:focus-visible {
          ${focusRing}
        }
      }
      .boxed-list {
        width: 100%;
      }
      .page {
        display: grid;
        gap: 1.5rem;
        padding: 0.75rem 1rem 1.5rem;
      }
      .group {
        display: grid;
        gap: 0.75rem;
        h3 {
          margin: 0;
          padding-inline: 0.125rem;
          font-size: 0.9375rem;
          font-weight: var(--strong-weight);
        }
        p {
          margin: 0;
          padding-inline: 0.125rem;
        }
        a {
          color: var(--primary);
        }
      }
      dd {
        margin: 0;
      }
      /* the version: a tap looks for a new one */
      .check {
        padding: 0;
        border: 0;
        background: none;
        color: var(--primary);
        font: inherit;
        text-decoration: underline dotted;
        text-underline-offset: 0.2em;
        cursor: pointer;
        &:hover {
          text-decoration-style: solid;
        }
        &:disabled {
          cursor: progress;
        }
        &:focus-visible {
          ${focusRing}
          border-radius: 0.25rem;
        }
      }
    `,
  ];

  async show() {
    this.page = null;
    await this.showModal();
    void this._loadServer();
    void telemetry
      .check()
      .then(() => (this.reportsProblems = telemetry.isEnabled));
  }
  private async _loadServer() {
    this.server = (await getServer()) || null;
    if (!this.server) return;
    try {
      this.serverVersion = await getVersion(this.server);
    } catch {
      this.serverVersion = undefined;
    }
  }
  /**
   * A tap on the version: the service worker looks for a new one now, and a
   * toast says what it found, so the dialog keeps its size. A development
   * version reloads into the new one right away, also while music plays.
   */
  private _checkForUpdate() {
    if (this.checking) return;
    this.checking = true;
    const result = (async () => {
      try {
        const found = await this.updates.value?.checkForUpdate();
        if (found === undefined) return "Couldn't check for a new version";
        if (found && isDevVersion()) {
          this.updates.value?.applyWhenInstalled();
          return 'A new version is installing: the app reloads in a moment';
        }
        return found
          ? 'A new version is installing: the app updates when it may'
          : 'This is the latest version';
      } finally {
        this.checking = false;
      }
    })();
    this.dispatchEvent(new ToastEvent(CHECKING, { pending: result }));
  }
  protected override goBack() {
    if (!this.page) return false;
    this._open(null);
    return true;
  }
  /** The changelog is large, so it comes when it is asked for. */
  private async _loadNotes() {
    try {
      await import('./release-notes');
      this.notes = 'ready';
    } catch {
      this.notes = 'failed';
    }
  }
  private _open(page: SubPage | null) {
    const from = this.page;
    this.page = page;
    if (page?.id === 'whats-new') void this._loadNotes();
    // into a page: its back button; back: the row of the page just left
    const target = page ? '.back-button' : `[data-page="${from?.id}"]`;
    void this.updateComplete.then(() =>
      this.shadowRoot?.querySelector<HTMLElement>(target)?.focus(),
    );
  }
  private _external(title: string, href: string, subtitle?: string) {
    return html`<li>
      <a class="row" href=${href} target="_blank" rel="noopener">
        <span class="row-text">
          <span class="row-title">${title}</span>
          ${subtitle ? html`<span class="row-subtitle">${subtitle}</span>` : nothing}
        </span>
        <span class="row-icon" aria-hidden="true">${externalLinkIcon}</span>
        <span class="sr-only">(opens in a new tab)</span>
      </a>
    </li>`;
  }
  private _property(title: string, value: unknown) {
    return html`<div class="row property">
      <dt class="row-title">${title}</dt>
      <dd class="row-subtitle">${value ?? '…'}</dd>
    </div>`;
  }
  private _renderMain() {
    const version = import.meta.env.PACKAGE_VERSION;
    return html`<div class="about">
      <div class="identity">
        <img
          src=${toAddress('/assets/icons/v2/android-chrome-192x192.png')}
          alt=""
        />
        <h2 id="about-title">JSMusicDB</h2>
        <p>Lucien Immink</p>
        <button
          type="button"
          class="version"
          title="Check for a new version"
          ?disabled=${this.checking}
          @click=${() => this._checkForUpdate()}
        >
          ${version}
        </button>
      </div>
      <ul class="boxed-list">
        ${LINKS.map(({ title, href }) => this._external(title, href))}
      </ul>
      <ul class="boxed-list">
        ${PAGES.map(
          page =>
            html`<li>
              <button
                type="button"
                class="row"
                data-page=${page.id}
                @click=${() => this._open(page)}
              >
                <span class="row-text"
                  ><span class="row-title">${page.title}</span></span
                >
                <span class="row-icon flip">${chevronRightIcon}</span>
              </button>
            </li>`,
        )}
      </ul>
    </div>`;
  }
  private _renderPage(page: SubPage) {
    switch (page.id) {
      case 'whats-new':
        if (this.notes === 'ready')
          return html`<release-notes></release-notes>`;
        return html`<section class="group">
          <p role="status">
            ${
              this.notes === 'loading'
                ? 'Loading…'
                : html`Couldn't load what's new. Read it
                    <a href=${CHANGELOG} target="_blank" rel="noopener"
                      >on GitHub</a
                    >.`
            }
          </p>
        </section>`;
      case 'credits':
        return html`<section class="group" aria-labelledby="developers">
            <h3 id="developers">Developed by</h3>
            <ul class="boxed-list">
              <li class="row">
                <span class="row-text"
                  ><span class="row-title">Lucien Immink</span></span
                >
              </li>
            </ul>
          </section>
          <section class="group" aria-labelledby="thanks">
            <h3 id="thanks">Thanks to</h3>
            <ul class="boxed-list">
              ${THANKS.map(({ name, href, what }) => this._external(name, href, what))}
            </ul>
          </section>
          <section class="group" aria-labelledby="built-with">
            <h3 id="built-with">Built with</h3>
            <ul class="boxed-list">
              ${this._external('Lit', 'https://lit.dev')}
              ${this._external(
                'node-mp3stream',
                'https://github.com/lucienimmink/node-mp3stream',
              )}
            </ul>
          </section>`;
      case 'legal':
        return html`<section class="group" aria-labelledby="copyright">
          <h3 id="copyright">JSMusicDB</h3>
          <p>© 2020 lit-musicdb</p>
          <p>
            This application comes with absolutely no warranty. See the
            <a href=${LICENSE} target="_blank" rel="noopener">MIT License</a>
            for details.
          </p>
        </section>`;
      case 'troubleshooting':
        return html`<section class="group" aria-labelledby="versions">
          <h3 id="versions">Versions</h3>
          <dl class="boxed-list">
            <div class="row property">
              <dt class="row-title">JSMusicDB</dt>
              <dd class="row-subtitle">
                <button
                  type="button"
                  class="check"
                  title="Check for a new version"
                  ?disabled=${this.checking}
                  @click=${() => this._checkForUpdate()}
                >
                  ${import.meta.env.PACKAGE_VERSION}
                </button>
              </dd>
            </div>
            ${this._property('Built', BUILT)}
            ${this._property(
              'node-mp3stream',
              this.server ? this.serverVersion : 'Not connected',
            )}
            ${this._property('Server', this.server || 'Not connected')}
            ${this._property(
              'Problem reports',
              this.reportsProblems ? 'Sent to this server' : 'Off',
            )}
          </dl>
        </section>`;
    }
  }
  render() {
    const { page } = this;
    return html`<dialog
      id=${DIALOG_ID}
      aria-labelledby=${page ? 'about-page-title' : 'about-title'}
      closedby="any"
    >
      ${dialogHeader(
        page
          ? html`<h2 class="dialog-title" id="about-page-title">
              ${page.title}
            </h2>`
          : html`<span></span>`,
        page
          ? html`<button
              type="button"
              class="header-button back-button"
              aria-label="Back"
              title="Back"
              @click=${() => this._open(null)}
            >
              <span class="flip">${chevronLeftIcon}</span>
            </button>`
          : nothing,
      )}
      ${
        // an element of its own for each page, so each opens at its top
        keyed(
          page?.id,
          html`<div class="dialog-content">
            ${
              page
                ? html`<div class="page">${this._renderPage(page)}</div>`
                : this._renderMain()
            }
          </div>`,
        )
      }
    </dialog>`;
  }
}
