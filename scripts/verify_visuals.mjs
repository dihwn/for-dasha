import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CHROME_PATH = 'C:\\Users\\gamet\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
const PROJECT_ROOT = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(PROJECT_ROOT, 'dist');
const SHOT_DIR = path.join(PROJECT_ROOT, 'screenshots');
const REMOTE_URL = process.env.TEST_URL || '';
const OUT_PREFIX = process.env.OUT_PREFIX || 'v2_';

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

async function waitFrames(page, ms = 600) {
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
        if (!text.includes('telegram-web-app.js') && !text.includes('favicon.ico')) {
          consoleErrors.push(text);
        }
      }
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => Boolean(window.__APP__), { timeout: 15000 });

    // Act 1 settled
    await waitFrames(page, 2000);
    await page.screenshot({ path: path.join(SHOT_DIR, `${OUT_PREFIX}act1.png`) });
    const btnRect = await page.evaluate(() => {
      const r = document.getElementById('open-btn').getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    });
    console.log('Act 1 open-btn rect:', JSON.stringify(btnRect));

    // Test tapping slightly off-center inside generous hit-box (real touch/click!)
    await page.mouse.click(btnRect.x + btnRect.w * 0.80, btnRect.y + btnRect.h * 0.25);
    await page.waitForFunction(() => window.__APP__.getState().act === 2, { timeout: 5000 });
    console.log('Off-center tap triggered Act 2 immediately!');

    // Act 2 Beat 1: busy looking aside ("Быстрее, быстрее..")
    await page.waitForFunction(() => {
      const s = window.__APP__.getState();
      return s.act === 2 && s.act2BeatIdx === 0 && s.act2Text.length >= 14;
    }, { timeout: 10000 });
    await waitFrames(page, 200);
    await page.screenshot({ path: path.join(SHOT_DIR, `${OUT_PREFIX}act2_beat1.png`) });
    console.log('Act 2 Beat 1:', await page.evaluate(() => window.__APP__.getState().act2Text));

    // Act 2 Beat 3: shock ("Что?! УЖЕ?!")
    await page.waitForFunction(() => {
      const s = window.__APP__.getState();
      return s.act === 2 && s.act2BeatIdx === 3 && s.act2Text.includes('УЖЕ');
    }, { timeout: 15000 });
    await waitFrames(page, 250);
    await page.screenshot({ path: path.join(SHOT_DIR, `${OUT_PREFIX}act2_shock.png`) });
    console.log('Act 2 Shock:', await page.evaluate(() => window.__APP__.getState().act2Text));

    // Act 2 Beat 4: pleading worried eyes ("Я же буквально ничего не успел..")
    await page.waitForFunction(() => {
      const s = window.__APP__.getState();
      return s.act === 2 && s.act2BeatIdx === 4 && s.act2Text.length >= 26;
    }, { timeout: 15000 });
    await waitFrames(page, 350);
    await page.screenshot({ path: path.join(SHOT_DIR, `${OUT_PREFIX}act2_plead.png`) });
    console.log('Act 2 Plead:', await page.evaluate(() => window.__APP__.getState().act2Text));

    // Act 3 live coding (wait until sakura typed so we verify typo resolved & no spoiler!)
    await page.waitForFunction(() => {
      const s = window.__APP__.getState();
      return s.act === 3 && document.getElementById('code-content').textContent.includes('layers = 4');
    }, { timeout: 25000 });
    await waitFrames(page, 400);
    const codeSnapshot = await page.evaluate(() => document.getElementById('code-content').textContent);
    await page.screenshot({ path: path.join(SHOT_DIR, `${OUT_PREFIX}act3_coding.png`) });
    console.log('Act 3 coding has spoiler "лучшая"?', codeSnapshot.includes('лучшая'));

    // Act 3 done (happy ^ ^ eyes + wink + "Фух, успел.. запускаю!")
    await page.waitForFunction(() => {
      const s = window.__APP__.getState();
      return s.act === 3 && s.act3Phase === 'done';
    }, { timeout: 25000 });
    await waitFrames(page, 300);
    await page.screenshot({ path: path.join(SHOT_DIR, `${OUT_PREFIX}act3_done.png`) });
    console.log('Act 3 done:', await page.evaluate(() => document.getElementById('dialogue').textContent));

    // Act 4 mid-bloom
    await page.waitForFunction(() => window.__APP__.getState().act === 4, { timeout: 15000 });
    await waitFrames(page, 1100);
    await page.screenshot({ path: path.join(SHOT_DIR, `${OUT_PREFIX}act4_blooming.png`) });
    console.log('Act 4 blooming captured');

    // Act 4 full lush bloom
    await waitFrames(page, 2800);
    await page.screenshot({ path: path.join(SHOT_DIR, `${OUT_PREFIX}act4_sakura.png`) });
    console.log('Act 4 full bloom captured');

    // Act 4 touch scatter test across the center of the blossom!
    await page.mouse.move(195, 420);
    await page.mouse.down();
    await page.mouse.move(135, 360, { steps: 5 });
    await page.mouse.move(250, 320, { steps: 5 });
    await waitFrames(page, 180);
    await page.screenshot({ path: path.join(SHOT_DIR, `${OUT_PREFIX}act4_touch.png`) });
    await page.mouse.up();
    console.log('Act 4 touch scatter captured');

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
