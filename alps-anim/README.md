# คืนบนยอดเขา (Night on the Summit) — pilot episode

The Pumpkin King wakes up inside Hannibal's army on the summit of the Alps (218 BC) and has to get through one night.
About 2:23 long. Narrated in Thai (the king's inner voice), burned-in subtitles in Thai and English, no other text on screen
apart from the title. Cold open at 3 a.m. (a rock crashes down, shapes on the cliff), then the title, then the night from dusk.

| File | Size | Use |
|---|---|---|
| `out/final/ep01_16x9.mp4` | 1920x1080, ~2:23 | YouTube, full episode |
| `out/final/ep01_9x16.mp4` | 1080x1920, ~2:23 | the full episode in portrait: every shot is framed again for 9:16, not cropped |
| `out/final/short_9x16.mp4` | 1080x1920, ~55 s | YouTube Short: hook → starving elephant → 3 a.m. → goat → the way down. Opens with the title |

## Story beats and the history behind them

| Shot | Beat | Source / note |
|---|---|---|
| S01–S02 | 40,000+ went up, under 30,000 came down | Polybius 3.56 and 3.60: about 38,000 foot and 8,000 horse entered the Alps; 20,000 foot and 6,000 horse reached Italy |
| S03 | title | |
| S05 | firewood had to be carried up | above the tree line there is none; Livy 21.37 has the army felling trees lower down to burn the rock |
| S06–S07 | sleeping in a heap; one body ≈ 100 W | a resting adult gives off roughly 80–100 W |
| S08 | the ground steals more heat than the wind | conduction into snow; soldiers slept on hides, cloaks or branches |
| S10–S11 | straw in the boots, black toes | frostbite; straw/wool wrapping was the usual remedy (general practice, not a quote from the sources) |
| S12–S13 | rubbing on oil | Polybius 3.72: before the Trebia, in the cold, Hannibal had his men oil themselves and eat by the fires |
| S14 | eat before sleeping | |
| S15 | an elephant eats 100+ kg a day | modern figures for African elephants: about 100–200 kg a day |
| S17–S20 | boulders rolled down; it's a goat | Polybius 3.52–53: mountain tribes rolled rocks on the column. The ibex is ours |
| S21 | "down there is Italy… the walls of Rome" | Polybius 3.54: on the summit Hannibal showed the men the plains of the Po and said they were climbing the walls of Rome |
| S23 | the way down was worse | Polybius 3.54–55: fresh snow over old ice, men and animals slid over the edge |

## Rebuild

```bash
export NODE_USE_ENV_PROXY=1                      # Node's fetch must go through the proxy that adds the Gemini key
node voice.mjs                                   # Thai voice: one TTS request per batch in lines.json (free tier: 10/model/day)
node voice.mjs --resplit                         # re-cut batches into lines (hand-checked cut points for C and D)
node ../tiktok-anim/transcribe.mjs audio/L05.wav # check a line
node render.mjs --aspect h --stills S01:1.2      # PNG stills while working
node render.mjs --aspect h                       # out/h/*.mp4, one clip per shot, and out/timeline.json
node render.mjs --aspect v                       # out/v/*.mp4
node render.mjs --aspect v --shots S01 --title-top 3 --name S01t   # the Short's opening with the title on top
python3 mix.py full && python3 mix.py short      # sound: synthesized effects + ambience + voice
bash assemble.sh                                 # out/final/*.mp4, loudness -14 LUFS
```

Code: `src/world.js` (the summit camp, lighting by time of day, soldiers, the veteran, Hannibal, the elephant, the ibex),
`src/film.js` (the 23 shots, both cameras, subtitles, title). The king comes from `../tiktok-anim/src/king.js` (front)
and `../physics-anim/src/rig.js` (side rig). Voices: Gemini `gemini-3.8-flash-tts`; king = Puck, veteran = Charon, Hannibal = Orus.
All sound effects are synthesized in `mix.py` (no samples), so there is nothing to license. Music is a synthesized pad only:
add a music track in CapCut if wanted.
