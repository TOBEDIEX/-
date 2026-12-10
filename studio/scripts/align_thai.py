"""Phrase timestamps for a Thai narration, aligned to the written script.
usage: .venv/bin/python scripts/align_thai.py <narration.wav> <script.txt> <words.json> [model]

Thai has no spaces between words, so the match is done letter by letter: faster-whisper transcribes the recording
in Thai with word timestamps, every heard letter gets a time (spread across its word), and the script's letters are
matched to the heard ones with difflib. Letters it missed (numbers heard as digits, misheard words) get times
interpolated between matched neighbours. The spaces in the script mark phrases: one output entry per phrase, in the
format of scripts/align.py ({"speech_end", "words": [{"w", "t", "end"}]}), so story.json cues and captions count
phrases. The first line of the script (the title) is skipped."""
import difflib, json, re, subprocess, sys
import numpy as np
from faster_whisper import WhisperModel

wav, script_path, out = sys.argv[1:4]
model = sys.argv[4] if len(sys.argv) > 4 else "small"
KEEP = re.compile(r"[ก-ฮะ-ูเ-ไ็-์0-9A-Za-z]")  # consonants, vowels, marks; no punctuation or ๆ

text = open(script_path, encoding="utf-8").read().split("\n", 1)[1]
phrases = [p for p in text.split() if KEEP.search(p)]
script_chars, owner = [], []
for i, p in enumerate(phrases):
    for ch in p:
        if KEEP.match(ch): script_chars.append(ch); owner.append(i)

raw = subprocess.run(["ffmpeg", "-v", "error", "-i", wav, "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], capture_output=True, check=True).stdout
audio = np.frombuffer(raw, np.int16).astype(np.float32) / 32768.0
SR = 16000
# speech segments between real pauses (the narration's pauses are at least 0.28 s after scripts/tighten)
log = subprocess.run(["ffmpeg", "-i", wav, "-af", "silencedetect=noise=-40dB:d=0.25", "-f", "null", "-"], capture_output=True, text=True).stderr
s0 = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", log)]
s1 = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
edges, t = [], 0.0
for a_, b_ in zip(s0, s1):
    if a_ - t > 0.08: edges.append((t, a_))
    t = b_
if len(audio) / SR - t > 0.08: edges.append((t, len(audio) / SR))
# transcribe each segment on its own: whisper never drifts or drops a whole minute on a short clip
wm = WhisperModel(model, device="cpu", compute_type="int8")
heard_chars, heard_seg = [], []
for si, (a_, b_) in enumerate(edges):
    clip = audio[int(max(0, a_ - 0.05) * SR):int((b_ + 0.05) * SR)]
    segs, _ = wm.transcribe(clip, language="th", vad_filter=False, beam_size=5, condition_on_previous_text=False)
    txt = "".join(s.text for s in segs)
    for c in txt:
        if KEEP.match(c): heard_chars.append(c); heard_seg.append(si)

# each script letter -> the segment it was heard in (interpolated by order where unmatched)
seg_of = [None] * len(script_chars)
sm = difflib.SequenceMatcher(None, script_chars, heard_chars, autojunk=False)
for tag, i0, i1, j0, j1 in sm.get_opcodes():
    if tag == "equal" or (tag == "replace" and i1 - i0 == j1 - j0):
        for k in range(i1 - i0): seg_of[i0 + k] = heard_seg[j0 + k]
matched = sum(x is not None for x in seg_of)
known = [i for i, x in enumerate(seg_of) if x is not None]
for i in range(len(seg_of)):
    if seg_of[i] is None:
        p = max((k for k in known if k < i), default=None); n = min((k for k in known if k > i), default=None)
        seg_of[i] = seg_of[p] if p is not None else seg_of[n]
for i in range(1, len(seg_of)): seg_of[i] = max(seg_of[i], seg_of[i - 1])     # never go backwards
# a letter's time: its segment's span, shared out by position among that segment's letters
times = [None] * len(script_chars)
for si, (a_, b_) in enumerate(edges):
    ks = [k for k, x in enumerate(seg_of) if x == si]
    for j, k in enumerate(ks): times[k] = (a_ + (b_ - a_) * j / len(ks), a_ + (b_ - a_) * (j + 1) / len(ks))
for i in range(len(times)):   # letters in segments that got none of the script (should not happen) borrow a neighbour
    if times[i] is None: times[i] = times[i - 1] if i else (0.0, 0.1)
win = 320; n = len(audio) // win
rms = np.sqrt((audio[:n * win].reshape(n, win) ** 2).mean(axis=1) + 1e-12)
loud = np.nonzero(20 * np.log10(rms) > -40)[0]
speech_end = float((loud[-1] + 1) * win / 16000) if len(loud) else len(audio) / 16000

words = []
for i, p in enumerate(phrases):
    ks = [k for k, o in enumerate(owner) if o == i]
    words.append({"w": p, "t": round(times[ks[0]][0], 3), "end": round(times[ks[-1]][1], 3)})
for i in range(1, len(words)):  # starts must not go backwards
    words[i]["t"] = max(words[i]["t"], words[i - 1]["t"] + 0.05)
words[0]["t"] = min(words[0]["t"], 0.05)
json.dump({"speech_end": round(speech_end, 3), "words": words}, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"{len(phrases)} phrases, {len(edges)} speech segments, {len(script_chars)} script letters, {len(heard_chars)} heard, {matched} matched ({matched / len(script_chars):.0%}); speech ends at {speech_end:.2f} s")
