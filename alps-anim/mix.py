# Sound for the episode: synthesized effects + ambience + the Thai voice, laid on out/timeline.json.
#   python3 mix.py full           -> out/audio_full.wav   (every shot, in order)
#   python3 mix.py short          -> out/audio_short.wav  (the shots in SHORT, see below)
# Nothing is sampled: every effect is made here (numpy), reusing the kit from ../physics-anim/sfxkit.py.
import json, sys, wave
from pathlib import Path
import numpy as np

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parent / "physics-anim"))
import sfxkit as K  # noqa: E402
from sfxkit import SR, t_, bandnoise, sweep, env  # noqa: E402

rng = np.random.default_rng(3)
TL = json.load(open(HERE / "out" / "timeline.json"))
SHOTS = {s["id"]: s for s in TL["shots"]}
# the YouTube Short: hook -> starving elephant -> night passes -> 3 a.m. -> goat -> dawn's way down
SHORT = ["S01", "S02", "S15", "S16", "S17", "S18", "S19", "S20", "S22", "S23"]


def lp(x, a=0.05):  # one-pole low-pass
    y = np.empty_like(x); acc = 0.0
    for i, v in enumerate(x):
        acc += a * (v - acc); y[i] = acc
    return y


def fade(x, a=0.02, b=0.05):
    n = len(x); e = np.ones(n)
    na, nb = min(n, int(a * SR)), min(n, int(b * SR))
    if na: e[:na] = np.linspace(0, 1, na)
    if nb: e[-nb:] *= np.linspace(1, 0, nb)
    return x * e


# ---------- effects ----------
def wind(dur, strength=1.0, seed=0):
    n = int(dur * SR)
    r = np.random.default_rng(seed)
    base = np.fft.irfft(np.fft.rfft(r.standard_normal(n)) * (1 / (1 + np.fft.rfftfreq(n, 1 / SR) / 300)), n)
    base /= np.abs(base).max() + 1e-9
    gust = 0.55 + 0.45 * np.sin(2 * np.pi * np.cumsum(0.12 + 0.1 * np.sin(t_(dur) * 0.3)) / SR + seed)
    howl = np.sin(2 * np.pi * np.cumsum(420 + 140 * np.sin(t_(dur) * 0.7 + seed)) / SR) * 0.05 * strength
    return fade((base * gust * 0.6 + howl) * strength, 0.6, 0.6)


def fire_bed(dur):
    n = int(dur * SR)
    x = bandnoise(n, 200, 2500) * 0.12
    for _ in range(int(dur * 14)):
        i = rng.integers(0, max(1, n - 3000))
        c = bandnoise(1500, 1200, 7000) * env(1500, 0.0005, 0.004) * rng.uniform(0.2, 0.7)
        x[i:i + 1500] += c
    return fade(x, 0.4, 0.4)


def pad(dur, chord=(110, 130.8, 164.8, 220), bright=0.0):
    tt = t_(dur); x = np.zeros(len(tt))
    for k, f in enumerate(chord):
        det = 1 + 0.003 * np.sin(tt * 0.4 + k)
        saw = 2 * ((tt * f * det) % 1) - 1
        x += (np.sin(2 * np.pi * f * det * tt) * 0.6 + saw * (0.08 + bright * 0.15)) / len(chord)
    x = lp(x, 0.03 + bright * 0.05)
    sw = np.minimum(1, tt / 1.5) * np.minimum(1, (dur - tt) / 1.0)
    return x * sw * 2.2


def crash():
    n = int(1.6 * SR)
    boom = np.sin(2 * np.pi * 48 * t_(1.6) * (1 - 0.3 * t_(1.6))) * env(n, 0.002, 0.35)
    grit = bandnoise(n, 120, 3000) * env(n, 0.001, 0.25)
    pebbles = np.zeros(n)
    for _ in range(40):
        i = rng.integers(int(0.05 * SR), int(1.2 * SR))
        p = bandnoise(800, 1500, 6000) * env(800, 0.0003, 0.006) * rng.uniform(0.1, 0.5)
        pebbles[i:i + 800] += p
    return boom * 1.0 + grit * 0.6 + pebbles


def rock_whistle():
    return sweep(1400, 500, 0.5) * env(int(0.5 * SR), 0.15) * 0.25 + bandnoise(int(0.5 * SR), 500, 3000) * np.linspace(0, 1, int(0.5 * SR)) * 0.2


def trumpet():
    dur = 1.3; tt = t_(dur)
    f = 330 * (1 + 0.35 * np.minimum(1, tt / 0.25)) * (1 + 0.04 * np.sin(2 * np.pi * 7 * tt)) * (1 - 0.15 * np.maximum(0, tt - 0.9))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = sum(np.sin(ph * h) / h ** 0.8 for h in range(1, 12))
    x += bandnoise(len(tt), 800, 4000) * 0.4
    return fade(np.tanh(x * 1.5) * env(len(tt), 0.05) * np.minimum(1, (dur - tt) / 0.3), 0.01, 0.1) * 0.6


def snort():
    n = int(0.5 * SR)
    return bandnoise(n, 150, 1800) * env(n, 0.01, 0.12) * 0.9 + np.sin(2 * np.pi * 60 * t_(0.5)) * env(n, 0.005, 0.1) * 0.5


def bleat():
    dur = 0.9; tt = t_(dur)
    f = 520 * (1 + 0.03 * np.sin(2 * np.pi * 17 * tt)) * (1 - 0.12 * tt)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = sum(np.sin(ph * h) * (0.9 if h in (2, 3) else 0.4) / h for h in range(1, 9))
    am = 0.6 + 0.4 * np.sin(2 * np.pi * 17 * tt)
    return fade(x * am * env(len(tt), 0.04) * np.minimum(1, (dur - tt) / 0.2), 0.01, 0.08) * 0.45


def puff():
    n = int(0.45 * SR)
    return bandnoise(n, 200, 1500) * np.sin(np.linspace(0, np.pi, n)) * 0.5


def sniff():
    out = np.zeros(int(0.6 * SR))
    for k in range(3):
        n = int(0.12 * SR); i = int(k * 0.16 * SR)
        out[i:i + n] += bandnoise(n, 1500, 6000) * np.sin(np.linspace(0, np.pi, n)) * 0.45
    return out


def straw():
    n = int(0.5 * SR)
    x = np.zeros(n)
    for _ in range(60):
        i = rng.integers(0, n - 400)
        x[i:i + 400] += bandnoise(400, 2000, 9000) * env(400, 0.0002, 0.003) * rng.uniform(0.1, 0.4)
    return x * np.sin(np.linspace(0, np.pi, n))


def sizzle():
    n = int(1.6 * SR)
    x = bandnoise(n, 3000, 10000) * 0.18 * (0.7 + 0.3 * np.sin(t_(1.6) * 40))
    for _ in range(50):
        i = rng.integers(0, n - 500)
        x[i:i + 500] += bandnoise(500, 2000, 9000) * env(500, 0.0002, 0.002) * rng.uniform(0.1, 0.5)
    return fade(x, 0.05, 0.4)


def chew():
    n = int(0.35 * SR)
    return bandnoise(n, 300, 2500) * (np.abs(np.sin(np.linspace(0, 3 * np.pi, n))) ** 3) * 0.4


def rumble():
    dur = 1.2; n = int(dur * SR)
    f = 55 + 25 * np.sin(t_(dur) * 9)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.linspace(0, np.pi, n)) * 0.7 + bandnoise(n, 40, 300) * 0.25 * np.sin(np.linspace(0, np.pi, n))


def steps(dur=1.4, rate=2.6):
    out = np.zeros(int(dur * SR))
    for k in range(int(dur * rate)):
        n = int(0.14 * SR); i = int(k / rate * SR)
        c = bandnoise(n, 400, 5000) * env(n, 0.003, 0.05) * 0.35 + np.sin(2 * np.pi * 90 * t_(0.14)) * env(n, 0.002, 0.03) * 0.2
        out[i:i + n] += c[: len(out) - i]
    return out


def gust():
    n = int(1.4 * SR)
    return bandnoise(n, 300, 5000) * np.sin(np.linspace(0, np.pi, n)) ** 2 * 0.9


def cheer(dur=3.0):
    n = int(dur * SR); x = np.zeros(n)
    for k in range(24):
        f0 = rng.uniform(140, 260); tt = t_(dur)
        ph = 2 * np.pi * np.cumsum(f0 * (1 + 0.06 * np.sin(tt * rng.uniform(3, 8)))) / SR
        v = sum(np.sin(ph * h) * w for h, w in [(1, 1), (2, 0.6), (3, 0.5), (4, 0.25)])
        start = rng.uniform(0, 0.3)
        e = np.clip((tt - start) / 0.15, 0, 1) * np.clip((dur - tt) / 1.2, 0, 1)
        x += v * e * rng.uniform(0.3, 1)
    x = x / 24 + bandnoise(n, 500, 3000) * 0.2 * np.clip((dur - t_(dur)) / 1.2, 0, 1)
    return x * 1.4


def sting(low=False):
    f = (98, 116.5, 138.6) if low else (220, 261.6, 311.1)
    dur = 1.6; tt = t_(dur)
    x = sum(np.sin(2 * np.pi * fr * tt) + 0.3 * np.sin(4 * np.pi * fr * tt) for fr in f) / 3
    return x * env(len(tt), 0.01, 0.6) * 0.45


def end_hit():
    dur = 2.5; tt = t_(dur)
    x = np.sin(2 * np.pi * 55 * tt) * env(len(tt), 0.003, 0.9) + sum(np.sin(2 * np.pi * f * tt) for f in (110, 164.8, 220)) / 3 * env(len(tt), 0.01, 1.2) * 0.4
    return x * 0.8


def ice():
    out = np.zeros(int(1.5 * SR))
    for k in range(5):
        c = K.chime((1568 * (1 + k * 0.13), 2093), 0.5, 0.02) * 0.15
        i = int(k * 0.22 * SR); out[i:i + len(c)] += c[: len(out) - i]
    return out


def shiver():
    n = int(1.2 * SR)
    return bandnoise(n, 200, 1200) * (0.5 + 0.5 * np.sign(np.sin(t_(1.2) * 2 * np.pi * 14))) * np.sin(np.linspace(0, np.pi, n)) * 0.3


def freeze():
    return K.sparkle(1.2, 10) * 0.4


def warm():
    return pad(2.5, (220, 277.2, 329.6), 0.3) * 0.6


def sigh():
    n = int(0.9 * SR)
    return bandnoise(n, 300, 1400) * np.sin(np.linspace(0, np.pi, n)) * np.linspace(1, 0.3, n) * 0.35


def clank():
    out = np.zeros(int(0.8 * SR))
    for k in range(4):
        c = K.chime((900 + k * 140, 2300 + k * 90), 0.4, 0.0) * 0.2
        i = int(k * 0.11 * SR); out[i:i + len(c)] += c[: len(out) - i]
    return out


def flop():
    return K.thud(60, 0.5) * 0.9 + bandnoise(int(0.5 * SR), 300, 3000)[: len(K.thud(60, 0.5))] * env(len(K.thud(60, 0.5)), 0.002, 0.08) * 0.4


SFX = {
    "rock_whistle": rock_whistle, "crash": crash, "trumpet": trumpet, "heartbeat": lambda: K.heartbeat() * 0.8,
    "gust": gust, "puff": puff, "boing": lambda: K.boing() * 0.6, "dots": lambda: K.dots() * 0.6,
    "steps": steps, "bump": lambda: K.thud(70, 0.3) * 0.8, "warm": warm, "shiver": shiver, "freeze": freeze, "sigh": sigh,
    "throw": lambda: K.whoosh(0.35, 400, 3000) * 0.6, "straw": straw, "catch": lambda: K.slap() * 0.7, "sizzle": sizzle,
    "chew": chew, "rumble": rumble, "sniff": sniff, "sting": lambda: sting(False), "sting_low": lambda: sting(True),
    "clank": clank, "bleat": bleat, "flop": flop, "snort": snort, "cheer": lambda: cheer(3.0), "cheer_tail": lambda: cheer(1.6) * 0.6,
    "ice": ice, "end_hit": end_hit,
}
BEDS = {  # these last until the end of their shot
    "wind_hi": lambda d: wind(d, 1.2, 1), "wind_lo": lambda d: wind(d, 0.7, 2), "fire_bed": fire_bed,
    "pad": lambda d: pad(d), "pad_up": lambda d: pad(d, (130.8, 164.8, 196, 261.6), 0.5),
}


def read_wav(p):
    with wave.open(str(p)) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
        sr = w.getframerate()
    if sr != SR:
        x = np.interp(np.arange(int(len(x) * SR / sr)) / SR, np.arange(len(x)) / sr, x)
    return x


def build(ids):
    total = sum(SHOTS[i]["dur"] for i in ids)
    n = int((total + 0.5) * SR)
    voice, fx, amb = np.zeros(n), np.zeros(n), np.zeros(n)
    amb += wind(total + 0.5, 0.45, 9)[:n]  # a low wind under everything
    t0 = 0.0
    for sid in ids:
        sh = SHOTS[sid]
        for name, at, gain in sh["sfx"]:
            i = int((t0 + at) * SR)
            if name in BEDS:
                x = BEDS[name](max(0.5, sh["dur"] - at + 0.4)) * gain
                tgt = amb
            else:
                x = SFX[name]() * gain
                tgt = fx
            x = x[: n - i]
            tgt[i:i + len(x)] += x
        for lid, at in sh["say"]:
            x = read_wav(HERE / "audio" / f"{lid}.wav")
            x = x / (np.sqrt(np.mean(x[np.abs(x) > 0.01] ** 2)) + 1e-9) * 0.16  # even out loudness between takes
            i = int((t0 + at) * SR); x = x[: n - i]
            voice[i:i + len(x)] += x
        t0 += sh["dur"]
    # duck the effects and ambience under the voice
    k = int(0.25 * SR)
    cs = np.concatenate([[0.0], np.cumsum(np.abs(voice))])
    idx = np.arange(n)
    venv = (cs[np.minimum(n, idx + k // 2)] - cs[np.maximum(0, idx - k // 2)]) / k
    duck = 1 - 0.45 * np.clip(venv / 0.05, 0, 1)
    mixd = voice * 1.0 + fx * 0.55 * (0.6 + 0.4 * duck) + amb * 0.35 * duck
    mixd = np.tanh(mixd * 1.2) / 1.2
    return mixd, total


def write(path, x):
    x = x / (np.abs(x).max() + 1e-9) * 0.89
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype(np.int16).tobytes())


if __name__ == "__main__":
    which = sys.argv[1] if len(sys.argv) > 1 else "full"
    ids = [s["id"] for s in TL["shots"]] if which == "full" else SHORT
    x, total = build(ids)
    out = HERE / "out" / f"audio_{which}.wav"
    write(out, x)
    print(out, f"{total:.2f} s")
