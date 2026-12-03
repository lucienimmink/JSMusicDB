import { html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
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
  @property({ type: Array })
  letters: Letter[];

  static get styles() {
    return [jumplist];
  }
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this._init(), { signal });
    },
  );
  constructor() {
    super();
    this.route = '';
    this.letters = [];
    this.hasVisiblePlayer = false;
    this._init();
  }
  private async _init() {
    const mdb = await musicdb;
    this.letters = mdb.sortedLetters;
  }
  render() {
    return html` <ul
      class="jumplist show ${this.hasVisiblePlayer ? 'player' : ''}"
    >
      ${this.letters.map(
        (letter: Letter) => html`
          <li class="${letter.escapedLetter === this.route ? 'active' : ''}">
            <app-link href="/letter/${letter.escapedLetter}"
              >${letter.letter}</app-link
            >
          </li>
        `,
      )}
    </ul>`;
  }
}
