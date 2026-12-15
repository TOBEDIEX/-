"""Align the narration text (story/tts/S*.txt; one line = one subtitle) to one
narration audio file.

1. split the audio at pauses into short speech segments
2. transcribe the segments (Gemini API, batched)
3. align the transcript to the script text character-by-character (difflib)
   -> each script line gets the start/end of the segments that spoke it

usage: python3 align_audio.py <audio> <out_dir>
writes timing.json (lines + sections) and narration.srt
"""
import time, base64, difflib, json, os, re, subprocess, sys, tempfile, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
STORY = os.path.normpath(os.path.join(HERE, "..", "story"))
API = "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent"
audio, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
norm = lambda s: re.sub(r"[^฀-๿a-zA-Z0-9]", "", s).replace("ๆ", "")

dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                            "-of", "csv=p=0", audio], capture_output=True, text=True).stdout)
log = subprocess.run(["ffmpeg", "-hide_banner", "-i", audio, "-af",
                      "silencedetect=noise=-40dB:d=0.2", "-f", "null", "-"],
                     capture_output=True, text=True).stderr
sil = [(float(e) - float(d), float(e)) for e, d in
       re.findall(r"silence_end: ([0-9.]+) \| silence_duration: ([0-9.]+)", log)]
# speech segments = gaps between silences
segs, t = [], 0.0
for a, b in sil:
    if a - t > 0.15:
        segs.append([t, a])
    t = b
if dur - t > 0.15:
    segs.append([t, dur])

cache = os.path.join(out, "segments.json")
if os.path.exists(cache) and json.load(open(cache)).get("n") == len(segs):
    texts = json.load(open(cache))["texts"]
else:
    texts = []
    tmp = tempfile.mkdtemp()
    B = 20
    for b0 in range(0, len(segs), B):
        parts = []
        for j, (a, b) in enumerate(segs[b0:b0 + B]):
            p = os.path.join(tmp, f"{b0 + j}.mp3")
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-ss", f"{max(a - 0.05, 0)}",
                            "-to", f"{b + 0.05}", "-i", audio, p])
            parts += [{"text": f"คลิปที่ {j}:"},
                      {"inline_data": {"mime_type": "audio/mp3",
                                       "data": base64.b64encode(open(p, "rb").read()).decode()}}]
        n = len(segs[b0:b0 + B])
        parts.append({"text": f"ถอดเสียงภาษาไทยของทั้ง {n} คลิปแบบคำต่อคำ ตอบเป็น JSON array "
                              f"ของข้อความ {n} รายการ เรียงตามลำดับคลิป"})
        body = {"contents": [{"parts": parts}],
                "generationConfig": {"response_mime_type": "application/json", "temperature": 0}}
        for attempt in range(6):
            try:
                r = json.load(urllib.request.urlopen(urllib.request.Request(
                    API, data=json.dumps(body).encode(),
                    headers={"Content-Type": "application/json"}), timeout=300))
                break
            except Exception as e:          # 503 / overload: back off and retry
                print("retry", attempt + 1, e, flush=True)
                time.sleep(5 * (attempt + 1))
        else:
            raise SystemExit("transcription failed")
        got = json.loads("".join(p.get("text", "") for p in r["candidates"][0]["content"]["parts"]
                                 if not p.get("thought")))
        got = [g if isinstance(g, str) else json.dumps(g, ensure_ascii=False) for g in got]
        got = (got + [""] * n)[:n]
        texts += got
        print(f"transcribed {min(b0 + B, len(segs))}/{len(segs)}", flush=True)
    json.dump({"n": len(segs), "texts": texts}, open(cache, "w"), ensure_ascii=False)

def sec_key(n):
    m = re.match(r"S(\d+)([a-z]?)", n)
    return int(m.group(1)), m.group(2)

lines = []
for fn in sorted(os.listdir(os.path.join(STORY, "tts")), key=lambda n: sec_key(n[:-4])):
    for ln in open(os.path.join(STORY, "tts", fn)).read().splitlines():
        if ln.strip():
            lines.append({"section": fn[:-4], "text": ln.strip()})

# script string with line index per char; transcript string with segment index per char
script, s_line = "", []
for i, l in enumerate(lines):
    t = norm(l["text"]); script += t; s_line += [i] * len(t)
trans, t_seg = "", []
for i, t in enumerate(texts):
    t = norm(t); trans += t; t_seg += [i] * len(t)
sm = difflib.SequenceMatcher(None, script, trans, autojunk=False)
line_segs = {}
for blk in sm.get_matching_blocks():
    for k in range(blk.size):
        line_segs.setdefault(s_line[blk.a + k], []).append(t_seg[blk.b + k])

prev_end = 0.0
for i, l in enumerate(lines):
    ss = line_segs.get(i)
    if ss:
        l["start"], l["end"] = segs[min(ss)][0], segs[max(ss)][1]
    else:
        l["start"] = l["end"] = None
# fill gaps (lines the transcript missed) by interpolation
for i, l in enumerate(lines):
    if l["start"] is None:
        a = next((lines[j]["end"] for j in range(i - 1, -1, -1) if lines[j]["start"] is not None), 0.0)
        b = next((lines[j]["start"] for j in range(i + 1, len(lines)) if lines[j]["start"] is not None), dur)
        l["start"], l["end"], l["guessed"] = a, b, True
for i in range(1, len(lines)):      # keep monotonic, no overlaps
    if lines[i]["start"] < lines[i - 1]["end"]:
        lines[i]["start"] = lines[i - 1]["end"]
    lines[i]["end"] = max(lines[i]["end"], lines[i]["start"] + 0.3)
for l in lines:
    l["start"], l["end"] = round(l["start"], 2), round(l["end"], 2)

sections = {}
for l in lines:
    sec = sections.setdefault(l["section"], {"start": l["start"], "end": l["end"]})
    sec["end"] = l["end"]
json.dump({"audio": os.path.basename(audio), "duration": dur, "match_ratio": round(sm.ratio(), 3),
           "lines": lines, "sections": sections},
          open(os.path.join(out, "timing.json"), "w"), ensure_ascii=False, indent=1)

def ts(t):
    h, r = divmod(t, 3600); m, s = divmod(r, 60)
    return f"{int(h):02d}:{int(m):02d}:{s:06.3f}".replace(".", ",")
with open(os.path.join(out, "narration.srt"), "w") as f:
    for i, l in enumerate(lines, 1):
        f.write(f"{i}\n{ts(l['start'])} --> {ts(l['end'])}\n{l['text']}\n\n")
print(f"segments {len(segs)}, lines {len(lines)}, text match {sm.ratio():.3f}, "
      f"guessed lines {sum(1 for l in lines if l.get('guessed'))}")
