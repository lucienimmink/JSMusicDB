import type { MusicDB, Track } from '../../components/musicdb';
import {
  isLocalTrack,
  type LocalArt,
  type LocalCue,
  type LocalTrack,
} from '../../components/musicdb/local';
import { ToastEvent } from '../../components/toast/toast-event';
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
  classify,
  dropName,
  extension,
  folderOf,
  naturalCompare,
  withoutExtension,
  type DropSource,
  type DroppedFile,
  type FileKind,
} from './files';
import { fillFromRelease, lookupRelease } from './lookup';
import { matchTracks } from './match';
import { cueSegments, parseCue, type CueSheet } from './playlist-files/cue';
import { decodePlaylistText } from './playlist-files/decode';
import { parseM3u } from './playlist-files/m3u';
import {
  CollectionPaths,
  resolveCueFile,
  resolveInCollection,
  resolveInDrop,
} from './playlist-files/resolve';
import type { FileTags } from './tag-fields';
import { artistName } from '../album-info';
import { eachLimited } from '../each-limited';
import { defaults, type DropDeps } from './drop-deps';
import {
  missingFiles,
  unitOrder,
  type CueUnit,
  type M3uUnit,
  type PlainUnit,
  type Unit,
} from './drop-units';
import { albumFields, pathLayer, sheetLayer } from './tag-layers';

export type { DropDeps } from './drop-deps';

/** How many files are read at the same time. */
const READ_AHEAD = 4;
/** Larger folders show their tracks in batches as they are read. */
const BATCH = 12;

const readText = async (dropped: DroppedFile) =>
  decodePlaylistText(await dropped.file.arrayBuffer(), dropped.file.name);

/** A key for a track that stays the same once it matched. */
const keyOf = (track: Track) =>
  isLocalTrack(track) ? track.local.key : track.id;

/**
 * Whether both are the same track of this drop: the lists copy tracks, but
 * not their files. The key alone is also that of an earlier drop of the same
 * folder, whose track may still be the one that played last.
 */
const isSame = (a: Track, b: Track) =>
  isLocalTrack(a) && isLocalTrack(b)
    ? a.local === b.local
    : keyOf(a) === keyOf(b);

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
  /** The track the player was last told to have ready, by its key. */
  private readied: string | undefined;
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
    this.planPlaylists();
    // read the playlist files: what they claim is not added again
    const claimed = new Set<DroppedFile>();
    for (const unit of [...this.units]) {
      if (unit.kind === 'cue') await this.claimForCue(unit, claimed);
      else if (unit.kind === 'm3u') await this.claimForM3u(unit, claimed);
    }
    this.planPlain(claimed);
    this.units.sort(unitOrder(this.source.folders));
  }

  /** Dropped loose, or a folder of a drop of files: not a folder of its own. */
  private isLoose(folder: string) {
    return !folder || this.source.folders.length === 0;
  }

  private isAudio(file: DroppedFile) {
    const kind = this.kind(file);
    return kind === 'playable' || kind === 'unplayable';
  }

  /** A unit for each cue sheet, and for each M3U file that may order its
   * folder. */
  private planPlaylists() {
    const byFolder = new Map<string, DroppedFile[]>();
    for (const file of this.source.files) {
      if (this.kind(file) !== 'playlist') continue;
      const folder = folderOf(file.path);
      byFolder.set(folder, [...(byFolder.get(folder) ?? []), file]);
    }
    for (const [folder, inFolder] of byFolder) {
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
      const usable = this.isLoose(folder)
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
  }

  /** A cue sheet claims the audio files it plays. */
  private async claimForCue(unit: CueUnit, claimed: Set<DroppedFile>) {
    unit.sheet = parseCue(await readText(unit.cue));
    for (const { name } of unit.sheet.files) {
      const found = resolveCueFile(name, unit.folder, this.source.files, file =>
        this.isAudio(file),
      );
      unit.audio.set(name, found);
      if (found) claimed.add(found);
    }
  }

  /**
   * An M3U file claims its entries, and in a folder of its own all of that
   * folder's audio: its order replaces the tags'. One whose entries are not
   * all in its folder is not used.
   */
  private async claimForM3u(unit: M3uUnit, claimed: Set<DroppedFile>) {
    const files = this.source.files;
    const parsed = parseM3u(await readText(unit.playlist));
    unit.name = parsed.name ?? withoutExtension(baseName(unit.playlist.path));
    unit.entries = parsed.entries;
    unit.found = parsed.entries.map(entry =>
      resolveInDrop(entry.location, entry.absolute, unit.folder, files),
    );
    const loose = this.isLoose(unit.folder);
    const inFolder = unit.found.every(
      found =>
        !!found &&
        !('id' in found) &&
        folderOf(found.path).startsWith(unit.folder),
    );
    if (!loose && !inFolder) {
      // its entries are not all in its folder: the tags order it
      this.units.splice(this.units.indexOf(unit), 1);
      return;
    }
    for (const found of unit.found) {
      if (found && !('id' in found)) claimed.add(found as DroppedFile);
    }
    if (loose) return;
    for (const file of files) {
      if (folderOf(file.path) === unit.folder && this.isAudio(file)) {
        claimed.add(file);
      }
    }
  }

  /** What no playlist file claimed: a unit per folder, its tags order it. */
  private planPlain(claimed: Set<DroppedFile>) {
    const plain = new Map<string, DroppedFile[]>();
    for (const file of this.source.files) {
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
    if (playing && playlist.tracks.some(track => isSame(track, playing))) {
      return keyOf(playing);
    }
    const track = playlist.tracks[playlist.index ?? 0];
    return track ? keyOf(track) : undefined;
  }

  /**
   * Whether the drop still waits as it was readied: nothing played, sought or
   * chosen yet. The files are read in any order, so until then it starts at
   * whichever track turns out to be the first.
   */
  private isUntouched(playlist: Playlist) {
    const { currentTrack, isShuffled } = this.deps.player;
    if (isShuffled || playlist.shuffledIndices) return false;
    const chosen = playlist.tracks[playlist.index ?? 0];
    if (!chosen || keyOf(chosen) !== this.readied) return false;
    // just after readying another track, the player can still name the last one
    const started =
      !!currentTrack?.isPlaying || (currentTrack?.position ?? 0) > 0;
    return !(
      started && playlist.tracks.some(track => isSame(track, currentTrack!))
    );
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
      this.readied = keyOf(tracks[0]);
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
    const first = tracks[0] && keyOf(tracks[0]);
    const untouched = !!first && this.isUntouched(playlist);
    const key = untouched ? first : this.currentKey();
    const moved = untouched && first !== this.readied;
    const added = tracks.filter(track => !playlist.tracks.includes(track));
    playlist.tracks = tracks;
    playlist.name = this.playlistNameFor(tracks);
    playlist.album = sharedAlbum(tracks);
    const index = tracks.findIndex(track => keyOf(track) === key);
    if (index !== -1 && !playlist.shuffledIndices) playlist.index = index;
    if (added.length) playlist.shuffledIndices = undefined;
    if (moved) this.readied = first;
    await setCurrentPlaylist(playlist);
    if (moved) this.deps.player.loadCurrentPlaylist();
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
          artist: artistName(album.artist),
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
    const { missing, total, handle } = missingFiles(this.units);
    if (!missing.length) return false;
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
