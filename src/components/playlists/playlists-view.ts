import { html, nothing, type TemplateResult } from 'lit';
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

const renderPlaylistOption = (
  view: PlaylistsViewModel,
  { id, label, refreshable }: PlaylistOption,
) => html`
  <li class="${view.playlistId === id ? 'active' : ''}">
    <app-link href="/playlists/${id}" flex>
      ${label}
      <span class="icon-note">${nowPlayingIcon}</span>
      ${
        refreshable && view.currentPlaylistId === id
          ? html`<button
              class="btn btn-small btn-primary btn-refresh"
              aria-label="reload playlist"
              title="reload playlist"
              @click="${() => view.onReloadPlaylist(id)}"
            >
              <span class="icon">${redoIcon}</span>
            </button>`
          : ''
      }
    </app-link>
  </li>
`;

const renderPlaylistSelector = (
  view: PlaylistsViewModel,
  options: PlaylistOption[],
) => html`
  <div class="playlists">
    <ul class="md-up">
      <li class="header">Playlists</li>
      ${options.map(option => renderPlaylistOption(view, option))}
    </ul>
    <select
      class="sm-only"
      @change=${view.onSwitchPlaylist}
      id="playlist-selector"
      name="playlist"
      aria-label="Choose playlist"
    >
      <option disabled selected>Choose playlist</option>
      ${options.map(
        ({ id, label }) => html`<option value="${id}">${label}</option>`,
      )}
    </select>
  </div>
`;

const renderArtistSelector = (view: PlaylistsViewModel) => html`
  <div class="playlist">
    <ul>
      <li class="header">Create artist radio</li>
      <li class="no-hover artist-selector">
        <label for="selectArtist" class="md-up">Start with this artist:</label>
        <select
          id="selectArtist"
          name="artist"
          @change=${view.onGenerateArtistRadio}
        >
          <option disabled selected>Select an artist from the list</option>
          ${view.artists.map(
            (artist: Artist) =>
              html`<option value="${artist.escapedName}">
                ${artist.name}
              </option>`,
          )}
        </select>
      </li>
    </ul>
  </div>
`;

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

const renderPastePlaylistSelector = (view: PlaylistsViewModel) => html`
  <div class="playlist">
    <ul>
      <li class="header">Paste playlist</li>
      <li class="no-hover paste-playlist-selector">
        <form @submit=${view.onImportPlaylist}>
          ${renderPastePlaylistError(view.pasteError)}
          <div>
            <label for="playlist-name" class="md-up">Name your playlist:</label>
            <input
              type="text"
              id="playlist-name"
              name="playlistName"
              placeholder="playlist name"
            />
          </div>
          <div>
            <label for="playlist-paste" class="md-up"
              >Paste your playlist:</label
            >
            <textarea
              id="playlist-paste"
              name="playlistJson"
              rows="10"
              placeholder="paste your JSON playlist"
            ></textarea>
          </div>
          <div>
            <button class="btn btn-primary">Import playlist</button>
          </div>
        </form>
      </li>
    </ul>
  </div>
`;

export const renderPlaylists = (view: PlaylistsViewModel): TemplateResult => {
  const options = getPlaylistOptions(view);
  return html`
    <div class="container">
      ${renderPlaylistSelector(view, options)}
      ${
        view.playlist
          ? html`
              <div class="playlist">
                <ul>
                  <li class="header">
                    ${view.playlist.name}
                    <span class="small muted"
                      >(${view.playlist.tracks.length})</span
                    >
                  </li>
                  <lit-virtualizer
                    .scrollTarget=${window}
                    .items=${view.playlist.tracks}
                    .renderItem=${(track: Track) =>
                      renderTrackInList(
                        track,
                        view.playlist?.type ?? '',
                        view.onSetPlaylist,
                        view.playlist?.type === 'top'
                          ? view.playlist.playcounts?.[track.id]
                          : undefined,
                      )}
                  >
                  </lit-virtualizer>
                </ul>
              </div>
            `
          : nothing
      }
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
    </div>
  `;
};
