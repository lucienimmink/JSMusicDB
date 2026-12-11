import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { sessionContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import type { Account } from '../../services/session-service';
import { CLOSE_LOGIN_PREVIEW } from '../../utils/login-preview';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import container from '../../styles/container';
import forms from '../../styles/forms';
import login from '../../styles/login';
import modals from '../../styles/modals';
import { infoIcon } from '../icons/info';
import { timesIcon } from '../icons/times';

/** An error whose message is shown to the user as it is. */
export class LoginError extends Error {}

/** Saves what a step checked; run only when the step is not a preview. */
export type SaveLogin = () => Promise<unknown>;

type EntryRow = {
  id: string;
  label: string;
  type?: 'text' | 'password';
  name?: string;
  autocomplete?: string;
  inputmode?: 'url';
  describedby?: string;
  value?: string;
};

/* AdwEntryRow / AdwPasswordEntryRow */
export const entryRow = ({
  id,
  label,
  type = 'text',
  name = id,
  autocomplete,
  inputmode,
  describedby,
  value,
}: EntryRow) =>
  html`<div class="entry-row">
    <input
      type=${type}
      placeholder=" "
      required
      id=${id}
      name=${name}
      autocomplete=${ifDefined(autocomplete)}
      inputmode=${ifDefined(inputmode)}
      spellcheck="false"
      aria-describedby=${ifDefined(describedby)}
      .value=${value ?? ''}
    />
    <label for=${id}>${label}</label>
  </div>`;

/**
 * One step of the sign-in flow: node-mp3stream, Last.fm or ListenBrainz.
 * A step gives its texts, its fields and `check()`; the page around them,
 * the info dialog, the preview banner, errors and Skip are here. Once saved
 * or skipped, the session service tells the app, which moves on without
 * reloading.
 */
export abstract class LoginStep extends LitElement {
  /** Dev server only: shown while already set up, see login-preview. */
  @property({ type: Boolean })
  preview = false;
  /** Dev server only: leaves out the banner of a preview. */
  @property({ type: Boolean, attribute: 'hide-banner' })
  hideBanner = false;
  @state()
  showInfoModal = false;
  @state()
  error: string | null = null;
  @state()
  checking = false;
  private readonly session = new ServiceConsumer(this, sessionContext);

  protected abstract readonly account: Account;
  protected abstract readonly heading: string;
  protected abstract readonly description: string;
  protected abstract readonly submitLabel: string;
  protected readonly previewText: string = 'Preview: you are still signed in';

  static get styles() {
    return [container, buttons, forms, modals, boxedList, login];
  }

  /** The fields, and any hint below them. */
  protected abstract renderFields(): TemplateResult;
  /** The body of the "What's this?" dialog. */
  protected abstract renderInfo(): TemplateResult;
  /** The buttons of the "What's this?" dialog. */
  protected renderInfoActions(): TemplateResult {
    return html`<button class="btn btn-primary" @click=${this._toggleInfo}>
      Got it
    </button>`;
  }
  /** Below the form. */
  protected renderFooter(): TemplateResult | typeof nothing {
    return nothing;
  }

  /**
   * Checks what was entered and returns how to save it. Throws a LoginError
   * to show its message.
   */
  protected abstract check(form: FormData): Promise<SaveLogin>;
  /** Saves that the step was skipped; a step without it cannot be skipped. */
  protected skip?(): Promise<unknown>;

  private async _onSubmit(e: SubmitEvent) {
    e.preventDefault();
    const form = new FormData(e.target as HTMLFormElement);
    this.error = null;
    this.checking = true;
    let save: SaveLogin;
    try {
      save = await this.check(form);
    } catch (error) {
      this.error =
        error instanceof LoginError
          ? error.message
          : 'Something went wrong. Please try again.';
      this.checking = false;
      return;
    }
    // saving would replace what is already set up
    if (this.preview) {
      this.checking = false;
      this._closePreview();
      return;
    }
    await save();
    this.session.value?.changed(this.account);
  }
  private async _onSkip() {
    // skipping would unlink what is already set up
    if (this.preview) {
      this._closePreview();
      return;
    }
    await this.skip?.();
    this.session.value?.changed(this.account);
  }
  private _closePreview() {
    this.dispatchEvent(
      new Event(CLOSE_LOGIN_PREVIEW, { bubbles: true, composed: true }),
    );
  }
  protected _toggleInfo() {
    this.showInfoModal = !this.showInfoModal;
  }

  private _renderBanner() {
    if (!this.preview || this.hideBanner) return nothing;
    return html`<div class="preview-banner">
      ${this.previewText}
      <button class="btn btn-flat" type="button" @click=${this._closePreview}>
        Close
      </button>
    </div>`;
  }
  private _renderModal() {
    return html`<div class="modal-wrapper" ?hidden=${!this.showInfoModal}>
      <div class="modal-backdrop" @click=${this._toggleInfo}></div>
      <div
        class="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="info-title"
      >
        <div class="modal-header">
          <h2 id="info-title">What's this?</h2>
          <button aria-label="Close" @click=${this._toggleInfo}>
            ${timesIcon}
          </button>
        </div>
        <div class="modal-body">${this.renderInfo()}</div>
        <div class="modal-footer">${this.renderInfoActions()}</div>
      </div>
    </div>`;
  }
  render() {
    return html`
      <div class="login">
        <div class="login-page">
          ${this._renderBanner()}
          <div class="app-icon">
            <img src="/assets/android-chrome-192x192.png" alt="" />
          </div>
          <h1>${this.heading}</h1>
          <p class="description">${this.description}</p>
          <button
            class="btn btn-flat info-button"
            type="button"
            @click=${this._toggleInfo}
          >
            ${infoIcon} What's this?
          </button>
          ${
            this.error
              ? html`<div class="alert" role="alert">${this.error}</div>`
              : nothing
          }
          <form @submit=${this._onSubmit}>
            ${this.renderFields()}
            <div class="actions">
              <button
                class="btn btn-primary pill"
                type="submit"
                ?disabled=${this.checking}
              >
                ${this.checking ? 'Checking…' : this.submitLabel}
              </button>
              ${
                this.skip
                  ? html`<button
                      class="btn btn-flat pill"
                      type="button"
                      @click=${this._onSkip}
                    >
                      Skip
                    </button>`
                  : nothing
              }
            </div>
          </form>
          ${this.renderFooter()}
        </div>
      </div>
      ${this._renderModal()}
    `;
  }
}
