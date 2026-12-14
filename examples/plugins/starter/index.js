/**
 * Starter: every part of a plugin in one small example.
 * - a page at /plugins/starter, with the remembered tracks;
 * - a home panel with the last of them;
 * - a Now playing button that remembers the playing track;
 * - settings rows, which Preferences › Plugins shows from plugin.json;
 * - plugin storage, kept on this device.
 */
const KEY = 'remembered';

export function activate(host) {
  const { html, LitElement, css, render, nothing } = host.lit;

  const remembered = async () => (await host.storage.get(KEY)) ?? [];

  /** The page: a custom element whose name starts with the plugin's id. */
  class StarterPage extends LitElement {
    static properties = { tracks: { state: true } };
    static styles = [
      host.styles.container,
      host.styles.headers,
      host.styles.boxedList,
      host.styles.buttons,
      css`
        :host {
          display: block;
        }
      `,
    ];

    constructor() {
      super();
      this.tracks = [];
    }

    connectedCallback() {
      super.connectedCallback();
      remembered().then(tracks => (this.tracks = tracks));
    }

    play() {
      host.player.playTracks(this.tracks.map(track => track.id));
    }

    render() {
      return html`<div class="container">
        <h2 class="header">${host.settings.get('greeting')}!</h2>
        ${
          this.tracks.length
            ? html`<p>
                  <button class="btn btn-primary" @click=${() => this.play()}>
                    Play them
                  </button>
                </p>
                <ul class="boxed-list">
                  ${this.tracks.map(
                    track =>
                      html`<li class="row">
                        <a href=${track.path}>${track.title}</a> ·
                        ${track.artist}
                      </li>`,
                  )}
                </ul>`
            : html`<p>
                Choose the star on Now playing to remember a track here.
              </p>`
        }
      </div>`;
    }
  }
  // a plugin that is loaded again (an update) may not define it twice
  if (!customElements.get('starter-page')) {
    customElements.define('starter-page', StarterPage);
  }
  host.pages.define('/', { element: 'starter-page' });

  host.homePanels.define('plays', async (container, signal) => {
    const draw = async () => {
      const tracks = (await remembered()).slice(0, host.settings.get('shown'));
      render(
        tracks.length
          ? html`<p>
              ${tracks.map(track => track.title).join(', ')} ·
              <a href="/plugins/starter">All of them</a>
            </p>`
          : nothing,
        container,
      );
    };
    await draw();
    host.settings.on('change', draw, { signal });
  });

  host.nowPlayingActions.define('remember', {
    async run(track) {
      if (!track) return;
      const tracks = await remembered();
      if (!tracks.some(known => known.id === track.id)) {
        await host.storage.set(KEY, [track, ...tracks].slice(0, 50));
      }
      host.notify(`Remembered ${track.title}`);
    },
  });
}
