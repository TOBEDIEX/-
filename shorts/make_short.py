#!/usr/bin/env python3
"""ตัดคลิปสั้นแนวตั้ง 9:16 จากไฟล์ JSON: ตัดฉาก ซูม สั่น สโลว์ ฟรีซ แคปชันไทยเด้ง และเอฟเฟกต์เสียง

ใช้:  python3 make_short.py edit.json  [-o out.mp4]

ฉากไหนยังไม่มีคลิป (ไม่ใส่ "src") จะเป็นการ์ดบอกว่าต้องใส่ฟุตเทจอะไร
ต้องมี ffmpeg (มี libass) + Pillow + numpy
"""
import argparse, json, os, shutil, subprocess, sys, tempfile, textwrap, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H, FPS, SR = 1080, 1920, 30, 48000
FONT = "/usr/share/fonts/opentype/tlwg/Loma-Bold.otf"
FONT_NAME = "Loma"


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"ffmpeg ล้ม:\n{' '.join(cmd)}\n{r.stderr[-2000:]}")


# ---------- การ์ดแทนฟุตเทจ ----------
def placeholder_png(path, seg, idx, t0):
    c = seg.get("color", "#1d2b3a")
    img = Image.new("RGB", (W, H), c)
    d = ImageDraw.Draw(img)
    # ไล่เฉดมืดลงด้านล่าง
    for y in range(H):
        a = int(110 * y / H)
        d.line([(0, y), (W, y)], fill=tuple(max(0, v - a) for v in img.getpixel((0, 0))))
    # กรอบประ
    x0, y0, x1, y1 = 90, 480, W - 90, 1060
    for x in range(x0, x1, 40):
        d.line([(x, y0), (min(x + 22, x1), y0)], fill="#ffffff88", width=4)
        d.line([(x, y1), (min(x + 22, x1), y1)], fill="#ffffff88", width=4)
    for y in range(y0, y1, 40):
        d.line([(x0, y), (x0, min(y + 22, y1))], fill="#ffffff88", width=4)
        d.line([(x1, y), (x1, min(y + 22, y1))], fill="#ffffff88", width=4)
    small = ImageFont.truetype(FONT, 38, layout_engine=ImageFont.Layout.RAQM)
    mid = ImageFont.truetype(FONT, 56, layout_engine=ImageFont.Layout.RAQM)
    dur = seg_out_duration(seg)
    d.text((x0 + 30, y0 + 30), f"ฉาก {idx + 1}  ·  {t0:.1f}–{t0 + dur:.1f} วิ", font=small, fill="#ffd34d")
    d.text((x0 + 30, y0 + 85), "ใส่ฟุตเทจ:", font=small, fill="#bbbbbb")
    y = y0 + 170
    for line in textwrap.wrap(seg.get("label", ""), 22):
        d.text((x0 + 30, y), line, font=mid, fill="white")
        y += 80
    fx = [k for k in ("freeze", "slowmo", "zoom", "shake") if seg.get(k)]
    if fx:
        d.text((x0 + 30, y1 - 70), "เอฟเฟกต์: " + ", ".join(fx), font=small, fill="#7fd1ff")
    img.save(path)


def seg_out_duration(seg):
    d = seg["out"] - seg["in"] if not seg.get("freeze") else seg.get("hold", seg["out"] - seg["in"])
    if seg.get("slowmo") and not seg.get("freeze"):
        d /= seg["slowmo"]
    return d


# ---------- เรนเดอร์แต่ละฉาก ----------
def render_segment(seg, idx, t0, tmp):
    out = os.path.join(tmp, f"seg{idx:02d}.mp4")
    dur = seg_out_duration(seg)
    nframes = max(1, round(dur * FPS))
    src = seg.get("src")
    vf, af = [], []

    if src:
        inp = ["-ss", str(seg["in"]), "-t", str(seg["out"] - seg["in"]), "-i", src]
        vf.append(f"crop='min(iw,ih*{W}/{H})':'min(ih,iw*{H}/{W})',scale={W}:{H},setsar=1,fps={FPS}")
        if seg.get("freeze"):
            vf.append(f"trim=end_frame=1,tpad=stop_mode=clone:stop_duration={dur}")
        elif seg.get("slowmo"):
            vf.append(f"setpts=PTS/{seg['slowmo']}")
            af.append(f"atempo={max(0.5, seg['slowmo'])}")
        has_audio = bool(subprocess.run(
            ["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", src],
            capture_output=True, text=True).stdout.strip()) and not seg.get("freeze") and not seg.get("mute")
    else:
        png = os.path.join(tmp, f"card{idx:02d}.png")
        placeholder_png(png, seg, idx, t0)
        inp = ["-loop", "1", "-framerate", str(FPS), "-t", f"{dur:.3f}", "-i", png]
        vf.append("setsar=1")
        has_audio = False

    z0, z1 = (seg.get("zoom") or [1.0, 1.0])
    shake = seg.get("shake", 0)
    if (z0, z1) != (1.0, 1.0) or shake:
        # ขยาย 2 เท่าก่อนเพื่อลดภาพสั่นจากการปัดเศษของ zoompan
        sh = f"+{shake}*sin(on*2.7)*{60}" if shake else ""
        sv = f"+{shake}*cos(on*3.3)*{60}" if shake else ""
        ramp = seg.get("zoom_frames", min(nframes, 6))  # zoom punch: เร็วใน ~0.2 วิ
        z = f"{z0}+({z1}-{z0})*min(on/{ramp},1)"
        vf.append(f"scale={W*2}:{H*2},zoompan=z='{z}':d=1:s={W}x{H}:fps={FPS}"
                  f":x='iw/2-(iw/zoom/2){sh}':y='ih/2-(ih/zoom/2){sv}'")
    vf.append(f"trim=end_frame={nframes},format=yuv420p")

    cmd = ["ffmpeg", "-y", "-v", "error", *inp]
    if not has_audio:
        cmd += ["-f", "lavfi", "-t", f"{dur:.3f}", "-i", f"anullsrc=r={SR}:cl=stereo"]
    cmd += ["-vf", ",".join(vf)]
    if has_audio and af:
        cmd += ["-af", ",".join(af)]
    cmd += ["-map", "0:v", "-map", "0:a" if has_audio else "1:a",
            "-t", f"{nframes / FPS:.3f}", "-r", str(FPS),
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
            "-c:a", "aac", "-ar", str(SR), "-ac", "2", out]
    run(cmd)
    return out, nframes / FPS


# ---------- เอฟเฟกต์เสียงสังเคราะห์ ----------
def sfx_wave(kind):
    def t(sec):
        return np.linspace(0, sec, int(SR * sec), endpoint=False)
    rng = np.random.default_rng(7)
    if kind == "boom":
        x = t(0.9); y = np.sin(2*np.pi*(70 - 30*x)*x) * np.exp(-4*x) + 0.4*rng.standard_normal(x.size)*np.exp(-25*x)
    elif kind == "whoosh":
        x = t(0.45); n = rng.standard_normal(x.size)
        n = np.convolve(n, np.ones(12)/12, "same"); y = n * np.sin(np.pi*x/0.45)**2 * 2.2
    elif kind == "riser":
        x = t(1.4); y = np.sin(2*np.pi*(180*x + 420*x**2)) * (x/1.4)**2 * 0.7
    elif kind == "ding":
        x = t(0.7); y = (np.sin(2*np.pi*1320*x) + 0.5*np.sin(2*np.pi*2640*x)) * np.exp(-6*x) * 0.5
    elif kind == "pop":
        x = t(0.12); y = np.sin(2*np.pi*(900 - 5000*x)*x) * np.exp(-30*x)
    elif kind == "scratch":
        x = t(0.35); y = rng.standard_normal(x.size) * (np.sin(2*np.pi*18*x) > 0) * np.exp(-5*x) * 0.6
    elif kind == "bruh":
        x = t(0.6); y = np.sign(np.sin(2*np.pi*(110 - 40*x)*x)) * np.exp(-3*x) * 0.35
    else:
        sys.exit(f"ไม่รู้จักเสียง {kind}")
    return y.astype(np.float32)


def build_sfx_track(sfx, total, path):
    buf = np.zeros(int(SR * total) + SR, np.float32)
    for s in sfx:
        y = sfx_wave(s["type"]) * s.get("gain", 1.0)
        i = int(s["t"] * SR); buf[i:i + y.size] += y[: buf.size - i]
    buf = np.clip(buf[: int(SR * total)], -1, 1)
    pcm = (np.repeat(buf[:, None], 2, 1) * 32767 * 0.8).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())


# ---------- แคปชัน ASS ----------
def ass_time(s):
    cs = round(s * 100); return f"{cs//360000}:{cs//6000%60:02d}:{cs//100%60:02d}.{cs%100:02d}"


def build_ass(captions, path):
    styles = {  # ชื่อ: (ขนาด, MarginV จากล่าง, alignment)
        "hook": (150, 120, 8), "big": (270, 0, 5), "cap": (135, 560, 2), "sub": (92, 420, 2),
    }
    hdr = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
"""
    for n, (size, mv, al) in styles.items():
        hdr += f"Style: {n},{FONT_NAME},{size},&H00FFFFFF,&H00FFFFFF,&H00000000,&H96000000,1,0,0,0,100,100,0,0,1,{12 if size > 120 else 8},5,{al},60,60,{mv},1\n"
    hdr += "\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
    colors = {"y": "&H004DD3FF&", "r": "&H003C3CFF&", "g": "&H0066FF66&"}
    lines = []
    for c in captions:
        style = c.get("style", "cap")
        txt = c["text"]
        # [คำ] = เหลือง, {r:คำ} = แดง, {g:คำ} = เขียว
        for k, col in colors.items():
            txt = txt.replace("{" + k + ":", "{\\c" + col + "}").replace(":" + k + "}", "{\\c&H00FFFFFF&}")
        txt = txt.replace("[", "{\\c" + colors["y"] + "}").replace("]", "{\\c&H00FFFFFF&}")
        txt = txt.replace("\n", "\\N")
        anim = "{\\fscx135\\fscy135\\t(0,110,\\fscx100\\fscy100)}"
        if style == "big":
            anim = "{\\fscx40\\fscy40\\frz-6\\t(0,120,\\fscx115\\fscy115\\frz3)\\t(120,220,\\fscx100\\fscy100\\frz0)}"
        if style == "sub":
            anim = "{\\fad(80,80)}"
        lines.append(f"Dialogue: 0,{ass_time(c['t'])},{ass_time(c['t'] + c['d'])},{style},,0,0,0,,{anim}{txt}")
    with open(path, "w", encoding="utf-8") as f:
        f.write(hdr + "\n".join(lines) + "\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("edit"); ap.add_argument("-o", "--out")
    a = ap.parse_args()
    base = os.path.dirname(os.path.abspath(a.edit))
    cfg = json.load(open(a.edit, encoding="utf-8"))
    out = a.out or os.path.join(base, cfg.get("output", "short.mp4"))
    tmp = tempfile.mkdtemp(prefix="short_")
    try:
        parts, t = [], 0.0
        for i, seg in enumerate(cfg["segments"]):
            if seg.get("src") and not os.path.isabs(seg["src"]):
                seg["src"] = os.path.join(base, seg["src"])
            p, d = render_segment(seg, i, t, tmp)
            parts.append(p); print(f"ฉาก {i+1}: {t:5.2f}–{t+d:5.2f} วิ  {seg.get('label','')[:40]}"); t += d
        lst = os.path.join(tmp, "list.txt")
        open(lst, "w").write("".join(f"file '{p}'\n" for p in parts))
        joined = os.path.join(tmp, "joined.mp4")
        run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", joined])

        ass = os.path.join(tmp, "caps.ass"); build_ass(cfg.get("captions", []), ass)
        sfx = os.path.join(tmp, "sfx.wav"); build_sfx_track(cfg.get("sfx", []), t, sfx)
        run(["ffmpeg", "-y", "-v", "error", "-i", joined, "-i", sfx,
             "-filter_complex",
             f"[0:v]subtitles={ass}:fontsdir={os.path.dirname(FONT)}[v];"
             "[0:a][1:a]amix=inputs=2:normalize=0,alimiter=limit=0.95[a]",
             "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "medium", "-crf", "20",
             "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out])
        print(f"เสร็จ: {out}  ({t:.1f} วิ)")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
