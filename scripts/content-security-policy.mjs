import { createHash } from 'node:crypto';

// This computer: a browser lets an https page use http there.
const LOCAL = 'http://localhost:* http://127.0.0.1:*';

/**
 * What the app at www.jsmusicdb.com may load, for its built page.
 *
 * Everyone has a server of their own, with its art and plugins, so any https
 * address may be used. What it stops is code that gets into the page itself: an
 * inline script or handler, eval, a data: script, a plugin object, or a <base>
 * or form that leads elsewhere. The page's own inline scripts are allowed by
 * their hash.
 */
export const contentSecurityPolicy = html => {
  // as a browser reads the tags: in any case, with attributes or spaces in them
  const scripts = html.matchAll(
    /<script\b([^>]*)>([\s\S]*?)<\/script\b[^>]*>/gi,
  );
  const hashes = [...scripts]
    .filter(([, attributes]) => !/\ssrc\s*=/i.test(attributes))
    .map(
      ([, , script]) =>
        `'sha256-${createHash('sha256').update(script).digest('base64')}'`,
    );
  return Object.entries({
    'default-src': "'self'",
    'script-src': `'self' https: ${LOCAL} ${hashes.join(' ')}`.trim(),
    // the views and plugins style their elements with style attributes
    'style-src': `'self' https: ${LOCAL} 'unsafe-inline'`,
    'img-src': `'self' https: ${LOCAL} data: blob:`,
    'font-src': `'self' https: ${LOCAL} data:`,
    'media-src': `'self' https: ${LOCAL} data: blob:`,
    'connect-src': `'self' https: wss: ${LOCAL} data: blob:`,
    'worker-src': "'self' blob:",
    'frame-src': "'none'",
    'object-src': "'none'",
    'base-uri': "'self'",
    'form-action': "'self'",
  })
    .map(([directive, sources]) => `${directive} ${sources}`)
    .join('; ');
};
