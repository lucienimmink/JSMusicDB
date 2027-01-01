import { css } from 'lit';

/** The pill around a time, for the skins that have one (`--play-times`). */
export const timePill = css`
  opacity: 1;
  padding-inline: 8px;
  background: var(--play-time-bg);
  color: var(--play-time-color);
  border-radius: var(--play-time-radius);
`;

/**
 * `.play-time`: where the music is and how long it takes, beside a seek bar in
 * the window of a plugin. As on Now playing, the skin has it in a pill or not.
 */
export default css`
  .play-time {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    opacity: var(--dim-opacity);
    @container style(--play-times: pill) {
      padding-block: 2px;
      /* on the plain background of a window it needs an edge */
      box-shadow: var(--card-shadow);
      ${timePill}
    }
  }
`;
