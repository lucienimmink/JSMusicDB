import { symbolIcon } from './symbol';

export const heartIcon = symbolIcon(
  'heart',
  `<path d="M20.3 5.7a5 5 0 0 0-7.1 0L12 6.9l-1.2-1.2a5 5 0 0 0-7.1 7.1l1.2 1.2L12 21l7.1-7 1.2-1.2a5 5 0 0 0 0-7.1Z" />`,
);

export const lovedHeartIcon = symbolIcon(
  'loved',
  `<path d="M20.3 5.7a5 5 0 0 0-7.1 0L12 6.9l-1.2-1.2a5 5 0 0 0-7.1 7.1l1.2 1.2L12 21l7.1-7 1.2-1.2a5 5 0 0 0 0-7.1Z" fill="var(--loved-track-color)" stroke="none" />`,
  'var(--loved-track-color)',
);
