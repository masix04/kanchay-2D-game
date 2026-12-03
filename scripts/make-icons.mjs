// Paints the game's icons (home screen, browser tab, app install) from SVG into public/icons/.
// The PNGs are committed, so this only needs running again when the icon design changes:
//
//   npm run icons
//   CHROME_PATH=/path/to/chrome npm run icons
//
// Like all the game's art, the icon is drawn in code: no image files to license.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const OUT = new URL('../public/icons/', import.meta.url);
const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && existsSync(p));
if (!CHROME) {
  console.error('Chrome not found. Set CHROME_PATH to your Chrome or Chromium executable.');
  process.exit(1);
}

const glass = (id, light, mid, dark) => `
  <radialGradient id="${id}" cx=".36" cy=".3" r=".78">
    <stop offset="0" stop-color="${light}"/><stop offset=".48" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/>
  </radialGradient>`;

/** A glass marble with a soft shadow, a swirl and the sun's highlight. */
const marble = (cx, cy, r, fill, swirl) => `
  <ellipse cx="${cx + r * 0.12}" cy="${cy + r * 0.92}" rx="${r * 0.95}" ry="${r * 0.28}" fill="url(#shade)"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${fill})"/>
  <path d="M${cx - r * 0.78} ${cy + r * 0.3} Q${cx - r * 0.1} ${cy - r * 0.62} ${cx + r * 0.78} ${cy - r * 0.3}
    Q${cx + r * 0.1} ${cy + r * 0.62} ${cx - r * 0.78} ${cy + r * 0.3}Z" fill="${swirl}" opacity=".55"/>
  <path d="M${cx - r * 0.6} ${cy + r * 0.22} Q${cx} ${cy - r * 0.2} ${cx + r * 0.6} ${cy - r * 0.22}"
    fill="none" stroke="${swirl}" stroke-width="${r * 0.08}" stroke-linecap="round" opacity=".8"/>
  <ellipse cx="${cx - r * 0.42}" cy="${cy - r * 0.5}" rx="${r * 0.22}" ry="${r * 0.13}"
    transform="rotate(-35 ${cx - r * 0.42} ${cy - r * 0.5})" fill="#fff" opacity=".85"/>`;

/**
 * The app icon: a blue striker on the lip of the gaddha, two marbles beside it,
 * and the chalk throwing line, on sunlit packed earth.
 * `corner` rounds the tile (0 for platforms that round it themselves);
 * `inset` shrinks the art into the safe zone of a maskable icon.
 */
function appIcon({ corner, inset = 1 }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="ground" cx=".28" cy=".18" r="1.05">
      <stop offset="0" stop-color="#b8875a"/><stop offset=".55" stop-color="#7c5735"/><stop offset="1" stop-color="#47301b"/>
    </radialGradient>
    <radialGradient id="pit" cx=".5" cy=".32" r=".62">
      <stop offset=".42" stop-color="#110904"/><stop offset=".8" stop-color="#2c1b0d"/><stop offset="1" stop-color="#5a3e24"/>
    </radialGradient>
    <radialGradient id="shade" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#1a0d03" stop-opacity=".55"/><stop offset="1" stop-color="#1a0d03" stop-opacity="0"/>
    </radialGradient>
    ${glass('blue', '#b9d3ff', '#2f6fd6', '#102a5e')}
    ${glass('pink', '#ffd0e1', '#d8487f', '#5e1431')}
    ${glass('green', '#c8f5dc', '#1f8a5b', '#0a3a24')}
  </defs>
  <rect width="512" height="512" rx="${corner}" fill="url(#ground)"/>
  <g transform="translate(256 256) scale(${inset}) translate(-256 -256)">
    <path d="M64 428 Q256 410 448 428" fill="none" stroke="#fffaf0" stroke-opacity=".78" stroke-width="11"
      stroke-linecap="round" stroke-dasharray="70 9 44 7 90 8"/>
    <ellipse cx="256" cy="330" rx="158" ry="64" fill="url(#pit)"/>
    <path d="M100 336 Q256 410 412 336" fill="none" stroke="#ffe4b4" stroke-opacity=".28" stroke-width="5"/>
    ${marble(118, 246, 40, 'pink', '#ffe3ee')}
    ${marble(398, 252, 35, 'green', '#e2fff0')}
    ${marble(256, 222, 108, 'blue', '#ffffff')}
  </g>
</svg>`;
}

/** The browser-tab icon: just the striker, which still reads at 16 px. */
const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><radialGradient id="g" cx=".35" cy=".32" r=".75"><stop offset="0" stop-color="#a9c8ff"/><stop offset=".45" stop-color="#2f6fd6"/><stop offset="1" stop-color="#122c63"/></radialGradient></defs><circle cx="32" cy="32" r="29" fill="url(#g)"/><path d="M32 32 18 14M32 32l22 4M32 32 26 56" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".85"/><circle cx="23" cy="20" r="6" fill="#fff" opacity=".7"/></svg>
`;

const PNGS = [
  { file: 'icon-192.png', size: 192, svg: appIcon({ corner: 96 }) },
  { file: 'icon-512.png', size: 512, svg: appIcon({ corner: 96 }) },
  // Android crops maskable icons to its own shape: full-bleed tile, art inside the middle 80%.
  { file: 'icon-maskable-512.png', size: 512, svg: appIcon({ corner: 0, inset: 0.78 }) },
  // iPhone rounds the corners itself and shows transparency as black, so a square, solid tile.
  { file: 'apple-touch-icon.png', size: 180, svg: appIcon({ corner: 0, inset: 0.9 }) },
];

mkdirSync(OUT, { recursive: true });
writeFileSync(new URL('favicon.svg', OUT), FAVICON);
writeFileSync(new URL('icon.svg', OUT), appIcon({ corner: 96 }));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
try {
  const page = await browser.newPage();
  for (const { file, size, svg } of PNGS) {
    await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
    const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
    await page.setContent(
      `<html><body style="margin:0;background:transparent"><img src="${src}" width="${size}" height="${size}" style="display:block"></body></html>`,
    );
    await page.waitForFunction(() => document.images[0]?.complete);
    const png = await page.screenshot({ type: 'png', omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
    writeFileSync(new URL(file, OUT), png);
    console.log(`public/icons/${file} (${size}×${size})`);
  }
} finally {
  await browser.close();
}
