// Browser smoke test: builds nothing itself, serves dist/ with `vite preview`, then drives a real
// Chrome through the game on a phone (portrait and landscape) and a desktop screen, and plays the
// computer opponent once to see it take its turn.
//
//   npm run test:browser          (builds first)
//   CHROME_PATH=/path/to/chrome npm run test:browser
//
// It fails (exit code 1) on any page error, failed request, missing screen, or a shot that never ends.
import { existsSync } from 'node:fs';
import { platform } from 'node:os';
import puppeteer from 'puppeteer-core';
import { preview } from 'vite';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const PHONE_PORTRAIT = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const PHONE_LANDSCAPE = { width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESKTOP = { width: 1366, height: 768, deviceScaleFactor: 1, isMobile: false, hasTouch: false };

/** Each run: a screen, and who player 2 is ('friend', or a computer level). */
const RUNS = {
  'phone portrait': { viewport: PHONE_PORTRAIT, opponent: 'friend' },
  'phone landscape': { viewport: PHONE_LANDSCAPE, opponent: 'friend' },
  desktop: { viewport: DESKTOP, opponent: 'friend' },
  'phone vs computer': { viewport: PHONE_PORTRAIT, opponent: 'easy' },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = CHROME_CANDIDATES.find((p) => existsSync(p));
if (!chrome) {
  console.error('Chrome not found. Set CHROME_PATH to your Chrome or Chromium executable.');
  process.exit(1);
}

const server = await preview({ preview: { port: 4321, strictPort: false, open: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const args = platform() === 'win32' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : [];
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args });
const failures = [];

/** The app manifest and its icons are served (they let players add the game to their home screen). */
async function checkManifest(page) {
  const problem = await page.evaluate(async () => {
    const link = document.querySelector('link[rel=manifest]');
    if (!link) return 'no manifest link';
    const res = await fetch(link.href);
    if (!res.ok) return `manifest HTTP ${res.status}`;
    const manifest = await res.json();
    const icons = manifest.icons ?? [];
    const statuses = await Promise.all(icons.map((icon) => fetch(new URL(icon.src, link.href)).then((r) => r.status)));
    const broken = icons.findIndex((_, i) => statuses[i] !== 200);
    if (broken >= 0) return `icon ${icons[broken].src} HTTP ${statuses[broken]}`;
    return icons.length ? '' : 'manifest has no icons';
  });
  return problem ? [problem] : [];
}

async function checkDevice(name, { viewport, opponent }) {
  const page = await browser.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`console error: ${m.text()}`));
  page.on('response', (r) => r.status() >= 400 && problems.push(`HTTP ${r.status()} ${r.url()}`));
  await page.emulate({ viewport, userAgent: await browser.userAgent() });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });

  // The splash screen paints with the page, then offers "Tap to start" once the engine is ready.
  const shown = Date.now();
  await page.waitForSelector('#splash .sp-title', { visible: true, timeout: 5000 });
  await page.waitForSelector('#splash .sp-start:not([hidden])', { visible: true, timeout: 30000 });
  const readyMs = Date.now() - shown;
  await page.click('#splash .sp-start');
  await page.waitForSelector('#splash', { hidden: true, timeout: 3000 });
  await page.waitForSelector('.start-screen.is-open', { timeout: 5000 });
  await page.waitForSelector('.start-screen button[type=submit]:not([disabled])', { timeout: 5000 });

  problems.push(...(await checkManifest(page)));

  await page.click(`label[for="opponent-${opponent}"]`);
  await page.click('.start-screen button[type=submit]');
  await page.waitForSelector('.hud:not(.is-hidden)', { timeout: 5000 });
  await sleep(1200);

  // Shoot: drag straight down from the middle of the screen (pull back), release.
  const x = viewport.width / 2;
  const y = viewport.height / 2;
  const status = () => page.$eval('.status-main', (n) => n.textContent);
  const hint = () => page.$eval('.hint', (n) => n.textContent);
  const cdp = viewport.hasTouch ? await page.createCDPSession() : null;
  const shoot = async () => {
    if (cdp) {
      const touch = (type, px, py) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: px, y: py }] });
      await touch('touchStart', x, y);
      for (let i = 1; i <= 10; i++) await touch('touchMove', x, y + i * 10);
      await touch('touchEnd');
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      for (let i = 1; i <= 10; i++) await page.mouse.move(x, y + i * 10);
      await page.mouse.up();
    }
  };
  /** Waits until `read()` stops returning `from`; returns the new value (or `from` on timeout). */
  const waitForChange = async (read, from, timeoutMs) => {
    let now = from;
    for (let waited = 0; waited < timeoutMs && now === from; waited += 250) {
      await sleep(250);
      now = await read();
    }
    return now;
  };

  // The shot must finish and hand over to the next shot within a reasonable time.
  const before = await status();
  await shoot();
  const after = await waitForChange(status, before, 15000);
  if (after === before) problems.push(`shot never finished (status stayed "${before}")`);

  let computerNote = '';
  if (opponent !== 'friend') {
    // A scoring shot earns a bonus shot, so keep shooting until it is the computer's turn.
    await sleep(1200);
    for (let i = 0; i < 6 && !(await hint()).includes('thinking'); i++) {
      const from = await status();
      await shoot();
      await waitForChange(status, from, 15000);
      await sleep(1200);
    }
    if (!(await hint()).includes('thinking')) {
      problems.push('the computer never got a turn');
    } else {
      const started = Date.now();
      const from = await status();
      const next = await waitForChange(status, from, 20000);
      if (next === from) problems.push(`the computer never finished its turn (status stayed "${from}")`);
      else computerNote = `, computer's turn "${from}" → "${next}" in ${Date.now() - started} ms`;
    }
  }

  // Menus open and close.
  await page.click('.help-btn');
  await page.waitForSelector('.controls-panel', { visible: true, timeout: 3000 });
  await page.keyboard.press('Escape');
  await page.click('.menu-btn');
  await page.waitForSelector('#pause-title', { visible: true, timeout: 3000 });
  await page.keyboard.press('Escape');

  await page.close();
  const verdict = problems.length === 0 ? 'ok' : 'FAILED';
  console.log(
    `${verdict.padEnd(6)} ${name}: splash ready to start ${readyMs} ms after opening, shot "${before}" → "${after}"${computerNote}`,
  );
  for (const p of problems) console.log(`         ${p}`);
  if (problems.length) failures.push(name);
}

try {
  for (const [name, run] of Object.entries(RUNS)) {
    try {
      await checkDevice(name, run);
    } catch (e) {
      console.log(`FAILED ${name}: ${e.message}`);
      failures.push(name);
    }
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}

if (failures.length) {
  console.error(`\nBrowser smoke test failed on: ${failures.join(', ')}`);
  process.exit(1);
}
console.log('\nBrowser smoke test passed.');
