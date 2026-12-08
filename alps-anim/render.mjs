// Render the episode shot by shot.
//   node render.mjs --aspect h                      -> out/h/S01.mp4 ... (1920x1080, 30 fps), out/timeline.json
//   node render.mjs --aspect v                      -> out/v/*.mp4 (1080x1920)
//   node render.mjs --aspect v --shots S01,S02      -> only these shots
//   node render.mjs --aspect h --stills S01:1.2,S05:3  -> PNGs in out/stills/
//   node render.mjs --aspect v --shots S01 --title-top 3 --name S01t   (the Short's opening, with the title on top)
// Picture only; mix.py builds the sound and assemble.sh joins everything.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const FPS = 30;
const arg = (k, def) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : def; };
const aspect = arg('--aspect', 'h');
const [W, H] = aspect === 'v' ? [1080, 1920] : [1920, 1080];
const { lines, title } = JSON.parse(readFileSync(path.join(ROOT, 'lines.json'), 'utf8'));

function wavInfo(p) {
  const buf = readFileSync(p);
  let off = 12, data = null, rate = 24000, ch = 1;
  while (off < buf.length - 8) {
    const id = buf.toString('ascii', off, off + 4), size = buf.readUInt32LE(off + 4);
    if (id === 'fmt ') { ch = buf.readUInt16LE(off + 10); rate = buf.readUInt32LE(off + 12); }
    if (id === 'data') { data = buf.subarray(off + 8, off + 8 + size); break; }
    off += 8 + size + (size % 2);
  }
  const n = data.length / 2 / ch, per = rate / FPS, env = [];
  for (let f = 0; f * per < n; f++) {
    let sum = 0, cnt = 0;
    for (let i = Math.floor(f * per); i < Math.min(n, Math.floor((f + 1) * per)); i++) { const v = data.readInt16LE(i * 2 * ch) / 32768; sum += v * v; cnt++; }
    env.push(Math.sqrt(sum / Math.max(1, cnt)));
  }
  const ref = [...env].sort((a, b) => a - b)[Math.floor(env.length * 0.95)] || 1;
  return { dur: n / rate, env: env.map((v) => { const x = v / ref; return x < 0.12 ? 0 : Math.min(1, +x.toFixed(3)); }) };
}
const VOICE = Object.fromEntries(lines.map((l) => [l.id, wavInfo(path.join(ROOT, 'audio', `${l.id}.wav`))]));

const browser = await chromium.launch();
async function openPage() {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  await page.goto('file://' + path.join(ROOT, 'src', 'index.html') + '?aspect=' + aspect);
  await page.evaluate(() => document.fonts.ready);
  const shots = await page.evaluate(([v, l, t]) => { window.VOICE = v; return window.init(l, t); }, [VOICE, lines, title]);
  return { page, shots };
}

const first = await openPage();
const timeline = first.shots;
mkdirSync(path.join(ROOT, 'out'), { recursive: true });
let t = 0;
const tl = timeline.map((s) => { const o = { ...s, t0: +t.toFixed(4) }; t += s.dur; return o; });
writeFileSync(path.join(ROOT, 'out', 'timeline.json'), JSON.stringify({ shots: tl, dur: t }, null, 1));
console.log(`episode: ${timeline.length} shots, ${t.toFixed(1)} s`);

const stills = arg('--stills');
if (stills) {
  mkdirSync(path.join(ROOT, 'out', 'stills'), { recursive: true });
  for (const spec of stills.split(',')) {
    const [id, ts] = spec.split(':');
    await first.page.evaluate(([id, lt]) => window.renderFrame(id, lt), [id, +ts]);
    const f = path.join(ROOT, 'out', 'stills', `${aspect}_${id}_${(+ts).toFixed(2)}.png`);
    await first.page.screenshot({ path: f });
    console.log(f);
  }
  await browser.close();
  process.exit(0);
}

const want = arg('--shots') ? arg('--shots').split(',') : timeline.map((s) => s.id);
const titleTop = arg('--title-top') ? +arg('--title-top') : 0;
const name = arg('--name');
const outDir = path.join(ROOT, 'out', aspect);
mkdirSync(outDir, { recursive: true });
const queue = [...want];
async function worker(pg) {
  while (queue.length) {
    const id = queue.shift();
    const sh = timeline.find((s) => s.id === id);
    const file = path.join(outDir, `${name || id}.mp4`);
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', '-preset', 'medium', file], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((res, rej) => ff.on('close', (c) => (c ? rej(new Error('ffmpeg ' + c)) : res())));
    const frames = Math.round(sh.dur * FPS);
    for (let f = 0; f < frames; f++) {
      await pg.evaluate(([id, lt, tt]) => window.renderFrame(id, lt, { titleTop: tt }), [id, f / FPS, titleTop]);
      const buf = await pg.screenshot({ type: 'png' });
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    }
    ff.stdin.end();
    await done;
    console.log('done', path.relative(ROOT, file), frames, 'frames');
  }
}
const pages = [first.page];
const n = Math.min(+arg('--workers', 3), want.length);
for (let i = 1; i < n; i++) pages.push((await openPage()).page);
await Promise.all(pages.map(worker));
await browser.close();
