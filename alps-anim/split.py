# Split a TTS batch WAV into one WAV per line.
#   python3 split.py audio/batch_B.wav L04 L05 L06 ...  -> audio/L04.wav ... (leading/trailing silence trimmed, 60 ms pad)
# The speaker sometimes pauses inside a line longer than between lines, so "cut at the longest pauses" can fail.
# Instead: every pause >= 200 ms is a candidate; pick N-1 of them so each piece's share of the speech time
# best matches its line's share of the text (Thai letters, spaces ignored), preferring longer pauses.
import json, sys, wave
from pathlib import Path
import numpy as np

args = sys.argv[1:]
manual = None
if "--cuts" in args:  # --cuts 6.55,8.74,...  seconds, overrides the automatic choice
    k = args.index("--cuts")
    manual = [float(s) for s in args[k + 1].split(",")]
    del args[k : k + 2]
src, ids = Path(args[0]), args[1:]
here = Path(__file__).parent
text = {l["id"]: l["th"] for l in json.load(open(here / "lines.json"))["lines"]}
with wave.open(str(src)) as w:
    sr = w.getframerate()
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32)

hop = int(sr * 0.01)
rms = np.sqrt(np.convolve(x * x, np.ones(hop) / hop, mode="same"))[::hop]
thr = max(250.0, np.percentile(rms, 95) * 0.04)
quiet = rms < thr
voiced = np.where(~quiet)[0]
first, last = voiced[0], voiced[-1]

runs, i = [], first
while i < last:
    if quiet[i]:
        j = i
        while j < last and quiet[j]:
            j += 1
        if j - i >= 20:
            runs.append((i, j))
        i = j
    else:
        i += 1
if len(runs) < len(ids) - 1:
    sys.exit(f"only {len(runs)} pauses for {len(ids)} lines in {src}")

def speech(a, b):  # voiced frames between frame a and b
    return int(np.count_nonzero(~quiet[a:b]))

weights = np.array([len(text[i].replace(" ", "").replace("…", "")) for i in ids], float)
target = weights / weights.sum()
total = speech(first, last + 1)
n, m = len(ids), len(runs)
mids = [(a + b) // 2 for a, b in runs]
pos = [first] + mids + [last + 1]  # index 0 = start, 1..m = candidate cuts, m+1 = end

# DP: best[k][c] = min cost with piece k ending at position c
INF = float("inf")
best = [[INF] * (m + 2) for _ in range(n)]
back = [[-1] * (m + 2) for _ in range(n)]
def cost(k, a, c):
    share = speech(pos[a], pos[c]) / total
    pen = abs(share - target[k]) / target[k]
    bonus = 0 if c == m + 1 else 0.15 * min(1.0, (runs[c - 1][1] - runs[c - 1][0]) / 80)
    return pen - bonus
for c in range(1, m + 2):
    best[0][c] = cost(0, 0, c)
for k in range(1, n):
    for c in range(k + 1, m + 2):
        for a in range(k, c):
            v = best[k - 1][a] + cost(k, a, c) if best[k - 1][a] < INF else INF
            if v < best[k][c]:
                best[k][c], back[k][c] = v, a
ends, c = [], m + 1
for k in range(n - 1, -1, -1):
    ends.append(c)
    c = back[k][c]
ends = ends[::-1]
bounds = [0] + [pos[e] * hop for e in ends[:-1]] + [len(x)]
if manual:
    assert len(manual) == n - 1, "need one cut per line boundary"
    bounds = [0] + [int(c * sr) for c in manual] + [len(x)]

pad = int(sr * 0.06)
for k, lid in enumerate(ids):
    seg = x[bounds[k] : bounds[k + 1]]
    loud = np.where(np.abs(seg) > thr * 1.5)[0]
    seg = seg[max(0, loud[0] - pad) : loud[-1] + pad] if len(loud) else seg
    with wave.open(str(src.parent / f"{lid}.wav"), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes(np.clip(seg, -32768, 32767).astype(np.int16).tobytes())
    print(f"{lid}: {len(seg) / sr:5.2f} s  (text share {target[k]:.2f})")
