import { css } from 'lit';
import tag from './tag';

/* Where the audio comes from: a dropped file, as a tag. */
export default css`
  ${tag}
  .dropped-chip {
    margin-inline-start: 0.375rem;
  }
`;
