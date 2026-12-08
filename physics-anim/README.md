# ราชากับกล่องฟักทอง (Pumpkin King and the Crate)

A wordless short film (1920x1080, 30 fps, about 2:52) about vectors, forces, equilibrium and motion.
The king stumbles onto the physics, and the on-screen labels react to what he does. There is no narration; add music in CapCut.
Motion comes from a 1D friction simulator: m = 20 kg, g = 10 m/s², static friction up to 60 N, kinetic friction 40 N.

| Act | Time | What happens | Physics |
|---|---|---|---|
| 1 | 0–~20 s | Walks out, walks back; the ruler keeps counting | distance (scalar) vs displacement (vector) |
| 2 | ~20–~45 s | Picks up the displacement arrow, turns it, stretches it 4→6 m, tosses it | vector = magnitude + direction |
| 3 | ~45–~80 s | Pushes the 20 kg crate; static friction grows to match until he passes 60 N | W = N = 200 N, ΣF = 0, the crate breaks free at 60 N |
| 4 | ~80–106 s | Pushes at 40 N (constant v), then 55 N (v rises), lets go (the crate stops) | ΣF = 0 means constant velocity; ΣF ≠ 0 means acceleration |
| 5 | 106–~133 s | Top view: minions pull 30 N E and 40 N N; the king adds a push | tip-to-tail 50 N < 60 N, so the crate stays put; with the push, 80 N gives a = 2 m/s² |
| 6 | ~133–~165 s | The crate slides toward a cliff in slow motion; the king pulls back on a rope | friction alone would overshoot the edge; the extra 20 N stops it 8 cm short |
| — | end | Summary card | |

Characters come from `../tiktok-anim/src/` (`king.js`, `sun.js`). To put a name on the end card, set `CREDIT` in `src/story.js`.

```bash
node render.mjs                 # out/physics.mp4 (rename to story.mp4)
node render.mjs --stills 10 30  # PNG stills at those seconds -> out/stills/
```
