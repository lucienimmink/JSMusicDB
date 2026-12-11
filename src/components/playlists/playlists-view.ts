import { html, nothing, type TemplateResult } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { nowPlayingIcon } from '../icons/now-playing';
import { redoIcon } from '../icons/redo';
import { renderTrackInList } from '../track/track-in-list-view';
import type { Artist, Track } from '../musicdb';
import type { Playlist } from '../../utils/player';

type PlaylistOption = {
  id: string;
  label: string;
  refreshable?: boolean;
};

interface PlaylistsViewModel {
  current: Playlist | null;
  lastFMUserName: string;
  hasListenBrainzToken: boolean;
  max: number;
  playlistId: string;
  currentPlaylistId: string;
  playlist: Playlist | null;
  showStartArtistSelection: boolean;
  showPastePlaylistSelection: boolean;
  pasteError: boolean;
  artists: Artist[];
  loading: boolean;
  newPlaylistLength: number;
  onSwitchPlaylist: (event: Event) => void;
  onReloadPlaylist: (id: string) => void;
  onSetPlaylist: (track: Track) => void;
  onGenerateArtistRadio: (event: Event) => void;
  onImportPlaylist: (event: Event) => void;
}

const getPlaylistOptions = (view: PlaylistsViewModel): PlaylistOption[] => {
  const options: PlaylistOption[] = [];
  if (view.current?.tracks?.length) {
    options.push({ id: 'current', label: 'Current playlist' });
  }

  if (view.lastFMUserName) {
    options.push(
      { id: 'loved', label: 'Loved tracks on last.fm', refreshable: true },
      {
        id: 'top',
        label: `Most played tracks by ${view.lastFMUserName}`,
        refreshable: true,
      },
    );
  }

  if (view.hasListenBrainzToken) {
    options.push({
      id: 'weekly-jams',
      label: 'Weekly jams on ListenBrainz',
      refreshable: true,
    });
  }

  options.push({
    id: 'random',
    label: `${view.max} random tracks`,
    refreshable: true,
  });

  if (view.lastFMUserName) {
    options.push({
      id: 'pref-radio',
      label: 'Radio by preference',
      refreshable: true,
    });
  }

  options.push(
    { id: 'radio', label: 'Artist radio' },
    { id: 'paste', label: 'Paste playlist' },
  );
  return options;
};

const rowText = (title: unknown, subtitle?: unknown) =>
  html`<span class="row-text">
    <span class="row-title">${title}</span>
    ${subtitle ? html`<span class="row-subtitle">${subtitle}</span>` : nothing}
  </span>`;

/* A row of the navigation sidebar; the current playlist plays */
const renderPlaylistOption = (
  view: PlaylistsViewModel,
  { id, label }: PlaylistOption,
) => html`
  <li>
    <app-link
      href="/playlists/${id}"
      text
      flex
      current=${ifDefined(view.playlistId === id ? 'page' : undefined)}
    >
      <span class="row">
        ${rowText(label)}
        ${
          id === 'current'
            ? html`<span class="row-suffix playing" title="Playing"
                >${nowPlayingIcon}</span
              >`
            : nothing
        }
      </span>
    </app-link>
  </li>
`;

/* An AdwNavigationSplitView sidebar on wide screens; a combo row on phones */
const renderPlaylistSelector = (
  view: PlaylistsViewModel,
  options: PlaylistOption[],
) => html`
  <nav class="sidebar" aria-labelledby="playlists-title">
    <h2 class="sidebar-title" id="playlists-title">Playlists</h2>
    <ul class="boxed-list navigation-list md-up">
      ${options.map(option => renderPlaylistOption(view, option))}
    </ul>
    <div class="boxed-list sm-only">
      <label class="row">
        ${rowText('Playlist')}
        <select
          @change=${view.onSwitchPlaylist}
          id="playlist-selector"
          name="playlist"
        >
          <option disabled ?selected=${!view.playlistId}>Choose</option>
          ${options.map(
            ({ id, label }) =>
              html`<option value="${id}" ?selected=${view.playlistId === id}>
                ${label}
              </option>`,
          )}
        </select>
      </label>
    </div>
  </nav>
`;

/* A preferences group: a heading, then a boxed list */
const renderGroup = (title: string, body: unknown) => html`
  <section class="preferences-group">
    <h3 class="group-title">${title}</h3>
    ${body}
  </section>
`;

const renderArtistSelector = (view: PlaylistsViewModel) =>
  renderGroup(
    'Create artist radio',
    html`<div class="boxed-list">
      <label class="row">
        ${rowText('Start with this artist', 'Plays this artist and similar ones')}
        <select
          id="selectArtist"
          name="artist"
          @change=${view.onGenerateArtistRadio}
        >
          <option disabled selected>Choose an artist</option>
          ${view.artists.map(
            (artist: Artist) =>
              html`<option value="${artist.escapedName}">
                ${artist.name}
              </option>`,
          )}
        </select>
      </label>
    </div>`,
  );

const renderPastePlaylistError = (pasteError: boolean) => {
  if (!pasteError) return nothing;
  return html`<div
    class="alert"
    role="alert"
    aria-live="assertive"
    aria-atomic="true"
  >
    <p>
      Give your playlist a name and paste the tracks in JSON format. <br />
      The JSON should be an array of objects with track IDs, like this:
    </p>
    <pre>
[
  {
    "id": "track-id-1"
  },
  {
    "id": "track-id-2",
  }
]</pre>
  </div>`;
};

const renderPastePlaylistSelector = (view: PlaylistsViewModel) =>
  renderGroup(
    'Paste playlist',
    html`<form class="paste-form" @submit=${view.onImportPlaylist}>
      ${renderPastePlaylistError(view.pasteError)}
      <div class="boxed-list">
        <div class="entry-row">
          <input
            type="text"
            id="playlist-name"
            name="playlistName"
            placeholder=" "
            autocomplete="off"
          />
          <label for="playlist-name">Name</label>
        </div>
        <div class="entry-row textarea-row">
          <textarea
            id="playlist-paste"
            name="playlistJson"
            rows="8"
            placeholder=" "
            spellcheck="false"
          ></textarea>
          <label for="playlist-paste">Tracks, as JSON</label>
        </div>
      </div>
      <div class="actions">
        <button class="btn btn-primary">Import playlist</button>
      </div>
    </form>`,
  );

const renderPlaylist = (
  view: PlaylistsViewModel,
  playlist: Playlist,
  option: PlaylistOption | undefined,
) => html`
  <header class="page-header">
    <div class="page-heading">
      <h2 class="page-title">${playlist.name}</h2>
      <p class="page-subtitle">
        ${playlist.tracks.length}
        track${playlist.tracks.length === 1 ? '' : 's'}
      </p>
    </div>
    ${
      option?.refreshable && view.currentPlaylistId === option.id
        ? html`<button
            class="btn btn-secondary btn-refresh"
            title="Make a new playlist"
            @click=${() => view.onReloadPlaylist(option.id)}
          >
            <span class="icon">${redoIcon}</span> Refresh
          </button>`
        : nothing
    }
  </header>
  <div class="track-list">
    <lit-virtualizer
      .scrollTarget=${window}
      .items=${playlist.tracks}
      .renderItem=${(track: Track) =>
        renderTrackInList(
          track,
          playlist.type ?? '',
          view.onSetPlaylist,
          playlist.type === 'top' ? playlist.playcounts?.[track.id] : undefined,
        )}
    >
    </lit-virtualizer>
  </div>
`;

export const renderPlaylists = (view: PlaylistsViewModel): TemplateResult => {
  const options = getPlaylistOptions(view);
  const option = options.find(({ id }) => id === view.playlistId);
  return html`
    <div class="split-view">
      ${renderPlaylistSelector(view, options)}
      <section class="page">
        ${view.playlist ? renderPlaylist(view, view.playlist, option) : nothing}
        ${view.showStartArtistSelection ? renderArtistSelector(view) : nothing}
        ${
          view.showPastePlaylistSelection
            ? renderPastePlaylistSelector(view)
            : nothing
        }
        ${
          view.loading
            ? html`
                <loading-indicator
                  ><div slot="text">
                    Loading...
                    ${
                      view.newPlaylistLength
                        ? html`${(
                            (view.newPlaylistLength / view.max) *
                            100
                          ).toFixed()}%`
                        : nothing
                    }
                  </div></loading-indicator
                >
              `
            : nothing
        }
      </section>
    </div>
  `;
};
