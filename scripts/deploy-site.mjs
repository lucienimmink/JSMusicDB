// Deploys the website in site/ to the web share on the NAS,
// smb://diskstation/web: `pnpm site:deploy` builds it and runs this.
//
// The site lives at the root of the share, next to other sites, so only what
// site/ has is replaced there: index.html, robots.txt, sitemap.xml, the
// css/, icons/, images/ and js/ folders, and the pages in folders of their
// own, such as cast/ (the Cast receiver). In that order of safety: first the new
// files of the folders, then the pages that use them, and only then the
// folders' old files go. The page that is there keeps working until the new
// one is in place.
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';

const SMB_SERVER = 'diskstation';
const SMB_SHARE = 'web';
const source = path.resolve('site');

const exists = async file => {
  try {
    await fs.stat(file);
    return true;
  } catch {
    return false;
  }
};

/*
 * On Linux, GNOME mounts smb://diskstation/web through GVFS under
 * /run/user/<uid>/gvfs. The server name there may be "diskstation" or
 * "diskstation.local", depending on how the share was opened.
 */
const findGvfsShare = async () => {
  const gvfs = `/run/user/${os.userInfo().uid}/gvfs`;
  if (!(await exists(gvfs))) return undefined;
  const pattern = new RegExp(
    `^smb-share:server=${SMB_SERVER}(\\.local)?,share=${SMB_SHARE}$`,
    'i',
  );
  const mount = (await fs.readdir(gvfs)).find(name => pattern.test(name));
  return mount && path.join(gvfs, mount);
};

/*
 * Mounts the share when it is not mounted yet. The plain name only resolves
 * where NetBIOS names do; the mDNS name (.local) works on most other
 * networks, so that is tried next.
 */
const linuxShare = async () => {
  let share = await findGvfsShare();
  for (const server of [SMB_SERVER, `${SMB_SERVER}.local`]) {
    if (share) break;
    const url = `smb://${server}/${SMB_SHARE}`;
    console.log(`Mounting ${url}`);
    try {
      execFileSync('gio', ['mount', url], { stdio: 'inherit' });
    } catch {
      continue;
    }
    share = await findGvfsShare();
  }
  return share;
};

/** The root of the web share, for the OS this runs on. DEPLOY_ROOT overrides it. */
const findShareRoot = async () => {
  if (process.env.DEPLOY_ROOT) return process.env.DEPLOY_ROOT;
  switch (process.platform) {
    case 'win32':
      return 'W:\\';
    case 'darwin':
      return `/Volumes/${SMB_SHARE}`;
    case 'linux':
      return linuxShare();
    default:
      throw new Error(
        `Deploying from ${process.platform} is not supported: set DEPLOY_ROOT`,
      );
  }
};

/*
 * A plain read and write: fs.cp copies with copyfile, which also sets the
 * file's mode; a GVFS SMB mount does not support that and fails with ENOTSUP.
 */
const copyFile = async (from, to) => {
  await fs.writeFile(to, await fs.readFile(from));
};

const shareRoot = await findShareRoot();
if (!shareRoot || !(await exists(shareRoot))) {
  console.error(
    `The web share is not available${shareRoot ? ` at ${shareRoot}` : ''}`,
  );
  process.exit(1);
}
if (!(await exists(path.join(source, 'index.html')))) {
  console.error(`${source} has no site: run "pnpm site:build" first`);
  process.exit(1);
}

const entries = await fs.readdir(source, { withFileTypes: true });
const directories = entries.filter(entry => entry.isDirectory());
const pages = entries.filter(entry => entry.isFile());
/*
 * A folder with a page in it, such as cast/, is copied whole each time, with
 * the pages: its names have no content hash. The others hold hashed assets.
 */
const pageFolders = [];
const folders = [];
for (const directory of directories) {
  const files = await fs.readdir(path.join(source, directory.name));
  (files.some(file => file.endsWith('.html')) ? pageFolders : folders).push(
    directory,
  );
}

// 1. The folders' new files. Their names have a content hash, so one that is
// there already is the same file.
let added = 0;
let kept = 0;
for (const { name } of folders) {
  const from = path.join(source, name);
  const to = path.join(shareRoot, name);
  await fs.mkdir(to, { recursive: true });
  for (const file of await fs.readdir(from)) {
    if (await exists(path.join(to, file))) {
      kept++;
      continue;
    }
    await copyFile(path.join(from, file), path.join(to, file));
    added++;
  }
}
console.log(`${added} new files copied, ${kept} were there already`);

// 2. The pages, which now find every file they use.
for (const { name } of pages) {
  await copyFile(path.join(source, name), path.join(shareRoot, name));
}
for (const { name } of pageFolders) {
  const to = path.join(shareRoot, name);
  await fs.mkdir(to, { recursive: true });
  for (const file of await fs.readdir(path.join(source, name))) {
    await copyFile(path.join(source, name, file), path.join(to, file));
  }
}
console.log(
  `${[...pages.map(({ name }) => name), ...pageFolders.map(({ name }) => `${name}/`)].join(', ')} updated`,
);

// 3. What the site no longer uses.
let removed = 0;
for (const { name } of folders) {
  const current = new Set(await fs.readdir(path.join(source, name)));
  const folder = path.join(shareRoot, name);
  for (const file of await fs.readdir(folder)) {
    if (current.has(file)) continue;
    await fs.rm(path.join(folder, file), { recursive: true, force: true });
    removed++;
  }
}
console.log(`${removed} old files removed`);
console.log(`Deployed ${source} to ${shareRoot}`);
