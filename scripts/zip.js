import { zip } from 'zip-a-folder';

// what build:deploy makes, for scripts/deploy.js to upload
zip('./deploy', 'dist.zip')
  .then(() => {
    process.exit(0);
  })
  .catch(err => {
    process.exit(1);
  });
