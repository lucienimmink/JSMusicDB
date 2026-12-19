import { describe, expect, it } from 'vitest';
import {
  ALBUMS_BY_YEAR,
  browsePathFor,
  parentOf,
  redirectFor,
  topLevelView,
  viewFor,
} from './views';

describe('views', () => {
  it('knows the view of each top-level page', () => {
    expect(topLevelView('/')).toBe('home');
    expect(topLevelView('/artists')).toBe('artists');
    expect(topLevelView('/browse')).toBe('browse');
    expect(topLevelView('/browse/CURE/DISINTEGRATION')).toBe('browse');
    expect(topLevelView('/albums')).toBe('albums');
    expect(topLevelView(ALBUMS_BY_YEAR)).toBe('albums');
    expect(topLevelView('/playlists/current')).toBe('playlists');
  });

  it('has no view of its own for a pushed page', () => {
    for (const route of [
      '/letter/C',
      '/letter/C/artist/CURE',
      '/letter/C/artist/CURE/album/DISINTEGRATION',
      '/search/cure',
      '/playing',
    ]) {
      expect(topLevelView(route)).toBeNull();
    }
  });

  it('marks the view a pushed page was opened from', () => {
    expect(viewFor('/letter/C/artist/CURE', 'albums')).toBe('albums');
    expect(viewFor('/search/cure', 'playlists')).toBe('playlists');
    // a top-level page is always its own view
    expect(viewFor('/artists', 'albums')).toBe('artists');
    // opened by its address
    expect(viewFor('/letter/C/artist/CURE')).toBe('artists');
    expect(viewFor('/search/cure')).toBe('home');
  });

  it('goes one page up', () => {
    expect(parentOf('/letter/C/artist/CURE/album/DISINTEGRATION')).toBe(
      '/letter/C/artist/CURE',
    );
    expect(parentOf('/letter/C/artist/CURE')).toBe('/artists');
    expect(parentOf('/letter/C')).toBe('/artists');
    expect(parentOf('/search/cure')).toBe('/');
    expect(parentOf('/playing')).toBe('/');
  });

  it('puts plugin pages in the Plugins view', () => {
    expect(topLevelView('/plugins')).toBe('plugins');
    expect(topLevelView('/plugins/lyrics')).toBeNull();
    // pushed onto Plugins, wherever they were opened from
    expect(viewFor('/plugins/lyrics', 'albums')).toBe('plugins');
    expect(viewFor('/plugins/lyrics/big')).toBe('plugins');
    expect(parentOf('/plugins/lyrics')).toBe('/plugins');
    expect(parentOf('/plugins/lyrics/big')).toBe('/plugins');
  });

  it('finds an artist or album in the column browser', () => {
    expect(browsePathFor('/letter/C/artist/CURE')).toBe('/browse/CURE');
    expect(browsePathFor('/letter/C/artist/CURE/album/DISINTEGRATION')).toBe(
      '/browse/CURE/DISINTEGRATION',
    );
    expect(browsePathFor('/letter/C')).toBeNull();
    expect(browsePathFor('/albums')).toBeNull();
  });

  it('redirects the old addresses', () => {
    expect(redirectFor('/letters')).toBe('/artists');
    expect(redirectFor('/years')).toBe(ALBUMS_BY_YEAR);
    expect(redirectFor('/history')).toBe('/plugins/history');
    expect(redirectFor('/history/month')).toBe('/plugins/history/month');
    expect(redirectFor('/browse')).toBeNull();
    expect(redirectFor('/artists')).toBeNull();
  });
});
