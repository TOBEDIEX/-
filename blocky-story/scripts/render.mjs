// Render the scene frame by frame in headless Chromium, pipe to ffmpeg, mix voice + sfx.
// Usage: node scripts/render.mjs            -> out/story.mp4
//        node scripts/render.mjs --stills 1,5.5,9   -> out/still-<t>.png (quick look)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { FPS, DURATION, WIDTH, HEIGHT, LINE_STARTS, BEATS } from '../timeline.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright'); // the pre-installed global copy
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out');
fs.mkdirSync(OUT, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/index.html?render`;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text()); });
page.on('pageerror', (e) => console.log('[page error]', e.message));
await page.goto(url);
await page.waitForFunction(() => window.ready === true, null, { timeout: 60000 });

const stillsArg = process.argv.indexOf('--stills');
if (stillsArg > 0) {
  for (const t of process.argv[stillsArg + 1].split(',').map(Number)) {
    await page.evaluate((t) => window.renderAt(t), t);
    await page.screenshot({ path: path.join(OUT, `still-${t}.png`) });
    console.log('still', t);
  }
  await browser.close(); server.close();
  process.exit(0);
}

// ---------- audio inputs ----------
const ff = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-'];
const filters = [];
const mixIn = [];
let n = 1;
const addInput = (args, filter) => { ff.push(...args); filters.push(`[${n}:a]${filter}[a${n}]`); mixIn.push(`[a${n}]`); n++; };
const ms = (s) => Math.round(s * 1000);

const linesFile = path.join(ROOT, 'audio', 'lines.json');
if (fs.existsSync(linesFile)) {
  JSON.parse(fs.readFileSync(linesFile, 'utf8')).forEach((l, i) => {
    addInput(['-i', path.join(ROOT, 'audio', l.file)], `aresample=44100,adelay=${ms(LINE_STARTS[i])}:all=1,volume=1.6`);
  });
} else console.log('no audio/lines.json: rendering without voice');

const synth = (expr, d) => ['-f', 'lavfi', '-i', `aevalsrc=${expr}:s=44100:d=${d}`];
addInput(['-f', 'lavfi', '-i', `anoisesrc=color=brown:amplitude=0.5:s=44100:d=${DURATION}`], 'lowpass=f=220,volume=0.35');
addInput(synth("'0.35*sin(2*PI*t*(250+1400*t))*exp(-4*t)'", 0.6), `adelay=${ms(BEATS.jump)}:all=1`);
addInput(synth("'0.9*sin(2*PI*70*t)*exp(-14*t)'", 0.4), `adelay=${ms(BEATS.land)}:all=1`);
addInput(['-f', 'lavfi', '-i', 'anoisesrc=color=pink:amplitude=0.9:s=44100:d=1.4'],
  `lowpass=f=1400,afade=t=out:st=0.1:d=1.3,adelay=${ms(BEATS.splash)}:all=1`);
addInput(synth("'0.25*sin(2*PI*1320*t)*exp(-5*t)+0.2*sin(2*PI*1760*t)*exp(-5*t)'", 0.7), `adelay=${ms(BEATS.splash + 0.25)}:all=1`);
addInput(synth("'0.2*sin(2*PI*(520-300*t)*t)*exp(-2*t)'", 1.2), `adelay=${ms(BEATS.endFade + 0.5)}:all=1`);

filters.push(`${mixIn.join('')}amix=inputs=${mixIn.length}:normalize=0,alimiter=limit=0.89:level=0[aout]`);
const outFile = path.join(OUT, 'story.mp4');
ff.push('-filter_complex', filters.join(';'), '-map', '0:v', '-map', '[aout]',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '160k', '-t', String(DURATION), '-movflags', '+faststart', outFile);

const enc = spawn('ffmpeg', ff, { stdio: ['pipe', 'inherit', 'inherit'] });
const total = Math.round(DURATION * FPS);
const started = Date.now();
for (let f = 0; f < total; f++) {
  await page.evaluate((t) => window.renderAt(t), f / FPS);
  const buf = await page.screenshot({ type: 'jpeg', quality: 94 });
  if (!enc.stdin.write(buf)) await new Promise((r) => enc.stdin.once('drain', r));
  if (f % 60 === 0) console.log(`frame ${f}/${total}  ${((Date.now() - started) / 1000).toFixed(0)}s`);
}
enc.stdin.end();
await new Promise((r, j) => enc.on('close', (c) => (c === 0 ? r() : j(new Error('ffmpeg exit ' + c)))));
await browser.close(); server.close();
console.log('done ->', outFile);
