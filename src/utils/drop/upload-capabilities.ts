import { getUploads } from '../../api/node-mp3stream';
import { uploadService } from '../../services/upload-service';
import { getJwt, getServer } from '../node-mp3stream';

let loading: Promise<void> | undefined;

/**
 * Asks the server what this account may upload, once at a time. A server
 * without uploads, or an error, means no upload actions.
 */
export const refreshUploadCapabilities = () => {
  loading ??= (async () => {
    try {
      const [server, jwt] = await Promise.all([getServer(), getJwt()]);
      uploadService.setCapabilities(
        server && jwt ? await getUploads(server).catch(() => null) : null,
      );
    } finally {
      loading = undefined;
    }
  })();
  return loading;
};
