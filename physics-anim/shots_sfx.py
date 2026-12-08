# Sound for the three.js bridge shots: out/shots/<name>.json (cues + king footsteps) -> out/shots/<name>.wav
import json, math, wave
from pathlib import Path
import numpy as np
from sfxkit import *

OUTDOOR = {"crane", "drop", "ice", "seesaw"}
for jf in sorted(Path("out/shots").glob("*.json")):
    D = json.load(open(jf)); name = jf.stem
    N = int((D["dur"] + 0.5) * SR); mix = np.zeros(N); tt = np.arange(N) / SR

    def add(at, x, g):
        i = int(at * SR)
        if 0 <= i < N:
            x = x[: N - i]; mix[i:i + len(x)] += x * g

    for at, kind in D["cues"]:
        if kind == "whoosh_slow": add(at, whoosh(2.2, 120, 900), 0.22)
        elif kind == "whoosh": add(at, whoosh(0.6, 300, 2500), 0.2)
        elif kind == "rise": add(at, sweep(300, 900, 1.4) * env(int(1.4 * SR), 0.2) * np.linspace(1, 0.2, int(1.4 * SR)), 0.08); add(at, sparkle(1.2), 0.3)
        elif kind == "chime": add(at, chime((784, 988, 1175), 1.4), 0.12)
        elif kind == "tip": add(at, sweep(400, 250, 0.3) * env(int(0.3 * SR), 0.01, 0.1), 0.15)
        elif kind == "fall": add(at, sweep(1800, 380, 2.0) * env(int(2.0 * SR), 0.01) * np.linspace(0.4, 1, int(2.0 * SR)), 0.08)
        elif kind == "thud": add(at, thud(45, 0.7), 0.6); add(at, bandnoise(int(0.4 * SR), 100, 1500) * env(int(0.4 * SR), 0.003, 0.1), 0.3)
    prev = {}
    for f, ks in enumerate(D["k"]):                      # footsteps from the rig's gait phase, like the film
        for idx, (ph, walking) in enumerate(ks):
            k = math.floor(ph / math.pi)
            if walking and idx in prev and k != prev[idx]: add(f / 30, step(True), 0.4)
            prev[idx] = k
    if name in OUTDOOR:                                  # crickets and wind, as in the film
        amb = np.zeros(N); t = 0.0
        while t < D["dur"]:
            f = rng.uniform(4200, 4800)
            for c in range(rng.integers(2, 5)):
                x = np.sin(2 * np.pi * f * t_(0.035)) * np.sin(np.pi * np.arange(int(0.035 * SR)) / int(0.035 * SR))
                i = int((t + c * 0.06) * SR)
                if i + len(x) < N: amb[i:i + len(x)] += x
            t += rng.uniform(0.25, 1.1)
        mix += amb * 0.035 + bandnoise(N, 80, 600) * 0.05 * (0.6 + 0.4 * np.sin(2 * np.pi * 0.07 * tt))
    else:
        pad = np.sin(2 * np.pi * 110 * tt) + 0.5 * np.sin(2 * np.pi * 164.8 * tt) + 0.3 * np.sin(2 * np.pi * 220.5 * tt)
        mix += pad * 0.012
    mix = np.tanh(mix * 1.3) / np.tanh(1.3)
    mix *= 0.6 / (np.abs(mix).max() + 1e-9)
    with wave.open(str(jf.with_suffix(".wav")), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype(np.int16).tobytes())
    print(name, D["dur"], "s")
