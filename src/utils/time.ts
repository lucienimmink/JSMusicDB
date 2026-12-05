import { LOCALE } from './date';

const ONE_HOUR = 60 * 60 * 1000;

const pad = (value: number) => String(value).padStart(2, '0');

/**
 * Formats a time in milliseconds as `mm:ss`, or as `HH:mm:ss` when the
 * reference duration (defaults to the time itself) is an hour or longer.
 * Pass the track's duration so every position on one track uses one format.
 */
export const formatClock = (
  milliseconds: number,
  duration = milliseconds,
): string => {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const clock = `${pad(minutes)}:${pad(seconds)}`;
  return duration >= ONE_HOUR ? `${pad(hours)}:${clock}` : clock;
};

const ONE_MINUTE = 60 * 1000;
const ONE_DAY = 24 * ONE_HOUR;
const DURATION_FORMATTER = new Intl.DurationFormat(LOCALE, { style: 'short' });

/**
 * Formats a length in milliseconds for reading, in days, hours and minutes
 * (e.g. `1 day, 2 hrs, 5 mins`); zero units are left out and anything under
 * a minute gives an empty string.
 */
export const formatDuration = (milliseconds: number): string => {
  const total = Math.max(0, milliseconds);
  return DURATION_FORMATTER.format({
    days: Math.floor(total / ONE_DAY),
    hours: Math.floor((total % ONE_DAY) / ONE_HOUR),
    minutes: Math.floor((total % ONE_HOUR) / ONE_MINUTE),
  });
};
