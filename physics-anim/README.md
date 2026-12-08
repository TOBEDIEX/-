# ราชาหัวฟักทอง: เวกเตอร์ แรง สมดุล และการเคลื่อนที่

Physics explainer (1920x1080, ~88 s, on-screen text, no narration) acted out by the channel mascot.
Motion and graphs are computed from the physics on screen (g = 10 m/s², friction 20 N throughout).

| # | Scene | Physics |
|---|---|---|
| 1 | Walk 3 m east, 4 m north | distance 7 m (scalar) vs displacement 5 m at 53° (vector) |
| 2 | King pulls 30 N east, sun pulls 40 N north | tip-to-tail resultant 50 N at 53°; 10 kg crate, a = 5 m/s² |
| 3 | Tug of war 50 N vs 50 N; push 20 N vs friction 20 N | ΣF = 0: at rest or constant velocity (Newton 1) |
| 4 | Push cart 70 N for 2 s, then let go | a = +5 then −2 m/s², stops at 7 s after 35 m; live v–t graph |
| 5 | Summary | |

Characters come from `../tiktok-anim/src/` (king.js, sun.js). Set `CREDIT` in `src/physics.js` to put a name on the title card.

```bash
node render.mjs                 # out/physics.mp4
node render.mjs --stills 10 30  # PNG stills at those seconds
```
