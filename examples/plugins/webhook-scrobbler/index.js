/**
 * Webhook scrobbler: no UI of its own, only lifecycle events and settings.
 * Each scrobble, and with "Now playing" on each track that starts, is
 * POSTed as JSON to the URL in its settings. The URL must accept
 * cross-origin requests from JSMusicDB.
 */
export function activate(host) {
  const send = async (event, body) => {
    const url = host.settings.get('url');
    if (!url || !/^https?:\/\//.test(url)) return;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event, ...body }),
        signal: host.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
    } catch (error) {
      if (host.signal.aborted) return;
      console.warn(`Webhook scrobbler: ${event} not sent`, error);
    }
  };

  host.player.on('scrobble', ({ track, loved, listenedAt }) =>
    send('scrobble', { track, loved, listenedAt }),
  );
  host.player.on('track-change', ({ track }) => {
    if (host.settings.get('nowPlaying')) send('now-playing', { track });
  });
}
