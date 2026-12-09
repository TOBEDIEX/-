"""Export the film as two Shorts episodes.

master-clean.mp4  full film, graded, loudness-normalised, no subtitles
หอคอย-EP1.mp4     0:00 - 1:59.58 (ends on "แต่มันไม่ยอมให้ผมกลับบ้าน")
หอคอย-EP2.mp4     ~8 s recap from EP1, then 1:59.58 - end

Grade: the story told in the past (the three years before "จนวันนี้", and the
previous keeper leaving) is warmer and less saturated than the present.
"""
import json
from pathlib import Path
import re
import subprocess

from retime import write_ass, ass_time  # noqa: F401  (same cue writer as tower.ass)

HERE = Path(__file__).resolve().parent
timeline = json.loads((HERE / 'timeline.json').read_text(encoding='utf8'))
TOTAL = timeline['shots'][-1]['end_frame'] * 2
SPLIT = next(s['start_frame'] for s in timeline['shots'] if s['name'] == 'shout') / 12
PAST = [(18.25, next(s['start_frame'] for s in timeline['shots'] if s['name'] == 'new_arrival') / 12)]
PAST += [(s['start_frame'] / 12, s['end_frame'] / 12) for s in timeline['shots'] if s['name'] == 'old_departure']
RECAP = [(0.0, 2.42), (87.95, 93.75)]       # "ติดอยู่ 3 ปี" + rule three over the stranger's hand signing
LUFS = -14


def run(*args):
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-stats', '-y', *args], cwd=HERE, check=True)


def loudnorm_filter():
    out = subprocess.run(['ffmpeg', '-hide_banner', '-i', 'tower-mix.wav', '-af',
                          f'loudnorm=I={LUFS}:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'],
                         cwd=HERE, capture_output=True, text=True).stderr
    m = json.loads(out[out.rindex('{'):out.rindex('}') + 1])
    return (f"loudnorm=I={LUFS}:TP=-1.5:LRA=11:linear=true:measured_I={m['input_i']}:measured_TP={m['input_tp']}"
            f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}")


def master():
    missing = [i for i in range(1, TOTAL + 1) if not (HERE / 'frames24' / f'img-{i:04}.jpg').is_file()]
    if missing:
        raise SystemExit(f'Render incomplete: {len(missing)} missing frames, beginning with {missing[0]}.')
    past = '+'.join(f'between(t,{a:.3f},{b:.3f})' for a, b in PAST)
    grade = (f"eq=saturation=0.80:contrast=1.03:enable='{past}',"
             f"colorbalance=rm=0.05:gm=0.01:bm=-0.05:rh=0.04:bh=-0.04:enable='{past}',"
             f"vignette=angle=PI/5:enable='{past}'")
    run('-framerate', '24', '-start_number', '1', '-i', 'frames24/img-%04d.jpg', '-i', 'tower-mix.wav',
        '-vf', f'scale=1080:1920:flags=lanczos:out_range=tv,setsar=1,{grade}',
        '-af', loudnorm_filter() + ',aresample=48000',
        '-frames:v', str(TOTAL), '-t', f'{TOTAL / 24:.6f}',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-pix_fmt', 'yuv420p',
        '-c:a', 'pcm_s16le', 'master-clean.mkv')


def subtitle_lines():
    return [l for l in (HERE / 'tower.ass').read_text(encoding='utf8').splitlines() if l.startswith('Dialogue')]


def encode(src_args, filtergraph, ass, name):
    run(*src_args, '-filter_complex', filtergraph + f";[v]ass={ass}:fontsdir=fonts[vo]",
        '-map', '[vo]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', name)


def episodes():
    lines = subtitle_lines()
    write_ass(HERE / 'ep1.ass', lines, 0, 0, SPLIT)
    encode(['-i', 'master-clean.mkv'],
           f"[0:v]trim=0:{SPLIT},setpts=PTS-STARTPTS,fade=out:st={SPLIT - .35}:d=.35[v];"
           f"[0:a]atrim=0:{SPLIT},asetpts=PTS-STARTPTS,afade=out:st={SPLIT - .5}:d=.5[a]",
           'ep1.ass', 'หอคอย-EP1.mp4')

    # EP2: recap pieces, a short dip, then the episode proper.
    parts, offset, recap_lines = [], 0.0, []
    for i, (a, b) in enumerate(RECAP):
        parts.append((a, b))
        for l in lines:
            head, text = l.split(',Thai,', 1)
            _, s, e = head.split(',')
            sec = lambda x: sum(float(y) * m for y, m in zip(x.split(':'), (3600, 60, 1)))
            s, e = sec(s), sec(e)
            if e > a and s < b:
                recap_lines.append((max(s, a) - a + offset, min(e, b) - a + offset, text))
        offset += b - a
    recap_len = offset
    graph, labels = [], []
    for i, (a, b) in enumerate(parts + [(SPLIT, TOTAL / 24)]):
        fin = (f',fade=in:st=0:d=.3' if i == len(parts) else '')
        fout = (f',fade=out:st={b - a - .3:.3f}:d=.3' if i == len(parts) - 1 else '')
        graph.append(f"[0:v]trim={a}:{b},setpts=PTS-STARTPTS{fin}{fout}[v{i}]")
        graph.append(f"[0:a]atrim={a}:{b},asetpts=PTS-STARTPTS,afade=in:st=0:d=.05,afade=out:st={b - a - .08:.3f}:d=.08[a{i}]")
        labels.append(f'[v{i}][a{i}]')
    graph.append(''.join(labels) + f'concat=n={len(labels)}:v=1:a=1[v][a]')
    prefix = [f'Dialogue: 0,{ass_time(s)},{ass_time(e)},Thai,{t}' for s, e, t in recap_lines]
    write_ass(HERE / 'ep2.ass', lines, recap_len, SPLIT, 1e9, prefix)
    encode(['-i', 'master-clean.mkv'], ';'.join(graph), 'ep2.ass', 'หอคอย-EP2.mp4')
    print(f'EP1 {SPLIT:.2f}s, EP2 {recap_len + TOTAL / 24 - SPLIT:.2f}s (recap {recap_len:.2f}s)')


if __name__ == '__main__':
    import sys
    if 'episodes' not in sys.argv[1:]:
        master()
    episodes()
