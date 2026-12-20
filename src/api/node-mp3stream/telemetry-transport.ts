import type { TelemetryTransport } from '../../services/telemetry';
import { getJwt, getServer } from './auth';
import { createNodeMp3StreamClient } from './client';

/** Reports go to the server the user is signed in to, and nowhere else. */
export const telemetryTransport: TelemetryTransport = {
  async server() {
    const [server, jwt] = await Promise.all([getServer(), getJwt()]);
    return jwt ? server : undefined;
  },
  async enabled(server) {
    const { data, response } = await createNodeMp3StreamClient({
      baseUrl: server,
    }).GET('/api/telemetry', { cache: 'no-store' });
    if (response.ok) return data?.enabled === true;
    // a server from before telemetry
    return response.status === 404 ? false : undefined;
  },
  async send(server, report, keepalive) {
    const { response } = await createNodeMp3StreamClient({
      baseUrl: server,
    }).POST('/api/telemetry', { body: report, keepalive });
    if (response.ok) return 'sent';
    if (response.status === 404) return 'off';
    return response.status === 400 || response.status === 413
      ? 'refused'
      : 'later';
  },
};
