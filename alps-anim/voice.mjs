// Generate the Thai voice, one TTS request per batch in lines.json, then split each batch into per-line WAVs.
//   NODE_USE_ENV_PROXY=1 node voice.mjs            -> every batch that has no audio/batch_<X>.wav yet
//   NODE_USE_ENV_PROXY=1 node voice.mjs B C        -> only these batches (re-generates them)
// Env: TTS_MODEL (default gemini-3.8-flash-tts). Free tier: 10 requests per model per day, so lines are batched.
// Splitting: python3 split.py cuts each batch at its N-1 longest pauses (N = lines in the batch).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const { lines } = JSON.parse(readFileSync(path.join(ROOT, 'lines.json'), 'utf8'));
const VOICE = { king: 'Puck', vet: 'Charon', hannibal: 'Orus' };
// Hand-checked cut points (seconds) for the current batch takes, found by transcribing each pause-separated chunk.
// The automatic split put "ไม่มีหมอ" in the wrong line for C. Delete an entry after re-generating that batch.
const CUTS = { C: '6.55,8.74,14.12,20.72', D: '7.0,8.6,13.5' };
const model = process.env.TTS_MODEL || 'gemini-3.8-flash-tts';

const batches = {};
for (const l of lines) (batches[l.batch] ||= []).push(l);
const want = process.argv.slice(2);
const todo = Object.keys(batches).filter((b) => (want.length ? want.includes(b) : !existsSync(path.join(ROOT, 'audio', `batch_${b}.wav`))));

function wav(pcm) {
  if (pcm.subarray(0, 4).toString() === 'RIFF') return pcm;
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(24000, 24); h.writeUInt32LE(48000, 28); h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

for (const b of todo) {
  const ls = batches[b];
  // a blank line between lines gives the model a clear pause to split on
  const text = ls.map((l) => l.th).join('\n\n');
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': 'injected-by-proxy' },
    body: JSON.stringify({
      contents: [{ parts: [{ text }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE[ls[0].who] } } } },
    }),
  });
  if (!res.ok) { console.error(b, 'HTTP', res.status, (await res.text()).slice(0, 400)); process.exitCode = 1; continue; }
  const data = await res.json();
  const part = data.candidates[0].content.parts[0].inlineData;
  const out = path.join(ROOT, 'audio', `batch_${b}.wav`);
  writeFileSync(out, wav(Buffer.from(part.data, 'base64')));
  console.log('saved', out, model);
  execFileSync('python3', [path.join(ROOT, 'split.py'), out, ...ls.map((l) => l.id)], { stdio: 'inherit' });
}
if (process.argv.includes('--resplit')) {
  for (const [b, ls] of Object.entries(batches)) {
    const extra = CUTS[b] ? ['--cuts', CUTS[b]] : [];
    execFileSync('python3', [path.join(ROOT, 'split.py'), path.join(ROOT, 'audio', `batch_${b}.wav`), ...ls.map((l) => l.id), ...extra], { stdio: 'inherit' });
  }
}
