# Exporting and hosting Desi Kanchay

The game builds to a folder of plain static files: one `index.html`, a few JavaScript and CSS files, icons and
an app manifest. It needs no server code and no database, so any static host can serve it. All paths inside
are relative, so it works from any folder, for example `https://example.com/`,
`https://example.com/games/desi-kanchay/` or an S3 prefix.

| What you want | Command | Result |
|---|---|---|
| Build the game | `npm run build` | `dist/` folder (about 1.7 MB, about 0.4 MB to download once compressed) |
| One file to upload or hand over | `npm run package` | `release/desi-kanchay-v<version>.zip` with `index.html` at the top |
| Upload to Amazon S3 | `npm run deploy:s3` (see below) | Files in your bucket with the right cache headers |
| Try the build locally | `npm run preview`, or Laragon at `http://localhost/my-games/desi-kanchay/dist/` | |

Before a release, raise `version` in `package.json` (for example `0.1.0` → `0.2.0`). The splash screen shows it in
the corner, and the zip is named after it, so you can always tell which build players have.

## 1. Amazon S3 + CloudFront (recommended for the portal)

S3 stores the files. CloudFront serves them over HTTPS from servers near the players, and compresses them.
HTTPS is required for "Add to Home screen" and full-screen play on phones.

**One-time setup** (AWS console):

1. **S3 → Create bucket**, for example `my-games-portal`. Keep **Block all public access** switched on;
   CloudFront will read the files for the players.
2. **CloudFront → Create distribution**
   - Origin: your bucket. Origin access: **Origin access control (OAC)**. Choose *Create new OAC*, then let
     the console update the bucket policy (or copy the policy it shows into *Bucket → Permissions*).
   - Viewer protocol policy: **Redirect HTTP to HTTPS**.
   - Cache policy: **CachingOptimized**. Make sure **Compress objects automatically** is **Yes**; S3 does not
     compress, and this makes the download about 4× smaller.
   - Default root object: `index.html`.
3. So that `https://…/desi-kanchay/` opens the game (not only `…/desi-kanchay/index.html`), add a
   **CloudFront Function** (*Viewer request*) to the distribution:

   ```js
   function handler(event) {
     var request = event.request;
     if (request.uri.endsWith('/')) request.uri += 'index.html';
     else if (!request.uri.includes('.')) request.uri += '/index.html';
     return request;
   }
   ```
4. Install the **AWS CLI** (https://aws.amazon.com/cli/) and run `aws configure` once with an access key that
   may write to the bucket (and create CloudFront invalidations, if you use step 3 of the upload).

**Every release** (PowerShell):

```powershell
$env:S3_BUCKET = "my-games-portal"
$env:S3_PREFIX = "desi-kanchay"          # folder in the bucket; this is the default
$env:CLOUDFRONT_ID = "E1234ABCD"         # optional: tells CloudFront to fetch the new index.html at once
npm run deploy:s3 -- --dryrun            # shows what would change, uploads nothing
npm run deploy:s3                        # builds, then uploads
```

(Git Bash or macOS/Linux: `S3_BUCKET=my-games-portal npm run deploy:s3`.)

The game is then at `https://<your-distribution>.cloudfront.net/desi-kanchay/`, or at your own domain if you
attach one to the distribution (with a free certificate from AWS Certificate Manager, issued in `us-east-1`).

**What the upload script does** (`scripts/deploy-s3.mjs`):

- `assets/` first, cached by browsers for a year (`immutable`). These file names contain a fingerprint of
  their contents, so a new version always gets new names and players never run stale code.
- Icons and the app manifest next, then `index.html` last, all marked `no-cache`. Browsers check for a new
  version on each visit; an unchanged file costs only a tiny "not modified" reply.
- Because the page goes up last, a player who opens the game during the upload never gets a page that points
  at files that are not there yet. Old `assets/` files are kept, so anyone still playing the previous version
  can finish loading it. Delete very old ones by hand now and then if you like; they are small.

**Cost:** for a hobby portal this is close to free. S3 storage of a few MB costs cents a month, and the
CloudFront free tier includes 1 TB of downloads and 10 million requests a month (at about 0.4 MB per new
player, that is over 2 million first visits). Check current AWS pricing before you rely on these numbers.

**Quick alternative without CloudFront:** S3's own *static website hosting* (*Bucket → Properties*) with a
public-read bucket policy. It takes five minutes, but it is HTTP only and does not compress the files, so
phones download about 4× more and cannot install the game. It is fine for a private test, not for players.

## 2. Any other static host

Unpack `release/desi-kanchay-v<version>.zip` into any web folder, or upload it where a zip is accepted:

- **itch.io**: create a project of kind *HTML*, upload the zip, tick *This file will be played in the browser*.
- **Netlify / Cloudflare Pages**: drag the `dist/` folder onto their deploy page.
- **GitHub Pages**: publish the contents of `dist/`.
- **Laragon or any Apache/Nginx server**: copy the contents of `dist/` into a folder under the web root.

Any host should send `index.html` with a short cache time and may cache `assets/` for a long time, as above.

## 3. Inside a games portal page

Embed the hosted game in an iframe on any portal page:

```html
<iframe
  src="https://games.example.com/desi-kanchay/"
  title="Desi Kanchay"
  allow="fullscreen; autoplay"
  allowfullscreen
  style="width: 100%; height: 100%; border: 0"
></iframe>
```

- `allow="fullscreen"` lets the menu's *Full screen* button work inside the frame.
- Saved settings (names, strikers, sound) are kept per web address. If the game moves to a new domain,
  players start with default settings once.
- Leaderboards and tournaments will need a small server (see `docs/MULTIPLAYER_PLAN.md`); the static game
  stays exactly as it is and talks to it.

## 4. Installing it like an app

Once hosted over HTTPS, players can install the game:

- **Android (Chrome):** menu ⋮ → *Add to Home screen* / *Install app*.
- **iPhone (Safari):** Share → *Add to Home Screen*.
- **Desktop Chrome/Edge:** the install icon in the address bar.

It then opens full screen from its own icon, with the splash screen and no browser bars. This comes from
`manifest.webmanifest` (made at build time from `src/config/brand.ts`) and the icons in `public/icons/`
(regenerate them with `npm run icons` if the design in `scripts/make-icons.mjs` changes).

The game still needs a connection the first time it is opened. Offline play would need a service worker; it
is not built yet.
