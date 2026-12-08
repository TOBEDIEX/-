// Render king poses to transparent PNGs for the Manim inserts -> manim/assets/king_<pose>.png
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const ROOT = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(ROOT, 'manim', 'assets'), { recursive: true });
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 600, height: 800 }, deviceScaleFactor: 2 });
await p.goto('file://' + path.join(ROOT, 'src', 'sprite.html'));
for (const pose of ['point', 'think', 'wow', 'happy']) {
  await p.evaluate((n) => window.draw(n), pose);
  await p.screenshot({ path: path.join(ROOT, 'manim', 'assets', `king_${pose}.png`), omitBackground: true });
}
await b.close();
