# หอคอย — ชุดแก้รอบนี้ (inserts + แบ่ง 2 EP)

แตกไฟล์ทับโฟลเดอร์ `tower-film/` เดิมของเฮียได้เลย (ไฟล์เดิมที่ถูกแก้ มีสำเนาเก็บไว้เป็น `*-original.*`)

## ไฟล์ในชุดนี้
| ไฟล์ | คืออะไร |
|---|---|
| `animate.py` | แก้ shot: hook, door, กฎ 3 ข้อ (โน้ตลายมือ), หน้าสมุดรายชื่อคนเฝ้าเก่า, ฉากยื่นสมุดแบบกระจก (ledger_old = reach), shout ตัดออกนอกหอ, โหมดใหม่ `probe` |
| `timeline.json` | ตัดช็อตใหม่ให้ตรงเสียงพากย์ (สร้างจาก `retime.py`) |
| `tower.ass` | ซับใหม่: ตรงเสียงจริง, ขนาด 66, ยกขึ้นพ้น UI ของ Shorts |
| `retime.py` | สร้าง `timeline.json` + `tower.ass` จาก `timeline-original.json` / `tower-original.ass` |
| `make_textures.py` + `textures/` | วาดโน้ตกฎ (ฟอนต์ `fonts/Itim-Regular.ttf`) และหน้าสมุดลายเซ็น |
| `mix_audio.py` | ย้ายเสียงปากกาให้ตรงจังหวะเซ็นใหม่ + เพิ่มเสียงบรรยากาศ ~50% |
| `export_eps.py` | ทำ master + EP1 + EP2 (เกรดสีอดีต/ปัจจุบัน, -14 LUFS, recap) |
| `review.py` | ตัดคลิปตรวจจาก frames24 แบบเร็ว |
| `frames24/` | เฟรมที่เรนเดอร์เสร็จแล้ว 1239 เฟรม (ใช้ต่อได้เลย ไม่ต้องเรนเดอร์ซ้ำ) |

## เฟรมที่เสร็จแล้ว / ที่เหลือ
เสร็จแล้ว: `1–208` (hook), `807–1192` (ฉากยื่นสมุด), `1609–2222` (โน้ต → กฎ 3 ข้อ → ฉีก/เผาสมุด), `3923–3937`

Blender ข้ามเฟรมที่มีอยู่แล้วเอง (`use_overwrite=False`) เลยสั่งทั้งเรื่องได้เลย:

```
blender -b --gpu-backend opengl "tower-lookdev/tower-horror-v2.blend" --python-exit-code 1 --python "tower-film/animate.py" -- full24
```

**ห้ามเอา frames24 ชุดเก่าของเฮียมาปน** — ช็อตตั้งแต่ 0:33 ถึง 2:04 ขยับเวลาแล้ว เฟรมเก่าจะไม่ตรง ต้องเรนเดอร์ใหม่ทั้งหมดตาม timeline.json ใหม่

## ส่งออก
```
cd tower-film
python mix_audio.py
python export_eps.py
```
ได้ `หอคอย-EP1.mp4` (0:00–1:59.6), `หอคอย-EP2.mp4` (recap 8 วิ + 1:59.6–จบ), และ `master-clean.mkv` (ทั้งเรื่อง ไม่มีซับ)

ถ้าจะแก้แค่ซับ/recap แล้วไม่อยากทำ master ใหม่: `python export_eps.py episodes`

## ดูภาพนิ่งเร็ว ๆ ก่อนเรนเดอร์จริง
```
blender -b --gpu-backend opengl "tower-lookdev/tower-horror-v2.blend" --python "tower-film/animate.py" -- probe rule_one:.9 reach:.5 shout:.8
```
ได้ไฟล์ใน `tower-film/probe/`

## ข้อควรรู้
- `voice.wav` header เพี้ยน: ffmpeg `-ss` ก่อน `-i` จะกระโดดไปเวลาเป็น 2 เท่า (สั่ง 38 วิ ได้ 76 วิ) — ถ้าจะตัดไฟล์นี้ให้ใส่ `-ss` หลัง `-i`
- export_eps.py ต้องมีครบทุกเฟรม (1–4926) ไม่งั้นจะหยุดพร้อมบอกเฟรมที่ขาด
