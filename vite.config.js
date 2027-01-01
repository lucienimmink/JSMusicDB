import process from 'node:process';
import { defineConfig } from 'vite';
import version from 'vite-plugin-package-version';
import { VitePWA } from 'vite-plugin-pwa';
import { minifyCssTemplates } from './scripts/minify-css-templates.mjs';
import { recentChangelog } from './scripts/recent-changelog.mjs';
import { reportStartSize } from './scripts/start-size.mjs';
import { unusedAudioFormats } from './scripts/unused-audio-formats.mjs';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Where the app lives on its server: the root, or a folder, such as /app/ on
  // www.jsmusicdb.com (scripts/build-deploy.mjs)
  const base = process.env.APP_BASE || '/';
  return {
    base,
    // when this version was built, for Preferences › About › Troubleshooting
    define: {
      'import.meta.env.BUILD_TIME': JSON.stringify(new Date().toISOString()),
    },
    server: {
      watch: {
        ignored: ['**/.screenshots-profile/**'],
      },
    },
    build: {
      target: 'esnext',
      entry: 'index.html',
      // Emit .map files referenced by a sourceMappingURL comment. Browsers only
      // download them when DevTools is open, so regular visitors never do.
      sourcemap: true,
    },
    worker: {
      plugins: () => [unusedAudioFormats()],
    },
    plugins: [
      {
        name: 'upgrade-insecure-requests',
        transformIndexHtml: {
          order: 'pre',
          handler(html) {
            if (mode === 'development') return html;
            return html.replace(
              '<head>',
              '<head>\n    <meta http-equiv="Content-Security-Policy" content="upgrade-insecure-requests" />',
            );
          },
        },
      },
      minifyCssTemplates(),
      recentChangelog(),
      reportStartSize(),
      version(),
      VitePWA({
        devOptions: {
          enabled: mode === 'development',
        },
        // A new service worker installs in the background and then waits.
        // src/utils/pwa-update.ts registers it and activates it (SKIP_WAITING
        // + reload) only when no music is playing, or when the user clicks
        // "Update now". 'autoUpdate' would need injectRegister to take effect
        // and would activate the new worker under a page that is still playing.
        registerType: 'prompt',
        injectRegister: false,
        manifest: {
          name: 'JSMusicDB',
          short_name: 'JSDB',
          lang: 'en-US',
          start_url: base,
          // the same wherever the app lives, so an installed app stays the same
          // app: resolved against the origin of start_url
          id: '/',
          display: 'standalone',
          theme_color: '#1a5fb4',
          background_color: '#222226',
          orientation: 'portrait-primary',
          description: 'Browse and play your music collection',
          display_override: ['window-controls-overlay'],
          launch_handler: {
            client_mode: 'focus-existing',
          },
          // opening audio and playlist files from the operating system plays
          // them, as dropping them does (src/utils/launch-queue.ts)
          file_handlers: [
            {
              action: base,
              accept: {
                'audio/mpeg': ['.mp3'],
                'audio/flac': ['.flac'],
                'audio/mp4': ['.m4a', '.mp4'],
                'audio/aac': ['.aac'],
                'audio/ogg': ['.ogg', '.oga', '.opus'],
                'audio/x-mpegurl': ['.m3u', '.m3u8'],
                'application/x-cue': ['.cue'],
              },
            },
          ],
          shortcuts: [
            {
              name: 'Previous track',
              url: `${base}?nav=prev`,
              description: 'Previous track in playlist',
              icons: [
                {
                  src: 'assets/shortcut_previous.png',
                  sizes: '96x96',
                },
              ],
            },
            {
              name: 'Play or Pause',
              url: `${base}?nav=playpause`,
              description: 'Play or pause current track',
              icons: [
                {
                  src: 'assets/shortcut_playpause.png',
                  sizes: '96x96',
                },
              ],
            },
            {
              name: 'Next track',
              url: `${base}?nav=next`,
              description: 'Next track in playlist',
              icons: [
                {
                  src: 'assets/shortcut_next.png',
                  sizes: '96x96',
                },
              ],
            },
          ],
          dir: 'ltr',
          scope: base,
          icons: [
            {
              src: 'assets/icons/v2/android-chrome-48x48.png',
              sizes: '48x48',
            },
            {
              src: 'assets/icons/v2/android-chrome-72x72.png',
              sizes: '72x72',
            },
            {
              src: 'assets/icons/v2/android-chrome-96x96.png',
              sizes: '96x96',
            },
            {
              src: 'assets/icons/v2/android-chrome-144x144.png',
              sizes: '144x144',
            },
            {
              src: 'assets/icons/v2/android-chrome-192x192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: 'assets/icons/v2/android-chrome-512x512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: 'assets/icons/v2/android-chrome-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'assets/icons/v2/maskable_icon.png',
              sizes: '256x256',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          categories: ['entertainment', 'music'],
          screenshots: [
            {
              src: 'assets/screenshot-home-light.webp',
              sizes: '1920x1040',
              type: 'image/webp',
              form_factor: 'wide',
              label:
                'Home with recently listened tracks and recently added albums',
            },
            {
              src: 'assets/screenshot-album-dark.webp',
              sizes: '1920x1040',
              type: 'image/webp',
              form_factor: 'wide',
              label: 'Album details in dark mode',
            },
            {
              src: 'assets/screenshot-playing-light.webp',
              sizes: '1920x1040',
              type: 'image/webp',
              form_factor: 'wide',
              label: 'Now playing with a spectrum analyzer',
            },
            {
              src: 'assets/screenshot-playing-led-dark.webp',
              sizes: '1920x1040',
              type: 'image/webp',
              form_factor: 'wide',
              label: 'Now playing with classic LEDs in dark mode',
            },
            {
              src: 'assets/screenshot-album-art-dark.webp',
              sizes: '1920x1040',
              type: 'image/webp',
              form_factor: 'wide',
              label: 'Now playing in the album art view in dark mode',
            },
            {
              src: 'assets/screenshot-letter-light.webp',
              sizes: '1920x1040',
              type: 'image/webp',
              form_factor: 'wide',
              label: 'All artists starting with the same letter',
            },
            {
              src: 'assets/screenshot-update-light.webp',
              sizes: '1920x1040',
              type: 'image/webp',
              form_factor: 'wide',
              label: 'Preferences announcing a new version, ready to restart',
            },
            {
              src: 'assets/screenshot-login-light.webp',
              sizes: '1920x1040',
              type: 'image/webp',
              form_factor: 'wide',
              label: 'Sign in to your own node-mp3stream server',
            },
            {
              src: 'assets/screenshot-home-light-xs.webp',
              sizes: '824x1830',
              type: 'image/webp',
              form_factor: 'narrow',
              label: 'Home with recently listened tracks',
            },
            {
              src: 'assets/screenshot-playing-light-xs.webp',
              sizes: '824x1830',
              type: 'image/webp',
              form_factor: 'narrow',
              label: 'Now playing with a spectrum analyzer',
            },
            {
              src: 'assets/screenshot-album-dark-xs.webp',
              sizes: '824x1830',
              type: 'image/webp',
              form_factor: 'narrow',
              label: 'Album details in dark mode',
            },
            {
              src: 'assets/screenshot-album-art-light-xs.webp',
              sizes: '824x1830',
              type: 'image/webp',
              form_factor: 'narrow',
              label: 'Now playing in the album art view',
            },
            {
              src: 'assets/screenshot-playlists-light-xs.webp',
              sizes: '824x1830',
              type: 'image/webp',
              form_factor: 'narrow',
              label: 'Playlists',
            },
            {
              src: 'assets/screenshot-login-dark-xs.webp',
              sizes: '824x1830',
              type: 'image/webp',
              form_factor: 'narrow',
              label: 'Sign in to your own node-mp3stream server in dark mode',
            },
          ],
        },
        workbox: {
          // comppletely bypass service worker for these resources (in this case the EventStream and localhost entries)
          navigateFallbackDenylist: [/.*stream.*$/i, /.*localhost:.*$/i],
          runtimeCaching: [
            {
              // plugin files on node-mp3stream: the version is in the URL,
              // so a file never changes (not the app's own /plugins pages)
              urlPattern: ({ url, request }) =>
                request.mode !== 'navigate' &&
                /^\/plugins\/[a-z0-9-]+\/[^/]+\/./.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'plugins',
                expiration: {
                  maxEntries: 500,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            {
              urlPattern: /.*\/node-music\.v2\.json$/,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'node-music-v2',
                expiration: {
                  maxEntries: 1,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [200],
                },
                broadcastUpdate: {
                  options: {
                    notifyAllClients: true,
                  },
                },
              },
            },
            {
              urlPattern: /.*user\.getrecenttracks.*$/,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'livedata',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60,
                },
                cacheableResponse: {
                  statuses: [200],
                },
                broadcastUpdate: {
                  options: {
                    notifyAllClients: true,
                  },
                },
              },
            },
            {
              urlPattern: /.*\/listen.*$|.*\/rescan.*$|.*ts=.*$/,
              handler: 'NetworkOnly',
            },
            {
              // a plugin asked for a new answer (host.lastfm.get, fresh)
              urlPattern: ({ url, request }) =>
                url.hostname === 'ws.audioscrobbler.com' &&
                request.cache === 'no-store',
              handler: 'NetworkOnly',
            },
            {
              // statistics, for plugins such as listening history: the URL is
              // the same every day for a period, and a plugin keeps its own
              // cache, where an old answer would count as a new one
              urlPattern:
                /https:\/\/ws\.audioscrobbler\.com\/2\.0\/.*method=user\.(gettopartists|gettopalbums|gettoptracks|getinfo)(&|$)/i,
              handler: 'NetworkOnly',
            },
            {
              // anything else Last.fm says about a user, such as loved tracks:
              // it changes as they listen, so a kept answer is for offline
              urlPattern: ({ url }) =>
                url.hostname === 'ws.audioscrobbler.com' &&
                (/^user\./i.test(url.searchParams.get('method') ?? '') ||
                  url.searchParams.has('user') ||
                  url.searchParams.has('username')),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'lastfm-user',
                expiration: {
                  maxEntries: 100,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            {
              urlPattern: /.*\/version.*$|.*\/public-key.*$|.*\/proxy.*$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'shortlived',
                expiration: {
                  maxAgeSeconds: 5,
                },
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            {
              urlPattern:
                /.*\.png$|.*\.gif$|.*\.jpg$|.*\.webp$|https:\/\/res\.cloudinary\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'images',
                expiration: {
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            {
              urlPattern: /https:\/\/coverartarchive\.org\/.*$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'XHR',
                expiration: {
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [200],
                },
                plugins: [
                  {
                    handlerDidError: async () =>
                      new globalThis.Response(null, { status: 503 }),
                  },
                ],
              },
            },
            {
              urlPattern:
                /https:\/\/webservice\.fanart\.tv\/.*$|https:\/\/itunes\.apple\.com\/.*$|https:\/\/ws\.audioscrobbler\.com\/2\.0\/.*$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'XHR',
                expiration: {
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
          ],
          maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
        },
      }),
    ],
  };
});
