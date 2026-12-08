// Export the film's motion data for the Manim inserts -> manim/data.json
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const b = await chromium.launch(); const p = await b.newPage();
await p.goto('file://' + path.join(ROOT, 'src', 'index.html'));
const d = await p.evaluate(() => {
  const walk = [], crate = [];
  for (let t = 4.6; t <= 36.8 + 1e-9; t += 0.05) walk.push([+(t - 4.6).toFixed(3), kingWalkX(t)]);
  for (let t = 66; t <= 106 + 1e-9; t += 0.05) { const c = crateA(t); crate.push([+(t - 66).toFixed(3), c.x - 12, c.v, c.F, c.f]); }
  return { walk, crate, story: STORY };
});
writeFileSync(path.join(ROOT, 'manim', 'data.json'), JSON.stringify(d));
console.log(d.walk.length, d.crate.length);
const cr = d.crate; let lastMove = cr.findIndex((r) => r[2] > 0); console.log('break', cr[lastMove][0]);
for (const tt of [15, 22, 24, 26, 33.9, 34, 35.5]) { const r = cr.find((q) => q[0] >= tt); console.log(tt, r.map((v) => +v.toFixed(3))); }
await b.close();
