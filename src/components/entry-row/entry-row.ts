import { html } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';

export interface EntryRowOptions {
  /** The input's id, and its name unless `name` is given. */
  id: string;
  label: string;
  name?: string;
  type?: 'text' | 'url' | 'password';
  value?: string;
  required?: boolean;
  maxLength?: number;
  /** Off unless said otherwise: a sign-in field says what it holds. */
  autocomplete?: string;
  inputmode?: 'url';
  describedby?: string;
  invalid?: boolean;
  onChange?: (event: Event) => void;
  onInput?: (event: Event) => void;
  onKeydown?: (event: KeyboardEvent) => void;
  /** After the field, inside the row, as an apply button. */
  suffix?: unknown;
}

/* AdwEntryRow / AdwPasswordEntryRow: its label sits in the row and moves up
   once something is typed (styles/boxed-list). */
export const entryRow = ({
  id,
  label,
  name = id,
  type = 'text',
  value = '',
  required = false,
  maxLength,
  autocomplete = 'off',
  inputmode,
  describedby,
  invalid,
  onChange,
  onInput,
  onKeydown,
  suffix,
}: EntryRowOptions) =>
  html`<div class="entry-row">
    <input
      id=${id}
      name=${name}
      type=${type}
      placeholder=" "
      ?required=${required}
      maxlength=${ifDefined(maxLength)}
      spellcheck="false"
      autocomplete=${autocomplete}
      inputmode=${ifDefined(inputmode)}
      aria-describedby=${ifDefined(describedby)}
      aria-invalid=${ifDefined(invalid === undefined ? undefined : String(invalid))}
      .value=${value}
      @change=${onChange}
      @input=${onInput}
      @keydown=${onKeydown}
    />
    <label for=${id}>${label}</label>
    ${suffix}
  </div>`;
