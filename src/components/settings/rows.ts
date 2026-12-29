/**
 * The rows and groups of the Preferences pages, after libadwaita's: each
 * page builds its own from these, so they look and behave alike. Styled by
 * styles/settings (`.row`, `.entry-row`, `.preferences-group`).
 */
import { html, nothing } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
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
  disabled = false,
) =>
  html`<button
    type="button"
    class="row ${className}"
    ?disabled=${disabled}
    @click=${onClick}
  >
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

/**
 * AdwComboRow: one of a few choices. It shows `value`, also after a choice
 * that didn't work out.
 */
export const choiceRow = <T extends string>(options: {
  name: string;
  title: string;
  subtitle?: unknown;
  value: T;
  choices: Record<T, string>;
  /** More choices, below those, each under a title. */
  groups?: { title: string; choices: Record<string, string> }[];
  disabled?: boolean;
  onChange: (value: T) => void;
}) => {
  const items = (choices: Record<string, string>) =>
    Object.entries(choices).map(
      ([value, title]) =>
        html`<option value=${value} .selected=${live(value === options.value)}>
          ${title}
        </option>`,
    );
  return html`<label class="row">
    ${rowText(options.title, options.subtitle)}
    <select
      name=${options.name}
      ?disabled=${options.disabled ?? false}
      @change=${(e: Event) =>
        options.onChange((e.target as HTMLSelectElement).value as T)}
    >
      ${items(options.choices)}
      ${options.groups?.map(
        ({ title, choices }) =>
          html`<optgroup label=${title}>${items(choices)}</optgroup>`,
      )}
    </select>
  </label>`;
};

/* The buttons of a number, where a skin has its own (--number-buttons). Only
   for a pointer: the arrow keys do the same in the field. */
const stepButton = (by: 1 | -1) =>
  html`<button
    type="button"
    class="step ${by < 0 ? 'down' : 'up'}"
    tabindex="-1"
    aria-hidden="true"
    @click=${(event: Event) => {
      const input = (event.currentTarget as HTMLElement)
        .closest('.number')
        ?.querySelector('input');
      if (!input || input.disabled) return;
      const before = input.value;
      stepNumber(input, by);
      if (input.value === before) return;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }}
  ></button>`;

/** A step up or down, kept within its limits; whole ones for any step. */
const stepNumber = (input: HTMLInputElement, by: 1 | -1) => {
  if (input.step !== 'any') {
    if (by > 0) input.stepUp();
    else input.stepDown();
    return;
  }
  const limit = (value: string, none: number) =>
    value === '' ? none : Number(value);
  const value = Number((Number(input.value) + by).toFixed(6));
  input.value = String(
    Math.min(
      limit(input.max, Infinity),
      Math.max(limit(input.min, -Infinity), value),
    ),
  );
};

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
    <span class="number">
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
      ${stepButton(-1)} ${stepButton(1)}
    </span>
  </label>`;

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
