import { LOCALE } from './date';

const ONE_HOUR = 60 * 60 * 1000;

const pad = (value: number) => String(value).padStart(2, '0');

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

export const formatDuration = (milliseconds: number): string => {
  const total = Math.max(0, milliseconds);
  return DURATION_FORMATTER.format({
    days: Math.floor(total / ONE_DAY),
    hours: Math.floor((total % ONE_DAY) / ONE_HOUR),
    minutes: Math.floor((total % ONE_HOUR) / ONE_MINUTE),
  });
};
