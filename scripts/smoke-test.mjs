// Browser smoke test: builds nothing itself, serves dist/ with `vite preview`, then drives a real
// Chrome through the game on a phone (portrait and landscape) and a desktop screen.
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

const DEVICES = {
  'phone portrait': { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  'phone landscape': { width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  desktop: { width: 1366, height: 768, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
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

async function checkDevice(name, viewport) {
  const page = await browser.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`console error: ${m.text()}`));
  page.on('response', (r) => r.status() >= 400 && problems.push(`HTTP ${r.status()} ${r.url()}`));
  await page.emulate({ viewport, userAgent: await browser.userAgent() });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });

  const shown = Date.now();
  await page.waitForSelector('.start-screen.is-open', { timeout: 5000 });
  await page.waitForSelector('.start-screen button[type=submit]:not([disabled])', { timeout: 30000 });
  const readyMs = Date.now() - shown;
  await page.click('.start-screen button[type=submit]');
  await page.waitForSelector('.hud:not(.is-hidden)', { timeout: 5000 });
  await sleep(1200);

  // Shoot: drag straight down from the middle of the screen (pull back), release.
  const x = viewport.width / 2;
  const y = viewport.height / 2;
  const status = () => page.$eval('.status-main', (n) => n.textContent);
  const before = await status();
  if (viewport.hasTouch) {
    const cdp = await page.createCDPSession();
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
  // The shot must finish and hand over to the next shot within a reasonable time.
  let after = before;
  for (let i = 0; i < 60 && after === before; i++) {
    await sleep(250);
    after = await status();
  }
  if (after === before) problems.push(`shot never finished (status stayed "${before}")`);

  // Menus open and close.
  await page.click('.help-btn');
  await page.waitForSelector('.controls-panel', { visible: true, timeout: 3000 });
  await page.keyboard.press('Escape');
  await page.click('.menu-btn');
  await page.waitForSelector('#pause-title', { visible: true, timeout: 3000 });
  await page.keyboard.press('Escape');

  await page.close();
  const verdict = problems.length === 0 ? 'ok' : 'FAILED';
  console.log(`${verdict.padEnd(6)} ${name}: game ready ${readyMs} ms after the start screen, shot "${before}" → "${after}"`);
  for (const p of problems) console.log(`         ${p}`);
  if (problems.length) failures.push(name);
}

try {
  for (const [name, viewport] of Object.entries(DEVICES)) {
    try {
      await checkDevice(name, viewport);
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
