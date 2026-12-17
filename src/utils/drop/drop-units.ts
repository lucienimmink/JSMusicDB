/**
 * The parts of a drop, each giving tracks in its own order: a folder's
 * files, a cue sheet with its audio files, or an M3U playlist.
 */
import type { Track } from '../../components/musicdb';
import { naturalCompare, type DroppedFile } from './files';
import type { CueSheet } from './playlist-files/cue';
import type { M3uEntry } from './playlist-files/m3u';

export interface PlainUnit {
  kind: 'plain';
  folder: string;
  files: DroppedFile[];
  tracks: Track[];
}
export interface CueUnit {
  kind: 'cue';
  folder: string;
  cue: DroppedFile;
  disc?: number;
  sheet?: CueSheet;
  /** Audio files by the FILE names of the cue sheet. */
  audio: Map<string, DroppedFile | undefined>;
  tracks: Track[];
}
export interface M3uUnit {
  kind: 'm3u';
  folder: string;
  playlist: DroppedFile;
  name?: string;
  entries: M3uEntry[];
  /** Each entry: a dropped file, a collection track, or missing. */
  found: (DroppedFile | Track | undefined)[];
  tracks: Track[];
}
export type Unit = PlainUnit | CueUnit | M3uUnit;

/** Each part of a drop: the first folder dropped first, by name inside it. */
export const unitOrder = (folders: string[]) => (a: Unit, b: Unit) => {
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

/**
 * The files the playlist files and cue sheets of a drop name that are not
 * there, of how many they name, and a file whose folder holds the missing
 * ones, to ask access to.
 */
export const missingFiles = (units: readonly Unit[]) => {
  const m3us = units.filter((unit): unit is M3uUnit => unit.kind === 'm3u');
  const cues = units.filter((unit): unit is CueUnit => unit.kind === 'cue');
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
  const total =
    m3us.reduce((sum, unit) => sum + unit.entries.length, 0) +
    cues.reduce((sum, unit) => sum + unit.audio.size, 0);
  const handle =
    m3us.find(unit => unit.found.includes(undefined))?.playlist.handle ??
    cues.find(unit => [...unit.audio.values()].includes(undefined))?.cue.handle;
  return { missing, total, handle };
};
