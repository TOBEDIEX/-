// Sample the story's sound-effect probes (footsteps, emotes, crate speed) at 30 fps -> out/fx.json
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto('file://' + path.join(ROOT, 'src', 'index.html'));
const data = await page.evaluate(() => {
  const n = Math.round(SCENE_INFO.dur * 30), frames = [];
  for (let f = 0; f < n; f++) { renderFrame(f / 30); frames.push(FX); }
  return { story: STORY, fps: 30, dur: SCENE_INFO.dur, frames };
});
writeFileSync(path.join(ROOT, 'out', 'fx.json'), JSON.stringify(data));
console.log('frames', data.frames.length, JSON.stringify(data.story));
await browser.close();
