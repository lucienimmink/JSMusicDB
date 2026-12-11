import { Task } from '@lit/task';
import { html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import letterNav from '../../styles/letter-nav';
import { libraryContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import musicdb from '../musicdb';
import './../app-link/app-link';
import type { Letter } from '../musicdb';

@customElement('letter-nav')
export class LetterNav extends LitElement {
  @property()
  letter: string;
  private readonly letters = new Task(this, {
    task: async () => (await musicdb).sortedLetters,
    args: () => [],
  });
  static get styles() {
    return [letterNav];
  }
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this.letters.run(), { signal });
    },
  );
  constructor() {
    super();
    this.letter = '';
  }

  private _renderLetter(letter: Letter) {
    return html`
      <li class="${letter.escapedLetter === this.letter ? 'active' : ''}">
        <app-link
          href="/letter/${letter.escapedLetter}"
          letter
          current=${ifDefined(
            letter.escapedLetter === this.letter ? 'page' : undefined,
          )}
          >${letter.letter}</app-link
        >
      </li>
    `;
  }

  render() {
    return html`
      <nav aria-label="Letters">
        <ul>
          ${(this.letters.value ?? []).map((letter: Letter) => this._renderLetter(letter))}
        </ul>
      </nav>
    `;
  }
}
