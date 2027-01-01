import { css } from 'lit';

/** Glass that floats over the art, as the player bar. */
export const floatingGlass = css`
  background: var(--panel-info-background);
  backdrop-filter: var(--panel-info-filter);
  border-radius: var(--radius-large);
  outline: 1px solid var(--headerbar-shade);
  box-shadow: var(--dialog-shadow);
`;

/**
 * `.player-glass`: the floating glass of the player bar, for the bar of a player
 * in the window of a plugin. Only with a skin that has frosted glass.
 */
export default css`
  @container style(--frosted-glass: 1) {
    .player-glass {
      ${floatingGlass}
    }
  }
`;
