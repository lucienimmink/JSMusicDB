import { LitElement, css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { sessionContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import headers from '../../styles/headers';
import smallMuted from '../../styles/small-muted';
import { LOCALE } from '../../utils/date';
import {
  change,
  getHistorySource,
  historyPath,
  loadHistory,
  type History,
  type RankedItem,
} from '../../utils/history';

import musicdb from '../musicdb';
import { CollectionMatcher, type Ranking } from './collection-match';

import '../album-art/album-art';

const NUMBER = new Intl.NumberFormat(LOCALE);
const PERCENT = new Intl.NumberFormat(LOCALE, {
  style: 'percent',
  signDisplay: 'exceptZero',
});

/**
 * This week on the home page, from a setting, under a heading as the home
 * page's other sections have: the top artist and album, and the number of
 * scrobbles with the change from last week. Each opens the listening
 * history at the week.
 */
@customElement('history-panel')
export class HistoryPanel extends LitElement {
  @state()
  private history: History | undefined;
  /** For the art: the collection's own names and ids where it has them. */
  @state()
  private matcher = new CollectionMatcher(undefined);
  private request = 0;

  static styles = [
    headers,
    smallMuted,
    css`
      :host {
        display: block;
      }
      /* Phones: a card each, as wide as the page, to swipe through (scroll
         snap): the top artist, the top album, the number of scrobbles. From
         768px: one card, the three next to each other. */
      .cards {
        display: flex;
        gap: 0.75rem;
        margin: 0.25rem 0 0;
        padding: 0.5rem 0.75rem;
        list-style: none;
        overflow-x: auto;
        overscroll-behavior-x: contain;
        scroll-snap-type: x mandatory;
        scroll-padding-inline: 0.75rem;
        scrollbar-width: none;
        &::-webkit-scrollbar {
          display: none;
        }
        > li {
          flex: 0 0 100%;
          /* the totals card has its own padding: keep it inside the width */
          box-sizing: border-box;
          min-width: 0;
          scroll-snap-align: start;
          border-radius: var(--radius-large);
          background: var(--background3);
          box-shadow: var(--card-shadow);
          overflow: hidden;
          transition: var(--colour-transition);
        }
        > li.total {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 0.75rem 1rem;
          .count {
            text-align: center;
          }
        }
      }
      @media (min-width: 768px) {
        .cards {
          gap: 0;
          margin: 0.75rem 0 0;
          padding: 0;
          overflow: visible;
          border-radius: var(--radius-large);
          background: var(--background3);
          box-shadow: var(--card-shadow);
          transition: var(--colour-transition);
          > li {
            flex: 1 1 0;
            border-radius: 0;
            background: none;
            box-shadow: none;
            & + li {
              border-inline-start: 1px solid var(--border-colour);
            }
          }
          > li:first-child a {
            border-start-start-radius: var(--radius-large);
            border-end-start-radius: var(--radius-large);
          }
          > li.total {
            flex: none;
            .count {
              text-align: end;
            }
          }
        }
      }
      a {
        display: flex;
        align-items: center;
        gap: 1rem;
        height: 100%;
        box-sizing: border-box;
        padding: 0.75rem 1rem 0.75rem 0.75rem;
        color: var(--text-color);
        text-decoration: none;
        transition: var(--colour-transition);
        &:hover {
          background: var(--hover-bg);
        }
        &:active {
          background: var(--active-bg);
        }
        &:focus-visible {
          outline: 2px solid var(--focus-ring);
          outline-offset: -2px;
        }
      }
      album-art {
        flex: none;
        width: 64px;
        height: 64px;
        border-radius: var(--radius-medium);
        overflow: hidden;
      }
      .text {
        display: flex;
        flex: 1;
        flex-direction: column;
        gap: 0.125rem;
        min-width: 0;
        > span {
          overflow: hidden;
          white-space: nowrap;
          text-overflow: ellipsis;
        }
      }
      .name {
        font-weight: 700;
      }
      .count {
        flex: none;
        text-align: end;
        font-variant-numeric: tabular-nums;
        strong {
          display: block;
          font-size: 1.5rem;
          font-weight: 800;
        }
      }
    `,
  ];

  protected readonly session = new ServiceConsumer(
    this,
    sessionContext,
    (session, signal) => {
      session.on('account-change', () => void this._load(), { signal });
    },
  );

  connectedCallback() {
    super.connectedCallback();
    void this._load();
    musicdb.then(
      mdb => (this.matcher = new CollectionMatcher(mdb)),
      () => {},
    );
  }

  private _renderArt(ranking: Ranking, item: RankedItem) {
    const { artist, album, mbid } = this.matcher.art(ranking, item);
    return html`<album-art
      artist=${artist}
      album=${album ?? ''}
      mbid=${mbid ?? ''}
      dimension="70"
      static
    ></album-art>`;
  }

  private async _load() {
    const request = ++this.request;
    try {
      const source = await getHistorySource();
      const history = source ? await loadHistory(source, 'week') : undefined;
      if (request === this.request) this.history = history;
    } catch (error) {
      console.error('Unable to load this week:', error);
      if (request === this.request) this.history = undefined;
    }
  }

  /** The number of scrobbles, with the change from last week. */
  private _renderCount(history: History) {
    const scrobbles = history.scrobbles ?? 0;
    const difference = change(history.scrobbles, history.previousScrobbles);
    return html`<strong>${NUMBER.format(scrobbles)}</strong>
      <span class="small muted"
        >${scrobbles === 1 ? 'scrobble' : 'scrobbles'}${
          difference !== undefined
            ? html`<br />${PERCENT.format(difference / 100)} on last week`
            : nothing
        }</span
      >`;
  }

  render() {
    const history = this.history;
    const artist = history?.artists[0];
    if (!history || history.empty || !artist) return nothing;
    const album = history.albums[0];
    const href = historyPath('week');
    return html`<h2 class="header" id="this-week">This week</h2>
      <ul class="cards" aria-labelledby="this-week">
        <li>
          <a href=${href}>
            ${this._renderArt('artists', artist)}
            <span class="text">
              <span class="small muted">Top artist</span>
              <span class="name">${artist.name}</span>
              <span class="small muted"
                >${NUMBER.format(artist.plays)}
                ${artist.plays === 1 ? 'scrobble' : 'scrobbles'}</span
              >
            </span>
          </a>
        </li>
        ${
          album
            ? html`<li>
                <a href=${href}>
                  ${this._renderArt('albums', album)}
                  <span class="text">
                    <span class="small muted">Top album</span>
                    <span class="name">${album.name}</span>
                    <span class="small muted"
                      >${album.artist} · ${NUMBER.format(album.plays)}
                      ${album.plays === 1 ? 'play' : 'plays'}</span
                    >
                  </span>
                </a>
              </li>`
            : nothing
        }
        <li class="total">
          <span class="count">${this._renderCount(history)}</span>
        </li>
      </ul>`;
  }
}
