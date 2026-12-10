"""Generate per-line voice clips with Gemini TTS, write audio/lines.json (duration + mouth envelope).

Only the Thai line is sent: an English style prefix like "Say excitedly:" gets read out loud
by the model, so emotion comes from punctuation in the text instead.
"""
import array, base64, json, os, subprocess, sys, time, urllib.error, urllib.request, wave

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
MODELS = os.environ.get("TTS_MODELS", "gemini-3.8-flash-tts,gemini-3.8-flash-lite-tts").split(",")
URL = "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent"

def envelope(path, fps=30):
    """Loudness per video frame, 0..1, for lip sync."""
    with wave.open(path) as w:
        rate = w.getframerate()
        samples = array.array("h", w.readframes(w.getnframes()))
    step = rate // fps
    rms = []
    for k in range(0, len(samples), step):
        chunk = samples[k:k + step]
        rms.append((sum(x * x for x in chunk) / max(1, len(chunk))) ** 0.5)
    peak = max(rms) or 1
    return [round(min(1, r / peak * 1.3), 2) for r in rms]


def clip_info(i, wav):
    dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                         "-of", "csv=p=0", wav]).strip())
    return {"file": f"line{i}.wav", "duration": round(dur, 3), "env": envelope(wav)}


story = json.load(open(os.path.join(ROOT, "story.json"), encoding="utf-8"))
voices = story["voices"]
out = []
for i, line in enumerate(story["lines"]):
    body = {
        "contents": [{"parts": [{"text": line["text"]}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voices[line["who"]]}}},
        },
    }
    wav = os.path.join(ROOT, "audio", f"line{i}.wav")
    if os.path.exists(wav) and not os.environ.get("TTS_FORCE"):
        out.append(clip_info(i, wav))
        continue
    for attempt in range(8):
        model = MODELS[attempt % len(MODELS)]  # alternate models when one is rate limited
        req = urllib.request.Request(URL.format(model), json.dumps(body).encode(), {
            "Content-Type": "application/json", "x-goog-api-key": "dummy"})
        try:
            data = json.load(urllib.request.urlopen(req, timeout=120))
            break
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 503) or attempt == 7:
                raise
            wait = 10 * (attempt + 1)
            print(f"line {i}: {model} HTTP {e.code}, retry in {wait}s", file=sys.stderr)
            time.sleep(wait)
    part = data["candidates"][0]["content"]["parts"][0]["inlineData"]
    pcm = os.path.join(ROOT, "audio", f"line{i}.pcm")
    open(pcm, "wb").write(base64.b64decode(part["data"]))
    rate = 24000
    if "rate=" in part.get("mimeType", ""):
        rate = int(part["mimeType"].split("rate=")[1].split(";")[0])
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(rate), "-ac", "1",
                    "-i", pcm, "-af", "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse", wav], check=True)
    os.remove(pcm)
    out.append(clip_info(i, wav))
    print(i, line["who"], out[-1]["duration"], file=sys.stderr)
json.dump(out, open(os.path.join(ROOT, "audio", "lines.json"), "w"), indent=2)
