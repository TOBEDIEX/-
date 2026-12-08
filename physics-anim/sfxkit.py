# Shared synthesized sound kit (no samples). Used by sfx.py (main film) and manim_sfx.py (Manim inserts).
import numpy as np

SR = 44100
rng = np.random.default_rng(7)


def t_(dur):
    return np.arange(int(dur * SR)) / SR


def bandnoise(n, lo, hi):
    spec = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    spec[(f < lo) | (f > hi)] = 0
    x = np.fft.irfft(spec, n)
    return x / (np.abs(x).max() + 1e-9)


def sweep(f0, f1, dur, shape=np.sin):
    tt = t_(dur)
    f = f0 * (f1 / f0) ** (tt / dur)
    return shape(2 * np.pi * np.cumsum(f) / SR)


def env(n, a=0.005, d=None):
    tt = np.arange(n) / SR
    e = np.minimum(1, tt / max(a, 1e-4))
    if d:
        e *= np.exp(-tt / d)
    return e


# ---------- sound kit ----------
def step(heavy=True):
    n = int(0.12 * SR)
    p = rng.uniform(0.9, 1.1)
    thump = np.sin(2 * np.pi * 75 * p * t_(0.12)) * env(n, 0.002, 0.03)
    grit = bandnoise(n, 150, 1400 if heavy else 3500) * env(n, 0.001, 0.018)
    return (thump * 0.9 + grit * 0.6) if heavy else (grit * 0.8 + thump * 0.3)


def pop_bang():  # '!'
    x = sweep(500, 1300, 0.09) * env(int(0.09 * SR), 0.002, 0.04)
    d = np.sin(2 * np.pi * 1568 * t_(0.5)) * env(int(0.5 * SR), 0.002, 0.15)
    return np.pad(x, (0, len(d) - len(x))) * 0.7 + d * 0.5


def bloop_q():  # '?'
    a = sweep(320, 480, 0.12) * env(int(0.12 * SR), 0.005, 0.08)
    b = sweep(480, 760, 0.16) * env(int(0.16 * SR), 0.005, 0.1)
    return np.concatenate([a, np.zeros(int(0.04 * SR)), b])


def dots():  # '…'
    out = np.zeros(int(0.9 * SR))
    for k in range(3):
        c = np.sin(2 * np.pi * 900 * t_(0.06)) * env(int(0.06 * SR), 0.002, 0.02)
        i = int(k * 0.28 * SR)
        out[i:i + len(c)] += c
    return out * 0.6


def whistle():  # '♪' — a short happy tune
    notes = [(784, .16), (988, .16), (1175, .28), (988, .14), (1319, .36)]
    out = []
    for f, d in notes:
        tt = t_(d)
        vib = 1 + 0.012 * np.sin(2 * np.pi * 6 * tt)
        x = np.sin(2 * np.pi * np.cumsum(f * vib) / SR) * np.minimum(1, tt / 0.02) * np.minimum(1, (d - tt) / 0.04)
        out.append(x + 0.15 * bandnoise(len(x), 2000, 6000) * np.minimum(1, tt / 0.02))
    return np.concatenate(out) * 0.5


def whoosh(dur=0.5, lo=300, hi=3000):
    n = int(dur * SR)
    x = bandnoise(n, lo, hi)
    e = np.sin(np.pi * np.arange(n) / n) ** 2
    return x * e


def boing():
    tt = t_(0.45)
    f = 180 + 320 * (1 - np.exp(-tt * 12)) + 25 * np.sin(2 * np.pi * 18 * tt)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(tt), 0.003, 0.18)


def chime(freqs=(1047, 1319, 1568), dur=1.6, stagger=0.06):
    out = np.zeros(int((dur + stagger * len(freqs)) * SR))
    for k, f in enumerate(freqs):
        tt = t_(dur)
        x = (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(2 * np.pi * f * 2.76 * tt)) * env(len(tt), 0.002, dur / 3)
        i = int(k * stagger * SR)
        out[i:i + len(x)] += x
    return out / len(freqs)


def thud(f=55, dur=0.45):
    tt = t_(dur)
    body = np.sin(2 * np.pi * np.cumsum(f * (1 + 0.6 * np.exp(-tt * 30))) / SR) * env(len(tt), 0.002, 0.12)
    click = bandnoise(len(tt), 200, 2500) * env(len(tt), 0.001, 0.012)
    return body + click * 0.4


def twang(f=110, dur=0.8):  # Karplus–Strong pluck
    n = int(dur * SR)
    p = int(SR / f)
    buf = rng.uniform(-1, 1, p)
    out = np.zeros(n)
    for i in range(n):
        out[i] = buf[i % p]
        buf[i % p] = 0.996 * 0.5 * (buf[i % p] + buf[(i + 1) % p])
    return out * 0.8


def sparkle(dur=0.9, k=9):
    out = np.zeros(int(dur * SR) + SR // 4)
    for j in range(k):
        f = rng.uniform(2500, 5200)
        x = np.sin(2 * np.pi * f * t_(0.2)) * env(int(0.2 * SR), 0.001, 0.05)
        i = int(rng.uniform(0, dur) * SR)
        out[i:i + len(x)] += x
    return out * 0.35


def ratchet():
    n = int(0.05 * SR)
    return bandnoise(n, 1500, 6000) * env(n, 0.0005, 0.006)


def slap():
    n = int(0.2 * SR)
    return bandnoise(n, 600, 5000) * env(n, 0.001, 0.025) + 0.5 * np.sin(2 * np.pi * 140 * t_(0.2)) * env(n, 0.001, 0.04)


def heartbeat():
    out = np.zeros(int(0.6 * SR))
    for at, g in ((0, 1), (0.2, 0.7)):
        x = np.sin(2 * np.pi * 48 * t_(0.25)) * env(int(0.25 * SR), 0.004, 0.05)
        i = int(at * SR)
        out[i:i + len(x)] += x * g
    return out
