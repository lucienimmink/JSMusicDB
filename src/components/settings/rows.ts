/**
 * The rows and groups of the Preferences pages, after libadwaita's: each
 * page builds its own from these, so they look and behave alike. Styled by
 * styles/settings (`.row`, `.entry-row`, `.preferences-group`).
 */
import { html, nothing } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { chevronRightIcon } from '../icons/chevron-right';

type Change = (event: Event) => void;

/** A row's title, with its subtitle below it. */
export const rowText = (title: string, subtitle?: unknown) =>
  html`<span class="row-text">
    <span class="row-title">${title}</span>
    ${subtitle ? html`<span class="row-subtitle">${subtitle}</span>` : nothing}
  </span>`;

/** AdwActionRow: a title, and something to do at its end. */
export const actionRow = (title: string, subtitle: unknown, suffix: unknown) =>
  html`<div class="row">
    ${rowText(title, subtitle)}
    <span class="row-suffix">${suffix}</span>
  </div>`;

/** A row that opens a page of its own, with a chevron at its end. */
export const subpageRow = (
  title: string,
  subtitle: unknown,
  onClick: () => void,
  className = '',
) =>
  html`<button type="button" class="row ${className}" @click=${onClick}>
    ${rowText(title, subtitle)}
    <span class="row-suffix">${chevronRightIcon}</span>
  </button>`;

/** AdwSwitchRow: the whole row turns it on and off. */
export const switchRow = (options: {
  name?: string;
  title: string;
  subtitle?: unknown;
  checked: boolean;
  disabled?: boolean;
  className?: string;
  onChange: Change;
}) =>
  html`<label class="row ${options.className ?? ''}">
    ${rowText(options.title, options.subtitle)}
    <input
      name=${ifDefined(options.name)}
      type="checkbox"
      role="switch"
      .checked=${options.checked}
      ?disabled=${options.disabled ?? false}
      @change=${options.onChange}
    />
  </label>`;

/** AdwComboRow: one of a few choices. */
export const choiceRow = <T extends string>(options: {
  name: string;
  title: string;
  subtitle?: unknown;
  value: T;
  choices: Record<T, string>;
  disabled?: boolean;
  onChange: (value: T) => void;
}) =>
  html`<label class="row">
    ${rowText(options.title, options.subtitle)}
    <select
      name=${options.name}
      ?disabled=${options.disabled ?? false}
      @change=${(e: Event) =>
        options.onChange((e.target as HTMLSelectElement).value as T)}
    >
      ${(Object.entries(options.choices) as [T, string][]).map(
        ([value, title]) =>
          html`<option value=${value} .selected=${value === options.value}>
            ${title}
          </option>`,
      )}
    </select>
  </label>`;

/** AdwSpinRow: a number, between `min` and `max`. */
export const numberRow = (options: {
  name: string;
  title: string;
  subtitle?: unknown;
  value: unknown;
  min?: number;
  max?: number;
  step: number | 'any';
  /** Whole numbers: phones show the digits keyboard. */
  numeric?: boolean;
  onChange: Change;
}) =>
  html`<label class="row">
    ${rowText(options.title, options.subtitle)}
    <input
      name=${options.name}
      type="number"
      inputmode=${ifDefined(options.numeric ? 'numeric' : undefined)}
      min=${ifDefined(options.min)}
      max=${ifDefined(options.max)}
      step=${options.step}
      required
      .value=${String(options.value)}
      @change=${options.onChange}
    />
  </label>`;

/** AdwEntryRow / AdwPasswordEntryRow: its title floats above what is typed. */
export const entryRow = (options: {
  name: string;
  title: string;
  type: 'text' | 'url' | 'password';
  value: string;
  maxLength?: number;
  onChange: Change;
}) =>
  html`<div class="entry-row">
    <input
      id=${options.name}
      name=${options.name}
      type=${options.type}
      placeholder=" "
      maxlength=${ifDefined(options.maxLength)}
      spellcheck="false"
      autocomplete="off"
      .value=${options.value}
      @change=${options.onChange}
    />
    <label for=${options.name}>${options.title}</label>
  </div>`;

/**
 * AdwPreferencesGroup: rows under a title and description. A group that
 * only repeats its page's title has none.
 */
export const group = (
  id: string,
  title: string,
  content: unknown,
  description?: string,
  className = '',
) => {
  const header =
    title || description
      ? html`<header class="group-header">
          ${
            title
              ? html`<h3 class="group-title" id="${id}-title">${title}</h3>`
              : nothing
          }
          ${
            description
              ? html`<p class="group-description">${description}</p>`
              : nothing
          }
        </header>`
      : nothing;
  return html`<section
    class="preferences-group ${className}"
    aria-labelledby=${ifDefined(title ? `${id}-title` : undefined)}
  >
    ${header} ${content}
  </section>`;
};
