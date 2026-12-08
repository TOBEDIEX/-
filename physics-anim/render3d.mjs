// Render the three.js bridge shots (src/shots3d.js) to out/shots/<name>.mp4, plus out/shots/<name>.json (sound cues, footsteps).
//   node render3d.mjs                 -> every shot
//   node render3d.mjs crane drop      -> just these
//   node render3d.mjs --stills crane 0 3 7.9   -> PNG stills into out/stills
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import path from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.dirname(ROOT); // the character files live in ../tiktok-anim
const OUT = path.join(ROOT, 'out', 'shots');
mkdirSync(OUT, { recursive: true });

// ES modules need http, not file://
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const f = path.join(REPO, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(REPO) || !existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f));
}).listen(0);
const BASE = `http://127.0.0.1:${server.address().port}/${path.basename(ROOT)}/src/`;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const film = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await film.goto(BASE + 'index.html'); await film.evaluate(() => document.fonts.ready);
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(BASE + 'three.html');
await page.waitForFunction(() => window.READY3D, null, { timeout: 60000 });
await page.evaluate(() => document.fonts.ready);
const INFO = await page.evaluate(() => window.SHOTS_INFO);

async function filmFrame(t) {
  await film.evaluate((t) => window.renderFrame(t), t);
  return 'data:image/png;base64,' + (await film.screenshot({ type: 'png' })).toString('base64');
}
async function prepare(name) {
  await page.reload(); await page.waitForFunction(() => window.READY3D, null, { timeout: 60000 }); await page.evaluate(() => document.fonts.ready);
  for (const [key, t] of Object.entries(INFO[name].film)) await page.evaluate(([k, u]) => window.setFilm(k, u), [key, await filmFrame(t)]);
  await page.evaluate((n) => window.loadShot(n), name);
}

const args = process.argv.slice(2);
if (args[0] === '--stills') {
  mkdirSync(path.join(ROOT, 'out', 'stills'), { recursive: true });
  await prepare(args[1]);
  for (const t of args.slice(2).map(Number)) {
    await page.evaluate((t) => window.renderShot(t), t);
    await page.screenshot({ path: path.join(ROOT, 'out', 'stills', `${args[1]}_${t}.png`) });
  }
} else {
  for (const name of args.length ? args : Object.keys(INFO)) {
    await prepare(name);
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'png', '-i', '-',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', path.join(OUT, name + '.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((res, rej) => ff.on('close', (c) => (c ? rej(new Error('ffmpeg ' + c)) : res())));
    const n = Math.round(INFO[name].dur * 30), steps = [];
    for (let f = 0; f < n; f++) {
      const fx = await page.evaluate((t) => window.renderShot(t), f / 30);
      steps.push(fx.k);
      const buf = await page.screenshot({ type: 'png' });
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    }
    ff.stdin.end(); await done;
    writeFileSync(path.join(OUT, name + '.json'), JSON.stringify({ dur: INFO[name].dur, cues: INFO[name].cues, k: steps }));
    console.log(name, INFO[name].dur, 's');
  }
}
if (errors.length) console.log('PAGE ERRORS:', [...new Set(errors)].join('\n'));
await browser.close(); server.close();
