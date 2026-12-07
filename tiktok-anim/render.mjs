// Render scenes to video.
//   node render.mjs                 -> all scenes into out/
//   node render.mjs hook cta        -> only these
//   node render.mjs --stills hook   -> PNG stills at a few times into out/stills (for checking)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Playwright is preinstalled globally; ESM ignores NODE_PATH, so resolve it via require.
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'out');
const PAGE = 'file://' + path.join(ROOT, 'src', 'index.html');
const FPS = 30;
const VOICE = { hook: 'audio/hook.wav', cta: 'audio/cta.wav' };

const args = process.argv.slice(2);
const stills = args.includes('--stills');
const ALL = ['hook', 'cta', 'overlay_chill', 'overlay_wow'];
const scenes = args.filter((a) => !a.startsWith('--'));
const todo = scenes.length ? scenes : ALL;

// Mouth-open envelope: RMS of the voice per video frame, normalised to 0..1.
function envelope(wavPath) {
  const buf = readFileSync(path.join(ROOT, wavPath));
  let off = 12, data = null, rate = 24000, bits = 16, ch = 1;
  while (off < buf.length - 8) {
    const id = buf.toString('ascii', off, off + 4), size = buf.readUInt32LE(off + 4);
    if (id === 'fmt ') { ch = buf.readUInt16LE(off + 10); rate = buf.readUInt32LE(off + 12); bits = buf.readUInt16LE(off + 22); }
    if (id === 'data') { data = buf.subarray(off + 8, off + 8 + size); break; }
    off += 8 + size + (size % 2);
  }
  if (bits !== 16) throw new Error('expected 16-bit wav: ' + wavPath);
  const n = data.length / 2 / ch, per = rate / FPS, env = [];
  for (let f = 0; f * per < n; f++) {
    let sum = 0, cnt = 0;
    for (let i = Math.floor(f * per); i < Math.min(n, Math.floor((f + 1) * per)); i++) {
      const v = data.readInt16LE(i * 2 * ch) / 32768; sum += v * v; cnt++;
    }
    env.push(Math.sqrt(sum / Math.max(1, cnt)));
  }
  const sorted = [...env].sort((a, b) => a - b), ref = sorted[Math.floor(sorted.length * 0.95)] || 1;
  return env.map((v) => { const x = v / ref; return x < 0.12 ? 0 : Math.min(1, x); });
}

function ffmpeg(argv) {
  const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', ...argv], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => p.on('close', (c) => (c ? rej(new Error('ffmpeg exit ' + c)) : res())));
  return { stdin: p.stdin, done };
}

const write = (stream, chunk) => new Promise((res) => (stream.write(chunk) ? res() : stream.once('drain', res)));

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();

for (const scene of todo) {
  for (const alpha of scene.startsWith('overlay') && !stills ? [false, true] : [false]) {
    const page = await browser.newPage();
    await page.goto(`${PAGE}?scene=${scene}${alpha ? '&alpha=1' : ''}`);
    const info = await page.evaluate(() => window.SCENE_INFO);
    await page.setViewportSize({ width: info.w, height: info.h });
    if (VOICE[scene]) await page.evaluate((e) => (window.ENV = e), envelope(VOICE[scene]));
    await page.evaluate(() => document.fonts.ready);

    if (stills) {
      mkdirSync(path.join(OUT, 'stills'), { recursive: true });
      for (const t of [0.4, 1.2, 2.0, info.dur - 0.5, info.dur - 0.05]) {
        await page.evaluate((t) => window.renderFrame(t), t);
        await page.screenshot({ path: path.join(OUT, 'stills', `${scene}_${t.toFixed(2)}.png`) });
      }
      console.log('stills', scene);
      await page.close();
      continue;
    }

    const frames = Math.round(info.dur * FPS);
    const name = alpha ? `${scene}_alpha.mov` : `${scene}.mp4`;
    const input = ['-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-'];
    let enc;
    if (alpha) {
      enc = [...input, '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', path.join(OUT, name)];
    } else if (VOICE[scene]) {
      enc = [...input, '-i', path.join(ROOT, VOICE[scene]),
        '-filter_complex', `[1:a]adelay=${Math.round(info.audioAt * 1000)}:all=1,apad[a]`,
        '-map', '0:v', '-map', '[a]', '-t', String(info.dur),
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', '-preset', 'medium',
        '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', path.join(OUT, name)];
    } else {
      enc = [...input, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', '-preset', 'medium', '-movflags', '+faststart', path.join(OUT, name)];
    }
    const ff = ffmpeg(enc);
    for (let f = 0; f < frames; f++) {
      await page.evaluate((t) => window.renderFrame(t), f / FPS);
      await write(ff.stdin, await page.screenshot({ type: 'png', omitBackground: alpha }));
    }
    ff.stdin.end();
    await ff.done;
    console.log('rendered', name, frames, 'frames');
    await page.close();
  }
}
await browser.close();
