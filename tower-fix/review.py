"""Cut review clips straight from frames24 with sound and subtitles (no grade).

python review.py name start end [name start end ...]   (seconds of the full film)
"""
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
OUT = HERE / 'review'
OUT.mkdir(exist_ok=True)
args = sys.argv[1:]
for name, a, b in zip(args[::3], args[1::3], args[2::3]):
    a, b = float(a), float(b)
    first = int(a * 24) + 1
    n = int(round((b - a) * 24))
    subprocess.run([
        'ffmpeg', '-hide_banner', '-loglevel', 'error', '-y',
        '-framerate', '24', '-start_number', str(first), '-i', 'frames24/img-%04d.jpg',
        '-ss', f'{a:.3f}', '-t', f'{b - a:.3f}', '-i', 'tower-mix.wav',
        '-vf', f'setpts=PTS+{a}/TB,scale=1080:1920:flags=lanczos,ass=tower.ass:fontsdir=fonts,setpts=PTS-STARTPTS',
        '-frames:v', str(n), '-af', 'volume=7.5dB', '-c:v', 'libx264', '-crf', '20', '-preset', 'faster',
        '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', str(OUT / f'{name}.mp4'),
    ], cwd=HERE, check=True)
    print(OUT / f'{name}.mp4')
