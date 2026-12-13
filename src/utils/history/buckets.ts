import { DAY, emptyClock, type HistoryPeriod } from './model';

/** Unix seconds of a local date. */
const seconds = (date: Date) => Math.floor(date.getTime() / 1000);

const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

/**
 * The bars of a Last.fm timeline, in local time, the last one up to now: a
 * day each for a week (7) or a month (30), a month each for a year (12), and
 * a year each since the account was made for all time.
 */
export const lastfmBuckets = (
  period: HistoryPeriod,
  now: Date,
  registered?: number,
): { from: number; to: number }[] => {
  const end = seconds(now);
  const ranges: { from: number; to: number }[] = [];
  if (period === 'week' || period === 'month') {
    const days = period === 'week' ? 7 : 30;
    const today = startOfDay(now);
    for (let i = days - 1; i >= 0; i--) {
      const from = new Date(today);
      from.setDate(today.getDate() - i);
      const to = new Date(from);
      to.setDate(from.getDate() + 1);
      ranges.push({ from: seconds(from), to: Math.min(seconds(to), end) });
    }
  } else if (period === 'year') {
    for (let i = 11; i >= 0; i--) {
      const from = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const to = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      ranges.push({ from: seconds(from), to: Math.min(seconds(to), end) });
    }
  } else {
    const first = registered
      ? new Date(registered * 1000).getFullYear()
      : now.getFullYear();
    for (let year = first; year <= now.getFullYear(); year++) {
      ranges.push({
        from: seconds(new Date(year, 0, 1)),
        to: Math.min(seconds(new Date(year + 1, 0, 1)), end),
      });
    }
  }
  return ranges;
};

/** How far back the Last.fm rankings go, in seconds; none for all time. */
export const lastfmSpan = (period: HistoryPeriod): number | undefined =>
  ({ week: 7 * DAY, month: 30 * DAY, year: 365 * DAY, all: undefined })[period];

/** The weekday of a date, Monday first. */
export const weekday = (date: Date) => (date.getDay() + 6) % 7;

/** Counts scrobbles (Unix seconds) per local weekday and hour. */
export const clockFromTimes = (times: number[]) => {
  const counts = emptyClock();
  for (const time of times) {
    const date = new Date(time * 1000);
    counts[weekday(date)][date.getHours()]++;
  }
  return counts;
};

const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

/**
 * ListenBrainz's daily activity, per weekday name and UTC hour, moved into
 * local time. Half-hour time zones are rounded to the hour.
 */
export const clockFromUTC = (
  activity: Record<string, { hour: number; listen_count: number }[]>,
  offsetMinutes: number,
) => {
  const counts = emptyClock();
  const shift = Math.round(-offsetMinutes / 60);
  WEEKDAYS.forEach((name, day) => {
    for (const { hour, listen_count } of activity[name] ?? []) {
      const local = day * 24 + hour + shift;
      const wrapped = (local + 7 * 24) % (7 * 24);
      counts[Math.floor(wrapped / 24)][wrapped % 24] += listen_count;
    }
  });
  return counts;
};
