import { playerService } from '../services/player-service';

/**
 * What the app was opened with, as an installed app: a shortcut of its
 * icon (`?nav=`), or files it was opened with from the operating system,
 * which play as a drop does.
 */
export const launchQueue = () => {
  if (!window.launchQueue) {
    console.info('not supported');
    return;
  }
  window.launchQueue.setConsumer(launchParams => {
    if (launchParams.files?.length) {
      const handles = [...launchParams.files];
      void Promise.all([import('./drop/files'), import('./drop/drop')]).then(
        async ([files, drop]) =>
          drop.playDrop(await files.readHandles(handles)),
      );
    }
    if (launchParams.targetURL) {
      const query = new URL(launchParams.targetURL).searchParams;
      const nav = query.get('nav');
      switch (nav) {
        case 'next':
          playerService.next();
          break;
        case 'prev':
          playerService.previous();
          break;
        case 'playpause':
          playerService.togglePlayPause();
          break;
        case null:
          break;
        default:
          console.info(`unknown shortcut event: ${nav}`);
      }
    }
  });
};
