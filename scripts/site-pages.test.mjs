import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { completeGuide, GUIDES } from './site-pages.mjs';

const read = path =>
  readFile(new URL(`../site-src/${path}`, import.meta.url), 'utf8');
const home = await read('index.html');

describe.each(GUIDES)('the %s guide', folder => {
  it('has an address, a breadcrumb and a title of its own', async () => {
    const page = completeGuide(
      await read(`${folder}/index.html`),
      home,
      folder,
    );
    expect(page).toContain(
      `<link rel="canonical" href="__SITE_URL__${folder}/" />`,
    );
    expect(page).toContain('"@type":"BreadcrumbList"');
    expect(page).not.toMatch(/shared:|page-name/);
    const title = page.match(/<title>(.*)<\/title>/)[1];
    const description = page.match(/name="description" content="(.*?)"/)[1];
    expect(title.length).toBeLessThanOrEqual(65);
    expect(description.length).toBeLessThanOrEqual(160);
    expect(page.match(/<h1/g)).toHaveLength(1);
  });

  it('links to the home page from the shared parts', async () => {
    const page = completeGuide(
      await read(`${folder}/index.html`),
      home,
      folder,
    );
    expect(page).toContain('<a class="brand" href="../"');
    expect(page).toContain('href="../#features"');
    for (const guide of GUIDES) expect(page).toContain(`href="../${guide}/"`);
    // the theme chosen on another page, before anything shows
    expect(page.indexOf('id="remember-theme"')).toBeGreaterThan(
      page.lastIndexOf('class="theme-radio"'),
    );
    // the menu marks this page, and only this one
    expect(page.match(/<a\b[^>]*aria-current="page"/g)).toEqual([
      expect.stringContaining(`href="../${folder}/"`),
    ]);
    // its own sections, and every icon it shows
    for (const [, id] of page.matchAll(/href="#([\w-]+)"/g)) {
      expect(page).toContain(`id="${id}"`);
    }
  });
});

it('says so when a guide asks for a part there is none of', () => {
  const guide =
    '<title>A</title><meta name="description" content="B" /><meta name="page-name" content="C" />';
  expect(() =>
    completeGuide(`${guide}<!-- shared:nothing -->`, home, 'a'),
  ).toThrow('No shared part nothing');
});
