import { Task } from '@lit/task';
import { html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import jumplist from '../../styles/jumplist';
import { libraryContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import musicdb from '../musicdb';
import './../app-link/app-link';
import type { Letter } from '../musicdb';

@customElement('letters-nav')
export class LetterNav extends LitElement {
  @property()
  route: string;
  @property({ type: Boolean })
  hasVisiblePlayer: boolean;
  private readonly letters = new Task(this, {
    task: async () => (await musicdb).sortedLetters,
    args: () => [],
  });

  static get styles() {
    return [jumplist];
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
    this.route = '';
    this.hasVisiblePlayer = false;
  }
  render() {
    return html` <ul
      class="jumplist show ${this.hasVisiblePlayer ? 'player' : ''}"
      aria-label="Letters"
    >
      ${(this.letters.value ?? []).map(
        (letter: Letter) => html`
          <li class="${letter.escapedLetter === this.route ? 'active' : ''}">
            <app-link
              href="/letter/${letter.escapedLetter}"
              letter
              current=${ifDefined(
                letter.escapedLetter === this.route ? 'page' : undefined,
              )}
              >${letter.letter}</app-link
            >
          </li>
        `,
      )}
    </ul>`;
  }
}
