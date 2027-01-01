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
  /**
   * Long text goes on on the next line, and the field grows with it. It is
   * still one line: Enter adds none, and those in pasted text are left out.
   */
  wrap?: boolean;
  onChange?: (event: Event) => void;
  onInput?: (event: Event) => void;
  onKeydown?: (event: KeyboardEvent) => void;
  /** After the field, inside the row, as an apply button. */
  suffix?: unknown;
}

const LINE_BREAKS = /[\r\n]+/g;

/** Takes the line breaks out of what was pasted; the caret stays in its place. */
const keepOneLine = (field: HTMLTextAreaElement) => {
  const { value, selectionStart } = field;
  const line = value.replace(LINE_BREAKS, '');
  if (line === value) return;
  const caret = value.slice(0, selectionStart).replace(LINE_BREAKS, '').length;
  field.value = line;
  field.setSelectionRange(caret, caret);
};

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
  wrap = false,
  onChange,
  onInput,
  onKeydown,
  suffix,
}: EntryRowOptions) =>
  html`<div class="entry-row">
    ${
      wrap
        ? html`<textarea
            id=${id}
            name=${name}
            rows="1"
            placeholder=" "
            ?required=${required}
            maxlength=${ifDefined(maxLength)}
            spellcheck="false"
            autocomplete=${autocomplete}
            aria-describedby=${ifDefined(describedby)}
            aria-invalid=${ifDefined(invalid === undefined ? undefined : String(invalid))}
            .value=${value}
            @change=${onChange}
            @input=${(event: Event) => {
              keepOneLine(event.target as HTMLTextAreaElement);
              onInput?.(event);
            }}
            @keydown=${(event: KeyboardEvent) => {
              if (event.key === 'Enter') event.preventDefault();
              onKeydown?.(event);
            }}
          ></textarea>`
        : html`<input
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
          />`
    }
    <label for=${id}>${label}</label>
    ${suffix}
  </div>`;
