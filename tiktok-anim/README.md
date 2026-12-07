# ราชาหัวฟักทอง (Pumpkin Head King) clips for TikTok Shop reviews

The channel mascot, drawn after the channel profile art: faceted pumpkin head, glowing pixel eyes and
mouth (lip-synced to the voice), black gloves with orange-gem rings, coat with red buttons, crossed red rope,
black cloak with gold trim. The smug sun from the first version is now a supporting villain in the hook.

Code-drawn animation (SVG + Playwright + ffmpeg): `src/king.js` (mascot + scenes), `src/scenes.js` (engine, sun, captions). Product footage goes between the hook and the CTA.

| File | Size | Use |
|---|---|---|
| `out/hook.mp4` | 1080x1920, 3 s, voice | Opening. Ends on a white flash: cut to product footage. |
| `out/cta.mp4` | 1080x1920, 5 s, voice | Closing. Basket + arrow point bottom-left at TikTok's product link. |
| `out/overlay_chill.mp4` | 1080x1080 green screen, 4 s loop | King enjoying the breeze (happy pixel eyes, cloak flapping), over fan/cooling demos. |
| `out/overlay_wow.mp4` | 1080x1080 green screen, 4 s loop | Amazed king, hands on his head, over "look at this" moments. |
| `out/*_alpha.mov` | ProRes 4444 with transparency | Same overlays for desktop editors (not committed: ~50 MB each). |

Overlays loop seamlessly: repeat them as long as the demo lasts. In CapCut: Overlay → Remove background → Chroma key on the green.

## Rebuild

```bash
npm i -g playwright   # only if not installed; this cloud box has it preinstalled
export NODE_USE_ENV_PROXY=1   # Node's fetch must go through the proxy that adds the API key
node tts.mjs audio/hook.wav "" "ร้อนขนาดนี้ จะย่างกันให้สุกเลยเหรอ!"
node transcribe.mjs audio/hook.wav   # check the model said the line correctly
node render.mjs                      # or: node render.mjs hook / node render.mjs --stills
```

Voice: Gemini `gemini-3.8-flash-tts` (hook, cta, shot3) and `gemini-3.8-flash-lite-tts` (shot1, 2, 4), voice Puck.
Free tier = 10 requests per model per day. All voice files are loudness-normalised to -16 LUFS (ffmpeg loudnorm).
directions aloud instead of following them. Trim silence after generating (see git history / ffmpeg silenceremove).
Font: Kanit (SIL Open Font License).

## Full clip

`node render.mjs --full` builds `out/full.mp4`: hook, one black slate per entry in `shots.json`
(voiced, with a dim guide of what to film), then the CTA. Slate length = voice + 0.65 s.
It also writes `out/SHOT_LIST.md` with the timings. Lay real footage over each black slate in CapCut.
