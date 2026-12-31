// Leaves the parts of music-metadata out of the build that read formats the app
// does not take (src/utils/drop/files.ts). It loads them only when a file needs
// them, but a worker is one file, so they would all be in it.

/** The classes that such a parser has, by the end of its path. */
const UNUSED = {
  'aiff/AiffParser.js': 'AIFFParser',
  'amr/AmrParser.js': 'AmrParser',
  'asf/AsfParser.js': 'AsfParser',
  'caf/CafParser.js': 'CafParser',
  'dsdiff/DsdiffParser.js': 'DsdiffParser',
  'dsf/DsfParser.js': 'DsfParser',
  'matroska/MatroskaParser.js': 'MatroskaParser',
  'musepack/MusepackParser.js': 'MusepackParser',
  'wavpack/WavPackParser.js': 'WavPackParser',
};

/** What takes the place of a module; undefined for one that stays. */
export const withoutUnused = id => {
  const [, path] = /\/music-metadata\/lib\/([^?]+)/.exec(id) ?? [];
  const name = path && UNUSED[path];
  return name
    ? `export class ${name} {
  constructor() {
    throw new Error('This audio format is not supported');
  }
}`
    : undefined;
};

export const UNUSED_PARSERS = UNUSED;

/** The Vite plugin, for the build of the workers. */
export const unusedAudioFormats = () => ({
  name: 'unused-audio-formats',
  apply: 'build',
  enforce: 'pre',
  load: id => withoutUnused(id.replaceAll('\\', '/')),
});
