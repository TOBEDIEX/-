// Film frames for the 2D bridges at the start and end of the Manim inserts -> manim/assets/film_<key>.png + film.json (camera at that frame)
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto('file://' + path.join(ROOT, 'src', 'index.html'));
await page.evaluate(() => document.fonts.ready);
const S = await page.evaluate(() => window.STORY);
const KEYS = { m1: 37.7, m2: 60.0, m3: 105.3, m5: S.T_END_CARD - 1.3 };
const out = { ground_y: 820, ppm: 100 };
for (const [k, t] of Object.entries(KEYS)) {
  const cam = await page.evaluate((t) => { window.renderFrame(t); return window.LAST_CAM; }, t);
  await page.screenshot({ path: path.join(ROOT, 'manim', 'assets', `film_${k}.png`) });
  out[k] = { t, cam };
}
writeFileSync(path.join(ROOT, 'manim', 'assets', 'film.json'), JSON.stringify(out, null, 1));
console.log(out);
await browser.close();
