import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const manifestPath = 'src/api/node-mp3stream/generated/manifest.json';
const specCommit = execFileSync('git', ['-C', 'api-spec', 'rev-parse', 'HEAD'], {
  encoding: 'utf8',
}).trim();

const manifest = {
  specCommit,
  generatedAt: new Date(0).toISOString(),
  generator: 'openapi-typesafe',
};

writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
