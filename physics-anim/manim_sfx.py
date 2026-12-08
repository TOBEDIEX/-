# Score each Manim insert from the cue log written while it rendered (manim/cues/<Scene>.json) -> out/inserts/<Scene>.wav
# Same synthesized kit as the main film (sfxkit.py): soft ticks for text, whooshes for drawing, a bloop when the king changes pose.
import json, sys, wave
from pathlib import Path
import numpy as np
from sfxkit import *

OUT = Path("out/inserts"); OUT.mkdir(parents=True, exist_ok=True)


def tick(f=1400):
    n = int(0.09 * SR)
    return np.sin(2 * np.pi * f * t_(0.09)) * env(n, 0.002, 0.025)


DRAW = {"Create", "GrowArrow", "GrowFromEdge", "Write", "DrawBorderThenFill"}
for cue_file in sorted(Path("manim/cues").glob("*.json")):
    cues = json.load(open(cue_file))
    dur = cues[-1]["t"] + 0.5
    N = int(dur * SR); mix = np.zeros(N)

    def add(at, x, g):
        i = int(at * SR)
        if 0 <= i < N:
            x = x[: N - i]; mix[i:i + len(x)] += x * g

    notes = [1047, 1175, 1319, 1568, 1760]
    k = 0
    for c in cues[:-1]:
        t, kinds = c["t"], set(c["kinds"])
        if c["king"] and len(c["kinds"]) <= 2 and t > 0.5:
            add(t, bloop_q(), 0.12)                       # pose change
        elif c["king"]:
            add(t, whoosh(0.4, 400, 3000), 0.12)          # king pops in
        elif kinds & DRAW:
            add(t, whoosh(0.45, 300, 2500), 0.1)
            add(t + 0.05, tick(notes[k % 5] / 2), 0.1); k += 1
        elif "FadeOut" in kinds and len(c["kinds"]) > 4:
            add(t, whoosh(0.7, 150, 1500), 0.15)          # clear the board
        elif kinds & {"FadeIn", "Transform", "ReplacementTransform"}:
            add(t, tick(notes[k % 5]), 0.12); k += 1
        elif "_AnimationBuilder" in kinds and cue_file.stem == "M4FreeFall":
            fall = sweep(1600, 500, 2.0) * env(int(2.0 * SR), 0.05) * np.linspace(0.3, 1, int(2.0 * SR))
            add(t, fall, 0.06); add(t + 2.0, thud(50, 0.5), 0.4)   # the drop lands after 2 s
        elif kinds & {"Rotate", "_AnimationBuilder"}:
            add(t, whoosh(0.5, 200, 1800), 0.12)
            if "Rotate" in kinds and cue_file.stem == "M5Equilibrium":
                add(t + 0.8, thud(70, 0.3), 0.3)                    # the plank tips and hits
    # soft bed: low pad so the inserts are not dead silent next to the film's ambience
    tt = np.arange(N) / SR
    pad = (np.sin(2 * np.pi * 110 * tt) + 0.5 * np.sin(2 * np.pi * 164.8 * tt) + 0.3 * np.sin(2 * np.pi * 220.5 * tt)) * (0.7 + 0.3 * np.sin(2 * np.pi * 0.15 * tt))
    mix += pad * 0.012 * np.clip(tt / 1.0, 0, 1) * np.clip((dur - tt) / 1.0, 0, 1)
    mix = np.tanh(mix * 1.5) / np.tanh(1.5)
    mix *= 0.7 / (np.abs(mix).max() + 1e-9)
    with wave.open(str(OUT / f"{cue_file.stem}.wav"), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype(np.int16).tobytes())
    print(cue_file.stem, round(dur, 2), "s,", len(cues) - 1, "cues")
