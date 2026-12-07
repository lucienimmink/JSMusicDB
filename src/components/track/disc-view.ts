import { html, nothing } from 'lit';
import type { Track } from '../musicdb';

export const hasMoreDiscs = (track: Track | null | undefined) =>
  Object.keys(track?.album?.discs ?? {}).length > 1;

export const renderDisc = (track: Track | null | undefined) =>
  hasMoreDiscs(track)
    ? html`<span class="small muted">(${track?.disc})</span>`
    : nothing;
