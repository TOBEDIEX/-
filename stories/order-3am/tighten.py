"""Shorten pauses in a narration wav without touching speech.
A pause of d seconds becomes 0.28 + 0.3*(d-0.28): long pauses stay relatively long.
Writes the new wav and a json list of speech segments (start, end) in the new timing."""
import array, json, re, subprocess, sys, wave
src, dst, segs_out = sys.argv[1:4]
log = subprocess.run(["ffmpeg", "-i", src, "-af", "silencedetect=noise=-40dB:d=0.28", "-f", "null", "-"],
                     capture_output=True, text=True).stderr
starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", log)]
ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
with wave.open(src) as w:
    rate, params = w.getframerate(), w.getparams()
    pcm = array.array("h", w.readframes(w.getnframes()))
out, pos, t_new, speech = array.array("h"), 0, 0.0, []
for s, e in zip(starts, ends):
    d = e - s
    keep = min(d, 0.28 + 0.3 * (d - 0.28))
    a, b = int(s * rate), int(e * rate)
    head = int(keep / 2 * rate)            # keep half the new pause after speech, half before the next
    if pos < a:
        speech.append([round(t_new, 3), round(t_new + (a - pos) / rate, 3)])
    out.extend(pcm[pos:a + head]); t_new += (a + head - pos) / rate
    tail = int(keep * rate) - head
    out.extend(pcm[b - tail:b]); t_new += tail / rate
    pos = b
if pos < len(pcm):
    speech.append([round(t_new, 3), round(t_new + (len(pcm) - pos) / rate, 3)])
out.extend(pcm[pos:])
with wave.open(dst, "wb") as w:
    w.setparams(params); w.writeframes(out.tobytes())
json.dump(speech, open(segs_out, "w"))
print(f"{len(pcm)/rate:.1f}s -> {len(out)/rate:.1f}s, {len(speech)} speech segments")
