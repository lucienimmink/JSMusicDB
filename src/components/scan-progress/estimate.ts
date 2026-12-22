import { LOCALE } from '../../utils/date';

/** A percentage the server reported, and when it arrived (ms). */
export interface ProgressSample {
  progress: number;
  at: number;
}

/** No estimate before the work has run this long, or moved this far. */
const MIN_ELAPSED = 5_000;
const MIN_PROGRESS = 1;

/**
 * Milliseconds left at the pace since `first`, the first percentage seen:
 * the app may open while the work already runs, so the pace is measured from
 * there, not from 0%. Undefined until there is enough to go on.
 */
export const estimateRemaining = (
  first: ProgressSample,
  latest: ProgressSample,
): number | undefined => {
  const elapsed = latest.at - first.at;
  const done = latest.progress - first.progress;
  if (elapsed < MIN_ELAPSED || done < MIN_PROGRESS) return undefined;
  const left = Math.max(0, 100 - latest.progress);
  return (elapsed / done) * left;
};

const MINUTES = new Intl.NumberFormat(LOCALE, {
  style: 'unit',
  unit: 'minute',
  unitDisplay: 'long',
});
const HOURS = new Intl.NumberFormat(LOCALE, {
  style: 'unit',
  unit: 'hour',
  unitDisplay: 'long',
  maximumFractionDigits: 1,
});

/** "About 3 minutes left", rounded as far as an estimate deserves. */
export const formatRemaining = (milliseconds: number): string => {
  const minutes = milliseconds / 60_000;
  if (minutes < 1) return 'Less than a minute left';
  if (minutes < 60) return `About ${MINUTES.format(Math.round(minutes))} left`;
  // half hours: a scan of hours is no more exact than that
  return `About ${HOURS.format(Math.round((minutes / 60) * 2) / 2)} left`;
};
