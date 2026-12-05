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
