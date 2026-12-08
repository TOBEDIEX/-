# Synthesize the sound-effect track for the story film from out/fx.json (written by probe.mjs).
# Everything is generated here (no samples): footsteps, pops, whooshes, crate scrape, rope twangs, slow-mo, ambience.
#   python3 sfx.py  ->  out/sfx.wav
import json, math, wave
import numpy as np

SR = 44100
rng = np.random.default_rng(7)
D = json.load(open('out/fx.json'))
S, FR, FPS = D['story'], D['frames'], D['fps']
N = int((D['dur'] + 1) * SR)
mix = np.zeros(N)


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


def add(at, x, g=1.0):
    i = int(at * SR)
    if i < 0 or i >= N:
        return
    x = x[: N - i]
    mix[i:i + len(x)] += x * g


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


# ---------- events from the probes ----------
nF = len(FR)
# footsteps: a step each time a walking phase crosses a multiple of pi
for who, heavy, gain in (('k', True, 0.45), ('m', False, 0.22)):
    prev = {}
    for f in range(nF):
        for idx, (ph, walking) in enumerate(FR[f][who]):
            k = math.floor(ph / math.pi)
            if walking and idx in prev and k != prev[idx]:
                add(f / FPS + rng.uniform(0, 0.01), step(heavy), gain)
            prev[idx] = k
# emotes: sound on the frame they appear
seen = None
for f in range(nF):
    e = FR[f]['e']
    ch = e[0][0] if e else None
    if ch and ch != seen:
        at = f / FPS
        snd = {'!': pop_bang, '?': bloop_q, '…': dots, '♪': whistle}.get(ch)
        if snd:
            add(at, snd(), 0.32)
    seen = ch
# crate scrape (speed) and creak (static strain); slow motion lowers the pitch of everything continuous
cv = np.array([abs(fr['cv']) for fr in FR])
strain = np.array([fr['strain'] for fr in FR])
slow = np.array([fr['slow'] for fr in FR])
tt = np.arange(N) / SR
ff = np.arange(nF) / FPS
vS = np.interp(tt, ff, cv)
sS = np.interp(tt, ff, strain)
slS = np.interp(tt, ff, slow)
scrape_hi = bandnoise(N, 120, 1800)
scrape_lo = bandnoise(N, 60, 500)
grain = 0.6 + 0.4 * np.abs(np.sin(2 * np.pi * 23 * tt + 3 * np.sin(2 * np.pi * 0.7 * tt)))
mix += (scrape_hi * (1 - slS) + scrape_lo * slS) * np.clip(vS / 3, 0, 1) ** 0.7 * grain * 0.22
creak_f = 70 + 30 * sS
creak = np.sign(np.sin(2 * np.pi * np.cumsum(creak_f) / SR)) * 0.3 * (0.5 + 0.5 * np.sin(2 * np.pi * 3.3 * tt)) ** 4
mix += creak * np.clip(sS, 0, 1) ** 1.5 * 0.12

# ---------- one-off cues (story timeline) ----------
T5, T6, T6S, TEC = S['T5'], S['T6'], S['T6_STOP'], S['T_END_CARD']
for at in (0.5, 38.2, 60.2, 82.2, T5 + 0.5, T6 + 0.2):  # act titles
    add(at, chime((880, 1109, 1319), 1.4), 0.12)
for at in (T5 - 0.5, T6 - 0.4):  # view changes
    add(at, whoosh(0.8, 200, 2500), 0.25)
add(1.0, whoosh(0.9, 200, 1200), 0.12)                    # lifts the flag
add(2.38, thud(52, 0.6), 0.6); add(2.4, whoosh(0.25, 300, 2000), 0.2)  # slams it into the ground
for k in range(6):                                          # taps the tape
    add(12.0 + k * 0.35, ratchet() * 0.7 + 0.3 * thud(180, 0.08)[:int(0.05 * SR)], 0.3)
add(16.9, whoosh(0.35, 500, 3500), 0.18); add(17.35, thud(90, 0.15), 0.2)  # hops round to face back
add(32.0, whoosh(0.35, 500, 3500), 0.15); add(32.55, thud(90, 0.15), 0.18)
add(17.0, chime((1319, 1760), 0.8, 0.04), 0.13)           # displacement arrow appears
add(S['T_CROSS'], chime((1568, 1319, 1047), 1.0), 0.18)   # passes the flag: sign flips
add(30.2, sweep(400, 250, 0.4) * env(int(0.4 * SR), 0.01, 0.2), 0.15)  # shrug
add(38.5, sweep(300, 180, 0.7) * env(int(0.7 * SR), 0.05, 0.3), 0.1)  # crouches
add(39.3, boing(), 0.3); add(39.3, whoosh(0.5, 400, 3000), 0.2)  # jumps for the arrow
add(40.08, thud(70, 0.3), 0.4)                             # lands
add(51.6, thud(120, 0.15), 0.3)                            # plants the tail, foot on it
add(40.0, sparkle(1.0), 0.5)                               # grabs it
for k in range(32):                                        # rotating: ratchet clicks
    add(42 + k * 0.25, ratchet(), 0.25)
add(50.5, sweep(300, 900, 3.0) * np.linspace(0.2, 1, int(3 * SR)) * np.linspace(1, 0.3, int(3 * SR)), 0.1)  # stretch 4 -> 6 m
add(53.5, chime((1047, 1568), 1.0, 0.05), 0.2)
add(57.0, whoosh(0.5, 150, 900), 0.15)                     # wind-up
add(57.55, whoosh(0.6, 400, 4000), 0.4)                    # javelin throw
add(59.2, sparkle(0.6, 14), 0.6)
add(62.2, chime((523, 659), 0.9, 0.12), 0.15)              # W and N appear
tb = S['tBreak']
add(tb - 0.05, thud(48, 0.6), 0.6)                         # breaks free
add(tb, whoosh(0.3, 200, 1500), 0.25)
for at in (88.6, 91.0):
    add(at, sweep(200, 320, 0.25) * env(int(0.25 * SR), 0.01, 0.1), 0.12)
add(S['tRest'], thud(60, 0.3), 0.35)                       # crate stops
add(102.4, thud(70, 0.3), 0.35)                            # sits down
add(110.0, twang(98), 0.25); add(112.0, twang(131), 0.25)  # ropes go taut
add(118.3, sparkle(0.8), 0.45); add(121.5, chime((784, 988), 0.6, 0.05), 0.15)  # carries the 40 N arrow
add(122.2, chime((1047, 1319, 1568, 2093), 1.8), 0.2)      # resultant 50 N
add(126.5, sweep(300, 200, 0.5) * env(int(0.5 * SR), 0.01, 0.3), 0.15)  # "still not enough"
add(129.6, thud(60, 0.3), 0.3)                             # king joins the push
tl = S['tLetGo']
add(tl, whoosh(0.4), 0.3); add(tl + 0.35, thud(65, 0.4), 0.45); add(tl + 0.45, thud(80, 0.3), 0.3)  # everyone falls flat
# act 6
u0, u1 = S['slowStartU'], S['slowEndU']
down = sweep(220, 45, 1.4) * env(int(1.4 * SR), 0.01) * np.linspace(1, 0, int(1.4 * SR)) + 0.4 * whoosh(1.4, 80, 600)
add(T6 + u0 - 0.1, down, 0.45)
k = 0
while T6 + u0 + 0.5 + k * 0.85 < T6 + u1 - 0.2:
    add(T6 + u0 + 0.5 + k * 0.85, heartbeat(), 0.5); k += 1
add(T6 + 0.05, whoosh(0.3, 300, 2000), 0.15)  # scrambles up
add(T6 + 0.62, whoosh(1.2, 120, 900), 0.35)   # the dive, in slow motion
add(T6 + 0.94, twang(82, 1.2), 0.35)           # grabs the rope (in slow motion: low)
add(T6 + u1 - 0.3, sweep(60, 240, 0.8) * env(int(0.8 * SR), 0.05) * np.linspace(1, 0, int(0.8 * SR)), 0.35)  # back to normal speed
add(T6S, thud(50, 0.5), 0.5)                               # stops 8 cm short
add(T6S + 1.4, sweep(1400, 1800, 0.15) * env(int(0.15 * SR), 0.003, 0.08), 0.12)  # zoom-in "tiny gap" ping
add(T6S + 2.6, sweep(500, 650, 0.5, lambda p: np.sign(np.sin(p))) * 0.15 * env(int(0.5 * SR), 0.01, 0.2), 0.5)  # pumpkin wobbles off
add(T6S + 3.2, sweep(1800, 380, 1.4) * env(int(1.4 * SR), 0.01) * np.linspace(1, 0.4, int(1.4 * SR)), 0.08)  # falling whistle
add(T6S + 4.6, thud(45, 0.6), 0.25); add(T6S + 4.6, slap(), 0.1)  # far-away splat
add(T6S + 0.6, thud(60, 0.4), 0.45)                        # plops down on his backside
add(T6S + 4.7, slap(), 0.45)                               # facepalm
add(T6S + 9.6, whoosh(0.3, 500, 3000), 0.12)               # turns for home
add(TEC + 0.2, chime((523, 659, 784, 1047), 2.5, 0.12), 0.3)  # end card

# ---------- ambience: crickets + soft wind, out at the end card ----------
amb = np.zeros(N)
t = 0.0
while t < D['dur']:
    f = rng.uniform(4200, 4800)
    for c in range(rng.integers(2, 5)):
        x = np.sin(2 * np.pi * f * t_(0.035)) * np.sin(np.pi * np.arange(int(0.035 * SR)) / int(0.035 * SR))
        i = int((t + c * 0.06) * SR)
        if i + len(x) < N:
            amb[i:i + len(x)] += x
    t += rng.uniform(0.25, 1.1)
wind = bandnoise(N, 80, 600) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.07 * tt))
fade = np.clip((TEC - tt) / 1.2, 0, 1) * np.clip(tt / 1.2, 0, 1) * (1 - 0.7 * slS)
mix += (amb * 0.035 + wind * 0.05) * fade

# ---------- master ----------
mix = np.tanh(mix * 1.2) / np.tanh(1.2)
mix *= 0.89 / np.abs(mix).max()
pcm = (mix * 32767).astype(np.int16)
with wave.open('out/sfx.wav', 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('out/sfx.wav', len(pcm) / SR, 's')
