// Usage: node tts.mjs <out.wav> "<style instruction or ''>" "<text>" [voice]
// Env: TTS_MODEL (default gemini-3.8-flash-tts; it reads style text aloud, so pass '' as style)
// API key is injected by the environment's network proxy (header x-goog-api-key).
// Run with NODE_USE_ENV_PROXY=1 so Node's fetch goes through the proxy.
import { writeFileSync } from 'node:fs';

const [out, style, text, voice = 'Puck'] = process.argv.slice(2);
const model = process.env.TTS_MODEL || 'gemini-3.8-flash-tts';
if (!out || !text) {
  console.error('usage: node tts.mjs out.wav "style" "text" [voice]');
  process.exit(1);
}
const prompt = style ? `${style}: ${text}` : text;

const res = await fetch(
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': 'injected-by-proxy' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
      },
    }),
  },
);
if (!res.ok) {
  console.error('HTTP', res.status, await res.text());
  process.exit(1);
}
const data = await res.json();
const part = data.candidates[0].content.parts[0].inlineData;
let buf = Buffer.from(part.data, 'base64');
// 2.5 models return raw 24kHz 16-bit mono PCM; wrap it in a WAV header.
if (buf.subarray(0, 4).toString() !== 'RIFF') {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + buf.length, 4); h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(24000, 24); h.writeUInt32LE(48000, 28); h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(buf.length, 40);
  buf = Buffer.concat([h, buf]);
}
writeFileSync(out, buf);
console.log('saved', out, part.mimeType);
