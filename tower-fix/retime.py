"""Snap subtitle cues and shot cuts to the measured narration in voice.wav.

Reads the untouched timeline-original.json / tower-original.ass and writes
timeline.json and tower.ass. Speech onsets were measured with silencedetect
(-38 dB, 0.15 s) on the full decode of voice.wav.
"""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
timeline = json.loads((HERE / 'timeline-original.json').read_text(encoding='utf8'))

# Speech onset of every cue, in order (65 cues).
ONSETS = [0.00, 2.64, 5.07, 9.09, 11.14, 15.00, 18.83, 22.26, 25.45, 29.12, 31.10,
          34.17, 38.14, 40.00, 42.81, 46.52, 49.75, 51.16, 53.24, 57.23, 60.32,
          65.13, 67.94, 72.94, 76.85, 80.45, 83.70, 86.91, 90.42, 95.12, 99.85,
          103.40, 105.94, 110.18, 114.08, 117.85, 120.09, 123.58, 128.51, 132.11,
          134.65, 139.04, 141.36, 143.67, 147.11, 151.87, 156.76, 158.88, 161.97,
          163.99, 165.87, 167.29, 171.34, 173.97, 176.09, 179.73, 182.84, 184.88,
          189.33, 190.97, 192.51, 196.56, 201.14, 202.69, 204.60]
# Where the speech of each cue ends (last word), same order.
ENDS = [2.17, 4.66, 8.30, 10.34, 14.26, 17.79, 22.08, 24.60, 28.95, 31.05, 33.47,
        37.41, 39.95, 41.89, 45.48, 48.77, 50.36, 52.15, 56.55, 59.32, 64.44,
        66.45, 71.82, 75.85, 79.45, 83.40, 85.89, 89.83, 93.56, 98.73, 102.92,
        104.67, 109.61, 113.50, 116.76, 119.05, 123.14, 127.68, 131.25, 134.28,
        137.95, 140.50, 142.58, 146.50, 151.02, 156.32, 158.34, 161.20, 163.35,
        165.43, 166.49, 170.40, 173.12, 175.33, 179.01, 182.25, 183.79, 188.58,
        190.77, 191.70, 195.44, 200.52, 202.12, 203.54, 205.18]
assert len(ONSETS) == len(ENDS) == len(timeline['cues'])

# New cut points (seconds) for shots whose picture drifted from the voice.
CUTS = {
    'request_old': 38.00,   # "ก่อนจะขอให้ผมช่วยเฝ้า" 38.14
    'ledger_old': 42.67,    # "เขายื่นสมุด" 42.81
    'rule_two': 80.25,      # "สอง" 80.45
    'rule_three': 86.58,    # "และสาม" 86.91
    'destroy': 94.83,       # "ผมลองฉีกสมุด" 95.12
    'restored': 99.42,      # "แต่ทุกเช้า" 99.85
    'stare': 105.50,        # "สิ่งที่น่ากลัวกว่านั้น" 105.94
    'stock': 109.92,        # "ทุกเช้าในตู้เก็บเสบียง" 110.18
    'survive': 113.83,      # "มันให้ผมกิน" 114.08
    'home': 117.25,         # "แต่มันไม่ยอมให้ผมกลับบ้าน" 117.85
    'shout': 119.58,        # EP2 starts here; "ผมใช้เวลาหลายเดือน" 120.09
}


def ass_time(t):
    cs = round(t * 100)
    return f'{cs // 360000}:{cs // 6000 % 60:02}:{cs // 100 % 60:02}.{cs % 100:02}'


def build():
    shots = timeline['shots']
    for i, shot in enumerate(shots):
        if shot['name'] in CUTS:
            frame = round(CUTS[shot['name']] * 12)
            shot['start_frame'] = frame
            shots[i - 1]['end_frame'] = frame
    for a, b in zip(shots, shots[1:]):
        assert a['end_frame'] == b['start_frame'] and a['start_frame'] < a['end_frame'], (a, b)

    original = [l for l in (HERE / 'tower-original.ass').read_text(encoding='utf8').splitlines() if l.startswith('Dialogue')]
    texts = [l.split(',', 9)[9] for l in original]
    lines = []
    for i, cue in enumerate(timeline['cues']):
        start = max(0, ONSETS[i] - .08)
        end = ENDS[i] + .55
        if i + 1 < len(ONSETS):
            end = min(end, ONSETS[i + 1] - .12)
        end = max(end, start + 1.1)          # never flash a line too short to read
        if i + 1 < len(ONSETS):
            end = min(end, ONSETS[i + 1] - .1)
        cue['start'], cue['end'] = round(start, 3), round(end, 3)
        lines.append(f'Dialogue: 0,{ass_time(start)},{ass_time(end)},Thai,,0,0,0,,{texts[i]}')
    (HERE / 'timeline.json').write_text(json.dumps(timeline, ensure_ascii=False, indent=1), encoding='utf8')
    return lines


HEADER = """[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Thai,IBM Plex Sans Thai SemiBold,66,&H00F2F7F7,&H00F2F7F7,&H00101013,&H90101013,0,0,0,0,100,100,0,0,1,5.2,1.6,2,110,110,500,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""


def write_ass(path, lines, offset=0.0, lo=0.0, hi=1e9, prefix=()):
    out = list(prefix)
    for l in lines:
        head, text = l.split(',Thai,', 1)
        _, a, b = head.split(',')
        sec = lambda s: sum(float(x) * m for x, m in zip(s.split(':'), (3600, 60, 1)))
        a, b = sec(a), sec(b)
        if b <= lo or a >= hi:
            continue
        a, b = max(a, lo) - lo + offset, min(b, hi) - lo + offset
        out.append(f'Dialogue: 0,{ass_time(a)},{ass_time(b)},Thai,{text}')
    path.write_text(HEADER + '\n'.join(out) + '\n', encoding='utf8')


if __name__ == '__main__':
    lines = build()
    write_ass(HERE / 'tower.ass', lines)
    print(f'{len(lines)} cues, shots retimed: {", ".join(CUTS)}')
