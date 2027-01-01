let announced: string | undefined;

/**
 * Tells a screen reader which track plays, once for each: not when it goes on
 * after a pause. Only in the window that is used, so it says nothing while
 * someone works elsewhere. A browser without ariaNotify() stays silent.
 */
export const announceTrack = ({
  id,
  title,
  credit,
}: {
  id: string;
  title: string;
  credit?: string;
}) => {
  if (id === announced) return;
  announced = id;
  if (!document.hasFocus()) return;
  document.ariaNotify?.(credit ? `${title}, ${credit}` : title);
};
