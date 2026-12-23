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

/** Where reading a cue sheet is: its file and track so far. */
interface Reading {
  sheet: CueSheet;
  file?: CueFile;
  track?: CueTrack;
  /** Data tracks are skipped, with what follows them. */
  skipping: boolean;
}

/** A line about the track or else the album: none for a data track. */
const trackOrAlbum = (
  reading: Reading,
  field: 'title' | 'performer',
  value: string,
) => {
  if (reading.skipping) return;
  if (reading.track) reading.track[field] = value;
  else reading.sheet[field] = value;
};

type Remark = (reading: Reading, remark: string) => void;

/** REM lines: what rippers add to a cue sheet. */
const REMARKS: Record<string, Remark> = {
  GENRE: ({ sheet }, remark) => (sheet.genre = remark),
  DATE: ({ sheet }, remark) => (sheet.date = remark),
  DISCID: ({ sheet }, remark) => (sheet.discId = remark),
  COMMENT: ({ sheet }, remark) => (sheet.comment = remark),
  REPLAYGAIN_ALBUM_GAIN: ({ sheet }, remark) =>
    (sheet.albumGain = gainOf(remark)),
  MUSICBRAINZ_ALBUMID: ({ sheet }, remark) => (sheet.releaseMbid = remark),
  REPLAYGAIN_TRACK_GAIN: ({ track }, remark) => {
    if (track) track.trackGain = gainOf(remark);
  },
  // some rippers name the hidden track this way
  TITLE: ({ track }, remark) => {
    if (track) track.title ??= remark;
  },
};

type Command = (reading: Reading, args: string[], value: string) => void;

/** The commands of a cue sheet that say something of its audio. A track's
 * lines go to the track being read, which is none for a data track. */
const COMMANDS: Record<string, Command> = {
  FILE: (reading, args) => {
    reading.file = { name: args[0] ?? '', type: args[1], tracks: [] };
    reading.sheet.files.push(reading.file);
    reading.track = undefined;
    reading.skipping = false;
  },
  TRACK: (reading, args) => {
    const { file } = reading;
    reading.skipping = (args[1] ?? '').toUpperCase() !== 'AUDIO';
    reading.track =
      reading.skipping || !file
        ? undefined
        : { number: Number(args[0]) || file.tracks.length + 1 };
    if (reading.track) file?.tracks.push(reading.track);
  },
  TITLE: (reading, _, value) => trackOrAlbum(reading, 'title', value),
  PERFORMER: (reading, _, value) => trackOrAlbum(reading, 'performer', value),
  SONGWRITER: ({ track }, _, value) => {
    if (track) track.songwriter = value;
  },
  ISRC: ({ track }, _, value) => {
    if (track) track.isrc = value;
  },
  CATALOG: ({ sheet }, _, value) => (sheet.catalog = value),
  INDEX: ({ track }, args) => {
    const time = cueTime(args[1] ?? '');
    if (!track || time === undefined) return;
    if (Number(args[0]) === 0) track.pregap = time;
    if (Number(args[0]) === 1) track.start = time;
  },
  REM: (reading, [key, ...rest]) =>
    REMARKS[key?.toUpperCase() ?? '']?.(reading, rest.join(' ')),
};

/** Reads a cue sheet: the album, and each file with its audio tracks. */
export const parseCue = (text: string): CueSheet => {
  const reading: Reading = { sheet: { files: [] }, skipping: false };
  for (const raw of lines(text)) {
    const line = raw.trim();
    if (!line) continue;
    const [command, ...args] = words(line);
    COMMANDS[command.toUpperCase()]?.(reading, args, args.join(' '));
  }
  return reading.sheet;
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
