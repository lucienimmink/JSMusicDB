import { LitElement, css, html, nothing } from 'lit';
import { customElement, query, state } from 'lit/decorators.js';
import boxedList from '../../styles/boxed-list';
import dialog from '../../styles/dialog';
import dialogRows from '../../styles/dialog-rows';
import { getServer, getVersion } from '../../utils/node-mp3stream';
import { chevronLeftIcon } from '../icons/chevron-left';
import { chevronRightIcon } from '../icons/chevron-right';
import { externalLinkIcon } from '../icons/external-link';
import { timesIcon } from '../icons/times';

const REPOSITORY = 'https://github.com/lucienimmink/JSMusicDB';
const LINKS = [
  { title: 'Website', href: 'https://www.jsmusicdb.com' },
  { title: 'Source Code', href: REPOSITORY },
  { title: 'Report an Issue', href: `${REPOSITORY}/issues` },
] as const;
const CHANGELOG = `${REPOSITORY}/blob/main/docs/CHANGELOG.md`;
const LICENSE = `${REPOSITORY}/blob/main/LICENSE`;

const PAGES = [
  { id: 'credits', title: 'Credits' },
  { id: 'legal', title: 'Legal' },
  { id: 'troubleshooting', title: 'Troubleshooting' },
] as const;
type SubPage = (typeof PAGES)[number];

/**
 * AdwAboutDialog: the app icon, name, developer and version, links to the
 * website, the source and the issue tracker, and Credits, Legal and
 * Troubleshooting as pages inside it.
 */
@customElement('about-dialog')
export class AboutDialog extends LitElement {
  @state()
  private page: SubPage | null = null;
  @state()
  private server: string | null = null;
  @state()
  private serverVersion: string | undefined;
  @query('dialog')
  private dialog?: HTMLDialogElement;

  static get styles() {
    return [
      boxedList,
      dialog,
      dialogRows,
      css`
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
            font-weight: 800;
          }
          p {
            margin: 0;
          }
        }
        .version {
          margin-top: 0.5rem;
          padding: 0.25rem 0.75rem;
          border-radius: 9999px;
          background: var(--button-bg);
          color: var(--primary);
          font-weight: 700;
          text-decoration: none;
          transition: var(--colour-transition);
          &:hover {
            background: var(--button-hover-bg);
          }
          &:active {
            background: var(--button-active-bg);
          }
          &:focus-visible {
            outline: 2px solid var(--focus-ring);
            outline-offset: 2px;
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
            font-weight: 700;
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
      `,
    ];
  }

  async show() {
    this.page = null;
    await this.updateComplete;
    if (!this.dialog?.open) this.dialog?.showModal();
    void this._loadServer();
  }
  close() {
    this.dialog?.close();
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
  private _open(page: SubPage | null) {
    const from = this.page;
    this.page = page;
    // into a page: its back button; back: the row of the page just left
    const target = page ? '.back-button' : `[data-page="${from?.id}"]`;
    void this.updateComplete.then(() =>
      this.shadowRoot?.querySelector<HTMLElement>(target)?.focus(),
    );
  }
  private _external(title: string, href: string) {
    return html`<li>
      <a class="row" href=${href} target="_blank" rel="noopener">
        <span class="row-text"><span class="row-title">${title}</span></span>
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
        <img src="/assets/android-chrome-192x192.png" alt="" />
        <h2 id="about-title">JSMusicDB</h2>
        <p>Lucien Immink</p>
        <a
          class="version"
          href=${CHANGELOG}
          target="_blank"
          rel="noopener"
          title="What's new in version ${version}"
          >${version}</a
        >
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
            ${this._property('JSMusicDB', import.meta.env.PACKAGE_VERSION)}
            ${this._property(
              'node-mp3stream',
              this.server ? this.serverVersion : 'Not connected',
            )}
            ${this._property('Server', this.server || 'Not connected')}
          </dl>
        </section>`;
    }
  }
  render() {
    const { page } = this;
    return html`<dialog
      aria-labelledby=${page ? 'about-page-title' : 'about-title'}
      closedby="any"
    >
      <header class="dialog-header">
        <span class="start">
          ${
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
              : nothing
          }
        </span>
        ${
          page
            ? html`<h2 class="dialog-title" id="about-page-title">
                ${page.title}
              </h2>`
            : html`<span></span>`
        }
        <span class="end">
          <button
            type="button"
            class="header-button close-button"
            aria-label="Close"
            title="Close"
            @click=${this.close}
          >
            ${timesIcon}
          </button>
        </span>
      </header>
      <div class="dialog-content">
        ${
          page
            ? html`<div class="page">${this._renderPage(page)}</div>`
            : this._renderMain()
        }
      </div>
    </dialog>`;
  }
}
