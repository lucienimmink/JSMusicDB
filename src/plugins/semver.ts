/**
 * Just enough of semantic versioning to check a plugin's `jsmusicdb` range
 * against the plugin API version: `^4.6`, `~4.6.1`, `>=4.6 <5`, `4.x`,
 * `4.6.0`, `*`, and alternatives joined by `||`. Pre-release tags are
 * ignored: a range either matches or it does not.
 */
type Version = [number, number, number];

const PART = /^(\d+|x|\*)$/i;

/** The parts of a version; missing or wildcard parts are undefined. */
const parse = (text: string): (number | undefined)[] | null => {
  const parts = text.replace(/^v/, '').split(/[-+]/)[0].split('.');
  if (parts.length > 3 || !parts.every(part => PART.test(part))) return null;
  return parts.map(part => (/^\d+$/.test(part) ? Number(part) : undefined));
};

const compare = (a: Version, b: Version) =>
  a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

const full = (parts: (number | undefined)[]): Version => [
  parts[0] ?? 0,
  parts[1] ?? 0,
  parts[2] ?? 0,
];

/** The lowest version that is not in a partial version: 4.6 → 4.7.0. */
const after = (parts: (number | undefined)[]): Version => {
  if (parts[0] === undefined) return [Infinity, 0, 0];
  if (parts[1] === undefined) return [parts[0] + 1, 0, 0];
  if (parts[2] === undefined) return [parts[0], parts[1] + 1, 0];
  return [parts[0], parts[1], parts[2] + 1];
};

/** One comparator, such as `^4.6` or `>=4.6.0`, as a test. */
const comparator = (text: string): ((version: Version) => boolean) | null => {
  const match = /^(\^|~|>=|<=|>|<|=)?\s*(.+)$/.exec(text);
  if (!match) return null;
  const [, operator = '', rest] = match;
  const parts = parse(rest);
  if (!parts) return null;
  const low = full(parts);
  switch (operator) {
    case '^': {
      // up to the next major, or the next minor for 0.x
      const high: Version =
        low[0] > 0 || parts[1] === undefined
          ? [low[0] + 1, 0, 0]
          : low[1] > 0 || parts[2] === undefined
            ? [0, low[1] + 1, 0]
            : [0, 0, low[2] + 1];
      return v => compare(v, low) >= 0 && compare(v, high) < 0;
    }
    case '~': {
      const high: Version =
        parts[1] === undefined ? [low[0] + 1, 0, 0] : [low[0], low[1] + 1, 0];
      return v => compare(v, low) >= 0 && compare(v, high) < 0;
    }
    case '>=':
      return v => compare(v, low) >= 0;
    case '>':
      return v => compare(v, after(parts)) >= 0;
    case '<':
      return v => compare(v, low) < 0;
    case '<=':
      return v => compare(v, after(parts)) < 0;
    default: {
      // an exact or partial version: 4.6.0, 4.6, 4.x, *
      const high = after(parts);
      return v => compare(v, low) >= 0 && compare(v, high) < 0;
    }
  }
};

/** Whether `version` is in `range`. An invalid range matches nothing. */
export function satisfies(version: string, range: string): boolean {
  const parts = parse(version);
  if (!parts || parts.some(part => part === undefined)) return false;
  const target = full(parts);
  return range.split('||').some(alternative => {
    const comparators = alternative
      .trim()
      // "> = 4.6" and ">= 4.6" both become one comparator
      .replace(/(\^|~|>=|<=|>|<|=)\s+/g, '$1')
      .split(/\s+/)
      .filter(Boolean);
    if (comparators.length === 0) return false;
    const tests = comparators.map(comparator);
    return tests.every(test => test?.(target) ?? false);
  });
}

/**
 * Whether `version` is higher than `other`. A release is higher than its own
 * pre-releases. A version that cannot be read is never higher.
 */
export function isNewer(version: string, other: string): boolean {
  const a = parse(version);
  const b = parse(other);
  if (!a || !b) return false;
  const order = compare(full(a), full(b));
  if (order !== 0) return order > 0;
  const tag = (text: string) => /-([^+]+)/.exec(text)?.[1];
  const [mine, theirs] = [tag(version), tag(other)];
  if (!theirs) return false;
  if (!mine) return true;
  return mine.localeCompare(theirs, 'en', { numeric: true }) > 0;
}
