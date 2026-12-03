import { playerService } from '../services/player-service';

export const launchQueue = () => {
  if (
    'launchQueue' in window &&
    // @ts-ignore
    'targetURL' in window.LaunchParams.prototype
  ) {
    // @ts-ignore
    window.launchQueue.setConsumer(launchParams => {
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
  } else {
    console.info('not supported');
  }
};
