# The Pumpkin King and the Crate

A wordless short film (1920x1080, 30 fps, about 6:50 with the inserts) about vectors, forces, equilibrium and motion. All on-screen text is English.
The story acts are drawn as SVG frames (`src/`). Between acts, short Manim "replay" inserts (`manim/`) turn what the king just did into graphs and equations.
The king is drawn with a side-view rig (`src/rig.js`): two-joint IK legs and arms, planted feet, a lagging cape, squash and stretch.
The king stumbles onto the physics, and the on-screen labels react to what he does. There is no narration. Sound effects are synthesized (`sfx.py`); add music in CapCut.
Motion comes from a 1D friction simulator: m = 20 kg, g = 10 m/s², static friction up to 60 N, kinetic friction 40 N.

| Act | Time | What happens | Physics |
|---|---|---|---|
| 1 | 0–~37 s | Walks 6 m right, turns, walks 9 m left past the flag | each leg adds to the distance (6 + 9 = 15 m), but the displacement falls and turns negative (−3 m) |
| 2 | ~20–~45 s | Picks up the displacement arrow, turns it, stretches it 4→6 m, tosses it | vector = magnitude + direction |
| 3 | ~45–~80 s | Pushes the 20 kg crate; static friction grows to match until he passes 60 N | W = N = 200 N, ΣF = 0, the crate breaks free at 60 N |
| 4 | ~80–106 s | Pushes at 40 N (constant v), then 55 N (v rises), lets go (the crate stops) | ΣF = 0 means constant velocity; ΣF ≠ 0 means acceleration |
| 5 | 106–~133 s | Top view: minions pull 30 N E and 40 N N; the king adds a push | tip-to-tail 50 N < 60 N, so the crate stays put; with the push, 80 N gives a = 2 m/s² |
| 6 | ~133–~165 s | The crate slides toward a cliff in slow motion; the king pulls back on a rope | friction alone would overshoot the edge; the extra 20 N stops it 8 cm short |
| 7 | after the cliff | On a frozen pond the king (60 kg) shoves the crate (20 kg); both slide apart into snowbanks | Newton's 3rd law: equal and opposite forces on different objects; a = F/m gives 3 vs 1 m/s² |
| 8 | after the ice | Seesaw: the king at 2 m slams down and launches a minion; he shuffles in to 1 m and it balances | moment = F × d; ΣM = 0 and ΣF = 0; the plank's weight acts at its centre of gravity |
| — | end | Summary card | |

Manim inserts, spliced in by `assemble.py`:

| Insert | After | Topic |
|---|---|---|
| M1 | Act 1 | x–t and v–t of the king's walk: slope = velocity, signed area = displacement, average speed vs average velocity, a = Δv/Δt |
| M2 | Act 2 | components A cos θ / A sin θ and back; vector subtraction A − B = A + (−B) |
| M3 | Act 4 | the crate's v–t graph by phase; slope 0.75 m/s² checked against ΣF/m; the 4 equations of motion applied to the stop (t = 1.49 s, s = 2.2 m) |
| M4 | Act 6 | free fall from the 20 m cliff: strobe, v–t slope g, v = gt, h = ½gt², v² = 2gh; mass does not matter |
| M5 | Act 8 | moments, the two conditions for equilibrium, centre of gravity |

Characters come from `../tiktok-anim/src/` (`king.js`, `sun.js`). To put a name on the end card, set `CREDIT` in `src/story.js`.

```bash
node render.mjs                 # out/physics.mp4 (silent picture)
node probe.mjs && python3 sfx.py   # out/fx.json -> out/sfx.wav (footsteps, pops, scrape, ropes, slow-mo, ambience)
ffmpeg -i out/physics.mp4 -i out/sfx.wav -map 0:v -map 1:a -c:v copy -af loudnorm=I=-18:TP=-1.5 -c:a aac -b:a 192k -shortest out/story.mp4
node render.mjs --stills 10 30  # PNG stills at those seconds -> out/stills/
```

Inserts and the full cut:

```bash
# one-time setup: python venv with manim, plus apt packages libpango1.0-dev pkg-config texlive texlive-latex-extra, and the Kanit font
node export-data.mjs            # manim/data.json (king's walk and crate simulation, sampled from story.js)
node sprites.mjs                # manim/assets/king_*.png (the rigged king in four poses)
cd manim && for s in m1_velocity:M1Velocity m2_vectors:M2Vectors m3_kinematics:M3Kinematics m4_freefall:M4FreeFall m5_equilibrium:M5Equilibrium; do
  manim render -qh ${s%%:*}.py ${s##*:} --media_dir media --disable_caching; done; cd ..   # render one at a time (they share a text cache)
python3 manim_sfx.py            # out/inserts/*.wav, scored from manim/cues/*.json logged during the render
python3 assemble.py manim/media # out/full.mp4: film segments + inserts, fades through black, loudness-normalized
```
