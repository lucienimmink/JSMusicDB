// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { currentRoute, toAddress, toRoute } from './base-path';

afterEach(() => {
  vi.unstubAllEnvs();
  history.replaceState(null, '', '/');
});

describe('at the root', () => {
  it('leaves routes and addresses as they are', () => {
    expect(toAddress('/albums')).toBe('/albums');
    expect(toRoute('/albums')).toBe('/albums');
    expect(toRoute('/')).toBe('/');
  });
});

describe('in a folder', () => {
  const inFolder = () => vi.stubEnv('BASE_URL', '/app/');

  it.each([
    ['/', '/app/'],
    ['/albums', '/app/albums'],
    ['/letter/C/artist/X/album/Y?id=1', '/app/letter/C/artist/X/album/Y?id=1'],
    ['/apple', '/app/apple'],
    ['/app/albums', '/app/albums'],
    ['https://example.com/a', 'https://example.com/a'],
    ['//example.com/a', '//example.com/a'],
    ['?id=1', '?id=1'],
  ])('gives %s the address %s', (route, address) => {
    inFolder();
    expect(toAddress(route)).toBe(address);
  });

  it.each([
    ['/app/', '/'],
    ['/app', '/'],
    ['/app/albums', '/albums'],
    ['/', undefined],
    ['/albums', undefined],
    ['/apple', undefined],
  ])('takes %s for the route %s', (pathname, route) => {
    inFolder();
    expect(toRoute(pathname)).toBe(route);
  });

  it('knows the route the browser is at', () => {
    inFolder();
    history.replaceState(null, '', '/app/search/cure');
    expect(currentRoute()).toBe('/search/cure');
  });
});
