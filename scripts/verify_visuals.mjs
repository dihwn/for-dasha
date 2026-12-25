import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CHROME_PATH = 'C:\\Users\\gamet\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
const PROJECT_ROOT = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(PROJECT_ROOT, 'dist');
const SHOT_DIR = path.join(PROJECT_ROOT, 'screenshots');
const REMOTE_URL = process.env.TEST_URL || '';
const OUT_PREFIX = process.env.OUT_PREFIX || '';

fs.mkdirSync(SHOT_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

async function waitFrames(page, ms = 1200) {
  await page.waitForTimeout(ms);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function main() {
  let serverObj = null;
  const targetUrl = REMOTE_URL || (serverObj = await startStaticServer()).url;
  const consoleErrors = [];
  const pageErrors = [];

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist'
    ]
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true
    });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        // Ignore blocked external telegram script errors in offline headless if any
        if (!text.includes('telegram-web-app.js')) {
          consoleErrors.push(text);
        }
      }
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => Boolean(window.__APP__), { timeout: 15000 });

    // Act 1 settled
    await waitFrames(page, 2200);
    await page.screenshot({ path: path.join(SHOT_DIR, `${OUT_PREFIX}act1.png`) });
    const bgHex = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const s1 = await page.evaluate(() => window.__APP__.getState());
    console.log('Act 1:', JSON.stringify(s1), 'body bg:', bgHex);

    // Click open button naturally!
    await page.click('#open-btn');
    await page.waitForFunction(() => {
      const s = window.__APP__.getState();
      return s.act === 2 && s.act2Shocked && document.getElementById('dialogue').textContent.length >= 30;
    }, { timeout: 15000 });
    await waitFrames(page, 450);
    await page.screenshot({ path: path.join(SHOT_DIR, `${OUT_PREFIX}act2_line1.png`) });
    console.log('Act 2 line 1:', await page.evaluate(() => document.getElementById('dialogue').textContent));

    // Wait for line 2 (complete line!)
    await page.waitForFunction(() => {
      const s = window.__APP__.getState();
      return s.act === 2 && s.act2LineIdx === 1 && document.getElementById('dialogue').textContent.includes('готово');
    }, { timeout: 15000 });
    await waitFrames(page, 450);
    await page.screenshot({ path: path.join(SHOT_DIR, `${OUT_PREFIX}act2_line2.png`) });
    console.log('Act 2 line 2:', await page.evaluate(() => document.getElementById('dialogue').textContent));

    // Wait for Act 3 live coding
    await page.waitForFunction(() => {
      const s = window.__APP__.getState();
      return s.act === 3 && document.getElementById('code-content').textContent.includes('sakura');
    }, { timeout: 25000 });
    await waitFrames(page, 500);
    await page.screenshot({ path: path.join(SHOT_DIR, `${OUT_PREFIX}act3_coding.png`) });
    console.log('Act 3 coding captured');

    // Wait for Act 3 completion beat ("Фух, успел.. запускаю!")
    await page.waitForFunction(() => {
      const s = window.__APP__.getState();
      return s.act === 3 && s.act3Phase === 'done';
    }, { timeout: 25000 });
    await waitFrames(page, 250);
    await page.screenshot({ path: path.join(SHOT_DIR, `${OUT_PREFIX}act3_done.png`) });
    console.log('Act 3 done text:', await page.evaluate(() => document.getElementById('dialogue').textContent));

    // Wait for Act 4 to settle naturally
    await page.waitForFunction(() => window.__APP__.getState().act === 4, { timeout: 15000 });
    await waitFrames(page, 3200);
    await page.screenshot({ path: path.join(SHOT_DIR, `${OUT_PREFIX}act4_sakura.png`) });
    console.log('Act 4 sakura captured');

    // Touch vortex test on Act 4 sakura (swipe directly across hero flowers!)
    await page.mouse.move(210, 340);
    await page.mouse.down();
    await page.mouse.move(160, 290, { steps: 5 });
    await page.mouse.move(240, 240, { steps: 5 });
    await waitFrames(page, 220);
    await page.screenshot({ path: path.join(SHOT_DIR, `${OUT_PREFIX}act4_touch.png`) });
    await page.mouse.up();
    console.log('Act 4 touch captured');

    // Also render a clean 640x360 BotFather /newapp preview if running locally
    if (!REMOTE_URL) {
      const previewCtx = await browser.newContext({
        viewport: { width: 640, height: 360 },
        deviceScaleFactor: 1
      });
      const pPage = await previewCtx.newPage();
      await pPage.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await pPage.waitForFunction(() => Boolean(window.__APP__), { timeout: 15000 });
      await pPage.evaluate(() => window.__APP__.jumpToAct(4));
      await waitFrames(pPage, 1200);
      await pPage.screenshot({ path: path.join(SHOT_DIR, 'bot_preview_640x360.png') });
      await previewCtx.close();
      console.log('BotFather 640x360 preview captured');
    }

    console.log('Console errors:', consoleErrors.length, consoleErrors);
    console.log('Page errors:', pageErrors.length, pageErrors);

    if (consoleErrors.length > 0 || pageErrors.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    serverObj?.server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
