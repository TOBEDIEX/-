// Render the physics explainer.
//   node render.mjs                      -> out/physics.mp4 (1920x1080, 30 fps)
//   node render.mjs --stills 3 10 25     -> PNG stills at those seconds into out/stills
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'out');
const args = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('file://' + path.join(ROOT, 'src', 'index.html'));
await page.evaluate(() => document.fonts.ready);
const info = await page.evaluate(() => window.SCENE_INFO);

if (args[0] === '--stills') {
  mkdirSync(path.join(OUT, 'stills'), { recursive: true });
  for (const t of args.slice(1).map(Number)) {
    await page.evaluate((t) => window.renderFrame(t), t);
    await page.screenshot({ path: path.join(OUT, 'stills', `t${String(t).padStart(5, '0')}.png`) });
  }
} else {
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(info.fps), '-c:v', 'png', '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-movflags', '+faststart', path.join(OUT, 'physics.mp4')],
    { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', (c) => (c ? rej(new Error('ffmpeg ' + c)) : res())));
  const frames = Math.round(info.dur * info.fps);
  for (let f = 0; f < frames; f++) {
    await page.evaluate((t) => window.renderFrame(t), f / info.fps);
    const buf = await page.screenshot({ type: 'png' });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (f % 300 === 0) console.log(`frame ${f}/${frames}`);
  }
  ff.stdin.end();
  await done;
  console.log('physics.mp4', info.dur, 's');
}
if (errors.length) console.log('PAGE ERRORS:', [...new Set(errors)].join('\n'));
await browser.close();
