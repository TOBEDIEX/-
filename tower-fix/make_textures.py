"""Paint the handwritten rule note and the ledger's signature page."""
import math
from pathlib import Path
import random

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
TEX = HERE / 'textures'
TEX.mkdir(exist_ok=True)
HAND = str(HERE / 'fonts' / 'Itim-Regular.ttf')
INK = (34, 30, 38)


def paper(w, h, base, seed):
    rnd = random.Random(seed)
    img = Image.new('RGB', (w, h), base)
    d = ImageDraw.Draw(img)
    for _ in range(26):                      # soft water stains and age blotches
        r = rnd.randint(40, 190)
        x, y = rnd.randint(-r, w), rnd.randint(-r, h)
        k = rnd.randint(6, 18)
        d.ellipse((x, y, x + r * 1.3, y + r), fill=tuple(max(0, c - k) for c in base))
    img = img.filter(ImageFilter.GaussianBlur(26))
    d = ImageDraw.Draw(img)
    for _ in range(9000):                    # fibre grain
        x, y = rnd.randrange(w), rnd.randrange(h)
        k = rnd.randint(-9, 7)
        d.point((x, y), fill=tuple(min(255, max(0, c + k)) for c in img.getpixel((x, y))))
    return img


def hand_line(d, xy, text, size, seed, ink=INK):
    """Draw text word by word with a slight baseline wobble so it reads as handwriting."""
    rnd = random.Random(seed)
    font = ImageFont.truetype(HAND, size, layout_engine=ImageFont.Layout.RAQM)
    x, y = xy
    for word in text.split(' '):
        dy = rnd.uniform(-2.5, 2.5)
        d.text((x, y + dy), word, font=font, fill=ink, language='th')
        x += d.textlength(word, font=font, language='th') + size * .32
    return x


def note():
    w, h = 1000, 1080                         # matches the .39 x .42 note
    img = paper(w, h, (226, 214, 186), 3)
    d = ImageDraw.Draw(img)
    hand_line(d, (70, 70), 'กฎของหอคอย', 78, 1)
    d.line((70, 175, 560, 168), fill=INK, width=4)
    rules = [
        ('1.', ['หอคอยต้องมีคนเฝ้าอยู่เสมอ']),
        ('2.', ['คนเฝ้าจะออกจากหอคอยไม่ได้', 'ตราบใดที่ชื่อของเขายังเป็น', 'ชื่อสุดท้ายในสมุด']),
        ('3.', ['การเปลี่ยนคนเฝ้าจะเกิดขึ้น', 'เมื่อมีคนอื่นเขียนชื่อตัวเอง', 'ลงในสมุด ด้วยมือตัวเอง']),
    ]
    y = 235
    tops = []
    for i, (num, lines) in enumerate(rules):
        tops.append(y)
        hand_line(d, (62, y), num, 58, 10 + i)
        for j, line in enumerate(lines):
            hand_line(d, (140, y), line, 58, 20 + i * 5 + j)
            y += 84
        y += 46
    # Underline the clause that traps him.
    d.line((140, tops[1] + 2 * 84 + 70, 560, tops[1] + 2 * 84 + 66), fill=(120, 26, 22), width=5)
    img.save(TEX / 'rules_note.png')
    print('rule tops (px):', tops, 'height', h)


def scribble(d, x, y, width, seed, ink=INK):
    rnd = random.Random(seed)
    f1, f2 = rnd.uniform(2.5, 6), rnd.uniform(7, 13)
    a1, a2 = rnd.uniform(6, 16), rnd.uniform(3, 9)
    slant = rnd.uniform(.15, .45)
    gap = rnd.uniform(.35, .65)
    # Capital flourish: a tall loop at the start.
    lw, lh = rnd.uniform(6, 20), rnd.uniform(18, 44)
    if rnd.random() < .75:
        loop = [(x + lw * math.sin(a) + lh * slant * (1 - math.cos(a)) / 2,
                 y - lh * (1 - math.cos(a)) / 2 + 4) for a in [k / 20 * math.tau for k in range(21)]]
        d.line(loop, fill=ink, width=5, joint='curve')
    for part, (t0, t1) in enumerate([(0, gap - .04), (gap + .04, 1)]):
        pts = []
        for i in range(70):
            t = t0 + (t1 - t0) * i / 69
            env = math.sin(math.pi * min(1, (i + 6) / 75))
            dy = (a1 * math.sin(t * f1 * math.tau) + a2 * math.sin(t * f2 * math.tau + part)) * env
            pts.append((x + t * width + dy * slant, y + dy))
        d.line(pts, fill=ink, width=4 + part, joint='curve')
    tail = x + width * rnd.uniform(.3, 1.05)
    d.line((x + width * .05, y + 24, tail, y + 18 + rnd.uniform(-4, 4)), fill=ink, width=3)


def ledger_page():
    w, h = 800, 990                           # matches the .313 x .387 page block
    img = paper(w, h, (228, 219, 194), 9)
    d = ImageDraw.Draw(img)
    for i in range(11):
        yy = 120 + i * 80
        d.line((40, yy, w - 40, yy), fill=(150, 120, 86), width=3)
    d.line((140, 60, 140, h - 40), fill=(160, 60, 50), width=3)
    rnd = random.Random(4)
    for i in range(10):                       # a column of earlier keepers
        yy = 120 + i * 80 - 34
        hand_line(d, (54, yy + 2), f'{i + 1}', 40, 50 + i, (70, 60, 58))
        ink = (30 + rnd.randint(0, 25), 28 + rnd.randint(0, 20), 40 + rnd.randint(0, 30))
        scribble(d, 170 + rnd.randint(0, 60), yy + 20, rnd.randint(260, 420), 70 + i, ink)
    img.save(TEX / 'ledger_page.png')


if __name__ == '__main__':
    note()
    ledger_page()
