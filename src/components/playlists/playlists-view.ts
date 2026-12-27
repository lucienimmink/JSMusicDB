import { html, nothing, type TemplateResult } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { speakerIcon } from '../icons/speaker';
import { playlistsIcon } from '../icons/playlists';
import { redoIcon } from '../icons/redo';
import { numbersTracks, renderTrackInList } from '../track/track-in-list-view';
import '../drop/upload-action';
import type { Album, Artist, Track } from '../musicdb';
import { renderAlbumHeader, renderAlbumTracks } from './album-playlist';
import type { Playlist } from '../../utils/player';
import type { PlaylistSourceItem } from '../plugins/plugin-playlist-source';
import { artistName } from '../../utils/album-info';

type PlaylistOption = {
  id: string;
  label: string;
  refreshable?: boolean;
};

interface PlaylistsViewModel {
  /* until then: neither a list of playlists nor a chosen one to show */
  ready: boolean;
  current: Playlist | null;
  lastFMUserName: string;
  hasListenBrainzToken: boolean;
  max: number;
  playlistId: string;
  currentPlaylistId: string;
  /* the queue is audible: its sidebar row shows a speaker */
  playing: boolean;
  playlist: Playlist | null;
  /** The library's album, when the playlist is one. */
  album: Album | undefined;
  /** With ReplayGain on: the gain of the album changed. */
  onReplayGain: (() => void) | undefined;
  showStartArtistSelection: boolean;
  /** The playlist sources of plugins, after the app's own playlists. */
  sources: PlaylistSourceItem[];
  /** The source the user chose, once its plugin runs. */
  source: PlaylistSourceItem | undefined;
  /** The user chose a plugin's source, which may still be loading. */
  choseSource: boolean;
  /** Its plugin is still to load. */
  sourcePending: boolean;
  artists: Artist[];
  loading: boolean;
  newPlaylistLength: number;
  onSwitchPlaylist: (event: Event) => void;
  onReloadPlaylist: (id: string) => void;
  onSetPlaylist: (track: Track) => void;
  onGenerateArtistRadio: (event: Event) => void;
  onShowSourcePlaylist: (playlist: Playlist | null) => void;
}

const getPlaylistOptions = (view: PlaylistsViewModel): PlaylistOption[] => {
  const options: PlaylistOption[] = [];
  if (view.current?.tracks?.length || view.current?.dropped?.unresumable) {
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

  options.push({ id: 'radio', label: 'Artist radio' });
  for (const { key, title } of view.sources) {
    options.push({ id: key, label: title });
  }
  return options;
};

const rowText = (title: unknown, subtitle?: unknown) =>
  html`<span class="row-text">
    <span class="row-title">${title}</span>
    ${subtitle ? html`<span class="row-subtitle">${subtitle}</span>` : nothing}
  </span>`;

/* A row of the navigation sidebar; the queue's shows a speaker while it plays */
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
          id === 'current' && view.playing
            ? html`<span class="row-suffix playing" title="Playing"
                ><span aria-hidden="true">${speakerIcon}</span
                ><span class="sr-only">, playing</span></span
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
          ?disabled=${!view.ready}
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
                ${artistName(artist)}
              </option>`,
          )}
        </select>
      </label>
    </div>`,
  );

/* A plugin's playlist source, under its title; what it shows comes after */
const renderSource = ({ source, onShowSourcePlaylist }: PlaylistsViewModel) =>
  source
    ? renderGroup(
        source.title,
        html`<plugin-playlist-source
          .source=${source}
          .onShow=${onShowSourcePlaylist}
        ></plugin-playlist-source>`,
      )
    : nothing;

/** Dropped files that were not saved, as a browser without handles does. */
const renderUnresumable = (playlist: Playlist) =>
  playlist.dropped?.unresumable
    ? html`<p class="dropped-note">
        Dropped files can't be resumed. Drop them again to play.
      </p>`
    : nothing;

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
    ${
      playlist.type === 'dropped'
        ? html`<upload-action .playlist=${playlist}></upload-action>`
        : nothing
    }
  </header>
  ${renderUnresumable(playlist)}
  <div class="track-list">
    <lit-virtualizer
      .scrollTarget=${window}
      .items=${playlist.tracks}
      .renderItem=${(track: Track, index: number) =>
        renderTrackInList(
          track,
          playlist.type ?? '',
          view.onSetPlaylist,
          playlist.type === 'top' ? playlist.playcounts?.[track.id] : undefined,
          true,
          numbersTracks(playlist),
          index,
        )}
    >
    </lit-virtualizer>
  </div>
`;

/* An AdwStatusPage: an icon, a title and a line of description, centred in
   the page. While a playlist loads its icon is a spinner, or a progress bar
   below the title once the progress is known. */
const renderStatusPage = (
  icon: unknown,
  title: string,
  description: unknown,
  extra: unknown = nothing,
  className = '',
) =>
  html`<div class="status-page ${className}">
    ${icon === nothing ? nothing : html`<div class="status-icon">${icon}</div>`}
    <h3 class="status-title">${title}</h3>
    <p class="status-description">${description}</p>
    ${extra}
  </div>`;

/* Shows only when it takes a while (`.slow`): most playlists are there at
   once, and a spinner that comes and goes is a flicker. */
const renderLoading = (
  icon: unknown,
  title: string,
  description: string,
  extra?: unknown,
) => renderStatusPage(icon, title, description, extra, 'slow');

const renderStatus = (view: PlaylistsViewModel) => {
  if (!view.ready) {
    return renderLoading(
      html`<loading-indicator label="Loading"></loading-indicator>`,
      'Loading',
      'Reading your playlists',
    );
  }
  if (view.loading) {
    const percentage = view.newPlaylistLength
      ? Math.min(100, Math.round((view.newPlaylistLength / view.max) * 100))
      : 0;
    if (!percentage) {
      return renderLoading(
        html`<loading-indicator label="Loading playlist"></loading-indicator>`,
        'Loading playlist',
        'Gathering its tracks',
      );
    }
    return renderLoading(
      nothing,
      'Loading playlist',
      `${view.newPlaylistLength} of ${view.max} tracks`,
      html`<progress-line
        label="Loading playlist"
        value=${percentage}
      ></progress-line>`,
    );
  }
  if (view.playlist || view.showStartArtistSelection || view.source) {
    return nothing;
  }
  if (view.choseSource && view.sourcePending) {
    return renderLoading(
      html`<loading-indicator label="Loading"></loading-indicator>`,
      'Loading',
      'Waiting for its plugin',
    );
  }
  if (view.choseSource) {
    return renderStatusPage(
      playlistsIcon,
      'Not available',
      'The plugin for this playlist is off or not installed',
    );
  }
  return renderStatusPage(
    playlistsIcon,
    'No playlist chosen',
    'Choose a playlist to see its tracks and play them',
  );
};

export const renderPlaylists = (view: PlaylistsViewModel): TemplateResult => {
  const options = view.ready ? getPlaylistOptions(view) : [];
  const option = options.find(({ id }) => id === view.playlistId);
  return html`
    <div class="split-view undershoot">
      ${renderPlaylistSelector(view, options)}
      <section class="page">
        ${renderSource(view)}
        ${
          !view.playlist
            ? nothing
            : view.album
              ? html`${renderAlbumHeader(view.album, view.onReplayGain)}
                ${renderAlbumTracks(view.playlist, view.onSetPlaylist)}`
              : renderPlaylist(view, view.playlist, option)
        }
        ${view.showStartArtistSelection ? renderArtistSelector(view) : nothing}
        ${renderStatus(view)}
      </section>
    </div>
  `;
};
