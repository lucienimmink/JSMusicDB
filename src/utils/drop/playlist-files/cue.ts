import { lines } from './decode';

/** CD frames: 75 a second. */
const FRAMES = 75;
/** Audio before track 1 that is longer than this is a hidden track. */
export const HIDDEN_TRACK_MIN = 2;

export interface CueTrack {
  number: number;
  title?: string;
  performer?: string;
  songwriter?: string;
  isrc?: string;
  trackGain?: number;
  /** INDEX 00 and INDEX 01, in seconds. */
  pregap?: number;
  start?: number;
}

export interface CueFile {
  name: string;
  type?: string;
  tracks: CueTrack[];
}

export interface CueSheet {
  performer?: string;
  title?: string;
  catalog?: string;
  genre?: string;
  date?: string;
  discId?: string;
  comment?: string;
  albumGain?: number;
  releaseMbid?: string;
  files: CueFile[];
}

/** `mm:ss:ff` in seconds. */
export const cueTime = (time: string) => {
  const [minutes, seconds, frames] = time.split(':').map(Number);
  if ([minutes, seconds, frames].some(part => !Number.isFinite(part))) {
    return undefined;
  }
  return minutes * 60 + seconds + frames / FRAMES;
};

/** The words of a cue line: quoted parts stay one word. */
const words = (line: string) =>
  [...line.matchAll(/"([^"]*)"|(\S+)/g)].map(
    ([, quoted, plain]) => quoted ?? plain,
  );

const gainOf = (value: string | undefined) => {
  const gain = parseFloat(value ?? '');
  return Number.isFinite(gain) ? gain : undefined;
};

/** Reads a cue sheet: the album, and each file with its audio tracks. */
export const parseCue = (text: string): CueSheet => {
  const sheet: CueSheet = { files: [] };
  let file: CueFile | undefined;
  let track: CueTrack | undefined;
  /** Data tracks are skipped, with what follows them. */
  let skipping = false;
  for (const raw of lines(text)) {
    const line = raw.trim();
    if (!line) continue;
    const [command, ...args] = words(line);
    const value = args.join(' ');
    switch (command.toUpperCase()) {
      case 'FILE':
        file = { name: args[0] ?? '', type: args[1], tracks: [] };
        sheet.files.push(file);
        track = undefined;
        skipping = false;
        break;
      case 'TRACK':
        skipping = (args[1] ?? '').toUpperCase() !== 'AUDIO';
        if (skipping || !file) {
          track = undefined;
          break;
        }
        track = { number: Number(args[0]) || file.tracks.length + 1 };
        file.tracks.push(track);
        break;
      case 'TITLE':
        if (skipping) break;
        if (track) track.title = value;
        else sheet.title = value;
        break;
      case 'PERFORMER':
        if (skipping) break;
        if (track) track.performer = value;
        else sheet.performer = value;
        break;
      case 'SONGWRITER':
        if (track && !skipping) track.songwriter = value;
        break;
      case 'ISRC':
        if (track && !skipping) track.isrc = value;
        break;
      case 'CATALOG':
        sheet.catalog = value;
        break;
      case 'INDEX': {
        if (!track || skipping) break;
        const time = cueTime(args[1] ?? '');
        if (time === undefined) break;
        if (Number(args[0]) === 0) track.pregap = time;
        if (Number(args[0]) === 1) track.start = time;
        break;
      }
      case 'REM': {
        const [key, ...rest] = args;
        const remark = rest.join(' ');
        switch (key?.toUpperCase()) {
          case 'GENRE':
            sheet.genre = remark;
            break;
          case 'DATE':
            sheet.date = remark;
            break;
          case 'DISCID':
            sheet.discId = remark;
            break;
          case 'COMMENT':
            sheet.comment = remark;
            break;
          case 'REPLAYGAIN_ALBUM_GAIN':
            sheet.albumGain = gainOf(remark);
            break;
          case 'MUSICBRAINZ_ALBUMID':
            sheet.releaseMbid = remark;
            break;
          case 'REPLAYGAIN_TRACK_GAIN':
            if (track && !skipping) track.trackGain = gainOf(remark);
            break;
          case 'TITLE':
            // some rippers name the hidden track this way
            if (track && !skipping) track.title ??= remark;
            break;
        }
        break;
      }
    }
  }
  return sheet;
};

export interface CueSegment {
  /** The cue sheet's FILE it plays part of. */
  file: string;
  track: CueTrack;
  /** 0 for the hidden track before track 1. */
  number: number;
  start: number;
  /** Until the end of the file when there is none. */
  end?: number;
  hidden?: boolean;
}

/**
 * The parts each track plays. A track starts at its INDEX 01 and ends at
 * the next track's INDEX 01 in the same file, so the gap before the next
 * track stays with it, as a CD player plays it. Audio before track 1 that
 * is longer than two seconds is track 0. A cue sheet with one file per
 * track plays each file whole.
 */
export const cueSegments = (sheet: CueSheet): CueSegment[] => {
  const segments: CueSegment[] = [];
  for (const file of sheet.files) {
    const tracks = file.tracks.filter(track => track.start !== undefined);
    tracks.forEach((track, index) => {
      if (
        index === 0 &&
        track.number !== 0 &&
        track.start! > HIDDEN_TRACK_MIN
      ) {
        segments.push({
          file: file.name,
          track: { number: 0 },
          number: 0,
          start: 0,
          end: track.start,
          hidden: true,
        });
      }
      const next = tracks[index + 1];
      segments.push({
        file: file.name,
        track,
        number: track.number,
        // a shorter gap before track 1 is silence, and stays out
        start: track.start!,
        end: next?.start,
      });
    });
  }
  return segments;
};
