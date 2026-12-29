// 生成 03_reference/screenshots 三档截图（可复现）
import { chromium } from 'playwright';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(here, '..', 'index.html');
const outDir = path.resolve(here, '..', 'screenshots');
fs.mkdirSync(outDir, { recursive: true });
const url = pathToFileURL(html).href;

const jobs = [
  { file: 'desktop-1440.png', width: 1440, height: 900, setup: null },
  { file: 'tablet-1024.png', width: 1024, height: 768, setup: { zone: 'DMA-03', timeIndex: 56 } },
  { file: 'mobile-390.png', width: 390, height: 844, setup: null },
];

let browser;
try { browser = await chromium.launch({ headless: true }); }
catch (e) { browser = await chromium.launch({ headless: true, channel: 'msedge' }); }

for (const j of jobs) {
  const page = await browser.newPage({ viewport: { width: j.width, height: j.height }, deviceScaleFactor: 1 });
  await page.goto(url);
  await page.waitForFunction(() => !!window.__aqua);
  await page.evaluate((setup) => {
    window.__aqua.reset();
    if (setup) {
      if (setup.zone) window.__aqua.setZone(setup.zone);
      if (setup.timeIndex != null) window.__aqua.setTimeIndex(setup.timeIndex);
    }
  }, j.setup);
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(outDir, j.file), fullPage: false });
  console.log('shot', j.file);
  await page.close();
}
await browser.close();

