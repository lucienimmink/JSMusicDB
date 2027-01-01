export const LOCALE = 'en-GB';
const RELATIVE_TIME_FORMATTER = new Intl.RelativeTimeFormat(LOCALE, {
  numeric: 'auto',
});

/**
 * How many days ago it was on the calendar. Not in steps of 24 hours: a day on
 * which the clock changes has 23 or 25.
 */
const daysAgo = (time: number, now = Date.now()) => {
  const day = (at: number) =>
    Temporal.Instant.fromEpochMilliseconds(at)
      .toZonedDateTimeISO(Temporal.Now.timeZoneId())
      .toPlainDate();
  return day(now).since(day(time)).days;
};

export function getRelativeTime(
  time: number,
  options = { skipToday: false },
): string {
  // the clock of the service that heard it can be ahead
  const days = Math.max(daysAgo(time), 0);
  if (days === 0 && options.skipToday) return '';

  return RELATIVE_TIME_FORMATTER.format(-days, 'day');
}
