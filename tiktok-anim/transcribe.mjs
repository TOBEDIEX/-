// Usage: node transcribe.mjs <file.wav>  -> prints Thai transcript (verification only)
import { readFileSync } from 'node:fs';
const b64 = readFileSync(process.argv[2]).toString('base64');
const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-goog-api-key': 'injected-by-proxy' },
  body: JSON.stringify({ contents: [{ parts: [
    { text: 'Transcribe this audio exactly, word for word, in the original language. Output only the transcript.' },
    { inlineData: { mimeType: 'audio/wav', data: b64 } } ] }] }),
});
const d = await res.json();
console.log(res.ok ? d.candidates[0].content.parts.map(p => p.text).join('') : JSON.stringify(d));
