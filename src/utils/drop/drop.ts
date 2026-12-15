import musicdb, { type MusicDB, type Track } from '../../components/musicdb';
import {
  isLocalTrack,
  type LocalArt,
  type LocalCue,
  type LocalTrack,
} from '../../components/musicdb/local';
import { ToastEvent } from '../../components/toast/toast-event';
import {
  playerService,
  type PlayerService,
} from '../../services/player-service';
import { navigationService } from '../../services/navigation-service';
import { getJwt } from '../node-mp3stream';
import {
  getCurrentPlaylist,
  setCurrentPlaylist,
  setCurrentTime,
  type Playlist,
} from '../player';
import { embeddedArt } from './art';
import {
  createLocalTrack,
  DropAlbums,
  pickFolderArt,
  playlistName,
  sharedAlbum,
  sortTracks,
  type Layer,
} from './build';
import {
  baseName,
  canPlay,
  classify,
  dropName,
  extension,
  folderOf,
  naturalCompare,
  readHandles,
  withoutExtension,
  type DropSource,
  type DroppedFile,
  type FileKind,
} from './files';
import { fillFromRelease, lookupRelease } from './lookup';
import { matchTracks } from './match';
import { cueSegments, parseCue, type CueSheet } from './playlist-files/cue';
import { decodePlaylistText } from './playlist-files/decode';
import { parseM3u, type M3uEntry } from './playlist-files/m3u';
import {
  CollectionPaths,
  resolveCueFile,
  resolveInCollection,
  resolveInDrop,
} from './playlist-files/resolve';
import { tagsFromPath, type FileTags } from './tag-fields';
import { readTags } from './tags';

/** What a drop uses from the rest of the app; tests give their own. */
export interface DropDeps {
  readTags: (file: Blob, name: string) => Promise<FileTags>;
  /** The collection, when signed in and loaded; otherwise undefined. */
  collection: () => Promise<MusicDB | undefined>;
  canPlay: (type: string) => boolean;
  player: PlayerService;
  toast: (event: ToastEvent) => void;
  /** Whether to look up what the tags miss, online. */
  lookups: boolean;
  /** Shows the dropped playlist. */
  show: () => void;
  /** Asks for a folder, for playlist entries the drop does not have. */
  pickFolder?: (startIn?: FileSystemHandle) => Promise<DropSource | undefined>;
  /** Shows the entries of a playlist file that were not found. */
  details?: (heading: string, description: string, items: string[]) => void;
}

const pickFolder = async (startIn?: FileSystemHandle) => {
  if (!window.showDirectoryPicker) return undefined;
  try {
    const folder = await window.showDirectoryPicker({
      id: 'drop',
      mode: 'read',
      startIn,
    });
    return readHandles([folder]);
  } catch (error) {
    // the user closed the picker
    if (error instanceof DOMException && error.name === 'AbortError') {
      return undefined;
    }
    throw error;
  }
};

const defaults = (): DropDeps => ({
  readTags,
  collection: async () =>
    (await getJwt()) ? musicdb.catch(() => undefined) : undefined,
  canPlay,
  player: playerService,
  toast: event => window.dispatchEvent(event),
  lookups: true,
  show: () => navigationService.navigate('/playlists/current'),
  pickFolder,
  details: (heading, description, items) =>
    void import('../../components/drop/drop-details').then(module =>
      module.showDropDetails(heading, description, items),
    ),
});

/** How many files are read at the same time. */
const READ_AHEAD = 4;
/** Larger folders show their tracks in batches as they are read. */
const BATCH = 12;

/* ---------------------------------------------------------------------
   The parts of a drop, each giving tracks in its own order
   --------------------------------------------------------------------- */

interface PlainUnit {
  kind: 'plain';
  folder: string;
  files: DroppedFile[];
  tracks: Track[];
}
interface CueUnit {
  kind: 'cue';
  folder: string;
  cue: DroppedFile;
  disc?: number;
  sheet?: CueSheet;
  /** Audio files by the FILE names of the cue sheet. */
  audio: Map<string, DroppedFile | undefined>;
  tracks: Track[];
}
interface M3uUnit {
  kind: 'm3u';
  folder: string;
  playlist: DroppedFile;
  name?: string;
  entries: M3uEntry[];
  /** Each entry: a dropped file, a collection track, or missing. */
  found: (DroppedFile | Track | undefined)[];
  tracks: Track[];
}
type Unit = PlainUnit | CueUnit | M3uUnit;

/** Each part of a drop: the first folder dropped first, by name inside it. */
const unitOrder = (folders: string[]) => (a: Unit, b: Unit) => {
  const top = (unit: Unit) => {
    if (unit.kind === 'm3u' && !unit.folder) return -1;
    if (unit.kind === 'cue' && !unit.folder) return -1;
    const index = folders.indexOf(unit.folder.split('/')[0]);
    return index === -1 ? folders.length : index;
  };
  const kind = (unit: Unit) => (unit.kind === 'plain' ? 1 : 0);
  return (
    top(a) - top(b) ||
    naturalCompare(a.folder, b.folder) ||
    kind(a) - kind(b) ||
    (a.kind === 'cue' && b.kind === 'cue'
      ? naturalCompare(a.cue.path, b.cue.path)
      : 0)
  );
};

const readText = async (dropped: DroppedFile) =>
  decodePlaylistText(await dropped.file.arrayBuffer(), dropped.file.name);

/** Runs `work` on each item, a few at a time, in order of starting. */
const eachLimited = async <T>(
  items: T[],
  limit: number,
  work: (item: T, index: number) => Promise<void>,
) => {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      await work(items[index], index);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );
};

/** What the path says, where the tags have nothing. */
const pathLayer = (tags: FileTags, path: string): FileTags => {
  const fromPath = tagsFromPath(path);
  if (tags.artist || tags.albumArtist) {
    delete fromPath.artist;
    delete fromPath.albumArtist;
  }
  if (tags.album) delete fromPath.album;
  return fromPath;
};

/** The fields of an audio file that hold for every track of its cue sheet. */
const albumFields = (tags: FileTags): FileTags => ({
  albumArtist: tags.albumArtist ?? tags.artist,
  album: tags.album,
  year: tags.year,
  albumGain: tags.albumGain,
  releaseMbid: tags.releaseMbid,
  artistMbid: tags.artistMbid,
  genre: tags.genre,
  type: tags.type,
  bitrate: tags.bitrate,
  samplerate: tags.samplerate,
  channels: tags.channels,
  bitsPerSample: tags.bitsPerSample,
  duration: tags.duration,
});

const sheetLayer = (
  sheet: CueSheet,
  segment: ReturnType<typeof cueSegments>[number],
  disc?: number,
): FileTags => ({
  title: segment.hidden
    ? (segment.track.title ?? 'Hidden track')
    : segment.track.title,
  artist: segment.track.performer ?? sheet.performer,
  albumArtist: sheet.performer,
  album: sheet.title,
  year: Number(sheet.date?.match(/\d{4}/)?.[0]) || undefined,
  disc,
  number: segment.number,
  trackGain: segment.track.trackGain,
  albumGain: sheet.albumGain,
  releaseMbid: sheet.releaseMbid,
  genre: sheet.genre,
});

/** A key for a track that stays the same once it matched. */
const keyOf = (track: Track) =>
  isLocalTrack(track) ? track.local.key : track.id;

/**
 * A drop, from the files to the playlist that plays them: it orders the
 * files, reads their tags, shows the playlist (ready, not playing) once the first track is
 * ready, and adds the rest as they are read. Then it matches the tracks to
 * the collection and looks up what is missing, and the playlist shows that
 * as it arrives.
 */
class Drop {
  private readonly albums = new DropAlbums();
  private readonly kinds = new Map<DroppedFile, FileKind>();
  private readonly tags = new Map<DroppedFile, Promise<FileTags>>();
  private readonly folderArt = new Map<string, LocalArt | undefined>();
  private readonly albumArt = new Map<unknown, LocalArt>();
  private readonly units: Unit[] = [];
  private playlist: Playlist | undefined;
  private mdb: Promise<MusicDB | undefined> | undefined;
  private enriching: Promise<void> = Promise.resolve();
  private stopped = false;
  private skipped = 0;

  constructor(
    private readonly source: DropSource,
    private readonly deps: DropDeps,
    private readonly isCurrent: () => boolean,
  ) {}

  private get name() {
    return dropName(this.source);
  }

  private kind(file: DroppedFile) {
    let kind = this.kinds.get(file);
    if (!kind) {
      kind = classify(file.file, this.deps.canPlay);
      this.kinds.set(file, kind);
    }
    return kind;
  }

  private collection() {
    this.mdb ??= this.deps.collection().catch(() => undefined);
    return this.mdb;
  }

  private readTags(file: DroppedFile) {
    let tags = this.tags.get(file);
    if (!tags) {
      tags = this.deps.readTags(file.file, file.file.name).catch(error => {
        console.warn(`Unable to read the tags of ${file.path}:`, error);
        return {};
      });
      this.tags.set(file, tags);
    }
    return tags;
  }

  /** The art in a folder: the cover, else the largest image. */
  private artIn(folder: string) {
    if (!this.folderArt.has(folder)) {
      const images = this.source.files.filter(
        file => this.kind(file) === 'art' && folderOf(file.path) === folder,
      );
      const picked = pickFolderArt(images);
      this.folderArt.set(
        folder,
        picked ? { file: picked.file, handle: picked.handle } : undefined,
      );
    }
    return this.folderArt.get(folder);
  }

  /** Art in the folder first, then the picture in the tags. */
  private artFor(folder: string, tags: FileTags, albumKey: string) {
    const inFolder = this.artIn(folder);
    if (inFolder) return inFolder;
    let art = this.albumArt.get(albumKey);
    if (!art && tags.picture) {
      art = embeddedArt(tags.picture);
      this.albumArt.set(albumKey, art);
    }
    return art;
  }

  private plainTrack(file: DroppedFile, tags: FileTags) {
    const folder = folderOf(file.path);
    const layers: Layer[] = [
      ['tag', tags],
      ['path', pathLayer(tags, file.path)],
    ];
    const albumKey = [folder, tags.albumArtist ?? tags.artist, tags.album].join(
      '\u0000',
    );
    return createLocalTrack(
      {
        key: file.path,
        entry: file,
        layers,
        art: this.artFor(folder, tags, albumKey),
      },
      this.albums,
    );
  }

  private cueTracks(
    sheet: CueSheet,
    audio: (name: string) => DroppedFile | undefined,
    fileTags: (file: DroppedFile) => FileTags,
    folder: string,
    keyBase: string,
    disc: number | undefined,
    cue: LocalCue,
  ) {
    const tracks: Track[] = [];
    for (const segment of cueSegments(sheet)) {
      const file = audio(segment.file);
      if (!file) continue;
      const tags = fileTags(file);
      const own = albumFields(tags);
      const end =
        segment.end ??
        (tags.duration !== undefined ? tags.duration : undefined);
      tracks.push(
        createLocalTrack(
          {
            key: `${keyBase}#${segment.file}#${segment.number}`,
            entry: file,
            layers: [
              ['cue', sheetLayer(sheet, segment, disc)],
              ['tag', own],
            ],
            folder,
            segment: { start: segment.start, end },
            hidden: segment.hidden,
            art: this.artFor(folder, tags, `${keyBase}`),
            cue,
          },
          this.albums,
        ),
      );
    }
    return tracks;
  }

  /* ----- planning ----- */

  /**
   * Splits the drop into its parts, by the order rules: a playlist file on
   * its own is always used; a cue sheet claims its files; a folder's only
   * M3U file orders it when its entries are all in it; several are not used.
   */
  private async plan() {
    const files = this.source.files;
    const playlists = files.filter(file => this.kind(file) === 'playlist');
    const claimed = new Set<DroppedFile>();
    const byFolder = new Map<string, DroppedFile[]>();
    for (const file of playlists) {
      const folder = folderOf(file.path);
      byFolder.set(folder, [...(byFolder.get(folder) ?? []), file]);
    }
    const audio = (file: DroppedFile) => {
      const kind = this.kind(file);
      return kind === 'playable' || kind === 'unplayable';
    };
    for (const [folder, inFolder] of byFolder) {
      const loose = !folder || this.source.folders.length === 0;
      const cues = inFolder
        .filter(file => extension(file.path) === 'cue')
        .sort((a, b) => naturalCompare(a.path, b.path));
      const m3us = inFolder.filter(file => extension(file.path) !== 'cue');
      cues.forEach((cue, index) => {
        this.units.push({
          kind: 'cue',
          folder,
          cue,
          disc: cues.length > 1 ? index + 1 : undefined,
          audio: new Map(),
          tracks: [],
        });
      });
      const usable = loose
        ? m3us
        : m3us.length === 1 && !cues.length
          ? m3us
          : [];
      for (const playlist of usable) {
        this.units.push({
          kind: 'm3u',
          folder,
          playlist,
          entries: [],
          found: [],
          tracks: [],
        });
      }
    }
    // read the playlist files: what they claim is not added again
    for (const unit of [...this.units]) {
      if (unit.kind === 'cue') {
        unit.sheet = parseCue(await readText(unit.cue));
        for (const { name } of unit.sheet.files) {
          const found = resolveCueFile(name, unit.folder, files, audio);
          unit.audio.set(name, found);
          if (found) claimed.add(found);
        }
      } else if (unit.kind === 'm3u') {
        const parsed = parseM3u(await readText(unit.playlist));
        unit.name =
          parsed.name ?? withoutExtension(baseName(unit.playlist.path));
        unit.entries = parsed.entries;
        unit.found = parsed.entries.map(entry =>
          resolveInDrop(entry.location, entry.absolute, unit.folder, files),
        );
        const loose = !unit.folder || this.source.folders.length === 0;
        const inFolder = unit.found.every(
          found =>
            !!found &&
            !('id' in found) &&
            folderOf(found.path).startsWith(unit.folder),
        );
        if (!loose && !inFolder) {
          // its entries are not all in its folder: the tags order it
          this.units.splice(this.units.indexOf(unit), 1);
          continue;
        }
        for (const found of unit.found) {
          if (found && !('id' in found)) claimed.add(found as DroppedFile);
        }
        if (!loose) {
          // the M3U order replaces the tag order: the rest is left out
          for (const file of files) {
            if (folderOf(file.path) === unit.folder && audio(file)) {
              claimed.add(file);
            }
          }
        }
      }
    }
    const plain = new Map<string, DroppedFile[]>();
    for (const file of files) {
      const kind = this.kind(file);
      if (kind === 'unplayable' && !claimed.has(file)) this.skipped++;
      if (kind !== 'playable' || claimed.has(file)) continue;
      const folder = folderOf(file.path);
      plain.set(folder, [...(plain.get(folder) ?? []), file]);
    }
    for (const [folder, inFolder] of plain) {
      this.units.push({
        kind: 'plain',
        folder,
        files: inFolder.sort((a, b) => naturalCompare(a.path, b.path)),
        tracks: [],
      });
    }
    this.units.sort(unitOrder(this.source.folders));
  }

  /* ----- reading ----- */

  private async readPlain(unit: PlainUnit) {
    const built = new Map<DroppedFile, Track[]>();
    let sinceUpdate = 0;
    const show = async () => {
      unit.tracks = sortTracks(
        unit.files.flatMap(file => built.get(file) ?? []),
        this.source.folders,
      );
      await this.update();
    };
    await eachLimited(unit.files, READ_AHEAD, async file => {
      const tags = await this.readTags(file);
      if (this.stopped) return;
      if (tags.cuesheet) {
        // a FLAC with its cue sheet inside: a cue sheet of its own file
        const sheet = parseCue(tags.cuesheet);
        const tracks = this.cueTracks(
          sheet,
          () => file,
          () => tags,
          folderOf(file.path),
          file.path,
          undefined,
          {},
        );
        built.set(file, tracks.length ? tracks : [this.plainTrack(file, tags)]);
      } else {
        built.set(file, [this.plainTrack(file, tags)]);
      }
      sinceUpdate++;
      if (!this.playlist || sinceUpdate >= BATCH) {
        sinceUpdate = 0;
        await show();
      }
    });
    await show();
  }

  private async readCue(unit: CueUnit) {
    const sheet = unit.sheet;
    if (!sheet) return;
    const tags = new Map<DroppedFile, FileTags>();
    for (const file of unit.audio.values()) {
      if (file && !tags.has(file)) tags.set(file, await this.readTags(file));
    }
    unit.tracks = this.cueTracks(
      sheet,
      name => {
        const file = unit.audio.get(name);
        return file && this.kind(file) === 'playable' ? file : undefined;
      },
      file => tags.get(file) ?? {},
      unit.folder,
      unit.cue.path,
      unit.disc,
      { path: unit.cue.path, file: unit.cue.file, handle: unit.cue.handle },
    );
    await this.update();
  }

  private async readM3u(unit: M3uUnit) {
    if (unit.found.some(found => !found)) {
      const mdb = await this.collection();
      if (mdb) {
        const paths = new CollectionPaths(mdb);
        unit.found = unit.found.map(
          (found, index) =>
            found ?? resolveInCollection(mdb, paths, unit.entries[index]),
        );
      }
    }
    await this.buildM3u(unit);
  }

  private async buildM3u(unit: M3uUnit) {
    const tracks: Track[] = [];
    for (const found of unit.found) {
      if (!found) continue;
      if ('id' in found) {
        tracks.push(found);
        continue;
      }
      if (this.kind(found) !== 'playable') continue;
      tracks.push(this.plainTrack(found, await this.readTags(found)));
    }
    unit.tracks = tracks;
    await this.update();
  }

  /* ----- the playlist ----- */

  private compose() {
    return this.units.flatMap(unit => unit.tracks);
  }

  /** The track the player is on, to keep it there as tracks are added. */
  private currentKey() {
    const playing = this.deps.player.currentTrack;
    const playlist = this.playlist;
    if (!playlist) return undefined;
    if (
      playing &&
      playlist.tracks.some(track => keyOf(track) === keyOf(playing))
    ) {
      return keyOf(playing);
    }
    const track = playlist.tracks[playlist.index ?? 0];
    return track ? keyOf(track) : undefined;
  }

  private playlistNameFor(tracks: Track[]) {
    const m3us = this.units.filter(unit => unit.kind === 'm3u');
    if (m3us.length === 1 && this.units.length === 1) {
      return (m3us[0] as M3uUnit).name ?? this.name;
    }
    return playlistName(tracks, this.source.folders, this.name);
  }

  /** Shows the tracks read so far; the first time, readies them on their playlist's page. */
  private async update() {
    if (this.stopped) return;
    const tracks = this.compose();
    if (!tracks.length) return;
    if (!this.playlist) {
      if (!this.isCurrent()) return this.stop();
      this.playlist = {
        name: this.playlistNameFor(tracks),
        type: 'dropped',
        tracks,
        index: 0,
        album: sharedAlbum(tracks),
        dropped: {},
      };
      await setCurrentPlaylist(this.playlist);
      await setCurrentTime(0);
      // what played stops; the drop waits for Play, on its playlist's page
      this.deps.player.loadCurrentPlaylist();
      this.deps.player.playlistLoaded();
      this.deps.show();
      this.enrich(tracks);
      return;
    }
    await this.refresh(tracks);
  }

  private async refresh(tracks = this.compose()) {
    const playlist = this.playlist;
    if (!playlist || this.stopped) return;
    if (!this.isCurrent() || (await getCurrentPlaylist()) !== playlist) {
      return this.stop();
    }
    const key = this.currentKey();
    const added = tracks.filter(track => !playlist.tracks.includes(track));
    playlist.tracks = tracks;
    playlist.name = this.playlistNameFor(tracks);
    playlist.album = sharedAlbum(tracks);
    const index = tracks.findIndex(track => keyOf(track) === key);
    if (index !== -1 && !playlist.shuffledIndices) playlist.index = index;
    if (added.length) playlist.shuffledIndices = undefined;
    await setCurrentPlaylist(playlist);
    this.deps.player.playlistLoaded();
    this.deps.player.trackDetailsChanged();
    if (added.length) this.enrich(added);
  }

  private stop() {
    this.stopped = true;
  }

  /**
   * Matches tracks to the collection, and looks up what the rest miss,
   * one album at a time. A lookup never delays playing.
   */
  private enrich(tracks: Track[]) {
    const local = tracks.filter(
      (track): track is LocalTrack =>
        isLocalTrack(track) && !track.local.hidden,
    );
    if (!local.length) return;
    this.enriching = this.enriching.then(async () => {
      if (this.stopped) return;
      const mdb = await this.collection();
      if (mdb && matchTracks(mdb, local).length) await this.refresh();
      if (!this.deps.lookups) return;
      const albums = new Map<unknown, LocalTrack[]>();
      for (const track of local) {
        if (track.local.match) continue;
        albums.set(track.album, [...(albums.get(track.album) ?? []), track]);
      }
      for (const [, inAlbum] of albums) {
        if (this.stopped) return;
        const { album } = inAlbum[0];
        const release = await lookupRelease({
          artist: album.artist.albumArtist || album.artist.name,
          name: album.name,
          mbid: album.mbid || undefined,
        });
        if (!release || this.stopped) continue;
        let changed = false;
        for (const track of inAlbum) {
          changed = fillFromRelease(track, release) || changed;
        }
        if (!changed) continue;
        for (const unit of this.units) {
          if (unit.kind === 'plain') {
            unit.tracks = sortTracks(unit.tracks, this.source.folders);
          }
        }
        await this.refresh();
      }
    });
    this.enriching.catch(error =>
      console.error('Unable to complete the drop:', error),
    );
  }

  /* ----- messages ----- */

  private skippedToast() {
    if (!this.skipped) return undefined;
    return this.skipped === 1
      ? "1 file skipped: this browser can't play it."
      : `${this.skipped} files skipped: this browser can't play them.`;
  }

  private missingToast() {
    const m3us = this.units.filter(
      (unit): unit is M3uUnit => unit.kind === 'm3u',
    );
    const cues = this.units.filter(
      (unit): unit is CueUnit => unit.kind === 'cue',
    );
    const missing = [
      ...m3us.flatMap(unit =>
        unit.entries
          .filter((_, index) => !unit.found[index])
          .map(entry => entry.location),
      ),
      ...cues.flatMap(unit =>
        [...unit.audio]
          .filter(([, file]) => !file)
          .map(([name]) => `${unit.folder ? `${unit.folder}/` : ''}${name}`),
      ),
    ];
    if (!missing.length) return false;
    const total =
      m3us.reduce((sum, unit) => sum + unit.entries.length, 0) +
      cues.reduce((sum, unit) => sum + unit.audio.size, 0);
    const handle =
      m3us.find(unit => unit.found.includes(undefined))?.playlist.handle ??
      cues.find(unit => [...unit.audio.values()].includes(undefined))?.cue
        .handle;
    const actions = [];
    if (handle && this.deps.pickFolder) {
      actions.push({
        label: 'Allow access to the folder',
        run: () => this.allowFolder(handle),
      });
    }
    if (this.deps.details) {
      actions.push({
        label: 'Details',
        run: () =>
          this.deps.details!(
            'Files not found',
            'These files are not in what was dropped, or in your collection.',
            missing,
          ),
      });
    }
    this.deps.toast(
      new ToastEvent(`${total - missing.length} of ${total} tracks found`, {
        actions,
      }),
    );
    return true;
  }

  /**
   * The folder a playlist file's entries are in, chosen by the user: the
   * entries still missing are found in it, as in the drop.
   */
  private async allowFolder(startIn: FileSystemHandle) {
    const picked = await this.deps.pickFolder?.(startIn);
    if (!picked?.files.length || this.stopped) return;
    const files = [...this.source.files, ...picked.files];
    const root = picked.folders[0] ?? '';
    for (const file of picked.files) this.source.files.push(file);
    const audio = (file: DroppedFile) => this.kind(file) === 'playable';
    for (const unit of this.units) {
      if (unit.kind === 'm3u') {
        unit.found = unit.found.map(
          (found, index) =>
            found ??
            resolveInDrop(
              unit.entries[index].location,
              unit.entries[index].absolute,
              root,
              files,
            ),
        );
        await this.buildM3u(unit);
      } else if (unit.kind === 'cue') {
        for (const [name, found] of unit.audio) {
          if (!found)
            unit.audio.set(name, resolveCueFile(name, root, files, audio));
        }
        await this.readCue(unit);
      }
    }
    if (!this.playlist) await this.update();
    else await this.refresh();
    this.missingToast();
  }

  async run() {
    await this.plan();
    for (const unit of this.units) {
      if (this.stopped) return;
      if (unit.kind === 'plain') await this.readPlain(unit);
      else if (unit.kind === 'cue') await this.readCue(unit);
      else await this.readM3u(unit);
    }
    if (this.stopped) return;
    if (!this.playlist) {
      if (!this.missingToast()) {
        this.deps.toast(new ToastEvent(`Nothing to play in “${this.name}”`));
      }
      return;
    }
    if (this.missingToast()) return;
    const skipped = this.skippedToast();
    if (skipped) this.deps.toast(new ToastEvent(skipped));
  }
}

let latest = 0;

/**
 * Plays what was dropped, opened or launched with: one file plays on its
 * own; folders and several files become one playlist, which replaces the
 * current playlist; playlist files become playlists too. When there is
 * nothing to play, the current playlist stays as it is.
 */
export const playDrop = async (
  source: DropSource,
  options: Partial<DropDeps> = {},
) => {
  const run = ++latest;
  const drop = new Drop(
    source,
    { ...defaults(), ...options },
    () => run === latest,
  );
  await drop.run();
};
