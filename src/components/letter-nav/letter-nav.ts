import { html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import letterNav from '../../styles/letter-nav';
import { libraryContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import musicdb from '../musicdb';
import './../app-link/app-link';

@customElement('letter-nav')
export class LetterNav extends LitElement {
  @property()
  letter: string;
  @property({ type: Array })
  letters: Array<any>;
  static get styles() {
    return [letterNav];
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
    this.letter = '';
    this.letters = [];
    this._init();
  }
  private async _init() {
    const mdb: any = await musicdb;
    this.letters = mdb.sortedLetters;
  }

  private _renderLetter(letter: any) {
    return html`
      <li class="${letter.escapedLetter === this.letter ? 'active' : ''}">
        <app-link href="/letter/${letter.escapedLetter}" letter
          >${letter.letter}</app-link
        >
      </li>
    `;
  }

  render() {
    return html`
      <ul>
        ${this.letters.map((letter: any) => this._renderLetter(letter))}
      </ul>
    `;
  }
}
