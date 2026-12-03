// Uploads the production build (dist/) to an Amazon S3 bucket with the right cache headers.
// Needs the AWS CLI (https://aws.amazon.com/cli/), signed in with `aws configure`.
//
//   S3_BUCKET=my-games-bucket npm run deploy:s3
//   S3_BUCKET=my-games-bucket S3_PREFIX=games/desi-kanchay npm run deploy:s3
//   S3_BUCKET=... CLOUDFRONT_ID=E123ABC npm run deploy:s3     (also refreshes CloudFront)
//   npm run deploy:s3 -- --dryrun                             (shows what would change)
//
// PowerShell:  $env:S3_BUCKET = "my-games-bucket"; npm run deploy:s3
//
// Order matters: the hashed files in assets/ go up first, index.html last, so a player
// never gets a page that points at files not uploaded yet. Old assets are kept, so a
// player still on the previous version can finish loading it. See docs/DEPLOY.md.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const bucket = process.env.S3_BUCKET;
const prefix = (process.env.S3_PREFIX ?? 'desi-kanchay').replace(/^\/+|\/+$/g, '');
const distribution = process.env.CLOUDFRONT_ID;
const dryRun = process.argv.includes('--dryrun');

if (!bucket) {
  console.error('Set S3_BUCKET to the bucket name, e.g.  S3_BUCKET=my-games-bucket npm run deploy:s3');
  process.exit(1);
}
if (!existsSync(join(dist, 'index.html'))) {
  console.error('No build found. Run "npm run build" first (npm run deploy:s3 builds for you).');
  process.exit(1);
}
const target = `s3://${bucket}/${prefix ? `${prefix}/` : ''}`;

/** Hashed file names change whenever their contents change, so browsers may keep them for a year. */
const FOREVER = 'public, max-age=31536000, immutable';
/** Everything else must be checked with the server on each visit (cheap: an unchanged file is a 304). */
const ALWAYS_CHECK = 'no-cache';

function aws(...args) {
  if (dryRun && args[0] === 's3') args.push('--dryrun');
  console.log(`> aws ${args.map((a) => (a.includes(' ') ? `"${a}"` : a)).join(' ')}`);
  const result = spawnSync('aws', args, { stdio: 'inherit' });
  if (result.error?.code === 'ENOENT') {
    console.error('The AWS CLI is not installed: https://aws.amazon.com/cli/  (then run "aws configure")');
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

// 1. The game code, engines and styles (content-hashed names).
aws('s3', 'sync', join(dist, 'assets'), `${target}assets/`, '--cache-control', FOREVER);
// 2. Icons and other plain files; removes files from older builds that are gone (except assets/).
aws(
  's3', 'sync', dist, target,
  '--exclude', 'assets/*', '--exclude', 'index.html', '--exclude', 'manifest.webmanifest',
  '--cache-control', ALWAYS_CHECK, '--delete',
);
// 3. The app manifest (the CLI does not know its type), then the page itself, last.
aws(
  's3', 'cp', join(dist, 'manifest.webmanifest'), `${target}manifest.webmanifest`,
  '--content-type', 'application/manifest+json', '--cache-control', ALWAYS_CHECK,
);
aws(
  's3', 'cp', join(dist, 'index.html'), `${target}index.html`,
  '--content-type', 'text/html; charset=utf-8', '--cache-control', ALWAYS_CHECK,
);

if (distribution && !dryRun) {
  const path = `/${prefix ? `${prefix}/` : ''}`;
  aws('cloudfront', 'create-invalidation', '--distribution-id', distribution, '--paths', `${path}index.html`, path);
}

console.log(`\n${dryRun ? 'Dry run finished (nothing uploaded)' : 'Uploaded'}: ${target}`);
