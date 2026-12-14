# หนุมาน — Rig + Animation สำหรับการ์ตูน 2.5D (Blender)

![character](preview/hanuman_character.png)

## ไฟล์หลัก
| ไฟล์ | คืออะไร |
|---|---|
| `hanuman_rig.blend` | ไฟล์ Blender พร้อมใช้ (สร้าง/ทดสอบกับ Blender 5.3, texture ฝังในไฟล์แล้ว) |
| `textures/*.png` | ชิ้นส่วนตัวละคร 39 ชิ้น ความละเอียด 3x (ตัวสูง ~4,900px) |
| `art/hanuman.svg` | ต้นฉบับเวกเตอร์ แยก layer ตามชิ้น (`part_*`) แก้ใน Inkscape/Illustrator ได้ |
| `art/rig.json` | ตำแหน่งข้อต่อ กระดูก ลำดับชั้น |
| `preview/` | วิดีโอ/GIF ทุกท่า, ภาพตัวละคร, ตารางรูปปาก |
| `tools/` + `build.sh` | สคริปต์สร้างใหม่ทั้งหมด (แก้ art แล้วรัน `./build.sh`) |

## โครงสร้าง rig
- ทุกชิ้นเป็น plane แปะ texture (Emission + Alpha, ไม่ขึ้นกับแสง) ผูกด้วย Armature modifier
- ซ้อนชั้นจริงในแกน Y (ห่างชั้นละ 4 มม.) → ใช้กล้อง perspective/ortho ทำ parallax 2.5D ได้, EEVEE ใช้ Blend mode = Blended
- กระดูกทุกท่อนถูกล็อกให้หมุนแค่แกน Z / เลื่อน X,Y (ระนาบภาพ) — หมุน + = ทวนเข็มนาฬิกา
- หาง 7 ข้อ, ลำตัว (hips/spine/chest), ชายไหว 2 ข้อ ใช้ weight ไล่นุ่ม โค้งได้ไม่หัก
- Bone collections: Body / Tail / Face / Stars / Switches (ซ่อน, ถูก driver คุม)

### ตัวควบคุมบนกระดูก `root` (Custom Properties, คีย์เฟรมได้)
| property | ค่า |
|---|---|
| `mouth` | 0 ยิ้มมุมปาก, 1 A, 2 E/ตะโกน, 3 O, 4 ยิ้มกว้าง, 5 หาว |
| `eyes` | 0 ลืม, 1 หรี่, 2 หลับ |
| `stars` | 0–1 แสดงดาว/เดือน (ท่าหาว) |

ลูกตาขยับด้วย `eye_look`, คิ้ว `brow_n`/`brow_f`, ปากทั้งชุดขยับด้วย `jaw`, ตุ้มหู `earring`

![mouths](preview/mouth_shapes.png)

## Actions (24 fps, เปิดใน Action Editor แล้วเลือกได้เลย)
| action | เฟรม | หมายเหตุ |
|---|---|---|
| `idle` | 48 | loop หายใจ หางแกว่ง กะพริบตา |
| `walk` | 28 | loop เดินอยู่กับที่ (เลื่อน root เองเพื่อเดินไปข้างหน้า) |
| `fly` | 36 | loop เหาะ ชูตรี หางและชายผ้าปลิว |
| `attack_trident` | 40 | ย่อ → แทงตรี → กลับท่าตั้ง |
| `talk` | 48 | loop สลับรูปปาก + มือประกอบ |
| `yawn_stars` | 72 | หาวเป็นดาวเป็นเดือน |
| `rest_pose` | 1 | ท่าตั้งต้น |

ดูตัวอย่าง: `preview/hanuman_showcase.mp4`

## ข้อจำกัด
- มุมเดียว: 3/4 หันขวา (หันซ้ายให้ scale X = -1 ที่ object rig) ยังไม่มีชุดหน้าตรง/ด้านข้าง
- แขน/ขาเป็น FK ล้วน ยังไม่มี IK
- ลายเส้นสร้างด้วยโค้ด — ถ้าต้องการลายไทยละเอียดระดับงานมือ ให้นักวาดวาดทับใน `art/hanuman.svg` ตาม layer เดิมแล้วรัน `./build.sh`
